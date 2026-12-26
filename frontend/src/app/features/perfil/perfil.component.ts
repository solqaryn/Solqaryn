import { ContactosRecuperacionComponent } from '../../shared/recuperacion/contactos-recuperacion.component';
import {LocalizacionPersonalCardComponent} from "../../shared/localizacion/localizacion-personal-card.component";
import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { DocumentoSelectorComponent } from '../../shared/documentos/documento-selector.component';
import { ViewChild } from '@angular/core';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { Component, OnDestroy, OnInit, DestroyRef, inject, signal, computed, effect, untracked, ChangeDetectionStrategy, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PerfilService } from '../../services/perfil.service';
import { Perfil } from '../../core/models/perfil.model';
import { AuthService } from '../../core/auth/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, defer, of, take, switchMap, map, defaultIfEmpty, finalize } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { ApiResponse } from '../../core/models/api-response.model';

function passwordsIguales(control: AbstractControl): ValidationErrors | null {
  const nueva = control.get('passwordNueva')?.value;
  const confirmacion = control.get('passwordConfirmacion')?.value;
  return nueva && confirmacion && nueva !== confirmacion ? { noCoincide: true } : null;
}

const PASSWORD_SEGURA = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;
const USUARIO_VALIDO = /^[a-zA-Z0-9._-]{3,50}$/;
const TIPOS_FOTO = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FOTO_BYTES = 5 * 1024 * 1024;

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [ContactosRecuperacionComponent, LocalizacionPersonalCardComponent, FechaRegionalPipe, DocumentoSelectorComponent, TelefonoReglaSelectorComponent, MatTooltipModule,
    CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule
  ],
  templateUrl: './perfil.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './perfil.component.scss'
})
export class PerfilComponent implements OnInit, OnDestroy {
  @ViewChild("selectorDocumento") selectorDocumento?:DocumentoSelectorComponent;
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  private readonly fb = inject(FormBuilder);
  private readonly router=inject(Router,{optional:true});
  private readonly destroyRef = inject(DestroyRef);
  private carga = 0;
  private inicializado = false;
  private generacionCarga: number | null = null;
  private autenticadaCarga = false;
  private readonly perfilDatos = signal<Perfil | null>(null);
  private readonly generacionPerfil = signal<number | null>(null);
  private previewObjectUrl: string | null = null;

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly cambiandoPassword = signal(false);
  readonly subiendoFoto = signal(false);
  readonly eliminandoFoto = signal(false);
  readonly perfil = computed(() => {
    const p = this.perfilDatos();
    return p && this.generacionPerfil() === this.auth.generacionSesion() &&
      this.auth.isAuthenticated() && p.id === this.idSesion() ? p : null;
  });
  readonly fotoSeleccionada = signal<File | null>(null);
  readonly fotoPreviewUrl = signal<string | null>(null);

  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly errorPassword = signal<string | null>(null);
  readonly successPassword = signal<string | null>(null);
  readonly errorFoto = signal<string | null>(null);

  get contactosRecuperacionApi(){return this.perfilService.contactosRecuperacion;}
  identidadRecuperacion(){const p=this.perfil();return p?String(p.id)+":"+this.auth.generacionSesion():"";}

  readonly formPerfil = this.fb.group({
    nombreUsuario: ['', [Validators.required, Validators.pattern(USUARIO_VALIDO)]],
    nombreCompleto: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    telefono: ['', [Validators.maxLength(64)]]
  });

  readonly formPassword = this.fb.group({
    passwordActual: ['', Validators.required],
    passwordNueva: ['', [Validators.required, Validators.pattern(PASSWORD_SEGURA),control=>typeof control.value==='string'&&new TextEncoder().encode(control.value).length>72?{longitudBytes:true}:null]],
    passwordConfirmacion: ['', Validators.required]
  }, { validators: passwordsIguales });

  constructor(
    private readonly perfilService: PerfilService,
    private readonly auth: AuthService,
    private readonly snackBar: MatSnackBar
  ) {
    effect(() => {
      const generacion = this.auth.generacionSesion();
      const autenticada = this.auth.isAuthenticated();
      untracked(() => {
        if (!this.inicializado || (generacion === this.generacionCarga && autenticada === this.autenticadaCarga)) return;
        ++this.carga;
        this.saving.set(false);
        this.subiendoFoto.set(false);
        this.eliminandoFoto.set(false);
        this.cambiandoPassword.set(false);
        this.cargarPerfil();
      });
    });
  }

  ngOnInit(): void {
    this.inicializado = true;
    this.cargarPerfil();
  }

  ngOnDestroy(): void {
    this.liberarPreview();
    this.formPassword.reset();
  }

  ocupado(): boolean {
    return this.confirmando() || this.loading() || this.saving() || this.cambiandoPassword() || this.subiendoFoto() || this.eliminandoFoto();
  }

  private vigente(generacion: number): boolean {
    return !this.destroyRef.destroyed && this.auth.isAuthenticated() && this.auth.generacionSesion() === generacion;
  }

  // The JWT's id is a UI consistency check, not an authorization decision.
  // The server continues to validate the signature and current account.
  private idSesion(): number | null {
    try {
      const parte = this.auth.getToken()?.split('.')[1];
      if (!parte) return null;
      const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
      const datos = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
      const valor = datos?.id;
      if (typeof valor !== 'number' && (typeof valor !== 'string' || !/^[1-9]\d*$/.test(valor))) return null;
      const id = Number(valor);
      return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
    } catch {
      return null;
    }
  }

  cargarPerfil(): void {
    if (this.saving() || this.cambiandoPassword() || this.subiendoFoto() || this.eliminandoFoto()) return;
    const generacion = this.auth.generacionSesion();
    const carga = ++this.carga;
    this.generacionCarga = generacion;
    this.autenticadaCarga = this.auth.isAuthenticated();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.errorPassword.set(null);
    this.successPassword.set(null);
    this.errorFoto.set(null);
    this.perfilDatos.set(null);
    this.generacionPerfil.set(null);
    this.formPerfil.reset();
    this.formPassword.reset();
    this.limpiarFoto();
    if (!this.vigente(generacion) || this.idSesion() === null) {
      this.loading.set(false);
      this.errorMessage.set('No se pudo confirmar la sesión del perfil.');
      return;
    }
    const actual = () => this.vigente(generacion) && carga === this.carga;
    this.perfilService.get().pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (actual()) this.loading.set(false);
      })).subscribe({
      next: res => {
        if (!actual()) return;
        if (!res?.success || !this.aplicarPerfil(res.data, generacion))
          this.errorMessage.set('No se pudo confirmar la identidad del perfil.');
      },
      error: () => {
        if (actual()) this.errorMessage.set('No se pudo cargar el perfil. Reintenta la consulta.');
      }
    });
  }

  private confirmarPerfil(accion: AccionConfirmacion, detalle: string, datosVigentes: () => boolean,
    ejecutar: () => Promise<void>): Promise<void> {
    const generacion = this.auth.generacionSesion();
    const perfil = this.perfil();
    const carga = this.carga;
    return ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.vigente(generacion) && this.carga === carga && this.perfil()?.id === perfil?.id && perfil ? generacion : null,
      permisoVigente: () => !!this.perfil() && !this.loading() && !this.saving() && !this.cambiandoPassword() && !this.subiendoFoto() && !this.eliminandoFoto(),
      datosVigentes: () => this.perfil() === perfil && datosVigentes(),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional(accion, 'Mi perfil', detalle)),
      aceptar: valor => valor === true,
      ejecutar
    }).then(resultado => {
      if (resultado.estado === 'error-confirmacion' && this.vigente(generacion))
        this.errorMessage.set('No se pudo abrir la confirmación. No se enviaron cambios.');
    });
  }

  guardarPerfil(): Promise<void> | void {
    if (this.ocupado() || !this.perfil()) return;
    if (this.formPerfil.invalid) {
      this.formPerfil.markAllAsTouched();
      return;
    }
    const valor = this.formPerfil.getRawValue();
    const nombreUsuario = (valor.nombreUsuario ?? '').trim();
    const nombreCompleto = (valor.nombreCompleto ?? '').trim().replace(/\s+/g, ' ');
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const telefonoActual=()=>this.selectorTelefono?.resultado(this.formPerfil.controls.telefono.value,this.perfil()?.telefonoE164)
      ?? resolverEdicionTelefono(this.formPerfil.controls.telefono.value,this.perfil()?.telefonoE164,undefined);
    const tel=telefonoActual();
    const doc=this.selectorDocumento?.resultado();
    if(doc&&!doc.valido){this.errorMessage.set(doc.motivo);return;}
    if(!tel.valido){this.errorMessage.set('Selecciona un país y un prefijo válidos para el teléfono.');return;}
    if (!USUARIO_VALIDO.test(nombreUsuario) || nombreCompleto.length < 3 || nombreCompleto.length > 150) {
      this.errorMessage.set('Revisa el nombre de usuario y el nombre completo.');
      return;
    }
    return this.confirmarPerfil('guardar', 'Se actualizarán los datos de tu perfil personal.',
      () => this.formPerfil.valid && valor.nombreUsuario === this.formPerfil.controls.nombreUsuario.value &&
        valor.nombreCompleto === this.formPerfil.controls.nombreCompleto.value && JSON.stringify(tel)===JSON.stringify(telefonoActual()) && JSON.stringify(doc)===JSON.stringify(this.selectorDocumento?.resultado()), () => this.mutarPerfil(
      () => this.perfilService.update({nombreUsuario, nombreCompleto,...(tel.entrada?{telefonoEntrada:tel.entrada}:{}),...(doc?.entrada?{documentoEntrada:doc.entrada}:{})}),
      p => p.nombreUsuario === nombreUsuario && p.nombreCompleto === nombreCompleto && (!tel.entrada || (p.telefonoE164??null)===(tel.e164??null)) && (!doc?.entrada || p.documentoRegistrado===!doc.entrada.eliminar),
      this.saving, 'No se confirmó el perfil actualizado. Consulta el perfil antes de volver a guardar.',
      () => {
        this.successMessage.set('Perfil actualizado y verificado correctamente.');
        this.snackBar.open('Perfil actualizado.', 'Cerrar', {duration: 4000});
      }));
  }

  seleccionarFoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    input.value = '';
    if (this.ocupado() || !this.perfil() || !archivo) return;
    this.errorFoto.set(null);
    this.limpiarFoto();
    if (!TIPOS_FOTO.has(archivo.type) || !/\.(jpe?g|png|webp)$/i.test(archivo.name)) {
      this.errorFoto.set('La fotografía debe ser JPG, PNG o WebP.');
      return;
    }
    if (archivo.size === 0 || archivo.size > MAX_FOTO_BYTES) {
      this.errorFoto.set('Selecciona una fotografía no vacía de hasta 5 MB.');
      return;
    }
    this.previewObjectUrl = URL.createObjectURL(archivo);
    this.fotoPreviewUrl.set(this.previewObjectUrl);
    this.fotoSeleccionada.set(archivo);
  }

  cancelarFoto(): Promise<void> | void {
    const foto = this.fotoSeleccionada();
    if (this.ocupado() || !foto || !this.perfil()) return;
    return this.confirmarPerfil('cancelar', 'Se descartará solo la fotografía seleccionada, sin modificar el perfil guardado.',
      () => this.fotoSeleccionada() === foto, async () => {
        this.limpiarFoto();
        this.errorFoto.set(null);
      });
  }

  subirFoto(): Promise<void> | void {
    const foto = this.fotoSeleccionada(), anterior = this.perfil();
    if (!foto || this.ocupado() || !anterior) return;
    this.errorFoto.set(null);
    return this.confirmarPerfil('guardar', 'Se sustituirá la fotografía de tu perfil personal.',
      () => this.fotoSeleccionada() === foto, () => this.mutarPerfil(
      () => this.perfilService.actualizarFoto(foto),
      p => !!p.fotoPerfilUrl?.trim() && p.fotoPerfilUrl !== anterior.fotoPerfilUrl,
      this.subiendoFoto, 'No se confirmó la fotografía. Consulta el perfil antes de seleccionar otra imagen.',
      () => {
        this.limpiarFoto();
        this.snackBar.open('Fotografía actualizada.', 'Cerrar', {duration: 4000});
      }));
  }

  eliminarFoto(): Promise<void> | void {
    if (!this.perfil()?.fotoPerfilUrl || this.ocupado()) return;
    this.errorFoto.set(null);
    const foto = this.perfil()?.fotoPerfilUrl;
    return this.confirmarPerfil('eliminar', 'Se quitará la fotografía actual de tu perfil personal.',
      () => this.perfil()?.fotoPerfilUrl === foto, () => this.mutarPerfil(
      () => this.perfilService.eliminarFoto(),
      p => !p.fotoPerfilUrl,
      this.eliminandoFoto, 'No se confirmó la eliminación. Consulta el perfil antes de reintentar.',
      () => {
        this.limpiarFoto();
        this.snackBar.open('Fotografía eliminada.', 'Cerrar', {duration: 4000});
      }));
  }

  private mutarPerfil(solicitud: () => Observable<ApiResponse<Perfil>>,
                      esperado: (perfil: Perfil) => boolean, estado: WritableSignal<boolean>,
                      mensajeFallo: string, confirmado: () => void): Promise<void> {
    const generacion = this.auth.generacionSesion();
    if (!this.vigente(generacion) || !this.perfil()) return Promise.resolve();
    estado.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const valido = (p: Perfil) => this.perfilValido(p) && esperado(p);
    const fallo = () => {
      if (!this.vigente(generacion)) return;
      // A write may have committed despite a lost response. Never retry it
      // automatically or leave a stale profile available for another write.
      this.perfilDatos.set(null);
      this.generacionPerfil.set(null);
      this.limpiarFoto();
      this.formPassword.reset();
      this.errorMessage.set(mensajeFallo);
    };
    return new Promise<void>(resolve => defer(solicitud).pipe(take(1), switchMap(res => {
      if (!this.vigente(generacion) || !res?.success || !valido(res.data)) return of(null);
      const ack = res.data;
      return this.perfilService.get().pipe(take(1), map(read =>
        this.vigente(generacion) && read?.success && valido(read.data) && this.mismoPerfil(read.data, ack)
          ? read.data : null), defaultIfEmpty(null));
    }), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
    finalize(() => { if (this.vigente(generacion)) estado.set(false); resolve(); })).subscribe({
      next: p => {
        if (!this.vigente(generacion)) return;
        if (!p || !this.aplicarPerfil(p, generacion)) { fallo(); return; }
        confirmado();
      },
      error: fallo
    }));
  }

  cambiarPassword(): Promise<void> | void {
    if (this.ocupado() || !this.perfil()) return;
    if (this.formPassword.invalid) {
      this.formPassword.markAllAsTouched();
      return;
    }
    const generacion = this.auth.generacionSesion();
    const valor = this.formPassword.getRawValue();
    this.errorPassword.set(null);
    this.successPassword.set(null);
    if (valor.passwordActual === valor.passwordNueva) {
      this.errorPassword.set('La nueva contraseña debe ser diferente de la actual.');
      return;
    }
    return this.confirmarPerfil('guardar', 'Se cambiará tu contraseña de acceso. No se mostrará ninguna contraseña en esta confirmación.',
      () => this.formPassword.valid && valor.passwordActual === this.formPassword.controls.passwordActual.value &&
        valor.passwordNueva === this.formPassword.controls.passwordNueva.value &&
        valor.passwordConfirmacion === this.formPassword.controls.passwordConfirmacion.value,
      () => new Promise<void>(resolve => {
    this.cambiandoPassword.set(true);
    defer(() => this.perfilService.cambiarPassword({
      passwordActual: valor.passwordActual!,
      passwordNueva: valor.passwordNueva!
    })).pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (this.vigente(generacion)) {
          this.cambiandoPassword.set(false);
          this.formPassword.reset();
        }
        resolve();
      })).subscribe({
      next: res => {
        if (!this.vigente(generacion)) return;
        if (!res?.success) {
          this.errorPassword.set('No se confirmó el cambio de contraseña. Verifica tu acceso antes de reintentar.');
          return;
        }
        this.successPassword.set('Contraseña actualizada correctamente.');
        this.snackBar.open('Contraseña actualizada. Inicia sesión de nuevo.', 'Cerrar', {duration: 4000});
        this.formPassword.reset();this.auth.logout?.();void this.router?.navigate(['/login']);
      },
      error: err => {
        if (!this.vigente(generacion)) return;
        this.errorPassword.set(err?.status === 400 && typeof err.error?.message === 'string'
          ? err.error.message : 'No se confirmó el cambio de contraseña. Verifica tu acceso antes de reintentar.');
      }
    });
      }));
  }

  fotoVisible(): string | null {
    const p = this.perfil();
    return p ? this.fotoPreviewUrl() || p.fotoPerfilUrl || null : null;
  }

  iniciales(): string {
    const nombre = this.perfil()?.nombreCompleto?.trim() || this.auth.nombreCompleto() || 'Usuario';
    return nombre.split(/\s+/).slice(0, 2).map(parte => parte.charAt(0).toUpperCase()).join('');
  }

  private perfilValido(p: Perfil): boolean {
    return !!p && Number.isSafeInteger(p.id) && p.id > 0 && p.id === this.idSesion() &&
      typeof p.nombreUsuario === 'string' && !!p.nombreUsuario.trim() &&
      typeof p.nombreCompleto === 'string' && !!p.nombreCompleto.trim() &&
      typeof p.rol === 'string' && !!p.rol.trim() &&
      typeof p.fechaCreacion === 'string' && Number.isFinite(Date.parse(p.fechaCreacion)) &&
      (p.fotoPerfilUrl == null || typeof p.fotoPerfilUrl === 'string');
  }

  private mismoPerfil(a: Perfil, b: Perfil): boolean {
    return a.id === b.id && a.nombreUsuario === b.nombreUsuario && a.nombreCompleto === b.nombreCompleto &&
      (a.telefonoE164??null)===(b.telefonoE164??null) && !!a.documentoRegistrado===!!b.documentoRegistrado && a.rol === b.rol && (a.fotoPerfilUrl || null) === (b.fotoPerfilUrl || null) &&
      Date.parse(a.fechaCreacion) === Date.parse(b.fechaCreacion);
  }

  private aplicarPerfil(perfil: Perfil, generacion: number): boolean {
    if (!this.vigente(generacion) || !this.perfilValido(perfil)) return false;
    this.perfilDatos.set(perfil);
    this.generacionPerfil.set(generacion);
    this.formPerfil.patchValue({
      nombreUsuario: perfil.nombreUsuario,
      nombreCompleto: perfil.nombreCompleto,
      telefono: perfil.telefonoE164 ?? ""
    });
    this.selectorTelefono?.reset();this.selectorDocumento?.reset();
    this.auth.actualizarIdentidad(perfil);
    return true;
  }

  private limpiarFoto(): void {
    this.fotoSeleccionada.set(null);
    this.liberarPreview();
  }

  private liberarPreview(): void {
    if (this.previewObjectUrl) URL.revokeObjectURL(this.previewObjectUrl);
    this.previewObjectUrl = null;
    this.fotoPreviewUrl.set(null);
  }
}
