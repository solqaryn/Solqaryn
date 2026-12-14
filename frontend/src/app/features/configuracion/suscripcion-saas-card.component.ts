import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, effect, inject, signal, untracked, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, finalize, forkJoin, map, of } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { LimiteSuscripcionSaaS, SuscripcionSaaS } from '../../core/models/suscripcion-saas.model';
import { SuscripcionSaaSService } from '../../services/suscripcion-saas.service';

interface ModuloSaaSUx {
  clave: string;
  nombre: string;
  descripcion: string;
  habilitado: boolean;
  motivo: number | string;
}

const MODULOS_SAAS: ReadonlyArray<Pick<ModuloSaaSUx, 'clave' | 'nombre' | 'descripcion'>> = [
  { clave: 'INVENTARIO', nombre: 'Inventario', descripcion: 'Existencias, almacenes y movimientos.' },
  { clave: 'VENTAS', nombre: 'Ventas', descripcion: 'Pedidos, facturación y cobros.' },
  { clave: 'COMPRAS', nombre: 'Compras', descripcion: 'Solicitudes, órdenes y recepciones.' },
  { clave: 'REPORTES', nombre: 'Reportes', descripcion: 'Indicadores y reportes operativos.' }
];

@Component({
  selector: 'app-suscripcion-saas-card',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule
  ],
  template: `
    <section class="card saas-card" aria-labelledby="saas-title">
      <div class="header-row">
        <div>
          <h2 id="saas-title">Plan y suscripción</h2>
          <p class="hint">Consulta el plan, los límites y la disponibilidad de módulos del tenant verificado.</p>
        </div>
        @if (empresaId() && puedeVer()) {
          <button mat-stroked-button type="button" (click)="cargar()" [disabled]="loading() || onboarding()">
            <mat-icon>refresh</mat-icon> Actualizar
          </button>
        }
      </div>

      @if (!empresaId()) {
        <div class="state warning" role="alert">
          <mat-icon>domain_disabled</mat-icon>
          <span>Selecciona una empresa autorizada para consultar su suscripción.</span>
        </div>
      } @else if (!puedeVer()) {
        <div class="state warning" role="alert"><mat-icon aria-hidden="true">lock</mat-icon><span>No tienes permiso vigente para consultar la suscripción de esta empresa.</span></div>
      } @else if (loading() || !contextoVisible()) {
        <div class="state" role="status" aria-live="polite">
          <mat-spinner diameter="32"></mat-spinner><span>Cargando plan y límites…</span>
        </div>
      } @else if (error()) {
        <div class="state error" role="alert">
          <mat-icon>error_outline</mat-icon><span>{{ error() }}</span>
          <button mat-button type="button" (click)="cargar()">Reintentar</button>
        </div>
      } @else if (suscripcion()) {
        <article class="subscription" aria-label="Suscripción actual">
          <div>
            <span class="eyebrow">Plan actual</span>
            <h3>{{ suscripcion()!.planNombre }}</h3>
            <p class="plan-code">{{ suscripcion()!.planCodigo }}</p>
          </div>
          <dl>
            <div><dt>Estado</dt><dd>{{ estadoLegible(suscripcion()!.estado) }}</dd></div>
            <div><dt>Inicio</dt><dd>{{ suscripcion()!.inicioUtc | date:'dd/MM/yyyy HH:mm' }}</dd></div>
            <div><dt>Fin</dt><dd>{{ suscripcion()!.finUtc ? (suscripcion()!.finUtc | date:'dd/MM/yyyy HH:mm') : 'Sin fecha definida' }}</dd></div>
          </dl>
        </article>

        <div class="modules-header">
          <div>
            <h3>Módulos del plan</h3>
            <p class="hint">El acceso se decide en el backend para este tenant. Los módulos no incluidos quedan deshabilitados.</p>
          </div>
        </div>

        @if (loadingModulos()) {
          <div class="state compact" role="status" aria-live="polite">
            <mat-spinner diameter="28"></mat-spinner><span>Verificando módulos del plan…</span>
          </div>
        } @else {
          <div class="modules-grid" aria-label="Disponibilidad de módulos">
            @for (modulo of modulos(); track modulo.clave) {
              <article class="module-tile" [class.disabled]="!modulo.habilitado">
                <div class="module-title">
                  <mat-icon>{{ modulo.habilitado ? 'verified' : 'lock' }}</mat-icon>
                  <div><strong>{{ modulo.nombre }}</strong><p>{{ modulo.descripcion }}</p></div>
                </div>
                <button mat-stroked-button type="button" [disabled]="!modulo.habilitado" [attr.aria-label]="mensajeModulo(modulo)">
                  {{ etiquetaModulo(modulo) }}
                </button>
                @if (!modulo.habilitado) {
                  <small role="status">{{ mensajeModulo(modulo) }}</small>
                }
              </article>
            }
          </div>
        }

        <div class="limits-header">
          <div><h3>Límites del plan</h3><p class="hint">{{ totalLimites() }} límite(s) configurado(s).</p></div>
          <form [formGroup]="filtroForm" (ngSubmit)="cargarLimites()" class="filter" aria-label="Filtrar límites">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Clave</mat-label>
              <input matInput formControlName="clave" maxlength="100" placeholder="USUARIOS" />
            </mat-form-field>
            <button mat-stroked-button type="submit" [disabled]="loadingLimites()">
              @if (loadingLimites()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon>search</mat-icon> }
              Filtrar
            </button>
          </form>
        </div>

        @if (loadingLimites()) {
          <div class="state compact" role="status" aria-live="polite"><mat-spinner diameter="28"></mat-spinner><span>Cargando límites…</span></div>
        } @else if (limites().length === 0) {
          <div class="state compact" role="status"><mat-icon>rule</mat-icon><span>No hay límites para el filtro indicado.</span></div>
        } @else {
          <div class="table-wrap">
            <table>
              <thead><tr><th>Función</th><th>Valor máximo</th></tr></thead>
              <tbody>
                @for (limite of limites(); track limite.clave) {
                  <tr><td><strong>{{ limite.clave }}</strong></td><td>{{ limite.valorMaximo ?? 'Sin límite' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      } @else {
        <div class="empty" role="status">
          <mat-icon>workspace_premium</mat-icon>
          <div><h3>Este tenant aún no tiene una suscripción</h3><p class="hint">Inicia el onboarding con el código de un plan activo.</p></div>
        </div>

        @if (puedeCrear()) {
          <form [formGroup]="onboardingForm" (ngSubmit)="iniciarOnboarding()" class="onboarding-form" aria-label="Onboarding de suscripción">
            <mat-form-field appearance="outline">
              <mat-label>Código del plan</mat-label>
              <input matInput formControlName="planCodigo" maxlength="80" autocomplete="off" />
              @if (onboardingForm.controls.planCodigo.hasError('required')) { <mat-error>El código del plan es obligatorio.</mat-error> }
              @if (onboardingForm.controls.planCodigo.hasError('whitespace')) { <mat-error>El código no puede contener sólo espacios.</mat-error> }
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Inicio</mat-label>
              <input matInput type="datetime-local" formControlName="inicioLocal" />
            </mat-form-field>
            <button mat-flat-button color="primary" type="submit" [disabled]="onboardingForm.invalid || onboarding()">
              @if (onboarding()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon>rocket_launch</mat-icon> }
              Iniciar suscripción
            </button>
          </form>
        } @else {
          <p class="readonly"><mat-icon>lock</mat-icon> Necesitas el permiso “Configuración: Crear” para iniciar una suscripción.</p>
        }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host{display:block;min-width:0}.saas-card{margin-top:1.25rem;padding:var(--space-5);min-width:0;max-width:100%;box-sizing:border-box;color:var(--color-text);background:var(--color-surface)}.saas-card h2,.saas-card h3{color:var(--color-heading)}.saas-card button:focus-visible{outline:2px solid currentColor;outline-offset:3px}.header-row>div,.limits-header>div,.modules-header>div,.subscription>div,.module-title>div,.state>span,.empty>div,.readonly{min-width:0;overflow-wrap:anywhere}.state>mat-icon,.empty>mat-icon,.module-title>mat-icon{flex-shrink:0}.header-row,.limits-header,.modules-header,.filter,.state,.empty,.onboarding-form,.readonly{display:flex;align-items:center;gap:var(--space-3)}.header-row,.limits-header,.modules-header{justify-content:space-between;flex-wrap:wrap}h2,h3,p{margin-top:0}.hint{margin:.25rem 0;color:var(--color-text-muted)}.state{min-height:120px;justify-content:center;text-align:center}.state.compact{min-height:80px}.state.error{color:var(--color-danger-text);flex-wrap:wrap}.warning{color:var(--color-text)}.subscription{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:1.25rem;margin:1rem 0;padding:1rem;border:1px solid var(--color-border);border-radius:var(--radius-md)}.eyebrow{font-size:var(--font-size-xs);text-transform:uppercase;letter-spacing:.08em;color:var(--color-text-muted)}.plan-code{font-family:monospace;margin:0}.subscription dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-3);margin:0}.subscription dl div{padding:.65rem;background:var(--color-bg);border-radius:var(--radius-sm)}.subscription dt{font-size:var(--font-size-xs);color:var(--color-text-muted)}.subscription dd{margin:.25rem 0 0;font-weight:600;overflow-wrap:anywhere}.modules-header,.limits-header{margin-top:1.25rem}.modules-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:var(--space-3)}.module-tile{padding:.9rem;border:1px solid var(--color-border);border-radius:var(--radius-md);display:grid;gap:.7rem}.module-tile.disabled{background:var(--color-bg);border-style:dashed}.module-title{display:flex;align-items:flex-start;gap:.6rem}.module-title p{margin:.2rem 0 0;font-size:var(--font-size-sm);color:var(--color-text-muted)}.module-tile small{line-height:1.35}.filter{flex-wrap:wrap}.filter mat-form-field{width:min(240px,100%)}.table-wrap{overflow-x:auto;max-width:100%;min-width:0}table{width:100%;border-collapse:collapse;min-width:420px}th,td{padding:var(--space-3);border-bottom:1px solid var(--color-border);text-align:left}.empty{justify-content:center;padding:1.25rem;text-align:left}.empty>mat-icon{font-size:2rem;width:2rem;height:2rem}.onboarding-form{align-items:flex-start;flex-wrap:wrap;justify-content:center}.onboarding-form mat-form-field{width:min(280px,100%)}.onboarding-form button{min-height:56px}.readonly{width:fit-content;margin:1rem auto;padding:var(--space-3) 1rem;border:1px solid var(--color-border);border-radius:var(--radius-sm)}@media(max-width:760px){.subscription{grid-template-columns:1fr}.subscription dl{grid-template-columns:1fr}.header-row>button,.filter,.filter mat-form-field,.filter button,.onboarding-form,.onboarding-form mat-form-field,.onboarding-form button{width:100%}.limits-header{align-items:stretch}}
  `]
})
export class SuscripcionSaaSCardComponent implements OnInit {
  private readonly service = inject(SuscripcionSaaSService);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private observedContext: TenantContextoVerificado | null = null;
  private observedRead = false;
  private readonly loadedContext = signal<TenantContextoVerificado | null>(null);
  private limitsGeneration = 0;
  private modulesGeneration = 0;
  private mutationGeneration = 0;
  private pendingContext: TenantContextoVerificado | null = null;
  private initialized = false;
  private loadGeneration = 0;
  private pendingKey: string | null = null;
  private pendingPayload: string | null = null;

  readonly empresaId = this.tenant.empresaIdVerificada;
  readonly suscripcion = signal<SuscripcionSaaS | null>(null);
  readonly limites = signal<LimiteSuscripcionSaaS[]>([]);
  readonly modulos = signal<ModuloSaaSUx[]>([]);
  readonly totalLimites = signal(0);
  readonly loading = signal(true);
  readonly loadingLimites = signal(false);
  readonly loadingModulos = signal(false);
  readonly onboarding = signal(false);
  readonly error = signal<string | null>(null);
  readonly puedeVer = () => this.permisos.puede('Configuracion', 'Ver');
  readonly puedeCrear = () => this.puedeVer() && this.permisos.puedeOnboardingSaas();
  readonly contextoVisible = () => this.loadedContext() !== null && this.loadedContext() === this.tenant.contextoParaPermisos();

  readonly filtroForm = this.fb.group({ clave: [''] });
  readonly onboardingForm = this.fb.group({
    planCodigo: ['', [Validators.required, Validators.maxLength(80), this.noWhitespaceValidator]],
    inicioLocal: [this.ahoraLocal(), Validators.required]
  });

  private readonly tenantWatcher = effect(() => {
    const contexto = this.tenant.contextoVerificado();
    const lectura = this.puedeVer();
    if (this.initialized && (contexto !== this.observedContext || lectura !== this.observedRead)) {
      untracked(() => this.cargar());
    }
  });

  ngOnInit(): void {
    this.initialized = true;
    this.cargar();
  }

  private vigente(contexto: TenantContextoVerificado, generation: number): boolean {
    return generation === this.loadGeneration && this.tenant.contextoParaPermisos() === contexto && this.puedeVer();
  }

  cargar(): void {
    const contexto = this.tenant.contextoParaPermisos();
    const lectura = this.puedeVer();
    if (this.onboarding() && contexto === this.observedContext && lectura) return;
    this.observedContext = this.tenant.contextoVerificado();
    this.observedRead = lectura;
    const generation = ++this.loadGeneration;
    ++this.limitsGeneration;
    ++this.modulesGeneration;
    ++this.mutationGeneration;
    this.loadedContext.set(contexto);
    this.loadingLimites.set(false);
    this.loadingModulos.set(false);
    this.onboarding.set(false);
    if (contexto !== this.pendingContext) {
      this.pendingKey = this.pendingPayload = null;
      this.pendingContext = contexto;
    }
    this.error.set(null);
    this.suscripcion.set(null);
    this.limites.set([]);
    this.modulos.set([]);
    this.totalLimites.set(0);

    if (!contexto || !lectura) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.service.obtenerActual(contexto.empresaId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.vigente(contexto, generation)) this.loading.set(false);
      })
    ).subscribe({
      next: res => {
        if (!this.vigente(contexto, generation)) return;
        if (res.success !== true || !res.data || !Number.isSafeInteger(res.data.id) || res.data.id <= 0) {
          this.error.set('El servidor no confirmó una suscripción válida. Reintenta la consulta.');
          return;
        }
        this.suscripcion.set(res.data);
        this.cargarLimites();
        this.cargarModulos();
      },
      error: (err: HttpErrorResponse) => {
        if (!this.vigente(contexto, generation)) return;
        // A missing plan or a generic 404 is not evidence of an empty tenant.
        if (err.status === 404 && typeof err.error?.detail === 'string' &&
            err.error.detail.startsWith('SAAS_SUSCRIPCION_NO_ENCONTRADA:')) return;
        this.error.set(this.mensajeError(err, 'No se pudo cargar la suscripción del tenant.'));
      }
    });
  }

  cargarModulos(): void {
    const contexto = this.tenant.contextoParaPermisos();
    const generation = this.loadGeneration;
    const suscripcionId = this.suscripcion()?.id;
    if (!contexto || !suscripcionId || !this.contextoVisible() || !this.puedeVer()) return;
    const request = ++this.modulesGeneration;
    const vigente = () => request === this.modulesGeneration && this.vigente(contexto, generation) &&
      suscripcionId === this.suscripcion()?.id;
    this.loadingModulos.set(true);
    this.modulos.set([]);
    const consultas = MODULOS_SAAS.map(def =>
      this.service.obtenerEntitlementModulo(contexto.empresaId, def.clave).pipe(
        map(res => ({ ...def, habilitado: res.success === true && res.data?.habilitado === true,
          motivo: res.success === true && res.data && typeof res.data.habilitado === 'boolean' ? res.data.motivo ?? 'NO_DISPONIBLE' : 'NO_DISPONIBLE' })),
        catchError(() => of({ ...def, habilitado: false, motivo: 'NO_DISPONIBLE' as const }))
      )
    );
    forkJoin(consultas).pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (vigente()) this.loadingModulos.set(false); })
    ).subscribe(resultados => { if (vigente()) this.modulos.set(resultados); });
  }

  cargarLimites(): void {
    const contexto = this.tenant.contextoParaPermisos();
    const generation = this.loadGeneration;
    const expectedSubscriptionId = this.suscripcion()?.id;
    if (!contexto || !expectedSubscriptionId || !this.contextoVisible() || !this.puedeVer()) return;
    const request = ++this.limitsGeneration;
    const vigente = () => request === this.limitsGeneration && this.vigente(contexto, generation) &&
      expectedSubscriptionId === this.suscripcion()?.id;
    this.loadingLimites.set(true);
    this.error.set(null);
    this.limites.set([]);
    this.totalLimites.set(0);
    this.service.obtenerLimites(contexto.empresaId, this.filtroForm.controls.clave.value ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (vigente()) this.loadingLimites.set(false);
      }))
      .subscribe({
        next: res => {
          if (!vigente()) return;
          if (res.success !== true || !Array.isArray(res.data?.items) || !Number.isSafeInteger(res.data.total)) {
            this.error.set('El servidor no confirmó los límites del plan. Reintenta la consulta.');
            return;
          }
          this.limites.set(res.data.items);
          this.totalLimites.set(res.data.total);
        },
        error: (err: HttpErrorResponse) => {
          if (!vigente()) return;
          this.error.set(this.mensajeError(err, 'No se pudieron cargar los límites del plan.'));
        }
      });
  }

  iniciarOnboarding(): void {
    const contexto = this.tenant.contextoParaPermisos();
    const generation = this.loadGeneration;
    const planCodigo = this.onboardingForm.controls.planCodigo.value?.trim().toUpperCase() ?? '';
    const inicioLocal = this.onboardingForm.controls.inicioLocal.value;
    if (!contexto || !this.contextoVisible() || !this.puedeCrear() || this.onboarding() ||
        this.loading() || this.error() || this.suscripcion() || !planCodigo || !inicioLocal || this.onboardingForm.invalid) {
      this.onboardingForm.markAllAsTouched();
      return;
    }
    const inicio = new Date(inicioLocal);
    if (!Number.isFinite(inicio.getTime())) {
      this.error.set('La fecha de inicio no es válida.');
      return;
    }
    const request = { planCodigo, inicioUtc: inicio.toISOString() };
    const payload = JSON.stringify(request);
    if (contexto !== this.pendingContext || payload !== this.pendingPayload || !this.pendingKey) {
      this.pendingContext = contexto;
      this.pendingPayload = payload;
      this.pendingKey = this.nuevaIdempotencyKey();
    }
    const mutation = ++this.mutationGeneration;
    const vigente = () => mutation === this.mutationGeneration && this.vigente(contexto, generation);
    this.onboarding.set(true);
    this.error.set(null);
    this.service.onboarding(contexto.empresaId, request, this.pendingKey).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (vigente()) this.onboarding.set(false); })
    ).subscribe({
      next: res => {
        if (!vigente()) return;
        if (!this.puedeCrear()) {
          // The mutation may have committed before Create was revoked. Only a
          // fresh authorized read may establish the visible subscription.
          this.onboarding.set(false);
          this.cargar();
          return;
        }
        if (res.success !== true || !res.data || !Number.isSafeInteger(res.data.id) || res.data.id <= 0) {
          this.error.set('El servidor no confirmó el alta. Actualiza la consulta antes de reintentar.');
          return;
        }
        this.pendingKey = this.pendingPayload = null;
        this.suscripcion.set(res.data);
        this.snackBar.open('Suscripción iniciada correctamente.', 'Cerrar', { duration: 4000 });
        this.cargarLimites();
        this.cargarModulos();
      },
      error: (err: HttpErrorResponse) => {
        if (!vigente()) return;
        if (!this.puedeCrear()) {
          // An ambiguous response may follow a committed onboarding. Do not
          // infer the outcome from the mutation once Create was revoked.
          // Read with current authorization and retain the retry key.
          this.onboarding.set(false);
          this.cargar();
          return;
        }
        this.error.set(this.mensajeError(err, 'No se pudo iniciar la suscripción. Puedes reintentar de forma segura.'));
      }
    });
  }

  estadoLegible(estado: number | string): string {
    switch (String(estado).trim().toLowerCase()) {
      case '1':
      case 'activa': return 'Activa';
      case '2':
      case 'suspendida': return 'Suspendida';
      case '3':
      case 'cancelada': return 'Cancelada';
      case '4':
      case 'expirada': return 'Expirada';
      default: return 'Estado no reconocido';
    }
  }

  etiquetaModulo(modulo: ModuloSaaSUx): string {
    if (modulo.habilitado) return 'Incluido';
    return String(modulo.motivo).toUpperCase() === 'NO_DISPONIBLE' ? 'No disponible' : 'No incluido';
  }

  mensajeModulo(modulo: ModuloSaaSUx): string {
    if (modulo.habilitado) return `${modulo.nombre} está incluido en el plan actual.`;
    if (String(modulo.motivo).toUpperCase() === 'NO_DISPONIBLE') {
      return `${modulo.nombre} no pudo validarse y permanece deshabilitado de forma segura.`;
    }
    return `${modulo.nombre} no está incluido en el plan actual.`;
  }

  private nuevaIdempotencyKey(): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    return uuid ? `saas-ui-${uuid}` : `saas-ui-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  private ahoraLocal(): string {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  }

  private mensajeError(err: HttpErrorResponse, fallback: string): string {
    if (err.status === 401) return 'La sesión ya no es válida. Vuelve a iniciar sesión.';
    if (err.status === 403) return 'No tienes permiso vigente para realizar esta consulta u operación.';
    if (err.status === 404) return 'No se pudo localizar el recurso asociado. Actualiza la consulta o contacta a soporte.';
    if (err.status === 429) return 'Se alcanzó el límite de solicitudes. Espera un momento y vuelve a intentarlo.';
    if (err.status >= 500 || err.status === 0) return fallback;
    return fallback;
  }

  private noWhitespaceValidator(control: { value: unknown }): null | { whitespace: true } {
    return typeof control.value === 'string' && control.value.length > 0 && control.value.trim().length === 0
      ? { whitespace: true }
      : null;
  }
}
