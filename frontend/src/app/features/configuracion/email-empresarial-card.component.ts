import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal, effect, untracked, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { defaultIfEmpty, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ApiResponse } from '../../core/models/api-response.model';

type ModoEnvio = 'directo' | 'plantilla';

interface EmailEmpresarialResultado {
  mensajeId: string;
  empresaId: number;
  destinatario: string;
  asunto: string | null;
  plantillaCodigo: string | null;
  plantillaVersion: number | null;
  estado: number | string;
  intentos: number;
  correlationId: string | null;
  providerMessageId: string | null;
  creadoEnUtc: string;
  disponibleDesdeUtc: string;
  entregadoEnUtc: string | null;
  rebotadoEnUtc: string | null;
}

interface PaginaEmailEmpresarial {
  items: EmailEmpresarialResultado[];
  pagina: number;
  tamano: number;
  total: number;
}

interface RegistrarEmailEmpresarialRequest {
  destinatario: string;
  asunto?: string;
  cuerpoHtml?: string;
  cuerpoTexto?: string;
  plantillaCodigo?: string;
  plantillaVersion?: number;
  variablesJson?: string;
  correlationId?: string;
}

interface ProblemDetailsLike {
  code?: string;
  detail?: string;
  title?: string;
}

interface EstadoOpcion {
  valor: number | null;
  etiqueta: string;
}

@Component({
  selector: 'app-email-empresarial-card',
  standalone: true,
  imports: [FechaRegionalPipe, MatIconModule, MatButtonModule, MatTooltipModule, CommonModule, FormsModule],
  template: `
    <section class="card email-card" aria-labelledby="email-empresarial-title">
      <div class="header-row">
        <div>
          <h2 id="email-empresarial-title">Correo empresarial</h2>
          <p class="subtitle">
            Registra envíos idempotentes y consulta la cola, reintentos, tracking y rebotes del tenant activo sin exponer secretos del proveedor.
          </p>
        </div>
        <button type="button" class="secondary-button" [disabled]="loading() || !puedeVer() || !empresaId()" (click)="cargar()" mat-icon-button [attr.aria-label]="loading() ? 'Actualizando…' : 'Actualizar cola'" [title]="loading() ? 'Actualizando…' : 'Actualizar cola'" [matTooltip]="loading() ? 'Actualizando…' : 'Actualizar cola'"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </div>

      @if (!empresaId()) {
        <div class="notice warning" role="status">Selecciona una empresa activa y verificada para administrar el correo empresarial.</div>
      } @else if (!puedeVer()) {
        <div class="notice warning" role="status">Necesitas “Configuración: Ver” para consultar el correo empresarial.</div>
      } @else {
        <div class="tenant-summary">
          <span>Tenant verificado</span>
          <strong>#{{ empresaId() }}</strong>
          <small>La API vuelve a comprobar la membresía server-side.</small>
        </div>

        <div class="layout-grid">
          <section class="panel" aria-labelledby="email-envio-title">
            <div class="panel-heading">
              <h3 id="email-envio-title">Nuevo envío</h3>
              <span class="idempotency" title="Se conserva durante reintentos fallidos">Idempotency-Key: {{ claveIdempotencia() }}</span>
            </div>

            @if (!puedeCrear()) {
              <div class="notice warning" role="status">Necesitas “Configuración: Crear” para registrar nuevos envíos.</div>
            }

            <div class="mode-switch" role="group" aria-label="Modo de envío">
              <button type="button" [class.active]="modo() === 'directo'" [disabled]="sending() || !puedeCrear()" (click)="cambiarModo('directo')">Contenido directo</button>
              <button type="button" [class.active]="modo() === 'plantilla'" [disabled]="sending() || !puedeCrear()" (click)="cambiarModo('plantilla')">Plantilla versionada</button>
            </div>

            <label>
              <span>Destinatario</span>
              <input type="email" [(ngModel)]="destinatario" [disabled]="sending() || !puedeCrear()" placeholder="cliente@empresa.com" autocomplete="off">
            </label>

            @if (modo() === 'directo') {
              <label>
                <span>Asunto</span>
                <input type="text" [(ngModel)]="asunto" [disabled]="sending() || !puedeCrear()" maxlength="998">
              </label>
              <label>
                <span>Contenido HTML</span>
                <textarea [(ngModel)]="cuerpoHtml" [disabled]="sending() || !puedeCrear()" rows="4" maxlength="65535"></textarea>
              </label>
              <label>
                <span>Contenido de texto <small>(opcional)</small></span>
                <textarea [(ngModel)]="cuerpoTexto" [disabled]="sending() || !puedeCrear()" rows="4" maxlength="65535"></textarea>
              </label>
            } @else {
              <div class="two-columns">
                <label>
                  <span>Código de plantilla</span>
                  <input type="text" [(ngModel)]="plantillaCodigo" [disabled]="sending() || !puedeCrear()" maxlength="120">
                </label>
                <label>
                  <span>Versión</span>
                  <input type="number" [(ngModel)]="plantillaVersion" [disabled]="sending() || !puedeCrear()" min="1" step="1">
                </label>
              </div>
              <label>
                <span>Variables JSON</span>
                <textarea [(ngModel)]="variablesJson" [disabled]="sending() || !puedeCrear()" rows="4" maxlength="65535" placeholder='{"cliente":"Ana"}'></textarea>
              </label>
            }

            <label>
              <span>Correlation ID <small>(opcional)</small></span>
              <input type="text" [(ngModel)]="correlationId" [disabled]="sending() || !puedeCrear()" maxlength="160">
            </label>

            <div class="actions">
              <button type="button" class="primary-button" [disabled]="sending() || !puedeCrear() || !envioValido()" (click)="registrar()" mat-icon-button [attr.aria-label]="sending() ? 'Registrando…' : 'Registrar en cola'" [title]="sending() ? 'Registrando…' : 'Registrar en cola'" [matTooltip]="sending() ? 'Registrando…' : 'Registrar en cola'"><mat-icon aria-hidden="true">{{ sending() ? 'hourglass_top' : 'send' }}</mat-icon></button>
              <button type="button" class="text-button" [disabled]="sending()" (click)="limpiarBorrador()" mat-icon-button aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">clear</mat-icon></button>
            </div>
            <p class="hint">Un error de red conserva la misma clave de idempotencia para que “Reintentar” no duplique el correo.</p>
          </section>

          <section class="panel" aria-labelledby="email-cola-title">
            <div class="panel-heading">
              <h3 id="email-cola-title">Cola y tracking</h3>
              <span>{{ total() }} registro(s)</span>
            </div>

            <div class="filters">
              <label>
                <span>Estado</span>
                <select [(ngModel)]="estadoFiltro" [disabled]="loading()" (change)="aplicarFiltros()">
                  @for (opcion of estados; track opcion.etiqueta) {
                    <option [ngValue]="opcion.valor">{{ opcion.etiqueta }}</option>
                  }
                </select>
              </label>
              <label>
                <span>Correlation ID</span>
                <input type="text" [(ngModel)]="correlationFiltro" [disabled]="loading()" maxlength="160" (keyup.enter)="aplicarFiltros()">
              </label>
              <button type="button" class="secondary-button" [disabled]="loading()" (click)="aplicarFiltros()" mat-icon-button aria-label="Aplicar filtros" title="Aplicar filtros" matTooltip="Aplicar filtros"><mat-icon aria-hidden="true">check</mat-icon></button>
            </div>

            @if (loading()) {
              <div class="notice" role="status" aria-live="polite">Consultando cola de correo empresarial…</div>
            } @else if (items().length === 0) {
              <div class="empty-state">No hay correos que coincidan con los filtros actuales.</div>
            } @else {
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Destinatario</th><th>Asunto / plantilla</th><th>Estado</th><th>Intentos</th><th>Correlation</th><th>Creado</th><th>Entrega / rebote</th></tr></thead>
                  <tbody>
                    @for (item of items(); track item.mensajeId) {
                      <tr>
                        <td><strong>{{ item.destinatario }}</strong><small>{{ item.mensajeId }}</small></td>
                        <td>{{ item.plantillaCodigo ? (item.plantillaCodigo + ' v' + item.plantillaVersion) : (item.asunto || 'Sin asunto') }}</td>
                        <td><span class="status-chip" [attr.data-state]="etiquetaEstado(item.estado)">{{ etiquetaEstado(item.estado) }}</span></td>
                        <td>{{ item.intentos }}</td>
                        <td>{{ item.correlationId || '—' }}</td>
                        <td>{{ item.creadoEnUtc | fechaRegional:'short' }}</td>
                        <td>
                          @if (item.entregadoEnUtc) { Entregado {{ item.entregadoEnUtc | fechaRegional:'short' }} }
                          @else if (item.rebotadoEnUtc) { Rebotado {{ item.rebotadoEnUtc | fechaRegional:'short' }} }
                          @else { Disponible {{ item.disponibleDesdeUtc | fechaRegional:'short' }} }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="pagination" aria-label="Paginación de correo empresarial">
                <button type="button" class="secondary-button" [disabled]="loading() || pagina() <= 1" (click)="irPagina(pagina() - 1)" mat-icon-button aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button>
                <span>Página {{ pagina() }} · {{ items().length }} de {{ total() }}</span>
                <button type="button" class="secondary-button" [disabled]="loading() || pagina() * tamano >= total()" (click)="irPagina(pagina() + 1)">Siguiente</button>
              </div>
            }
          </section>
        </div>

        @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
        @if (success()) { <div class="notice success" role="status">{{ success() }}</div> }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display:block; min-width:0; }
    .email-card { margin-top: 1rem; padding: 1.25rem; box-sizing:border-box; min-width:0; max-width:100%; }
    .header-row, .panel-heading, .actions, .pagination { display: flex; justify-content: space-between; align-items: center; gap: .75rem; flex-wrap: wrap; }
    h2, h3 { margin: 0; }
    .subtitle { margin: .35rem 0 0; color: var(--text-secondary, #5f6368); max-width: 80ch; }
    .tenant-summary { display: flex; gap: .75rem; align-items: baseline; flex-wrap: wrap; margin-top: 1rem; padding: .75rem 1rem; border: 1px solid rgba(0,0,0,.12); border-radius: .65rem; }
    .tenant-summary small { color: var(--text-secondary, #5f6368); }
    .layout-grid { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.6fr); gap: 1rem; margin-top: 1rem; }
    .panel { border: 1px solid rgba(0,0,0,.12); border-radius: .75rem; padding: 1rem; min-width: 0; }
    .idempotency { font: 600 .72rem/1.3 monospace; overflow-wrap: anywhere; color: var(--text-secondary, #5f6368); }
    label { display: grid; min-width:0; gap: .35rem; margin-top: .8rem; font-size: .88rem; font-weight: 600; }
    label small, .hint { color: var(--text-secondary, #5f6368); font-weight: 400; }
    input, textarea, select { width: 100%; box-sizing: border-box; border: 1px solid rgba(0,0,0,.22); border-radius: .5rem; padding: .65rem .7rem; font: inherit; background: var(--surface-color, #fff); color: inherit; }
    textarea { resize: vertical; }
    .two-columns, .filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; align-items: end; }
    .filters { grid-template-columns: repeat(auto-fit,minmax(min(100%,150px),1fr)); margin-top: .75rem; }
    .mode-switch { display: flex; gap: .4rem; margin-top: .85rem; }
    .mode-switch button, .secondary-button, .text-button, .primary-button { border-radius: .5rem; padding: .6rem .8rem; font: inherit; font-weight: 600; cursor: pointer; }
    .mode-switch button, .secondary-button { border: 1px solid rgba(0,0,0,.22); background: transparent; color: inherit; }
    .mode-switch button.active { border-color: var(--primary-color, #2563eb); color: var(--primary-color, #2563eb); }
    .primary-button { border: 0; background: var(--primary-color, #2563eb); color: #fff; }
    .text-button { border: 0; background: transparent; color: var(--primary-color, #2563eb); }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .notice, .empty-state { margin-top: 1rem; border-radius: .65rem; padding: .85rem 1rem; background: rgba(0,0,0,.04); }
    .notice.warning { border-left: 4px solid #b26a00; }
    .notice.error { border-left: 4px solid #b3261e; }
    .notice.success { border-left: 4px solid #137333; }
    .table-wrap { margin-top: .8rem; overflow-x: auto; min-width:0; max-width:100%; contain:inline-size; }
    table { width: 100%; min-width:560px; border-collapse: collapse; font-size: .84rem; }
    th, td { text-align: left; vertical-align: top; border-bottom: 1px solid rgba(0,0,0,.1); padding: .65rem .5rem; }
    td small { display: block; margin-top: .2rem; color: var(--text-secondary, #5f6368); max-width: 16rem; overflow-wrap: anywhere; }
    .status-chip { display: inline-block; border: 1px solid currentColor; border-radius: 999px; padding: .2rem .45rem; font-size: .72rem; font-weight: 700; white-space: nowrap; }
    .pagination { margin-top: .8rem; }
    @media (max-width: 960px) { .layout-grid { grid-template-columns: minmax(0,1fr); } }
    @media (max-width: 640px) { .header-row, .panel-heading { align-items: stretch; } .two-columns, .filters { grid-template-columns: minmax(0,1fr); } .mode-switch { display: grid; } }

    .email-card{margin:0;padding:clamp(12px,2vw,20px);width:100%;container-type:inline-size}
    .layout-grid{grid-template-columns:minmax(0,1fr);gap:.75rem}.panel{border-color:var(--color-border);padding:clamp(10px,2vw,16px)}
    .mode-switch{flex-wrap:wrap}.two-columns{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}
    @container(min-width:760px){.layout-grid{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr)}}
`]
})
export class EmailEmpresarialCardComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly alerts = inject(AppAlertService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly apiBase = `${environment.apiUrl}/email-empresarial/tenants`;

  readonly loading = signal(false);
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  private readonly itemsActuales = signal<EmailEmpresarialResultado[]>([]);
  private readonly totalActual = signal(0);
  private readonly contextoLeido = signal<TenantContextoVerificado | null>(null);
  readonly items = computed(() => this.contextoLeido() === this.contexto() && this.puedeVer() ? this.itemsActuales() : []);
  readonly total = computed(() => this.contextoLeido() === this.contexto() && this.puedeVer() ? this.totalActual() : 0);
  readonly pagina = signal(1);
  readonly tamano = 25;
  readonly modo = signal<ModoEnvio>('directo');
  readonly claveIdempotencia = signal(this.nuevaClaveIdempotencia());
  private readonly contexto = this.tenantContext.contextoVerificado;
  readonly empresaId = computed(() => this.contexto()?.empresaId ?? null);
  readonly puedeVer = computed(() => this.permisos.puede('Configuracion', 'Ver'));
  readonly puedeCrear = computed(() => this.permisos.puede('Configuracion', 'Crear'));
  private readonly destroyRef = inject(DestroyRef);
  private contextoActual = this.contexto();
  private permisoLectura = this.puedeVer();
  private permisoCreacion = this.puedeCrear();
  private generacion = 0;
  private revisionConsulta = 0;
  private payloadPendiente: string | null = null;
  private iniciado = false;

  constructor() {
    effect(() => {
      const contexto = this.contexto();
      const ver = this.puedeVer(), crear = this.puedeCrear();
      if (this.iniciado && (contexto !== this.contextoActual || ver !== this.permisoLectura || crear !== this.permisoCreacion)) {
        untracked(() => { this.sincronizarContexto(); if (this.empresaId() && this.puedeVer()) this.cargar(); });
      }
    });
  }

  readonly estados: EstadoOpcion[] = [
    { valor: null, etiqueta: 'Todos' },
    { valor: 0, etiqueta: 'Pendiente' },
    { valor: 1, etiqueta: 'Procesando' },
    { valor: 2, etiqueta: 'Reintento pendiente' },
    { valor: 3, etiqueta: 'Aceptado por proveedor' },
    { valor: 4, etiqueta: 'Entregado' },
    { valor: 5, etiqueta: 'Rebotado' },
    { valor: 6, etiqueta: 'Fallido final' }
  ];

  destinatario = '';
  asunto = '';
  cuerpoTexto = '';
  cuerpoHtml = '';
  plantillaCodigo = '';
  plantillaVersion = 1;
  variablesJson = '{}';
  correlationId = '';
  estadoFiltro: number | null = null;
  correlationFiltro = '';

  ngOnInit(): void {
    this.iniciado = true;
    this.sincronizarContexto();
    if (this.empresaId() && this.puedeVer()) this.cargar();
  }

  private sincronizarContexto(): void {
    const contexto = this.contexto(), ver = this.puedeVer(), crear = this.puedeCrear();
    if (contexto === this.contextoActual && ver === this.permisoLectura && crear === this.permisoCreacion) return;
    this.contextoActual = contexto; this.permisoLectura = ver; this.permisoCreacion = crear;
    ++this.generacion; ++this.revisionConsulta;
    this.loading.set(false); this.sending.set(false);
    this.contextoLeido.set(null); this.itemsActuales.set([]); this.totalActual.set(0); this.pagina.set(1);
    this.estadoFiltro = null; this.correlationFiltro = '';
    this.error.set(null); this.success.set(null);
    this.reiniciarBorrador();
  }

  private vigente(contexto: TenantContextoVerificado, generacion: number): boolean {
    return this.contexto() === contexto && this.generacion === generacion && this.puedeVer();
  }

  envioValido(): boolean {
    if (!this.destinatario.trim() || !this.destinatario.includes('@')) return false;
    if (this.modo() === 'plantilla') {
      return Boolean(this.plantillaCodigo.trim() && this.plantillaVersion > 0 && this.variablesJson.trim());
    }
    return Boolean(this.asunto.trim() && this.cuerpoHtml.trim());
  }

  cambiarModo(modo: ModoEnvio): void {
    this.sincronizarContexto();
    if (this.sending()) return;
    this.modo.set(modo);
    this.error.set(null);
  }

  async registrar(): Promise<void> {
    this.sincronizarContexto();
    const contexto = this.contexto();
    if (this.sending()) return;
    if (!contexto || !this.puedeVer() || !this.puedeCrear() || !this.envioValido()) {
      this.error.set('Verifica que estés en la empresa correcta, que tengas permiso y que el borrador sea válido.');
      return;
    }
    const generacion = this.generacion;
    const request = this.crearRequest();
    const payload = JSON.stringify(request);
    const pendiente=this.payloadPendiente,clave=this.claveIdempotencia();
    this.sending.set(true);
    const aceptado=await this.alerts.confirmar({titulo:'Confirmar registro de correo',mensaje:'Se registrará este correo para procesamiento de la empresa activa. Comprueba el destinatario y el contenido.',tipo:'advertencia',confirmarTexto:'Registrar correo',cancelarTexto:'Volver'}).catch(()=>false);
    if(this.destroyRef.destroyed||!this.vigente(contexto,generacion))return;
    if(aceptado!==true||!this.puedeCrear()||!this.envioValido()||JSON.stringify(this.crearRequest())!==payload||this.payloadPendiente!==pendiente||this.claveIdempotencia()!==clave){this.sending.set(false);return;}
    if (this.payloadPendiente !== null && this.payloadPendiente !== payload)
      this.claveIdempotencia.set(this.nuevaClaveIdempotencia());
    this.payloadPendiente = payload;
    const headers = new HttpHeaders({ 'Idempotency-Key': this.claveIdempotencia() });
    this.sending.set(true);
    this.error.set(null); this.success.set(null);

    this.http.post<ApiResponse<EmailEmpresarialResultado>>(
      `${this.apiBase}/${contexto.empresaId}`, request, { headers }
    ).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.contexto() === contexto && this.generacion === generacion) this.sending.set(false);
      })
    ).subscribe({
      next: (response) => {
        if (!this.vigente(contexto, generacion) || !this.puedeCrear()) return;
        const data = response?.data;
        if (response?.success !== true || !data || data.empresaId !== contexto.empresaId ||
            typeof data.mensajeId !== 'string' || !data.mensajeId.trim()) {
          this.error.set(response?.message || 'No se pudo acreditar el registro. Reintenta con la misma clave.');
          return;
        }
        this.success.set(`Correo ${data.mensajeId} registrado de forma durable.`);
        this.reiniciarBorrador();
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        if (this.vigente(contexto, generacion) && this.puedeCrear())
          this.error.set(this.detalleError(err, 'No se pudo registrar el correo. Puedes reintentar con la misma clave sin duplicarlo.'));
      }
    });
  }

  cargar(): void {
    this.sincronizarContexto();
    const contexto = this.contexto();
    const revision = ++this.revisionConsulta;
    if (!contexto || !this.puedeVer()) {
      this.contextoLeido.set(null); this.itemsActuales.set([]); this.totalActual.set(0); this.loading.set(false);
      return;
    }
    const generacion = this.generacion;
    const pagina = this.pagina();
    let params = new HttpParams().set('pagina', String(pagina)).set('tamano', String(this.tamano));
    if (this.estadoFiltro !== null) params = params.set('estado', String(this.estadoFiltro));
    if (this.correlationFiltro.trim()) params = params.set('correlationId', this.correlationFiltro.trim());
    const vigente = () => revision === this.revisionConsulta && this.vigente(contexto, generacion);
    const limpiar = () => { this.contextoLeido.set(null); this.itemsActuales.set([]); this.totalActual.set(0); };

    this.loading.set(true);
    this.error.set(null);
    limpiar();
    this.http.get<ApiResponse<PaginaEmailEmpresarial>>(`${this.apiBase}/${contexto.empresaId}`, { params })
      .pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
        finalize(() => { if (vigente()) this.loading.set(false); }))
      .subscribe({
        next: (response) => {
          if (!vigente()) return;
          const data = response?.data;
          if (response?.success !== true || !data || !Array.isArray(data.items) ||
              data.pagina !== pagina || data.tamano !== this.tamano ||
              !Number.isSafeInteger(data.total) || data.total < 0 || data.items.length > this.tamano ||
              !data.items.every(item => !!item && item.empresaId === contexto.empresaId && typeof item.mensajeId === 'string' && !!item.mensajeId)) {
            limpiar(); this.error.set(response?.message || 'No se pudo verificar la cola de correo empresarial.'); return;
          }
          this.itemsActuales.set(data.items); this.totalActual.set(data.total); this.pagina.set(data.pagina);
          this.contextoLeido.set(contexto);
        },
        error: (err: HttpErrorResponse) => {
          if (!vigente()) return;
          limpiar(); this.error.set(this.detalleError(err, 'No se pudo consultar la cola de correo empresarial.'));
        }
      });
  }

  aplicarFiltros(): void {
    this.pagina.set(1);
    this.cargar();
  }

  irPagina(pagina: number): void {
    if (pagina < 1) return;
    this.pagina.set(pagina);
    this.cargar();
  }

  limpiarBorrador(): void {
    this.sincronizarContexto();
    if (!this.sending()) this.reiniciarBorrador();
  }

  private reiniciarBorrador(): void {
    this.payloadPendiente = null;
    this.destinatario = '';
    this.asunto = '';
    this.cuerpoTexto = '';
    this.cuerpoHtml = '';
    this.plantillaCodigo = '';
    this.plantillaVersion = 1;
    this.variablesJson = '{}';
    this.correlationId = '';
    this.modo.set('directo');
    this.claveIdempotencia.set(this.nuevaClaveIdempotencia());
  }

  etiquetaEstado(estado: number | string): string {
    const numerico = typeof estado === 'number' ? estado : Number(estado);
    return this.estados.find(opcion => opcion.valor === numerico)?.etiqueta ?? String(estado);
  }

  private crearRequest(): RegistrarEmailEmpresarialRequest {
    const correlationId = this.correlationId.trim() || undefined;
    if (this.modo() === 'plantilla') {
      return {
        destinatario: this.destinatario.trim(),
        plantillaCodigo: this.plantillaCodigo.trim(),
        plantillaVersion: this.plantillaVersion,
        variablesJson: this.variablesJson.trim(),
        correlationId
      };
    }

    return {
      destinatario: this.destinatario.trim(),
      asunto: this.asunto.trim(),
      cuerpoHtml: this.cuerpoHtml.trim(),
      cuerpoTexto: this.cuerpoTexto.trim() || undefined,
      correlationId
    };
  }

  private nuevaClaveIdempotencia(): string {
    return globalThis.crypto?.randomUUID?.() ?? `solqaryn-email-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  private detalleError(error: HttpErrorResponse, fallback: string): string {
    const problem = error.error as ProblemDetailsLike | null;
    if (error.status === 403) {
      if (problem?.code === 'EMAIL_TENANT_CONTEXT_MISMATCH') return 'La empresa activa no coincide con la de la solicitud.';
      if (problem?.code === 'EMAIL_TENANT_FORBIDDEN') return 'No tienes acceso a la empresa solicitada.';
    }
    return problem?.detail || problem?.title || fallback;
  }
}
