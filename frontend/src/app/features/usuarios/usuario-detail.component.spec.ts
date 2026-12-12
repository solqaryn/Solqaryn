import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsuarioDetailComponent } from './usuario-detail.component';
import { UsuarioService } from '../../services/usuario.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { UsuarioDetalle } from '../../core/models/usuario.model';

const ctx = signal<TenantContextoVerificado | null>(null);
const permitido = signal(true);
const registro = (id: number): UsuarioDetalle => ({
  id, nombreUsuario: 'qa.'+id, nombreCompleto: 'Cuenta QA '+id,
  rol: 'Operador', activo: true, bloqueado: false, fechaCreacion: '2026-12-12T00:00:00Z'
});
const respuesta = (id: number): ApiResponse<UsuarioDetalle> =>
  ({success:true, message:'', errors:[], data:registro(id)});

describe('Detalle de usuario: identidad y recuperacion', () => {
  let c: UsuarioDetailComponent;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const api = { getById: vi.fn() };
  beforeEach(() => {
    vi.resetAllMocks();
    ctx.set({empresaId:1,usuarioId:7,rolId:2,rolNombre:'Operador',esAdministrador:false});
    permitido.set(true);
    params = new BehaviorSubject(convertToParamMap({id:'7'}));
    api.getById.mockReturnValue(of(respuesta(7)));
    TestBed.configureTestingModule({ providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>permitido()}}
    ]});
    c = TestBed.runInInjectionContext(() => new UsuarioDetailComponent(
      api as unknown as UsuarioService, {paramMap:params.asObservable()} as ActivatedRoute));
  });
  it('rechaza parametros invalidos sin enviar solicitud', () => {
    params.next(convertToParamMap({id:'1e2'})); c.ngOnInit();
    expect(api.getById).not.toHaveBeenCalled(); expect(c.notFound()).toBe(true);
    expect(c.usuario()).toBeNull();
  });
  it('no muestra un registro de otro identificador', () => {
    api.getById.mockReturnValueOnce(of(respuesta(8))); c.ngOnInit();
    expect(c.errorConsulta()).toBe(true); expect(c.usuario()).toBeNull();
    c.reintentar(); expect(c.usuario()?.id).toBe(7);
  });
  it('diferencia 404, error de transporte y respuesta sin datos', () => {
    api.getById.mockReturnValueOnce(throwError(()=>({status:404}))); c.ngOnInit();
    expect(c.notFound()).toBe(true); expect(c.errorConsulta()).toBe(false);
    api.getById.mockReturnValueOnce(throwError(()=>({status:503}))); c.reintentar();
    expect(c.notFound()).toBe(false); expect(c.errorConsulta()).toBe(true);
    api.getById.mockReturnValueOnce(EMPTY); c.reintentar();
    expect(c.loading()).toBe(false); expect(c.errorConsulta()).toBe(true);
    c.reintentar(); expect(c.usuario()?.id).toBe(7);
  });
  it('descarta respuestas tardias al navegar a otro identificador', () => {
    const anterior = new Subject<ApiResponse<UsuarioDetalle>>();
    api.getById.mockReturnValueOnce(anterior); c.ngOnInit();
    api.getById.mockReturnValueOnce(of(respuesta(8)));
    params.next(convertToParamMap({id:'8'})); anterior.next(respuesta(7)); anterior.complete();
    expect(c.usuario()?.id).toBe(8);
  });
  it('oculta los datos al retirar permiso o cambiar empresa', () => {
    c.ngOnInit(); expect(c.usuario()?.id).toBe(7);
    permitido.set(false); expect(c.usuario()).toBeNull();
    permitido.set(true); ctx.set({...ctx()!,empresaId:2});
    expect(c.usuario()).toBeNull();
  });
});
