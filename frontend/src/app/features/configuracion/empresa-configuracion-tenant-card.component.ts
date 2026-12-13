
import { Component, OnInit, computed, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { ConfigEmpresaTenant, EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';

@Component({
  selector: 'app-empresa-configuracion-tenant-card',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <section class="card tenant-card" aria-labelledby="tenant-config-title">
      <div class="header-row">
        <div>
          <h2 id="tenant-config-title">Configuración del tenant activo</h2>
          <p class="hint">La empresa efectiva proviene del contexto validado por backend. La UI no puede cambiar el tenant de esta operación.</p>
        </div>
        <button mat-stroked-button type="button" (click)="cargar()" [disabled]="loading() || saving()">
          <mat-icon>refresh</mat-icon> Recargar
        </button>
      </div>

      @if (!empresaId()) {
        <div class="state error" role="alert">
          <mat-icon>domain_disabled</mat-icon>
          <span>No existe un contexto tenant verificado. Selecciona una empresa autorizada antes de administrar su configuración.</span>
        </div>
      } @else if (loading() || (loadState() === 'ready' && !configuracionVerificada())) {
        <div class="state" role="status" aria-live="polite"><mat-spinner diameter="32"></mat-spinner><span>Cargando configuración tenant…</span></div>
      } @else if (loadState() !== 'ready') {
        <div class="state state-diagnostic" [class.error]="loadState() !== 'empty'"
          [attr.data-config-state]="loadState()"
          [attr.role]="loadState() === 'empty' ? 'status' : 'alert'">
          @switch (loadState()) {
            @case ('empty') { <mat-icon>inbox</mat-icon><span>Esta empresa todavía no tiene configuración para mostrar. No se realizaron cambios.</span> }
            @case ('forbidden') { <mat-icon>lock</mat-icon><span>No tienes permiso para consultar la configuración de esta empresa.</span> }
            @case ('session') { <mat-icon>lock_clock</mat-icon><span>La sesión no permite continuar. Inicia sesión de nuevo para consultar los ajustes.</span> }
            @case ('not-found') { <mat-icon>search_off</mat-icon><span>No se encontró la configuración solicitada para la empresa activa.</span> }
            @case ('throttled') { <mat-icon>schedule</mat-icon><span>Hay demasiadas solicitudes. Inténtalo de nuevo más tarde.</span> }
            @case ('unavailable') { <mat-icon>cloud_off</mat-icon><span>El servicio no está disponible en este momento. La configuración no se modificó.</span> }
            @case ('invalid') { <mat-icon>gpp_bad</mat-icon><span>La respuesta no corresponde a la empresa verificada. No se muestran datos de otra empresa.</span> }
            @case ('unconfirmed') { <mat-icon>sync_problem</mat-icon><span>No se pudo confirmar si el cambio se aplicó. Recarga el estado del servidor antes de volver a intentarlo.</span> }
          }
          <button mat-stroked-button type="button" (click)="cargar()" [disabled]="loading()">Reintentar consulta</button>
        </div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="guardar()" class="tenant-form" aria-label="Configuración del tenant activo" [attr.aria-busy]="saving()">
          @if (error()) {
            <p class="form-feedback" role="alert" aria-live="assertive">
              <mat-icon aria-hidden="true">error_outline</mat-icon><span>{{ error() }} Corrige los datos y vuelve a intentarlo.</span>
            </p>
          }
          @if (lastSaved()) {
            <p class="state saved-state" role="status" aria-live="polite" data-config-state="saved">
              <mat-icon>check_circle</mat-icon> Se guardó la configuración de la empresa activa.
            </p>
          }
          <div class="section-title"><h3>Datos de empresa</h3><span>Empresa #{{ empresaId() }}</span></div>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Nombre</mat-label><input matInput formControlName="nombre" maxlength="200" autocomplete="organization"><mat-error>El nombre es obligatorio.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>RTN</mat-label><input matInput formControlName="rtn" maxlength="40"></mat-form-field>
            <mat-form-field appearance="outline" class="wide"><mat-label>Dirección</mat-label><textarea matInput formControlName="direccion" rows="2" maxlength="500"></textarea></mat-form-field>
          </div>

          <h3>Logo</h3>
          <div class="logo-row">
            @if (logoUrl()) {
              <img class="tenant-logo" [src]="logoUrl()" alt="Logo actual del tenant">
            } @else {
              <div class="logo-placeholder" aria-label="Tenant sin logo"><mat-icon>image_not_supported</mat-icon></div>
            }
            <div class="logo-actions">
              <input #logoInput type="file" accept="image/*" hidden (change)="subirLogo($event)">
              <button mat-stroked-button type="button" (click)="logoInput.click()" [disabled]="!puedeEditar() || saving() || conflict()">
                <mat-icon>upload</mat-icon> Subir logo
              </button>
              @if (logoUrl()) {
                <button mat-button type="button" (click)="eliminarLogo()" [disabled]="!puedeEditar() || saving() || conflict()">
                  <mat-icon>delete_outline</mat-icon> Quitar logo
                </button>
              }
            </div>
          </div>

          <h3>Localización y moneda</h3>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Moneda ISO</mat-label><input matInput formControlName="moneda" maxlength="3"><mat-error>Usa un código ISO de 3 letras.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Zona horaria IANA</mat-label><input matInput formControlName="zonaHoraria" maxlength="100"><mat-error>La zona horaria es obligatoria.</mat-error></mat-form-field>
          </div>

          <h3>Impuestos y emisión</h3>
          <p class="hint">Los contratos avanzados se mantienen como JSON validado por backend hasta que N6.7 tenga editores especializados.</p>
          <div class="grid">
            <mat-form-field appearance="outline" class="wide"><mat-label>Política de impuestos (JSON)</mat-label><textarea matInput formControlName="impuestosJson" rows="5" spellcheck="false"></textarea></mat-form-field>
            <mat-form-field appearance="outline" class="wide"><mat-label>Parámetros de emisión (JSON)</mat-label><textarea matInput formControlName="emisionJson" rows="5" spellcheck="false"></textarea></mat-form-field>
          </div>

          <h3>Correo</h3>
          <div class="mail-status" [class.configured]="correoConfigurado()">
            <mat-icon>{{ correoConfigurado() ? 'verified' : 'info' }}</mat-icon>
            <span>{{ correoConfigurado() ? 'Credencial de correo configurada. El secreto no se muestra.' : 'No hay credencial de correo activa.' }}</span>
          </div>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Correo remitente</mat-label><input matInput type="email" formControlName="correoRemitente" autocomplete="email"><mat-error>Correo no válido.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Nombre del remitente</mat-label><input matInput formControlName="correoNombreRemitente" maxlength="200"></mat-form-field>
          </div>

          <h3>Plantillas</h3>
          @if (plantillas().length === 0) {
            <p class="hint">No hay plantillas de correo configuradas para esta empresa.</p>
          } @else {
            <mat-form-field appearance="outline" class="templates-filter">
              <mat-label>Filtrar plantillas</mat-label>
              <input matInput #filtroInput type="search" [value]="filtroPlantillas()"
                (input)="filtroPlantillas.set(filtroInput.value)" (keydown.enter)="$event.preventDefault()">
            </mat-form-field>
            <p class="templates-count" role="status" aria-live="polite">{{ plantillasFiltradas().length }} de {{ plantillas().length }} plantillas</p>
            @if (plantillasFiltradas().length === 0) {
              <p>No hay plantillas que coincidan con el filtro.</p>
            } @else {
              <div class="templates" role="list" aria-label="Plantillas de correo">
                @for (plantilla of plantillasFiltradas(); track plantilla.tipoPlantilla) {
                  <article role="listitem"><strong>{{ plantilla.tipoPlantilla }}</strong><span>{{ plantilla.activa ? 'Activa' : 'Inactiva' }}</span><small>{{ plantilla.asunto }}</small></article>
                }
              </div>
            }
          }

          @if (conflict()) {
            <div class="conflict" role="alert">
              <mat-icon>sync_problem</mat-icon>
              <span>La configuración cambió en otra sesión. Recarga antes de volver a guardar para evitar sobrescritura silenciosa.</span>
              <button mat-stroked-button type="button" (click)="cargar()">Recargar versión</button>
            </div>
          }

          @if (!puedeEditar()) {
            <p class="hint readonly"><mat-icon>lock</mat-icon><span>Vista de solo lectura: falta el permiso Configuración: Editar.</span></p>
          } @else {
            <div class="actions">
              <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || saving() || conflict()">
                @if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon>save</mat-icon> }
                Guardar configuración tenant
              </button>
            </div>
          }
        </form>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './empresa-configuracion-tenant-card.component.scss',
  styles: [`
    .tenant-card{margin-top:1.25rem;padding:1.25rem;min-width:0;max-width:100%;box-sizing:border-box}.state-diagnostic{flex-wrap:wrap;padding:1rem;border-radius:.75rem;border:1px solid rgba(0,0,0,.12);overflow-wrap:anywhere}.state-diagnostic span{flex:1 1 15rem}.state-diagnostic button{flex:0 1 auto}.form-feedback{display:flex;align-items:flex-start;gap:.75rem;padding:.875rem 1rem;border:1px solid currentColor;border-radius:.75rem;color:var(--color-error,#b3261e);overflow-wrap:anywhere;margin:0}.form-feedback span{min-width:0}.saved-state{min-height:auto;justify-content:flex-start;flex-wrap:wrap;color:var(--color-text,#111827);text-align:left;padding:.75rem 1rem;border:1px solid var(--color-success,#1b5e20);border-radius:.75rem;margin:0}.header-row,.section-title,.actions,.mail-status,.conflict,.readonly,.logo-row,.logo-actions{display:flex;align-items:center;gap:.75rem}.header-row,.section-title{justify-content:space-between;flex-wrap:wrap}h2,h3{margin:0}.tenant-form{display:grid;gap:1rem;margin-top:1rem}.hint{margin:.25rem 0;color:var(--color-text-muted,#5b6472)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.wide{grid-column:1/-1}.state{min-height:120px;display:flex;align-items:center;justify-content:center;gap:.75rem;text-align:center}.error,.conflict{color:var(--color-error,#b3261e)}.state.error{flex-wrap:wrap}.mail-status,.conflict,.readonly{padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}.mail-status.configured{color:#1b5e20}.logo-row{align-items:flex-start;flex-wrap:wrap}.tenant-logo,.logo-placeholder{width:120px;height:72px;border:1px solid rgba(0,0,0,.12);border-radius:8px;object-fit:contain;background:rgba(0,0,0,.02)}.logo-placeholder{display:grid;place-items:center}.logo-actions{flex-wrap:wrap}.templates-filter{width:100%;min-width:0}.templates-count{margin:0;color:var(--color-text,#111827)}.templates{display:grid;gap:.5rem;min-width:0}.templates article{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.25rem 1rem;padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px;min-width:0;overflow-wrap:anywhere}.templates small{grid-column:1/-1;color:var(--color-text-muted,#5b6472)}.actions{justify-content:flex-end}.mail-status,.readonly{max-width:100%;min-width:0;box-sizing:border-box}.mail-status>mat-icon,.readonly>mat-icon{flex:0 0 24px;width:24px;height:24px;font-size:24px;line-height:24px}.mail-status>span,.readonly>span{min-width:0;overflow-wrap:anywhere}.readonly{width:fit-content}@media(max-width:390px){.readonly{gap:.5rem;padding:.5rem;flex-wrap:wrap}.readonly>span{flex:1 1 9rem}}@media(max-width:760px){.grid{grid-template-columns:1fr}.wide{grid-column:auto}.header-row>button,.actions button,.conflict button{width:100%}.conflict{align-items:flex-start;flex-wrap:wrap}.logo-actions{width:100%}.logo-actions button{flex:1}}
  `]
})
export class EmpresaConfiguracionTenantCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly empresaService = inject(EmpresaConfiguracionService);
  private readonly snackBar = inject(MatSnackBar);

  readonly empresaId = this.tenant.empresaIdVerificada;
  private readonly appliedEmpresaId = signal<number | null>(null);
  // Bind the visible form and every mutation to the last accepted tenant payload,
  // even before the asynchronous tenantWatcher runs after a context change.
  readonly configuracionVerificada = computed(() => {
    const empresaId = this.empresaId();
    return !!empresaId && empresaId === this.appliedEmpresaId();
  });
  readonly loading = signal(false);
  // M04.02: presentation states follow real HTTP outcomes; they never authorize access.
  readonly loadState = signal<'ready' | 'empty' | 'forbidden' | 'session' | 'not-found' | 'throttled' | 'unavailable' | 'invalid' | 'unconfirmed'>('ready');
  readonly lastSaved = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly conflict = signal(false);
  readonly puedeEditar = computed(() => this.permisos.puede('Configuracion', 'Editar'));
  readonly correoConfigurado = signal(false);
  readonly logoUrl = signal<string | null>(null);
  readonly plantillas = signal<ConfigEmpresaTenant['plantillasCorreo']>([]);
  readonly filtroPlantillas = signal('');
  readonly plantillasFiltradas = computed(() => {
    if (!this.configuracionVerificada()) return [];
    const filtro = this.filtroPlantillas().trim().toLocaleLowerCase('es');
    const autorizadas = this.plantillas();
    return filtro ? autorizadas.filter(p =>
      p.tipoPlantilla.toLocaleLowerCase('es').includes(filtro) ||
      p.asunto.toLocaleLowerCase('es').includes(filtro)) : autorizadas;
  });
  private version = 0;
  private initialized = false;
  private loadedEmpresaId: number | null = null;
  private loadGeneration = 0;

  private readonly tenantWatcher = effect(() => {
    const empresaId = this.empresaId();
    if (this.initialized && empresaId !== this.loadedEmpresaId) this.cargar();
  });

  readonly form = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    rtn: ['', Validators.maxLength(40)],
    direccion: ['', Validators.maxLength(500)],
    moneda: ['HNL', [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)]],
    zonaHoraria: ['America/Tegucigalpa', [Validators.required, Validators.maxLength(100)]],
    impuestosJson: ['{}', Validators.required],
    emisionJson: ['{}', Validators.required],
    correoRemitente: ['', Validators.email],
    correoNombreRemitente: ['', Validators.maxLength(200)]
  });

  // Permission refresh or tenant switch must revoke editing on this mounted form.
  // Client state remains UX only; the API is the actual authorization boundary.
  private readonly permissionWatcher = effect(() => {
    if (this.puedeEditar()) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  });

  ngOnInit(): void {
    this.initialized = true;
    this.cargar();
  }

  cargar(): void {
    const empresaId = this.empresaId();
    const generation = ++this.loadGeneration;
    this.appliedEmpresaId.set(null);
    this.filtroPlantillas.set('');
    this.loadedEmpresaId = empresaId ?? null;
    this.loadState.set('ready');
    this.lastSaved.set(false);
    if (!empresaId) {
      this.loading.set(false);
      this.error.set(null);
      this.conflict.set(false);
      this.logoUrl.set(null);
      this.plantillas.set([]);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.conflict.set(false);
    this.empresaService.getTenant(empresaId).pipe(finalize(() => {
      if (generation === this.loadGeneration) this.loading.set(false);
    })).subscribe({
      next: res => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        // A 200 response is not proof of a successful read. A failed envelope
        // must never populate the active company's form, even if it contains data.
        if (res?.success !== true) {
          this.loadState.set('unavailable');
          return;
        }
        if (!res.data) {
          this.loadState.set('empty');
          return;
        }
        if (res.data.empresaId !== empresaId) {
          this.loadState.set('invalid');
          return;
        }
        this.aplicar(res.data, empresaId);
      },
      error: err => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        // Never display backend error bodies or another tenant's data.
        const status = Number(err?.status ?? 0);
        this.loadState.set(status === 401 ? 'session'
          : status === 403 ? 'forbidden'
          : status === 404 ? 'not-found'
          : status === 429 ? 'throttled'
          : 'unavailable');
      }
    });
  }

  guardar(): void {
    const empresaId = this.empresaId();
    if (!empresaId || !this.configuracionVerificada() || !this.puedeEditar() || this.saving() || this.loading() || this.loadState() !== 'ready' || this.form.invalid || this.conflict()) return;
    if (!this.jsonValido('impuestosJson') || !this.jsonValido('emisionJson')) return;

    const generation = this.loadGeneration;
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.lastSaved.set(false);
    this.error.set(null);
    this.empresaService.updateTenant(empresaId, {
      nombre: value.nombre!.trim(),
      rtn: value.rtn?.trim() || null,
      direccion: value.direccion?.trim() || null,
      moneda: value.moneda!.trim().toUpperCase(),
      zonaHoraria: value.zonaHoraria!.trim(),
      impuestosJson: value.impuestosJson!.trim(),
      emisionJson: value.emisionJson!.trim(),
      correoRemitente: value.correoRemitente?.trim() || null,
      correoNombreRemitente: value.correoNombreRemitente?.trim() || null,
      version: this.version
    }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: res => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        // An in-flight mutation cannot announce success after permission revocation.
        if (!this.puedeEditar()) {
          this.loadState.set('forbidden');
          return;
        }
        // HTTP 200 alone cannot prove a successful write; reject an unsuccessful
        // API envelope even if it contains a plausible same-tenant payload.
        if (res?.success !== true) {
          this.loadState.set('unconfirmed');
          this.lastSaved.set(false);
          return;
        }
        if (!res.data || res.data.empresaId !== empresaId) {
          this.loadState.set('invalid');
          return;
        }
        this.aplicar(res.data, empresaId);
        this.lastSaved.set(true);
        this.snackBar.open('Configuración del tenant actualizada.', 'Cerrar', { duration: 4000 });
      },
      error: err => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        this.manejarErrorMutacion(err, 'No se pudo guardar la configuración del tenant activo.');
      }
    });
  }

  subirLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const empresaId = this.empresaId();
    if (!file || !empresaId || !this.configuracionVerificada() || !this.puedeEditar() || this.saving() || this.loading() || this.conflict() || this.loadState() !== 'ready') return;

    const generation = this.loadGeneration;
    this.saving.set(true);
    this.error.set(null);
    this.empresaService.updateTenantLogo(empresaId, file).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: res => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        // An in-flight mutation cannot announce success after permission revocation.
        if (!this.puedeEditar()) {
          this.loadState.set('forbidden');
          return;
        }
        // A successful HTTP response cannot authorize data from another tenant.
        // Deny malformed/foreign mutation receipts before rendering a success toast.
        // HTTP 200 alone cannot prove a successful write; reject an unsuccessful
        // API envelope even if it contains a plausible same-tenant payload.
        if (res?.success !== true) {
          this.loadState.set('unconfirmed');
          this.lastSaved.set(false);
          return;
        }
        if (!res.data || res.data.empresaId !== empresaId) {
          this.loadState.set('invalid');
          return;
        }
        this.aplicar(res.data, empresaId);
        this.snackBar.open('Logo del tenant actualizado.', 'Cerrar', { duration: 4000 });
      },
      error: err => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        this.manejarErrorMutacion(err, 'No se pudo actualizar el logo del tenant.');
      }
    });
  }

  eliminarLogo(): void {
    const empresaId = this.empresaId();
    if (!empresaId || !this.configuracionVerificada() || !this.puedeEditar() || this.saving() || this.loading() || this.conflict() || this.loadState() !== 'ready' || !this.logoUrl()) return;

    const generation = this.loadGeneration;
    this.saving.set(true);
    this.error.set(null);
    this.empresaService.restaurarTenantLogo(empresaId).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: res => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        // An in-flight mutation cannot announce success after permission revocation.
        if (!this.puedeEditar()) {
          this.loadState.set('forbidden');
          return;
        }
        // Logo deletion must obey the same tenant-bound response contract.
        // HTTP 200 alone cannot prove a successful write; reject an unsuccessful
        // API envelope even if it contains a plausible same-tenant payload.
        if (res?.success !== true) {
          this.loadState.set('unconfirmed');
          this.lastSaved.set(false);
          return;
        }
        if (!res.data || res.data.empresaId !== empresaId) {
          this.loadState.set('invalid');
          return;
        }
        this.aplicar(res.data, empresaId);
        this.snackBar.open('Logo del tenant eliminado.', 'Cerrar', { duration: 4000 });
      },
      error: err => {
        if (generation !== this.loadGeneration || empresaId !== this.empresaId()) return;
        this.manejarErrorMutacion(err, 'No se pudo eliminar el logo del tenant.');
      }
    });
  }

  private aplicar(config: ConfigEmpresaTenant, expectedEmpresaId = this.empresaId()): void {
    if (!expectedEmpresaId || expectedEmpresaId !== this.empresaId() || config.empresaId !== expectedEmpresaId) {
      if (expectedEmpresaId === this.empresaId()) {
        this.error.set('El servidor devolvió una configuración que no coincide con el tenant verificado.');
      }
      return;
    }
    this.loadedEmpresaId = expectedEmpresaId;
    this.loadState.set('ready');
    this.version = config.version;
    this.correoConfigurado.set(config.correoConfigurado);
    this.logoUrl.set(config.logoUrl ?? null);
    this.plantillas.set(config.plantillasCorreo ?? []);
    this.form.reset({
      nombre: config.nombre,
      rtn: config.rtn ?? '',
      direccion: config.direccion ?? '',
      moneda: config.moneda,
      zonaHoraria: config.zonaHoraria,
      impuestosJson: config.impuestosJson || '{}',
      emisionJson: config.emisionJson || '{}',
      correoRemitente: config.correoRemitente ?? '',
      correoNombreRemitente: config.correoNombreRemitente ?? ''
    });
    if (!this.puedeEditar()) this.form.disable();
    this.conflict.set(false);
    this.error.set(null);
    this.appliedEmpresaId.set(expectedEmpresaId);
  }

  private manejarErrorMutacion(err: any, fallback: string): void {
    const status = Number(err?.status ?? 0);
    if (status === 409 || status === 412) {
      this.conflict.set(true);
      return;
    }
    // Revoked sessions and permissions must hide stale editable form data after a
    // failed PUT/logo action. The API remains the authority for JWT/RBAC.
    if (status === 401 || status === 403 || status === 404 || status === 429) {
      this.loadState.set(status === 401 ? 'session'
        : status === 403 ? 'forbidden'
        : status === 404 ? 'not-found'
        : 'throttled');
      this.lastSaved.set(false);
      this.error.set(null);
      return;
    }
    // Network failure / HTTP 5xx after a mutation has an UNKNOWN result:
    // never claim that the server did not commit, nor automatically retry.
    if (status === 0 || status >= 500) {
      this.loadState.set('unconfirmed');
      this.lastSaved.set(false);
      this.error.set(null);
      return;
    }
    // Server messages are untrusted and can expose SQL, stack traces, or tenant data.
    // Never render the error body, even if it includes a `message` property.
    this.error.set(fallback);
  }

  private jsonValido(controlName: 'impuestosJson' | 'emisionJson'): boolean {
    const control = this.form.controls[controlName];
    try {
      JSON.parse(control.value || '{}');
      control.setErrors(null);
      return true;
    } catch {
      control.setErrors({ json: true });
      control.markAsTouched();
      this.error.set(controlName === 'impuestosJson' ? 'La política de impuestos debe ser JSON válido.' : 'Los parámetros de emisión deben ser JSON válido.');
      return false;
    }
  }
}
