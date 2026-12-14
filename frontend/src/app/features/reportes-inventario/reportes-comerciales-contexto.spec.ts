import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ReporteVentasService } from '../../core/services/reporte-ventas.service';
import { ReporteComprasService } from '../../core/services/reporte-compras.service';
import { ReporteRentabilidadService } from '../../core/services/reporte-rentabilidad.service';
import { ReportesVentasComponent } from '../reportes-ventas/reportes-ventas.component';
import { ReportesComprasComponent } from '../reportes-compras/reportes-compras.component';
import { RentabilidadComponent } from '../rentabilidad/rentabilidad.component';

describe('QA lote 40: reportes comerciales', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 7, rolId: 1, rolNombre: 'QA', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permiso = signal(true);
  const ventas = { getResumen: vi.fn(), getDetalle: vi.fn() };
  const compras = { getDetalle: vi.fn() };
  const rentabilidad = { obtener: vi.fn() };
  const ok = <T>(data: T) => ({ success: true, data, message: '', errors: [] });
  const page = (items: unknown[], numero = 1, tamano = 20, total = items.length) =>
    ok({ items, page: numero, pageSize: tamano, totalCount: total, totalPages: Math.ceil(total / tamano) });
  const resumen = { importeBruto: 10, subtotal: 10, descuento: 0, impuesto: 0, total: 10, costoTotal: 4, utilidadBruta: 6 };
  const venta = { ventaId: 1, productoId: 2, numeroVenta: 'QA', productoNombre: 'Producto',
    fecha: '2026-12-14T10:00:00Z', cantidad: 1, precioUnitario: 10, costoUnitario: 4, subtotal: 10, utilidadBruta: 6 };
  const compra = { ordenCompraId: 1, ordenCompraDetalleId: 1, numeroOrden: 'QA', proveedorId: 2, proveedorNombre: 'Proveedor',
    productoId: 3, moneda: 'HNL', fechaCreacionUtc: '2026-12-14T10:00:00Z', cantidadOrdenada: 2,
    precioUnitarioOrdenado: 4, cantidadRecibida: 0, cantidadAceptada: 0, cantidadDanada: 0, cantidadFaltante: 0,
    cantidadSobrante: 0, cantidadDevueltaEfectiva: 0 };
  const margen = { agrupacionId: 1, agrupacion: 'Vendedor', nombre: 'QA', venta: 10, costo: 4, utilidadBruta: 6,
    incluyeDescuentoEncabezadoEnUtilidad: false, semantica: 'Utilidad absoluta' };
  beforeEach(() => {
    vi.resetAllMocks(); contexto.set(inicial); permiso.set(true);
    ventas.getResumen.mockReturnValue(of(ok(resumen)));
    ventas.getDetalle.mockReturnValue(of(page([venta])));
    compras.getDetalle.mockReturnValue(of(page([compra], 1, 50)));
    rentabilidad.obtener.mockReturnValue(of(ok([margen])));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: { puede: (_modulo: string, accion: string) => permiso() && accion === 'Ver' } },
      { provide: ReporteVentasService, useValue: ventas },
      { provide: ReporteComprasService, useValue: compras },
      { provide: ReporteRentabilidadService, useValue: rentabilidad },
    ] });
  });
  it('ventas cancela el resumen anterior y presenta el filtro vigente', () => {
    const anterior = new Subject<unknown>(); ventas.getResumen.mockReturnValueOnce(anterior);
    const c = TestBed.runInInjectionContext(() => new ReportesVentasComponent());
    c.ngOnInit(); expect(c.cargando).toBe(true);
    c.aplicarFiltros({ page: 2, pageSize: 20, productoId: 2 });
    anterior.next(ok({ ...resumen, total: 999 })); anterior.complete();
    expect(c.resumen).toEqual(resumen); expect(c.detalle?.items).toEqual([venta]);
    expect(ventas.getDetalle).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, productoId: 2 });
  });
  it('ventas rechaza datos parciales, fila ajena y página incorrecta', () => {
    const c = TestBed.runInInjectionContext(() => new ReportesVentasComponent());
    c.ngOnInit(); expect(c.detalle?.items).toEqual([venta]);
    for (const r of [page([{ ...venta, productoId: 9 }]), page([venta], 2), { success: false, data: null }]) {
      ventas.getDetalle.mockReturnValueOnce(of(r)); c.aplicarFiltros({ page: 1, pageSize: 20, productoId: 2 });
      expect(c.detalle).toBeNull(); expect(c.resumen).toBeNull(); expect(c.error).toBeTruthy();
    }
  });
  it('ventas conserva filas legítimas del mismo producto', () => {
    ventas.getDetalle.mockReturnValue(of(page([venta, { ...venta, cantidad: 2 }])));
    const c = TestBed.runInInjectionContext(() => new ReportesVentasComponent());
    c.ngOnInit(); expect(c.detalle?.items).toHaveLength(2);
  });
  it('ventas recupera EMPTY y error sin presentar un resumen anterior', () => {
    const c = TestBed.runInInjectionContext(() => new ReportesVentasComponent()); c.ngOnInit();
    for (const r of [EMPTY, throwError(() => new Error('red'))]) {
      ventas.getResumen.mockReturnValueOnce(r); c.cargarReporte();
      expect(c.cargando).toBe(false); expect(c.error).toBeTruthy(); expect(c.resumen).toBeNull();
    }
    c.cargarReporte(); expect(c.error).toBe(''); expect(c.resumen).toEqual(resumen);
  });
  it('compras descarta respuestas anteriores al reaplicar estados', () => {
    const anterior = new Subject<unknown>(); compras.getDetalle.mockReturnValueOnce(anterior);
    const c = TestBed.runInInjectionContext(() => new ReportesComprasComponent());
    c.ngOnInit(); c.estadoFactura.setValue(2); c.aplicarEstados();
    anterior.next(page([{ ...compra, proveedorId: 9 }], 1, 50)); anterior.complete();
    expect(c.result?.items).toEqual([compra]); expect(c.state).toBe('loaded');
    expect(compras.getDetalle).toHaveBeenLastCalledWith(expect.objectContaining({ estadoFactura: 2, page: 1 }));
  });
  it('compras rechaza página incoherente, duplicados y proveedor distinto', () => {
    const c = TestBed.runInInjectionContext(() => new ReportesComprasComponent());
    for (const r of [page([compra], 2, 50), page([compra, compra], 1, 50), page([{ ...compra, proveedorId: 9 }], 1, 50)]) {
      compras.getDetalle.mockReturnValueOnce(of(r)); c.aplicarFiltros({ page: 1, pageSize: 50, proveedorId: 2 });
      expect(c.state).toBe('error'); expect(c.result).toBeNull();
    }
    c.cargar(); expect(c.state).toBe('loaded');
  });
  it('compras no ejecuta filtros inválidos y conserva el vacío real', () => {
    const c = TestBed.runInInjectionContext(() => new ReportesComprasComponent());
    c.aplicarFiltros({ page: 1, pageSize: 50, proveedorId: 1.5 });
    expect(compras.getDetalle).not.toHaveBeenCalled(); expect(c.state).toBe('error');
    compras.getDetalle.mockReturnValue(of(page([], 1, 50)));
    c.aplicarFiltros({ page: 1, pageSize: 50 }); expect(c.state).toBe('empty');
  });
  it('compras reinicia página al modificar el tamaño', () => {
    const c = TestBed.runInInjectionContext(() => new ReportesComprasComponent());
    c.ngOnInit(); compras.getDetalle.mockReturnValue(of(page([], 1, 25)));
    c.cambiarPagina({ pageIndex: 2, pageSize: 25, length: 150 });
    expect(c.filtro.page).toBe(1); expect(c.filtro.pageSize).toBe(25); expect(c.state).toBe('empty');
  });
  it('rentabilidad cambia agrupación y cancela respuestas tardías', () => {
    const anterior = new Subject<unknown>(); rentabilidad.obtener.mockReturnValueOnce(anterior);
    const c = TestBed.runInInjectionContext(() => new RentabilidadComponent()); c.ngOnInit(); c.cambiarAgrupacion('cliente');
    anterior.next(ok([{ ...margen, nombre: 'Anterior' }])); anterior.complete();
    expect(c.resultados).toEqual([margen]); expect(c.cargando).toBe(false);
    expect(rentabilidad.obtener).toHaveBeenLastCalledWith('cliente', { page: 1, pageSize: 20 });
  });
  it('rentabilidad rechaza semántica divergente y valores no numéricos', () => {
    const c = TestBed.runInInjectionContext(() => new RentabilidadComponent());
    for (const r of [ok([margen, { ...margen, semantica: 'Otra' }]), ok(null), ok([{ ...margen, costo: NaN }])]) {
      rentabilidad.obtener.mockReturnValueOnce(of(r)); c.cargar();
      expect(c.error).toBeTruthy(); expect(c.resultados).toEqual([]);
    }
    c.cargar(); expect(c.resultados).toEqual([margen]);
  });
  it('los tres reportes ocultan datos y no consultan tras revocar el permiso', () => {
    const v = TestBed.runInInjectionContext(() => new ReportesVentasComponent());
    const c = TestBed.runInInjectionContext(() => new ReportesComprasComponent());
    const r = TestBed.runInInjectionContext(() => new RentabilidadComponent());
    v.ngOnInit(); c.ngOnInit(); r.ngOnInit(); permiso.set(false);
    expect(v.resumen).toBeNull(); expect(v.detalle).toBeNull(); expect(c.result).toBeNull(); expect(r.resultados).toEqual([]);
    v.cargarReporte(); c.cargar(); r.cargar();
    expect(ventas.getResumen).toHaveBeenCalledTimes(1); expect(compras.getDetalle).toHaveBeenCalledTimes(1);
    expect(rentabilidad.obtener).toHaveBeenCalledTimes(1);
  });
  it('descarta respuesta de otra empresa', () => {
    const anterior = new Subject<unknown>(); rentabilidad.obtener.mockReturnValueOnce(anterior);
    const r = TestBed.runInInjectionContext(() => new RentabilidadComponent()); r.ngOnInit();
    contexto.set({ ...inicial, empresaId: 8 }); anterior.next(ok([margen])); anterior.complete(); r.cargar();
    expect(r.resultados).toEqual([]); expect(r.error).toBeTruthy(); expect(rentabilidad.obtener).toHaveBeenCalledTimes(1);
  });
});
