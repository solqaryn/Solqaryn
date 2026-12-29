import { MatTooltipModule } from '@angular/material/tooltip';
import { crearAperturaRutaInstitucional } from '../../shared/modal-institucional/apertura-ruta-institucional';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { crearContextoListadoInventario, existenciaInventarioValida } from './contexto-listado-inventario';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';

import { Component, OnInit, OnDestroy, inject, DestroyRef, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSelectModule } from '@angular/material/select';
import { finalize, Subscription } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ExistenciaVariante, ExistenciaVarianteFiltro } from '../../core/models/existencia-variante.model';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-existencias-variante-list',
  standalone: true,
  imports: [MatTooltipModule, ConsultaRegistroDirective, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatPaginatorModule, FeedbackStateComponent, MatSelectModule],
  template: `
    <section class="page" aria-labelledby="existencias-title">
      <header class="header">
        <div>
          
          <h1 id="existencias-title">Existencias por variante</h1>
          <p class="subtitle">Consulta existencias físicas, reservadas y disponibles por almacén y variante.</p>
        </div>
        <div class="header-actions">
          @if (puedeCrear()) {
            <button mat-icon-button color="primary" type="button" (click)="nueva()" [disabled]="loading() || apertura.pendiente()" aria-label="Nueva existencia" title="Nueva existencia" matTooltip="Nueva existencia"><mat-icon aria-hidden="true">add</mat-icon></button>
          }
          <button mat-icon-button type="button" (click)="cargar()" [disabled]="loading()" aria-label="Actualizar" title="Actualizar" matTooltip="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      </header>
      <div class="card app-list-surface">
    
      <form class="filters app-table-filters" (ngSubmit)="aplicarFiltros()" aria-label="Filtros de existencias">
        <mat-form-field appearance="outline"><mat-label>Variante ID</mat-label><input matInput type="number" min="1" name="productoVarianteId" [(ngModel)]="productoVarianteId" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Almacén ID</mat-label><input matInput type="number" min="1" name="almacenId" [(ngModel)]="almacenId" /></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Ubicación ID</mat-label><input matInput type="number" min="1" name="ubicacionAlmacenId" [(ngModel)]="ubicacionAlmacenId" /></mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Estado de stock</mat-label>
          <mat-select name="estadoStock" [(ngModel)]="estadoStock">
            <mat-option value="">Todos</mat-option><mat-option value="bajo">Bajo mínimo</mat-option><mat-option value="agotado">Agotado</mat-option>
          </mat-select>
        </mat-form-field>
        <div class="filter-actions"><button mat-icon-button color="primary" type="submit" [disabled]="loading()" aria-label="Aplicar" title="Aplicar" matTooltip="Aplicar"><mat-icon aria-hidden="true">check</mat-icon></button><button mat-icon-button type="button" (click)="limpiarFiltros()" [disabled]="loading()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button></div>
      </form>
    
      @if (error()) {
        <app-feedback-state type="error" title="No fue posible cargar las existencias" [message]="error()">
      <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
    </app-feedback-state>
      }
      @if (loading()) {
        <app-feedback-state type="loading" title="Cargando existencias"></app-feedback-state>
      }
    
      @if (!loading() && !error()) {
        @if (existencias().length === 0) {
          <div class="empty app-list-empty">
            <mat-icon>warehouse</mat-icon><h2>No se encontraron existencias</h2><p>Cambia los filtros o registra una nueva existencia.</p>
            @if (puedeCrear()) {
              <button mat-icon-button color="primary" type="button" (click)="nueva()" [disabled]="apertura.pendiente()" aria-label="Crear existencia" title="Crear existencia" matTooltip="Crear existencia"><mat-icon aria-hidden="true">add</mat-icon></button>
            }
          </div>
        }
        @if (existencias().length > 0) {
          <div class="table-shell app-table-shell" role="region" aria-label="Tabla de existencias" tabindex="0">
            <table class="app-data-table">
              <caption class="sr-only">Existencias de inventario por variante</caption>
              <thead><tr><th>Producto / variante</th><th>Almacén / ubicación</th><th>Físico</th><th>Reservado</th><th>Disponible</th><th>Tránsito</th><th>Mín.</th><th>Máx.</th><th>Estado</th><th class="actions-heading">Acciones</th></tr></thead>
            <tbody>
              @for (item of existencias(); track trackById($index, item)) {
                <tr>
                  <td data-label="Producto / variante"><strong>{{ item.productoNombre }}</strong><small>{{ item.varianteSku || ('#' + item.productoVarianteId) }}</small></td>
                  <td data-label="Almacén / ubicación"><strong>{{ item.almacenCodigo }} · {{ item.almacenNombre }}</strong><small>{{ item.ubicacionCodigo ? item.ubicacionCodigo + ' · ' : '' }}{{ item.ubicacionNombre || 'Raíz de almacén' }}</small></td>
                  <td data-label="Físico">{{ item.stockFisico }}</td><td data-label="Reservado">{{ item.stockReservado }}</td><td data-label="Disponible"><strong>{{ item.stockDisponible }}</strong></td><td data-label="Tránsito">{{ item.stockTransito }}</td><td data-label="Mín.">{{ item.stockMinimo }}</td><td data-label="Máx.">{{ item.stockMaximo ?? '—' }}</td>
                  <td data-label="Estado">@if (item.estaAgotada) {
                    <span class="status agotado">Agotado</span>
                    }@if (!item.estaAgotada && item.tieneStockBajo) {
                    <span class="status bajo">Bajo mínimo</span>
                    }@if (!item.estaAgotada && !item.tieneStockBajo) {
                    <span class="status ok">Disponible</span>
                  }</td>
                    <td data-label="Acciones" class="row-actions actions">
                      <button class="action-view" mat-icon-button type="button" title="Ver detalle" [attr.aria-label]="'Ver existencia ' + item.id" [appConsultaRegistro]="{ titulo: 'Existencia: ' + item.productoNombre, campos: { 'Producto': item.productoNombre, 'Variante': item.varianteSku, 'Almacén': item.almacenCodigo + ' · ' + item.almacenNombre, 'Ubicación': item.ubicacionNombre || 'Raíz de almacén', 'Stock físico': item.stockFisico, 'Reservado': item.stockReservado, 'Disponible': item.stockDisponible, 'En tránsito': item.stockTransito, 'Stock mínimo': item.stockMinimo, 'Stock máximo': item.stockMaximo, 'Estado': item.estaAgotada ? 'Agotado' : item.tieneStockBajo ? 'Bajo mínimo' : 'Disponible', 'Fecha de creación': item.fechaCreacion, 'Fecha de actualización': item.fechaActualizacion } }"><mat-icon>visibility</mat-icon></button>
                      @if (puedeEditar()) {
                      <button mat-icon-button color="primary" type="button" (click)="editar(item)" [disabled]="apertura.pendiente()" aria-label="Configurar" title="Configurar" matTooltip="Configurar"><mat-icon aria-hidden="true">tune</mat-icon></button>
                      }
                      @if (puedeConsultarTrazabilidad()) {
                        <button mat-icon-button type="button" (click)="trazabilidad(item)" [disabled]="loading() || apertura.pendiente()" aria-label="Consultar trazabilidad" title="Consultar trazabilidad" matTooltip="Consultar trazabilidad"><mat-icon aria-hidden="true">qr_code_2</mat-icon></button>
                      }
                    </td>
                </tr>
              }
            </tbody>
          </table>
          </div>
          <mat-paginator [length]="totalCount()" [pageIndex]="page - 1" [pageSize]="pageSize" [pageSizeOptions]="[10,25,50,100]" showFirstLastButtons (page)="onPageChange($event)" aria-label="Paginación de existencias"></mat-paginator>
      }
    }
      </div>
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host{display:block}.page{padding:24px;max-width:1500px;margin:0 auto}.header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:24px}.header-actions{display:flex;gap:8px;flex-wrap:wrap}.eyebrow{margin:0 0 4px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;opacity:.65}h1{margin:0;font-size:clamp(24px,3vw,34px)}.subtitle{margin:6px 0 0;opacity:.72}.feedback,.loading,.empty{display:flex;align-items:center;justify-content:center;gap:10px;padding:28px;border-radius:12px}.feedback.error{justify-content:flex-start;border:1px solid rgba(244,67,54,.32);background:rgba(244,67,54,.06)}.empty{min-height:220px;flex-direction:column;text-align:center;border:0}.empty h2,.empty p{margin:0}.table-shell{overflow-x:auto;border:1px solid rgba(127,127,127,.22);border-radius:12px}table{width:100%;border-collapse:collapse;min-width:1200px}th,td{padding:14px 16px;text-align:left;border-bottom:1px solid rgba(127,127,127,.16);vertical-align:middle}th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;opacity:.72}td small{display:block;margin-top:3px;opacity:.65}.row-actions{display:flex;align-items:center;gap:2px;white-space:nowrap}.status{display:inline-flex;padding:4px 9px;border-radius:999px;font-size:12px;font-weight:700}.status.ok{background:rgba(46,125,50,.14)}.status.bajo{background:rgba(245,124,0,.14)}.status.agotado{background:rgba(198,40,40,.14)}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:640px){.page{padding:16px}.header{flex-direction:column}.header-actions{width:100%}}
  `]
})
export class ExistenciasVarianteListComponent implements OnInit, OnDestroy {
  readonly apertura = crearAperturaRutaInstitucional('Inventario');
  private readonly destroyRef = inject(DestroyRef);
  private readonly ctx = crearContextoListadoInventario('Inventario');
  private consulta?: Subscription;
  private readonly _existencias = signal<ExistenciaVariante[]>([]);
  readonly existencias = computed(() => this.ctx.vigente() ? this._existencias() : []);
  private readonly _totalCount = signal(0);
  readonly totalCount = computed(() => this.ctx.vigente() ? this._totalCount() : 0);
  private readonly _loading = signal(false);
  readonly loading = computed(() => this.ctx.vigente() ? this._loading() : false);
  private readonly _error = signal('');
  readonly error = computed(() => this.ctx.vigente() ? this._error() : 'El contexto de inventario cambió. Vuelve a abrir la sección.');
  readonly puedeCrear = computed(() => this.ctx.vigente('Crear') && this.permisosRuntime.puede('Inventario', 'Crear'));
  readonly puedeEditar = computed(() => this.ctx.vigente('Editar') && this.permisosRuntime.puede('Inventario', 'Editar'));
  readonly puedeConsultarTrazabilidad = computed(() => this.ctx.vigente() && this.permisosRuntime.puede('MovimientosInventario', 'Ver'));
  productoVarianteId: number | null = null;
  almacenId: number | null = null;
  ubicacionAlmacenId: number | null = null;
  estadoStock: '' | 'bajo' | 'agotado' = '';
  page = 1;
  pageSize = 25;

  constructor(private readonly service: ExistenciaVarianteService, private readonly permisosRuntime: PermisosRuntimeService, private readonly router: Router) {}

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.consulta?.unsubscribe();
    if (!this.ctx.vigente()) { this._existencias.set([]); this._totalCount.set(0); this._loading.set(false); return; }
    this._loading.set(true);
    this._error.set('');
    this._existencias.set([]);
    this._totalCount.set(0);
    if ([this.productoVarianteId, this.almacenId, this.ubicacionAlmacenId].some(id => id != null && this.positivo(id) === undefined)) {
      this._loading.set(false);
      this._error.set('Los identificadores de variante, almacén y ubicación deben ser enteros positivos.');
      return;
    }
    if (!['', 'bajo', 'agotado'].includes(this.estadoStock)) {
      this._loading.set(false);
      this._error.set('Selecciona un estado de stock válido.');
      return;
    }
    const filtro: ExistenciaVarianteFiltro = { page:this.page, pageSize:this.pageSize, productoVarianteId:this.positivo(this.productoVarianteId), almacenId:this.positivo(this.almacenId), ubicacionAlmacenId:this.positivo(this.ubicacionAlmacenId), stockBajo:this.estadoStock==='bajo'?true:undefined, agotada:this.estadoStock==='agotado'?true:undefined, sortBy:'ProductoVarianteId', sortDirection:'asc' };
    this.consulta = this.service.getPaged(filtro).pipe(finalize(() => this._loading.set(false))).subscribe({
      next: response => {
        if (!this.ctx.vigente()) return;
        if (response?.success !== true || !paginaCoherente(response.data, filtro.page, filtro.pageSize) ||
            !response.data.items.every(item => typeof item.varianteSku === 'string' && typeof item.productoNombre === 'string' && existenciaInventarioValida(item, item.id))) {
          this.falloConsulta();
          return;
        }
        this._existencias.set(response.data.items);
        this._totalCount.set(response.data.totalCount);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this._existencias.set([]);
    this._totalCount.set(0);
    this._error.set('No se pudieron cargar las existencias.');
  }

  async nueva(): Promise<void> {
    await this.apertura.abrir('Crear',()=>this.puedeCrear()&&!this.loading()&&!this.error(),()=>this.router.navigate(['/inventario/existencias/nueva']));
  }
  async editar(item: ExistenciaVariante): Promise<void> {
    await this.apertura.abrir('Editar',()=>this.puedeEditar()&&!this.loading()&&!this.error()&&this.existencias().includes(item),
      ()=>this.router.navigate(['/inventario/existencias',item.id,'editar']));
  }
  async trazabilidad(item: ExistenciaVariante): Promise<void> {
    if (this.destroyRef.destroyed || !this.puedeConsultarTrazabilidad() || this.loading() || this.error() ||
        !this.existencias().includes(item) || this.positivo(item.productoVarianteId) === undefined) return;
    await this.router.navigate(['/inventario/trazabilidad', item.productoVarianteId]);
  }
  aplicarFiltros(): void { this.page=1; this.cargar(); }
  limpiarFiltros(): void { this.productoVarianteId=null; this.almacenId=null; this.ubicacionAlmacenId=null; this.estadoStock=''; this.page=1; this.cargar(); }
  onPageChange(event: PageEvent): void { if (this.loading() || this.error()) return; this.page=event.pageIndex+1; this.pageSize=event.pageSize; this.cargar(); }
  trackById(_: number,item: ExistenciaVariante): number { return item.id; }
  private positivo(value: number|null): number|undefined { return value != null && Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : undefined; }
}
