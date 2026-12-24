import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { PedidoVentaFormComponent } from './pedidos-venta.components';
import { PedidoVentaService } from './pedido-venta.service';
import { EstadoPedidoVenta } from './pedido-venta.model';

describe('QA lote 58: formulario de pedidos de venta', () => {
  const draft=(id:number,observaciones='')=>({id,cotizacionId:7,estado:EstadoPedidoVenta.Borrador,observaciones});
  type Result={success:boolean;data:ReturnType<typeof draft>|null;message:string};
  function setup(id:string|null) {
    const params=new BehaviorSubject(convertToParamMap(id===null?{}:{id}));
    const requests:Array<{method:'POST'|'PUT';payload:unknown;key?:string;id?:number;stream:Subject<Result>}>=[],destinos:unknown[]=[];
    const reads=new Map<number,Subject<Result>>();
    let contexto={empresaId:1,usuarioId:2,rolId:3};
    const tenant={contextoVerificado:()=>contexto},confirmar=vi.fn().mockResolvedValue(true);
    const cambiarEmpresa=()=>{contexto={...contexto,empresaId:2};};
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:tenant},{provide:AppAlertService,useValue:{confirmar}},{provide:PermisosRuntimeService,useValue:{puede:()=>true}},
      FormBuilder,
      {provide:ActivatedRoute,useValue:{paramMap:params,routeConfig:{path:id===null?'pedidos-venta/nuevo':'pedidos-venta/:id/editar'},
        get snapshot(){return {paramMap:params.value,queryParamMap:convertToParamMap({cotizacionId:'7'})};}}},
      {provide:Router,useValue:{navigate:(target:unknown)=>{destinos.push(target);return Promise.resolve(true);}}},
      {provide:PedidoVentaService,useValue:{
        getById:(id:number)=>{const stream=new Subject<Result>();reads.set(id,stream);return stream;},
        create:(payload:unknown,key:string)=>{const stream=new Subject<Result>();requests.push({method:'POST',payload,key,stream});return stream;},
        update:(id:number,payload:unknown)=>{const stream=new Subject<Result>();requests.push({method:'PUT',id,payload,stream});return stream;}
      }}
    ]});
    const c=TestBed.runInInjectionContext(()=>new PedidoVentaFormComponent());c.ngOnInit();
    const resolve=(id:number,data=draft(id))=>{const r=reads.get(id);if(!r)throw new Error('Lectura ausente');r.next({success:true,data,message:''});r.complete();};
    return {confirmar,cambiarEmpresa,c,params,requests,destinos,reads,resolve};
  }
  it('reintenta un alta incierta con el mismo payload y la misma clave sin duplicar solicitudes activas',async()=>{
    const p=setup(null);p.c.form.controls.observaciones.setValue('original');await p.c.guardar();await p.c.guardar();
    expect(p.requests.length).toBe(1);p.requests[0].stream.error({status:0});
    expect(p.c.incierto()).toBe(true);p.c.form.controls.observaciones.setValue('nuevo valor no autorizado en reintento');
    await p.c.guardar();expect(p.requests.length).toBe(2);
    expect(p.requests[1].payload).toEqual({cotizacionId:7,observaciones:'original'});
    expect(p.requests[1].key).toBe(p.requests[0].key);
    p.requests[1].stream.next({success:true,data:draft(31),message:''});
    expect(p.destinos).toEqual([['/pedidos-venta',31]]);
  });
  it('rechaza un identificador de edición inválido sin crear un pedido',async()=>{
    const p=setup('1e3');await p.c.guardar();
    expect(p.c.cargaError()).toBe('Identificador de pedido inválido.');
    expect(p.reads.size).toBe(0);expect(p.requests).toEqual([]);
  });
  it('descarta la respuesta del borrador anterior y edita sólo el nuevo',async()=>{
    const p=setup('31');p.params.next(convertToParamMap({id:'32'}));p.resolve(32,draft(32,'B'));p.resolve(31,draft(31,'A'));
    expect(p.c.form.controls.observaciones.value).toBe('B');await p.c.guardar();
    expect(p.requests[0].method).toBe('PUT');expect(p.requests[0].id).toBe(32);
    expect(p.requests[0].payload).toEqual({id:32,observaciones:'B'});
  });
  it('muestra el rechazo sin navegar y usa otra clave si se corrige el payload',async()=>{
    const p=setup(null);await p.c.guardar();p.requests[0].stream.next({success:false,data:null,message:'Rechazo específico'});
    expect(p.c.guardadoError()).toBe('Rechazo específico');expect(p.destinos).toEqual([]);
    p.c.form.controls.observaciones.setValue('corregido');await p.c.guardar();expect(p.requests[1].key).not.toBe(p.requests[0].key);
  });
  it('no da por guardado un borrador de identidad distinta y bloquea nuevo PUT',async()=>{
    const p=setup('31');p.resolve(31);await p.c.guardar();p.requests[0].stream.next({success:true,data:draft(32),message:''});
    expect(p.c.incierto()).toBe(true);expect(p.destinos).toEqual([]);
    await p.c.guardar();expect(p.requests.length).toBe(1);
  });

  it('rechaza antes de la escritura y no usa confirmación de una empresa anterior',async()=>{
    const p=setup(null);
    p.confirmar.mockResolvedValueOnce(false);
    await p.c.guardar();expect(p.requests).toHaveLength(0);expect(p.c.form.controls.cotizacionId.value).toBe(7);
    let aceptar!:(v:boolean)=>void;
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.c.guardar();await p.c.guardar();expect(p.requests).toHaveLength(0);
    p.cambiarEmpresa();aceptar(true);await pendiente;expect(p.requests).toHaveLength(0);expect(p.c.contextoVigente()).toBe(false);
  });
  it('rechaza descarte y bloquea decisiones obsoletas antes de navegar',async()=>{
    const p=setup(null);p.c.form.controls.observaciones.setValue('Borrador');
    p.confirmar.mockResolvedValueOnce(false);await p.c.cancelar();
    expect(p.destinos).toEqual([]);expect(p.requests).toHaveLength(0);expect(p.c.form.controls.observaciones.value).toBe('Borrador');
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const operacion=p.c.cancelar();await p.c.cancelar();p.c.form.controls.observaciones.setValue('Otro');aceptar(true);await operacion;
    expect(p.destinos).toEqual([]);expect(p.requests).toHaveLength(0);
    await p.c.cancelar();expect(p.destinos).toEqual([['/pedidos-venta']]);expect(p.requests).toHaveLength(0);
  });
});
