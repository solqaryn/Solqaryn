import {NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, Input, computed, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { Factura } from '../../core/models/factura.model';

interface DocumentoFiscalEmisionResponse {
  registroId: number;
  estado: 'Pendiente' | 'Confirmado' | 'Rechazado' | string;
  referenciaExterna?: string | null;
  codigoProveedor?: string | null;
  mensaje?: string | null;
  esTransitorio: boolean;
  idempotente: boolean;
  reintentoAceptado: boolean;
}

type AmbitoSucursal = 'empresa' | 'sucursal';

@Component({
  selector: 'app-factura-fiscal-emision',
  standalone: true,
  imports: [NumeroRegionalPipe, MatTooltipModule,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule
  ],
  template: `
    @if (puedeEmitir()) {
      <section class="fiscal-card no-print" aria-labelledby="fiscal-title">
        <div class="fiscal-heading">
          <div>
            <p class="eyebrow">Facturación fiscal/electrónica</p>
            <h2 id="fiscal-title">Emitir mediante proveedor fiscal</h2>
            <p>
              Selecciona los códigos de jurisdicción, proveedor y tipo de documento correspondientes a la configuración fiscal de tu empresa.
            </p>
          </div>
          @if (!mostrarFormulario()) {
            <button
              mat-icon-button
              color="primary"
              type="button"
              [disabled]="['Anulada', 'Cancelada'].includes(factura.estado)"
              (click)="abrirFormulario()" aria-label="Preparar emisión fiscal" title="Preparar emisión fiscal" matTooltip="Preparar emisión fiscal"><mat-icon aria-hidden="true">receipt_long</mat-icon></button>
          }
        </div>

        @if (['Anulada', 'Cancelada'].includes(factura.estado)) {
          <div class="status status-error" role="alert">
            <mat-icon>block</mat-icon>
            <span>Una factura anulada o cancelada no puede iniciar una nueva emisión fiscal.</span>
          </div>
        } @else if (!empresaIdVerificada()) {
          <div class="status status-empty" role="status">
            <mat-icon>domain_disabled</mat-icon>
            <span>Selecciona una empresa autorizada y verifica su identidad antes de emitir la factura.</span>
          </div>
        }

        @if (mostrarFormulario() && !['Anulada', 'Cancelada'].includes(factura.estado)) {
          <div class="fiscal-form" aria-busy="{{ emitiendo() }}">
            <div class="form-grid">
              <mat-form-field appearance="outline">
                <mat-label>Jurisdicción</mat-label>
                <input
                  matInput
                  maxlength="80"
                  [disabled]="emitiendo() || resultado()?.estado === 'Confirmado'"
                  [(ngModel)]="jurisdiccion"
                  (ngModelChange)="configuracionCambio()"
                  placeholder="Código configurado">
                <mat-hint>Introduce el código fiscal configurado, de hasta 80 caracteres.</mat-hint>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Proveedor fiscal</mat-label>
                <input
                  matInput
                  maxlength="80"
                  [disabled]="emitiendo() || resultado()?.estado === 'Confirmado'"
                  [(ngModel)]="proveedor"
                  (ngModelChange)="configuracionCambio()"
                  placeholder="Código del proveedor">
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Tipo de documento</mat-label>
                <input
                  matInput
                  maxlength="80"
                  [disabled]="emitiendo() || resultado()?.estado === 'Confirmado'"
                  [(ngModel)]="tipoDocumento"
                  (ngModelChange)="configuracionCambio()"
                  placeholder="Código configurado">
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Ámbito de sucursal</mat-label>
                <mat-select [disabled]="emitiendo() || resultado()?.estado === 'Confirmado'" [(ngModel)]="ambitoSucursal" (selectionChange)="configuracionCambio()">
                  <mat-option value="empresa">Empresa verificada</mat-option>
                  <mat-option value="sucursal">Sucursal específica</mat-option>
                </mat-select>
              </mat-form-field>

              @if (ambitoSucursal === 'sucursal') {
                <mat-form-field appearance="outline">
                  <mat-label>ID de sucursal</mat-label>
                  <input
                    matInput
                    type="number"
                    min="1"
                    step="1"
                    [disabled]="emitiendo() || resultado()?.estado === 'Confirmado'"
                    [(ngModel)]="sucursalId"
                    (ngModelChange)="configuracionCambio()">
                  <mat-hint>La sucursal debe pertenecer a la empresa activa verificada.</mat-hint>
                </mat-form-field>
              }
            </div>

            <div class="invoice-context">
              <div><span>Factura</span><strong>{{ factura.numeroFactura }}</strong></div>
              <div><span>Empresa verificada</span><strong>{{ empresaIdVerificada() || 'Sin contexto' }}</strong></div>
              <div><span>Moneda</span><strong>{{ factura.moneda }}</strong></div>
              <div><span>Total</span><strong>{{ factura.total | numeroRegional:'1.2-2' }}</strong></div>
            </div>

            @if (error()) {
              <div class="status status-error" role="alert">
                <mat-icon>error</mat-icon>
                <span>{{ error() }}</span>
              </div>
            }

            @if (resultado(); as r) {
              <div class="result-shell" aria-live="polite">
                <div class="status" [class.status-ok]="r.estado === 'Confirmado'" [class.status-error]="r.estado === 'Rechazado'" [class.status-pending]="r.estado !== 'Confirmado' && r.estado !== 'Rechazado'">
                  <mat-icon>{{ r.estado === 'Confirmado' ? 'check_circle' : (r.estado === 'Rechazado' ? 'cancel' : 'schedule') }}</mat-icon>
                  <span>{{ r.mensaje || ('Estado de emisión: ' + r.estado) }}</span>
                </div>
                <div class="table-scroll">
                  <table class="result-table">
                    <thead>
                      <tr><th>Registro</th><th>Estado</th><th>Referencia</th><th>Código proveedor</th><th>Solicitud repetida</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{{ r.registroId }}</td>
                        <td>{{ r.estado }}</td>
                        <td>{{ r.referenciaExterna || '—' }}</td>
                        <td>{{ r.codigoProveedor || '—' }}</td>
                        <td>{{ r.idempotente ? 'Sí' : 'No' }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            }

            <div class="actions">
              <button
                mat-flat-button
                color="primary"
                type="button"
                [disabled]="!formularioValido() || emitiendo()"
                (click)="emitir()">
                @if (emitiendo()) {
                  <mat-spinner diameter="18"></mat-spinner>
                } @else {
                  <mat-icon>send</mat-icon>
                }
                {{ resultado()?.estado === 'Confirmado' ? 'Emitida' : (recuperacionPendiente() ? 'Recuperar emisión' : 'Emitir') }}
              </button>
              <button mat-icon-button type="button" [disabled]="emitiendo()" (click)="cerrarFormulario()" aria-label="Cerrar" title="Cerrar" matTooltip="Cerrar"><mat-icon aria-hidden="true">close</mat-icon></button>
            </div>

            <p class="footnote">
              Antes de emitir, se verifican tus permisos, la identidad fiscal de la empresa y la pertenencia de la factura y la sucursal.
              La respuesta del proveedor informa el estado de la emisión; no sustituye la comprobación de los requisitos legales aplicables.
            </p>
          </div>
        }
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .fiscal-card{margin:18px 0;padding:20px;border:1px solid #d8dee8;border-radius:14px;background:#fff;box-shadow:0 8px 24px rgba(15,23,42,.06)}
    .fiscal-heading{display:flex;gap:18px;justify-content:space-between;align-items:flex-start}.fiscal-heading h2{margin:2px 0 6px;font-size:20px}.fiscal-heading p{margin:0;color:#526071;max-width:760px}.eyebrow{font-size:12px!important;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#0f5f91!important}
    .fiscal-form{margin-top:18px}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.form-grid mat-form-field{width:100%}
    .invoice-context{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:2px 0 16px}.invoice-context div{padding:10px 12px;background:#f7f9fc;border-radius:9px}.invoice-context span{display:block;font-size:12px;color:#607085}.invoice-context strong{display:block;margin-top:3px;overflow-wrap:anywhere}
    .status{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border-radius:9px;margin:12px 0;background:#eef4fa;color:#314154}.status mat-icon{flex:0 0 auto}.status-ok{background:#e9f7ef;color:#17663b}.status-error{background:#fff0f0;color:#9b2525}.status-pending{background:#fff7e5;color:#725214}.status-empty{background:#f4f5f7;color:#4b5563}
    .table-scroll{overflow-x:auto}.result-table{width:100%;border-collapse:collapse;margin-top:8px;min-width:620px}.result-table th,.result-table td{text-align:left;padding:9px 10px;border-bottom:1px solid #e5e9ef}.result-table th{font-size:12px;text-transform:uppercase;color:#607085;background:#f7f9fc}
    .actions{display:flex;gap:8px;align-items:center;margin-top:16px}.actions button mat-spinner{display:inline-block;margin-right:8px}.footnote{font-size:12px;color:#68778a;margin:14px 0 0}
    @media (max-width:760px){.fiscal-card{padding:15px}.fiscal-heading{flex-direction:column}.form-grid,.invoice-context{grid-template-columns:1fr}.fiscal-heading button{width:100%}.actions{align-items:stretch;flex-direction:column}.actions button{width:100%}}
  `]
})
export class FacturaFiscalEmisionComponent {
  private facturaActual!: Factura;
  private emisionSub?: Subscription;
  private revisionEmision = 0;

  @Input({ required: true })
  set factura(value: Factura) {
    if (this.facturaActual !== value) this.invalidarEmision();
    this.facturaActual = value;
  }
  get factura(): Factura { return this.facturaActual; }

  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly alerts=inject(AppAlertService);
  private readonly apiUrl = `${environment.apiUrl}/facturacion-fiscal/emisiones`;

  readonly mostrarFormulario = signal(false);
  readonly emitiendo = signal(false);
  readonly resultado = signal<DocumentoFiscalEmisionResponse | null>(null);
  readonly error = signal('');
  readonly puedeEmitir = computed(() => this.permisosRuntime.puede('Facturacion', 'Crear'));
  readonly empresaIdVerificada = this.tenantContext.empresaIdVerificada;

  jurisdiccion = '';
  proveedor = '';
  tipoDocumento = '';
  ambitoSucursal: AmbitoSucursal = 'empresa';
  sucursalId: number | null = null;
  readonly recuperacionPendiente = signal(false);
  private contextoObservado = this.identidadContexto();

  constructor() {
    effect(() => {
      const identidad = this.identidadContexto();
      if (identidad !== this.contextoObservado) {
        this.contextoObservado = identidad;
        this.invalidarEmision();
      }
    });
  }

  private identidadContexto(): string {
    const contexto = this.tenantContext.contextoVerificado();
    const permitido = this.puedeEmitir();
    return contexto && permitido ? `${contexto.usuarioId}:${contexto.empresaId}` : '';
  }

  private invalidarEmision(): void {
    this.revisionEmision += 1;
    this.emisionSub?.unsubscribe();
    this.emisionSub = undefined;
    this.emitiendo.set(false);
    this.resultado.set(null);
    this.recuperacionPendiente.set(false);
    this.mostrarFormulario.set(false);
    this.error.set('');
    this.jurisdiccion = '';
    this.proveedor = '';
    this.tipoDocumento = '';
    this.ambitoSucursal = 'empresa';
    this.sucursalId = null;
    // Keep opaque retry keys: cancelling the browser cannot undo server work.
  }

  private solicitudVigente(factura: Factura, usuarioId: number, empresaId: number, revision: number): boolean {
    if (this.destroyRef.destroyed || revision !== this.revisionEmision) return false;
    const contexto = this.tenantContext.contextoVerificado();
    if (this.factura !== factura || !contexto || contexto.usuarioId !== usuarioId ||
        contexto.empresaId !== empresaId || !this.puedeEmitir()) {
      this.invalidarEmision();
      return false;
    }
    return true;
  }

  private idValido(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
  }

  private emisionInicial = '';
  private valoresEmision(): string {
    return JSON.stringify([this.ambitoSucursal,this.sucursalId,this.jurisdiccion,this.proveedor,this.tipoDocumento]);
  }
  async abrirFormulario():Promise<void>{
    const factura=this.factura,contexto=this.tenantContext.contextoVerificado(),revision=this.revisionEmision;
    if(!factura||!contexto||!this.puedeEmitir()||this.emitiendo()||['Anulada','Cancelada'].includes(factura.estado))return;
    if(this.mostrarFormulario()||!this.solicitudVigente(factura,contexto.usuarioId,contexto.empresaId,revision))return;
    if(this.tenantContext.contextoVerificado()===contexto){this.emisionInicial=this.valoresEmision();this.mostrarFormulario.set(true);this.error.set('');}
  }

  async cerrarFormulario():Promise<void>{
    const factura=this.factura,contexto=this.tenantContext.contextoVerificado(),revision=this.revisionEmision;
    if(!factura||!contexto||this.emitiendo()||!this.puedeEmitir())return;
    const datos=this.valoresEmision();
    this.emitiendo.set(true);
    const aceptar=datos===this.emisionInicial||await this.alerts.confirmar({titulo:'Descartar cambios',mensaje:'Se cerrará el formulario sin enviar otra solicitud. No se eliminará una emisión ya registrada.',tipo:'advertencia',confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'}).catch(()=>false);
    if(!this.solicitudVigente(factura,contexto.usuarioId,contexto.empresaId,revision))return;
    this.emitiendo.set(false);
    if(aceptar===true&&datos===this.valoresEmision()&&this.tenantContext.contextoVerificado()===contexto){this.mostrarFormulario.set(false);this.error.set('');}
  }

  configuracionCambio(): void {
    if (this.emitiendo() || this.resultado()?.estado === 'Confirmado') return;
    this.recuperacionPendiente.set(false);
    this.resultado.set(null);
    this.error.set('');
    if (this.ambitoSucursal === 'empresa') this.sucursalId = null;
  }

  formularioValido(): boolean {
    const empresaId = this.empresaIdVerificada();
    const codigosValidos = [this.jurisdiccion, this.proveedor, this.tipoDocumento]
      .every((value) => value.trim().length > 0 && value.trim().length <= 80);
    const sucursalValida = this.ambitoSucursal === 'empresa' ||
      (this.ambitoSucursal === 'sucursal' && this.idValido(this.sucursalId));

    return this.puedeEmitir() && this.idValido(empresaId) && this.idValido(this.factura?.id) && codigosValidos && sucursalValida
      && !['Anulada', 'Cancelada'].includes(this.factura.estado)
      && this.resultado()?.estado !== 'Confirmado' && !this.emitiendo();
  }

  async emitir(): Promise<void> {
    if (!this.formularioValido()) return;
    const contexto = this.tenantContext.contextoVerificado();
    if (!contexto) return;
    const factura = this.factura;
    const revision = this.revisionEmision;
    const datos = {
      empresaId: contexto.empresaId,
      sucursalId: this.ambitoSucursal === 'sucursal' ? Number(this.sucursalId) : null,
      facturaId: factura.id,
      jurisdiccion: this.jurisdiccion.trim(),
      proveedor: this.proveedor.trim(),
      tipoDocumento: this.tipoDocumento.trim()
    };
    this.emitiendo.set(true);
    this.error.set('');
    try {
      const formulario=JSON.stringify([this.ambitoSucursal,this.sucursalId,this.jurisdiccion,this.proveedor,this.tipoDocumento]);
      const aceptado=await this.alerts.confirmar({titulo:'Confirmar emisión fiscal',mensaje:'Se solicitará la emisión fiscal de esta factura al proveedor configurado. Verifica el ámbito y el documento.',tipo:'advertencia',confirmarTexto:'Emitir',cancelarTexto:'Volver'}).catch(()=>false);
      if(!this.solicitudVigente(factura,contexto.usuarioId,contexto.empresaId,revision))return;
      if(aceptado!==true||this.tenantContext.contextoVerificado()!==contexto||formulario!==JSON.stringify([this.ambitoSucursal,this.sucursalId,this.jurisdiccion,this.proveedor,this.tipoDocumento])){this.emitiendo.set(false);return;}
      const hashSnapshot = await this.crearHashSnapshot(factura);
      if (!this.solicitudVigente(factura, contexto.usuarioId, contexto.empresaId, revision)) return;
      if(this.tenantContext.contextoVerificado()!==contexto||formulario!==JSON.stringify([this.ambitoSucursal,this.sucursalId,this.jurisdiccion,this.proveedor,this.tipoDocumento])){this.emitiendo.set(false);return;}
      const alcance = JSON.stringify([contexto.usuarioId, datos.empresaId, datos.facturaId,
        datos.sucursalId, datos.jurisdiccion, datos.proveedor, datos.tipoDocumento, hashSnapshot]);
      // The scope contains identifiers, the configured profile and snapshot digest,
      // not the fiscal payload. Store only the opaque request key as its value.
      const storageKey = 'solqaryn.emision-fiscal.v1:' + encodeURIComponent(alcance);
      let claveIdempotencia = sessionStorage.getItem(storageKey);
      if (!claveIdempotencia) {
        claveIdempotencia = this.crearClaveIdempotencia();
        sessionStorage.setItem(storageKey, claveIdempotencia);
      }
      this.emisionSub = this.http.post<DocumentoFiscalEmisionResponse>(this.apiUrl, {
        ...datos, claveIdempotencia, hashSnapshot
      }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: res => {
          if (!this.solicitudVigente(factura, contexto.usuarioId, contexto.empresaId, revision)) return;
          this.emitiendo.set(false);
          if (!this.resultadoValido(res)) {
            this.recuperacionPendiente.set(true);
            this.error.set('No se pudo confirmar la emisión. Reintenta la misma solicitud.');
            return;
          }
          this.resultado.set(res);
          this.recuperacionPendiente.set(res.estado === 'Pendiente' || res.esTransitorio);
        },
        error: (err: HttpErrorResponse) => {
          if (!this.solicitudVigente(factura, contexto.usuarioId, contexto.empresaId, revision)) return;
          this.emitiendo.set(false);
          const body = err.error as Partial<DocumentoFiscalEmisionResponse> & { message?: string; error?: string };
          if (err.status === 422 && this.resultadoValido(body)) {
            this.resultado.set(body);
            this.recuperacionPendiente.set(body.esTransitorio);
            return;
          }
          this.recuperacionPendiente.set(err.status === 0 || err.status >= 500);
          this.error.set(body?.mensaje || body?.message || 'No se pudo confirmar la emisión fiscal. Reintenta la misma solicitud.');
        }
      });
    } catch {
      if (!this.solicitudVigente(factura, contexto.usuarioId, contexto.empresaId, revision)) return;
      this.emitiendo.set(false);
      this.error.set('No se pudo conservar la identidad de la solicitud fiscal. No se envió una nueva emisión.');
    }
  }

  private resultadoValido(res: unknown): res is DocumentoFiscalEmisionResponse {
    if (!res || typeof res !== 'object') return false;
    const r = res as Partial<DocumentoFiscalEmisionResponse>;
    return typeof r.registroId === 'number' && Number.isSafeInteger(r.registroId) && r.registroId > 0
      && typeof r.estado === 'string' && ['Pendiente', 'Confirmado', 'Rechazado'].includes(r.estado)
      && typeof r.esTransitorio === 'boolean' && typeof r.idempotente === 'boolean'
      && typeof r.reintentoAceptado === 'boolean';
  }

  private async crearHashSnapshot(factura: Factura): Promise<string> {
    const snapshot = JSON.stringify({
      version: 1,
      facturaId: factura.id,
      numeroFactura: factura.numeroFactura,
      fechaEmision: factura.fechaEmision,
      estado: factura.estado,
      moneda: factura.moneda,
      empresaRTN: factura.empresaRTN ?? null,
      clienteIdentidadORTN: factura.clienteIdentidadORTN ?? null,
      subtotal: factura.subtotal,
      descuento: factura.descuento,
      impuesto: factura.impuesto,
      total: factura.total,
      detalles: factura.detalles.map((detalle) => ({
        productoId: detalle.productoId,
        productoVarianteId: detalle.productoVarianteId ?? null,
        cantidad: detalle.cantidad,
        precioUnitario: detalle.precioUnitario,
        descuento: detalle.descuento,
        impuesto: detalle.impuesto,
        totalLinea: detalle.totalLinea
      }))
    });

    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(snapshot));
      return `sha256:${Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
    } catch {
      let hash = 2166136261;
      for (let i = 0; i < snapshot.length; i += 1) {
        hash ^= snapshot.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`;
    }
  }

  private crearClaveIdempotencia(): string {
    try {
      return crypto.randomUUID();
    } catch {
      return `fiscal-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    }
  }
}
