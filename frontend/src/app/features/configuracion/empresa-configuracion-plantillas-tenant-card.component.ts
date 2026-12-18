import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';

import { Component, OnInit, DestroyRef, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize, Observable } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiResponse } from '../../core/models/api-response.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import {
  ConfigEmpresaTenant,
  EmpresaConfiguracionService,
  PlantillaCorreoEmpresa
} from '../../services/empresa-configuracion.service';

@Component({
  selector: 'app-empresa-configuracion-plantillas-tenant-card',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule
],
  template: `
    <section class="card templates-card" aria-labelledby="tenant-mail-templates-title">
      <div class="header-row">
        <div>
          <h2 id="tenant-mail-templates-title">Plantillas de correo del tenant</h2>
          <p class="hint">Las plantillas se leen y modifican únicamente para la empresa validada por el servidor.</p>
        </div>
        <button mat-stroked-button type="button" (click)="cargar()" [disabled]="loading() || saving()">
          <mat-icon>refresh</mat-icon> Recargar
        </button>
      </div>

      @if (!empresaId()) {
        <p class="state error" role="alert">Selecciona una empresa autorizada antes de administrar sus plantillas.</p>
      } @else if (!puedeVer()) {
        <div class="state error" role="alert">No tienes permiso para consultar esta configuración.</div>
      } @else if (loading()) {
        <div class="state" role="status" aria-live="polite"><mat-spinner diameter="30"></mat-spinner><span>Cargando plantillas…</span></div>
      } @else if (!contextoCargado()) {
        <div class="error-banner" role="alert"><span>{{ error() || 'Recarga las plantillas de la empresa activa.' }}</span><button mat-button type="button" (click)="cargar()">Reintentar</button></div>
      } @else {
        @if (error()) {
          <div class="error-banner" role="alert"><mat-icon>error_outline</mat-icon><span>{{ error() }}</span></div>
        }

        <div class="layout">
          <div class="template-list" aria-label="Plantillas configuradas">
            <div class="list-header">
              <h3>Configuradas</h3>
              @if (puedeEditar()) {
                <button mat-button type="button" (click)="nueva()" [disabled]="saving()"><mat-icon>add</mat-icon> Nueva</button>
              }
            </div>
            @if (plantillas().length === 0) {
              <p class="hint">No hay plantillas configuradas.</p>
            } @else {
              @for (plantilla of plantillas(); track plantilla.tipoPlantilla) {
                <button
                  class="template-item"
                  type="button"
                  [class.selected]="tipoEditando() === plantilla.tipoPlantilla"
                  (click)="editar(plantilla)" [disabled]="saving()"
                  [attr.aria-pressed]="tipoEditando() === plantilla.tipoPlantilla">
                  <span><strong>{{ plantilla.tipoPlantilla }}</strong><small>{{ plantilla.asunto }}</small></span>
                  <span class="status" [class.inactive]="!plantilla.activa">{{ plantilla.activa ? 'Activa' : 'Inactiva' }}</span>
                </button>
              }
            }
          </div>

          <form [formGroup]="form" (ngSubmit)="guardar()" class="editor" aria-label="Editor de plantilla de correo">
            <h3>{{ tipoEditando() ? 'Editar plantilla' : 'Nueva plantilla' }}</h3>
            <mat-form-field appearance="outline">
              <mat-label>Tipo de plantilla</mat-label>
              <input matInput formControlName="tipoPlantilla" maxlength="80" [readonly]="!!tipoEditando()" autocomplete="off">
              <mat-hint>Identificador estable, por ejemplo FACTURA o COTIZACION.</mat-hint>
              <mat-error>El tipo es obligatorio.</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Asunto</mat-label>
              <input matInput formControlName="asunto" maxlength="200">
              <mat-error>El asunto es obligatorio.</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Cuerpo</mat-label>
              <textarea matInput formControlName="cuerpo" rows="8" maxlength="10000"></textarea>
              <mat-error>El cuerpo es obligatorio.</mat-error>
            </mat-form-field>
            <label class="check-row"><input type="checkbox" formControlName="activa"> Plantilla activa</label>

            @if (conflict()) {
              <div class="conflict" role="alert">
                <mat-icon>sync_problem</mat-icon>
                <span>La configuración cambió en otra sesión. Recarga antes de guardar nuevamente.</span>
              </div>
            }

            @if (!puedeEditar()) {
              <p class="hint readonly"><mat-icon>lock</mat-icon> Vista de solo lectura: falta Configuración: Editar.</p>
            } @else {
              <div class="actions">
                @if (tipoEditando()) {
                  <button mat-button type="button" (click)="desactivar()" [disabled]="saving() || conflict()">
                    <mat-icon>block</mat-icon> Desactivar
                  </button>
                }
                <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || saving() || conflict()">
                  @if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon>save</mat-icon> }
                  Guardar plantilla
                </button>
              </div>
            }
          </form>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .templates-card{margin-top:1.25rem;padding:1.25rem}.header-row,.list-header,.actions,.error-banner,.conflict,.readonly{display:flex;align-items:center;gap:.75rem}.header-row,.list-header{justify-content:space-between;flex-wrap:wrap}.hint{margin:.25rem 0;opacity:.78}.state{min-height:100px;display:flex;align-items:center;justify-content:center;gap:.75rem;text-align:center}.error,.error-banner,.conflict{color:var(--color-error,#b3261e)}.error-banner,.conflict,.readonly{padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}.layout{display:grid;grid-template-columns:minmax(230px,.75fr) minmax(0,1.25fr);gap:1rem;margin-top:1rem}.template-list,.editor{display:grid;align-content:start;gap:.75rem}.template-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:.75rem;text-align:left;padding:.8rem;border:1px solid rgba(0,0,0,.12);border-radius:8px;background:transparent;color:inherit;cursor:pointer}.template-item.selected{outline:2px solid var(--color-primary,#2563eb);outline-offset:1px}.template-item span:first-child{display:grid;gap:.2rem;min-width:0}.template-item small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.status{font-size:.8rem;font-weight:700;color:#1b5e20}.status.inactive{color:#6b7280}.editor{padding:1rem;border:1px solid rgba(0,0,0,.12);border-radius:10px}.check-row{display:flex;align-items:center;gap:.5rem;min-height:44px}.actions{justify-content:flex-end;flex-wrap:wrap}.readonly{width:fit-content}@media(max-width:820px){.layout{grid-template-columns:1fr}.actions button{flex:1}}
  `]
})
export class EmpresaConfiguracionPlantillasTenantCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly empresaService = inject(EmpresaConfiguracionService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly empresaId = this.tenant.empresaIdVerificada;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly conflict = signal(false);
  readonly puedeVer = computed(() => this.permisos.puede('Configuracion', 'Ver'));
  readonly puedeEditar = computed(() => this.permisos.puede('Configuracion', 'Editar'));
  readonly plantillas = signal<PlantillaCorreoEmpresa[]>([]);
  readonly tipoEditando = signal<string | null>(null);

  private version = 0;
  private initialized = false;
  private contextoSolicitado: TenantContextoVerificado | null = null;
  private readonly contextoAplicado = signal<TenantContextoVerificado | null>(null);
  private loadGeneration = 0;
  readonly contextoCargado = computed(() => {
    const contexto = this.tenant.contextoVerificado();
    return !!contexto && this.puedeVer() && this.contextoAplicado() === contexto;
  });

  readonly form = this.fb.group({
    tipoPlantilla: ['', [Validators.required, Validators.maxLength(80)]],
    asunto: ['', [Validators.required, Validators.maxLength(200)]],
    cuerpo: ['', [Validators.required, Validators.maxLength(10000)]],
    activa: [true]
  });

  private readonly tenantWatcher = effect(() => {
    const contexto = this.puedeVer() ? this.tenant.contextoVerificado() : null;
    if (this.initialized && contexto !== this.contextoSolicitado) untracked(() => this.cargar());
  });

  private readonly editWatcher = effect(() => {
    const editable = this.contextoCargado() && this.puedeEditar() && !this.saving() && !this.conflict();
    if (editable) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  });

  ngOnInit(): void {
    this.initialized = true;
    this.cargar();
  }

  cargar(): void {
    const contexto = this.puedeVer() ? this.tenant.contextoVerificado() : null;
    // A refresh must not race with a write in the same verified context.
    if (this.saving() && contexto && contexto === this.contextoSolicitado) return;
    const generation = ++this.loadGeneration;
    this.contextoSolicitado = contexto;
    this.contextoAplicado.set(null);
    this.version = 0;
    this.error.set(null);
    this.conflict.set(false);
    this.plantillas.set([]);
    this.tipoEditando.set(null);
    this.form.reset({ tipoPlantilla: '', asunto: '', cuerpo: '', activa: true });
    this.form.disable({ emitEvent: false });
    if (!contexto) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.empresaService.getTenant(contexto.empresaId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (!this.vigente(contexto, generation)) return;
        this.loading.set(false);
        if (!this.contextoCargado() && !this.error()) this.error.set('No se pudieron cargar las plantillas de la empresa.');
      })
    ).subscribe({
      next: res => {
        if (this.vigente(contexto, generation)) this.aplicar(res, contexto);
      },
      error: err => {
        if (this.vigente(contexto, generation)) this.error.set(mensajeVisible('configuracion', err.error?.message ?? 'No se pudieron cargar las plantillas de la empresa.'));
      }
    });
  }

  private vigente(contexto: TenantContextoVerificado, generation: number): boolean {
    return generation === this.loadGeneration && contexto === this.tenant.contextoVerificado() && this.puedeVer();
  }

  private puedeMutar(): boolean {
    return this.contextoCargado() && this.puedeEditar() && !this.loading() && !this.saving() && !this.conflict();
  }

  private aplicar(res: ApiResponse<ConfigEmpresaTenant>, contexto: TenantContextoVerificado): boolean {
    const config = res?.data;
    if (res?.success !== true || !config || config.empresaId !== contexto.empresaId ||
        !Number.isSafeInteger(config.version) || config.version < 0 || !Array.isArray(config.plantillasCorreo)) {
      this.error.set(res?.success === false && res.message ? res.message : 'La respuesta no corresponde a una configuración válida de la empresa verificada.');
      return false;
    }
    this.version = config.version;
    this.plantillas.set(config.plantillasCorreo);

    this.contextoAplicado.set(contexto);
    this.conflict.set(false);
    if (this.puedeEditar() && !this.saving()) this.form.enable({ emitEvent: false });
    this.error.set(null);
    return true;
  }

  private mutar(contexto: TenantContextoVerificado, peticion: Observable<ApiResponse<ConfigEmpresaTenant>>, mensaje: string, fallback: string, tipo: string): void {
    const generation = this.loadGeneration;
    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    this.error.set(null);
    let recibida = false;
    peticion.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.saving.set(false);
      if (this.contextoCargado() && this.puedeEditar() && !this.conflict()) this.form.enable({ emitEvent: false });
      if (this.vigente(contexto, generation) && !recibida) {
        this.conflict.set(true);
        this.error.set(fallback);
      }
    })).subscribe({
      next: res => {
        recibida = true;
        if (!this.vigente(contexto, generation)) return;
        if (!this.aplicar(res, contexto)) {
          this.conflict.set(true);
          return;
        }
        const actualizada = res.data.plantillasCorreo.find(p => p.tipoPlantilla === tipo);
        if (actualizada) this.cargarEditor(actualizada); else this.limpiarEditor();
        this.snackBar.open(mensaje, 'Cerrar', { duration: 4000 });
      },
      error: err => {
        recibida = true;
        if (!this.vigente(contexto, generation)) return;
        // A failed transport can leave an indeterminate server result. Re-read first.
        this.conflict.set(true);
        this.error.set(mensajeVisible('configuracion', err.error?.message ?? fallback));
      }
    });
  }

  private limpiarEditor(): void {
    this.tipoEditando.set(null);
    this.form.reset({ tipoPlantilla: '', asunto: '', cuerpo: '', activa: true });
  }

  private cargarEditor(plantilla: PlantillaCorreoEmpresa): void {
    this.tipoEditando.set(plantilla.tipoPlantilla);
    this.form.reset({
      tipoPlantilla: plantilla.tipoPlantilla, asunto: plantilla.asunto,
      cuerpo: plantilla.cuerpo, activa: plantilla.activa
    });
  }

  nueva(): void {
    if (!this.puedeMutar()) return;
    this.limpiarEditor();
  }

  editar(plantilla: PlantillaCorreoEmpresa): void {
    if (!this.contextoCargado() || this.saving()) return;
    const actual = this.plantillas().find(p => p === plantilla);
    if (actual) this.cargarEditor(actual);
  }

  guardar(): void {
    if (!this.puedeMutar() || this.form.invalid) return;
    const contexto = this.tenant.contextoVerificado();
    if (!contexto) return;
    const value = this.form.getRawValue();
    const tipo = this.tipoEditando() ?? value.tipoPlantilla?.trim();
    const asunto = value.asunto?.trim();
    const cuerpo = value.cuerpo?.trim();
    if (!tipo || !asunto || !cuerpo) return;
    this.mutar(contexto, this.empresaService.upsertTenantPlantilla(contexto.empresaId, tipo, {
      asunto, cuerpo, activa: value.activa !== false, version: this.version
    }), 'Plantilla de correo guardada.', 'No se pudo guardar la plantilla de correo.', tipo);
  }

  desactivar(): void {
    if (!this.puedeMutar()) return;
    const contexto = this.tenant.contextoVerificado();
    const tipo = this.tipoEditando();
    if (!contexto || !tipo || !this.plantillas().some(p => p.tipoPlantilla === tipo)) return;
    this.mutar(contexto, this.empresaService.desactivarTenantPlantilla(contexto.empresaId, tipo, this.version),
      'Plantilla de correo desactivada.', 'No se pudo desactivar la plantilla de correo.', tipo);
  }
}
