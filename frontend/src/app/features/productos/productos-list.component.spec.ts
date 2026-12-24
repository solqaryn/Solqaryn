import { signal } from '@angular/core';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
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
  const productos = { getPaged: vi.fn(), activar: vi.fn(), desactivar: vi.fn(), delete: vi.fn() };
  const contexto = signal({ empresaId: 1 });
  const alertas = { confirmar: vi.fn() };
  const dialog = { open: vi.fn() };
  const snack = { open: vi.fn() };
  const categorias = { getAll: vi.fn() };
  const catalogos = { getAll: vi.fn() };
  let component: ProductosListComponent;
  const pagina = (id: number) => ({ success: true, data: {
    items: [{ id, nombre: 'Producto ' + id, activo: true }],
    page: 1, pageSize: 10, totalCount: 1, totalPages: 1
  } });
  beforeEach(() => {
    vi.resetAllMocks();
    contexto.set({ empresaId: 1 });
    alertas.confirmar.mockResolvedValue(true);
    productos.getPaged.mockImplementation(() => of(pagina(1)));
    categorias.getAll.mockImplementation(() => of({ success: true, data: [] }));
    catalogos.getAll.mockImplementation(() => of({ success: true, data: [] }));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: AppAlertService, useValue: alertas },
      { provide: MatSnackBar, useValue: snack }
    ] });
    component = TestBed.runInInjectionContext(() => new ProductosListComponent(
      productos as unknown as ProductoService, categorias as unknown as CategoriaService,
      catalogos as unknown as CatalogoProductoService, dialog as unknown as MatDialog,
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

  it('rechaza páginas ajenas, duplicadas y truncadas; recupera la página exacta', () => {
    const base = pagina(1);
    for (const data of [
      { ...base.data, page: 2 },
      { ...base.data, items: [base.data.items[0], base.data.items[0]], totalCount: 2 },
      { ...base.data, totalCount: 2 }
    ]) {
      productos.getPaged.mockReturnValueOnce(of({ success: true, data }));
      component.cargar();
      expect(component.productos()).toEqual([]);
      expect(component.errorMessage()).toBeTruthy();
    }
    component.cargar();
    expect(component.productos().map(p => p.id)).toEqual([1]);
    expect(component.errorMessage()).toBeNull();
  });

  it('descarta una página tardía al cambiar el contexto y bloquea las acciones', async () => {
    const tardia = new Subject<unknown>();
    component.cargar();
    const fila = component.productos()[0];
    component.puedeEliminar.set(true);
    productos.getPaged.mockReturnValueOnce(tardia);
    component.cargar();
    contexto.set({ empresaId: 2 });
    tardia.next(pagina(2));
    expect(component.productos()).toEqual([]);
    expect(component.errorMessage()).toContain('contexto');
    await component.eliminar(fila);
    expect(dialog.open).not.toHaveBeenCalled();
    expect(productos.delete).not.toHaveBeenCalled();
  });

  it('no reenvía una mutación incierta y reconcilia el estado desde el servidor', async () => {
    component.cargar();
    component.puedeDesactivar.set(true);
    component.puedeEliminar.set(true);
    const fila = component.productos()[0];
    const respuesta = new Subject<unknown>();
    productos.desactivar.mockReturnValueOnce(respuesta);
    const evento = { source: { checked: false }, checked: false } as MatSlideToggleChange;
    const operacion = component.cambiarEstado(fila, evento);
    await Promise.resolve();
    expect(productos.desactivar).toHaveBeenCalledTimes(1);
    await component.eliminar(fila);
    expect(dialog.open).not.toHaveBeenCalled();
    respuesta.next({ success: true, data: { id: 99, activo: false } });
    respuesta.complete();
    await operacion;
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo verificar'), 'Cerrar', expect.anything());
    expect(productos.getPaged).toHaveBeenCalledTimes(2);
    expect(component.productos()[0].activo).toBe(true);
    expect(component.cambiandoEstado()).toBe(false);
  });

  it('bloquea eliminaciones simultáneas y no acepta un rechazo como éxito', async () => {
    component.cargar();
    component.puedeEliminar.set(true);
    const fila = component.productos()[0];
    const confirmacion = new Subject<boolean>();
    dialog.open.mockReturnValue({ afterClosed: () => confirmacion });
    productos.delete.mockReturnValueOnce(of({ success: false, data: null }));
    const operacion = component.eliminar(fila);
    await component.eliminar(fila);
    expect(dialog.open).toHaveBeenCalledTimes(1);
    confirmacion.next(true);
    confirmacion.complete();
    await operacion;
    expect(productos.delete).toHaveBeenCalledTimes(1);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo verificar la eliminación'), 'Cerrar', expect.anything());
    expect(component.productos().map(p => p.id)).toEqual([1]);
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

  it('no abre alta ni edición con rechazo o cambio de empresa; Ver no confirma',async()=>{
    component.cargar();
    alertas.confirmar.mockResolvedValueOnce(false);
    await component.abrirProducto('crear');
    expect(dialog.open).not.toHaveBeenCalled();
    let aceptar!:(v:boolean)=>void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=component.abrirProducto('editar',1);
    contexto.set({empresaId:2});aceptar(true);await op;
    expect(dialog.open).not.toHaveBeenCalled();
  });
  it('mantiene la consulta de detalle directa y bloquea apertura concurrente',async()=>{
    component.cargar();const cerrado=new Subject<boolean>();
    dialog.open.mockReturnValueOnce({afterClosed:()=>cerrado.asObservable()});
    const op=component.abrirProducto('ver',1);
    await component.abrirProducto('crear');
    await vi.waitFor(()=>expect(dialog.open).toHaveBeenCalledTimes(1));
    expect(alertas.confirmar).not.toHaveBeenCalled();
    cerrado.next(false);cerrado.complete();await op;
  });
});
