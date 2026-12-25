import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, DestroyRef, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, finalize, forkJoin, map, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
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
          <p class="hint">Consulta el plan, los límites y los módulos disponibles para la empresa activa.</p>
        </div>
        @if (empresaId()) {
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
        <div class="state warning" role="alert"><mat-icon>lock</mat-icon><span>No tienes permiso para consultar la suscripción.</span></div>
      } @else if (loading() || (!contextoCargado() && !error())) {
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
            <p class="hint">Los módulos que no están incluidos en el plan de esta empresa permanecen deshabilitados.</p>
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
                  {{ modulo.habilitado ? 'Incluido' : 'No incluido' }}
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
          <div><h3>Esta empresa aún no tiene una suscripción</h3><p class="hint">Introduce el código de un plan activo para registrar la suscripción.</p></div>
        </div>

        @if (puedeCrear()) {
          <form [formGroup]="onboardingForm" (ngSubmit)="iniciarOnboarding()" class="onboarding-form" aria-label="Registro de suscripción">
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
    :host{display:block;min-width:0}.saas-card{margin-top:1.25rem;padding:1.25rem;box-sizing:border-box;min-width:0;max-width:100%}.empty>div,.state>span{min-width:0;overflow-wrap:anywhere}.empty>mat-icon{flex-shrink:0}.header-row,.limits-header,.modules-header,.filter,.state,.empty,.onboarding-form,.readonly{display:flex;align-items:center;gap:.75rem}.header-row,.limits-header,.modules-header{justify-content:space-between;flex-wrap:wrap}h2,h3,p{margin-top:0}.hint{margin:.25rem 0;opacity:.75}.state{min-height:120px;justify-content:center;text-align:center}.state.compact{min-height:80px}.state.error{color:var(--color-error,#b3261e);flex-wrap:wrap}.warning{color:#8a4b00}.subscription{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:1.25rem;margin:1rem 0;padding:1rem;border:1px solid rgba(0,0,0,.12);border-radius:10px}.eyebrow{font-size:.75rem;text-transform:uppercase;letter-spacing:.08em;opacity:.7}.plan-code{font-family:monospace;margin:0;overflow-wrap:anywhere}.subscription dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem;margin:0}.subscription dl div{padding:.65rem;background:rgba(0,0,0,.035);border-radius:8px}.subscription dt{font-size:.75rem;opacity:.7}.subscription dd{margin:.25rem 0 0;font-weight:600}.modules-header,.limits-header{margin-top:1.25rem}.modules-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:.75rem}.module-tile{padding:.9rem;border:1px solid rgba(0,0,0,.14);border-radius:10px;display:grid;gap:.7rem}.module-tile.disabled{background:rgba(0,0,0,.035);opacity:.78}.module-title{display:flex;align-items:flex-start;gap:.6rem}.module-title p{margin:.2rem 0 0;font-size:.85rem;opacity:.75}.module-tile small{line-height:1.35}.filter{flex-wrap:wrap}.filter mat-form-field{width:min(240px,100%)}.table-wrap{position:relative;overflow-x:auto;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse;min-width:420px}th,td{padding:.75rem;border-bottom:1px solid rgba(0,0,0,.12);text-align:left}.empty{justify-content:center;padding:1.25rem;text-align:left}.empty>mat-icon{font-size:2rem;width:2rem;height:2rem}.onboarding-form{align-items:flex-start;flex-wrap:wrap;justify-content:center}.onboarding-form mat-form-field{width:min(280px,100%)}.onboarding-form button{min-height:56px}.readonly{width:fit-content;margin:1rem auto;padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}@media(max-width:760px){.subscription{grid-template-columns:1fr}.subscription dl{grid-template-columns:1fr}.header-row>button,.filter,.filter mat-form-field,.filter button,.onboarding-form,.onboarding-form mat-form-field,.onboarding-form button{width:100%}.limits-header{align-items:stretch}}
  `]
})
export class SuscripcionSaaSCardComponent implements OnInit {
  private readonly service = inject(SuscripcionSaaSService);
  private readonly alerts=inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private initialized = false;
  private loadGeneration = 0;
  private limitGeneration = 0;
  private moduleGeneration = 0;
  private pendingKey: string | null = null;
  private pendingPayload: string | null = null;
  private readonly solicitado = signal<TenantContextoVerificado | null>(null);
  private readonly aplicado = signal<TenantContextoVerificado | null>(null);
  private readonly actual = signal<SuscripcionSaaS | null>(null);
  private readonly limitesActuales = signal<LimiteSuscripcionSaaS[]>([]);
  private readonly modulosActuales = signal<ModuloSaaSUx[]>([]);
  private readonly totalActual = signal(0);
  private readonly errorActual = signal<string | null>(null);
  private readonly loadingActual = signal(false);
  private readonly loadingLimitesActual = signal(false);
  private readonly loadingModulosActual = signal(false);

  readonly empresaId = this.tenant.empresaIdVerificada;
  readonly puedeVer = computed(() => this.permisos.puede('Configuracion', 'Ver'));
  readonly puedeCrear = computed(() => this.permisos.puede('Configuracion', 'Crear'));
  private readonly contexto = computed(() => this.puedeVer() ? this.tenant.contextoVerificado() : null);
  readonly contextoCargado = computed(() => !!this.contexto() && this.contexto() === this.aplicado());
  readonly suscripcion = computed(() => this.contextoCargado() ? this.actual() : null);
  readonly limites = computed(() => this.contextoCargado() ? this.limitesActuales() : []);
  readonly modulos = computed(() => this.contextoCargado() ? this.modulosActuales() : []);
  readonly totalLimites = computed(() => this.contextoCargado() ? this.totalActual() : 0);
  readonly loading = computed(() => !!this.contexto() && this.contexto() === this.solicitado() && this.loadingActual());
  readonly loadingLimites = computed(() => this.contextoCargado() && this.loadingLimitesActual());
  readonly loadingModulos = computed(() => this.contextoCargado() && this.loadingModulosActual());
  readonly onboarding = signal(false);
  readonly error = computed(() => this.contexto() === this.solicitado() ? this.errorActual() : null);

  readonly filtroForm = this.fb.group({ clave: [''] });
  readonly onboardingForm = this.fb.group({
    planCodigo: ['', [Validators.required, Validators.maxLength(80), this.noWhitespaceValidator]],
    inicioLocal: [this.ahoraLocal(), Validators.required]
  });

  private readonly tenantWatcher = effect(() => {
    const contexto = this.contexto();
    if (this.initialized && contexto !== this.solicitado()) untracked(() => this.cargar());
  });

  ngOnInit(): void {
    this.initialized = true;
    this.cargar();
  }

  private vigente(contexto: TenantContextoVerificado, generation: number): boolean {
    return generation === this.loadGeneration && contexto === this.contexto();
  }

  cargar(): void {
    const contexto = this.contexto();
    const anterior = this.solicitado();
    if (this.onboarding() && contexto && contexto === anterior) return;
    const generation = ++this.loadGeneration;
    ++this.limitGeneration;
    ++this.moduleGeneration;
    this.solicitado.set(contexto);
    this.aplicado.set(null);
    this.errorActual.set(null);
    this.actual.set(null);
    this.limitesActuales.set([]);
    this.modulosActuales.set([]);
    this.totalActual.set(0);
    this.loadingLimitesActual.set(false);
    this.loadingModulosActual.set(false);
    this.loadingActual.set(!!contexto);
    if (contexto !== anterior) {
      this.filtroForm.reset({ clave: '' });
      this.onboardingForm.reset({ planCodigo: '', inicioLocal: this.ahoraLocal() });
    }
    if (!contexto) return;
    const fallo = 'No se pudo cargar la suscripción de la empresa.';
    this.service.obtenerActual(contexto.empresaId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (!this.vigente(contexto, generation)) return;
        this.loadingActual.set(false);
        if (!this.contextoCargado() && !this.errorActual()) this.errorActual.set(fallo);
      })
    ).subscribe({
      next: res => {
        if (!this.vigente(contexto, generation)) return;
        if (res?.success !== true || !this.suscripcionValida(res.data)) {
          this.errorActual.set(fallo);
          return;
        }
        this.actual.set(res.data);
        this.aplicado.set(contexto);
        this.cargarLimites();
        this.cargarModulos();
      },
      error: (err: HttpErrorResponse) => {
        if (!this.vigente(contexto, generation)) return;
        if (err.status === 404) {
          this.aplicado.set(contexto);
          return;
        }
        this.errorActual.set(this.mensajeError(err, fallo));
      }
    });
  }

  cargarModulos(): void {
    const contexto = this.contexto();
    const suscripcion = this.suscripcion();
    if (!contexto || !suscripcion) return;
    const generation = this.loadGeneration;
    const revision = ++this.moduleGeneration;
    const vigente = () => this.vigente(contexto, generation) && revision === this.moduleGeneration &&
      this.suscripcion() === suscripcion;
    this.modulosActuales.set([]);
    this.loadingModulosActual.set(true);
    const consultas = MODULOS_SAAS.map(def => {
      const noDisponible = { ...def, habilitado: false, motivo: 'NO_DISPONIBLE' as const };
      return this.service.obtenerEntitlementModulo(contexto.empresaId, def.clave).pipe(
        map(res => res?.success === true && res.data?.moduloClave === def.clave &&
          typeof res.data.habilitado === 'boolean' &&
          (typeof res.data.motivo === 'string' || typeof res.data.motivo === 'number')
          ? { ...def, habilitado: res.data.habilitado, motivo: res.data.motivo } : noDisponible),
        catchError(() => of(noDisponible))
      );
    });
    forkJoin(consultas).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (vigente()) {
        this.loadingModulosActual.set(false);
        if (!this.modulosActuales().length)
          this.modulosActuales.set(MODULOS_SAAS.map(def => ({ ...def, habilitado: false, motivo: 'NO_DISPONIBLE' })));
      }
    })).subscribe(resultados => {
      if (vigente()) this.modulosActuales.set(resultados);
    });
  }

  cargarLimites(): void {
    const contexto = this.contexto();
    const suscripcion = this.suscripcion();
    if (!contexto || !suscripcion) return;
    const generation = this.loadGeneration;
    const revision = ++this.limitGeneration;
    const vigente = () => this.vigente(contexto, generation) && revision === this.limitGeneration &&
      this.suscripcion() === suscripcion;
    this.loadingLimitesActual.set(true);
    this.limitesActuales.set([]);
    this.totalActual.set(0);
    this.errorActual.set(null);
    const fallback = 'No se pudieron cargar los límites del plan.';
    let recibida = false;
    this.service.obtenerLimites(contexto.empresaId, this.filtroForm.controls.clave.value ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (!vigente()) return;
        this.loadingLimitesActual.set(false);
        if (!recibida) this.errorActual.set(fallback);
      }))
      .subscribe({
        next: res => {
          recibida = true;
          if (!vigente()) return;
          const page = res?.data;
          if (res?.success !== true || !page || !Array.isArray(page.items) ||
              !Number.isSafeInteger(page.total) || page.total < page.items.length ||
              !page.items.every(x => x && typeof x.clave === 'string' &&
                (x.valorMaximo == null || Number.isFinite(x.valorMaximo)))) {
            this.errorActual.set(fallback);
            return;
          }
          this.limitesActuales.set(page.items);
          this.totalActual.set(page.total);
        },
        error: err => {
          recibida = true;
          if (vigente()) this.errorActual.set(this.mensajeError(err, fallback));
        }
      });
  }

  async iniciarOnboarding(): Promise<void> {
    const contexto = this.contexto();
    const planCodigo = this.onboardingForm.controls.planCodigo.value?.trim().toUpperCase() ?? '';
    const inicioLocal = this.onboardingForm.controls.inicioLocal.value;
    if (!contexto || !this.contextoCargado() || this.suscripcion() || this.loading() ||
        this.error() || this.onboarding() || !this.puedeCrear() || !planCodigo ||
        !inicioLocal || this.onboardingForm.invalid) {
      this.onboardingForm.markAllAsTouched();
      return;
    }
    const inicio = new Date(inicioLocal);
    if (!Number.isFinite(inicio.getTime())) {
      this.onboardingForm.controls.inicioLocal.setErrors({ fecha: true });
      return;
    }
    const request = { planCodigo, inicioUtc: inicio.toISOString() };
    const generation=this.loadGeneration,formulario=JSON.stringify(this.onboardingForm.getRawValue()),pendiente=this.pendingPayload,claveAnterior=this.pendingKey;
    this.onboarding.set(true);
    const aceptado=await this.alerts.confirmar({titulo:'Confirmar inicio de suscripción',mensaje:'Se registrará la suscripción del plan seleccionado para la empresa activa. No se efectuará un cobro externo.',tipo:'advertencia',confirmarTexto:'Iniciar suscripción',cancelarTexto:'Volver'}).catch(()=>false);
    if(this.destroyRef.destroyed||!this.vigente(contexto,generation))return;
    if(aceptado!==true||!this.contextoCargado()||this.suscripcion()||this.loading()||this.error()||!this.puedeCrear()||this.onboardingForm.invalid||JSON.stringify(this.onboardingForm.getRawValue())!==formulario||this.pendingPayload!==pendiente||this.pendingKey!==claveAnterior){this.onboarding.set(false);return;}
    // Reuse a retry key only for the same authenticated user, tenant and payload.
    const payload = JSON.stringify([contexto.empresaId, contexto.usuarioId, request]);
    if (payload !== this.pendingPayload || !this.pendingKey) {
      this.pendingPayload = payload;
      this.pendingKey = this.nuevaIdempotencyKey();
    }
    const key = this.pendingKey;
    if (!key) {this.onboarding.set(false);return;}
    const fallback = 'No se pudo iniciar la suscripción. Puedes reintentar de forma segura.';
    let recibida = false;
    this.onboarding.set(true);
    this.errorActual.set(null);
    this.service.onboarding(contexto.empresaId, request, key).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.onboarding.set(false);
        if (this.vigente(contexto, generation) && !recibida) this.errorActual.set(fallback);
      })
    ).subscribe({
      next: res => {
        recibida = true;
        if (!this.vigente(contexto, generation) || !this.puedeCrear()) return;
        if (res?.success !== true || !this.suscripcionValida(res.data) ||
            res.data.planCodigo !== request.planCodigo ||
            this.instanteUtc(res.data.inicioUtc) !== inicio.getTime()) {
          this.errorActual.set(fallback);
          return;
        }
        this.pendingKey = null;
        this.pendingPayload = null;
        this.actual.set(res.data);
        this.snackBar.open('Suscripción iniciada correctamente.', 'Cerrar', { duration: 4000 });
        this.cargarLimites();
        this.cargarModulos();
      },
      error: err => {
        recibida = true;
        if (this.vigente(contexto, generation)) this.errorActual.set(this.mensajeError(err, fallback));
      }
    });
  }

  private instanteUtc(value: string): number {
    // Persisted UTC DateTime values may be serialized without a zone suffix.
    const conZona = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
    return Date.parse(conZona ? value : `${value}Z`);
  }

  private suscripcionValida(value: SuscripcionSaaS | null | undefined): value is SuscripcionSaaS {
    return !!value && Number.isSafeInteger(value.id) && value.id > 0 &&
      typeof value.planCodigo === 'string' && typeof value.planNombre === 'string' &&
      (typeof value.estado === 'number' || typeof value.estado === 'string') &&
      typeof value.inicioUtc === 'string' && Number.isFinite(Date.parse(value.inicioUtc));
  }

  estadoLegible(estado: number | string): string {
    if (estado === 1 || String(estado).toLowerCase() === 'activa') return 'Activa';
    if (estado === 2 || String(estado).toLowerCase() === 'suspendida') return 'Suspendida';
    if (estado === 3 || String(estado).toLowerCase() === 'cancelada') return 'Cancelada';
    return String(estado);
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
    return mensajeVisible('suscripciones', err.error?.detail ?? err.error?.message ?? fallback);
  }

  private noWhitespaceValidator(control: { value: unknown }): null | { whitespace: true } {
    return typeof control.value === 'string' && control.value.length > 0 && control.value.trim().length === 0
      ? { whitespace: true }
      : null;
  }
}
