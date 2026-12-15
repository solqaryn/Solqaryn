import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EstadoFinanciero, TipoEstadoFinanciero } from '../../core/models/estado-financiero.model';
import { EstadoFinancieroService } from '../../services/estado-financiero.service';
import { EstadosFinancierosComponent } from './estados-financieros.component';

describe('QA lote 47: estados financieros, contexto y filtros', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 7, rolId: 1, rolNombre: 'QA', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permiso = signal(true);
  const service = { generar: vi.fn() };
  const linea = { cuentaContableId: 3, cuentaCodigo: 'QA', cuentaNombre: 'Cuenta', saldo: 5, esRaiz: false };
  const reporte: EstadoFinanciero = { nombre: 'Balance General', fechaInicio: '2026-01-01T00:00:00',
    fechaFin: '2026-01-31T23:59:59.999999', lineas: [linea], totales: [{ etiqueta: 'Total', valor: 5 }] };
  const ok = (data: unknown) => ({ success: true, data, message: '', errors: [] });
  beforeEach(() => {
    vi.resetAllMocks(); contexto.set(inicial); permiso.set(true);
    service.generar.mockReturnValue(of(ok(reporte)));
    TestBed.configureTestingModule({ imports: [EstadosFinancierosComponent], providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: { puede: (m: string, a: string) => permiso() && m === 'Finanzas' && a === 'Ver' } },
      { provide: EstadoFinancieroService, useValue: service },
    ] });
  });
  function crear() {
    const fixture = TestBed.createComponent(EstadosFinancierosComponent);
    fixture.detectChanges(); fixture.componentInstance.form.patchValue({ periodoContableId: 42 });
    return fixture;
  }
  it('consulta el periodo y cancela resultado al editar cualquier filtro', () => {
    const c = crear().componentInstance; c.generar();
    expect(service.generar).toHaveBeenCalledWith(TipoEstadoFinanciero.BalanceGeneral, { periodoContableId: 42 });
    expect(c.resultado).toEqual(reporte); c.form.patchValue({ tipo: TipoEstadoFinanciero.LibroMayor });
    expect(c.resultado).toBeNull();
  });
  it('cancela una respuesta anterior y conserva solo el nuevo rango', () => {
    const c = crear().componentInstance; const anterior = new Subject<unknown>();
    service.generar.mockReturnValueOnce(anterior); c.generar(); expect(c.loading).toBe(true);
    c.form.patchValue({ modo: 'rango', fechaDesde: '2026-01-01', fechaHasta: '2026-01-31' });
    c.cambiarModo(); expect(c.loading).toBe(false); c.generar();
    anterior.next(ok({ ...reporte, nombre: 'Anterior' })); anterior.complete();
    expect(c.resultado).toEqual(reporte); expect(c.loading).toBe(false);
    expect(service.generar).toHaveBeenLastCalledWith(TipoEstadoFinanciero.BalanceGeneral, { fechaDesde: '2026-01-01T00:00:00Z', fechaHasta: '2026-01-31T23:59:59.999999Z' });
  });
  it('incluye el dia final completo incluso en un rango de un solo dia y rechaza limites recortados', () => {
    const c = crear().componentInstance;
    c.form.patchValue({ modo: 'rango', fechaDesde: '2026-01-31', fechaHasta: '2026-01-31' });
    const unDia = { ...reporte, fechaInicio: '2026-01-31T00:00:00Z', fechaFin: '2026-01-31T23:59:59.999999Z' };
    for (const fechaFin of ['2026-01-31T00:00:00Z', '2026-01-31T23:59:59.999998Z', '2026-02-01T00:00:00Z']) {
      service.generar.mockReturnValueOnce(of(ok({ ...unDia, fechaFin })));
      c.generar(); expect(c.resultado).toBeNull(); expect(c.error).toBeTruthy();
    }
    service.generar.mockReturnValueOnce(of(ok(unDia))); c.generar();
    expect(service.generar).toHaveBeenLastCalledWith(TipoEstadoFinanciero.BalanceGeneral, {
      fechaDesde: '2026-01-31T00:00:00Z', fechaHasta: '2026-01-31T23:59:59.999999Z',
    });
    expect(c.resultado).toEqual(unDia); expect(c.error).toBe('');
  });
  it('rechaza periodos fraccionarios, desbordados y fechas inexistentes sin llamadas', () => {
    const c = crear().componentInstance;
    for (const id of [0, 1.5, 2147483648, NaN]) {
      c.form.patchValue({ periodoContableId: id }); c.generar(); expect(c.error).toBeTruthy();
    }
    c.form.patchValue({ modo: 'rango', fechaDesde: '2026-02-30', fechaHasta: '2026-03-01' }); c.generar();
    expect(c.error).toBeTruthy();
    c.form.patchValue({ fechaDesde: '2026-03-02' }); c.generar(); expect(c.error).toBeTruthy();
    expect(service.generar).not.toHaveBeenCalled();
  });
  it('reconoce las seis opciones y evita duplicar consultas pendientes', () => {
    const c = crear().componentInstance;
    for (const [tipo] of c.tipos) {
      c.form.patchValue({ tipo }); c.generar(); expect(service.generar).toHaveBeenLastCalledWith(tipo, { periodoContableId: 42 });
    }
    service.generar.mockReturnValueOnce(new Subject<unknown>()); c.generar(); c.generar();
    expect(service.generar).toHaveBeenCalledTimes(7);
  });
  it('recupera respuestas vacias, errores y contratos incoherentes sin filtrar detalles', () => {
    const c = crear().componentInstance;
    for (const response of [EMPTY, throwError(() => new Error('DETALLE_PRIVADO')), of({ success: false, message: 'DETALLE_PRIVADO' }),
      of(ok(null)), of(ok({ ...reporte, lineas: null })), of(ok({ ...reporte, lineas: [{ ...linea, saldo: NaN }] }))]) {
      service.generar.mockReturnValueOnce(response); c.generar(); expect(c.resultado).toBeNull();
      expect(c.loading).toBe(false); expect(c.error).toBe('No fue posible generar el estado financiero. Intente nuevamente.');
    }
    c.generar(); expect(c.resultado).toEqual(reporte); expect(c.error).toBe('');
  });
  it('representa el vacio real y todas las filas con identificadores repetidos', () => {
    const f = crear(); const c = f.componentInstance;
    service.generar.mockReturnValueOnce(of(ok({ ...reporte, lineas: [], totales: [] })));
    c.generar(); f.detectChanges(); expect(f.nativeElement.querySelector('.empty')).not.toBeNull();
    for (const [tipo, filas] of [
      [TipoEstadoFinanciero.LibroDiario, [linea, { ...linea, cuentaNombre: 'Otro asiento' }]],
      [TipoEstadoFinanciero.FlujoEfectivo, [0, 1, 2].map(i => ({ ...linea, cuentaContableId: 0, cuentaCodigo: 'FLUJO-' + i }))],
    ] as const) {
      c.form.patchValue({ tipo }); service.generar.mockReturnValueOnce(of(ok({ ...reporte, lineas: filas })));
      c.generar(); f.detectChanges(); expect(f.nativeElement.querySelectorAll('tbody tr').length).toBe(filas.length);
    }
  });
  it('oculta resultados y evita nuevas consultas cuando se pierde permiso', () => {
    const f = crear(); const c = f.componentInstance; c.generar(); f.detectChanges();
    expect(f.nativeElement.querySelector('.result')).not.toBeNull(); permiso.set(false); f.detectChanges();
    expect(c.resultado).toBeNull(); expect(f.nativeElement.querySelector('.result')).toBeNull();
    c.generar(); expect(service.generar).toHaveBeenCalledTimes(1);
  });
  it('descarta una respuesta tardia al cambiar la empresa', () => {
    const c = crear().componentInstance; const anterior = new Subject<unknown>();
    service.generar.mockReturnValueOnce(anterior); c.generar(); contexto.set({ ...inicial, empresaId: 8 });
    anterior.next(ok(reporte)); anterior.complete(); c.generar();
    expect(c.resultado).toBeNull(); expect(c.loading).toBe(false); expect(c.error).toContain('contexto');
    expect(service.generar).toHaveBeenCalledTimes(1);
  });
});
