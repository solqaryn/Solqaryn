import {FechaRegionalPipe, MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { crearContextoListadoInventario, catalogoInventarioValido, catalogoPaginadoInventario } from './contexto-listado-inventario';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, forkJoin } from 'rxjs';
import { Almacen } from '../../core/models/almacen.model';
import { MovimientoInventario } from '../../core/models/movimiento-inventario.model';
import { Producto, ProductoVariante } from '../../core/models/producto.model';
import { UbicacionAlmacen } from '../../core/models/ubicacion-almacen.model';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { AlmacenService } from '../../services/almacen.service';
import { MovimientoInventarioQuery, MovimientoInventarioService } from '../../services/movimiento-inventario.service';
import { ProductoService } from '../../services/producto.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';

interface OpcionFiltro {
  valor: string;
  etiqueta: string;
}

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-movimientos-list',
  standalone: true,
  imports: [FechaRegionalPipe, MonedaRegionalPipe, MatTooltipModule, ConsultaRegistroDirective,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    ProductoImagenComponent
  ],
  templateUrl: './movimientos-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './movimientos-list.component.scss'
})
export class MovimientosListComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ctx = crearContextoListadoInventario('MovimientosInventario');
  private catalogoRequest?: Subscription;
  private varianteRequest?: Subscription;
  private ubicacionRequest?: Subscription;
  private catalogosListos = false;
  private consultaPendiente = false;
  private listRequest?: Subscription;
  private readonly _movimientos = signal<MovimientoInventario[]>([]);
  readonly movimientos = computed(() => this.ctx.vigente() ? this._movimientos() : []);
  private readonly _totalCount = signal(0);
  readonly totalCount = computed(() => this.ctx.vigente() ? this._totalCount() : 0);
  private readonly _loading = signal(true);
  readonly loading = computed(() => this.ctx.vigente() ? this._loading() : false);
  private readonly _error = signal('');
  readonly error = computed(() => this.ctx.vigente() ? this._error() : 'El contexto de inventario cambió. Vuelve a abrir la sección.');
  private readonly _productos = signal<Producto[]>([]);
  readonly productos = computed(() => this.ctx.vigente() ? this._productos() : []);
  private readonly _variantes = signal<ProductoVariante[]>([]);
  readonly variantes = computed(() => this.ctx.vigente() ? this._variantes() : []);
  private readonly _almacenes = signal<Almacen[]>([]);
  readonly almacenes = computed(() => this.ctx.vigente() ? this._almacenes() : []);
  private readonly _ubicaciones = signal<UbicacionAlmacen[]>([]);
  readonly ubicaciones = computed(() => this.ctx.vigente() ? this._ubicaciones() : []);
  private readonly _cargandoVariantes = signal(false);
  readonly cargandoVariantes = computed(() => this.ctx.vigente() ? this._cargandoVariantes() : false);
  private readonly _cargandoUbicaciones = signal(false);
  readonly cargandoUbicaciones = computed(() => this.ctx.vigente() ? this._cargandoUbicaciones() : false);

  readonly tipos: OpcionFiltro[] = [
    { valor: 'Entrada', etiqueta: 'Entrada' },
    { valor: 'Salida', etiqueta: 'Salida' },
    { valor: 'Reversion', etiqueta: 'Reversión' },
    { valor: 'Ajuste', etiqueta: 'Ajuste' }
  ];

  readonly causas: OpcionFiltro[] = [
    { valor: 'NoEspecificada', etiqueta: 'No especificada' },
    { valor: 'Compra', etiqueta: 'Compra' },
    { valor: 'Venta', etiqueta: 'Venta' },
    { valor: 'ConsumoAdministrativo', etiqueta: 'Consumo administrativo' },
    { valor: 'AjusteManual', etiqueta: 'Ajuste manual' },
    { valor: 'AnulacionCompra', etiqueta: 'Anulación de compra' },
    { valor: 'AnulacionVenta', etiqueta: 'Anulación de venta' },
    { valor: 'ReversionConsumo', etiqueta: 'Reversión de consumo' },
    { valor: 'TransferenciaDespacho', etiqueta: 'Despacho de transferencia' },
    { valor: 'TransferenciaRecepcion', etiqueta: 'Recepción de transferencia' },
    { valor: 'TransferenciaCancelacion', etiqueta: 'Cancelación de transferencia' },
    { valor: 'RecepcionCompra', etiqueta: 'Recepción de compra' },
    { valor: 'AnulacionRecepcionCompra', etiqueta: 'Anulación de recepción de compra' }
  ];

  readonly origenes: OpcionFiltro[] = [
    { valor: 'Compra', etiqueta: 'Compra' },
    { valor: 'Venta', etiqueta: 'Venta' },
    { valor: 'ConsumoInsumo', etiqueta: 'Consumo administrativo' },
    { valor: 'AjusteInventario', etiqueta: 'Ajuste de inventario' },
    { valor: 'TransferenciaInventario', etiqueta: 'Transferencia de inventario' },
    { valor: 'RecepcionCompra', etiqueta: 'Recepción de compra' }
  ];

  productoId: number | null = null;
  productoVarianteId: number | null = null;
  almacenId: number | null = null;
  ubicacionAlmacenId: number | null = null;
  filtroTipo = '';
  filtroCausa = '';
  correlationId = '';
  origenTipo = '';
  origenId: number | null = null;
  desde = '';
  hasta = '';
  page = 1;
  pageSize = 25;

  private readonly navigationDefaults = {
    productoId: null,
    productoVarianteId: null,
    almacenId: null,
    ubicacionAlmacenId: null,
    filtroTipo: '',
    filtroCausa: '',
    correlationId: '',
    origenTipo: '',
    origenId: null,
    desde: '',
    hasta: '',
    page: 1,
    pageSize: 25
  };

  constructor(
    private readonly movimientoService: MovimientoInventarioService,
    private readonly productoService: ProductoService,
    private readonly almacenService: AlmacenService,
    private readonly ubicacionService: UbicacionAlmacenService,
    private readonly route: ActivatedRoute,
    private readonly navigationState: ListNavigationStateService
  ) {}

  ngOnInit(): void {
    const state = this.navigationState.restore('inventario-movimientos', this.route, this.navigationDefaults);
    this.productoId = this.normalizarId(state.productoId);
    this.productoVarianteId = this.normalizarId(state.productoVarianteId);
    this.almacenId = this.normalizarId(state.almacenId);
    this.ubicacionAlmacenId = this.normalizarId(state.ubicacionAlmacenId);
    this.filtroTipo = String(state.filtroTipo ?? '');
    this.filtroCausa = String(state.filtroCausa ?? '');
    this.correlationId = String(state.correlationId ?? '').trim();
    this.origenTipo = String(state.origenTipo ?? '');
    this.origenId = this.normalizarId(state.origenId);
    this.desde = String(state.desde ?? '');
    this.hasta = String(state.hasta ?? '');
    this.page = Math.max(1, Math.trunc(Number(state.page) || 1));
    this.pageSize = [10, 25, 50, 100].includes(Number(state.pageSize)) ? Number(state.pageSize) : 25;

    this.cargarCatalogos();
  }

  private cargarCatalogos(): void {
    if (!this.ctx.vigente()) return;
    this.consultaPendiente = false;
    this.catalogosListos = false;
    this.catalogoRequest?.unsubscribe();
    this.listRequest?.unsubscribe();
    this.varianteRequest?.unsubscribe();
    this.ubicacionRequest?.unsubscribe();
    this._movimientos.set([]);
    this._totalCount.set(0);
    this._variantes.set([]);
    this._ubicaciones.set([]);
    this._loading.set(true);
    this._error.set('');
    this._productos.set([]);
    this._almacenes.set([]);
    this.catalogoRequest = forkJoin({
      productos: catalogoPaginadoInventario(page => this.productoService.getPaged({ page, pageSize: 100, activo: true, sortBy: 'nombre', sortDirection: 'asc' }), 100, () => this.ctx.vigente()),
      almacenes: this.almacenService.getActivos()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ productos, almacenes }) => {
        if (!this.ctx.vigente()) return;
        if (!catalogoInventarioValido(productos, p => typeof p.nombre === 'string') ||
            almacenes?.success !== true || !catalogoInventarioValido(almacenes.data, a => typeof a.nombre === 'string' && typeof a.codigo === 'string')) {
          this._loading.set(false);
          this._error.set('No fue posible cargar los catálogos para consultar el Kardex.');
          return;
        }
        this.catalogosListos = true;
        this._productos.set(productos);
        this._almacenes.set(almacenes.data);
        if (this.productoId != null && this.productos().some(p => p.id === this.productoId)) this.cargarVariantes(this.productoId);
        if (this.almacenId != null && this.almacenes().some(a => a.id === this.almacenId)) this.cargarUbicaciones(this.almacenId);
        if (this.catalogosListos) this.cargar();
      },
      error: err => {
        this._loading.set(false);
        this._error.set(this.extraerError(err, 'No fue posible cargar los catálogos para consultar el Kardex.'));
      }
    });
  }

  cargar(): void {
    this.listRequest?.unsubscribe();
    if (!this.ctx.vigente()) return;
    if (!this.catalogosListos) { this.cargarCatalogos(); return; }
    if (this.cargandoVariantes() || this.cargandoUbicaciones()) {
      this.consultaPendiente = true;
      this._movimientos.set([]);
      this._totalCount.set(0);
      this._loading.set(true);
      return;
    }
    this.consultaPendiente = false;
    this._error.set('');
    this._loading.set(true);
    this._movimientos.set([]);
    this._totalCount.set(0);
    const mensaje = 'No fue posible consultar el Kardex.';
    if ([this.productoId, this.productoVarianteId, this.almacenId, this.ubicacionAlmacenId, this.origenId].some(id => id != null && (!Number.isSafeInteger(id) || id <= 0))) {
      this._loading.set(false);
      this._error.set('Los identificadores de filtro deben ser enteros positivos.');
      return;
    }
    if ((this.productoId != null && !this.productos().some(p => p.id === this.productoId)) ||
        (this.productoVarianteId != null && !this.variantes().some(v => v.id === this.productoVarianteId)) ||
        (this.almacenId != null && !this.almacenes().some(a => a.id === this.almacenId)) ||
        (this.ubicacionAlmacenId != null && !this.ubicaciones().some(u => u.id === this.ubicacionAlmacenId))) {
      this._loading.set(false);
      this._error.set('Selecciona filtros vigentes de los catálogos.');
      return;
    }
    if ((this.filtroTipo && !this.tipos.some(t => t.valor === this.filtroTipo)) ||
        (this.filtroCausa && !this.causas.some(c => c.valor === this.filtroCausa)) ||
        (this.origenTipo && !this.origenes.some(o => o.valor === this.origenTipo))) {
      this._loading.set(false);
      this._error.set('Los filtros de tipo, causa u origen no son válidos. Selecciona valores vigentes o limpia los filtros.');
      return;
    }
    if (this.desde && this.hasta && this.desde > this.hasta) {
      this._loading.set(false);
      this._error.set('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }
    const query = this.construirQuery();
    this.listRequest = this.movimientoService.getPaged(query)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this._loading.set(false)))
      .subscribe({
        next: response => {
          const page = response?.data;
          if (!this.ctx.vigente()) return;
          if (response?.success !== true || !paginaCoherente(page, query.page, query.pageSize) ||
              !page.items.every(item => typeof item.productoNombre === 'string' && typeof item.fecha === 'string' &&
                [item.cantidad, item.stockAnterior, item.stockNuevo].every(Number.isFinite))) {
            this._error.set(mensaje);
            return;
          }
          this._movimientos.set(page.items);
          this._totalCount.set(page.totalCount);
          this.persistirEstado();
        },
        error: () => this._error.set(mensaje)
      });
  }

  aplicarFiltros(): void {
    this.page = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    this.consultaPendiente = false;
    this.varianteRequest?.unsubscribe();
    this.ubicacionRequest?.unsubscribe();
    this.navigationState.clear('inventario-movimientos');
    this.productoId = null;
    this.productoVarianteId = null;
    this.almacenId = null;
    this.ubicacionAlmacenId = null;
    this.filtroTipo = '';
    this.filtroCausa = '';
    this.correlationId = '';
    this.origenTipo = '';
    this.origenId = null;
    this.desde = '';
    this.hasta = '';
    this.page = 1;
    this.pageSize = 25;
    this._variantes.set([]);
    this._ubicaciones.set([]);
    this.cargar();
  }

  onProductoChange(): void {
    this.consultaPendiente = false;
    this.varianteRequest?.unsubscribe();
    this.productoVarianteId = null;
    this._variantes.set([]);
    if (this.productoId) this.cargarVariantes(this.productoId);
  }

  onAlmacenChange(): void {
    this.consultaPendiente = false;
    this.ubicacionRequest?.unsubscribe();
    this.ubicacionAlmacenId = null;
    this._ubicaciones.set([]);
    if (this.almacenId) this.cargarUbicaciones(this.almacenId);
  }

  onPageChange(event: PageEvent): void {
    if (!this.ctx.vigente() || this.loading() || this.error()) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.persistirEstado();
    this.cargar();
  }

  etiquetaVariante(variante: ProductoVariante): string {
    return variante.etiqueta?.trim() || variante.sku || `Variante #${variante.id}`;
  }

  etiquetaCausa(causa: string): string {
    return this.causas.find(x => x.valor === causa)?.etiqueta ?? causa;
  }

  etiquetaOrigen(movimiento: MovimientoInventario): string {
    const tipo = movimiento.origenTipo || movimiento.referenciaTipo || 'Sin origen';
    const id = movimiento.origenId ?? movimiento.referenciaId;
    return id ? `${tipo} #${id}` : tipo;
  }

  etiquetaAlmacen(id?: number | null): string {
    if (!id) return 'Sin contexto físico';
    const almacen = this.almacenes().find(x => x.id === id);
    return almacen ? `${almacen.codigo} · ${almacen.nombre}` : `Almacén #${id}`;
  }

  etiquetaUbicacion(id?: number | null): string {
    if (!id) return 'Raíz / no especificada';
    const ubicacion = this.ubicaciones().find(x => x.id === id);
    return ubicacion ? `${ubicacion.codigo} · ${ubicacion.nombre}` : `Ubicación #${id}`;
  }

  private construirQuery(): MovimientoInventarioQuery {
    return {
      page: this.page,
      pageSize: this.pageSize,
      productoId: this.productoId ?? undefined,
      productoVarianteId: this.productoVarianteId ?? undefined,
      almacenId: this.almacenId ?? undefined,
      ubicacionAlmacenId: this.ubicacionAlmacenId ?? undefined,
      tipo: this.filtroTipo || undefined,
      causa: this.filtroCausa || undefined,
      correlationId: this.correlationId || undefined,
      origenTipo: this.origenTipo || undefined,
      origenId: this.origenId ?? undefined,
      desde: this.desde || undefined,
      hasta: this.hasta || undefined
    };
  }

  private reanudarConsulta(): void {
    if (this.consultaPendiente && this.catalogosListos && this.ctx.vigente() && !this.cargandoVariantes() && !this.cargandoUbicaciones()) this.cargar();
  }

  private falloDependencia(mensaje: string): void {
    if (!this.ctx.vigente()) return;
    this.consultaPendiente = false;
    this.catalogosListos = false;
    this.listRequest?.unsubscribe();
    this._movimientos.set([]);
    this._totalCount.set(0);
    this._loading.set(false);
    this._error.set(mensaje);
  }

  private cargarVariantes(productoId: number): void {
    this.varianteRequest?.unsubscribe();
    this._cargandoVariantes.set(true);
    this._variantes.set([]);
    this.varianteRequest = this.productoService.getVariantes(productoId, false)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this._cargandoVariantes.set(false);
        this.reanudarConsulta();
      })).subscribe({
        next: response => {
          if (!this.ctx.vigente() || this.productoId !== productoId) return;
          if (response?.success !== true || !catalogoInventarioValido(response.data, v => v.productoId === productoId && typeof v.activo === 'boolean')) {
            this.falloDependencia('No fue posible cargar las variantes del producto.');
            return;
          }
          const activas = response.data.filter(v => v.activo);
          this._variantes.set(activas);
          // El cambio explícito de producto limpia la variante; un filtro restaurado
          // que no existe se rechaza en cargar() en vez de ampliar la consulta.
        },
        error: () => { if (this.productoId === productoId) this.falloDependencia('No fue posible cargar las variantes del producto.'); }
      });
  }

  private cargarUbicaciones(almacenId: number): void {
    this.ubicacionRequest?.unsubscribe();
    this._cargandoUbicaciones.set(true);
    this._ubicaciones.set([]);
    this.ubicacionRequest = this.ubicacionService.getActivas(almacenId)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this._cargandoUbicaciones.set(false);
        this.reanudarConsulta();
      })).subscribe({
        next: response => {
          if (!this.ctx.vigente() || this.almacenId !== almacenId) return;
          if (response?.success !== true || !catalogoInventarioValido(response.data, u => u.almacenId === almacenId && typeof u.codigo === 'string' && typeof u.nombre === 'string')) {
            this.falloDependencia('No fue posible cargar las ubicaciones del almacén.');
            return;
          }
          this._ubicaciones.set(response.data);
          // No convertir una ubicación restaurada inválida en una consulta global.
        },
        error: () => { if (this.almacenId === almacenId) this.falloDependencia('No fue posible cargar las ubicaciones del almacén.'); }
      });
  }

  private persistirEstado(): void {
    this.navigationState.persist('inventario-movimientos', this.route, {
      productoId: this.productoId,
      productoVarianteId: this.productoVarianteId,
      almacenId: this.almacenId,
      ubicacionAlmacenId: this.ubicacionAlmacenId,
      filtroTipo: this.filtroTipo,
      filtroCausa: this.filtroCausa,
      correlationId: this.correlationId,
      origenTipo: this.origenTipo,
      origenId: this.origenId,
      desde: this.desde,
      hasta: this.hasta,
      page: this.page,
      pageSize: this.pageSize
    }, this.navigationDefaults);
  }

  private normalizarId(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    // Un identificador presente pero inválido debe ser rechazado por cargar(),
    // no desaparecer silenciosamente y ampliar la consulta.
    return Number(value);
  }

  private extraerError(err: any, fallback: string): string {
    return err?.error?.message || err?.error?.title || err?.message || fallback;
  }
}
