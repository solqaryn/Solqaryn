import { signal } from '@angular/core';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { TenantContextService, type TenantContextoVerificado } from '../../../core/auth/tenant-context.service';
import { FormBuilder } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EvaluacionesProveedorComponent } from './evaluaciones-proveedor.component';
import { EvaluacionProveedorService } from '../../../services/evaluacion-proveedor.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import type { EvaluacionProveedor } from '../../../core/models/evaluacion-proveedor.model';
import type { ApiResponse } from '../../../core/models/api-response.model';

const a: EvaluacionProveedor = { id: 1, proveedorId: 2, ordenCompraId: 3, recepcionCompraId: 4,
  fechaEsperadaUtc: '2026-12-10T00:00:00Z', fechaRecepcionUtc: '2026-12-03T00:00:00Z',
  cantidadOrdenada: 4, cantidadAceptada: 4, cantidadDanada: 0, cantidadSobrante: 0 };
const b = { ...a, id: 5, recepcionCompraId: 6 };
const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
const pagina = (items: EvaluacionProveedor[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0 });

describe('EvaluacionesProveedorComponent estados, integridad y permisos', () => {
  let component: EvaluacionesProveedorComponent;
  const service = { getPaged: vi.fn(), getById: vi.fn(), generarPorRecepcion: vi.fn() };
  const snack = { open: vi.fn() };
  const permisos = { puede: vi.fn() };
  const inicial: TenantContextoVerificado={empresaId:1,usuarioId:1,rolId:1,rolNombre:"QA",esAdministrador:true};
  const contexto=signal<TenantContextoVerificado|null>(inicial);
  const confirmar=vi.fn(async()=>true);
  beforeEach(() => {
    vi.resetAllMocks();
    contexto.set(inicial); confirmar.mockResolvedValue(true);
    permisos.puede.mockReturnValue(true);
    service.getPaged.mockReturnValue(of(ok(pagina([a, b]))));
    service.getById.mockReturnValue(of(ok(a)));
    TestBed.configureTestingModule({providers: [
      FormBuilder,
      {provide: EvaluacionProveedorService, useValue: service},
      {provide: PermisosRuntimeService, useValue: permisos},
      {provide: TenantContextService, useValue: {contextoVerificado:contexto}},
      {provide: AppAlertService, useValue: {confirmar}},
      {provide: MatSnackBar, useValue: snack}
    ]});
    component = TestBed.runInInjectionContext(() => new EvaluacionesProveedorComponent());
    component.ngOnInit();
  });

  it('no consulta con identificadores inválidos ni rango invertido y recupera al limpiar', () => {
    service.getPaged.mockClear();
    for (const id of [0, -1, 1.5, 2147483648]) {
      component.filtros.controls.proveedorId.setValue(id);
      component.aplicarFiltros();
      expect(component.error()).toContain('identificadores');
      expect(component.evaluaciones()).toEqual([]);
    }
    component.filtros.patchValue({ proveedorId: null, desde: '2026-12-31', hasta: '2026-01-01' });
    component.aplicarFiltros();
    expect(component.error()).toContain('rango');
    expect(service.getPaged).not.toHaveBeenCalled();
    component.limpiarFiltros();
    expect(component.evaluaciones()).toEqual([a,b]);
  });

  it('rechaza páginas incorrectas, duplicadas o ajenas al filtro sin mostrar resultados', () => {
    for (const invalid of [{...pagina([a]),page:2}, {...pagina([a]),totalCount:2}, pagina([a,a])]) {
      service.getPaged.mockReturnValueOnce(of(ok(invalid)));
      component.cargar();
      expect(component.error()).toBeTruthy();
      expect(component.evaluaciones()).toEqual([]);
    }
    component.filtros.controls.proveedorId.setValue(99);
    service.getPaged.mockReturnValueOnce(of(ok(pagina([a]))));
    component.aplicarFiltros();
    expect(component.error()).toBeTruthy();
    component.limpiarFiltros();
    expect(component.error()).toBe('');
    expect(component.evaluaciones()).toEqual([a,b]);
  });

  it('cancela el detalle anterior, rechaza identidad incorrecta y reintenta el detalle vigente', () => {
    const late = new Subject<ApiResponse<EvaluacionProveedor>>();
    service.getById.mockReturnValueOnce(late).mockReturnValueOnce(of(ok(a))).mockReturnValueOnce(of(ok(b)));
    component.verDetalle(a.id);
    component.verDetalle(b.id);
    expect(late.observed).toBe(false);
    expect(component.seleccionada()).toBeNull();
    expect(component.detalleError()).toBeTruthy();
    component.reintentarDetalle();
    expect(service.getById).toHaveBeenLastCalledWith(b.id);
    expect(component.seleccionada()).toEqual(b);
    component.aplicarFiltros();
    expect(component.seleccionada()).toBeNull();
  });

  it('no declara éxito con envelope rechazado ni permite una generación simultánea', async () => {
    component.generarForm.controls.recepcionCompraId.setValue(a.recepcionCompraId);
    const pending = new Subject<ApiResponse<EvaluacionProveedor>>();
    service.generarPorRecepcion.mockReturnValueOnce(pending);
    await component.generar();
    await component.generar();
    expect(service.generarPorRecepcion).toHaveBeenCalledTimes(1);
    pending.next({...ok(a),success:false});pending.complete();
    expect(component.generarForm.controls.recepcionCompraId.value).toBe(a.recepcionCompraId);
    expect(component.generando()).toBe(false);
    expect(snack.open).toHaveBeenLastCalledWith('No fue posible generar la evaluación.', 'Cerrar', expect.anything());
    service.generarPorRecepcion.mockReturnValueOnce(of(ok(b)));
    await component.generar();
    expect(component.generarForm.controls.recepcionCompraId.value).toBe(a.recepcionCompraId);
    service.generarPorRecepcion.mockReturnValueOnce(of(ok(a)));
    await component.generar();
    expect(component.generarForm.controls.recepcionCompraId.value).toBeNull();
    expect(service.getById).toHaveBeenCalledWith(a.id);
    expect(component.seleccionada()).toEqual(a);
  });

  it('bloquea lectura y generación si se revocan los permisos y sanitiza errores', async () => {
    service.getPaged.mockReturnValueOnce(throwError(() => ({error:{detail:'SQLSTATE'}})));
    component.cargar();
    expect(component.error()).toBe('No fue posible cargar las evaluaciones.');
    permisos.puede.mockReturnValue(false);
    service.getPaged.mockClear();
    component.cargar();
    component.verDetalle(a.id);
    component.generarForm.controls.recepcionCompraId.setValue(a.recepcionCompraId);
    await component.generar();
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.generarPorRecepcion).not.toHaveBeenCalled();
  });
  it('conserva filtros y detalle durante la generación y recupera la navegación al concluir', async () => {
    component.filtros.controls.proveedorId.setValue(a.proveedorId);
    component.aplicarFiltros();
    component.verDetalle(a.id);
    component.generarForm.controls.recepcionCompraId.setValue(a.recepcionCompraId);
    const pending = new Subject<ApiResponse<EvaluacionProveedor>>();
    service.generarPorRecepcion.mockReturnValueOnce(pending);
    await component.generar();
    service.getPaged.mockClear();
    service.getById.mockClear();
    component.aplicarFiltros();
    component.limpiarFiltros();
    component.cargar();
    component.cambiarPagina(1);
    component.verDetalle(b.id);
    await component.generar();
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.generarPorRecepcion).toHaveBeenCalledTimes(1);
    expect(component.seleccionada()).toEqual(a);
    expect(component.filtros.controls.proveedorId.value).toBe(a.proveedorId);
    pending.next(ok(a));
    pending.complete();
    expect(component.generando()).toBe(false);
    expect(component.generarForm.controls.recepcionCompraId.value).toBeNull();
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(service.getById).toHaveBeenCalledWith(a.id);
    expect(component.seleccionada()).toEqual(a);
  });

  it('recupera la primera página al desaparecer la última y mantiene la nueva lectura', () => {
    const initial = Array.from({ length: 20 }, (_, i) => ({ ...a, id: i + 1 }));
    service.getPaged.mockReturnValueOnce(of(ok({ ...pagina(initial), totalCount: 21, totalPages: 2 })));
    component.cargar();
    const pending = new Subject<ApiResponse<ReturnType<typeof pagina>>>();
    service.getPaged.mockReturnValueOnce(of(ok({ ...pagina([]), page: 2 }))).mockReturnValueOnce(pending);
    component.cambiarPagina(2);
    expect(component.page).toBe(1);
    expect(component.loading()).toBe(true);
    expect(pending.observed).toBe(true);
    pending.next(ok(pagina([a])));
    pending.complete();
    expect(component.error()).toBe('');
    expect(component.evaluaciones()).toEqual([a]);
    expect(component.totalCount()).toBe(1);
    expect(component.loading()).toBe(false);
  });


  it('no genera al rechazar ni al aceptar tras cambiar de empresa', async () => {
    component.generarForm.controls.recepcionCompraId.setValue(a.recepcionCompraId);
    confirmar.mockResolvedValueOnce(false);await component.generar();
    expect(service.generarPorRecepcion).not.toHaveBeenCalled();
    expect(component.generarForm.controls.recepcionCompraId.value).toBe(a.recepcionCompraId);
    let aceptar!: (v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=component.generar();contexto.set({...inicial,empresaId:2});aceptar(true);await pendiente;
    expect(service.generarPorRecepcion).not.toHaveBeenCalled();
    expect(component.contextoVigente()).toBe(false);
  });
});
