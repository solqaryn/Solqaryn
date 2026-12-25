import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardComponent } from './dashboard.component';
import { DashboardService } from '../../services/dashboard.service';
import { AutomatizacionService } from '../../services/automatizacion.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { DashboardKpiConfiguracion, DashboardResumen } from '../../core/models/dashboard.model';
import { ApiResponse } from '../../core/models/api-response.model';
import { AutomatizacionResumen } from '../../core/models/automatizacion.model';

const ok = <T>(data: T): ApiResponse<T> => ({success: true, data, message: '', errors: []});
const empresa = (empresaId: number): TenantContextoVerificado =>
  ({empresaId, usuarioId: 9, rolId: 1, rolNombre: 'Administrador', esAdministrador: true});
const summary: DashboardResumen = {
  totalProductos: 0, totalUnidades: 0, valorTotalInventario: 0, valorPotencialVenta: 0,
  totalProductosMercaderia: 0, totalProductosInsumosAdministrativos: 0,
  totalUnidadesMercaderia: 0, totalUnidadesInsumosAdministrativos: 0,
  valorInventarioCostoMercaderia: 0, valorInventarioCostoInsumosAdministrativos: 0,
  valorPotencialVentaMercaderia: 0, productosStockBajo: [], ultimosAgregados: [],
  comprasDelMes: 0, ventasDelMes: 0, ultimasCompras: [], ultimasVentas: [],
  ingresosDelMes: 0, utilidadBruta: 0, balanceOperativo: 0, cuentasPorCobrar: 0, cuentasPorPagar: 0
};
const config: DashboardKpiConfiguracion[] = [
  'INGRESOS_MES','VENTAS_MES','COMPRAS_MES','TOTAL_PRODUCTOS','TOTAL_UNIDADES',
  'VALOR_INVENTARIO','UTILIDAD_BRUTA','BALANCE_OPERATIVO','CUENTAS_POR_COBRAR',
  'CUENTAS_POR_PAGAR','PRODUCTOS_STOCK_BAJO'
].map((metricKey, orden) => ({metricKey, orden, habilitado: true}));
const resolved = (c: DashboardKpiConfiguracion[]) =>
  c.filter(x => x.habilitado).map(({metricKey, orden, etiquetaVisible}) => ({metricKey, orden, etiquetaVisible, valor: 0}));
const suggestions: AutomatizacionResumen = {versionReglas: 'fixture', generadoEnUtc: '2026-12-11T00:00:00Z',
  totalSugerencias: 0, sugerencias: []};

describe('Dashboard: recuperacion, contexto y confirmacion de preferencias', () => {
  let c: DashboardComponent;
  const ctx = signal<TenantContextoVerificado | null>(null), read = signal(true), admin = signal(true);
  const ventas = signal(true);
  const api = {getResumen: vi.fn(), getKpiConfiguracion: vi.fn(), getKpisResueltos: vi.fn(), guardarKpiConfiguracion: vi.fn()};
  const assistant = {getSugerencias: vi.fn()};
  const confirmar = vi.fn(async () => true);
  beforeEach(() => {
    TestBed.resetTestingModule();
    vi.resetAllMocks();
    confirmar.mockResolvedValue(true);
    ctx.set(empresa(1)); read.set(true); admin.set(true); ventas.set(true);
    api.getResumen.mockReturnValue(of(ok(summary)));
    api.getKpiConfiguracion.mockReturnValue(of(config));
    api.getKpisResueltos.mockReturnValue(of(resolved(config)));
    assistant.getSugerencias.mockReturnValue(of(ok(suggestions)));
    TestBed.configureTestingModule({providers: [
      {provide: DashboardService, useValue: api},
      {provide: AppAlertService, useValue: {confirmar}},
      {provide: AutomatizacionService, useValue: assistant},
      {provide: TenantContextService, useValue: {contextoVerificado: ctx}},
      {provide: PermisosRuntimeService, useValue: {esAdministrador: admin,
        puede: (modulo: string) => modulo === 'Ventas' ? ventas() : read()}}
    ]});
    c = TestBed.runInInjectionContext(() => new DashboardComponent(
      api as unknown as DashboardService, assistant as unknown as AutomatizacionService));
    c.ngOnInit();
  });
  it('recupera el resumen fallido sin mostrar un cero falso', () => {
    api.getResumen.mockReturnValueOnce(throwError(() => ({status: 503})));
    c.cargarTodo();
    expect(c.resumen()).toBeNull();
    expect(c.errorResumen()).toBe(true);
    expect(c.loading()).toBe(false);
    c.cargarTodo();
    expect(c.resumen()).toEqual(summary);
    expect(c.errorResumen()).toBe(false);
  });
  it('rechaza resumen incompatible y observables vacios', () => {
    api.getResumen.mockReturnValueOnce(of(ok({...summary, ultimasVentas: [null]})));
    c.cargarTodo();
    expect(c.resumen()).toBeNull();
    api.getResumen.mockReturnValueOnce(EMPTY);
    c.cargarTodo();
    expect(c.loading()).toBe(false);
    expect(c.errorResumen()).toBe(true);
  });
  it('oculta datos previos inmediatamente al cambiar empresa o autoridad', async () => {
    const pending = new Subject<ApiResponse<DashboardResumen>>();
    api.getResumen.mockReturnValueOnce(pending);
    c.cargarTodo();
    ctx.set(empresa(2));
    pending.next(ok(summary)); pending.complete();
    expect(c.resumen()).toBeNull();
    expect(c.kpiConfiguracion()).toEqual([]);
    expect(c.automatizacion()).toBeNull();
    c.cargarTodo();
    admin.set(false);
    expect(c.resumen()).toBeNull();
    read.set(false);
    await c.actualizarVisibilidad(config[0].metricKey, false);
    expect(api.guardarKpiConfiguracion).not.toHaveBeenCalled();
  });
  it('recalcula enlaces y no permite guardar por invocacion directa de un lector', async () => {
    ventas.set(false);
    expect(c.puedeVerVentas()).toBe(false);
    admin.set(false);
    c.cargarTodo();
    await c.actualizarVisibilidad(config[0].metricKey, false);
    expect(api.guardarKpiConfiguracion).not.toHaveBeenCalled();
  });
  it('distingue error de sugerencias de una lista realmente vacia', () => {
    assistant.getSugerencias.mockReturnValueOnce(EMPTY);
    c.cargarSugerencias();
    expect(c.errorSugerencias()).toBe(true);
    expect(c.automatizacion()).toBeNull();
    expect(c.loadingAutomatizacion()).toBe(false);
    c.cargarSugerencias();
    expect(c.errorSugerencias()).toBe(false);
    expect(c.automatizacion()?.sugerencias).toEqual([]);
  });
  it('rechaza indicadores incompletos, duplicados y recupera una lista coherente', () => {
    api.getKpisResueltos.mockReturnValueOnce(of([]));
    c.cargarKpis();
    expect(c.errorKpis()).toBe(true);
    expect(c.kpiConfiguracion()).toEqual([]);
    api.getKpiConfiguracion.mockReturnValueOnce(of([...config.slice(1),config[1]]));
    c.cargarKpis();
    expect(c.errorKpis()).toBe(true);
    c.cargarKpis();
    expect(c.errorKpis()).toBe(false);
    expect(c.kpisResueltos()).toHaveLength(11);
  });
  it('confirma una preferencia mediante acuse y lectura independiente', async () => {
    const updated = config.map((x,i) => i === 0 ? {...x, habilitado: false} : x);
    api.guardarKpiConfiguracion.mockReturnValue(of(updated));
    api.getKpiConfiguracion.mockReturnValue(of(updated));
    api.getKpisResueltos.mockReturnValue(of(resolved(updated)));
    await c.actualizarVisibilidad(config[0].metricKey, false);
    expect(api.guardarKpiConfiguracion).toHaveBeenCalledTimes(1);
    expect(c.exitoKpis()).toBe(true);
    expect(c.savingKpis()).toBe(false);
    expect(c.kpisResueltos()).toHaveLength(10);
  });
  it('bloquea otro guardado tras un readback que no confirma la preferencia', async () => {
    const updated = config.map((x,i) => i === 0 ? {...x, habilitado: false} : x);
    api.guardarKpiConfiguracion.mockReturnValue(of(updated));
    await c.actualizarVisibilidad(config[0].metricKey, false);
    expect(c.exitoKpis()).toBe(false);
    expect(c.errorKpis()).toBe(true);
    expect(c.kpisResueltos()).toEqual([]);
    await c.actualizarVisibilidad(config[1].metricKey, false);
    expect(api.guardarKpiConfiguracion).toHaveBeenCalledTimes(1);
    c.cargarKpis();
    expect(c.errorKpis()).toBe(false);
  });
  it('no procesa el acuse de una empresa anterior ni solicita su readback', async () => {
    const updated = config.map((x,i) => i === 0 ? {...x, habilitado: false} : x);
    const ack = new Subject<DashboardKpiConfiguracion[]>();
    api.guardarKpiConfiguracion.mockReturnValue(ack);
    await c.actualizarVisibilidad(config[0].metricKey, false);
    const reads = api.getKpiConfiguracion.mock.calls.length;
    ctx.set(empresa(2));
    ack.next(updated); ack.complete();
    expect(api.getKpiConfiguracion).toHaveBeenCalledTimes(reads);
    expect(c.kpiConfiguracion()).toEqual([]);
    expect(c.exitoKpis()).toBe(false);
  });

  it('rechaza visibilidad y orden sin escritura y restaura la casilla a su valor persistido', async () => {
    const input=document.createElement('input');
    input.type='checkbox';input.checked=false;
    const e=new Event('change');Object.defineProperty(e,'target',{value:input});
    confirmar.mockResolvedValue(false);
    await c.cambiarVisibilidadDesdeControl(config[0].metricKey,e);
    expect(input.checked).toBe(true);
    await c.moverKpi(config[0].metricKey,1);
    expect(confirmar).toHaveBeenCalledTimes(2);
    expect(api.guardarKpiConfiguracion).not.toHaveBeenCalled();
    expect(c.kpiConfiguracion()).toEqual(config);
    expect(c.savingKpis()).toBe(false);
  });

  it('rechaza autorización tardía de otra empresa al modificar preferencias', async () => {
    let resolver!: (v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>resolver=r));
    const pendiente=c.actualizarVisibilidad(config[0].metricKey,false);
    ctx.set(empresa(2));TestBed.tick();resolver(true);await pendiente;
    expect(api.guardarKpiConfiguracion).not.toHaveBeenCalled();
    expect(c.kpiConfiguracion()).toEqual(config);
  });
});
