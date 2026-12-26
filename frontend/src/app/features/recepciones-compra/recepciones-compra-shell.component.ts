import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearAperturaRutaInstitucional } from '../../shared/modal-institucional/apertura-ruta-institucional';
import { idComercial, paginaComercial } from '../../shared/detalle-documental/pagina-comercial';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSelectModule } from '@angular/material/select';
import { Subscription } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EstadoRecepcionCompra, EstadoRecepcionCompraNombre, RecepcionCompra, RecepcionCompraFiltro } from '../../core/models/recepcion-compra.model';
import { RecepcionCompraService } from '../../services/recepcion-compra.service';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-recepciones-compra-shell',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, CommonModule, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatPaginatorModule, FeedbackStateComponent, MatSelectModule],
  template: `
    <section class="page-shell" aria-labelledby="recepciones-title">
      <header class="page-header">
        <div>
          
          <h1 id="recepciones-title">Recepción de mercancía</h1>
          <p>Registra y consulta entregas de proveedores. Las existencias se actualizan al confirmar la recepción.</p>
        </div>
        @if (puedeCrear()) {
          <button mat-icon-button type="button" (click)="nuevaRecepcion()" [disabled]="apertura.pendiente()" aria-label="Nueva recepción" title="Nueva recepción" matTooltip="Nueva recepción"><mat-icon aria-hidden="true">add_box</mat-icon></button>
        }
      </header>

      <div class="card app-list-surface">
      @if (!puedeVer()) {
        <div class="state-panel error" role="alert"><mat-icon>lock</mat-icon><span>No tienes permiso para consultar recepciones de compra.</span></div>
      } @else {
        <form class="filters app-table-filters" (ngSubmit)="aplicarFiltros()" aria-label="Filtros de recepciones de compra">
          <mat-form-field appearance="outline">
            <mat-label>ID orden</mat-label>
            <input matInput type="number" min="1" [(ngModel)]="ordenCompraId" name="ordenCompraId">
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Estado</mat-label>
            <mat-select [(ngModel)]="estado" name="estado">
              <mat-option value="">Todos</mat-option>
              @for (item of estados; track item) { <mat-option [value]="item">{{ item }}</mat-option> }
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
            <button mat-icon-button type="submit" aria-label="Filtrar" title="Filtrar" matTooltip="Filtrar"><mat-icon aria-hidden="true">search</mat-icon></button>
            <button mat-icon-button type="button" (click)="limpiarFiltros()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
          </div>
        </form>

        @if (loading()) {
          <app-feedback-state type="loading" title="Cargando recepciones de compra"></app-feedback-state>
        } @else if (error()) {
          <app-feedback-state type="error" title="No fue posible cargar las recepciones de compra" [message]="error()">
            <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
          </app-feedback-state>
        } @else if (recepciones().length === 0) {
          <div class="state-panel app-list-empty" role="status"><mat-icon aria-hidden="true">move_to_inbox</mat-icon><strong>No se encontraron recepciones</strong><p>Cambia los filtros para ampliar la búsqueda.</p></div>
        } @else {
          <div class="table-wrap app-table-shell" role="region" aria-label="Tabla de recepciones de compra" tabindex="0">
            <table class="app-data-table">
              <thead><tr><th>Recepción</th><th>Orden</th><th>Estado</th><th>Fecha</th><th class="numeric app-col-number">Recibida</th><th class="numeric app-col-number">Aceptada</th><th class="numeric app-col-number">Dañada</th><th class="numeric app-col-number">Faltante</th><th class="numeric app-col-number">Sobrante</th><th class="actions-heading">Acciones</th></tr></thead>
              <tbody>
                @for (item of recepciones(); track item.id) {
                  <tr>
                    <td><strong>{{ item.numeroRecepcion }}</strong></td>
                    <td>{{ item.numeroOrdenCompra || ('#' + item.ordenCompraId) }}</td>
                    <td><span class="status" [attr.data-status]="item.estado">{{ etiquetaEstado(item.estado) }}</span></td>
                    <td>{{ item.fechaRecepcionUtc ? (item.fechaRecepcionUtc | fechaRegional:'medium') : 'Borrador' }}</td>
                    <td class="numeric app-col-number">{{ item.cantidadRecibidaTotal }}</td>
                    <td class="numeric app-col-number">{{ item.cantidadAceptadaTotal }}</td>
                    <td class="numeric app-col-number">{{ item.cantidadDanadaTotal }}</td>
                    <td class="numeric app-col-number">{{ item.cantidadFaltanteTotal }}</td>
                    <td class="numeric app-col-number">{{ item.cantidadSobranteTotal }}</td>
                    <td class="actions"><button mat-icon-button type="button" (click)="verDetalle(item.id)" aria-label="Ver" title="Ver" matTooltip="Ver"><mat-icon aria-hidden="true">visibility</mat-icon></button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <mat-paginator [length]="totalCount()" [pageIndex]="page - 1" [pageSize]="pageSize" [pageSizeOptions]="[10,20,50,100]" (page)="cambiarPagina($event)" aria-label="Paginación de recepciones de compra"></mat-paginator>
        }
      }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-shell{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1.25rem;max-width:1500px;margin:0 auto}.page-header{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem}.eyebrow{margin:0 0 .25rem;text-transform:uppercase;letter-spacing:.08em;font-size:.75rem;font-weight:700;opacity:.7}h1{margin:.1rem 0}.state-panel{min-height:120px;display:flex;align-items:center;justify-content:center;gap:.75rem;border:1px solid rgba(127,127,127,.18);border-radius:14px}.error{color:var(--mat-sys-error,#b3261e)}.table-wrap{overflow:auto;border:1px solid rgba(127,127,127,.18);border-radius:12px}table{width:100%;border-collapse:collapse;min-width:1100px}th,td{padding:.72rem .75rem;text-align:left;border-bottom:1px solid rgba(127,127,127,.15)}th{font-size:.78rem;text-transform:uppercase;letter-spacing:.04em}.numeric{text-align:right}.status{font-weight:700}@media(max-width:680px){.page-header{flex-direction:column}}
  `]
})
export class RecepcionesCompraShellComponent implements OnInit, OnDestroy {
  readonly apertura = crearAperturaRutaInstitucional('Compras');
  private consulta?: Subscription;
  private destruido = false;
  readonly estados: EstadoRecepcionCompraNombre[] = ['Borrador', 'Recibida', 'Anulada'];
  readonly recepciones = signal<RecepcionCompra[]>([]);
  readonly totalCount = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly puedeVer = signal(false);
  readonly puedeCrear = signal(false);

  page = 1;
  pageSize = 20;
  ordenCompraId: number | null = null;
  estado = '';
  desde = '';
  hasta = '';

  constructor(private readonly service: RecepcionCompraService, private readonly router: Router, public readonly permisosRuntime: PermisosRuntimeService) {}

  ngOnInit(): void {
    this.puedeVer.set(this.permisosRuntime.puede('Compras', 'Ver'));
    this.puedeCrear.set(this.permisosRuntime.puede('Compras', 'Crear'));
    if (this.puedeVer()) this.cargar();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.destruido || !this.puedeVer()) return;
    this.consulta?.unsubscribe();
    this.recepciones.set([]);
    this.totalCount.set(0);
    this.error.set('');
    this.loading.set(false);
    if (!this.permisosRuntime.puede('Compras', 'Ver')) {
      this.puedeVer.set(false);
      this.puedeCrear.set(this.permisosRuntime.puede('Compras', 'Crear'));
      return;
    }
    if (this.ordenCompraId !== null && !idComercial(this.ordenCompraId)) {
      this.error.set('El ID de orden debe ser un entero positivo válido.');
      return;
    }
    if (!this.fechaValida(this.desde) || !this.fechaValida(this.hasta)) {
      this.error.set('Ingrese fechas válidas para consultar las recepciones.');
      return;
    }
    if (this.desde && this.hasta && this.desde > this.hasta) {
      this.error.set('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }
    if (this.estado && !this.estados.includes(this.estado as EstadoRecepcionCompraNombre)) {
      this.error.set('Seleccione un estado de recepción válido.');
      return;
    }
    const filtro: RecepcionCompraFiltro = {
      page: this.page,
      pageSize: this.pageSize,
      ordenCompraId: this.ordenCompraId,
      estado: (this.estado || null) as EstadoRecepcionCompraNombre | null,
      desdeUtc: this.desde ? new Date(`${this.desde}T00:00:00`).toISOString() : null,
      hastaUtc: this.finDiaUtc(this.hasta)
    };
    // Registrar la suscripción antes de suscribir: una recuperación síncrona
    // no debe sobrescribir la nueva consulta ni dejarla sin cancelar.
    const consulta = new Subscription();
    this.consulta = consulta;
    this.loading.set(true);
    consulta.add(this.service.getPaged(filtro).subscribe({
      next: response => {
        if (consulta.closed || this.destruido) return;
        const datos = paginaComercial(response, filtro.page, filtro.pageSize, item =>
          idComercial(item.ordenCompraId) &&
          typeof item.numeroRecepcion === 'string' && item.numeroRecepcion.trim().length > 0 &&
          Array.isArray(item.detalles) &&
          [1, 2, 3, 'Borrador', 'Recibida', 'Anulada'].includes(item.estado) &&
          [item.cantidadRecibidaTotal, item.cantidadAceptadaTotal, item.cantidadDanadaTotal,
            item.cantidadFaltanteTotal, item.cantidadSobranteTotal].every(n => Number.isFinite(n) && n >= 0) &&
          (filtro.ordenCompraId == null || item.ordenCompraId === filtro.ordenCompraId) &&
          (!filtro.estado || this.etiquetaEstado(item.estado) === filtro.estado));
        if (!datos) {
          this.falloConsulta();
          return;
        }
        if (filtro.page > 1 && filtro.page > datos.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.recepciones.set(datos.items);
        this.totalCount.set(datos.totalCount);
        this.loading.set(false);
      },
      error: () => { if (!consulta.closed && !this.destruido) this.falloConsulta(); }
    }));
  }

  private fechaValida(value: string): boolean {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const fecha = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === value;
  }

  private falloConsulta(): void {
    this.recepciones.set([]);
    this.totalCount.set(0);
    this.error.set('No fue posible cargar las recepciones de compra.');
    this.loading.set(false);
  }

  aplicarFiltros(): void { if (!this.puedeVer()) return; this.page = 1; this.cargar(); }
  limpiarFiltros(): void { if (!this.puedeVer()) return; this.ordenCompraId = null; this.estado = ''; this.desde = ''; this.hasta = ''; this.page = 1; this.cargar(); }
  cambiarPagina(event: PageEvent): void {
    if (!this.puedeVer() || this.loading() || this.error() || !Number.isSafeInteger(event.pageIndex) ||
        event.pageIndex < 0 || event.pageIndex >= 2147483647 || ![10, 20, 50, 100].includes(event.pageSize)) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }
  async nuevaRecepcion(): Promise<void> {
    await this.apertura.abrir('Crear',()=>!this.destruido&&this.puedeCrear()&&this.permisosRuntime.puede('Compras','Crear'),
      ()=>this.router.navigate(['/recepciones-compra/nueva']));
  }
  verDetalle(id: number): void { if (!this.destruido && idComercial(id) && this.puedeVer() && this.permisosRuntime.puede('Compras', 'Ver')) void this.router.navigate(['/recepciones-compra', id]); }

  etiquetaEstado(estado: EstadoRecepcionCompra): string {
    return ({ '1': 'Borrador', '2': 'Recibida', '3': 'Anulada', Borrador: 'Borrador', Recibida: 'Recibida', Anulada: 'Anulada' } as Record<string,string>)[String(estado)] ?? String(estado);
  }

  private finDiaUtc(fecha: string): string | null {
    if (!fecha) return null;
    const siguienteMedianocheLocal = new Date(`${fecha}T00:00:00`);
    siguienteMedianocheLocal.setDate(siguienteMedianocheLocal.getDate() + 1);
    const ultimoSegundo = new Date(siguienteMedianocheLocal.getTime() - 1000).toISOString();
    return ultimoSegundo.replace(/\.\d{3}Z$/, '.9999999Z');
  }
}
