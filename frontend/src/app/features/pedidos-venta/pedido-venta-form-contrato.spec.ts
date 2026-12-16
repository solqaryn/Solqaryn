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
    TestBed.configureTestingModule({providers:[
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
    return {c,params,requests,destinos,reads,resolve};
  }
  it('reintenta un alta incierta con el mismo payload y la misma clave sin duplicar solicitudes activas',()=>{
    const p=setup(null);p.c.form.controls.observaciones.setValue('original');p.c.guardar();p.c.guardar();
    expect(p.requests.length).toBe(1);p.requests[0].stream.error({status:0});
    expect(p.c.incierto()).toBe(true);p.c.form.controls.observaciones.setValue('nuevo valor no autorizado en reintento');
    p.c.guardar();expect(p.requests.length).toBe(2);
    expect(p.requests[1].payload).toEqual({cotizacionId:7,observaciones:'original'});
    expect(p.requests[1].key).toBe(p.requests[0].key);
    p.requests[1].stream.next({success:true,data:draft(31),message:''});
    expect(p.destinos).toEqual([['/pedidos-venta',31]]);
  });
  it('rechaza un identificador de edición inválido sin crear un pedido',()=>{
    const p=setup('1e3');p.c.guardar();
    expect(p.c.cargaError()).toBe('Identificador de pedido inválido.');
    expect(p.reads.size).toBe(0);expect(p.requests).toEqual([]);
  });
  it('descarta la respuesta del borrador anterior y edita sólo el nuevo',()=>{
    const p=setup('31');p.params.next(convertToParamMap({id:'32'}));p.resolve(32,draft(32,'B'));p.resolve(31,draft(31,'A'));
    expect(p.c.form.controls.observaciones.value).toBe('B');p.c.guardar();
    expect(p.requests[0].method).toBe('PUT');expect(p.requests[0].id).toBe(32);
    expect(p.requests[0].payload).toEqual({id:32,observaciones:'B'});
  });
  it('muestra el rechazo sin navegar y usa otra clave si se corrige el payload',()=>{
    const p=setup(null);p.c.guardar();p.requests[0].stream.next({success:false,data:null,message:'Rechazo específico'});
    expect(p.c.guardadoError()).toBe('Rechazo específico');expect(p.destinos).toEqual([]);
    p.c.form.controls.observaciones.setValue('corregido');p.c.guardar();expect(p.requests[1].key).not.toBe(p.requests[0].key);
  });
  it('no da por guardado un borrador de identidad distinta y bloquea nuevo PUT',()=>{
    const p=setup('31');p.resolve(31);p.c.guardar();p.requests[0].stream.next({success:true,data:draft(32),message:''});
    expect(p.c.incierto()).toBe(true);expect(p.destinos).toEqual([]);
    p.c.guardar();expect(p.requests.length).toBe(1);
  });
});
