import { MatTooltipModule } from '@angular/material/tooltip';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { crearContextoListadoInventario } from './contexto-listado-inventario';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';

import { Component, OnInit, OnDestroy, inject, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSelectModule } from '@angular/material/select';
import { finalize, Subscription } from 'rxjs';
import {
  EstadoTransferenciaInventario,
  TransferenciaInventario,
  TransferenciaInventarioFiltro
} from '../../core/models/transferencia-inventario.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TransferenciaInventarioService } from '../../services/transferencia-inventario.service';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-transferencias-list',
  standalone: true,
  imports: [MatTooltipModule, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatPaginatorModule, FeedbackStateComponent, MatSelectModule],
  template: `
    <section class="page" aria-labelledby="transferencias-title">
      <header class="header">
        <div>
          
          <h1 id="transferencias-title">Transferencias de inventario</h1>
          <p>Consulta y gestiona los traslados de mercancía entre almacenes.</p>
        </div>
        @if (puedeCrear) {
          <button mat-icon-button color="primary" type="button" [disabled]="loading || !!error" (click)="nueva()" aria-label="Nueva transferencia" title="Nueva transferencia" matTooltip="Nueva transferencia"><mat-icon aria-hidden="true">swap_horiz</mat-icon></button>
        }
      </header>
      <div class="card app-list-surface">
    
      <form class="filters app-table-filters" (ngSubmit)="aplicarFiltros()">
        <mat-form-field appearance="outline"><mat-label>Número</mat-label><input matInput name="numero" [(ngModel)]="numero" /></mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Estado</mat-label>
          <mat-select name="estado" [(ngModel)]="estado">
            <mat-option [value]="null">Todos</mat-option>
            @for (option of estados; track option) {
              <mat-option [value]="option.value">{{ option.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Almacén origen</mat-label><input matInput type="number" min="1" name="origen" [(ngModel)]="almacenOrigenId" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Almacén destino</mat-label><input matInput type="number" min="1" name="destino" [(ngModel)]="almacenDestinoId" /></mat-form-field>
        <div class="filter-actions">
          <button mat-icon-button color="primary" type="submit" [disabled]="loading" aria-label="Buscar" title="Buscar" matTooltip="Buscar"><mat-icon aria-hidden="true">search</mat-icon></button>
          <button mat-icon-button type="button" (click)="limpiar()" [disabled]="loading" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">clear</mat-icon></button>
        </div>
      </form>
    
      @if (loading) {
        <app-feedback-state type="loading" title="Cargando transferencias"></app-feedback-state>
      }
      @if (!loading && error) {
        <app-feedback-state type="error" title="No fue posible cargar las transferencias" [message]="error">
      <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
    </app-feedback-state>
      }
      @if (!loading && !error && items.length === 0) {
        <div class="state app-list-empty"><mat-icon aria-hidden="true">swap_horiz</mat-icon><strong>No se encontraron transferencias</strong><p>Cambia los filtros para ampliar la búsqueda.</p></div>
      }
    
      @if (!loading && !error && items.length > 0) {
        <div class="table-wrap app-table-shell" role="region" tabindex="0" aria-label="transferencias">
          <table class="app-data-table">
            <thead><tr><th>Número</th><th>Origen</th><th>Destino</th><th>Estado</th><th>Detalles</th><th class="actions-heading">Acciones</th></tr></thead>
            <tbody>
              @for (item of items; track item) {
                <tr>
                  <td><strong>{{ item.numero }}</strong></td>
                  <td>{{ item.almacenOrigenNombre || ('#' + item.almacenOrigenId) }}</td>
                  <td>{{ item.almacenDestinoNombre || ('#' + item.almacenDestinoId) }}</td>
                  <td><span class="status" [attr.data-state]="item.estado">{{ item.estado }}</span></td>
                  <td>{{ item.detalles.length }}</td>
                  <td class="actions">
                    <button class="action-view" mat-icon-button type="button" (click)="ver(item.id)" title="Ver detalle" [attr.aria-label]="'Ver transferencia ' + item.id"><mat-icon>visibility</mat-icon></button>
                    @if (puedeEditar && item.estado === 'Borrador') {
                      <button class="action-edit" mat-icon-button type="button" (click)="editar(item.id)" aria-label="Editar transferencia"><mat-icon>edit</mat-icon></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    
      @if (!loading && !error && totalCount > 0) {
      <mat-paginator [length]="totalCount" [pageIndex]="page - 1" [pageSize]="pageSize" [pageSizeOptions]="[10, 20, 50]" (page)="cambiarPagina($event)"></mat-paginator>
      }
    </div>
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page{padding:24px;display:grid;grid-template-columns:minmax(0,1fr);gap:20px;min-width:0}.header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:12px;font-weight:700;margin:0}.header h1{margin:4px 0}.header p{margin:0;color:var(--text-secondary,#667085)}.state{min-height:100px;display:flex;gap:12px;align-items:center;justify-content:center}.error{color:#b42318}.table-wrap{overflow:auto;border:1px solid rgba(0,0,0,.12);border-radius:12px}table{width:100%;border-collapse:collapse}th,td{padding:14px;text-align:left;border-bottom:1px solid rgba(0,0,0,.08);white-space:nowrap}.actions{display:flex;gap:4px}.status{display:inline-flex;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.06);font-weight:600}@media(max-width:1000px){.header{flex-direction:column}}@media(max-width:640px){.page{padding:16px}}
  `]
})
export class TransferenciasListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private consulta?: Subscription;
  readonly acciones = crearAccionesInstitucionales('MovimientosInventario');
  private readonly ctx = crearContextoListadoInventario('MovimientosInventario');
  private _items: TransferenciaInventario[] = [];
  get items(): TransferenciaInventario[] { return this.ctx.vigente() ? this._items : []; }
  private _loading = false;
  get loading() { return this.ctx.vigente() ? this._loading : false; }
  private _error = '';
  get error() { return this.ctx.vigente() ? this._error : 'El contexto de inventario cambió. Vuelve a abrir la sección.'; }
  page = 1;
  pageSize = 20;
  private _totalCount = 0;
  get totalCount() { return this.ctx.vigente() ? this._totalCount : 0; }
  numero = '';
  estado: EstadoTransferenciaInventario | null = null;
  almacenOrigenId: number | null = null;
  almacenDestinoId: number | null = null;

  readonly estados = [
    { value: EstadoTransferenciaInventario.Borrador, label: 'Borrador' },
    { value: EstadoTransferenciaInventario.Solicitada, label: 'Solicitada' },
    { value: EstadoTransferenciaInventario.Aprobada, label: 'Aprobada' },
    { value: EstadoTransferenciaInventario.EnTransito, label: 'En tránsito' },
    { value: EstadoTransferenciaInventario.Recibida, label: 'Recibida' },
    { value: EstadoTransferenciaInventario.Cancelada, label: 'Cancelada' }
  ];

  constructor(
    private readonly service: TransferenciaInventarioService, private readonly permisos: PermisosRuntimeService
  ) {}

  ngOnInit(): void { this.cargar(); }

  get puedeCrear(): boolean { return this.ctx.vigente('Crear') && this.permisos.puede('MovimientosInventario', 'Crear'); }
  get puedeEditar(): boolean { return this.ctx.vigente('Editar') && this.permisos.puede('MovimientosInventario', 'Editar'); }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.consulta?.unsubscribe();
    if (!this.ctx.vigente()) { this._items = []; this._totalCount = 0; this._loading = false; return; }
    this._loading = true;
    this._error = '';
    this._items = [];
    this._totalCount = 0;
    if ([this.almacenOrigenId, this.almacenDestinoId].some(id => id != null && (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647))) {
      this._loading = false;
      this._error = 'Los identificadores de almacén deben ser enteros positivos válidos.';
      return;
    }
    if (this.estado != null && !this.estados.some(e => e.value === this.estado)) {
      this._loading = false;
      this._error = 'Selecciona un estado de transferencia válido.';
      return;
    }
    const filtro: TransferenciaInventarioFiltro = {
      page: this.page,
      pageSize: this.pageSize,
      sortBy: 'FechaCreacion',
      sortDirection: 'desc',
      numero: this.numero.trim() || undefined,
      estado: this.estado ?? undefined,
      almacenOrigenId: this.almacenOrigenId || undefined,
      almacenDestinoId: this.almacenDestinoId || undefined
    };
    this.consulta = this.service.getPaged(filtro).pipe(finalize(() => this._loading = false)).subscribe({
      next: response => {
        if (!this.ctx.vigente()) return;
        if (response?.success !== true || !paginaCoherente(response.data, filtro.page, filtro.pageSize) ||
            !response.data.items.every(item => typeof item.numero === 'string' && ['Borrador', 'Solicitada', 'Aprobada', 'EnTransito', 'Recibida', 'Cancelada'].includes(item.estado) && Array.isArray(item.detalles))) {
          this.falloConsulta();
          return;
        }
        this._items = response.data.items;
        this._totalCount = response.data.totalCount;
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this._items = [];
    this._totalCount = 0;
    this._error = 'No se pudieron cargar las transferencias.';
  }

  aplicarFiltros(): void { this.page = 1; this.cargar(); }
  limpiar(): void { this.numero = ''; this.estado = null; this.almacenOrigenId = null; this.almacenDestinoId = null; this.page = 1; this.cargar(); }
  cambiarPagina(event: PageEvent): void { if (this.loading || this.error) return; this.page = event.pageIndex + 1; this.pageSize = event.pageSize; this.cargar(); }
  async nueva(): Promise<void> { if (!this.ctx.vigente('Crear') || this.loading || this.error) return; if (await this.acciones.abrir(() => import('./transferencia-form.component').then(m => m.TransferenciaFormComponent), 'xl', 'Crear')) this.cargar(); }
  async ver(id: number): Promise<void> { if (!this.ctx.vigente() || this.loading || this.error || !this.items.some(item => item.id === id)) return; if (await this.acciones.abrir(() => import('./transferencia-detail.component').then(m => m.TransferenciaDetailComponent), 'xl', 'Ver', id)) this.cargar(); }
  async editar(id: number): Promise<void> { if (!this.ctx.vigente('Editar') || this.loading || this.error) return; if (this.items.find(item => item.id === id)?.estado !== 'Borrador') return; if (await this.acciones.abrir(() => import('./transferencia-form.component').then(m => m.TransferenciaFormComponent), 'xl', 'Editar', id)) this.cargar(); }
}
