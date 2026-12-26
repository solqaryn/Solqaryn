import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CotizacionDetailComponent } from './cotizaciones.components';
import { CotizacionService } from './cotizacion.service';
import { Cotizacion, EstadoCotizacion as E } from './cotizacion.model';

describe('UX-06: confirmar transiciones de cotización',()=>{
  const dto=(estado:E,id=21):Cotizacion=>({id,estado,clienteId:3,clienteNombreSnapshot:'Cliente QA',total:10,createdAt:'2026-12-25',detalles:[]});
  const result=(d:Cotizacion)=>({success:true,data:d,message:'',errors:[]});
  function setup(estado=E.Borrador){
    let ctx={empresaId:1,usuarioId:2,rolId:3};let actual=dto(estado);const grants=new Set(['Ver','Confirmar','Aprobar','Rechazar','Crear','Duplicar']);
    const paramMap=new BehaviorSubject(convertToParamMap({id:'21'}));const writes:Array<{operacion:string,id:number,s:Subject<ReturnType<typeof result>>}>=[];const confirmar=vi.fn(()=>Promise.resolve(true));
    const mutation=(operacion:string,id:number)=>{const s=new Subject<ReturnType<typeof result>>();writes.push({operacion,id,s});return s;};
    TestBed.configureTestingModule({providers:[
      {provide:ActivatedRoute,useValue:{paramMap,snapshot:{paramMap:convertToParamMap({id:'21'})}}},
      {provide:Router,useValue:{navigate:vi.fn(()=>Promise.resolve(true))}},
      {provide:MatSnackBar,useValue:{open:vi.fn()}},
      {provide:TenantContextService,useValue:{contextoVerificado:()=>ctx}},
      {provide:PermisosRuntimeService,useValue:{puede:(_m:string,a:string)=>grants.has(a)}},
      {provide:AppAlertService,useValue:{confirmar,solicitarTexto:()=>Promise.resolve('Motivo QA')}},
      {provide:CotizacionService,useValue:{getById:(id:number)=>of(result({...actual,id})),enviar:(id:number)=>mutation('enviar',id),aceptar:(id:number)=>mutation('aceptar',id),convertir:(id:number)=>mutation('convertir',id),duplicar:(id:number)=>mutation('duplicar',id),rechazar:(id:number)=>mutation('rechazar',id)}}
    ]});
    const c=TestBed.runInInjectionContext(()=>new CotizacionDetailComponent());c.ngOnInit();
    return {c,confirmar,writes,grants,paramMap,cambiarEmpresa:()=>{ctx={empresaId:2,usuarioId:2,rolId:3};},cambiar:(d:Cotizacion)=>{actual=d;paramMap.next(convertToParamMap({id:String(d.id)}));}};
  }
  it.each([['enviar',E.Borrador],['aceptar',E.Enviada],['convertir',E.Aceptada],['duplicar',E.Borrador]] as const)('exige consentimiento y una sola escritura en %s',async(a,estado)=>{
    const p=setup(estado);p.confirmar.mockResolvedValueOnce(false);await p.c.accion(a);expect(p.writes).toHaveLength(0);expect(p.c.ocupado()).toBe(false);
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const accion=p.c.accion(a);await p.c.accion(a);expect(p.confirmar).toHaveBeenCalledTimes(2);expect(p.writes).toHaveLength(0);
    aceptar(true);await accion;expect(p.writes).toHaveLength(1);expect(p.writes[0]).toMatchObject({operacion:a,id:21});
  });
  it('revalida la autorización después del diálogo',async()=>{
    const p=setup(E.Borrador);let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const accion=p.c.accion('enviar');p.grants.delete('Confirmar');aceptar(true);await accion;expect(p.writes).toHaveLength(0);expect(p.c.ocupado()).toBe(false);
  });
  it('rechaza el consentimiento vencido al cambiar documento o empresa',async()=>{
    const p=setup(E.Borrador);let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const accion=p.c.accion('enviar');p.cambiar(dto(E.Borrador,22));aceptar(true);await accion;expect(p.writes).toHaveLength(0);
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const otra=p.c.accion('enviar');p.cambiarEmpresa();aceptar(true);await otra;expect(p.writes).toHaveLength(0);expect(p.c.contextoVigente()).toBe(false);
  });
  it('no reintenta automáticamente una respuesta incierta',async()=>{
    const p=setup(E.Borrador);await p.c.accion('enviar');p.writes[0].s.next(result(dto(E.Enviada,99)));p.writes[0].s.complete();
    expect(p.c.cotizacion()).toBeNull();await p.c.accion('enviar');expect(p.writes).toHaveLength(1);
  });
});
