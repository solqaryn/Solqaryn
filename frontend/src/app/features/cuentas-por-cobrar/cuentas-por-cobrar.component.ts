import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, take, throwIfEmpty, type Subscription } from 'rxjs';
import { Factura } from '../../core/models/factura.model';
import { idComercial } from '../../shared/detalle-documental/pagina-comercial';
import { FacturaService } from '../../services/factura.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-cuentas-por-cobrar',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, MatTooltipModule, CommonModule, RouterLink, MatIconModule, MatButtonModule],
  template: `
    <section class="page" aria-labelledby="cxc-title">
      <header class="page-header">
        <div>
          
          <h1 id="cxc-title" class="page-title">Cuentas por cobrar</h1>
          <p class="subtitle page-subtitle">Consulta las facturas pendientes de cobro, sus fechas de vencimiento y los cobros y créditos aplicados. Accede a los pagos cuando tu perfil tenga autorización.</p>
        </div>
        <button type="button" class="secondary" (click)="cargar()" [disabled]="loading() || !puedeVer()" mat-icon-button aria-label="Actualizar" title="Actualizar" matTooltip="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </header>
    
      @if (puedeVer() && !loading() && !errorMessage()) {
        <div class="summary" aria-live="polite">
          <div class="summary-card">
            <span>Documentos pendientes</span>
            <strong>{{ cuentas().length }}</strong>
          </div>
          <div class="summary-card" aria-label="Saldo pendiente por moneda">
            <span>Saldo pendiente por moneda</span>
            @for (saldo of saldosPorMoneda(); track saldo.moneda) {
              <strong>{{ saldo.moneda }} {{ saldo.total | numeroRegional:'1.2-2' }}</strong>
            } @empty {
              <strong>—</strong>
            }
          </div>
          <div class="summary-card">
            <span>Vencidos</span>
            <strong>{{ totalVencidos() }}</strong>
          </div>
        </div>
      }

      <div class="card app-list-surface">
      @if (loading()) {
        <div class="state" role="status" aria-live="polite" aria-busy="true">
          <div class="spinner" aria-hidden="true"></div>
          <span>Cargando cuentas por cobrar…</span>
        </div>
      }
    
      @if (!loading() && errorMessage()) {
        <div class="state error" role="alert">
          <strong>No fue posible cargar las cuentas por cobrar.</strong>
          <span>{{ errorMessage() }}</span>
          <button type="button" class="primary" (click)="cargar()" mat-icon-button aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      }
    
      @if (puedeVer() && !loading() && !errorMessage() && cuentas().length === 0) {
        <div class="state empty app-list-empty">
          <strong>No hay saldos pendientes.</strong>
          <p>No hay facturas vigentes con saldo pendiente.</p>
        </div>
      }
    
      @if (puedeVer() && !loading() && !errorMessage() && cuentas().length > 0) {
        <div class="table-shell app-table-shell" role="region" aria-label="Tabla de cuentas por cobrar" tabindex="0">
          <table class="app-data-table">
            <thead>
              <tr>
                <th>Factura</th>
                <th>Venta</th>
                <th>Cliente</th>
                <th>Vencimiento</th>
                <th>Estado</th>
                <th class="numeric app-col-number">Total</th>
                <th class="numeric app-col-number">Pagado</th>
                <th class="numeric app-col-number">Saldo</th>
                <th class="actions-heading">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (cuenta of cuentas(); track trackByFactura($index, cuenta)) {
                <tr>
                  <td data-label="Factura">
                    <a class="document-link" [routerLink]="['/facturas', cuenta.id]">{{ cuenta.numeroFactura }}</a>
                  </td>
                  <td data-label="Venta">
                    @if (puedeVerVenta()) {
                      <a [routerLink]="['/ventas', cuenta.ventaId]">{{ cuenta.numeroVentaOrigen || ('#' + cuenta.ventaId) }}</a>
                    } @else {
                      <span>{{ cuenta.numeroVentaOrigen || ('#' + cuenta.ventaId) }}</span>
                    }
                  </td>
                  <td data-label="Cliente">{{ cuenta.clienteNombre }}</td>
                  <td data-label="Vencimiento">
                    <span [class.overdue]="estaVencida(cuenta)">
                      {{ cuenta.fechaVencimiento ? (cuenta.fechaVencimiento | fechaRegional:'dd/MM/yyyy') : 'Sin fecha' }}
                    </span>
                  </td>
                  <td data-label="Estado"><span class="status">{{ cuenta.estadoPago || cuenta.estado }}</span></td>
                  <td data-label="Total" class="numeric app-col-number">{{ cuenta.moneda }} {{ cuenta.total | numeroRegional:'1.2-2' }}</td>
                  <td data-label="Pagado" class="numeric app-col-number">{{ cuenta.moneda }} {{ cuenta.totalPagado | numeroRegional:'1.2-2' }}
                    @if ((cuenta.totalCreditoAplicado ?? 0) > 0) {
                      <div>Crédito: {{ cuenta.moneda }} {{ cuenta.totalCreditoAplicado | numeroRegional:'1.2-2' }}</div>
                    }
                  </td>
                  <td data-label="Saldo" class="numeric balance app-col-number">{{ cuenta.moneda }} {{ cuenta.saldoPendiente | numeroRegional:'1.2-2' }}</td>
                  <td data-label="Acciones" class="actions">
                    <a class="action-view" mat-icon-button title="Ver factura" [attr.aria-label]="'Ver factura ' + cuenta.numeroFactura" [routerLink]="['/facturas', cuenta.id]"><mat-icon>visibility</mat-icon></a>
                    @if (puedeAplicarPago() && cuenta.saldoPendiente > 0) {
                      <a class="primary link-button" [routerLink]="['/facturas', cuenta.id, 'pagos']" [attr.aria-label]="'Pagos de factura ' + cuenta.numeroFactura">Pagos</a>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      </div>
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; min-width:0; }
    .page { display: grid; grid-template-columns:minmax(0,1fr); min-width:0; gap: 1.25rem; }
    .page-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    h1 { margin: 0; font-size: clamp(1.65rem, 2.2vw, 2.25rem); }
    .subtitle { margin: .4rem 0 0; color:var(--color-text-muted); max-width:70ch; }
    .summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .85rem; }
    .summary-card, .table-shell, .state { border: 1px solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
    .summary-card { padding: 1rem; display: grid; gap: .35rem; min-width:0; align-content:start; }
    .summary-card span { font-size: .82rem; color:var(--color-text-muted); }
    .summary-card strong { font-size: 1.35rem; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
    .state { min-height: 180px; padding: 2rem; display: grid; place-items: center; align-content: center; gap: .75rem; text-align: center; }
    .state.error { border-color: var(--color-danger); }
    .spinner { width: 32px; height: 32px; border: 3px solid rgba(127,127,127,.25); border-top-color: currentColor; border-radius: 50%; animation: spin .8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .table-shell { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 980px; }
    th, td { padding: .85rem .9rem; border-bottom: 1px solid rgba(127,127,127,.18); text-align: left; vertical-align: middle; }
    th { font-size: .76rem; text-transform: uppercase; letter-spacing: .04em; opacity: .72; }
    tbody tr:last-child td { border-bottom: 0; }
    a { color: inherit; }
    .document-link { font-weight: 700; }
    .numeric { text-align: right; white-space: nowrap; }
    .balance { font-weight: 800; }
    .overdue { font-weight: 700; text-decoration: underline; text-decoration-style: dotted; }
    .status { display: inline-flex; padding: .25rem .55rem; border-radius: 999px; background: rgba(127,127,127,.14); font-size: .78rem; font-weight: 650; }
    .actions { display: flex; gap: .45rem; white-space: nowrap; }
    button, .link-button { border: 0; border-radius: 9px; padding: .58rem .78rem; font: inherit; font-weight: 650; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
    button:disabled { cursor: not-allowed; opacity: .55; }
    .primary { background: var(--color-button); color: var(--color-on-primary); }
    .secondary { background: rgba(127,127,127,.14); color: inherit; }
    @media (max-width: 760px) {
      .summary { grid-template-columns: 1fr; }
    }
  `]
})
export class CuentasPorCobrarComponent implements OnInit, OnDestroy {
  private carga?: Subscription;
  private readonly facturaService = inject(FacturaService);
  private readonly permisos = inject(PermisosRuntimeService);
  readonly puedeVer = computed(() => this.permisos.puede('Facturacion', 'Ver'));
  readonly puedeVerVenta = computed(() => this.puedeVer() && this.permisos.puede('Ventas', 'Ver'));
  readonly puedeAplicarPago = computed(() => this.puedeVer() && this.permisos.puede('Facturacion', 'Aplicar'));

  private readonly registros = signal<Factura[]>([]);
  readonly cuentas = computed(() => this.puedeVer() ? this.registros() : []);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  // No sumar monedas distintas como si fueran una sola ni realizar conversiones implícitas.
  readonly saldosPorMoneda = computed(() => {
    const saldos = new Map<string, number>();
    for (const cuenta of this.cuentas()) {
      const moneda = cuenta.moneda?.trim() || 'Moneda no indicada';
      saldos.set(moneda, (saldos.get(moneda) ?? 0) + cuenta.saldoPendiente);
    }
    return [...saldos.entries()].map(([moneda, total]) => ({ moneda, total }));
  });
  readonly totalVencidos = computed(() => this.cuentas().filter(cuenta => this.estaVencida(cuenta)).length);

  constructor() {
    effect(() => {
      if (!this.puedeVer()) {
        this.carga?.unsubscribe();
        this.registros.set([]);
        this.loading.set(false);
        this.errorMessage.set('Tu perfil no tiene permiso para consultar cuentas por cobrar.');
      }
    });
  }

  private cuentaValida(cuenta: Factura | null | undefined): cuenta is Factura {
    if (!cuenta || !idComercial(cuenta.id) || !idComercial(cuenta.ventaId)
        || typeof cuenta.numeroFactura !== 'string' || !cuenta.numeroFactura.trim()
        || typeof cuenta.clienteNombre !== 'string'
        || !['Borrador', 'Emitida', 'Pagada', 'ParcialmentePagada', 'Vencida'].includes(cuenta.estado)
        || typeof cuenta.moneda !== 'string' || !/^[A-Z]{3}$/.test(cuenta.moneda)
        || (cuenta.fechaVencimiento != null && (typeof cuenta.fechaVencimiento !== 'string'
          || !Number.isFinite(Date.parse(cuenta.fechaVencimiento))))
        || ![cuenta.total, cuenta.totalPagado, cuenta.saldoPendiente].every(n => typeof n === 'number' && Number.isFinite(n))
        || cuenta.total <= 0 || cuenta.totalPagado < 0 || cuenta.saldoPendiente <= 0
        || cuenta.totalPagado > cuenta.total) return false;
    const credito = cuenta.totalCreditoAplicado ?? 0;
    if (typeof credito !== 'number' || !Number.isFinite(credito) || credito < 0 || credito > cuenta.total) return false;
    return Math.abs(cuenta.saldoPendiente - (cuenta.total - cuenta.totalPagado - credito))
      <= Math.max(0.0000001, cuenta.total * Number.EPSILON * 8);
  }

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.carga?.unsubscribe();
  }

  cargar(): void {
    this.carga?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.registros.set([]);
    if (!this.puedeVer()) {
      this.loading.set(false);
      this.errorMessage.set('Tu perfil no tiene permiso para consultar cuentas por cobrar.');
      return;
    }

    this.carga = this.facturaService.getCuentasPorCobrar()
      .pipe(take(1), throwIfEmpty(() => new HttpErrorResponse({ status: 0 })), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (response) => {
          if (!this.puedeVer()) {
            this.registros.set([]);
            this.errorMessage.set('Tu perfil no tiene permiso para consultar cuentas por cobrar.');
            return;
          }
          if (response?.success !== true || !Array.isArray(response.data)) {
            this.registros.set([]);
            this.errorMessage.set(response?.message || 'La API rechazó la consulta.');
            return;
          }
          if (!response.data.every(row => this.cuentaValida(row))
              || new Set(response.data.map(row => row.id)).size !== response.data.length) {
            this.registros.set([]);
            this.errorMessage.set('Los datos recibidos no permiten confirmar los saldos. Reintenta la consulta.');
            return;
          }
          this.registros.set(response.data);
        },
        error: (error: HttpErrorResponse) => {
          this.registros.set([]);
          this.errorMessage.set(this.extractError(error));
        }
      });
  }

  trackByFactura(_: number, cuenta: Factura): number {
    return cuenta.id;
  }

  estaVencida(cuenta: Factura): boolean {
    if (!cuenta.fechaVencimiento || cuenta.saldoPendiente <= 0) return false;
    const vencimiento = new Date(cuenta.fechaVencimiento);
    if (Number.isNaN(vencimiento.getTime())) return false;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    vencimiento.setHours(0, 0, 0, 0);
    return vencimiento.getTime() < hoy.getTime();
  }

  private extractError(error: HttpErrorResponse): string {
    if (error.status === 403) return 'Tu perfil no tiene permiso para consultar cuentas por cobrar.';
    if (error.status === 401) return 'Tu sesión ya no permite consultar esta información. Vuelve a iniciar sesión.';
    const apiMessage = error.error?.message;
    if (error.status >= 400 && error.status < 500 && typeof apiMessage === 'string' && apiMessage.trim()) return apiMessage;
    return 'No pudimos consultar las facturas pendientes. Verifica tu conexión e inténtalo nuevamente.';
  }
}
