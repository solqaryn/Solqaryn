import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ProductoService } from '../../services/producto.service';
import { CategoriaService } from '../../services/categoria.service';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { ProductosListComponent } from './productos-list.component';

describe('QA-UI-01: estados de consulta de productos y filtros', () => {
  const productos = { getPaged: vi.fn() };
  const categorias = { getAll: vi.fn() };
  const catalogos = { getAll: vi.fn() };
  let component: ProductosListComponent;
  const pagina = (id: number) => ({ success: true, data: {
    items: [{ id, nombre: 'Producto ' + id, activo: true }],
    page: 1, pageSize: 10, totalCount: 1, totalPages: 1
  } });
  beforeEach(() => {
    vi.resetAllMocks();
    productos.getPaged.mockImplementation(() => of(pagina(1)));
    categorias.getAll.mockImplementation(() => of({ success: true, data: [] }));
    catalogos.getAll.mockImplementation(() => of({ success: true, data: [] }));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: () => ({ empresaId: 1 }) } },
      { provide: AppAlertService, useValue: { confirmar: vi.fn() } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } }
    ] });
    component = TestBed.runInInjectionContext(() => new ProductosListComponent(
      productos as unknown as ProductoService, categorias as unknown as CategoriaService,
      catalogos as unknown as CatalogoProductoService, {} as MatDialog,
      { puede: () => true } as unknown as PermisosRuntimeService, {} as ActivatedRoute,
      { persist: vi.fn(), clear: vi.fn() } as unknown as ListNavigationStateService
    ));
  });
  afterEach(() => component.ngOnDestroy());

  it('limpia filas y paginación; rechaza envelopes y recupera el filtro sin aceptar resultados anteriores', () => {
    component.cargar();
    expect(component.productos().map(p => p.id)).toEqual([1]);
    const anterior = new Subject<unknown>();
    productos.getPaged.mockReturnValueOnce(anterior);
    component.cargar();
    expect(component.productos()).toEqual([]);
    expect(component.totalCount()).toBe(0);
    component.search = 'Producto';
    productos.getPaged.mockReturnValueOnce(of({ success: false, data: null }));
    component.cargar();
    expect(anterior.observed).toBe(false);
    expect(component.errorMessage()).toBeTruthy();
    const llamadas = productos.getPaged.mock.calls.length;
    component.onPageChange({ pageIndex: 1, pageSize: 25, length: 100 });
    expect(productos.getPaged).toHaveBeenCalledTimes(llamadas);
    productos.getPaged.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.cargar();
    expect(component.errorMessage()).toBeTruthy();
    productos.getPaged.mockReturnValueOnce(of(pagina(2)));
    component.cargar();
    expect(component.errorMessage()).toBeNull();
    expect(component.productos().map(p => p.id)).toEqual([2]);
    expect(productos.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Producto' }));
  });

  it('recupera un catálogo rechazado y descarta modelos de una marca anterior', () => {
    categorias.getAll.mockReturnValueOnce(of({ success: false, data: null }));
    component.cargarCatalogosFiltro();
    expect(component.filtrosError()).toBeTruthy();
    component.cargarCatalogosFiltro();
    expect(component.filtrosError()).toBeNull();
    const anterior = new Subject<unknown>();
    const actual = new Subject<unknown>();
    catalogos.getAll.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    component.onMarcaFilterChange(1);
    component.onMarcaFilterChange(2);
    expect(anterior.observed).toBe(false);
    expect(component.loadingModelos()).toBe(true);
    actual.next({ success: false, data: null });
    expect(component.modelosError()).toBeTruthy();
    expect(component.modelos()).toEqual([]);
    catalogos.getAll.mockReturnValueOnce(of({ success: true, data: [{ id: 3, nombre: 'Modelo', catalogoPadreId: 2 }] }));
    component.cargarModelosFiltro();
    expect(component.modelosError()).toBeNull();
    expect(component.modelos().map(m => m.id)).toEqual([3]);
    expect(catalogos.getAll).toHaveBeenLastCalledWith('Modelo', '', 2);
  });
});
