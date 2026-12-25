import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, EMPTY, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsuarioFormComponent } from './usuario-form.component';
import { UsuarioService } from '../../services/usuario.service';
import { RolService } from '../../services/rol.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { UsuarioDetalle } from '../../core/models/usuario.model';
import { Rol } from '../../core/models/rol.model';

const ctx = signal<TenantContextoVerificado | null>(null);
const admin = signal(true);
const autorizado = signal(true);
const asignar = signal(true);
const resetPassword = signal(true);
const registro = (id: number): UsuarioDetalle => ({
  id, nombreUsuario:'qa.'+id, nombreCompleto:'Cuenta QA '+id, rol:'Operador',
  rolId:2, activo:true, bloqueado:false, fechaCreacion:'2026-12-12T00:00:00Z'
});
const rol: Rol = {id:2,nombre:'Operador',esSistema:false,esAdministrador:false,activo:true,
  cantidadUsuarios:1,cantidadPermisos:2,fechaCreacion:'2026-12-12T00:00:00Z'};
const respuesta = <T>(data:T):ApiResponse<T> => ({success:true,data,message:'',errors:[]});

describe('Edicion de usuario: autoridad, identidad y confirmacion', () => {
  let c: UsuarioFormComponent;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const api={getById:vi.fn(),update:vi.fn()};
  const roles={getAll:vi.fn()};
  const alertas={confirmar:vi.fn()};
  const router={navigate:vi.fn()};
  const snack={open:vi.fn()};
  beforeEach(()=>{
    vi.resetAllMocks();
    ctx.set({empresaId:1,usuarioId:10,rolId:1,rolNombre:'Administrador QA',esAdministrador:true});
    admin.set(true); autorizado.set(true); asignar.set(true); resetPassword.set(true);
    params=new BehaviorSubject(convertToParamMap({id:'7'}));
    api.getById.mockReturnValue(of(respuesta(registro(7))));
    api.update.mockReturnValue(of(respuesta(registro(7))));
    roles.getAll.mockReturnValue(of(respuesta([rol])));
    alertas.confirmar.mockResolvedValue(true);
    router.navigate.mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide:PermisosRuntimeService,useValue:{
        esAdministrador:admin,
        puede:(_modulo:string,accion:string)=>autorizado() &&
          (accion==='AsignarRol'?asignar():accion==='RestablecerContrasena'?resetPassword():true)
      }},
      {provide:AppAlertService,useValue:alertas}
    ]});
    c=TestBed.runInInjectionContext(()=>new UsuarioFormComponent(
      {paramMap:params.asObservable()} as ActivatedRoute,router as unknown as Router,
      api as unknown as UsuarioService,roles as unknown as RolService,snack as unknown as MatSnackBar));
  });
  it('no consulta ni modifica si faltan permisos efectivos',async()=>{
    autorizado.set(false);c.ngOnInit();await c.guardar();
    expect(api.getById).not.toHaveBeenCalled();expect(api.update).not.toHaveBeenCalled();
    expect(c.cargado()).toBe(false);
  });
  it('acepta edición delegada sin exigir la etiqueta de administrador',()=>{
    admin.set(false);c.ngOnInit();
    expect(api.getById).toHaveBeenCalledWith(7);expect(c.cargado()).toBe(true);
  });
  it('rechaza un parametro invalido sin consultar',()=>{
    params.next(convertToParamMap({id:'1e2'}));c.ngOnInit();
    expect(api.getById).not.toHaveBeenCalled();expect(c.errorConsulta()).toBeTruthy();
  });
  it('descarta un registro ajeno y permite recuperacion',()=>{
    api.getById.mockReturnValueOnce(of(respuesta(registro(8))));c.ngOnInit();
    expect(c.cargado()).toBe(false);expect(c.errorConsulta()).toBeTruthy();
    c.reintentar();expect(c.cargado()).toBe(true);expect(c.usuarioOriginal()).toBe('qa.7');
  });
  it('permite recuperar y corregir un nombre anterior que incumple el formato de alta',async()=>{
    api.getById.mockReturnValueOnce(of(respuesta({...registro(7),nombreUsuario:'cuenta anterior'})));
    c.ngOnInit();
    expect(c.cargado()).toBe(true);expect(c.form.invalid).toBe(true);
    await c.guardar();expect(api.update).not.toHaveBeenCalled();
    c.form.controls.nombreUsuario.setValue('qa.7');expect(c.form.valid).toBe(true);
  });
  it('no habilita guardado con catalogo fallido o sin respuesta',async()=>{
    roles.getAll.mockReturnValueOnce(of({...respuesta([rol]),success:false}));c.ngOnInit();
    expect(c.cargado()).toBe(false);await c.guardar();expect(api.update).not.toHaveBeenCalled();
    roles.getAll.mockReturnValueOnce(EMPTY);c.reintentar();expect(c.errorConsulta()).toBeTruthy();
    c.reintentar();expect(c.cargado()).toBe(true);
  });
  it('descarta una respuesta tardia al cambiar identificador',()=>{
    const tarde=new Subject<ApiResponse<UsuarioDetalle>>();
    api.getById.mockReturnValueOnce(tarde);c.ngOnInit();
    api.getById.mockReturnValueOnce(of(respuesta(registro(8))));
    params.next(convertToParamMap({id:'8'}));tarde.next(respuesta(registro(7)));tarde.complete();
    expect(c.usuarioOriginal()).toBe('qa.8');expect(c.form.controls.nombreUsuario.value).toBe('qa.8');
  });
  it('no envia escrituras si cambia empresa durante la confirmacion',async()=>{
    c.ngOnInit();let confirmar!: (valor:boolean)=>void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>confirmar=r));
    const pendiente=c.guardar();
    ctx.set({...ctx()!,empresaId:2});confirmar(true);await pendiente;
    expect(api.update).not.toHaveBeenCalled();expect(c.cargado()).toBe(false);
  });
  it('no confirma exito ante una envoltura fallida o identidad incorrecta',async()=>{
    c.ngOnInit();c.form.controls.nombreCompleto.setValue('Cambio QA');api.update.mockReturnValueOnce(of({...respuesta(registro(7)),success:false}));
    await c.guardar();expect(snack.open).not.toHaveBeenCalled();expect(router.navigate).not.toHaveBeenCalled();
    expect(c.errorConsulta()).toBeTruthy();expect(c.cargado()).toBe(false);
    c.reintentar();c.form.controls.nombreCompleto.setValue('Cambio QA');api.update.mockReturnValueOnce(of(respuesta(registro(8))));await c.guardar();
    expect(snack.open).not.toHaveBeenCalled();expect(c.errorConsulta()).toBeTruthy();
  });
  it('exige relectura tras respuesta perdida y no repite la escritura',async()=>{
    c.ngOnInit();c.form.controls.nombreCompleto.setValue('Cambio QA');api.update.mockReturnValueOnce(throwError(()=>({status:503})));
    await c.guardar();await c.guardar();
    expect(api.update).toHaveBeenCalledTimes(1);expect(c.cargado()).toBe(false);
    c.reintentar();expect(c.cargado()).toBe(true);
  });
  it('conserva exactamente la contrasena elegida y confirma solo la respuesta coincidente',async()=>{
    c.ngOnInit();c.form.controls.nuevaPassword.setValue('Aa1234567! ');
    await c.guardar();
    expect(api.update).toHaveBeenCalledWith(7,expect.objectContaining({nuevaPassword:'Aa1234567! '}));
    expect(snack.open).toHaveBeenCalledTimes(1);expect(router.navigate).toHaveBeenCalledWith(['/usuarios',7]);
  });
  it('no envia restablecimiento si el permiso se retira durante confirmacion',async()=>{
    c.ngOnInit();c.form.controls.nuevaPassword.setValue('Aa1234567!');
    let confirmar!: (valor:boolean)=>void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>confirmar=r));
    const pendiente=c.guardar();resetPassword.set(false);confirmar(true);await pendiente;
    expect(api.update).not.toHaveBeenCalled();expect(c.saving()).toBe(false);
  });
});
