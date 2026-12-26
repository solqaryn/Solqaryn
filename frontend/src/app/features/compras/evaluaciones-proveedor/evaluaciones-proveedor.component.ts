import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { EvaluacionProveedor, EvaluacionProveedorFiltro } from '../../../core/models/evaluacion-proveedor.model';
import { EvaluacionProveedorService } from '../../../services/evaluacion-proveedor.service';

@Component({
  selector: 'app-evaluaciones-proveedor',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, MatTooltipModule,
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSnackBarModule
  ],
  template: `
    @if (contextoVigente()) {
    <section class="page" aria-labelledby="evaluaciones-title">
      <header>
        <div>
          <h1 id="evaluaciones-title">Evaluación de proveedores</h1>
          <p>Consulta los registros de entrega y recepción de cada proveedor. Este reporte no asigna puntos ni clasifica proveedores.</p>
        </div>
      </header>

      <mat-card>
        <mat-card-content>
          <form class="filters" [formGroup]="filtros" (ngSubmit)="aplicarFiltros()">
            <mat-form-field appearance="outline">
              <mat-label>Proveedor ID</mat-label>
              <input matInput type="number" min="1" formControlName="proveedorId" [readonly]="generando()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Orden de compra ID</mat-label>
              <input matInput type="number" min="1" formControlName="ordenCompraId" [readonly]="generando()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Recepción ID</mat-label>
              <input matInput type="number" min="1" formControlName="recepcionCompraId" [readonly]="generando()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Desde</mat-label>
              <input matInput type="date" formControlName="desde" [readonly]="generando()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Hasta</mat-label>
              <input matInput type="date" formControlName="hasta" [readonly]="generando()" />
            </mat-form-field>
            <div class="filter-actions">
              <button mat-icon-button color="primary" type="submit" [disabled]="generando()" aria-label="Aplicar" title="Aplicar" matTooltip="Aplicar"><mat-icon aria-hidden="true">check</mat-icon></button>
              <button mat-icon-button type="button" (click)="limpiarFiltros()" [disabled]="generando()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
            </div>
          </form>
        </mat-card-content>
      </mat-card>

      @if (puedeCrear()) {
        <mat-card class="generate-card">
          <mat-card-content>
            <form class="generate" [formGroup]="generarForm" (ngSubmit)="generar()">
              <div>
                <strong>Generar evaluación desde recepción</strong>
                <p>Solo crea/actualiza la evaluación a partir de una recepción válida y ya materializada.</p>
              </div>
              <mat-form-field appearance="outline">
                <mat-label>Recepción ID</mat-label>
                <input matInput type="number" min="1" formControlName="recepcionCompraId" [readonly]="generando()" aria-label="Recepción de compra para generar evaluación" />
              </mat-form-field>
              <button mat-icon-button color="primary" type="submit" [disabled]="generando() || loading() || detalleLoading()" [attr.aria-label]="generando() ? 'Generando…' : 'Generar'" [title]="generando() ? 'Generando…' : 'Generar'" [matTooltip]="generando() ? 'Generando…' : 'Generar'">@if (generando()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">assessment</mat-icon> }</button>
            </form>
          </mat-card-content>
        </mat-card>
      }

      <mat-card>
        <mat-card-content>
          @if (loading()) {
            <div class="center" role="status" aria-live="polite" aria-busy="true"><mat-spinner diameter="42"></mat-spinner><span>Cargando evaluaciones...</span></div>
          } @else if (error()) {
            <div class="center error" role="alert"><span>{{ error() }}</span> <button mat-icon-button type="button" (click)="cargar()" [disabled]="generando()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
          } @else {
            <div class="table" role="region" tabindex="0" aria-label="Resultados de evaluación de proveedores">
              <table>
                <thead>
                  <tr>
                    <th scope="col">ID</th><th scope="col">Proveedor</th><th scope="col">Orden</th><th scope="col">Recepción</th><th scope="col">Esperada</th><th scope="col">Recibida</th><th scope="col">Aceptada</th><th scope="col">Dañada</th><th scope="col">Sobrante</th><th scope="col">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of evaluaciones(); track e.id) {
                    <tr [class.selected]="seleccionada()?.id === e.id">
                      <td>{{ e.id }}</td>
                      <td>#{{ e.proveedorId }}</td>
                      <td>#{{ e.ordenCompraId }}</td>
                      <td>#{{ e.recepcionCompraId }}</td>
                      <td>{{ e.fechaEsperadaUtc | fechaRegional:'dd/MM/yyyy HH:mm':'UTC' }}</td>
                      <td>{{ e.fechaRecepcionUtc | fechaRegional:'dd/MM/yyyy HH:mm':'UTC' }}</td>
                      <td>{{ e.cantidadAceptada | numeroRegional:'1.0-4' }} / {{ e.cantidadOrdenada | numeroRegional:'1.0-4' }}</td>
                      <td>{{ e.cantidadDanada | numeroRegional:'1.0-4' }}</td>
                      <td>{{ e.cantidadSobrante | numeroRegional:'1.0-4' }}</td>
                      <td><button mat-icon-button type="button" (click)="verDetalle(e.id)" [disabled]="generando()" [attr.aria-label]="'Ver evaluación ' + e.id"><mat-icon>visibility</mat-icon></button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="10" class="empty">No hay evaluaciones para los filtros seleccionados.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <footer>
              <span>{{ totalCount() }} registro(s)</span>
              <div class="pager">
                <button mat-icon-button type="button" [disabled]="generando() || page <= 1" (click)="cambiarPagina(page - 1)" aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button>
                <span>Página {{ page }} de {{ totalPages() || 1 }}</span>
                <button mat-button type="button" [disabled]="generando() || page >= totalPages()" (click)="cambiarPagina(page + 1)">Siguiente</button>
              </div>
            </footer>
          }
        </mat-card-content>
      </mat-card>

      @if (detalleLoading()) {
        <div class="center" role="status" aria-busy="true"><mat-spinner diameter="36"></mat-spinner><span>Cargando detalle de la evaluación...</span></div>
      } @else if (detalleError()) {
        <div class="center error" role="alert"><span>{{ detalleError() }}</span><button mat-icon-button type="button" (click)="reintentarDetalle()" [disabled]="generando()" aria-label="Reintentar detalle" title="Reintentar detalle" matTooltip="Reintentar detalle"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
      } @else if (seleccionada(); as d) {
        <mat-card class="detail" aria-labelledby="detalle-title">
          <mat-card-header><mat-card-title id="detalle-title">Evaluación #{{ d.id }}</mat-card-title></mat-card-header>
          <mat-card-content>
            <dl>
              <div><dt>Proveedor</dt><dd>#{{ d.proveedorId }}</dd></div>
              <div><dt>Orden de compra</dt><dd>#{{ d.ordenCompraId }}</dd></div>
              <div><dt>Recepción</dt><dd>#{{ d.recepcionCompraId }}</dd></div>
              <div><dt>Fecha esperada UTC</dt><dd>{{ d.fechaEsperadaUtc | fechaRegional:'medium':'UTC' }}</dd></div>
              <div><dt>Fecha recepción UTC</dt><dd>{{ d.fechaRecepcionUtc | fechaRegional:'medium':'UTC' }}</dd></div>
              <div><dt>Cantidad ordenada</dt><dd>{{ d.cantidadOrdenada | numeroRegional:'1.0-4' }}</dd></div>
              <div><dt>Cantidad aceptada</dt><dd>{{ d.cantidadAceptada | numeroRegional:'1.0-4' }}</dd></div>
              <div><dt>Cantidad dañada</dt><dd>{{ d.cantidadDanada | numeroRegional:'1.0-4' }}</dd></div>
              <div><dt>Cantidad sobrante</dt><dd>{{ d.cantidadSobrante | numeroRegional:'1.0-4' }}</dd></div>
            </dl>
          </mat-card-content>
        </mat-card>
      }
    </section>
    } @else { <p role="alert">El contexto empresarial cambió. Vuelve a abrir la sección.</p> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page{max-width:1280px;min-width:0;margin:0 auto;padding:16px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px}header h1{margin-bottom:4px}header p,.generate p{margin:0;color:var(--color-text-secondary,#666)}
    .filters{display:grid;grid-template-columns:repeat(5,minmax(150px,1fr));gap:12px;align-items:start}.filter-actions{display:flex;gap:8px;align-items:center;grid-column:1/-1}
    .generate{display:grid;grid-template-columns:1fr minmax(180px,280px) auto;gap:16px;align-items:center}.table{overflow:auto;max-width:100%;min-width:0}table{width:100%;border-collapse:collapse;min-width:1050px}th,td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--color-border,#ddd);white-space:nowrap}.selected{background:rgba(25,118,210,.08)}.empty{text-align:center;padding:28px}
    footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-top:12px}.pager{display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:100%}.center{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;padding:32px;overflow-wrap:anywhere}.error{color:var(--color-danger,#b00020)}
    dl{display:grid;grid-template-columns:repeat(3,minmax(160px,1fr));gap:12px}dl div{padding:10px;border:1px solid var(--color-border,#ddd);border-radius:6px}dt{font-size:.85rem;color:var(--color-text-secondary,#666)}dd{margin:4px 0 0;font-weight:600}
    @media(max-width:1100px){.filters{grid-template-columns:repeat(2,minmax(0,1fr))}.generate{grid-template-columns:minmax(0,1fr)}.generate button{justify-self:start}dl{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.filters,dl{grid-template-columns:1fr}footer{align-items:flex-start;flex-direction:column}}
  `]
})
export class EvaluacionesProveedorComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private detailId: number | null = null;

  private readonly fb = inject(FormBuilder);
  private readonly service = inject(EvaluacionProveedorService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  contextoVigente(): boolean { return !this.destroyRef.destroyed && !!this.contextoInicial && this.contextoInicial === this.tenant.contextoVerificado() && this.permisos.puede('Compras','Ver'); }
  private readonly snack = inject(MatSnackBar);

  readonly evaluaciones = signal<EvaluacionProveedor[]>([]);
  readonly seleccionada = signal<EvaluacionProveedor | null>(null);
  readonly loading = signal(false);
  readonly detalleLoading = signal(false);
  readonly generando = signal(false);
  readonly error = signal('');
  readonly detalleError = signal('');
  readonly totalCount = signal(0);
  readonly totalPages = signal(0);
  readonly puedeCrear = signal(false);

  page = 1;
  readonly pageSize = 20;

  readonly filtros = this.fb.group({
    proveedorId: [null as number | null],
    ordenCompraId: [null as number | null],
    recepcionCompraId: [null as number | null],
    desde: [''],
    hasta: ['']
  });

  readonly generarForm = this.fb.group({ recepcionCompraId: [null as number | null] });

  ngOnInit(): void {
    this.puedeCrear.set(this.permisos.puede('Compras', 'Crear'));
    this.cargar();
  }

  aplicarFiltros(): void {
    if (this.generando()) return;
    this.page = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    if (this.generando()) return;
    this.filtros.reset({ proveedorId: null, ordenCompraId: null, recepcionCompraId: null, desde: '', hasta: '' });
    this.page = 1;
    this.cargar();
  }

  cambiarPagina(page: number): void {
    if (this.generando() || this.loading() || this.error() || !Number.isSafeInteger(page) || page < 1 || page > this.totalPages()) return;
    this.page = page;
    this.cargar();
  }

  private limpiarDetalle(): void {
    this.detailRequest?.unsubscribe();
    this.detailId = null;
    this.seleccionada.set(null);
    this.detalleLoading.set(false);
    this.detalleError.set('');
  }

  cargar(): void {
    if (this.generando()) return;
    this.listRequest?.unsubscribe();
    this.limpiarDetalle();
    this.error.set('');
    this.evaluaciones.set([]);
    this.totalCount.set(0);
    this.totalPages.set(0);
    this.loading.set(false);
    if (!this.contextoVigente()) {
      this.error.set('No tienes permiso para consultar evaluaciones de proveedores.');
      return;
    }

    const raw = this.filtros.getRawValue();
    if ([raw.proveedorId, raw.ordenCompraId, raw.recepcionCompraId].some(id => id !== null && !this.idValido(id))) {
      this.error.set('Los identificadores de proveedor, orden y recepción deben ser enteros positivos válidos.');
      return;
    }
    if (!this.fechaValida(raw.desde) || !this.fechaValida(raw.hasta) ||
        (raw.desde && raw.hasta && raw.desde > raw.hasta)) {
      this.error.set('El rango de fechas de recepción es inválido.');
      return;
    }
    const filtro: EvaluacionProveedorFiltro = {
      page: this.page,
      pageSize: this.pageSize,
      proveedorId: raw.proveedorId,
      ordenCompraId: raw.ordenCompraId,
      recepcionCompraId: raw.recepcionCompraId,
      desdeUtc: raw.desde ? new Date(raw.desde + 'T00:00:00.000Z').toISOString() : null,
      hastaUtc: raw.hasta ? new Date(raw.hasta + 'T23:59:59.999Z').toISOString() : null
    };

    const request = new Subscription();
    this.listRequest = request;
    this.loading.set(true);
    const fail = () => {
      if (request.closed || !this.contextoVigente()) return;
      this.error.set('No fue posible cargar las evaluaciones.');
      this.loading.set(false);
    };
    request.add(this.service.getPaged(filtro).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (request.closed || !this.contextoVigente()) return;
        const page = response?.data;
        if (response?.success !== true || !page || !Array.isArray(page.items) ||
            page.page !== filtro.page || page.pageSize !== filtro.pageSize ||
            !Number.isSafeInteger(page.totalCount) || page.totalCount < 0 ||
            page.totalPages !== Math.ceil(page.totalCount / filtro.pageSize) ||
            page.items.length !== Math.max(0, Math.min(filtro.pageSize, page.totalCount - (filtro.page - 1) * filtro.pageSize)) ||
            !page.items.every(x => this.evaluacionValida(x) &&
              (filtro.proveedorId == null || x.proveedorId === filtro.proveedorId) &&
              (filtro.ordenCompraId == null || x.ordenCompraId === filtro.ordenCompraId) &&
              (filtro.recepcionCompraId == null || x.recepcionCompraId === filtro.recepcionCompraId)) ||
            new Set(page.items.map(x => x.id)).size !== page.items.length) {
          fail();
          return;
        }
        if (filtro.page > 1 && filtro.page > page.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.evaluaciones.set(page.items);
        this.totalCount.set(page.totalCount);
        this.totalPages.set(page.totalPages);
        this.loading.set(false);
      },
      error: fail
    }));
  }

  verDetalle(id: number): void {
    if (this.generando()) return;
    this.limpiarDetalle();
    if (!this.idValido(id) || !this.contextoVigente()) return;
    this.detailId = id;
    this.detalleLoading.set(true);
    const fail = () => {
      if (!this.contextoVigente() || this.detailId !== id) return;
      this.detalleLoading.set(false);
      this.detalleError.set('No fue posible cargar el detalle de la evaluación.');
    };
    this.detailRequest = this.service.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!this.contextoVigente() || this.detailId !== id) return;
        if (response?.success !== true || !this.evaluacionValida(response.data) || response.data.id !== id) {
          fail();
          return;
        }
        this.seleccionada.set(response.data);
        this.detalleLoading.set(false);
      },
      error: fail
    });
  }

  reintentarDetalle(): void {
    if (!this.generando() && this.detailId !== null && this.detalleError() && !this.detalleLoading()) this.verDetalle(this.detailId);
  }

  async generar(): Promise<void> {
    if (this.generando() || this.loading() || this.detalleLoading()) return;
    if (!this.contextoVigente() || !this.puedeCrear() || !this.permisos.puede('Compras', 'Crear')) {
      this.snack.open('No tiene permiso Compras/Crear.', 'Cerrar', { duration: 4000 });
      return;
    }
    const recepcionId = this.generarForm.controls.recepcionCompraId.value;
    if (!this.idValido(recepcionId)) {
      this.snack.open('Ingrese una recepción válida.', 'Cerrar', { duration: 3500 });
      return;
    }
    this.generando.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar generación', mensaje: '¿Generar la evaluación de esta recepción?',
      detalle: 'Se creará o actualizará su evaluación a partir de la recepción registrada en la empresa activa.',
      confirmarTexto: 'Generar'
    }).catch(() => false);
    if (aceptado !== true || !this.contextoVigente() || !this.puedeCrear() || !this.permisos.puede('Compras','Crear') ||
        this.generarForm.controls.recepcionCompraId.value !== recepcionId) { this.generando.set(false); return; }
    const fail = () => {
      this.generando.set(false);
      if (!this.contextoVigente()) return;
      this.snack.open('No fue posible generar la evaluación.', 'Cerrar', { duration: 5000 });
    };
    this.service.generarPorRecepcion(recepcionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!this.contextoVigente() || !this.permisos.puede('Compras','Crear')) { this.generando.set(false); return; }
        if (response?.success !== true || !this.evaluacionValida(response.data) || response.data.recepcionCompraId !== recepcionId) {
          fail();
          return;
        }
        this.generando.set(false);
        this.generarForm.reset({ recepcionCompraId: null });
        this.snack.open('Evaluación de proveedor generada correctamente.', 'Cerrar', { duration: 3500 });
        this.page = 1;
        this.cargar();
        this.verDetalle(response.data.id);
      },
      error: fail
    });
  }

  private idValido(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
  }

  private fechaValida(value: string | null): boolean {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const fecha = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === value;
  }

  private evaluacionValida(value: EvaluacionProveedor | null | undefined): value is EvaluacionProveedor {
    return !!value && [value.id, value.proveedorId, value.ordenCompraId, value.recepcionCompraId].every(id => this.idValido(id)) &&
      [value.fechaEsperadaUtc, value.fechaRecepcionUtc].every(d => typeof d === 'string' && Number.isFinite(Date.parse(d))) &&
      [value.cantidadOrdenada, value.cantidadAceptada, value.cantidadDanada, value.cantidadSobrante].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0);
  }
}
