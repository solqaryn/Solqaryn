import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY, Subject, of, throwError } from 'rxjs';
import { RolFormComponent } from './rol-form.component';
import { RolService } from '../../services/rol.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { Rol } from '../../core/models/rol.model';

const ctx = signal<TenantContextoVerificado | null>(null);
const permiso = signal(true);
const rol = (id: number): Rol => ({id,nombre:'Rol QA '+id,descripcion:'Descripción QA',esSistema:false,
  esAdministrador:false,activo:true,cantidadUsuarios:0,cantidadPermisos:0,fechaCreacion:'2026-12-12T00:00:00Z'});
const ok = <T>(data:T):ApiResponse<T> => ({success:true,data,message:'',errors:[]});

describe('Formulario de roles: identidad y resultado confirmado', () => {
  let c: RolFormComponent;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const api = {getById:vi.fn(),create:vi.fn(),update:vi.fn()};
  const alerts = {confirmar:vi.fn()};
  const router = {navigate:vi.fn()};
  beforeEach(() => {
    vi.resetAllMocks();
    ctx.set({empresaId:1,usuarioId:7,rolId:1,rolNombre:'Operador',esAdministrador:true});
    permiso.set(true);
    params=new BehaviorSubject(convertToParamMap({id:'2'}));
    api.getById.mockImplementation((id:number)=>of(ok(rol(id))));
    api.update.mockImplementation((id:number)=>of(ok(rol(id))));
    alerts.confirmar.mockResolvedValue(true);
    router.navigate.mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>permiso()}},
      {provide:AppAlertService,useValue:alerts}
    ]});
    c=TestBed.runInInjectionContext(()=>new RolFormComponent(api as unknown as RolService,
      {paramMap:params.asObservable()} as ActivatedRoute,router as unknown as Router));
  });
  it('rechaza un identificador no decimal sin enviar lectura',()=>{
    params.next(convertToParamMap({id:'1e2'}));c.ngOnInit();
    expect(api.getById).not.toHaveBeenCalled();expect(c.form.disabled).toBe(true);
  });
  it('descarta la respuesta tardía al cambiar la ruta',()=>{
    const anterior=new Subject<ApiResponse<Rol>>();
    api.getById.mockReturnValueOnce(anterior);c.ngOnInit();
    params.next(convertToParamMap({id:'3'}));anterior.next(ok(rol(2)));anterior.complete();
    expect(c.form.controls.nombre.value).toBe('Rol QA 3');
  });
  it('permite reintentar una consulta sin respuesta o con identidad incorrecta',()=>{
    api.getById.mockReturnValueOnce(EMPTY);c.ngOnInit();
    expect(c.loading()).toBe(false);expect(c.errorCarga()).toBe(true);expect(c.form.disabled).toBe(true);
    api.getById.mockReturnValueOnce(of(ok(rol(3))));c.reintentarRegistro();
    expect(c.errorCarga()).toBe(true);expect(c.form.disabled).toBe(true);
    c.reintentarRegistro();expect(c.form.controls.nombre.value).toBe('Rol QA 2');expect(c.form.enabled).toBe(true);
  });
  it('protege el rol de sistema y no permite mutar',async()=>{
    api.getById.mockReturnValueOnce(of(ok({...rol(2),esSistema:true})));c.ngOnInit();
    c.form.controls.nombre.setValue('Rol alterado');
    await c.submit();expect(c.esSistema()).toBe(true);expect(api.update).not.toHaveBeenCalled();
  });
  it('no envia una actualización si cambia la ruta durante la confirmación',async()=>{
    c.ngOnInit();c.form.controls.descripcion.setValue('Cambio QA');let confirmar!:(valor:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>confirmar=r));
    const pendiente=c.submit();params.next(convertToParamMap({id:'3'}));confirmar(true);await pendiente;
    expect(api.update).not.toHaveBeenCalled();expect(c.form.controls.nombre.value).toBe('Rol QA 3');
  });
  it('bloquea el reenvío de una edición incierta hasta releer',async()=>{
    c.ngOnInit();c.form.controls.descripcion.setValue('Cambio QA');api.update.mockReturnValueOnce(of(ok({...rol(2),descripcion:'Otra'})));
    await c.submit();await c.submit();
    expect(api.update).toHaveBeenCalledTimes(1);expect(c.form.disabled).toBe(true);
    expect(c.guardadoIncierto()).toBe(true);expect(router.navigate).not.toHaveBeenCalled();
    c.reintentarRegistro();expect(c.form.enabled).toBe(true);expect(c.guardadoIncierto()).toBe(false);
  });
  it('no confirma una creación sin respuesta ni la repite en el mismo formulario',async()=>{
    params.next(convertToParamMap({}));c.ngOnInit();
    c.form.controls.nombre.setValue('Rol QA nuevo');
    api.create.mockReturnValueOnce(EMPTY);await c.submit();await c.submit();
    expect(api.create).toHaveBeenCalledTimes(1);expect(c.form.disabled).toBe(true);
    expect(c.guardadoIncierto()).toBe(true);expect(router.navigate).not.toHaveBeenCalled();
  });
  it('descarta una mutación tardía del identificador anterior',async()=>{
    c.ngOnInit();c.form.controls.descripcion.setValue('Cambio QA');const anterior=new Subject<ApiResponse<Rol>>();
    api.update.mockReturnValueOnce(anterior);await c.submit();
    params.next(convertToParamMap({id:'3'}));anterior.next(ok(rol(2)));anterior.complete();
    expect(router.navigate).not.toHaveBeenCalled();expect(c.form.controls.nombre.value).toBe('Rol QA 3');
  });
  it('no guarda cuando pierde autorización durante confirmación',async()=>{
    c.ngOnInit();c.form.controls.descripcion.setValue('Cambio QA');let confirmar!:(valor:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>confirmar=r));
    const pendiente=c.submit();ctx.set({...ctx()!,empresaId:2});confirmar(true);await pendiente;
    expect(api.update).not.toHaveBeenCalled();
  });
  it('reconcilia una respuesta de transporte fallida y permite consultar de nuevo',async()=>{
    c.ngOnInit();c.form.controls.descripcion.setValue('Cambio QA');api.update.mockReturnValueOnce(throwError(()=>({status:503})));
    await c.submit();expect(c.errorCarga()).toBe(true);expect(c.saving()).toBe(false);
    c.reintentarRegistro();expect(c.guardadoIncierto()).toBe(false);expect(c.form.enabled).toBe(true);
  });
  it('navega al listado solo cuando el resultado coincide con lo enviado',async()=>{
    c.ngOnInit();c.form.controls.descripcion.setValue('Cambio QA');
    api.update.mockReturnValueOnce(of(ok({...rol(2),descripcion:'Cambio QA'})));await c.submit();
    expect(api.update).toHaveBeenCalledWith(2,{nombre:'Rol QA 2',descripcion:'Cambio QA'});
    expect(router.navigate).toHaveBeenCalledWith(['/roles']);
  });
});
