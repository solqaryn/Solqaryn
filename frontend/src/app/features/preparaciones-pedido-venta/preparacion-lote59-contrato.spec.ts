import { TenantContextService } from '../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PreparacionesPedidoVentaComponent } from './preparaciones-pedido-venta.component';
import { PreparacionPedidoVentaService } from './preparacion-pedido-venta.service';
import { EstadoPreparacionPedidoVenta as E } from './preparacion-pedido-venta.model';

describe('QA lote 59: preparación de pedidos', () => {
  const dto=(pedidoVentaId:number,estado=E.PendientePicking,id=71)=>({id,pedidoVentaId,estado,reservaInventarioId:11,detalles:[]});
  type Res={success:boolean;data:ReturnType<typeof dto>|null};
  function setup(raw='21') {
    const params=new BehaviorSubject(convertToParamMap({pedidoVentaId:raw}));
    const reads=new Map<number,Subject<Res>>();
    const writes:Array<{op:string;id:number;s:Subject<Res>}>=[], messages:string[]=[];
    const grants=new Set(['Ver','Crear','Editar','Confirmar','Anular']);
    let contexto={empresaId:1,usuarioId:2,rolId:3};
    const confirmar=vi.fn(()=>Promise.resolve(true));
    let resolveDialog:(s:string)=>void=()=>{};
    const dialog=new Promise<string>(resolve=>{resolveDialog=resolve;});
    const request=(op:string,id:number)=>{const s=new Subject<Res>();writes.push({op,id,s});return s;};
    TestBed.configureTestingModule({providers:[
      {provide:ActivatedRoute,useValue:{paramMap:params,queryParamMap:new BehaviorSubject(convertToParamMap({}))}},
      {provide:Router,useValue:{navigate:()=>Promise.resolve(true)}},
      {provide:MatSnackBar,useValue:{open:(message:string)=>messages.push(message)}},
      {provide:PermisosRuntimeService,useValue:{puede:(_m:string,a:string)=>grants.has(a)}},
      {provide:AppAlertService,useValue:{solicitarTexto:()=>dialog,confirmar}},
      {provide:TenantContextService,useValue:{contextoVerificado:()=>contexto}},
      {provide:PreparacionPedidoVentaService,useValue:{
        getByPedidoVentaId:(id:number)=>{const stream=new Subject<Res>();reads.set(id,stream);return stream;},
        iniciar:(id:number)=>request('inicio',id),
        completarPicking:(id:number)=>request('picking',id),
        completarPacking:(id:number)=>request('packing',id),
        despachar:(id:number)=>request('despachar',id),
        entregar:(id:number)=>request('entregar',id),
        cancelar:(id:number)=>request('cancelar',id)
      }}
    ]});
    const c=TestBed.runInInjectionContext(()=>new PreparacionesPedidoVentaComponent());c.ngOnInit();
    const resolve=(pedido:number,data=dto(pedido))=>{const r=reads.get(pedido)!;r.next({success:true,data});r.complete();};
    return {c,params,reads,writes,messages,grants,resolveDialog,resolve,confirmar,cambiarEmpresa:()=>{contexto={empresaId:2,usuarioId:2,rolId:3};}};
  }

  it('rechaza ID fuera del contrato antes de consultar o iniciar',()=>{
    const p=setup('2147483648');p.c.iniciar();
    expect(p.reads.size).toBe(0);expect(p.writes.length).toBe(0);expect(p.c.error()).toBe('Identificador de pedido inválido.');
  });
  it('descarta la consulta atrasada al cambiar de pedido y rechaza datos de otro pedido',()=>{
    const p=setup();p.params.next(convertToParamMap({pedidoVentaId:'22'}));p.resolve(21);
    expect(p.c.preparacion()).toBeNull();p.resolve(22,dto(21));
    expect(p.c.preparacion()).toBeNull();expect(p.c.sinPreparacion()).toBe(false);
  });
  it('distingue fallo y ausencia, y autoriza iniciar sólo el pedido consultado',async()=>{
    const p=setup();p.reads.get(21)!.error({status:503});expect(p.c.puedeIniciar()).toBe(false);
    p.c.reintentar();p.reads.get(21)!.error({status:404});expect(p.c.puedeIniciar()).toBe(true);
    p.c.actualizarPedido('22');await p.c.iniciar();expect(p.writes.length).toBe(0);
    p.c.actualizarPedido('21');const inicio=p.c.iniciar();await p.c.iniciar();await inicio;
    expect(p.writes.length).toBe(1);expect(p.writes[0].id).toBe(21);
  });
  it('bloquea transición fuera de orden o sin permiso y comprueba el estado confirmado',async()=>{
    const p=setup();p.resolve(21);await p.c.accion('packing');
    p.grants.delete('Editar');await p.c.accion('picking');expect(p.writes.length).toBe(0);
    p.grants.add('Editar');const transicion=p.c.accion('picking');await p.c.accion('picking');await transicion;expect(p.writes.length).toBe(1);
    p.writes[0].s.next({success:true,data:dto(21,E.PickingCompletado)});
    expect(p.c.preparacion()?.estado).toBe(E.PickingCompletado);
  });
  it('si la mutación queda incierta exige relectura antes de volver a operar',async()=>{
    const p=setup();p.resolve(21);await p.c.accion('picking');
    p.writes[0].s.next({success:false,data:null});
    expect(p.messages.length).toBe(0);expect(p.c.preparacion()).toBeNull();await p.c.accion('picking');
    expect(p.writes.length).toBe(1);expect(p.c.error()).toContain('Vuelve a consultar');
    p.c.reintentar();p.resolve(21,dto(21,E.PickingCompletado));await p.c.accion('packing');expect(p.writes[1].op).toBe('packing');
  });
  it('rechaza el inicio o avance sin escritura y revisa permiso/empresa tras aceptar',async()=>{
    const p=setup();p.reads.get(21)!.error({status:404});p.confirmar.mockResolvedValueOnce(false);await p.c.iniciar();expect(p.writes).toHaveLength(0);
    p.c.reintentar();p.resolve(21);p.confirmar.mockResolvedValueOnce(false);await p.c.accion('picking');expect(p.writes).toHaveLength(0);
    let decidir!:(x:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));const q=p.c.accion('picking');p.grants.delete('Editar');decidir(true);await q;expect(p.writes).toHaveLength(0);
    p.grants.add('Editar');p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));const q2=p.c.accion('picking');p.cambiarEmpresa();decidir(true);await q2;expect(p.writes).toHaveLength(0);expect(p.c.contextoVigente()).toBe(false);
  });
  it('no envía la cancelación de un pedido si la ruta cambió mientras el diálogo estaba abierto',async()=>{
    const p=setup();p.resolve(21);const pendiente=p.c.cancelar();
    p.params.next(convertToParamMap({pedidoVentaId:'22'}));p.resolve(22,dto(22,E.PendientePicking,72));
    p.resolveDialog('Motivo válido');await pendiente;
    expect(p.writes.length).toBe(0);expect(p.c.preparacion()?.pedidoVentaId).toBe(22);
  });
});
