import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject } from 'rxjs';
import type { CreateDevolucionCliente } from '../../../core/models/devolucion-cliente.model';
import { DevolucionClienteService } from '../../../services/devolucion-cliente.service';
import { DevolucionClienteFormComponent } from './devoluciones-cliente.components';

describe('QA lote 60: alta de devolución de cliente',()=>{
  function setup(v='17'){
    const requests:Array<{payload:CreateDevolucionCliente;key:string;s:Subject<unknown>}>=[], destinations:unknown[]=[];
    let contexto={empresaId:1,usuarioId:2,rolId:3};
    const tenant={contextoVerificado:()=>contexto},confirmar=vi.fn().mockResolvedValue(true);
    const cambiarEmpresa=()=>{contexto={...contexto,empresaId:2};};
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:tenant},{provide:AppAlertService,useValue:{confirmar}},{provide:PermisosRuntimeService,useValue:{puede:()=>true}},
      FormBuilder,
      {provide:ActivatedRoute,useValue:{snapshot:{queryParamMap:convertToParamMap({ventaId:v})}}},
      {provide:Router,useValue:{navigate:(url:unknown)=>{destinations.push(url);return Promise.resolve(true);}}},
      {provide:DevolucionClienteService,useValue:{create:(payload:CreateDevolucionCliente,key:string)=>{
        const s=new Subject<unknown>();requests.push({payload,key,s});return s;
      }}}
    ]});
    const c=TestBed.runInInjectionContext(()=>new DevolucionClienteFormComponent());c.ngOnInit();
    c.form.controls.facturaId.setValue(44);c.form.controls.observaciones.setValue(' prueba ');
    c.detalles.at(0).patchValue({ventaDetalleId:8,cantidad:1,resolucion:1});
    return {confirmar,cambiarEmpresa,c,requests,destinations};
  }
  it('no acepta IDs fuera de Int32, cantidad fraccionaria ni línea duplicada',async()=>{
    const p=setup('2147483648');expect(p.c.form.controls.ventaId.value).toBeNull();await p.c.guardar();
    p.c.form.controls.ventaId.setValue(17);p.c.detalles.at(0).patchValue({cantidad:1.5});await p.c.guardar();
    p.c.detalles.at(0).patchValue({cantidad:1});p.c.agregarDetalle();p.c.detalles.at(1).patchValue({ventaDetalleId:8,cantidad:1,resolucion:2});await p.c.guardar();
    expect(p.requests.length).toBe(0);
  });
  it('repite exactamente la clave y el contenido tras perder respuesta y bloquea dobles envíos',async()=>{
    const p=setup();await p.c.guardar();await p.c.guardar();expect(p.requests.length).toBe(1);
    expect(p.requests[0].payload).toEqual({ventaId:17,facturaId:44,observaciones:'prueba',detalles:[{ventaDetalleId:8,cantidad:1,resolucion:1}]});
    p.requests[0].s.error({status:0});expect(p.c.incierto()).toBe(true);expect(p.c.form.disabled).toBe(true);
    p.c.form.controls.observaciones.setValue('no debe reenviarse');p.c.agregarDetalle();await p.c.guardar();await p.c.guardar();
    expect(p.requests.length).toBe(2);expect(p.c.detalles.length).toBe(1);
    expect(p.requests[1].key).toBe(p.requests[0].key);expect(p.requests[1].payload).toEqual(p.requests[0].payload);
    p.requests[1].s.next({success:true,data:{id:80,ventaId:17,facturaId:44}});
    expect(p.destinations).toEqual([['/devoluciones-clientes',80]]);
  });
  it('conserva formulario al rechazo definitivo y cambia la clave sólo si cambian los datos',async()=>{
    const p=setup();await p.c.guardar();p.requests[0].s.error({status:400});
    expect(p.c.incierto()).toBe(false);expect(p.c.form.enabled).toBe(true);expect(p.c.form.controls.observaciones.value).toBe(' prueba ');
    await p.c.guardar();expect(p.requests[1].key).toBe(p.requests[0].key);p.requests[1].s.error({status:400});
    p.c.form.controls.observaciones.setValue('otro contenido');await p.c.guardar();expect(p.requests[2].key).not.toBe(p.requests[0].key);
  });
  it('no navega con un sobre rechazado aun cuando devuelva un identificador',async()=>{
    const p=setup();await p.c.guardar();p.requests[0].s.next({success:false,data:{id:80,ventaId:17,facturaId:44}});
    expect(p.destinations).toEqual([]);expect(p.c.incierto()).toBe(true);
  });
  it('no navega al recibir otra factura ni abre un nuevo intento tras rechazo de un reenvío incierto',async()=>{
    const p=setup();await p.c.guardar();p.requests[0].s.next({success:true,data:{id:80,ventaId:17,facturaId:45}});
    expect(p.destinations).toEqual([]);await p.c.guardar();p.requests[1].s.error({status:400});
    expect(p.c.incierto()).toBe(true);await p.c.guardar();expect(p.requests[2].key).toBe(p.requests[0].key);
  });

  it('rechaza antes de la escritura y no usa confirmación de una empresa anterior',async()=>{
    const p=setup();
    p.confirmar.mockResolvedValueOnce(false);
    await p.c.guardar();expect(p.requests).toHaveLength(0);expect(p.c.form.controls.ventaId.value).toBe(17);
    let aceptar!:(v:boolean)=>void;
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.c.guardar();await p.c.guardar();expect(p.requests).toHaveLength(0);
    p.cambiarEmpresa();aceptar(true);await pendiente;expect(p.requests).toHaveLength(0);expect(p.c.contextoVigente()).toBe(false);
  });
  it('rechaza descarte y bloquea decisiones obsoletas antes de navegar',async()=>{
    const p=setup();p.c.form.controls.observaciones.setValue('Borrador');
    p.confirmar.mockResolvedValueOnce(false);await p.c.volver();
    expect(p.destinations).toEqual([]);expect(p.requests).toHaveLength(0);expect(p.c.form.controls.observaciones.value).toBe('Borrador');
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const operacion=p.c.volver();await p.c.volver();p.c.form.controls.observaciones.setValue('Otro');aceptar(true);await operacion;
    expect(p.destinations).toEqual([]);expect(p.requests).toHaveLength(0);
    await p.c.volver();expect(p.destinations).toEqual([['/devoluciones-clientes']]);expect(p.requests).toHaveLength(0);
  });
});
