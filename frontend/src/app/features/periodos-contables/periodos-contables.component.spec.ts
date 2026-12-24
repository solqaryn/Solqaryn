import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EstadoPeriodoContable, PeriodoContable } from '../../core/models/periodo-contable.model';
import { PeriodoContableService } from '../../core/services/periodo-contable.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PeriodosContablesComponent } from './periodos-contables.component';

describe('QA — períodos contables: rechazos de la API', () => {
  const periodo: PeriodoContable = { id: 1, fechaInicio: '2026-11-01', fechaFin: '2026-11-30', estado: EstadoPeriodoContable.Abierto, cerradoEnUtc: null };
  const respuesta = <T>(data: T, success = true, message = '') => ({ success, message, errors: [], data });
  const service = { getPaged: vi.fn(), getById: vi.fn(), create: vi.fn(), cerrar: vi.fn() };
  const snack = { open: vi.fn() };
  const alerts = { confirmar: vi.fn(async () => true) };
  const permisos = { puede: vi.fn(() => true) };
  let component: PeriodosContablesComponent;
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  beforeEach(() => {
    vi.clearAllMocks();
    contexto.set(inicial);
    service.getById.mockReturnValue(of(respuesta({ ...periodo, estado: EstadoPeriodoContable.Cerrado, cerradoEnUtc: '2026-12-08T12:00:00Z' })));
    permisos.puede.mockReturnValue(true);
    alerts.confirmar.mockResolvedValue(true);
    service.getPaged.mockReturnValue(of(respuesta({ items: [periodo], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 })));
    TestBed.configureTestingModule({ providers: [
      FormBuilder, { provide: MatSnackBar, useValue: snack },
      { provide: PeriodoContableService, useValue: service },
      { provide: PermisosRuntimeService, useValue: permisos },
      { provide: AppAlertService, useValue: alerts }, { provide: TenantContextService, useValue: { contextoVerificado: contexto } }
    ] });
    component = TestBed.runInInjectionContext(() => new PeriodosContablesComponent());
    component.ngOnInit();
  });
  it('no interpreta un listado rechazado como datos válidos', () => {
    service.getPaged.mockReturnValue(of(respuesta({ items: [periodo], totalPages: 2 }, false, 'Consulta rechazada.')));
    component.cargar();
    expect(component.periodos()).toEqual([]);
    expect(component.totalPages()).toBe(1);
    expect(component.errorConsulta()).toBe('Consulta rechazada.');
    expect(component.loading()).toBe(false);
    expect(snack.open).toHaveBeenCalledWith('Consulta rechazada.', 'Cerrar', { duration: 4000 });
  });
  it('cancela la consulta anterior, distingue error y vacío y recupera los filtros', () => {
    const anterior = new Subject<ReturnType<typeof respuesta>>();
    service.getPaged.mockReturnValueOnce(anterior);
    component.cargar();
    expect(component.periodos()).toEqual([]);
    expect(component.loading()).toBe(true);
    component.filtros.controls.fechaDesde.setValue('2026-11-01');
    service.getPaged.mockReturnValueOnce(of(respuesta({ items: {}, page: 1, pageSize: 20, totalCount: 0, totalPages: 0 })));
    component.aplicarFiltros();
    expect(anterior.observed).toBe(false);
    expect(component.errorConsulta()).toBeTruthy();
    service.getPaged.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.cargar();
    expect(component.errorConsulta()).toBeTruthy();
    service.getPaged.mockReturnValueOnce(of(respuesta({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 })));
    component.cargar();
    expect(component.errorConsulta()).toBeNull();
    expect(component.periodos()).toEqual([]);
    expect(component.loading()).toBe(false);
    service.getPaged.mockReturnValueOnce(of(respuesta({ items: [periodo], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 })));
    component.cargar();
    expect(component.periodos()).toEqual([periodo]);
    expect(component.filtros.controls.fechaDesde.value).toBe('2026-11-01');
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ fechaDesde: '2026-11-01' }));
    component.ngOnDestroy();
  });

  it('preserva el alta si la API rechaza el período y no anuncia éxito', async () => {
    component.mostrarAlta.set(true);
    component.alta.setValue({ fechaInicio: periodo.fechaInicio, fechaFin: periodo.fechaFin });
    service.create.mockReturnValue(of(respuesta(null, false, 'Período superpuesto.')));
    service.getPaged.mockClear();
    await component.crear();
    expect(component.mostrarAlta()).toBe(true);
    expect(component.alta.controls.fechaInicio.value).toBe(periodo.fechaInicio);
    expect(component.guardando()).toBe(false);
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('Período superpuesto.', 'Cerrar', { duration: 5000 });
  });
  it('no confirma cierre rechazado ni envía otro cierre sin autorización', async () => {
    service.cerrar.mockReturnValue(of(respuesta(null, false, 'Cierre rechazado.')));
    service.getPaged.mockClear();
    await component.cerrar(periodo);
    expect(component.cerrandoId()).toBeNull();
    expect(component.periodos()).toEqual([periodo]);
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('Cierre rechazado.', 'Cerrar', { duration: 5000 });
    permisos.puede.mockReturnValue(false);
    await component.cerrar(periodo);
    expect(service.cerrar).toHaveBeenCalledTimes(1);
  });

  it('envía límites UTC explícitos, bloquea acciones simultáneas y preserva alta rechazada', async () => {
    component.mostrarAlta.set(true);
    component.alta.setValue({ fechaInicio: periodo.fechaInicio, fechaFin: periodo.fechaFin });
    const pending = new Subject<ReturnType<typeof respuesta>>();
    service.create.mockReturnValue(pending);
    await component.crear();
    expect(service.create).toHaveBeenCalledExactlyOnceWith({ fechaInicio: '2026-11-01T00:00:00Z', fechaFin: '2026-11-30T23:59:59.999999Z' });
    expect(component.alta.disabled).toBe(true);
    await component.crear();
    await component.cerrar(periodo);
    expect(service.create).toHaveBeenCalledTimes(1);
    expect(service.cerrar).not.toHaveBeenCalled();
    pending.next(respuesta({ ...periodo, id: 0 }));
    expect(component.alta.enabled).toBe(true);
    expect(component.mostrarAlta()).toBe(true);
    expect(component.guardando()).toBe(false);
  });
  it('cancelar la confirmación no escribe y el cierre confirmado recarga la primera página', async () => {
    alerts.confirmar.mockResolvedValueOnce(false);
    await component.cerrar(periodo);
    expect(service.cerrar).not.toHaveBeenCalled();
    expect(component.cerrandoId()).toBeNull();
    component.page.set(2);
    service.cerrar.mockReturnValue(of(respuesta({})));
    await component.cerrar(periodo);
    expect(service.cerrar).toHaveBeenCalledExactlyOnceWith(periodo.id);
    expect(component.page()).toBe(1);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
  });
  it('valida intervalo de filtro y consulta todo el día final', () => {
    service.getPaged.mockClear();
    component.filtros.setValue({ fechaDesde: '2026-12-02', fechaHasta: '2026-12-01', estado: null });
    component.aplicarFiltros();
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(component.errorConsulta()).toContain('fecha inicial');
    component.filtros.controls.fechaHasta.setValue('2026-12-02');
    component.aplicarFiltros();
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ fechaHasta: '2026-12-02T23:59:59.999999Z' }));
    component.limpiarFiltros();
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ fechaDesde: undefined, fechaHasta: undefined, estado: undefined, page: 1 }));
  });
  it('rechaza paginación inconsistente y un período cerrado sin fecha de cierre', () => {
    for (const datos of [
      { items: [periodo, periodo], page: 1, pageSize: 20, totalCount: 2, totalPages: 1 },
      { items: [periodo], page: 2, pageSize: 20, totalCount: 1, totalPages: 1 },
      { items: [{ ...periodo, estado: EstadoPeriodoContable.Cerrado }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 }
    ]) {
      service.getPaged.mockReturnValueOnce(of(respuesta(datos)));
      component.cargar();
      expect(component.periodos()).toEqual([]);
      expect(component.errorConsulta()).toBeTruthy();
    }
  });
  it('no anuncia cierre si la lectura persistida todavía indica abierto', async () => {
    service.cerrar.mockReturnValueOnce(of(respuesta({})));
    service.getById.mockReturnValueOnce(of(respuesta(periodo)));
    service.getPaged.mockClear();
    await component.cerrar(periodo);
    expect(service.getById).toHaveBeenCalledWith(periodo.id);
    expect(component.cerrandoId()).toBeNull();
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('No se pudo verificar el cierre. Consulta el período antes de reintentar.', 'Cerrar', { duration: 5000 });
  });
  it('no cierra un período si cambia la empresa durante la confirmación', async () => {
    alerts.confirmar.mockImplementationOnce(async () => { contexto.set({ ...inicial, empresaId: 2 }); return true; });
    await component.cerrar(periodo);
    expect(service.cerrar).not.toHaveBeenCalled();
    expect(component.periodos()).toEqual([]);
    expect(component.puedeCrear()).toBe(false);
    expect(component.puedeCerrar()).toBe(false);
  });
  it('recupera una página desaparecida sin perder el filtro ni aceptar metadatos incoherentes', () => {
    component.page.set(3);
    component.filtros.controls.fechaDesde.setValue('2026-11-01');
    service.getPaged.mockReturnValueOnce(of(respuesta({ items: [], page: 3, pageSize: 20, totalCount: 1, totalPages: 1 })))
      .mockReturnValueOnce(of(respuesta({ items: [periodo], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 })));
    component.cargar();
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, fechaDesde: '2026-11-01' }));
    expect(component.page()).toBe(1);
    expect(component.periodos()).toEqual([periodo]);
    expect(component.errorConsulta()).toBeNull();
  });

  it('rechaza apertura, descarte y creación sin modificar la fecha ni enviar POST', async () => {
    alerts.confirmar.mockResolvedValueOnce(false);
    await component.alternarAlta();expect(component.mostrarAlta()).toBe(false);
    await component.alternarAlta();component.alta.patchValue({fechaInicio:'2098-01-01',fechaFin:'2098-01-31'});
    alerts.confirmar.mockResolvedValueOnce(false);
    await component.crear();expect(service.create).not.toHaveBeenCalled();
    alerts.confirmar.mockResolvedValueOnce(false);await component.alternarAlta();
    expect(component.mostrarAlta()).toBe(true);
    expect(component.alta.controls.fechaInicio.value).toBe('2098-01-01');
    await component.alternarAlta();expect(component.mostrarAlta()).toBe(false);
    expect(service.create).not.toHaveBeenCalled();
  });
});
