import {FechaRegionalPipe, MonedaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearAperturaRutaInstitucional } from '../../shared/modal-institucional/apertura-ruta-institucional';
import { idComercial, paginaComercial } from '../../shared/detalle-documental/pagina-comercial';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, Subscription } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EstadoOrdenCompra, EstadoOrdenCompraNombre, OrdenCompra } from '../../core/models/orden-compra.model';
import { Proveedor } from '../../core/models/proveedor.model';
import { OrdenCompraService } from '../../services/orden-compra.service';
import { ProveedorService } from '../../services/proveedor.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-ordenes-compra-shell',
  standalone: true,
  imports: [FechaRegionalPipe, MonedaRegionalPipe, NumeroRegionalPipe, MatTooltipModule,
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    FeedbackStateComponent,
    MatSelectModule
  ],
  template: `
    <section class="page-shell" aria-labelledby="ordenes-title">
      <header class="page-header">
        <div>
          
          <h1 id="ordenes-title">Órdenes de compra</h1>
          <p>Consulta órdenes de compra y su estado de aprobación. Las existencias cambian al confirmar la recepción.</p>
        </div>
        @if (permisosRuntime.puede('Compras', 'Crear')) {
          <button mat-icon-button type="button" (click)="nuevaOrden()" [disabled]="operacionEnCurso()" aria-label="Nueva orden" title="Nueva orden" matTooltip="Nueva orden"><mat-icon aria-hidden="true">add_shopping_cart</mat-icon></button>
        }
      </header>

      <div class="card app-list-surface">
      <form class="filters app-table-filters" (ngSubmit)="aplicarFiltros()" aria-label="Filtros de órdenes de compra">
        <mat-form-field appearance="outline">
          <mat-label>Número</mat-label>
          <input matInput [(ngModel)]="numero" name="numero" autocomplete="off">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Estado</mat-label>
          <mat-select [(ngModel)]="estado" name="estado">
            <mat-option value="">Todos</mat-option>
            @for (item of estados; track item) {
              <mat-option [value]="item">{{ etiquetaEstado(item) }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Proveedor</mat-label>
          <mat-select [(ngModel)]="proveedorId" name="proveedorId" [disabled]="proveedoresLoading() || !!proveedoresError()">
            <mat-option [value]="null">Todos</mat-option>
            @for (proveedor of proveedores(); track proveedor.id) {
              <mat-option [value]="proveedor.id">{{ proveedor.nombre }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Desde</mat-label>
          <input matInput type="date" [(ngModel)]="desde" name="desde">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Hasta</mat-label>
          <input matInput type="date" [(ngModel)]="hasta" name="hasta">
        </mat-form-field>
        <div class="filter-actions">
          <button mat-icon-button type="submit" [disabled]="operacionEnCurso()" aria-label="Filtrar" title="Filtrar" matTooltip="Filtrar"><mat-icon aria-hidden="true">search</mat-icon></button>
          <button mat-icon-button type="button" (click)="limpiarFiltros()" [disabled]="operacionEnCurso()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
        </div>
      </form>

      <div class="proveedores-feedback">
        @if (proveedoresLoading()) {
          <app-feedback-state type="loading" title="Cargando proveedores disponibles"></app-feedback-state>
        } @else if (proveedoresError()) {
          <app-feedback-state type="error" title="No fue posible cargar los proveedores disponibles" [message]="proveedoresError() || ''">
            <button mat-icon-button type="button" (click)="cargarProveedores()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
          </app-feedback-state>
        } @else if (proveedores().length === 0) {
          <p role="status">No hay proveedores activos disponibles.</p>
        }
      </div>

      @if (loading()) {
        <app-feedback-state type="loading" title="Cargando órdenes de compra"></app-feedback-state>
      } @else if (error()) {
        <app-feedback-state type="error" title="No fue posible cargar las órdenes de compra" [message]="error() || ''">
          <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </app-feedback-state>
      } @else if (ordenes().length === 0) {
        <div class="state-panel app-list-empty" role="status"><mat-icon aria-hidden="true">inbox</mat-icon><strong>No se encontraron órdenes</strong><p>Cambia los filtros para ampliar la búsqueda.</p></div>
      } @else {
        <div class="table-wrap app-table-shell" role="region" aria-label="Tabla de órdenes de compra" tabindex="0">
          <table class="app-data-table">
            <thead>
              <tr><th>Número</th><th>Proveedor</th><th>Estado</th><th>Fecha esperada</th><th class="numeric app-col-number">Total</th><th class="actions-heading">Acciones</th></tr>
            </thead>
            <tbody>
              @for (orden of ordenes(); track orden.id) {
                <tr [class.selected]="detalle()?.id === orden.id">
                  <td><strong>{{ orden.numeroOrden }}</strong></td>
                  <td>{{ orden.proveedorNombre }}</td>
                  <td><span class="status" [attr.data-status]="orden.estado">{{ etiquetaEstado(orden.estado) }}</span></td>
                  <td>{{ orden.fechaEsperadaUtc ? (orden.fechaEsperadaUtc | fechaRegional:'mediumDate') : '—' }}</td>
                  <td class="numeric app-col-number">{{ orden.total | monedaRegional:orden.moneda:'symbol-narrow':'1.2-2' }}</td>
                  <td class="row-actions actions">
                    <button mat-icon-button type="button" (click)="verDetalle(orden.id)" [disabled]="operacionEnCurso()" aria-label="Ver" title="Ver" matTooltip="Ver"><mat-icon aria-hidden="true">visibility</mat-icon></button>
                    @if (esBorrador(orden) && permisosRuntime.puede('Compras', 'Editar')) {
                      <button mat-icon-button type="button" (click)="editarOrden(orden.id)" [disabled]="operacionEnCurso()" aria-label="Editar" title="Editar" matTooltip="Editar"><mat-icon aria-hidden="true">edit</mat-icon></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <mat-paginator
          [length]="totalCount()"
          [pageIndex]="page - 1"
          [pageSize]="pageSize"
          [pageSizeOptions]="[10, 25, 50, 100]"
          [disabled]="operacionEnCurso()"
          (page)="cambiarPagina($event)"
          aria-label="Paginación de órdenes de compra">
        </mat-paginator>
      }

      </div>
      @if (detalleLoading()) {
        <div class="detail-panel state-panel" role="status"><mat-spinner diameter="32"></mat-spinner><span>Cargando detalle…</span></div>
      } @else if (detalleError()) {
        <div class="detail-panel state-panel error" role="alert">
          <span>{{ detalleError() }}</span>
          <button mat-icon-button type="button" (click)="reintentarDetalle()" aria-label="Reintentar detalle" title="Reintentar detalle" matTooltip="Reintentar detalle"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      } @else if (detalle(); as orden) {
        <article class="detail-panel" aria-labelledby="detail-title">
          <div class="detail-heading">
            <div><p class="eyebrow">Detalle</p><h2 id="detail-title">{{ orden.numeroOrden }}</h2></div>
            <div class="row-actions">
              @if (esBorrador(orden) && permisosRuntime.puede('Compras', 'Editar')) {
                <button mat-icon-button type="button" (click)="editarOrden(orden.id)" [disabled]="accionLoading() || confirmando()" aria-label="Editar" title="Editar" matTooltip="Editar"><mat-icon aria-hidden="true">edit</mat-icon></button>
              }
              @if (permisosRuntime.puede('Compras', 'Ver')) {
                <a mat-stroked-button [routerLink]="['/ordenes-compra', orden.id, 'three-way-match']">Ver conciliación</a>
              }
              <button mat-icon-button type="button" (click)="cerrarDetalle()" aria-label="Cerrar detalle" [disabled]="accionLoading() || confirmando()"><mat-icon>close</mat-icon></button>
            </div>
          </div>

          @if (accionError()) {
            <div class="action-feedback error" role="alert"><mat-icon>error_outline</mat-icon><span>{{ accionError() }}</span></div>
          } @else if (accionMensaje()) {
            <div class="action-feedback success" role="status"><mat-icon>check_circle</mat-icon><span>{{ accionMensaje() }}</span></div>
          }

          <dl class="summary-grid">
            <div><dt>Proveedor</dt><dd>{{ orden.proveedorNombre }}</dd></div>
            <div><dt>Estado</dt><dd>{{ etiquetaEstado(orden.estado) }}</dd></div>
            <div><dt>Moneda</dt><dd>{{ orden.moneda }}</dd></div>
            <div><dt>Total</dt><dd>{{ orden.total | monedaRegional:orden.moneda:'symbol-narrow':'1.2-2' }}</dd></div>
            <div><dt>Solicitud origen</dt><dd>{{ orden.solicitudCompraId || 'Sin vínculo' }}</dd></div>
            <div><dt>Fecha esperada</dt><dd>{{ orden.fechaEsperadaUtc ? (orden.fechaEsperadaUtc | fechaRegional:'mediumDate') : 'Sin definir' }}</dd></div>
          </dl>

          <div class="lifecycle-actions" aria-label="Acciones de ciclo de vida de la orden">
            @if (esBorrador(orden) && permisosRuntime.puede('Compras', 'Confirmar')) {
              <button mat-icon-button type="button" (click)="enviarAprobacion(orden)" [disabled]="accionLoading() || confirmando()" aria-label="Enviar a aprobación" title="Enviar a aprobación" matTooltip="Enviar a aprobación"><mat-icon aria-hidden="true">forward_to_inbox</mat-icon></button>
            }
            @if (esPendienteAprobacion(orden) && permisosRuntime.puede('Compras', 'Aprobar')) {
              <button mat-icon-button type="button" (click)="aprobar(orden)" [disabled]="accionLoading() || confirmando()" aria-label="Aprobar" title="Aprobar" matTooltip="Aprobar"><mat-icon aria-hidden="true">verified</mat-icon></button>
            }
            @if (esCancelable(orden) && permisosRuntime.puede('Compras', 'Anular')) {
              <button mat-icon-button type="button" (click)="cancelar(orden)" [disabled]="accionLoading() || confirmando()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">cancel</mat-icon></button>
            }
            @if (accionLoading()) {
              <span class="action-progress" role="status"><mat-spinner diameter="22"></mat-spinner> Procesando…</span>
            }
          </div>

          <div class="detail-lines" role="region" aria-label="Líneas de la orden">
            @for (linea of orden.detalles; track linea.id) {
              <div class="line-card">
                <div>
                  <strong>{{ linea.productoNombreSnapshot || ('Producto #' + linea.productoId) }}</strong>
                  <span>{{ descripcionVariante(linea) }}</span>
                </div>
                <div class="line-totals"><span>{{ linea.cantidadOrdenada }} × {{ linea.precioUnitario | numeroRegional:'1.2-2' }}</span><strong>{{ linea.total | monedaRegional:orden.moneda:'symbol-narrow':'1.2-2' }}</strong></div>
              </div>
            }
          </div>
        </article>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; min-inline-size: 0; max-inline-size: 100%; }
    .page-shell { display: grid; grid-template-columns:minmax(0,1fr); min-width:0; gap: 1.25rem; }
    .page-header, .detail-heading { display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; }
    .page-header > div, .detail-heading > div, .line-card > div { min-inline-size: 0; max-inline-size: 100%; overflow-wrap: anywhere; }
    .page-header h1, .detail-heading h2 { margin: .1rem 0 .35rem; }
    .page-header p { margin: 0; max-width: 70ch; color: var(--color-text-muted); }
    .eyebrow { margin: 0; font-size: .75rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--primary-color, #3157d5); }
    
    .filter-actions, .row-actions, .lifecycle-actions { display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
    
    .state-panel { min-height: 9rem; display: flex; align-items: center; justify-content: center; gap: .75rem; border: 1px dashed var(--border-color, #d6dae3); border-radius: 1rem; padding: 1rem; }
    .state-panel.error { color: var(--warn-color, #b3261e); }
    .table-wrap { overflow-x: auto; border: 1px solid var(--border-color, #e1e4ea); border-radius: 1rem; }
    table { width: 100%; border-collapse: collapse; min-width: 900px; }
    th, td { padding: .85rem 1rem; text-align: left; border-bottom: 1px solid var(--color-border); }
    th { font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; }
    tr:last-child td { border-bottom: 0; }
    tr.selected { background: var(--surface-variant, #f5f7ff); }
    .numeric { text-align: right; }
    .status { display: inline-flex; border-radius: 999px; padding: .25rem .6rem; background: var(--surface-variant, #eef1f5); font-size: .8rem; font-weight: 700; }
    .status[data-status='Aprobada'], .status[data-status='3'] { background: #e6f4ea; color: #176b36; }
    .status[data-status='Cancelada'], .status[data-status='4'] { background: #fde8e7; color: #9b1c16; }
    .status[data-status='PendienteAprobacion'], .status[data-status='2'] { background: #fff4d6; color: #805900; }
    .detail-panel { border: 1px solid var(--border-color, #dfe3ea); border-radius: 1rem; padding: 1rem; background: var(--color-surface); box-sizing: border-box; min-inline-size: 0; max-inline-size: 100%; }
    .summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; margin: 1rem 0; }
    .summary-grid div { min-inline-size: 0; padding: .75rem; border-radius: .75rem; background: var(--surface-variant, #f6f7f9); overflow-wrap: anywhere; }
    dt { font-size: .75rem; color: var(--color-text-muted); }
    dd { margin: .25rem 0 0; font-weight: 600; }
    .action-feedback { display: flex; align-items: center; gap: .5rem; margin-top: .85rem; padding: .7rem .8rem; border-radius: .75rem; min-inline-size: 0; }
    .action-feedback > span { min-inline-size: 0; overflow-wrap: anywhere; }
    .action-feedback > mat-icon { flex: 0 0 auto; }
    .action-feedback.error { color: #9b1c16; background: #fde8e7; }
    .action-feedback.success { color: #176b36; background: #e6f4ea; }
    .lifecycle-actions { padding: .85rem 0 1rem; border-top: 1px solid var(--color-border); min-inline-size: 0; max-inline-size: 100%; }
    .lifecycle-actions > button { box-sizing: border-box; min-inline-size: min(100%, var(--target-min, 44px)); max-inline-size: 100%; min-block-size: var(--target-min, 44px); height: auto; white-space: normal; overflow-wrap: anywhere; line-height: 1.25; padding-block: .5rem; }
    .lifecycle-actions > button mat-icon { flex: 0 0 auto; }
    .action-progress { display: inline-flex; gap: .45rem; align-items: center; color: var(--color-text-muted); }
    .detail-lines { display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
    .line-card { display: flex; justify-content: space-between; gap: 1rem; padding: .75rem 0; border-top: 1px solid var(--color-border); }
    .line-card span { display: block; margin-top: .25rem; color: var(--color-text-muted); }
    .line-totals { text-align: right; }
    @media (max-width: 900px) {  .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 600px) {
      .page-header, .detail-heading, .line-card { flex-direction: column; }
      .summary-grid { grid-template-columns: minmax(0, 1fr); }
      .row-actions { flex-wrap: wrap; }
      .lifecycle-actions { flex-direction: column; align-items: stretch; }
      .lifecycle-actions > button { inline-size: 100%; }
      .line-totals { text-align: left; }
    }
  `]
})
export class OrdenesCompraShellComponent implements OnInit, OnDestroy {
  readonly apertura = crearAperturaRutaInstitucional('Compras');
  readonly ordenes = signal<OrdenCompra[]>([]);
  readonly proveedores = signal<Proveedor[]>([]);
  readonly proveedoresLoading = signal(false);
  readonly proveedoresError = signal<string | null>(null);
  readonly totalCount = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly detalle = signal<OrdenCompra | null>(null);
  readonly detalleId = signal<number | null>(null);
  readonly detalleLoading = signal(false);
  readonly detalleError = signal<string | null>(null);
  readonly accionLoading = signal(false);
  readonly confirmando = signal(false);
  readonly accionError = signal<string | null>(null);
  readonly accionMensaje = signal<string | null>(null);

  readonly estados: EstadoOrdenCompraNombre[] = ['Borrador', 'PendienteAprobacion', 'Aprobada', 'Cancelada'];
  page = 1;
  pageSize = 10;
  numero = '';
  estado: EstadoOrdenCompraNombre | '' = '';
  proveedorId: number | null = null;
  desde = '';
  hasta = '';

  private listaSubscription?: Subscription;
  private detalleSubscription?: Subscription;
  private proveedoresSubscription?: Subscription;
  private accionSubscription?: Subscription;
  private secuenciaLista = 0;
  private destruido = false;
  private secuenciaDetalle = 0;

  constructor(
    private readonly ordenService: OrdenCompraService,
    private readonly proveedorService: ProveedorService,
    private readonly router: Router,
    public readonly permisosRuntime: PermisosRuntimeService,
    private readonly alerts: AppAlertService
  ) {}

  ngOnInit(): void {
    this.cargarProveedores();
    this.cargar();
  }

  cargarProveedores(): void {
    if (this.destruido) return;
    this.proveedoresSubscription?.unsubscribe();
    this.proveedores.set([]);
    this.proveedoresError.set(null);
    this.proveedoresLoading.set(true);
    this.proveedoresSubscription = this.proveedorService.getActivos().subscribe({
      next: response => {
        if (response?.success !== true || !Array.isArray(response.data) ||
            !response.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && typeof item.activo === 'boolean')) {
          this.falloProveedores();
          return;
        }
        this.proveedores.set(response.data);
        this.proveedoresLoading.set(false);
      },
      error: () => this.falloProveedores()
    });
  }

  private falloProveedores(): void {
    this.proveedores.set([]);
    this.proveedoresError.set('No se pudo consultar el catálogo de proveedores. Puedes consultar las órdenes sin cambiar el proveedor seleccionado.');
    this.proveedoresLoading.set(false);
  }

  ngOnDestroy(): void {
    this.destruido = true;
    ++this.secuenciaLista;
    ++this.secuenciaDetalle;
    this.listaSubscription?.unsubscribe();
    this.detalleSubscription?.unsubscribe();
    this.proveedoresSubscription?.unsubscribe();
    this.accionSubscription?.unsubscribe();
  }

  operacionEnCurso(): boolean {
    return this.destruido || this.accionLoading() || this.confirmando() || this.apertura.pendiente();
  }

  private ordenValida(orden: OrdenCompra | null | undefined): orden is OrdenCompra {
    return !!orden && idComercial(orden.id) && typeof orden.numeroOrden === 'string' &&
      typeof orden.proveedorNombre === 'string' && typeof orden.moneda === 'string' && /^[A-Z]{3}$/.test(orden.moneda) &&
      Number.isFinite(orden.total) && Array.isArray(orden.detalles) &&
      [1, 2, 3, 4, 'Borrador', 'PendienteAprobacion', 'Aprobada', 'Cancelada'].includes(orden.estado);
  }

  cargar(): void {
    if (this.destruido) return;
    const secuencia = ++this.secuenciaLista;
    this.listaSubscription?.unsubscribe();
    this.ordenes.set([]);
    this.totalCount.set(0);
    this.error.set(null);
    if (this.desde && this.hasta && this.desde > this.hasta) {
      this.error.set('La fecha inicial no puede ser posterior a la fecha final.');
      this.loading.set(false);
      return;
    }
    const pagina = this.page;
    const tamano = this.pageSize;
    this.loading.set(true);
    this.listaSubscription = this.ordenService.getPaged({
      page: pagina,
      pageSize: tamano,
      numero: this.numero || null,
      estado: this.estado || null,
      proveedorId: this.proveedorId,
      desde: this.desde || null,
      hasta: this.hasta || null,
      sortBy: 'FechaCreacion',
      sortDirection: 'desc'
    }).pipe(finalize(() => {
      if (secuencia === this.secuenciaLista) this.loading.set(false);
    })).subscribe({
      next: response => {
        if (secuencia !== this.secuenciaLista) return;
        const datos = paginaComercial(response, pagina, tamano, orden => this.ordenValida(orden));
        if (!datos) {
          this.ordenes.set([]);
          this.totalCount.set(0);
          this.error.set('No fue posible cargar las órdenes de compra. Intenta nuevamente.');
          return;
        }
        if (pagina > 1 && pagina > datos.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.ordenes.set(datos.items);
        this.totalCount.set(datos.totalCount);
      },
      error: () => {
        if (secuencia !== this.secuenciaLista) return;
        this.ordenes.set([]);
        this.totalCount.set(0);
        this.error.set('No fue posible cargar las órdenes de compra. Intenta nuevamente.');
      }
    });
  }

  aplicarFiltros(): void {
    if (this.operacionEnCurso()) return;
    this.page = 1;
    this.cerrarDetalle();
    this.cargar();
  }

  limpiarFiltros(): void {
    if (this.operacionEnCurso()) return;
    this.numero = '';
    this.estado = '';
    this.proveedorId = null;
    this.desde = '';
    this.hasta = '';
    this.aplicarFiltros();
  }

  cambiarPagina(event: PageEvent): void {
    if (this.operacionEnCurso() || this.loading() || this.error() ||
        !Number.isSafeInteger(event.pageIndex) || event.pageIndex < 0 || ![10, 25, 50, 100].includes(event.pageSize)) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cerrarDetalle();
    this.cargar();
  }

  async nuevaOrden(): Promise<void> {
    await this.apertura.abrir('Crear',()=>!this.destruido&&!this.accionLoading()&&!this.confirmando()&&this.permisosRuntime.puede('Compras','Crear'),
      ()=>this.router.navigate(['/ordenes-compra/nueva']));
  }

  async editarOrden(id: number): Promise<void> {
    const actual=this.detalle()?.id===id?this.detalle():this.ordenes().find(o=>o.id===id);
    const vigente=()=>!this.destruido&&!this.accionLoading()&&!this.confirmando()&&idComercial(id)&&!!actual&&this.esBorrador(actual)&&
      (this.detalle()===actual||this.ordenes().includes(actual))&&this.permisosRuntime.puede('Compras','Editar');
    await this.apertura.abrir('Editar',vigente,()=>this.router.navigate(['/ordenes-compra',id,'editar']));
  }

  esBorrador(orden: OrdenCompra): boolean { return orden.estado === 1 || orden.estado === 'Borrador'; }

  esPendienteAprobacion(orden: OrdenCompra): boolean {
    return orden.estado === 2 || orden.estado === 'PendienteAprobacion';
  }

  esCancelable(orden: OrdenCompra): boolean {
    return this.esBorrador(orden) || this.esPendienteAprobacion(orden);
  }

  verDetalle(id: number): void {
    if (this.operacionEnCurso() || !idComercial(id)) return;
    const secuencia = ++this.secuenciaDetalle;
    this.detalleId.set(id);
    this.detalle.set(null);
    this.detalleSubscription?.unsubscribe();
    this.limpiarFeedbackAccion();
    this.detalleLoading.set(true);
    this.detalleError.set(null);
    this.detalleSubscription = this.ordenService.getById(id).pipe(finalize(() => {
      if (secuencia === this.secuenciaDetalle) this.detalleLoading.set(false);
    })).subscribe({
      next: response => {
        if (secuencia !== this.secuenciaDetalle) return;
        if (response?.success !== true || !this.ordenValida(response.data) || response.data.id !== id) {
          this.detalle.set(null);
          this.detalleError.set(response?.message || 'No fue posible cargar el detalle de la orden.');
          return;
        }
        this.detalle.set(response.data);
      },
      error: () => {
        if (secuencia !== this.secuenciaDetalle) return;
        this.detalle.set(null);
        this.detalleError.set('No fue posible cargar el detalle de la orden.');
      }
    });
  }

  reintentarDetalle(): void {
    const id = this.detalleId();
    if (id !== null) this.verDetalle(id);
  }

  private accionPermitida(orden: OrdenCompra, permiso: string, estadoValido: (actual: OrdenCompra) => boolean): boolean {
    const actual = this.detalle();
    return !this.operacionEnCurso() && !this.detalleLoading() &&
      !!actual && actual.id === orden.id && estadoValido(actual) && this.permisosRuntime.puede('Compras', permiso);
  }

  async enviarAprobacion(orden: OrdenCompra): Promise<void> {
    const autorizado = () => this.accionPermitida(orden, 'Confirmar', actual => this.esBorrador(actual));
    if (!autorizado()) return;
    const secuencia = this.secuenciaDetalle;
    this.confirmando.set(true);
    let confirmado: boolean;
    try {
      confirmado = await this.alerts.confirmar({
        titulo: 'Enviar orden a aprobación',
        mensaje: `La orden ${orden.numeroOrden} dejará de ser editable como borrador.`,
        detalle: 'La operación conserva sus líneas y totales, pero inicia el flujo de aprobación.',
        tipo: 'advertencia',
        confirmarTexto: 'Enviar a aprobación'
      });
    } finally { this.confirmando.set(false); }
    if (!confirmado || secuencia !== this.secuenciaDetalle || !autorizado()) return;
    this.ejecutarAccion(orden.id, 'PendienteAprobacion', () => this.ordenService.enviarAprobacion(orden.id), 'Orden enviada a aprobación correctamente.');
  }

  async aprobar(orden: OrdenCompra): Promise<void> {
    const autorizado = () => this.accionPermitida(orden, 'Aprobar', actual => this.esPendienteAprobacion(actual));
    if (!autorizado()) return;
    const secuencia = this.secuenciaDetalle;
    this.confirmando.set(true);
    let confirmado: boolean;
    try {
      confirmado = await this.alerts.confirmar({
        titulo: 'Aprobar orden de compra',
        mensaje: `¿Aprobar la orden ${orden.numeroOrden}?`,
        detalle: 'La aprobación no recibe mercancía ni modifica inventario; el impacto ocurre en la recepción autorizada.',
        confirmarTexto: 'Aprobar orden'
      });
    } finally { this.confirmando.set(false); }
    if (!confirmado || secuencia !== this.secuenciaDetalle || !autorizado()) return;
    this.ejecutarAccion(orden.id, 'Aprobada', () => this.ordenService.aprobar(orden.id), 'Orden de compra aprobada correctamente.');
  }

  async cancelar(orden: OrdenCompra): Promise<void> {
    const autorizado = () => this.accionPermitida(orden, 'Anular', actual => this.esCancelable(actual));
    if (!autorizado()) return;
    const secuencia = this.secuenciaDetalle;
    this.confirmando.set(true);
    let motivo: string | null;
    try {
      motivo = await this.alerts.solicitarTexto({
        titulo: 'Cancelar orden de compra',
        mensaje: `La orden ${orden.numeroOrden} se marcará como cancelada y no podrá continuar su ciclo.`,
        detalle: 'Indica un motivo trazable para la auditoría.',
        tipo: 'peligro',
        entrada: { etiqueta: 'Motivo de cancelación', requerida: true },
        confirmarTexto: 'Cancelar orden'
      });
    } finally { this.confirmando.set(false); }
    if (!motivo?.trim() || secuencia !== this.secuenciaDetalle || !autorizado()) return;
    this.ejecutarAccion(orden.id, 'Cancelada', () => this.ordenService.cancelar(orden.id, motivo), 'Orden de compra cancelada correctamente.');
  }

  cerrarDetalle(): void {
    if (this.operacionEnCurso()) return;
    this.secuenciaDetalle++;
    this.detalleSubscription?.unsubscribe();
    this.accionSubscription?.unsubscribe();
    this.detalleId.set(null);
    this.detalle.set(null);
    this.detalleLoading.set(false);
    this.detalleError.set(null);
    this.accionLoading.set(false);
    this.limpiarFeedbackAccion();
  }

  etiquetaEstado(estado: EstadoOrdenCompra): string {
    switch (estado) {
      case 1:
      case 'Borrador':
        return 'Borrador';
      case 2:
      case 'PendienteAprobacion':
        return 'Pendiente de aprobación';
      case 3:
      case 'Aprobada':
        return 'Aprobada';
      case 4:
      case 'Cancelada':
        return 'Cancelada';
    }
  }

  descripcionVariante(linea: OrdenCompra['detalles'][number]): string {
    return [linea.productoSkuSnapshot, linea.productoMarcaSnapshot, linea.productoModeloSnapshot, linea.productoColorSnapshot, linea.productoTallaSnapshot]
      .filter((valor): valor is string => Boolean(valor?.trim()))
      .join(' · ') || 'Sin atributos de variante';
  }

  private ejecutarAccion(
    id: number,
    estadoEsperado: EstadoOrdenCompraNombre,
    accion: () => ReturnType<OrdenCompraService['aprobar']>,
    mensajeExito: string
  ): void {
    this.accionSubscription?.unsubscribe();
    this.accionLoading.set(true);
    this.limpiarFeedbackAccion();
    this.accionSubscription = accion().pipe(finalize(() => this.accionLoading.set(false))).subscribe({
      next: response => {
        if (response?.success === false) {
          this.accionError.set(response.message || 'La operación fue rechazada por el servidor.');
          return;
        }
        if (response?.success !== true || !this.ordenValida(response.data) || response.data.id !== id ||
            (response.data.estado !== estadoEsperado && response.data.estado !== this.estados.indexOf(estadoEsperado) + 1)) {
          this.reconciliarAccion();
          return;
        }
        this.detalle.set(response.data);
        // El estado nuevo puede dejar de satisfacer el filtro activo. Releer
        // la primera página y su total real sin cerrar el detalle confirmado.
        this.page = 1;
        this.cargar();
        this.accionMensaje.set(response.message || mensajeExito);
      },
      error: () => this.reconciliarAccion()
    });
  }

  private reconciliarAccion(): void {
    this.detalle.set(null);
    this.detalleError.set('No se pudo verificar el resultado de la operación. Consulta nuevamente el detalle antes de repetirla.');
    this.page = 1;
    this.cargar();
  }

  private limpiarFeedbackAccion(): void {
    this.accionError.set(null);
    this.accionMensaje.set(null);
  }
}
