import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsuariosComponent } from './usuarios.component';
import { UsuarioService } from '../../services/usuario.service';
import { RolService } from '../../services/rol.service';
import { EmpresaService } from '../../services/empresa.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { Usuario } from '../../core/models/usuario.model';
import { ApiResponse, PagedResult } from '../../core/models/api-response.model';

const ctx = signal<TenantContextoVerificado | null>(null);
const read = signal(true);
const edit = signal(true);
const admin = signal(true);
const empresa = (empresaId: number): TenantContextoVerificado =>
  ({empresaId, usuarioId: 7, rolId: 2, rolNombre: 'Operador', esAdministrador: false});
const row = (id: number): Usuario => ({id, nombreUsuario: 'fixture.'+id, nombreCompleto: 'Cuenta QA '+id,
  rol: 'Operador', activo: true, bloqueado: false, fechaCreacion: '2026-12-11T00:00:00Z'});
const page = (items: Usuario[], totalCount = items.length, pageNumber = 1): ApiResponse<PagedResult<Usuario>> =>
  ({success: true, message: '', errors: [], data: {items, totalCount, page: pageNumber, pageSize: 100,
    totalPages: Math.ceil(totalCount / 100)}});

describe('Usuarios: listado autorizado, paginacion y recuperacion', () => {
  let c: UsuariosComponent;
  const api = {getPaged: vi.fn(), getAll: vi.fn(), updateEstado: vi.fn()};
  const roles = {getAll: vi.fn()};
  const empresas = {getAll: vi.fn()};
  const permisos = {esAdministrador: admin, puede: (modulo: string, accion: string) =>
    modulo === 'Usuarios' && (accion === 'Ver' ? read() : edit())};
  const auth = {isAuthenticated: () => true};
  const snack = {open: vi.fn()};
  beforeEach(() => {
    vi.resetAllMocks();
    ctx.set(empresa(1)); read.set(true); edit.set(true); admin.set(true);
    api.getPaged.mockReturnValue(of(page([row(7),row(8)])));
    roles.getAll.mockReturnValue(of({success:true,data:[]}));
    TestBed.configureTestingModule({providers: [
      {provide: UsuarioService,useValue:api},{provide: RolService,useValue:roles},
      {provide: EmpresaService,useValue:empresas},{provide: PermisosRuntimeService,useValue:permisos},
      {provide: TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide: AuthService,useValue:auth},{provide: MatSnackBar,useValue:snack},
      {provide: MatDialog,useValue:{open:vi.fn()}}
    ]});
    c = TestBed.runInInjectionContext(() => new UsuariosComponent(
      api as unknown as UsuarioService, roles as unknown as RolService, empresas as unknown as EmpresaService,
      permisos as unknown as PermisosRuntimeService, auth as unknown as AuthService, snack as unknown as MatSnackBar));
    c.ngOnInit();
  });
  it('conserva un resultado vacio real sin consultar el listado general', () => {
    api.getPaged.mockReturnValueOnce(of(page([])));
    c.cargar();
    expect(c.usuarios()).toEqual([]);
    expect(c.datosVigentes()).toBe(true);
    expect(c.errorListado()).toBeNull();
    expect(api.getAll).not.toHaveBeenCalled();
  });
  it('distingue error, envoltura fallida y respuesta vacia de una lista vacia valida', () => {
    api.getPaged.mockReturnValueOnce(throwError(() => ({status:403})));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
    expect(c.datosVigentes()).toBe(false);
    api.getPaged.mockReturnValueOnce(of({...page([]),success:false}));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
    api.getPaged.mockReturnValueOnce(EMPTY);
    c.cargar();
    expect(c.loading()).toBe(false);
    expect(c.errorListado()).toBeTruthy();
    expect(api.getAll).not.toHaveBeenCalled();
    c.cargar();
    expect(c.usuarios()).toHaveLength(2);
    expect(c.errorListado()).toBeNull();
  });
  it('rechaza paginas incompatibles y filas duplicadas', () => {
    api.getPaged.mockReturnValueOnce(of(page([row(8),row(8)])));
    c.cargar();
    expect(c.usuarios()).toEqual([]);
    expect(c.errorListado()).toBeTruthy();
    api.getPaged.mockReturnValueOnce(of(page([row(8)],1,2)));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
  });
  it('permite recorrer mas de cien registros sin truncar el total', () => {
    api.getPaged.mockReturnValueOnce(of(page(Array.from({length:100},(_,i)=>row(i+1)),101)));
    c.cargar();
    expect(c.total()).toBe(101);
    expect(c.paginas()).toBe(2);
    api.getPaged.mockReturnValueOnce(of(page([row(101)],101,2)));
    c.cambiarPagina(1);
    expect(c.pagina()).toBe(2);
    expect(c.usuarios()).toEqual([row(101)]);
    expect(api.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:2,pageSize:100}));
  });
  it('ignora una respuesta anterior que llega despues de una consulta nueva', () => {
    const late = new Subject<ApiResponse<PagedResult<Usuario>>>();
    api.getPaged.mockReturnValueOnce(late);
    c.cargar();
    api.getPaged.mockReturnValueOnce(of(page([row(42)])));
    c.cargar();
    late.next(page([row(99)]));late.complete();
    expect(c.usuarios()).toEqual([row(42)]);
  });
  it('revoca visibilidad ante cambio de empresa y denegacion de permiso', () => {
    const late = new Subject<ApiResponse<PagedResult<Usuario>>>();
    api.getPaged.mockReturnValueOnce(late);
    c.cargar();
    ctx.set(empresa(2));
    late.next(page([row(99)]));late.complete();
    expect(c.usuarios()).toEqual([]);
    c.cargar();
    read.set(false);
    expect(c.usuarios()).toEqual([]);
    const previous = api.getPaged.mock.calls.length;
    c.cargar();
    expect(api.getPaged).toHaveBeenCalledTimes(previous);
  });

  it('limpia el filtro y restablece la primera pagina', () => {
    c.pagina.set(2);
    c.estadoFiltro.set('bloqueados');
    c.buscador.setValue('fixture', {emitEvent:false});
    c.limpiarFiltros();
    expect(c.pagina()).toBe(1);
    expect(c.buscador.value).toBe('');
    expect(c.estadoFiltro()).toBe('todos');
    expect(c.usuarios()).toHaveLength(2);
    expect(api.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:1,search:undefined}));
  });
  it('rechaza una pagina truncada incluso cuando contiene algunas filas', () => {
    api.getPaged.mockReturnValueOnce(of(page([row(8)], 2)));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
    expect(c.usuarios()).toEqual([]);
    expect(c.total()).toBe(0);
  });
  it('recupera una pagina desaparecida sin aceptar filas incompatibles', () => {
    api.getPaged.mockReturnValueOnce(of(page(Array.from({length:100},(_,i)=>row(i+1)),101)));
    c.cargar();
    api.getPaged.mockReturnValueOnce(of(page([],1,2)));
    api.getPaged.mockReturnValueOnce(of(page([row(7)],1,1)));
    c.cambiarPagina(1);
    expect(c.pagina()).toBe(1);
    expect(c.usuarios()).toEqual([row(7)]);
    expect(c.errorListado()).toBeNull();
  });
  it('limpiar filtros invalida la consulta diferida sin duplicarla', () => {
    vi.useFakeTimers();
    try {
      c.buscador.setValue('otra consulta');
      const anteriores = api.getPaged.mock.calls.length;
      c.limpiarFiltros();
      expect(api.getPaged).toHaveBeenCalledTimes(anteriores+1);
      vi.advanceTimersByTime(400);
      expect(api.getPaged).toHaveBeenCalledTimes(anteriores+1);
      expect(c.usuarios()).toHaveLength(2);
    } finally { vi.useRealTimers(); }
  });
  it('mantiene lectura pero oculta operaciones que requieren administrador empresarial', () => {
    admin.set(false);
    expect(c.usuarios()).toHaveLength(2);
    expect(c.puedeCrear()).toBe(false);
    expect(c.puedeEditar()).toBe(false);
    expect(c.puedeCambiarEstado(row(8))).toBe(false);
    expect(c.puedeBloquearUsuario(row(8))).toBe(false);
    expect(c.puedeGestionarEmpresas()).toBe(false);
    expect(c.puedeEliminar()).toBe(false);
  });
  it('identifica la propia cuenta por id y revoca controles al retirar permisos', () => {
    expect(c.esUsuarioActual({...row(7),nombreUsuario:'renombrado'})).toBe(true);
    expect(c.puedeCambiarEstado(row(7))).toBe(false);
    expect(c.puedeCambiarEstado(row(8))).toBe(true);
    edit.set(false);
    expect(c.puedeCambiarEstado(row(8))).toBe(false);
    expect(c.puedeEditar()).toBe(false);
  });
});
