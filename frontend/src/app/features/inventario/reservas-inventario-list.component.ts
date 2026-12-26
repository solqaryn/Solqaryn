import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { crearContextoListadoInventario, catalogoInventarioValido } from './contexto-listado-inventario';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, Subscription } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Almacen } from '../../core/models/almacen.model';
import { EstadoReservaInventario, ReservaInventario, ReservaInventarioFiltro } from '../../core/models/reserva-inventario.model';
import { AlmacenService } from '../../services/almacen.service';
import { ReservaInventarioService } from '../../services/reserva-inventario.service';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-reservas-inventario-list',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, CommonModule, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatPaginatorModule, MatProgressSpinnerModule, MatSelectModule],
  template: `
    <section class="page" aria-labelledby="reservas-title">
      <header class="header">
        <div><h1 id="reservas-title">Reservas de inventario</h1><p>Consulta y gestiona las reservas de existencias.</p></div>
        @if (puedeCrear) {
          <button mat-icon-button color="primary" type="button" [disabled]="loading || !!error" (click)="nuevo()" aria-label="Nueva reserva" title="Nueva reserva" matTooltip="Nueva reserva"><mat-icon aria-hidden="true">bookmark_add</mat-icon></button>
        }
      </header>
      <div class="card app-list-surface">
    
      <form class="filters app-table-filters" (ngSubmit)="aplicarFiltros()">
        <mat-form-field appearance="outline"><mat-label>Buscar</mat-label><input matInput name="busqueda" [(ngModel)]="busqueda" placeholder="Número de reserva" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select name="estado" [(ngModel)]="estado"><mat-option [value]="null">Todos</mat-option>@for (item of estados; track item) {
        <mat-option [value]="item">{{ item }}</mat-option>
      }</mat-select></mat-form-field>
      <mat-form-field appearance="outline"><mat-label>Venta</mat-label><input matInput type="number" min="1" name="ventaId" [(ngModel)]="ventaId" /></mat-form-field>
      <mat-form-field appearance="outline"><mat-label>Almacén</mat-label><mat-select name="almacenId" [(ngModel)]="almacenId" [disabled]="catalogoLoading || !!catalogoError"><mat-option [value]="null">Todos</mat-option>@for (almacen of almacenes; track almacen) {
      <mat-option [value]="almacen.id">{{ almacen.codigo }} · {{ almacen.nombre }}</mat-option>
    }</mat-select></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>Expira desde</mat-label><input matInput type="datetime-local" name="expiraDesde" [(ngModel)]="expiraDesde" /></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>Expira hasta</mat-label><input matInput type="datetime-local" name="expiraHasta" [(ngModel)]="expiraHasta" /></mat-form-field>
    <div class="filter-actions"><button mat-icon-button color="primary" type="submit" aria-label="Filtrar" title="Filtrar" matTooltip="Filtrar"><mat-icon aria-hidden="true">filter_list</mat-icon></button><button mat-icon-button type="button" (click)="limpiar()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">clear</mat-icon></button></div>
    </form>
    
    @if (catalogoLoading) {
      <div class="catalog-warning" role="status"><mat-spinner diameter="20"></mat-spinner><span>Cargando almacenes…</span></div>
    } @else if (catalogoError) {
      <div class="catalog-warning" role="status"><mat-icon>info</mat-icon><span>{{ catalogoError }}</span><button mat-icon-button type="button" (click)="cargarAlmacenes()" aria-label="Reintentar catálogo" title="Reintentar catálogo" matTooltip="Reintentar catálogo"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
    }
    @if (loading) {
      <div class="state" role="status" aria-live="polite" aria-busy="true"><mat-spinner diameter="36"></mat-spinner><span>Cargando reservas…</span></div>
    }
    @if (!loading && error) {
      <div class="state error" role="alert"><mat-icon>error_outline</mat-icon><span>{{ error }}</span>@if (!errorFiltros) {
      <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
    }</div>
    }
    @if (!loading && !error && items.length === 0) {
      <div class="state empty app-list-empty"><mat-icon>bookmark_border</mat-icon><strong>No se encontraron reservas</strong><p>Cambia los filtros para ampliar la búsqueda.</p></div>
    }
    
    @if (!loading && !error && items.length) {
      <div class="table-wrap app-table-shell" role="region" tabindex="0" aria-label="reservas"><table class="app-data-table"><thead><tr><th>Número</th><th>Estado</th><th>Venta</th><th>Expira</th><th>Detalle</th><th class="actions-heading">Acciones</th></tr></thead><tbody>@for (item of items; track item) {
      <tr><td><strong>{{ item.numero }}</strong><small>{{ item.fechaCreacion | fechaRegional:'short' }}</small></td><td><span class="badge">{{ item.estado }}</span></td><td>{{ item.ventaId ? ('#' + item.ventaId) : '—' }}</td><td>{{ item.fechaExpiracion ? (item.fechaExpiracion | fechaRegional:'short') : 'Sin expiración' }}</td><td>{{ item.detalles.length }} línea(s)<small>{{ totalReservado(item) }} unidades reservadas</small></td><td class="actions"><button class="action-view" mat-icon-button type="button" aria-label="Ver reserva" (click)="ver(item.id)"><mat-icon>visibility</mat-icon></button>@if (puedeEditar && item.estado === 'Borrador') {
      <button class="action-edit" mat-icon-button type="button" aria-label="Editar reserva" (click)="editar(item.id)"><mat-icon>edit</mat-icon></button>
    }</td></tr>
    }</tbody></table></div>
    }
    @if (!loading && !error && totalCount > 0) {
      <mat-paginator [length]="totalCount" [pageIndex]="page - 1" [pageSize]="pageSize" [pageSizeOptions]="[10,20,50,100]" (page)="cambiarPagina($event)"></mat-paginator>
    }
    </div>
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.page{padding:24px;display:grid;grid-template-columns:minmax(0,1fr);gap:20px;min-width:0}.header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.header h1{margin:0;font-size:1.75rem}.header p{margin:6px 0 0;color:var(--text-secondary,#667085)}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:.72rem;font-weight:700;color:var(--primary,#3f51b5)!important}.header button mat-icon{margin-right:6px}.catalog-warning{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;background:#fffaeb;color:#7a2e0e}.state{min-height:180px;display:flex;align-items:center;justify-content:center;gap:12px;border-radius:12px;padding:24px}.state.error{color:#b42318}.table-wrap{overflow:auto;border:1px solid #e4e7ec;border-radius:12px}table{width:100%;border-collapse:collapse;min-width:820px}th,td{padding:14px 16px;text-align:left;border-bottom:1px solid #eaecf0;vertical-align:middle}th{font-size:.78rem;text-transform:uppercase;letter-spacing:.04em;color:#667085;background:#f9fafb}td small{display:block;margin-top:3px;color:#667085}.badge{display:inline-flex;border-radius:999px;padding:4px 9px;background:#f2f4f7;font-size:.78rem;font-weight:600}.actions{white-space:nowrap}@media(max-width:1200px){}@media(max-width:900px){.page{padding:16px}.header{flex-direction:column}}@media(max-width:560px){}`]
})
export class ReservasInventarioListComponent implements OnInit, OnDestroy {
  readonly acciones = crearAccionesInstitucionales('MovimientosInventario');
  private readonly ctx = crearContextoListadoInventario('MovimientosInventario');
  private _items: ReservaInventario[] = [];
  get items(): ReservaInventario[] { return this.ctx.vigente() ? this._items : []; }
  private _almacenes: Almacen[] = [];
  get almacenes(): Almacen[] { return this.ctx.vigente() ? this._almacenes : []; }
  private _loading = false;
  get loading() { return this.ctx.vigente() ? this._loading : false; }
  private _error = '';
  get error() { return this.ctx.vigente() ? this._error : 'El contexto de inventario cambió. Vuelve a abrir la sección.'; }
  errorFiltros = false;
  catalogoError = '';
  catalogoLoading = false;
  private consulta?: Subscription;
  private consultaCatalogo?: Subscription;
  private _totalCount = 0;
  get totalCount() { return this.ctx.vigente() ? this._totalCount : 0; }
  page = 1;
  pageSize = 20;
  busqueda = '';
  estado: EstadoReservaInventario | null = null;
  ventaId: number | null = null;
  almacenId: number | null = null;
  expiraDesde: string | null = null;
  expiraHasta: string | null = null;
  readonly estados: EstadoReservaInventario[] = ['Borrador', 'Activa', 'Consumida', 'Liberada', 'Expirada', 'Cancelada'];

  constructor(private readonly service: ReservaInventarioService, private readonly almacenesService: AlmacenService, private readonly permisos: PermisosRuntimeService) {}

  ngOnInit(): void { this.cargarAlmacenes(); this.cargar(); }
  ngOnDestroy(): void { this.consulta?.unsubscribe(); this.consultaCatalogo?.unsubscribe(); }
  get puedeCrear(): boolean { return this.ctx.vigente('Crear') && this.permisos.puede('MovimientosInventario', 'Crear'); }
  get puedeEditar(): boolean { return this.ctx.vigente('Editar') && this.permisos.puede('MovimientosInventario', 'Editar'); }

  cargarAlmacenes(): void {
    this.consultaCatalogo?.unsubscribe();
    this._almacenes = [];
    this.catalogoError = '';
    if (!this.ctx.vigente()) return;
    this.catalogoLoading = true;
    this.consultaCatalogo = this.almacenesService.getActivos().pipe(finalize(() => this.catalogoLoading = false)).subscribe({
      next: response => {
        if (!this.ctx.vigente()) return;
        if (response?.success !== true || !catalogoInventarioValido(response.data, item => typeof item.codigo === 'string' && typeof item.nombre === 'string')) {
          this.catalogoError = 'No se pudo cargar el catálogo de almacenes.';
          return;
        }
        this._almacenes = response.data;
      },
      error: () => { if (this.ctx.vigente()) this.catalogoError = 'No se pudo cargar el catálogo de almacenes.'; }
    });
  }
  cargar(): void {
    this.consulta?.unsubscribe();
    if (!this.ctx.vigente()) { this._items = []; this._totalCount = 0; this._loading = false; return; }
    this._loading = true;
    this._error = '';
    this.errorFiltros = false;
    this._items = [];
    this._totalCount = 0;
    if (!this.rangoValido()) return;
    if ([this.ventaId, this.almacenId].some(id => id != null && (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647))) {
      this.falloConsulta('Los identificadores de venta y almacén deben ser enteros positivos válidos.');
      this.errorFiltros = true;
      return;
    }
    if ((this.estado != null && !this.estados.includes(this.estado)) ||
        (this.almacenId != null && (this.catalogoLoading || !!this.catalogoError || !this.almacenes.some(a => a.id === this.almacenId)))) {
      this.falloConsulta('Selecciona filtros vigentes de estado y almacén.');
      this.errorFiltros = true;
      return;
    }
    const filtro: ReservaInventarioFiltro = {
      page: this.page,
      pageSize: this.pageSize,
      busqueda: this.busqueda.trim() || undefined,
      estado: this.estado ?? undefined,
      ventaId: this.ventaId || undefined,
      almacenId: this.almacenId || undefined,
      expiraDesde: this.toIso(this.expiraDesde),
      expiraHasta: this.toIso(this.expiraHasta)
    };
    this.consulta = this.service.getPaged(filtro).pipe(finalize(() => this._loading = false)).subscribe({
      next: response => {
        if (!this.ctx.vigente()) return;
        if (response?.success !== true || !paginaCoherente(response.data, filtro.page, filtro.pageSize) ||
            !response.data.items.every(item => typeof item.numero === 'string' && this.estados.some(e => e === item.estado) && Array.isArray(item.detalles) && item.detalles.every(d => d && Number.isFinite(d.cantidadReservada)))) {
          this.falloConsulta(response?.message?.trim() || 'No se pudieron cargar las reservas.');
          return;
        }
        this._items = response.data.items;
        this._totalCount = response.data.totalCount;
      },
      error: () => this.falloConsulta('No se pudieron cargar las reservas.')
    });
  }

  private falloConsulta(message: string): void {
    this._items = [];
    this._totalCount = 0;
    this._error = message;
    this._loading = false;
  }
  private rangoValido(): boolean {
    const desde = this.parseFecha(this.expiraDesde);
    const hasta = this.parseFecha(this.expiraHasta);
    if ((this.expiraDesde && !desde) || (this.expiraHasta && !hasta)) {
      this.falloConsulta('El rango de expiración contiene una fecha inválida.');
      this.errorFiltros = true;
      return false;
    }
    if (desde && hasta && desde.getTime() > hasta.getTime()) {
      this.falloConsulta('La fecha “Expira desde” no puede ser posterior a “Expira hasta”.');
      this.errorFiltros = true;
      return false;
    }
    return true;
  }
  aplicarFiltros(): void { this.page = 1; this.cargar(); }
  limpiar(): void { this.busqueda = ''; this.estado = null; this.ventaId = null; this.almacenId = null; this.expiraDesde = null; this.expiraHasta = null; this.page = 1; this._error = ''; this.errorFiltros = false; this.cargar(); }
  cambiarPagina(event: PageEvent): void { if (this.loading || this.error || this.errorFiltros) return; this.page = event.pageIndex + 1; this.pageSize = event.pageSize; this.cargar(); }
  totalReservado(item: ReservaInventario): number { return item.detalles.reduce((total, detalle) => total + detalle.cantidadReservada, 0); }
  async nuevo(): Promise<void> { if (!this.ctx.vigente('Crear') || this.loading || this.error) return; if (await this.acciones.abrir(() => import('./reserva-inventario-form.component').then(m => m.ReservaInventarioFormComponent), 'xl', 'Crear')) this.cargar(); }
  async ver(id: number): Promise<void> { if (!this.ctx.vigente() || this.loading || this.error || !this.items.some(item => item.id === id)) return; if (await this.acciones.abrir(() => import('./reserva-inventario-detail.component').then(m => m.ReservaInventarioDetailComponent), 'xl', 'Ver', id)) this.cargar(); }
  async editar(id: number): Promise<void> { if (!this.ctx.vigente('Editar') || this.loading || this.error) return; if (this.items.find(item => item.id === id)?.estado !== 'Borrador') return; if (await this.acciones.abrir(() => import('./reserva-inventario-form.component').then(m => m.ReservaInventarioFormComponent), 'xl', 'Editar', id)) this.cargar(); }

  private parseFecha(value: string | null): Date | null {
    if (!value) return null;
    const fecha = new Date(value);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }

  private toIso(value: string | null): string | undefined {
    return this.parseFecha(value)?.toISOString();
  }
}
