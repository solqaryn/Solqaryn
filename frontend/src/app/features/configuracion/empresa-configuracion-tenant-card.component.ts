import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CAMPOS_TEMA } from '../../core/models/tema-visual.model';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';

import { Component, OnInit, DestroyRef, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { defer, finalize, Observable } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiResponse } from '../../core/models/api-response.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ConfigEmpresaTenant, EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';

@Component({
  selector: 'app-empresa-configuracion-tenant-card',
  standalone: true,
  imports: [MatSlideToggleModule, MatTooltipModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <section class="card tenant-card" aria-labelledby="tenant-config-title">
      <div class="header-row">
        <div>
          <h2 id="tenant-config-title">Configuración de la empresa activa</h2>
          <p class="hint">Estos cambios se aplican únicamente a la empresa activa verificada. Para configurar otra, selecciona primero una empresa autorizada.</p>
        </div>
        <button mat-icon-button type="button" (click)="cargar()" [disabled]="loading() || saving()" aria-label="Recargar" title="Recargar" matTooltip="Recargar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </div>

      @if (!empresaId()) {
        <div class="state error" role="alert">
          <mat-icon>domain_disabled</mat-icon>
          <span>Selecciona una empresa autorizada para administrar su configuración.</span>
        </div>
      } @else if (!puedeVer()) {
        <div class="state error" role="alert">No tienes permiso para consultar esta configuración.</div>
      } @else if (loading()) {
        <div class="state" role="status" aria-live="polite"><mat-spinner diameter="32"></mat-spinner><span>Cargando configuración de la empresa…</span></div>
      } @else if (!contextoCargado()) {
        <div class="state error" role="alert">
          <mat-icon>error_outline</mat-icon><span>{{ error() || 'Recarga la configuración de la empresa activa.' }}</span>
          <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="guardar()" class="tenant-form" aria-label="Configuración de la empresa activa">
          @if (error()) { <div class="state error" role="alert">{{ error() }}</div> }
          <div class="section-title"><h3>Datos de empresa</h3><span>Empresa #{{ empresaId() }}</span></div>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Nombre</mat-label><input matInput formControlName="nombre" maxlength="200" autocomplete="organization"><mat-error>El nombre es obligatorio.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>RTN</mat-label><input matInput formControlName="rtn" maxlength="40"></mat-form-field>
            <mat-form-field appearance="outline" class="wide"><mat-label>Dirección</mat-label><textarea matInput formControlName="direccion" rows="2" maxlength="500"></textarea></mat-form-field>
          </div>

          <h3>Logo</h3>
          <div class="logo-row">
            @if (logoUrl()) {
              <img class="tenant-logo" [src]="logoUrl()" alt="Logo actual de la empresa">
            } @else {
              <div class="logo-placeholder" aria-label="Empresa sin logo"><mat-icon>image_not_supported</mat-icon></div>
            }
            <div class="logo-actions">
              <input #logoInput type="file" accept="image/*" hidden (change)="subirLogo($event)">
              <button mat-icon-button type="button" (click)="logoInput.click()" [disabled]="!puedeEditar() || saving() || confirmando() || conflict()" aria-label="Subir logo" title="Subir logo" matTooltip="Subir logo"><mat-icon aria-hidden="true">upload</mat-icon></button>
              @if (logoUrl()) {
                <button mat-icon-button type="button" (click)="eliminarLogo()" [disabled]="!puedeEditar() || saving() || confirmando() || conflict()" aria-label="Quitar logo" title="Quitar logo" matTooltip="Quitar logo"><mat-icon aria-hidden="true">delete_outline</mat-icon></button>
              }
            </div>
          </div>

          <h3>Redes sociales y WhatsApp</h3>
          <p class="hint">Datos públicos de esta empresa. Guardar el número no abre WhatsApp ni envía mensajes.</p>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Facebook</mat-label><input matInput type="url" formControlName="facebook" maxlength="500" placeholder="https://www.facebook.com/…"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Instagram</mat-label><input matInput type="url" formControlName="instagram" maxlength="500" placeholder="https://www.instagram.com/…"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>WhatsApp de la empresa</mat-label><input matInput type="tel" formControlName="whatsApp" maxlength="25" placeholder="+504…"></mat-form-field>
          </div>
          <h3>Colores del sistema para esta empresa</h3>
          <p class="hint">Usa un color hexadecimal (por ejemplo, #0369a1). Deja en blanco los que deben seguir usando el tema predeterminado.</p>
          <div class="grid" formGroupName="tema">
            @for (campo of camposTema; track campo.clave) {
              <mat-form-field appearance="outline"><mat-label>{{ campo.etiqueta }}</mat-label><input matInput [formControlName]="campo.clave" maxlength="7" placeholder="#0369a1"><mat-error>Introduce un color hexadecimal válido.</mat-error></mat-form-field>
            }
          </div>

          <h3>Localización y moneda</h3>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Moneda ISO</mat-label><input matInput formControlName="moneda" maxlength="3"><mat-error>Usa un código ISO de 3 letras.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Zona horaria IANA</mat-label><input matInput formControlName="zonaHoraria" maxlength="100"><mat-error>La zona horaria es obligatoria.</mat-error></mat-form-field>
          </div>

          <h3>Impuestos y emisión</h3>
          <p class="hint">Introduce la política de impuestos y los parámetros de emisión en formato JSON válido. Guarda los cambios para aplicar la configuración de esta empresa.</p>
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
            <div class="templates" role="list">
              @for (plantilla of plantillas(); track plantilla.tipoPlantilla) {
                <article role="listitem"><strong>{{ plantilla.tipoPlantilla }}</strong><mat-slide-toggle class="status-toggle" [checked]="plantilla.activa" [disabled]="true" [aria-label]="plantilla.activa ? 'Activa' : 'Inactiva'" title="Estado de solo lectura"></mat-slide-toggle><small>{{ plantilla.asunto }}</small></article>
              }
            </div>
          }

          @if (conflict()) {
            <div class="conflict" role="alert">
              <mat-icon>sync_problem</mat-icon>
              <span>La configuración cambió en otra sesión. Recarga antes de volver a guardar para evitar sobrescritura silenciosa.</span>
              <button mat-icon-button type="button" (click)="cargar()" aria-label="Recargar versión" title="Recargar versión" matTooltip="Recargar versión"><mat-icon aria-hidden="true">refresh</mat-icon></button>
            </div>
          }

          @if (!puedeEditar()) {
            <p class="hint readonly"><mat-icon>lock</mat-icon> Vista de solo lectura: falta el permiso Configuración: Editar.</p>
          } @else {
            <div class="actions">
              <button mat-icon-button color="primary" type="submit" [disabled]="form.invalid || saving() || confirmando() || conflict()" aria-label="Guardar configuración de la empresa" title="Guardar configuración de la empresa" matTooltip="Guardar configuración de la empresa">@if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">save</mat-icon> }</button>
            </div>
          }
        </form>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .tenant-card{margin-top:1.25rem;padding:1.25rem}.header-row,.section-title,.actions,.mail-status,.conflict,.readonly,.logo-row,.logo-actions{display:flex;align-items:center;gap:.75rem}.header-row,.section-title{justify-content:space-between;flex-wrap:wrap}h2,h3{margin:0}.tenant-form{display:grid;gap:1rem}.hint{margin:.25rem 0;opacity:.78}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.wide{grid-column:1/-1}.state{min-height:120px;display:flex;align-items:center;justify-content:center;gap:.75rem;text-align:center}.error,.conflict{color:var(--color-error,#b3261e)}.state.error{flex-wrap:wrap}.mail-status,.conflict,.readonly{padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}.mail-status.configured{color:#1b5e20}.logo-row{align-items:flex-start;flex-wrap:wrap}.tenant-logo,.logo-placeholder{width:120px;height:72px;border:1px solid rgba(0,0,0,.12);border-radius:8px;object-fit:contain;background:rgba(0,0,0,.02)}.logo-placeholder{display:grid;place-items:center}.logo-actions{flex-wrap:wrap}.templates{display:grid;gap:.5rem}.templates article{display:grid;grid-template-columns:minmax(140px,1fr) auto;gap:.25rem 1rem;padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}.templates small{grid-column:1/-1;opacity:.75}.actions{justify-content:flex-end}.readonly{width:fit-content}@media(max-width:760px){.grid{grid-template-columns:1fr}.wide{grid-column:auto}.header-row>button,.actions button,.conflict button{width:100%}.conflict{align-items:flex-start;flex-wrap:wrap}.logo-actions{width:100%}.logo-actions button{flex:1}}
  `]
})
export class EmpresaConfiguracionTenantCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly empresaService = inject(EmpresaConfiguracionService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly tema = inject(ThemeApplierService);
  readonly camposTema = CAMPOS_TEMA;
  private readonly destroyRef = inject(DestroyRef);

  readonly empresaId = this.tenant.empresaIdVerificada;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly error = signal<string | null>(null);
  readonly conflict = signal(false);
  readonly puedeVer = computed(() => this.permisos.puede('Configuracion', 'Ver'));
  readonly puedeEditar = computed(() => this.permisos.puede('Configuracion', 'Editar'));
  readonly correoConfigurado = signal(false);
  readonly logoUrl = signal<string | null>(null);
  readonly plantillas = signal<ConfigEmpresaTenant['plantillasCorreo']>([]);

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
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    rtn: ['', Validators.maxLength(40)],
    direccion: ['', Validators.maxLength(500)],
    moneda: ['HNL', [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)]],
    zonaHoraria: ['America/Tegucigalpa', [Validators.required, Validators.maxLength(100)]],
    impuestosJson: ['{}', Validators.required],
    emisionJson: ['{}', Validators.required],
    correoRemitente: ['', Validators.email],
    correoNombreRemitente: ['', Validators.maxLength(200)],
    facebook: ['', Validators.maxLength(500)],
    instagram: ['', Validators.maxLength(500)],
    whatsApp: ['', Validators.maxLength(25)],
    tema: this.fb.nonNullable.group({
      colorPrimario: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorSecundario: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorAcento: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      fondoPrincipal: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      fondoTarjetas: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      menuLateral: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      barraSuperior: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      encabezados: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      botonesPrincipales: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      textoPrincipal: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      textoSecundario: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorExito: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorAdvertencia: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorError: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorInformacion: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
    })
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
    this.correoConfigurado.set(false);
    this.logoUrl.set(null);
    this.plantillas.set([]);
    this.form.reset();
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
        if (!this.contextoCargado() && !this.error()) this.error.set('No se pudo cargar la configuración de la empresa activa.');
      })
    ).subscribe({
      next: res => {
        if (this.vigente(contexto, generation)) this.aplicar(res, contexto);
      },
      error: err => {
        if (this.vigente(contexto, generation)) this.error.set(mensajeVisible('configuracion', err.error?.message ?? 'No se pudo cargar la configuración de la empresa activa.'));
      }
    });
  }

  private vigente(contexto: TenantContextoVerificado, generation: number): boolean {
    return !this.destroyRef.destroyed && generation === this.loadGeneration && contexto === this.tenant.contextoVerificado() && this.puedeVer();
  }

  private puedeMutar(): boolean {
    return this.contextoCargado() && this.puedeEditar() && !this.loading() && !this.saving() && !this.confirmando() && !this.conflict();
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
    this.correoConfigurado.set(config.correoConfigurado);
    this.logoUrl.set(config.logoUrl ?? null);
    this.form.reset({
      nombre: config.nombre,
      rtn: config.rtn ?? '',
      direccion: config.direccion ?? '',
      moneda: config.moneda,
      zonaHoraria: config.zonaHoraria,
      impuestosJson: config.impuestosJson || '{}',
      emisionJson: config.emisionJson || '{}',
      correoRemitente: config.correoRemitente ?? '',
      correoNombreRemitente: config.correoNombreRemitente ?? '',
      facebook: config.identidadVisual?.facebook ?? '',
      instagram: config.identidadVisual?.instagram ?? '',
      whatsApp: config.identidadVisual?.whatsApp ?? '',
      tema: config.identidadVisual?.tema ?? {}
    });
    this.contextoAplicado.set(contexto);
    this.conflict.set(false);
    if (this.puedeEditar() && !this.saving()) this.form.enable({ emitEvent: false });
    this.error.set(null);
    return true;
  }

  private mutar(contexto: TenantContextoVerificado, peticion: () => Observable<ApiResponse<ConfigEmpresaTenant>>, mensaje: string, fallback: string): Promise<void> {
    const generation = this.loadGeneration;
    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    this.error.set(null);
    let recibida = false;
    return new Promise<void>(resolve => defer(peticion).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.saving.set(false);
      if (this.contextoCargado() && this.puedeEditar() && !this.conflict()) this.form.enable({ emitEvent: false });
      if (this.vigente(contexto, generation) && !recibida) {
        this.conflict.set(true);
        this.error.set(fallback);
      }
      resolve();
    })).subscribe({
      next: res => {
        recibida = true;
        if (!this.vigente(contexto, generation) || !this.puedeEditar()) return;
        if (!this.aplicar(res, contexto)) {
          this.conflict.set(true);
          return;
        }

        this.tema.aplicarTemaGuardado(contexto.empresaId);
        this.snackBar.open(mensaje, 'Cerrar', { duration: 4000 });
      },
      error: err => {
        recibida = true;
        if (!this.vigente(contexto, generation)) return;
        // A failed transport can leave an indeterminate server result. Re-read first.
        this.conflict.set(true);
        this.error.set(mensajeVisible('configuracion', err.error?.message ?? fallback));
      }
    }));
  }

  private confirmarMutacion(contexto: TenantContextoVerificado, accion: AccionConfirmacion, detalle: string,
      peticion: () => Observable<ApiResponse<ConfigEmpresaTenant>>, mensaje: string, fallback: string): Promise<void> {
    const generation = this.loadGeneration;
    const version = this.version;
    const borrador = JSON.stringify(this.form.getRawValue());
    const logo = this.logoUrl();
    return ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.vigente(contexto, generation) && this.contextoCargado() ? contexto : null,
      permisoVigente: () => this.puedeEditar() && !this.conflict(),
      datosVigentes: () => !this.loading() && !this.saving() && version === this.version &&
        logo === this.logoUrl() && borrador === JSON.stringify(this.form.getRawValue()) &&
        (accion !== 'guardar' || this.form.valid),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional(accion, 'Configuración de la empresa activa', detalle)),
      aceptar: valor => valor === true,
      ejecutar: () => this.mutar(contexto, peticion, mensaje, fallback)
    }).then(resultado => {
      if (resultado.estado === 'error-confirmacion' && this.vigente(contexto, generation))
        this.error.set('No se pudo abrir la confirmación. No se enviaron cambios.');
    });
  }

  guardar(): Promise<void> | void {
    if (!this.puedeMutar() || this.form.invalid) return;
    const contexto = this.tenant.contextoVerificado();
    if (!contexto) return;
    if (!this.jsonValido('impuestosJson') || !this.jsonValido('emisionJson')) return;
    const value = this.form.getRawValue();
    const nombre = value.nombre?.trim(), zonaHoraria = value.zonaHoraria?.trim();
    if (!nombre || !zonaHoraria) return;
    const visualModificado = this.form.controls.facebook.dirty || this.form.controls.instagram.dirty ||
      this.form.controls.whatsApp.dirty || this.form.controls.tema.dirty;
    const version = this.version;
    return this.confirmarMutacion(contexto, 'guardar', 'Los cambios se guardarán únicamente para la empresa activa.', () => this.empresaService.updateTenant(contexto.empresaId, {
      ...(visualModificado ? { identidadVisual: {
        facebook: value.facebook?.trim() || null,
        instagram: value.instagram?.trim() || null,
        whatsApp: value.whatsApp?.trim() || null,
        tema: value.tema
      } } : {}),
      nombre,
      rtn: value.rtn?.trim() || null,
      direccion: value.direccion?.trim() || null,
      moneda: value.moneda!.trim().toUpperCase(),
      zonaHoraria,
      impuestosJson: value.impuestosJson!.trim(),
      emisionJson: value.emisionJson!.trim(),
      correoRemitente: value.correoRemitente?.trim() || null,
      correoNombreRemitente: value.correoNombreRemitente?.trim() || null,
      version
    }), 'Configuración de la empresa actualizada.', 'No se pudo guardar la configuración de la empresa activa.');
  }

  subirLogo(event: Event): Promise<void> | void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const contexto = this.tenant.contextoVerificado();
    if (!file || !contexto || !this.puedeMutar()) return;
    return this.confirmarMutacion(contexto, 'guardar', 'Se cargará el logo seleccionado de esta empresa y se recargará su configuración. Guarda antes cualquier otro cambio pendiente.', () => this.empresaService.updateTenantLogo(contexto.empresaId, file),
      'Logo de la empresa actualizado.', 'No se pudo actualizar el logo de la empresa.');
  }

  eliminarLogo(): Promise<void> | void {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !this.puedeMutar() || !this.logoUrl()) return;
    return this.confirmarMutacion(contexto, 'eliminar', 'Se quitará el logo de esta empresa y se recargará su configuración. Guarda antes cualquier otro cambio pendiente.', () => this.empresaService.restaurarTenantLogo(contexto.empresaId),
      'Logo de la empresa eliminado.', 'No se pudo eliminar el logo de la empresa.');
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
