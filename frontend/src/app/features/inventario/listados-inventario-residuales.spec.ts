import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import type { AjusteInventario } from '../../core/models/ajuste-inventario.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { AlmacenService } from '../../services/almacen.service';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { MovimientoInventarioService } from '../../services/movimiento-inventario.service';
import { ProductoService } from '../../services/producto.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { AjustesListComponent } from './ajustes-list.component';
import { ExistenciasVarianteListComponent } from './existencias-variante-list.component';
import { MovimientosListComponent } from './movimientos-list.component';

const ok = (data: unknown) => ({ success: true, message: 'OK', errors: [], data });
const pagina = (items: unknown[], pageSize: number) => ok({
  items, totalCount: items.length, page: 1, pageSize, totalPages: Math.ceil(items.length / pageSize)
});

describe('QA — inventario: operaciones y dependencias vigentes', () => {
  const contexto = signal<TenantContextoVerificado | null>({
    usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false
  });
  const permisos = { puede: vi.fn(() => true) };
  const router = { navigate: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    permisos.puede.mockReturnValue(true);
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: permisos }
    ] });
  });

  it('Kardex cancela la consulta anterior cuando falla una dependencia y recupera ambos catálogos', () => {
    const anterior = new Subject<unknown>();
    const variantes = new Subject<unknown>();
    const movimientos = { getPaged: vi.fn().mockReturnValueOnce(anterior).mockReturnValueOnce(of(pagina([], 25))) };
    const productos = {
      getPaged: vi.fn(() => of(pagina([{ id: 1, nombre: 'Producto QA' }], 100))),
      getVariantes: vi.fn().mockReturnValueOnce(variantes).mockReturnValueOnce(of(ok([])))
    };
    const almacenes = { getActivos: vi.fn(() => of(ok([]))) };
    const navigation = { restore: vi.fn((_scope: string, _route: unknown, defaults: unknown) => defaults), persist: vi.fn(), clear: vi.fn() };
    const componente = TestBed.runInInjectionContext(() => new MovimientosListComponent(
      movimientos as unknown as MovimientoInventarioService,
      productos as unknown as ProductoService,
      almacenes as unknown as AlmacenService,
      {} as UbicacionAlmacenService,
      {} as ActivatedRoute,
      navigation as unknown as ListNavigationStateService
    ));
    componente.ngOnInit();
    expect(anterior.observed).toBe(true);
    componente.productoId = 1;
    componente.onProductoChange();
    variantes.error(new Error('Catálogo no disponible'));
    expect(anterior.observed).toBe(false);
    anterior.next(pagina([{ id: 1, productoNombre: 'Anterior', fecha: '2026-12-08T00:00:00Z', cantidad: 1, stockAnterior: 1, stockNuevo: 2 }], 25));
    expect(componente.movimientos()).toEqual([]);
    expect(componente.error()).toContain('variantes');
    expect(componente.totalCount()).toBe(0);
    componente.cargar();
    expect(productos.getPaged).toHaveBeenCalledTimes(2);
    expect(productos.getVariantes).toHaveBeenCalledTimes(2);
    expect(movimientos.getPaged).toHaveBeenCalledTimes(2);
    expect(componente.error()).toBe('');
    expect(componente.loading()).toBe(false);
  });

  it('Existencias rechaza identificadores inválidos sin emitir una consulta más amplia', () => {
    const service = { getPaged: vi.fn(() => of(pagina([], 25))) };
    const componente = TestBed.runInInjectionContext(() => new ExistenciasVarianteListComponent(
      service as unknown as ExistenciaVarianteService,
      permisos as unknown as PermisosRuntimeService,
      router as unknown as Router
    ));
    for (const id of [0, -1, 1.5, Number.NaN]) {
      componente.productoVarianteId = id;
      componente.aplicarFiltros();
      expect(componente.error()).toContain('enteros positivos');
      expect(componente.existencias()).toEqual([]);
      expect(componente.loading()).toBe(false);
    }
    expect(service.getPaged).not.toHaveBeenCalled();
    componente.limpiarFiltros();
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(componente.error()).toBe('');
    componente.ngOnDestroy();
  });

  it('Ajustes rechaza filas obsoletas y no repite una confirmación de resultado incierto', () => {
    const ajuste: AjusteInventario = {
      id: 1, numeroAjuste: 'AJ-QA-1', estado: 'Borrador', fechaAjuste: '2026-12-08T00:00:00Z',
      motivo: 'Prueba', detalles: []
    };
    const respuesta = new Subject<unknown>();
    const service = {
      getPaged: vi.fn().mockReturnValueOnce(of(pagina([ajuste], 10))).mockReturnValueOnce(of(pagina([{ ...ajuste, estado: 'Confirmado' }], 10))),
      confirmar: vi.fn(() => respuesta), anular: vi.fn()
    };
    const componente = TestBed.runInInjectionContext(() => new AjustesListComponent(
      service as unknown as AjusteInventarioService,
      permisos as unknown as PermisosRuntimeService,
      router as unknown as Router
    ));
    componente.ngOnInit();
    componente.confirmar({ ...ajuste, id: 999 });
    expect(componente.dialogAjuste()).toBeNull();
    componente.confirmar(ajuste);
    expect(componente.dialogAjuste()?.id).toBe(1);
    componente.ejecutarAccionModal();
    respuesta.next(ok({ ...ajuste, id: 999, estado: 'Confirmado' }));
    respuesta.complete();
    expect(componente.requiereReconsulta()).toBe(true);
    expect(componente.success()).toBe('');
    componente.ejecutarAccionModal();
    expect(service.confirmar).toHaveBeenCalledTimes(1);
    componente.cerrarModal();
    expect(service.getPaged).toHaveBeenCalledTimes(2);
    expect(componente.dialogAjuste()).toBeNull();
    expect(componente.requiereReconsulta()).toBe(false);
    expect(componente.ajustes()[0]?.estado).toBe('Confirmado');
    componente.confirmar(ajuste);
    expect(componente.dialogAjuste()).toBeNull();
    componente.ngOnDestroy();
  });
});
