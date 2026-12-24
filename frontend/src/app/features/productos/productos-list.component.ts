import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy, inject, DestroyRef, effect } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { restaurarFocoInstitucional } from '../../shared/modal-institucional/foco-institucional';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { firstValueFrom } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { debounceTime, forkJoin, Subject, Subscription } from 'rxjs';
import { ProductoService } from '../../services/producto.service';
import { CategoriaService } from '../../services/categoria.service';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { Producto } from '../../core/models/producto.model';
import { Categoria } from '../../core/models/categoria.model';
import { CatalogoProducto } from '../../core/models/catalogo-producto.model';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';

type EstadoProductoFiltro = 'todos' | 'activos' | 'inactivos' | 'agotados' | 'disponibles';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-productos-list',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatIconModule, MatButtonModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatPaginatorModule,
    FeedbackStateComponent, MatDialogModule, MatSlideToggleModule, ProductoImagenComponent
  ],
  templateUrl: './productos-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './productos-list.component.scss'
})
export class ProductosListComponent implements OnInit, OnDestroy {
  private readonly tenant = inject(TenantContextService);
  private readonly documento = inject(DOCUMENT);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private readonly modalDestroyRef = inject(DestroyRef);
  private readonly modalPendiente = signal(false);
  readonly cambiandoEstado = signal(false);
  private readonly alerts = inject(AppAlertService);
  private readonly modalSnackBar = inject(MatSnackBar);
  readonly productos = signal<Producto[]>([]);
  readonly categorias = signal<Categoria[]>([]);
  readonly colores = signal<CatalogoProducto[]>([]);
  readonly tallas = signal<CatalogoProducto[]>([]);
  readonly marcas = signal<CatalogoProducto[]>([]);
  readonly modelos = signal<CatalogoProducto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly filtrosError = signal<string | null>(null);
  readonly loadingModelos = signal(false);
  readonly modelosError = signal<string | null>(null);
  readonly loadingFilters = signal(true);
  readonly totalCount = signal(0);
  readonly puedeCrear = signal(false);
  readonly puedeEditar = signal(false);
  readonly puedeActivar = signal(false);
  readonly puedeDesactivar = signal(false);
  readonly puedeEliminar = signal(false);

  page = 1;
  pageSize = 10;
  search = '';
  sortBy = 'Nombre';
  sortDirection: 'asc' | 'desc' = 'asc';
  categoriaId: number | null = null;
  colorId: number | null = null;
  tallaId: number | null = null;
  marcaId: number | null = null;
  modeloId: number | null = null;
  estado: EstadoProductoFiltro = 'todos';

  private readonly navigationDefaults = {
    page: 1,
    pageSize: 10,
    search: '',
    sortBy: 'Nombre',
    sortDirection: 'asc',
    categoriaId: 0,
    colorId: 0,
    tallaId: 0,
    marcaId: 0,
    modeloId: 0,
    estado: 'todos'
  };
  private readonly searchSubject = new Subject<string>();
  private readonly searchSubscription: Subscription;
  private cargaActual?: Subscription;
  private cargaFiltros?: Subscription;
  private cargaModelos?: Subscription;
  private secuenciaCarga = 0;

  constructor(
    private productoService: ProductoService,
    private categoriaService: CategoriaService,
    private catalogoService: CatalogoProductoService,
    private dialog: MatDialog,
    private permisosRuntime: PermisosRuntimeService,
    private route: ActivatedRoute,
    private navigationState: ListNavigationStateService
  ) {
    this.searchSubscription = this.searchSubject.pipe(debounceTime(350)).subscribe(() => {
      this.page = 1;
      this.cargar();
    });
    effect(() => {
      if (!this.vigente()) this.invalidarContexto();
    });
  }

  private vigente(permiso = 'Ver'): boolean {
    return !this.modalDestroyRef.destroyed && !!this.contextoInicial &&
      this.contextoInicial === this.tenant.contextoVerificado() &&
      this.permisosRuntime.puede('Productos', 'Ver') && this.permisosRuntime.puede('Productos', permiso);
  }

  private invalidarContexto(): void {
    this.secuenciaCarga++;
    this.cargaActual?.unsubscribe();
    this.cargaFiltros?.unsubscribe();
    this.cargaModelos?.unsubscribe();
    this.productos.set([]);
    this.totalCount.set(0);
    this.categorias.set([]);
    this.colores.set([]);
    this.tallas.set([]);
    this.marcas.set([]);
    this.modelos.set([]);
    this.loading.set(false);
    this.loadingFilters.set(false);
    this.loadingModelos.set(false);
    this.errorMessage.set('El contexto de productos cambió. Vuelve a abrir la sección.');
    this.filtrosError.set('El contexto de los filtros dejó de estar vigente.');
    this.modelosError.set(null);
  }

  accionesOcupadas(): boolean { return this.modalPendiente() || this.cambiandoEstado(); }

  private filaVigente(producto: Producto): boolean {
    return !this.loading() && !this.errorMessage() &&
      this.productos().some(p => p.id === producto.id && p.activo === producto.activo);
  }

  async abrirProducto(modo: 'ver' | 'crear' | 'editar' | 'variantes', id?: number): Promise<void> {
    const permiso = modo === 'ver' ? 'Ver' : modo === 'crear' ? 'Crear' : 'Editar';
    if (this.accionesOcupadas() || !this.vigente(permiso) ||
        (modo !== 'crear' && (!Number.isSafeInteger(id) || this.loading() || !!this.errorMessage() ||
          !this.productos().some(p => p.id === id)))) return;
    const contexto = this.tenant.contextoVerificado();
    if (!contexto) return;
    const fila = modo === 'crear' ? null : this.productos().find(p => p.id === id);
    const vigente = () => this.vigente(permiso) && contexto === this.tenant.contextoVerificado() &&
      (modo === 'crear' || !!fila && this.productos().includes(fila) && !this.loading() && !this.errorMessage());
    const origen = this.documento.activeElement;
    const contenedor = origen?.closest('mat-dialog-container') ?? null;
    let abierto = false, guardado = false;
    this.modalPendiente.set(true);
    try {
      if (modo !== 'ver') {
        const data = datosConfirmacionInstitucional(modo === 'crear' ? 'abrirAlta' : 'editar',
          modo === 'variantes' ? 'Variantes y existencias' : 'Producto',
          'Se abrirá el formulario en la empresa activa. Todavía no se guardará ningún cambio.');
        if (await this.alerts.confirmar(data) !== true || !vigente()) return;
      }
      if (modo === 'ver') {
        const { ProductoDetailComponent } = await import('./producto-detail.component');
        if (!vigente()) return;
        abierto = true;
        await firstValueFrom(this.dialog.open(ProductoDetailComponent, modalInstitucional('xl', { data: { id }, ariaLabel: 'Detalle de producto' })).afterClosed());
        if (!this.modalDestroyRef.destroyed && contexto === this.tenant.contextoVerificado()) this.cargar();
      } else if (modo === 'variantes') {
        const { ProductoVariantesComponent } = await import('./producto-variantes.component');
        if (!vigente()) return;
        abierto = true;
        guardado = await firstValueFrom(this.dialog.open(ProductoVariantesComponent, modalInstitucional('xl', { data: { id }, ariaLabel: 'Variantes y existencias' })).afterClosed()) === true;
        if (guardado === true && !this.modalDestroyRef.destroyed && contexto === this.tenant.contextoVerificado()) this.cargar();
      } else {
        const { ProductoFormComponent } = await import('./producto-form.component');
        if (!vigente()) return;
        abierto = true;
        guardado = await firstValueFrom(this.dialog.open(ProductoFormComponent, modalInstitucional('xl', { data: { id }, ariaLabel: modo === 'crear' ? 'Nuevo producto' : 'Editar producto' })).afterClosed()) === true;
        if (guardado === true && this.vigente(permiso)) this.cargar();
      }
    } catch { if (this.vigente()) this.modalSnackBar.open('No se pudo abrir el producto.', 'Cerrar', { duration: 5000 }); }
    finally {
      this.modalPendiente.set(false);
      if (abierto && !guardado && origen instanceof HTMLElement && vigente())
        restaurarFocoInstitucional(this.documento, origen, contenedor, () => !this.accionesOcupadas() && vigente());
    }
  }

  ngOnInit(): void {
    this.restaurarEstado();
    this.puedeCrear.set(this.permisosRuntime.puede('Productos', 'Crear'));
    this.puedeEditar.set(this.permisosRuntime.puede('Productos', 'Editar'));
    this.puedeActivar.set(this.permisosRuntime.puede('Productos', 'Activar'));
    this.puedeDesactivar.set(this.permisosRuntime.puede('Productos', 'Desactivar'));
    this.puedeEliminar.set(this.permisosRuntime.puede('Productos', 'EliminarLogico'));
    this.cargarCatalogosFiltro();
    this.cargar();
  }

  ngOnDestroy(): void {
    this.secuenciaCarga++;
    this.cargaActual?.unsubscribe();
    this.cargaFiltros?.unsubscribe();
    this.cargaModelos?.unsubscribe();
    this.searchSubscription.unsubscribe();
    this.searchSubject.complete();
  }

  onSearchChange(value: string): void {
    this.search = value;
    this.searchSubject.next(value);
  }

  onMarcaFilterChange(marcaId: number | null): void {
    this.marcaId = marcaId;
    this.modeloId = null;
    this.cargarModelosFiltro();
    this.aplicarFiltros();
  }

  aplicarFiltros(): void {
    this.page = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    this.navigationState.clear('productos');
    this.page = 1;
    this.pageSize = 10;
    this.search = '';
    this.sortBy = 'Nombre';
    this.sortDirection = 'asc';
    this.categoriaId = null;
    this.colorId = null;
    this.tallaId = null;
    this.marcaId = null;
    this.modeloId = null;
    this.estado = 'todos';
    this.cargarModelosFiltro();
    this.cargar();
  }

  cargar(): void {
    if (this.modalDestroyRef.destroyed) return;
    if (!this.vigente()) { this.invalidarContexto(); return; }
    this.persistirEstado();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.productos.set([]);
    this.totalCount.set(0);

    const cargaId = ++this.secuenciaCarga;
    this.cargaActual?.unsubscribe();
    const pagina = this.page;
    const tamano = this.pageSize;
    this.cargaActual = this.productoService.getPaged({
      page: this.page,
      pageSize: this.pageSize,
      search: this.search,
      sortBy: this.sortBy,
      sortDirection: this.sortDirection,
      categoriaId: this.categoriaId ?? undefined,
      colorId: this.colorId ?? undefined,
      tallaId: this.tallaId ?? undefined,
      marcaId: this.marcaId ?? undefined,
      modeloId: this.modeloId ?? undefined,
      activo: this.estado === 'activos' ? true : this.estado === 'inactivos' ? false : undefined,
      agotado: this.estado === 'agotados' ? true : this.estado === 'disponibles' ? false : undefined
    }).subscribe({
      next: (res) => {
        if (cargaId !== this.secuenciaCarga) return;
        if (!this.vigente()) { this.invalidarContexto(); return; }
        if (res?.success !== true || !paginaCoherente(res.data, pagina, tamano) ||
            !res.data.items.every(p => typeof p.nombre === 'string' && typeof p.activo === 'boolean')) {
          this.falloConsulta();
          return;
        }
        if (pagina > Math.max(1, res.data.totalPages)) {
          this.page = Math.max(1, res.data.totalPages);
          this.cargar();
          return;
        }
        this.productos.set(res.data.items);
        this.totalCount.set(res.data.totalCount);
        this.loading.set(false);
      },
      error: () => {
        if (cargaId === this.secuenciaCarga) {
          if (!this.vigente()) this.invalidarContexto(); else this.falloConsulta();
        }
      }
    });
  }

  private falloConsulta(): void {
    this.productos.set([]);
    this.totalCount.set(0);
    this.errorMessage.set('No se pudieron cargar los productos.');
    this.loading.set(false);
  }

  puedeCambiarEstado(producto: Producto): boolean {
    return producto.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async cambiarEstado(producto: Producto, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = producto.activo;
    if (!this.puedeCambiarEstado(producto) || this.accionesOcupadas() || !this.filaVigente(producto) ||
        !this.vigente(producto.activo ? 'Desactivar' : 'Activar')) return;
    const contexto = this.tenant.contextoVerificado();
    if (!contexto) return;
    this.cambiandoEstado.set(true);
    try {
      const accion = producto.activo ? 'Desactivar' : 'Activar';
      const confirmado = await this.alerts.confirmar({ titulo: accion + ' producto', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + producto.nombre + '»?', confirmarTexto: accion });
      if (!confirmado || contexto !== this.tenant.contextoVerificado() || !this.vigente(accion) || !this.filaVigente(producto)) return;
      const respuesta = await firstValueFrom(producto.activo ? this.productoService.desactivar(producto.id) : this.productoService.activar(producto.id));
      if (!this.vigente()) { this.invalidarContexto(); return; }
      if (respuesta?.success !== true || respuesta.data?.id !== producto.id || respuesta.data.activo !== !producto.activo) {
        this.modalSnackBar.open('No se pudo verificar el cambio de estado. Consulta el estado actual antes de reintentar.', 'Cerrar', { duration: 5000 });
      }
      this.cargar();
    } catch {
      if (this.vigente()) {
        this.modalSnackBar.open('No se pudo cambiar el estado. Consulta el estado actual antes de reintentar.', 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    }
    finally { this.cambiandoEstado.set(false); }
  }

  onPageChange(event: PageEvent): void {
    if (this.loading() || this.errorMessage()) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }

  ordenarPor(campo: string): void {
    if (this.sortBy === campo) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = campo;
      this.sortDirection = 'asc';
    }
    this.page = 1;
    this.cargar();
  }

  async eliminar(producto: Producto): Promise<void> {
    if (!this.puedeEliminar() || this.accionesOcupadas() || !this.vigente('EliminarLogico') || !this.filaVigente(producto)) return;
    this.cambiandoEstado.set(true);
    try {
      const ref = this.dialog.open(ConfirmDialogComponent, modalInstitucional('s', {
        data: {
          title: 'Eliminar producto',
          message: '¿Deseas eliminar lógicamente "' + producto.nombre + '"? Su historial e imágenes se conservarán.'
        }
      }));
      const confirmado = await firstValueFrom(ref.afterClosed());
      if (confirmado !== true || !this.vigente('EliminarLogico') || !this.filaVigente(producto)) return;
      const respuesta = await firstValueFrom(this.productoService.delete(producto.id));
      if (!this.vigente()) { this.invalidarContexto(); return; }
      if (respuesta?.success !== true) {
        this.modalSnackBar.open('No se pudo verificar la eliminación. Consulta el estado actual antes de reintentar.', 'Cerrar', { duration: 5000 });
      }
      this.cargar();
    } catch {
      if (this.vigente()) {
        this.modalSnackBar.open('No se pudo verificar la eliminación. Consulta el estado actual antes de reintentar.', 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    } finally { this.cambiandoEstado.set(false); }
  }

  private restaurarEstado(): void {
    const state = this.navigationState.restore('productos', this.route, this.navigationDefaults);
    this.page = this.positiveInt(state.page, 1);
    this.pageSize = [10, 25, 50].includes(state.pageSize) ? state.pageSize : 10;
    this.search = state.search;
    this.sortBy = ['Nombre', 'Marca', 'Cantidad', 'Costo', 'Precio'].includes(state.sortBy) ? state.sortBy : 'Nombre';
    this.sortDirection = state.sortDirection === 'desc' ? 'desc' : 'asc';
    this.categoriaId = this.optionalId(state.categoriaId);
    this.colorId = this.optionalId(state.colorId);
    this.tallaId = this.optionalId(state.tallaId);
    this.marcaId = this.optionalId(state.marcaId);
    this.modeloId = this.optionalId(state.modeloId);
    this.estado = ['todos', 'activos', 'inactivos', 'agotados', 'disponibles'].includes(state.estado)
      ? state.estado as EstadoProductoFiltro
      : 'todos';
  }

  private persistirEstado(): void {
    this.navigationState.persist('productos', this.route, {
      page: this.page,
      pageSize: this.pageSize,
      search: this.search,
      sortBy: this.sortBy,
      sortDirection: this.sortDirection,
      categoriaId: this.categoriaId ?? 0,
      colorId: this.colorId ?? 0,
      tallaId: this.tallaId ?? 0,
      marcaId: this.marcaId ?? 0,
      modeloId: this.modeloId ?? 0,
      estado: this.estado
    }, this.navigationDefaults);
  }

  private positiveInt(value: number, fallback: number): number {
    const normalized = Math.trunc(value);
    return normalized > 0 ? normalized : fallback;
  }

  private optionalId(value: number): number | null {
    const normalized = Math.trunc(value);
    return normalized > 0 ? normalized : null;
  }

  cargarCatalogosFiltro(): void {
    if (this.modalDestroyRef.destroyed) return;
    if (!this.vigente()) { this.invalidarContexto(); return; }
    this.cargaFiltros?.unsubscribe();
    this.cargaModelos?.unsubscribe();
    this.loadingFilters.set(true);
    this.filtrosError.set(null);
    this.categorias.set([]);
    this.colores.set([]);
    this.tallas.set([]);
    this.marcas.set([]);
    this.modelos.set([]);
    this.loadingModelos.set(false);
    this.modelosError.set(null);
    this.cargaFiltros = forkJoin({
      categorias: this.categoriaService.getAll(),
      colores: this.catalogoService.getAll('Color'),
      tallas: this.catalogoService.getAll('Talla'),
      marcas: this.catalogoService.getAll('Marca')
    }).subscribe({
      next: (res) => {
        if (!this.vigente()) { this.invalidarContexto(); return; }
        if (!Object.values(res).every(r => r?.success === true && Array.isArray(r.data) &&
            r.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 && typeof item.nombre === 'string'))) {
          this.falloFiltros();
          return;
        }
        this.categorias.set(res.categorias.data);
        this.colores.set(res.colores.data);
        this.tallas.set(res.tallas.data);
        this.marcas.set(res.marcas.data);
        this.loadingFilters.set(false);
        this.cargarModelosFiltro();
      },
      error: () => { if (!this.vigente()) this.invalidarContexto(); else this.falloFiltros(); }
    });
  }

  private falloFiltros(): void {
    this.filtrosError.set('No se pudieron cargar las opciones de categorías, colores, tallas y marcas.');
    this.loadingFilters.set(false);
  }

  cargarModelosFiltro(): void {
    if (this.modalDestroyRef.destroyed) return;
    if (!this.vigente()) { this.invalidarContexto(); return; }
    this.cargaModelos?.unsubscribe();
    this.modelos.set([]);
    this.modelosError.set(null);
    this.loadingModelos.set(false);
    if (!this.marcaId || this.loadingFilters() || this.filtrosError()) return;
    const marca = this.marcaId;
    this.loadingModelos.set(true);
    this.cargaModelos = this.catalogoService.getAll('Modelo', '', marca).subscribe({
      next: (res) => {
        if (marca !== this.marcaId) return;
        if (!this.vigente()) { this.invalidarContexto(); return; }
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && item.catalogoPadreId === marca)) {
          this.falloModelos();
          return;
        }
        this.modelos.set(res.data);
        this.loadingModelos.set(false);
      },
      error: () => { if (marca === this.marcaId) { if (!this.vigente()) this.invalidarContexto(); else this.falloModelos(); } }
    });
  }

  private falloModelos(): void {
    this.modelos.set([]);
    this.modelosError.set('No se pudieron cargar los modelos de la marca seleccionada.');
    this.loadingModelos.set(false);
  }
}
