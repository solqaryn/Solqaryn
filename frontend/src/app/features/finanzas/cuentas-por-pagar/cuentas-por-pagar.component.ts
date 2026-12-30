import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { CxpSolicitud, type CxpSolicitudPendiente } from './cxp-solicitud';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../../shared/paginador-institucional';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, take, throwIfEmpty } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { finalize } from 'rxjs';
import { idComercial, paginaComercial } from '../../../shared/detalle-documental/pagina-comercial';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import {
  AplicarCuentaPorPagarDto,
  CondicionPagoProveedor,
  CuentaPorPagarDto,
  CuentaPorPagarFiltroDto,
  EstadoCuentaPorPagar,
  TipoAplicacionCuentaPorPagar
} from '../../../core/models/cuenta-por-pagar.model';
import { CuentaBancariaService } from '../../../core/services/cuenta-bancaria.service';
import { VistaLiquidacionFx, importeFxExacto, validarVistaFx, confirmarVistaFx, validarReciboFx, coincideReciboFx } from '../../../core/models/liquidacion-fx';
import { CuentasPorPagarService } from '../../../core/services/cuentas-por-pagar.service';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { DestinoTesoreriaComponent, SeleccionTesoreria } from '../../../shared/tesoreria/destino-tesoreria.component';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-cuentas-por-pagar',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, MatTooltipModule,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule, DestinoTesoreriaComponent
  ],
  template: `
    <section class="cxp-page" aria-labelledby="cxp-title">
      <header class="page-header">
        <div>
          <p class="eyebrow">Finanzas · Cuentas por pagar</p>
          <h1 id="cxp-title">Cuentas por pagar</h1>
          <p class="subtitle">Control de obligaciones, vencimientos, aplicaciones y saldo por factura de proveedor.</p>
        </div>
        <button mat-icon-button type="button" (click)="cargar()" [disabled]="loading() || operando() || !puedeVer()" aria-label="Actualizar" title="Actualizar" matTooltip="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </header>
    
      @if (puedeCrear()) {
        <mat-card class="panel">
          <mat-card-header><mat-card-title>Generar obligación</mat-card-title></mat-card-header>
          <mat-card-content class="form-grid">
            <mat-form-field appearance="outline">
              <mat-label>Factura proveedor ID</mat-label>
              <input matInput type="number" min="1" [(ngModel)]="generacion.facturaProveedorId" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Condición</mat-label>
              <mat-select [(ngModel)]="generacion.condicionPago">
                <mat-option [value]="1">Contado</mat-option>
                <mat-option [value]="2">Crédito</mat-option>
              </mat-select>
            </mat-form-field>
            @if (generacion.condicionPago === 2) {
              <mat-form-field appearance="outline">
                <mat-label>Vencimiento</mat-label>
                <input matInput type="date" [(ngModel)]="generacion.fechaVencimiento" />
              </mat-form-field>
            }
            <div class="form-action">
              <button mat-icon-button color="primary" type="button" (click)="generar()" [disabled]="operando() || loading() || detalleLoading() || listaDesactualizada()" aria-label="Generar" title="Generar" matTooltip="Generar"><mat-icon aria-hidden="true">add_card</mat-icon></button>
            </div>
          </mat-card-content>
        </mat-card>
      }
    
      <mat-card class="panel">
        <mat-card-content class="filters">
          <mat-form-field appearance="outline">
            <mat-label>Estado</mat-label>
            <mat-select [(ngModel)]="filtro.estado">
              <mat-option [value]="null">Todos</mat-option>
              <mat-option [value]="1">Pendiente</mat-option>
              <mat-option [value]="2">Parcial</mat-option>
              <mat-option [value]="3">Pagada</mat-option>
              <mat-option [value]="4">Anulada</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Condición</mat-label>
            <mat-select [(ngModel)]="filtro.condicionPago">
              <mat-option [value]="null">Todas</mat-option>
              <mat-option [value]="1">Contado</mat-option>
              <mat-option [value]="2">Crédito</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Proveedor ID</mat-label>
            <input matInput type="number" min="1" [(ngModel)]="filtro.proveedorId" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Moneda</mat-label>
            <input matInput maxlength="3" [(ngModel)]="filtro.moneda" placeholder="HNL" />
          </mat-form-field>
          <button mat-icon-button color="primary" type="button" (click)="aplicarFiltros()" [disabled]="loading() || operando() || !puedeVer()" aria-label="Filtrar" title="Filtrar" matTooltip="Filtrar"><mat-icon aria-hidden="true">filter_alt</mat-icon></button>
          <button mat-icon-button type="button" (click)="limpiarFiltros()" [disabled]="loading() || operando() || !puedeVer()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
        </mat-card-content>
      </mat-card>
    
      @if (!puedeVer()) {
        <div class="empty" role="alert">Tu perfil no tiene permiso de consulta.</div>
      } @else if (loading()) {
        <div class="loading" role="status" aria-live="polite" aria-busy="true">
          <mat-spinner diameter="38"></mat-spinner><span>Cargando cuentas por pagar…</span>
        </div>
      } @else if (listError()) {
        <div class="empty" role="alert">
          No fue posible cargar las cuentas por pagar.
          @if (listErrorMessage()) { <p>{{ listErrorMessage() }}</p> }
          <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      } @else if (listaDesactualizada()) {
        <div class="empty" role="status">Los saldos requieren una nueva consulta para confirmar el resultado de la operación.</div>
      } @else {
        <mat-card class="panel">
          <mat-card-content>
            @if (items().length) {
              <div class="table-wrap" role="region" aria-label="Tabla de cuentas por pagar" tabindex="0">
                <table mat-table [dataSource]="items()">
                  <ng-container matColumnDef="id"><th mat-header-cell *matHeaderCellDef>ID</th><td mat-cell *matCellDef="let row">{{ row.id }}</td></ng-container>
                  <ng-container matColumnDef="factura"><th mat-header-cell *matHeaderCellDef>Factura</th><td mat-cell *matCellDef="let row">#{{ row.facturaProveedorId }}</td></ng-container>
                  <ng-container matColumnDef="proveedor"><th mat-header-cell *matHeaderCellDef>Proveedor</th><td mat-cell *matCellDef="let row">#{{ row.proveedorId }}</td></ng-container>
                  <ng-container matColumnDef="vencimiento"><th mat-header-cell *matHeaderCellDef>Vencimiento</th><td mat-cell *matCellDef="let row">{{ row.fechaVencimientoUtc | fechaRegional:'mediumDate' }}</td></ng-container>
                  <ng-container matColumnDef="condicion"><th mat-header-cell *matHeaderCellDef>Condición</th><td mat-cell *matCellDef="let row">{{ condicionLabel(row.condicionPago) }}</td></ng-container>
                  <ng-container matColumnDef="estado"><th mat-header-cell *matHeaderCellDef>Estado</th><td mat-cell *matCellDef="let row"><span class="status" [attr.data-status]="row.estado">{{ estadoLabel(row.estado) }}</span></td></ng-container>
                  <ng-container matColumnDef="saldo"><th mat-header-cell *matHeaderCellDef>Saldo</th><td mat-cell *matCellDef="let row">{{ row.saldo | numeroRegional:'1.2-2' }} {{ row.moneda }}</td></ng-container>
                  <ng-container matColumnDef="acciones"><th mat-header-cell *matHeaderCellDef>Acciones</th><td mat-cell *matCellDef="let row"><button mat-icon-button type="button" (click)="seleccionar(row.id)" [disabled]="operando()" aria-label="Ver detalle de cuenta por pagar"><mat-icon>visibility</mat-icon></button></td></ng-container>
                  <tr mat-header-row *matHeaderRowDef="columns"></tr>
                  <tr mat-row *matRowDef="let row; columns: columns"></tr>
                </table>
              </div>
            } @else {
              <div class="empty" role="status">No hay cuentas por pagar para los filtros seleccionados.</div>
            }
            <mat-paginator [length]="total()" [pageIndex]="filtroAplicado.page - 1" [pageSize]="filtroAplicado.pageSize" [disabled]="operando()" [pageSizeOptions]="[10,20,50]" showFirstLastButtons (page)="cambiarPagina($event)"></mat-paginator>
          </mat-card-content>
        </mat-card>
      }
    
      @if (puedeVer() && detalleLoading()) {
        <div class="loading" role="status" aria-live="polite" aria-busy="true">
          <mat-spinner diameter="32"></mat-spinner><span>Cargando detalle de cuenta por pagar…</span>
        </div>
      } @else if (puedeVer() && detalleError()) {
        <div class="empty" role="alert">
          {{ detalleError() }}
          <button mat-icon-button type="button" (click)="reintentarDetalle()" [disabled]="operando()" aria-label="Reintentar detalle" title="Reintentar detalle" matTooltip="Reintentar detalle"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      }
      @if (puedeVer() ? seleccionada() : null; as cuenta) {
        <mat-card class="panel detail">
          <mat-card-header>
            <mat-card-title>Cuenta #{{ cuenta.id }} · {{ estadoLabel(cuenta.estado) }}</mat-card-title>
            <mat-card-subtitle>Factura #{{ cuenta.facturaProveedorId }} · Proveedor #{{ cuenta.proveedorId }}</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <div class="summary-grid">
              <div><span>Condición</span><strong>{{ condicionLabel(cuenta.condicionPago) }}</strong></div>
              <div><span>Vencimiento</span><strong>{{ cuenta.fechaVencimientoUtc | fechaRegional:'mediumDate' }}</strong></div>
              <div><span>Original</span><strong>{{ cuenta.montoOriginal | numeroRegional:'1.2-2' }} {{ cuenta.moneda }}</strong></div>
              <div><span>Aplicado</span><strong>{{ cuenta.montoAplicado | numeroRegional:'1.2-2' }} {{ cuenta.moneda }}</strong></div>
              <div><span>Saldo</span><strong>{{ cuenta.saldo | numeroRegional:'1.2-2' }} {{ cuenta.moneda }}</strong></div>
            </div>
            @if (aplicacionPendiente(cuenta.id)) {
              <p role="status">Hay una aplicación pendiente de confirmación. Reintenta con los mismos datos antes de realizar otra operación.</p>
            }
            @if (puedeEditar() && cuenta.estado !== 3 && cuenta.estado !== 4) {
              <div class="apply-form">
                <h3>Registrar aplicación</h3>@if (aplicacionPendiente(cuenta.id)) {<p role="status">Hay una solicitud pendiente. Consulta el resultado y conserva los datos originales antes de reintentar.</p>}
                <mat-form-field appearance="outline">
                  <mat-label>Tipo</mat-label>
                  <mat-select [(ngModel)]="aplicacion.tipo" (selectionChange)="seleccionarDestino({})">
                    <mat-option [value]="1">Pago</mat-option><mat-option [value]="2">Anticipo</mat-option><mat-option [value]="3">Retención</mat-option><mat-option [value]="4">Nota de crédito</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline"><mat-label>Monto</mat-label><input matInput type="number" min="0.0001" step="0.01" [(ngModel)]="aplicacion.monto" (ngModelChange)="invalidarFx()" /></mat-form-field>
                <mat-form-field appearance="outline"><mat-label>Referencia</mat-label><input matInput maxlength="200" [(ngModel)]="aplicacion.referenciaExterna" /></mat-form-field>
                @if (aplicacion.tipo === 1 && (permiteBancoTesoreria() || permiteCajaTesoreria())) {
                  <app-destino-tesoreria [permiteBanco]="permiteBancoTesoreria()" [permiteCaja]="permiteCajaTesoreria()"
                    [moneda]="cuenta.moneda" [identidad]="cuenta.id" [salida]="true" [permiteFx]="permiteBancoTesoreria()" [inactivo]="operando()"
                    [cuentaElegida]="destinoTesoreria.cuenta" [sesionElegida]="destinoTesoreria.sesion" (seleccion)="seleccionarDestino($event)" />
                }
                @if (requiereFx()) {
                  <div role="group" aria-label="Liquidación multimoneda">
                    @if (!aplicacionPendiente(cuenta.id)) {
                      <button mat-icon-button type="button" (click)="cotizarFx()" [disabled]="operando() || cotizandoFx()" aria-label="Cotizar importe nativo" matTooltip="Cotizar importe nativo"><mat-icon>currency_exchange</mat-icon></button>
                      @if (vistaFxVigente()) {<p role="status">Egreso nativo: <strong>{{cotizacionFx()?.importeDestino}} {{destinoTesoreria.monedaCuenta}}</strong>. Tasa {{cotizacionFx()?.tasa}}, revisión {{cotizacionFx()?.revision}}; fecha de servidor.</p>}
                      @else {<p role="status">Requiere cotización vigente. No envía fondos a un banco.</p>}
                    } @else {<p role="status">Conserva la cotización y los datos originales de la aplicación pendiente.</p>}
                    @if(errorFx()){<p role="alert">{{errorFx()}}</p>}
                  </div>
                }
                <button mat-icon-button color="primary" type="button" (click)="registrarAplicacion()" [disabled]="operando() || loading() || detalleLoading()" aria-label="Aplicar" title="Aplicar" matTooltip="Aplicar"><mat-icon aria-hidden="true">check</mat-icon></button>
              </div>
            }
            <h3>Aplicaciones</h3>
            @if (cuenta.aplicaciones.length) {
              <div class="applications">
                @for (app of cuenta.aplicaciones; track app.id) {
                  <div class="application">
                    <div><strong>{{ tipoAplicacionLabel(app.tipo) }}</strong><span>{{ app.monto | numeroRegional:'1.2-2' }} {{ cuenta.moneda }}</span>
                      @if(app.liquidacionFx; as fx){<small>Nativo: {{fx.importeNativo}} {{fx.codigoDestino}} · tasa {{fx.tasa}} (rev. {{fx.revision}})</small>}
                    </div>
                    <div><span>{{ app.fechaAplicacionUtc | fechaRegional:'short' }}</span><span>{{ app.referenciaExterna || 'Sin referencia' }}</span></div>
                    <span class="status">{{ app.revertida ? 'Revertida' : 'Activa' }}</span>
                    @if (!app.revertida && puedeEditar() && cuenta.estado !== 4) {
                      <button mat-icon-button color="warn" type="button" (click)="revertir(app.idempotencyKey)" [disabled]="operando() || aplicacionPendiente(cuenta.id)" aria-label="Revertir" title="Revertir" matTooltip="Revertir"><mat-icon aria-hidden="true">undo</mat-icon></button>
                    }
                  </div>
                }
              </div>
            } @else {
              <div class="empty">Sin aplicaciones registradas.</div>
            }
          </mat-card-content>
          <mat-card-actions align="end">
            @if (puedeAnular() && cuenta.estado !== 4) {
              <button mat-icon-button color="warn" type="button" (click)="anular()" [disabled]="operando() || aplicacionPendiente(cuenta.id)" aria-label="Anular cuenta" title="Anular cuenta" matTooltip="Anular cuenta"><mat-icon aria-hidden="true">block</mat-icon></button>
            }
          </mat-card-actions>
        </mat-card>
      }
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .cxp-page{display:grid;gap:16px;padding:20px;max-width:1500px;margin:auto}.page-header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.eyebrow{margin:0;color:var(--color-primary);font-weight:700}.subtitle{margin:4px 0 0;color:var(--color-text-muted)}h1{margin:2px 0}.panel{border:1px solid var(--color-border)}.form-grid,.filters,.apply-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;align-items:center}.form-action{align-self:stretch;display:flex;align-items:center}.table-wrap{overflow:auto;min-width:0;max-width:100%}.cxp-page,.panel,.detail{min-width:0}table{width:100%;min-width:850px}.loading{min-height:160px;display:grid;place-items:center;gap:10px}.empty{padding:24px;text-align:center;color:var(--color-text-muted)}.status{display:inline-flex;padding:4px 9px;border-radius:999px;background:var(--color-bg);font-weight:650}.status[data-status='1']{color:#8a4b00}.status[data-status='2']{color:#075985}.status[data-status='3']{color:#166534}.status[data-status='4']{color:#991b1b}.summary-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:20px}.summary-grid div{display:grid;gap:4px;padding:12px;border:1px solid var(--color-border);border-radius:8px}.summary-grid span{color:var(--color-text-muted);font-size:.86rem}.apply-form{margin:16px 0;padding:16px;background:var(--color-bg);border-radius:10px}.apply-form h3{grid-column:1/-1;margin:0}.applications{display:grid;gap:10px}.application{display:grid;grid-template-columns:2fr 2fr auto auto;gap:12px;align-items:center;padding:12px;border:1px solid var(--color-border);border-radius:8px}.application>div{display:flex;gap:8px;flex-wrap:wrap}@media(max-width:760px){.page-header{display:grid}.application{grid-template-columns:1fr}.cxp-page{padding:12px}}
  `]
})
export class CuentasPorPagarComponent implements OnInit {
  private readonly service = inject(CuentasPorPagarService);
  private readonly cuentaFxService=inject(CuentaBancariaService);
  private secuenciaFx=0;
  readonly cotizacionFx=signal<VistaLiquidacionFx|null>(null);
  readonly cotizandoFx=signal(false);
  readonly errorFx=signal('');
  invalidarFx():void{this.secuenciaFx++;this.cotizacionFx.set(null);this.cotizandoFx.set(false);this.errorFx.set('');}
  seleccionarDestino(d:SeleccionTesoreria):void{this.invalidarFx();this.destinoTesoreria=d;}
  requiereFx():boolean{return this.aplicacion.tipo===1&&!!this.destinoTesoreria.cuenta&&!!this.destinoTesoreria.monedaCuenta&&this.destinoTesoreria.monedaCuenta!==this.seleccionada()?.moneda;}
  vistaFxVigente():boolean{
    const c=this.seleccionada(),m=this.aplicacion.monto,d=this.destinoTesoreria.monedaCuenta;
    const monto=typeof m==='number'?importeFxExacto(m):null;
    return !!c&&!!monto&&!!d&&m!<=c.saldo&&validarVistaFx(this.cotizacionFx(),c.moneda,d,monto);
  }
  cotizarFx():void{
    const c=this.seleccionada(),ctx=this.tenant.contextoVerificado(),destino=this.destinoTesoreria,
      monto=typeof this.aplicacion.monto==='number'?importeFxExacto(this.aplicacion.monto):null;
    if(!c||!ctx||!destino.cuenta||!destino.monedaCuenta||!monto||!this.requiereFx()||this.aplicacion.monto!>c.saldo||
       this.operando()||this.aplicacionPendiente(c.id)||!this.puedeEditar())return;
    this.invalidarFx();const seq=this.secuenciaFx;this.cotizandoFx.set(true);
    const actual=()=>this.secuenciaFx===seq&&this.seleccionada()===c&&this.tenant.contextoVerificado()===ctx&&this.destinoTesoreria===destino&&
      this.aplicacion.monto!==null&&importeFxExacto(this.aplicacion.monto)===monto&&this.puedeVer();
    this.cuentaFxService.cotizarDocumentoFx(destino.cuenta,monto).pipe(take(1),takeUntilDestroyed(this.destroyRef)).subscribe({
      next:v=>{if(actual()){this.cotizandoFx.set(false);if(validarVistaFx(v,c.moneda,destino.monedaCuenta!,monto))this.cotizacionFx.set(v);else this.errorFx.set('Cotización incompleta o vencida.');}},
      error:e=>{if(actual()){this.cotizandoFx.set(false);this.errorFx.set(e.error?.message||'No se pudo cotizar.');}}
    });
  }
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly alertas = inject(AppAlertService);

  private readonly destroyRef = inject(DestroyRef);
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  private detailId: number | null = null;
  private readonly pendientes = new Map<number, AplicarCuentaPorPagarDto>();
  readonly listError = signal(false);
  readonly listErrorMessage = signal('');
  readonly listaDesactualizada = signal(false);
  readonly loading = signal(false);
  readonly detalleLoading = signal(false);
  readonly detalleError = signal('');
  readonly generating = signal(false);
  readonly applying = signal(false);
  readonly changing = signal(false);
  readonly items = signal<CuentaPorPagarDto[]>([]);
  readonly total = signal(0);
  readonly seleccionada = signal<CuentaPorPagarDto | null>(null);

  readonly columns = ['id','factura','proveedor','vencimiento','condicion','estado','saldo','acciones'];
  filtro: CuentaPorPagarFiltroDto = { page: 1, pageSize: 20, sortDirection: 'asc' };
  filtroAplicado: CuentaPorPagarFiltroDto = { ...this.filtro };
  generacion: { facturaProveedorId: number | null; condicionPago: CondicionPagoProveedor; fechaVencimiento: string } = { facturaProveedorId: null, condicionPago: 2, fechaVencimiento: '' };
  aplicacion: { tipo: TipoAplicacionCuentaPorPagar; monto: number | null; referenciaExterna: string } = { tipo: 1, monto: null, referenciaExterna: '' };

  constructor() {
    effect(() => {
      if (!this.puedeVer()) {
        untracked(() => {
          this.listRequest?.unsubscribe();
          if (this.tenant.contextoVerificado() !== this.contextoInicial) this.pendientes.clear();
          this.limpiarDetalle();
          this.items.set([]);
          this.total.set(0);
          this.loading.set(false);
          this.listError.set(true);
          this.listErrorMessage.set('Tu perfil no tiene permiso de consulta.');
        });
      }
    });
  }

  ngOnInit(): void { this.cargar(); }
  puedeVer(): boolean { return !this.destroyRef.destroyed && !!this.contextoInicial && this.tenant.contextoVerificado() === this.contextoInicial && this.permisos.puede('Finanzas','Ver'); }
  puedeCrear(): boolean { return this.puedeVer() && this.permisos.puede('Finanzas','Crear'); }
  puedeEditar(): boolean { return this.puedeVer() && this.permisos.puede('Finanzas','Editar'); }
  puedeAnular(): boolean { return this.puedeVer() && this.permisos.puede('Finanzas','Anular'); }
  operando(): boolean { return this.generating() || this.applying() || this.changing(); }
  aplicacionPendiente(id: number): boolean {
    if (this.pendientes.has(id)) return true;
    try {return !!this.contextoInicial && CxpSolicitud.leer(this.contextoInicial,id)!==null;}catch{return true;}
  }
  private cerrarPendiente(id:number,clave:string):void {
    if(!this.contextoInicial)throw new Error('Contexto CxP no verificado');
    CxpSolicitud.cerrar(this.contextoInicial,id,clave);this.pendientes.delete(id);
  }

  private cuentaValida(value: CuentaPorPagarDto | null | undefined): value is CuentaPorPagarDto {
    return !!value && [value.id,value.facturaProveedorId,value.proveedorId].every(idComercial)
      && [1,2,3,4].includes(value.estado) && [1,2].includes(value.condicionPago)
      && typeof value.moneda === 'string' && /^[A-Z]{3}$/.test(value.moneda)
      && [value.fechaEmisionUtc,value.fechaVencimientoUtc].every(d => typeof d === 'string' && Number.isFinite(Date.parse(d)))
      && [value.montoOriginal,value.montoAplicado,value.saldo].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)
      && value.montoOriginal > 0 && value.montoAplicado <= value.montoOriginal
      && Math.abs(value.saldo - (value.montoOriginal - value.montoAplicado)) <= Math.max(0.0000001, value.montoOriginal * Number.EPSILON * 8)
      && Array.isArray(value.aplicaciones)
      && value.aplicaciones.every(a => !!a && idComercial(a.id) && [1,2,3,4].includes(a.tipo)
        && typeof a.monto === 'number' && Number.isFinite(a.monto) && a.monto > 0
        && typeof a.idempotencyKey === 'string' && !!a.idempotencyKey.trim()
        && typeof a.revertida === 'boolean' && typeof a.fechaAplicacionUtc === 'string' && Number.isFinite(Date.parse(a.fechaAplicacionUtc))&&
        (a.liquidacionFx==null||validarReciboFx(a.liquidacionFx,a.id,value.moneda)))
      && new Set(value.aplicaciones.map(a => a.id)).size === value.aplicaciones.length
      && new Set(value.aplicaciones.map(a => a.idempotencyKey)).size === value.aplicaciones.length;
  }

  private limpiarDetalle(): void {
    this.detailRequest?.unsubscribe();
    this.detailId = null;
    this.seleccionada.set(null);
    this.detalleLoading.set(false);
    this.detalleError.set('');
    this.aplicacion = { tipo: 1, monto: null, referenciaExterna: '' };
    this.destinoTesoreria={};this.invalidarFx();
  }

  cargar(preferida?: number): void {
    if (this.operando()) return;
    this.listRequest?.unsubscribe();
    this.limpiarDetalle();
    this.loading.set(true);
    this.listError.set(false);
    this.listErrorMessage.set('');
    this.listaDesactualizada.set(false);
    this.items.set([]);
    this.total.set(0);
    const fail = (message = '') => {
      this.listErrorMessage.set(message);
      this.listError.set(true);
      this.loading.set(false);
    };
    if (!this.puedeVer()) { fail('Tu perfil no tiene permiso de consulta.'); return; }
    const filtro = { ...this.filtroAplicado, moneda: this.filtroAplicado.moneda?.trim().toUpperCase() || null };
    if (!idComercial(filtro.page) || ![10,20,50].includes(filtro.pageSize)
        || [filtro.proveedorId,filtro.facturaProveedorId].some(id => id != null && !idComercial(id))
        || (filtro.estado != null && ![1,2,3,4].includes(filtro.estado))
        || (filtro.condicionPago != null && ![1,2].includes(filtro.condicionPago))
        || (filtro.moneda !== null && !/^[A-Z]{3}$/.test(filtro.moneda))) {
      fail('Verifica los identificadores, el estado, la condición y el código de moneda.'); return;
    }
    const request = new Subscription();
    this.listRequest = request;
    request.add(this.service.buscar(filtro).pipe(take(1), throwIfEmpty(), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const page = paginaComercial(response,filtro.page,filtro.pageSize,row =>
          this.cuentaValida(row) && (filtro.estado == null || row.estado === filtro.estado)
          && (filtro.condicionPago == null || row.condicionPago === filtro.condicionPago)
          && (filtro.proveedorId == null || row.proveedorId === filtro.proveedorId)
          && (filtro.facturaProveedorId == null || row.facturaProveedorId === filtro.facturaProveedorId)
          && (filtro.moneda == null || row.moneda === filtro.moneda));
        if (!page || !this.puedeVer()) { fail(); return; }
        if (filtro.page > 1 && filtro.page > page.totalPages) {
          this.filtroAplicado = { ...this.filtroAplicado, page: 1 };
          this.cargar(preferida);
          return;
        }
        this.items.set(page.items);
        this.total.set(page.totalCount);
        this.loading.set(false);
        if (preferida !== undefined) this.seleccionar(preferida);
      },
      error: () => fail()
    }));
  }

  aplicarFiltros(): void {
    if (this.operando()) return;
    this.filtroAplicado = { ...this.filtro, page: 1, pageSize: this.filtroAplicado.pageSize };
    this.cargar();
  }
  limpiarFiltros(): void {
    if (this.operando()) return;
    this.filtro = { page: 1, pageSize: this.filtroAplicado.pageSize, sortDirection: 'asc' };
    this.aplicarFiltros();
  }
  cambiarPagina(event: PageEvent): void {
    if (this.operando() || this.loading() || this.listError()
        || !Number.isSafeInteger(event.pageIndex) || event.pageIndex < 0 || ![10,20,50].includes(event.pageSize)
        || event.pageIndex >= Math.max(1,Math.ceil(this.total()/event.pageSize))) return;
    this.filtroAplicado = { ...this.filtroAplicado, page: event.pageIndex + 1, pageSize: event.pageSize };
    this.cargar();
  }

  seleccionar(id: number): void {
    if (this.operando() || this.loading() || this.listaDesactualizada()) return;
    this.limpiarDetalle();
    if (!idComercial(id) || !this.puedeVer()) return;
    this.detailId = id;
    this.detalleLoading.set(true);
    const fail = () => {
      this.detalleLoading.set(false);
      this.detalleError.set('No fue posible cargar el detalle de la cuenta por pagar.');
    };
    const anterior = this.items().find(row => row.id === id);
    this.detailRequest = this.service.getById(id).pipe(take(1), throwIfEmpty(), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        const value = res?.data;
        if (res?.success !== true || !this.cuentaValida(value) || value.id !== id || !this.puedeVer()
            || (anterior && (value.facturaProveedorId !== anterior.facturaProveedorId || value.proveedorId !== anterior.proveedorId || value.moneda !== anterior.moneda))) {
          fail(); return;
        }
        const pendiente = this.pendientes.get(id);
        let persistida:CxpSolicitudPendiente|null;
        try {persistida=this.contextoInicial?CxpSolicitud.leer(this.contextoInicial,id):null;}catch{fail();return;}
        if (pendiente) {
          const aplicada = value.aplicaciones.find(a => a.idempotencyKey === pendiente.idempotencyKey);
          if (aplicada) {
            if (aplicada.tipo !== pendiente.tipo || aplicada.monto !== pendiente.monto
                || (aplicada.referenciaExterna ?? null) !== (pendiente.referenciaExterna ?? null)
                || (pendiente.conversion&&!coincideReciboFx(aplicada.liquidacionFx,aplicada.id,value.moneda,pendiente.conversion,persistida?.monedaCuenta))) { fail(); return; }
            try{this.cerrarPendiente(id,pendiente.idempotencyKey);}catch{fail();return;}
          } else {
            this.aplicacion = { tipo: pendiente.tipo, monto: pendiente.monto, referenciaExterna: pendiente.referenciaExterna ?? '' };
            this.destinoTesoreria = { cuenta: pendiente.cuentaBancariaOrigenId, sesion: pendiente.cajaSesionOrigenId, monedaCuenta: persistida?.monedaCuenta };
          }
        }
        if(!pendiente && persistida){
          const existente=value.aplicaciones.find(a=>a.idempotencyKey===persistida!.clave);
          if(existente){
            if(persistida.conversion&&!coincideReciboFx(existente.liquidacionFx,existente.id,value.moneda,persistida.conversion,persistida.monedaCuenta)){fail();return;}
            try{this.cerrarPendiente(id,persistida.clave);}catch{fail();return;}
          }
        }
        this.seleccionada.set(value);
        this.detalleLoading.set(false);
      },
      error: fail
    });
  }
  reintentarDetalle(): void {
    if (this.detailId !== null && this.detalleError() && !this.detalleLoading()) {
      if (this.listaDesactualizada()) this.cargar(this.detailId);
      else this.seleccionar(this.detailId);
    }
  }

  private resultadoOperacion(res: { success: boolean; data: CuentaPorPagarDto }, match: (row: CuentaPorPagarDto) => boolean): CuentaPorPagarDto | null {
    return res?.success === true && this.cuentaValida(res.data) && match(res.data) && this.puedeVer() ? res.data : null;
  }
  private operacionIncierta(id: number, mensaje: string): void {
    this.limpiarDetalle();
    this.items.set([]);
    this.total.set(0);
    this.listaDesactualizada.set(true);
    if (this.puedeVer()) { this.detailId = id; this.detalleError.set(mensaje); }
    else this.notificar(mensaje);
  }

  async generar(): Promise<void> {
    if (this.operando() || this.loading() || this.detalleLoading() || this.listaDesactualizada() || !this.puedeCrear() || !this.puedeVer()) return;
    const {facturaProveedorId,condicionPago,fechaVencimiento} = this.generacion;
    if (!idComercial(facturaProveedorId) || ![1,2].includes(condicionPago)) { this.notificar('Ingrese una factura de proveedor y una condición válidas.'); return; }
    const date = condicionPago === 2 ? new Date(fechaVencimiento+'T00:00:00Z') : null;
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento) || !Number.isFinite(date.getTime())
        || date.toISOString().slice(0,10) !== fechaVencimiento)) { this.notificar('La cuenta a crédito requiere fecha de vencimiento válida.'); return; }
    const datos=JSON.stringify(this.generacion);
    const seleccion=this.seleccionada();
    this.generating.set(true);
    const aceptado=await this.alertas.confirmar({titulo:'Confirmar cuenta por pagar', mensaje:'¿Generar la cuenta por pagar de la factura indicada?', detalle:'No registra pagos automáticamente.', confirmarTexto:'Generar',cancelarTexto:'Volver'}).catch(()=>false);
    if (!aceptado || !this.puedeCrear() || this.loading() || this.detalleLoading() || this.listaDesactualizada() || this.seleccionada()!==seleccion || JSON.stringify(this.generacion)!==datos) {this.generating.set(false);return;}
    this.limpiarDetalle();
    this.service.generar({ facturaProveedorId, condicionPago, fechaVencimientoUtc: date?.toISOString() ?? null }).pipe(take(1),throwIfEmpty(),takeUntilDestroyed(this.destroyRef),finalize(() => this.generating.set(false))).subscribe({
      next: res => {
        this.generating.set(false);
        const row = this.resultadoOperacion(res, x => x.facturaProveedorId === facturaProveedorId && x.condicionPago === condicionPago);
        if (row) this.cargar(row.id);
        else { this.cargar(); this.notificar('No se pudo confirmar la generación de la cuenta por pagar.'); }
      },
      error: () => {
        this.generating.set(false);
        this.cargar();
        this.notificar('No se pudo confirmar la generación. Consulta el listado y verifica la factura antes de reintentar.');
      }
    });
  }

  destinoTesoreria: SeleccionTesoreria = {};
  permiteBancoTesoreria(): boolean {
    return this.permisos.puede('Finanzas','Crear') && this.permisos.puede('Finanzas','Ver');
  }
  permiteCajaTesoreria(): boolean {
    return this.permisos.puede('Caja','Crear') && this.permisos.puede('Caja','Ver');
  }

  async registrarAplicacion(): Promise<void> {
    const cuenta = this.seleccionada();
    if (this.operando() || this.loading() || this.detalleLoading() || this.listaDesactualizada() || !cuenta || !this.puedeEditar() || !this.puedeVer()) return;
    const {tipo,monto,referenciaExterna} = this.aplicacion;
    if(tipo===1 && this.destinoTesoreria.pendiente){this.notificar('Selecciona la cuenta o el turno antes de aplicar.');return;}
    const referencia = referenciaExterna.trim() || null;
    const anterior = this.pendientes.get(cuenta.id);
    let persistida:CxpSolicitudPendiente|null;
    try{persistida=this.contextoInicial?CxpSolicitud.leer(this.contextoInicial,cuenta.id):null;}catch{this.notificar('No se pudo verificar la identidad de la solicitud.');return;}
    if (anterior && (anterior.tipo !== tipo || anterior.monto !== monto || anterior.referenciaExterna !== referencia)) {
      this.notificar('Existe una aplicación pendiente de comprobar. Reintenta con los mismos datos.'); return;
    }
    if (![1,2,3,4].includes(tipo) || typeof monto !== 'number' || !Number.isFinite(monto) || monto < 0.0001
        || (referencia?.length ?? 0) > 200 || cuenta.estado === 4 || (!anterior && !persistida && (cuenta.estado === 3 || monto > cuenta.saldo))) {
      this.notificar('Verifica el tipo, monto, saldo y referencia de la aplicación.'); return;
    }
    const destino={cuentaBancariaOrigenId: tipo === 1 && this.permiteBancoTesoreria() ? this.destinoTesoreria.cuenta : undefined,
      cajaSesionOrigenId: tipo === 1 && this.permiteCajaTesoreria() ? this.destinoTesoreria.sesion : undefined};
    if (anterior && (anterior.cuentaBancariaOrigenId!==destino.cuentaBancariaOrigenId || anterior.cajaSesionOrigenId!==destino.cajaSesionOrigenId)) {
      this.notificar('Conserva el destino original de la aplicación pendiente.');return;
    }
    const conversion=anterior?.conversion??persistida?.conversion??(this.requiereFx()&&this.vistaFxVigente()?confirmarVistaFx(this.cotizacionFx()!):undefined);
    if(this.requiereFx()&&!conversion || conversion&&!this.requiereFx() || persistida&&!persistida.conversion&&this.requiereFx()){
      this.notificar('Confirma la cotización vigente o conserva la liquidación original.');return;
    }
    if(conversion&&(tipo!==1||monto>cuenta.saldo&&!persistida||persistida?.monedaCuenta!==undefined&&persistida.monedaCuenta!==this.destinoTesoreria.monedaCuenta)){
      this.notificar('La cuenta y el importe deben coincidir con la confirmación.');return;
    }
    const datos=JSON.stringify(this.aplicacion), destinoOriginal=JSON.stringify(this.destinoTesoreria);
    this.applying.set(true);
    const aceptado=await this.alertas.confirmar({titulo:(anterior||persistida)?'Confirmar recuperación de aplicación':'Confirmar aplicación',
      mensaje:'¿Registrar '+this.tipoAplicacionLabel(tipo)+' por '+monto.toString()+' '+cuenta.moneda+' en la cuenta seleccionada?'+(conversion?' Egreso nativo: '+conversion.importeDestinoEsperado+' '+this.destinoTesoreria.monedaCuenta+'; tasa #'+conversion.tasaId+' revisión '+conversion.revision+'.':''),
      confirmarTexto:'Aplicar',cancelarTexto:'Volver'}).catch(()=>false);
    if (!aceptado || !this.puedeEditar() || this.loading() || this.detalleLoading() || this.listaDesactualizada() || this.seleccionada()!==cuenta ||
        JSON.stringify(this.aplicacion)!==datos || JSON.stringify(this.destinoTesoreria)!==destinoOriginal || this.pendientes.get(cuenta.id)!==anterior ||
        (destino.cuentaBancariaOrigenId!==undefined && !this.permiteBancoTesoreria()) ||
        (destino.cajaSesionOrigenId!==undefined && !this.permiteCajaTesoreria()) ||
        (conversion&&!persistida&&!anterior&&(!this.vistaFxVigente()||JSON.stringify(confirmarVistaFx(this.cotizacionFx()!))!==JSON.stringify(conversion)))) {this.applying.set(false);return;}
    let dto:AplicarCuentaPorPagarDto;
    try{
      if(!this.contextoInicial)throw new Error('Contexto no verificado');
      const actual=CxpSolicitud.leer(this.contextoInicial,cuenta.id);
      if(JSON.stringify(actual)!==JSON.stringify(persistida))throw new Error('Solicitud cambió');
      dto=anterior??{tipo,monto,referenciaExterna:referencia,idempotencyKey:actual?.clave??this.nuevaIdempotencia(),fechaAplicacionUtc:actual?.fecha??(conversion?"0001-01-01T00:00:00Z":new Date().toISOString()),...destino,...(conversion?{conversion}:{})};
      const huella=await CxpSolicitud.huella(dto);
      if(!this.puedeEditar()||this.seleccionada()!==cuenta||JSON.stringify(this.aplicacion)!==datos||JSON.stringify(this.destinoTesoreria)!==destinoOriginal)
        {this.applying.set(false);return;}
      if(actual&&actual.huella!==huella){this.applying.set(false);this.notificar('La solicitud pendiente exige los mismos datos y destino.');return;}
      CxpSolicitud.guardar(this.contextoInicial,cuenta.id,{clave:dto.idempotencyKey,fecha:dto.fechaAplicacionUtc,huella,...(dto.conversion?{conversion:dto.conversion,monedaCuenta:this.destinoTesoreria.monedaCuenta}: {})},actual);
      this.pendientes.set(cuenta.id,dto);
    }catch{this.applying.set(false);this.notificar('No fue posible conservar la identidad del envío. No se registró ninguna aplicación.');return;}
    const fail = () => {
      this.applying.set(false);
      this.operacionIncierta(cuenta.id,'No se pudo confirmar la aplicación. Consulta el detalle antes de reintentar.');
    };
    this.service.aplicar(cuenta.id,dto).pipe(take(1),throwIfEmpty(),takeUntilDestroyed(this.destroyRef),finalize(() => this.applying.set(false))).subscribe({
      next: res => {
        const row = this.resultadoOperacion(res,x => x.id === cuenta.id && x.facturaProveedorId === cuenta.facturaProveedorId
          && x.proveedorId === cuenta.proveedorId && x.moneda === cuenta.moneda);
        if (!row || !row.aplicaciones.some(a => a.idempotencyKey === dto.idempotencyKey && !a.revertida && a.tipo === dto.tipo
            && a.monto === dto.monto && (a.referenciaExterna ?? null) === dto.referenciaExterna&&
            (!dto.conversion||coincideReciboFx(a.liquidacionFx,a.id,row.moneda,dto.conversion,this.destinoTesoreria.monedaCuenta)))) { fail(); return; }
        try{this.cerrarPendiente(cuenta.id,dto.idempotencyKey);}catch{fail();return;}
        this.applying.set(false);
        this.cargar(row.id);
      },
      error: fail
    });
  }

  async revertir(idempotencyKey: string): Promise<void> {
    const cuenta = this.seleccionada();
    if (this.operando() || this.loading() || !cuenta || !this.puedeEditar() || !this.puedeVer() || cuenta.estado === 4
        || !cuenta.aplicaciones.some(a => a.idempotencyKey === idempotencyKey && !a.revertida) || this.aplicacionPendiente(cuenta.id)) return;
    this.changing.set(true);
    try {
      const motivo = (await this.alertas.solicitarTexto({ titulo: 'Revertir aplicación', mensaje: 'Confirme el motivo de la reversión.', tipo: 'advertencia', entrada: { etiqueta: 'Motivo', requerida: true }, confirmarTexto: 'Revertir' }))?.trim();
      if (!motivo || motivo.length > 500 || this.destroyRef.destroyed || !this.puedeEditar() || !this.puedeVer() || this.seleccionada()!==cuenta || this.seleccionada()?.estado===4 || this.aplicacionPendiente(cuenta.id) || !cuenta.aplicaciones.some(a => a.idempotencyKey===idempotencyKey && !a.revertida)) { this.changing.set(false); return; }
      const fail = () => { this.changing.set(false); this.operacionIncierta(cuenta.id,'No se pudo confirmar la reversión. Consulta el detalle.'); };
      this.service.revertirAplicacion(cuenta.id, { idempotencyKey, motivo, fechaReversionUtc: new Date().toISOString() }).pipe(take(1),throwIfEmpty(),takeUntilDestroyed(this.destroyRef),finalize(() => this.changing.set(false))).subscribe({
        next: res => {
          const row = this.resultadoOperacion(res,x => x.id === cuenta.id && x.facturaProveedorId === cuenta.facturaProveedorId
            && x.proveedorId === cuenta.proveedorId && x.moneda === cuenta.moneda);
          if (!row || !row.aplicaciones.some(a => a.idempotencyKey === idempotencyKey && a.revertida)) { fail(); return; }
          this.changing.set(false); this.cargar(row.id);
        }, error: fail
      });
    } catch { this.changing.set(false); this.notificar('No se pudo iniciar la reversión.'); }
  }

  async anular(): Promise<void> {
    const cuenta = this.seleccionada();
    if (this.operando() || this.loading() || !cuenta || !this.puedeAnular() || !this.puedeVer() || cuenta.estado === 4
        || this.aplicacionPendiente(cuenta.id)) return;
    this.changing.set(true);
    try {
      const motivo = (await this.alertas.solicitarTexto({ titulo: 'Anular cuenta por pagar', mensaje: 'Esta operación requiere un motivo explícito.', tipo: 'peligro', entrada: { etiqueta: 'Motivo', requerida: true }, confirmarTexto: 'Anular' }))?.trim();
      if (!motivo || motivo.length > 500 || this.destroyRef.destroyed || !this.puedeAnular() || !this.puedeVer() || this.seleccionada()!==cuenta || this.seleccionada()?.estado===4 || this.aplicacionPendiente(cuenta.id)) { this.changing.set(false); return; }
      const fail = () => { this.changing.set(false); this.operacionIncierta(cuenta.id,'No se pudo confirmar la anulación. Consulta el detalle.'); };
      this.service.anular(cuenta.id, { motivo, fechaAnulacionUtc: new Date().toISOString() }).pipe(take(1),throwIfEmpty(),takeUntilDestroyed(this.destroyRef),finalize(() => this.changing.set(false))).subscribe({
        next: res => {
          const row = this.resultadoOperacion(res,x => x.id === cuenta.id && x.facturaProveedorId === cuenta.facturaProveedorId
            && x.proveedorId === cuenta.proveedorId && x.moneda === cuenta.moneda && x.estado === 4);
          if (!row) { fail(); return; }
          this.changing.set(false); this.cargar(row.id);
        }, error: fail
      });
    } catch { this.changing.set(false); this.notificar('No se pudo iniciar la anulación.'); }
  }

  estadoLabel(value: EstadoCuentaPorPagar): string { return ({1:'Pendiente',2:'Parcial',3:'Pagada',4:'Anulada'} as const)[value] ?? 'Desconocido'; }
  condicionLabel(value: CondicionPagoProveedor): string { return value === 1 ? 'Contado' : value === 2 ? 'Crédito' : 'Desconocida'; }
  tipoAplicacionLabel(value: TipoAplicacionCuentaPorPagar): string { return ({1:'Pago',2:'Anticipo',3:'Retención',4:'Nota de crédito'} as const)[value] ?? 'Desconocida'; }
  private nuevaIdempotencia(): string { return globalThis.crypto?.randomUUID?.() ?? `cxp-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  private notificar(mensaje: string): void { void this.alertas.confirmar({ titulo: 'Cuentas por pagar', mensaje, tipo: 'advertencia', confirmarTexto: 'Aceptar', cancelarTexto: 'Cerrar' }); }
}
