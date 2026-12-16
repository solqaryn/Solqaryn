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
    TestBed.configureTestingModule({providers:[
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
    return {c,requests,destinations};
  }
  it('no acepta IDs fuera de Int32, cantidad fraccionaria ni línea duplicada',()=>{
    const p=setup('2147483648');expect(p.c.form.controls.ventaId.value).toBeNull();p.c.guardar();
    p.c.form.controls.ventaId.setValue(17);p.c.detalles.at(0).patchValue({cantidad:1.5});p.c.guardar();
    p.c.detalles.at(0).patchValue({cantidad:1});p.c.agregarDetalle();p.c.detalles.at(1).patchValue({ventaDetalleId:8,cantidad:1,resolucion:2});p.c.guardar();
    expect(p.requests.length).toBe(0);
  });
  it('repite exactamente la clave y el contenido tras perder respuesta y bloquea dobles envíos',()=>{
    const p=setup();p.c.guardar();p.c.guardar();expect(p.requests.length).toBe(1);
    expect(p.requests[0].payload).toEqual({ventaId:17,facturaId:44,observaciones:'prueba',detalles:[{ventaDetalleId:8,cantidad:1,resolucion:1}]});
    p.requests[0].s.error({status:0});expect(p.c.incierto()).toBe(true);expect(p.c.form.disabled).toBe(true);
    p.c.form.controls.observaciones.setValue('no debe reenviarse');p.c.agregarDetalle();p.c.guardar();p.c.guardar();
    expect(p.requests.length).toBe(2);expect(p.c.detalles.length).toBe(1);
    expect(p.requests[1].key).toBe(p.requests[0].key);expect(p.requests[1].payload).toEqual(p.requests[0].payload);
    p.requests[1].s.next({success:true,data:{id:80,ventaId:17,facturaId:44}});
    expect(p.destinations).toEqual([['/devoluciones-clientes',80]]);
  });
  it('conserva formulario al rechazo definitivo y cambia la clave sólo si cambian los datos',()=>{
    const p=setup();p.c.guardar();p.requests[0].s.error({status:400});
    expect(p.c.incierto()).toBe(false);expect(p.c.form.enabled).toBe(true);expect(p.c.form.controls.observaciones.value).toBe(' prueba ');
    p.c.guardar();expect(p.requests[1].key).toBe(p.requests[0].key);p.requests[1].s.error({status:400});
    p.c.form.controls.observaciones.setValue('otro contenido');p.c.guardar();expect(p.requests[2].key).not.toBe(p.requests[0].key);
  });
  it('no navega con un sobre rechazado aun cuando devuelva un identificador',()=>{
    const p=setup();p.c.guardar();p.requests[0].s.next({success:false,data:{id:80,ventaId:17,facturaId:44}});
    expect(p.destinations).toEqual([]);expect(p.c.incierto()).toBe(true);
  });
  it('no navega al recibir otra factura ni abre un nuevo intento tras rechazo de un reenvío incierto',()=>{
    const p=setup();p.c.guardar();p.requests[0].s.next({success:true,data:{id:80,ventaId:17,facturaId:45}});
    expect(p.destinations).toEqual([]);p.c.guardar();p.requests[1].s.error({status:400});
    expect(p.c.incierto()).toBe(true);p.c.guardar();expect(p.requests[2].key).toBe(p.requests[0].key);
  });
});
