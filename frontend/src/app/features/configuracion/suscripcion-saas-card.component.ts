import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, DestroyRef, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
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


@Component({
  selector: 'app-suscripcion-saas-card',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule,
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
          <button mat-icon-button type="button" (click)="cargar()" [disabled]="loading()" aria-label="Actualizar" title="Actualizar" matTooltip="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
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
          <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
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
            <div><dt>Inicio</dt><dd>{{ suscripcion()!.inicioUtc | fechaRegional:'dd/MM/yyyy HH:mm' }}</dd></div>
            <div><dt>Fin</dt><dd>{{ suscripcion()!.finUtc ? (suscripcion()!.finUtc | fechaRegional:'dd/MM/yyyy HH:mm') : 'Sin fecha definida' }}</dd></div>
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
                <span class="module-status" role="status" [attr.aria-label]="mensajeModulo(modulo)">
                  {{ modulo.habilitado ? 'Incluido' : 'No incluido' }}
                </span>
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
          <div><h3>Esta empresa aún no tiene una suscripción</h3><p class="hint">Solicita a administración de plataforma la asignación explícita de un plan.</p></div>
        </div>

        <p class="readonly"><mat-icon>lock</mat-icon> La plataforma asigna los planes y módulos; la empresa solo los consulta.</p>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host{display:block;min-width:0}.saas-card{margin-top:1.25rem;padding:1.25rem;box-sizing:border-box;min-width:0;max-width:100%}.empty>div,.state>span{min-width:0;overflow-wrap:anywhere}.empty>mat-icon{flex-shrink:0}.header-row,.limits-header,.modules-header,.filter,.state,.empty,.onboarding-form,.readonly{display:flex;align-items:center;gap:.75rem}.header-row,.limits-header,.modules-header{justify-content:space-between;flex-wrap:wrap}h2,h3,p{margin-top:0}.hint{margin:.25rem 0;opacity:.75}.state{min-height:120px;justify-content:center;text-align:center}.state.compact{min-height:80px}.state.error{color:var(--color-error,#b3261e);flex-wrap:wrap}.warning{color:#8a4b00}.subscription{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:1.25rem;margin:1rem 0;padding:1rem;border:1px solid rgba(0,0,0,.12);border-radius:10px}.eyebrow{font-size:.75rem;text-transform:uppercase;letter-spacing:.08em;opacity:.7}.plan-code{font-family:monospace;margin:0;overflow-wrap:anywhere}.subscription dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem;margin:0}.subscription dl div{padding:.65rem;background:rgba(0,0,0,.035);border-radius:8px}.subscription dt{font-size:.75rem;opacity:.7}.subscription dd{margin:.25rem 0 0;font-weight:600}.modules-header,.limits-header{margin-top:1.25rem}.modules-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:.75rem}.module-tile{padding:.9rem;border:1px solid rgba(0,0,0,.14);border-radius:10px;display:grid;gap:.7rem}.module-tile.disabled{background:rgba(0,0,0,.035);opacity:.78}.module-title{display:flex;align-items:flex-start;gap:.6rem}.module-title p{margin:.2rem 0 0;font-size:.85rem;opacity:.75}.module-status{display:inline-flex;align-items:center;justify-content:center;min-height:var(--target-min);padding:.35rem .65rem;border:1px solid var(--color-border);border-radius:var(--radius-pill);font-weight:var(--font-weight-semibold);color:var(--color-text);cursor:default}.module-tile.disabled .module-status{color:var(--color-text-muted)}.module-tile small{line-height:1.35}.filter{flex-wrap:wrap}.filter mat-form-field{width:min(240px,100%)}.table-wrap{position:relative;overflow-x:auto;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse;min-width:420px}th,td{padding:.75rem;border-bottom:1px solid rgba(0,0,0,.12);text-align:left}.empty{justify-content:center;padding:1.25rem;text-align:left}.empty>mat-icon{font-size:2rem;width:2rem;height:2rem}.onboarding-form{align-items:flex-start;flex-wrap:wrap;justify-content:center}.onboarding-form mat-form-field{width:min(280px,100%)}.onboarding-form button{min-height:56px}.readonly{width:fit-content;margin:1rem auto;padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}@media(max-width:760px){.subscription{grid-template-columns:1fr}.subscription dl{grid-template-columns:1fr}.header-row>button,.filter,.filter mat-form-field,.filter button,.onboarding-form,.onboarding-form mat-form-field,.onboarding-form button{width:100%}.limits-header{align-items:stretch}}

    .saas-card{margin:0;padding:clamp(12px,2vw,20px);width:100%;container-type:inline-size}
    .subscription{grid-template-columns:minmax(0,1fr);gap:.75rem;border-color:var(--color-border)}.subscription dl{grid-template-columns:repeat(auto-fit,minmax(min(100%,120px),1fr))}
    .modules-grid{gap:.65rem}.module-tile{min-width:0;border-color:var(--color-border)}.state{min-height:0;padding:.75rem}
    @container(min-width:740px){.subscription{grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr)}}
`]
})
export class SuscripcionSaaSCardComponent implements OnInit {
  private readonly service = inject(SuscripcionSaaSService);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private initialized = false;
  private loadGeneration = 0;
  private limitGeneration = 0;
  private moduleGeneration = 0;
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
  private readonly contexto = computed(() => this.puedeVer() ? this.tenant.contextoVerificado() : null);
  readonly contextoCargado = computed(() => !!this.contexto() && this.contexto() === this.aplicado());
  readonly suscripcion = computed(() => this.contextoCargado() ? this.actual() : null);
  readonly limites = computed(() => this.contextoCargado() ? this.limitesActuales() : []);
  readonly modulos = computed(() => this.contextoCargado() ? this.modulosActuales() : []);
  readonly totalLimites = computed(() => this.contextoCargado() ? this.totalActual() : 0);
  readonly loading = computed(() => !!this.contexto() && this.contexto() === this.solicitado() && this.loadingActual());
  readonly loadingLimites = computed(() => this.contextoCargado() && this.loadingLimitesActual());
  readonly loadingModulos = computed(() => this.contextoCargado() && this.loadingModulosActual());
  readonly error = computed(() => this.contexto() === this.solicitado() ? this.errorActual() : null);

  readonly filtroForm = this.fb.group({ clave: [''] });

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
    this.service.obtenerModulos(contexto.empresaId).pipe(takeUntilDestroyed(this.destroyRef),finalize(()=>{
      if(vigente())this.loadingModulosActual.set(false);
    })).subscribe({
      next:res=>{
        if(!vigente())return;
        if(res?.success!==true||!Array.isArray(res.data)||!res.data.every(m=>typeof m.clave==='string'&&typeof m.nombre==='string'&&typeof m.habilitado==='boolean')||
          new Set(res.data.map(m=>m.clave)).size!==res.data.length){
          this.errorActual.set('No se pudo confirmar el catálogo de módulos.');return;
        }
        this.modulosActuales.set(res.data.map(m=>({...m,descripcion:m.habilitado?'Habilitado por el plan vigente.':'Sin asignación en el plan vigente.',motivo:m.habilitado?'INCLUIDO':'NO_INCLUIDO'})));
      },
      error:()=>{if(vigente()){this.modulosActuales.set([]);this.errorActual.set('No se pudo confirmar el catálogo de módulos.');}}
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

  private mensajeError(err: HttpErrorResponse, fallback: string): string {
    return mensajeVisible('suscripciones', err.error?.detail ?? err.error?.message ?? fallback);
  }

}
