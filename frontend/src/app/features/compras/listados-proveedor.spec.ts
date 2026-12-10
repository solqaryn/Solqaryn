import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { FacturasProveedorListComponent } from './facturas-proveedor/facturas-proveedor.components';
import type { FacturaProveedor } from '../../core/models/factura-proveedor.model';
import { FacturaProveedorService } from '../../services/factura-proveedor.service';
import { DevolucionesProveedorListComponent } from './devoluciones-proveedor/devoluciones-proveedor.components';
import type { DevolucionProveedor } from '../../core/models/devolucion-proveedor.model';
import { DevolucionProveedorService } from '../../services/devolucion-proveedor.service';
import { NotasCreditoProveedorListComponent } from './notas-credito-proveedor/notas-credito-proveedor.components';
import type { NotaCreditoProveedor } from '../../core/models/nota-credito-proveedor.model';
import { NotaCreditoProveedorService } from '../../services/nota-credito-proveedor.service';

function respuesta<T>(items: T[], page: number, size: number, total = items.length): ApiResponse<PagedResult<T>> {
  return { success: true, message: '', errors: [], data: { items, page, pageSize: size, totalCount: total, totalPages: Math.ceil(total / size) } };
}

describe('FacturasProveedorListComponent contrato de listado', () => {
  const fila = { id: 1, numeroFactura: 'DOC-1', proveedorId: 2, proveedorNombreSnapshot: 'Proveedor', moneda: 'HNL', total: 10, estado: 'Borrador', ordenCompraId: 3,  fechaEmisionUtc: '2026-12-10T00:00:00Z', } as FacturaProveedor;
  const servicio = { getPaged: vi.fn() };
  const permisos = { puede: vi.fn() };
  let c: FacturasProveedorListComponent;
  const pagina = (items: FacturaProveedor[], p = 1, total = items.length) => respuesta(items, p, 10, total);
  beforeEach(() => {
    vi.resetAllMocks();
    permisos.puede.mockReturnValue(true);
    servicio.getPaged.mockReturnValue(of(pagina([fila])));
    TestBed.configureTestingModule({ providers: [
      { provide: FacturaProveedorService, useValue: servicio }, { provide: PermisosRuntimeService, useValue: permisos }
    ] });
    c = TestBed.runInInjectionContext(() => new FacturasProveedorListComponent());
    c.ngOnInit();
  });

  it('rechaza duplicados, metadatos ajenos, estados ajenos y recupera la lista', () => {
    for (const invalida of [pagina([fila, fila]), { ...pagina([fila]), data: { ...pagina([fila]).data, page: 2 } },
      { ...pagina([fila]), data: { ...pagina([fila]).data, pageSize: 11 } }]) {
      servicio.getPaged.mockReturnValueOnce(of(invalida)); c.cargar();
      expect(c.error()).toBeTruthy(); expect(c.facturas()).toEqual([]);
    }
    servicio.getPaged.mockReturnValueOnce(of(pagina([{ ...fila, estado: 'Registrada' }])));
    c.filtrar('Borrador');
    expect(c.error()).toBeTruthy();
    c.cargar();
    expect(c.error()).toBeFalsy(); expect(c.facturas()).toEqual([fila]);
  });

  it('recupera una página desaparecida, preserva la nueva suscripción y bloquea páginas inválidas', () => {
    const primeras = Array.from({length:10}, (_, i) => ({ ...fila, id: i + 1 }));
    servicio.getPaged.mockReturnValueOnce(of(pagina(primeras, 1, 11))); c.cargar();
    const nueva = new Subject<ApiResponse<PagedResult<FacturaProveedor>>>();
    servicio.getPaged.mockReturnValueOnce(of(pagina([], 2, 10))).mockReturnValueOnce(nueva);
    c.pagina(2);
    expect(c.page).toBe(1); expect(c.loading()).toBe(true); expect(nueva.observed).toBe(true);
    expect(servicio.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:1,pageSize:10}));
    nueva.next(pagina([fila]));
    expect(c.facturas()).toEqual([fila]);
    const llamadas = servicio.getPaged.mock.calls.length;
    for (const p of [0, 1.5, 99]) c.pagina(p);
    expect(servicio.getPaged).toHaveBeenCalledTimes(llamadas);
    nueva.complete();
  });

  it('cancela lecturas tardías y no consulta con permiso revocado', () => {
    const tarde = new Subject<ApiResponse<PagedResult<FacturaProveedor>>>();
    servicio.getPaged.mockReturnValueOnce(tarde); c.cargar();
    c.filtrar('Borrador');
    expect(tarde.observed).toBe(false); expect(c.facturas()).toEqual([fila]);
    permisos.puede.mockReturnValue(false); servicio.getPaged.mockClear(); c.cargar();
    expect(servicio.getPaged).not.toHaveBeenCalled(); expect(c.facturas()).toEqual([]);
  });

  it('invalida la lectura al editar la búsqueda y no repite al aplicar estado', () => {
    vi.useFakeTimers();
    try {
      const tarde = new Subject<ApiResponse<PagedResult<FacturaProveedor>>>();
      servicio.getPaged.mockReturnValueOnce(tarde); c.cargar();
      c.buscar('DOC'); expect(tarde.observed).toBe(false); expect(c.facturas()).toEqual([]);
      c.filtrar('Borrador');
      const llamadas = servicio.getPaged.mock.calls.length;
      vi.advanceTimersByTime(350);
      expect(servicio.getPaged).toHaveBeenCalledTimes(llamadas);
    } finally { vi.useRealTimers(); }
  });
});

describe('DevolucionesProveedorListComponent contrato de listado', () => {
  const fila = { id: 1, numeroDevolucion: 'DOC-1', proveedorId: 2, proveedorNombreSnapshot: 'Proveedor', moneda: 'HNL', totalCredito: 10, estado: 'Borrador', ordenCompraId: 3, facturaProveedorId: 4, recepcionCompraId: 5, } as DevolucionProveedor;
  const servicio = { getPaged: vi.fn() };
  const permisos = { puede: vi.fn() };
  let c: DevolucionesProveedorListComponent;
  const pagina = (items: DevolucionProveedor[], p = 1, total = items.length) => respuesta(items, p, 20, total);
  beforeEach(() => {
    vi.resetAllMocks();
    permisos.puede.mockReturnValue(true);
    servicio.getPaged.mockReturnValue(of(pagina([fila])));
    TestBed.configureTestingModule({ providers: [
      { provide: DevolucionProveedorService, useValue: servicio }, { provide: PermisosRuntimeService, useValue: permisos }
    ] });
    c = TestBed.runInInjectionContext(() => new DevolucionesProveedorListComponent());
    c.ngOnInit();
  });

  it('rechaza duplicados, metadatos ajenos, estados ajenos y recupera la lista', () => {
    for (const invalida of [pagina([fila, fila]), { ...pagina([fila]), data: { ...pagina([fila]).data, page: 2 } },
      { ...pagina([fila]), data: { ...pagina([fila]).data, pageSize: 21 } }]) {
      servicio.getPaged.mockReturnValueOnce(of(invalida)); c.cargar();
      expect(c.error()).toBeTruthy(); expect(c.items()).toEqual([]);
    }
    servicio.getPaged.mockReturnValueOnce(of(pagina([{ ...fila, estado: 'Confirmada' }])));
    c.cambiarEstado('Borrador');
    expect(c.error()).toBeTruthy();
    c.cargar();
    expect(c.error()).toBeFalsy(); expect(c.items()).toEqual([fila]);
  });

  it('recupera una página desaparecida, preserva la nueva suscripción y bloquea páginas inválidas', () => {
    const primeras = Array.from({length:20}, (_, i) => ({ ...fila, id: i + 1 }));
    servicio.getPaged.mockReturnValueOnce(of(pagina(primeras, 1, 21))); c.cargar();
    const nueva = new Subject<ApiResponse<PagedResult<DevolucionProveedor>>>();
    servicio.getPaged.mockReturnValueOnce(of(pagina([], 2, 20))).mockReturnValueOnce(nueva);
    c.irPagina(2);
    expect(c.page).toBe(1); expect(c.loading()).toBe(true); expect(nueva.observed).toBe(true);
    expect(servicio.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:1,pageSize:20}));
    nueva.next(pagina([fila]));
    expect(c.items()).toEqual([fila]);
    const llamadas = servicio.getPaged.mock.calls.length;
    for (const p of [0, 1.5, 99]) c.irPagina(p);
    expect(servicio.getPaged).toHaveBeenCalledTimes(llamadas);
    nueva.complete();
  });

  it('cancela lecturas tardías y no consulta con permiso revocado', () => {
    const tarde = new Subject<ApiResponse<PagedResult<DevolucionProveedor>>>();
    servicio.getPaged.mockReturnValueOnce(tarde); c.cargar();
    c.cambiarEstado('Borrador');
    expect(tarde.observed).toBe(false); expect(c.items()).toEqual([fila]);
    permisos.puede.mockReturnValue(false); servicio.getPaged.mockClear(); c.cargar();
    expect(servicio.getPaged).not.toHaveBeenCalled(); expect(c.items()).toEqual([]);
  });

  it('no amplía un filtro inválido ni admite fechas imposibles o filas de otro proveedor', () => {
    servicio.getPaged.mockClear();
    for (const id of [0,-1,1.5,2147483648,Number.NaN]) {
      c.proveedorId = id; c.aplicarFiltros(); expect(c.error()).toBeTruthy();
    }
    c.proveedorId = null; c.desdeUtc = '2026-02-30'; c.aplicarFiltros();
    c.desdeUtc = '2026-12-10'; c.hastaUtc = '2026-12-09'; c.aplicarFiltros();
    expect(servicio.getPaged).not.toHaveBeenCalled();
    c.desdeUtc = ''; c.hastaUtc = ''; c.proveedorId = 99; c.aplicarFiltros();
    expect(c.error()).toBeTruthy(); expect(c.items()).toEqual([]);
  });
});

describe('NotasCreditoProveedorListComponent contrato de listado', () => {
  const fila = { id: 1, numeroNotaCredito: 'DOC-1', proveedorId: 2, proveedorNombreSnapshot: 'Proveedor', moneda: 'HNL', totalCredito: 10, estado: 'Borrador',  facturaProveedorId: 4, fechaEmisionUtc: '2026-12-10T00:00:00Z', } as NotaCreditoProveedor;
  const servicio = { getPaged: vi.fn() };
  const permisos = { puede: vi.fn() };
  let c: NotasCreditoProveedorListComponent;
  const pagina = (items: NotaCreditoProveedor[], p = 1, total = items.length) => respuesta(items, p, 10, total);
  beforeEach(() => {
    vi.resetAllMocks();
    permisos.puede.mockReturnValue(true);
    servicio.getPaged.mockReturnValue(of(pagina([fila])));
    TestBed.configureTestingModule({ providers: [
      { provide: NotaCreditoProveedorService, useValue: servicio }, { provide: PermisosRuntimeService, useValue: permisos }
    ] });
    c = TestBed.runInInjectionContext(() => new NotasCreditoProveedorListComponent());
    c.ngOnInit();
  });

  it('rechaza duplicados, metadatos ajenos, estados ajenos y recupera la lista', () => {
    for (const invalida of [pagina([fila, fila]), { ...pagina([fila]), data: { ...pagina([fila]).data, page: 2 } },
      { ...pagina([fila]), data: { ...pagina([fila]).data, pageSize: 11 } }]) {
      servicio.getPaged.mockReturnValueOnce(of(invalida)); c.cargar();
      expect(c.error()).toBeTruthy(); expect(c.notas()).toEqual([]);
    }
    servicio.getPaged.mockReturnValueOnce(of(pagina([{ ...fila, estado: 'Registrada' }])));
    c.filtrar('Borrador');
    expect(c.error()).toBeTruthy();
    c.cargar();
    expect(c.error()).toBeFalsy(); expect(c.notas()).toEqual([fila]);
  });

  it('recupera una página desaparecida, preserva la nueva suscripción y bloquea páginas inválidas', () => {
    const primeras = Array.from({length:10}, (_, i) => ({ ...fila, id: i + 1 }));
    servicio.getPaged.mockReturnValueOnce(of(pagina(primeras, 1, 11))); c.cargar();
    const nueva = new Subject<ApiResponse<PagedResult<NotaCreditoProveedor>>>();
    servicio.getPaged.mockReturnValueOnce(of(pagina([], 2, 10))).mockReturnValueOnce(nueva);
    c.pagina(2);
    expect(c.page).toBe(1); expect(c.loading()).toBe(true); expect(nueva.observed).toBe(true);
    expect(servicio.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:1,pageSize:10}));
    nueva.next(pagina([fila]));
    expect(c.notas()).toEqual([fila]);
    const llamadas = servicio.getPaged.mock.calls.length;
    for (const p of [0, 1.5, 99]) c.pagina(p);
    expect(servicio.getPaged).toHaveBeenCalledTimes(llamadas);
    nueva.complete();
  });

  it('cancela lecturas tardías y no consulta con permiso revocado', () => {
    const tarde = new Subject<ApiResponse<PagedResult<NotaCreditoProveedor>>>();
    servicio.getPaged.mockReturnValueOnce(tarde); c.cargar();
    c.filtrar('Borrador');
    expect(tarde.observed).toBe(false); expect(c.notas()).toEqual([fila]);
    permisos.puede.mockReturnValue(false); servicio.getPaged.mockClear(); c.cargar();
    expect(servicio.getPaged).not.toHaveBeenCalled(); expect(c.notas()).toEqual([]);
  });

  it('invalida la lectura al editar la búsqueda y no repite al aplicar estado', () => {
    vi.useFakeTimers();
    try {
      const tarde = new Subject<ApiResponse<PagedResult<NotaCreditoProveedor>>>();
      servicio.getPaged.mockReturnValueOnce(tarde); c.cargar();
      c.buscar('DOC'); expect(tarde.observed).toBe(false); expect(c.notas()).toEqual([]);
      c.filtrar('Borrador');
      const llamadas = servicio.getPaged.mock.calls.length;
      vi.advanceTimersByTime(350);
      expect(servicio.getPaged).toHaveBeenCalledTimes(llamadas);
    } finally { vi.useRealTimers(); }
  });
});
