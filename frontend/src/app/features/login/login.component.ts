import { Component, DestroyRef, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HttpErrorResponse } from '@angular/common/http';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/auth/auth.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { SessionActivityService } from '../../core/auth/session-activity.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ApiAvailabilityService } from '../../core/auth/api-availability.service';
import { TenantSelectorComponent } from '../../core/auth/tenant-selector.component';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    TenantSelectorComponent
],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  readonly authService = inject(AuthService);
  readonly tenantContext = inject(TenantContextService);
  readonly disponibilidad = inject(ApiAvailabilityService);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly sessionActivity = inject(SessionActivityService);
  readonly identidad = inject(EmpresaIdentidadService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private contextoNavegacion: TenantContextoVerificado | null = null;

  readonly loading = signal(false);
  // Keep the selector mounted while the confirmed company's preference is saved.
  readonly esperandoSeleccion = signal(true);
  // This route intent only controls presentation, never tenant authority.
  readonly seleccionManual = this.route.snapshot.queryParamMap.get('seleccion') === 'manual';
  // A global denial must not initialize a preference write without user intent.
  readonly seleccionSolicitadaTrasErrorGlobal = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly hidePassword = signal(true);
  private readonly logoFallido = signal<string | null>(null);
  readonly logoVisible = computed(() => {
    const logo = this.identidad.logoUrl();
    return logo && logo !== this.logoFallido() ? logo : null;
  });

  ocultarLogoFallido(logo: string): void {
    if (this.identidad.logoUrl() === logo) this.logoFallido.set(logo);
  }
  readonly errorPlataforma = signal<string | null>(this.route.snapshot.queryParamMap.get('plataforma') === 'denegado'
    ? 'Tu sesión no posee autoridad global de SOLQARYN. Accede únicamente a una empresa autorizada.'
    : this.route.snapshot.queryParamMap.get('plataforma') === 'no-disponible'
      ? 'No se pudo verificar la autoridad global con el servidor. Intenta nuevamente.'
      : null);

  readonly form = this.fb.group({
    nombreUsuario: ['', [Validators.required, Validators.maxLength(50)]],
    password: ['', [Validators.required, Validators.maxLength(128)]]
  });

  constructor() {
    this.identidad.usarPlataforma();

    if (this.authService.isAuthenticated()) {
      if (this.errorPlataforma()) {
        // Un 403 global debe permanecer visible, sin navegación automática al ERP.
        this.permisosRuntime.limpiar();
      } else if (this.tenantContext.tieneContextoVerificado()) {
        this.esperandoSeleccion.set(false);
        this.redirigirSegunPermisos();
      } else {
        this.permisosRuntime.limpiar();
      }
      return;
    }

    const mensaje = this.sessionActivity.tomarMensajePendiente();
    if (mensaje) this.errorMessage.set(mensaje);
  }

  submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.esperandoSeleccion.set(true);
    // A new login cannot inherit the previous account's local company intent.
    // TenantSelector is the only coordinator: list -> personal preference -> GET.
    this.tenantContext.limpiar();
    this.permisosRuntime.limpiar();

    const valor = this.form.getRawValue();
    this.authService.login({
      nombreUsuario: valor.nombreUsuario!.trim(),
      password: valor.password!
    }).subscribe({
      next: () => {
        this.sessionActivity.limpiarMensajePendiente();
        this.sessionActivity.iniciar();
        this.permisosRuntime.limpiar();
        this.loading.set(false);
        // The authenticated template mounts the selector. No parallel selection,
        // browser-hint fallback or navigation before server-side confirmation.
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(this.obtenerMensajeLogin(err));
      }
    });
  }

  entrarPlataforma(): void {
    if (!this.authService.isAuthenticated()) return;
    this.router.navigateByUrl('/plataforma');
  }

  tenantConfirmado(): void {
    if (!this.tenantContext.tieneContextoVerificado()) return;
    this.esperandoSeleccion.set(false);
    // La confirmación automática del selector no debe ocultar un 403 global.
    if (this.errorPlataforma()) return;
    this.redirigirSegunPermisos();
  }

  continuarEmpresaAutorizada(): void {
    if (!this.tenantContext.tieneContextoVerificado() || this.esperandoSeleccion()) return;
    // Salida EXPLÍCITA del error global, nunca concesión de rol de plataforma.
    this.errorPlataforma.set(null);
    this.redirigirSegunPermisos();
  }

  private obtenerMensajeLogin(err: HttpErrorResponse): string {
    if ([0, 502, 503, 504].includes(err.status)) {
      return 'El servidor está temporalmente no disponible. Intentamos reconectar, pero aún no responde. Espera un momento y vuelve a intentarlo.';
    }

    const mensajeBackend = typeof err.error?.message === 'string'
      ? err.error.message.trim()
      : '';

    if (mensajeBackend) return mensajeBackend;

    if (err.status === 0) {
      return 'No fue posible conectar con el servidor. Verifica tu conexión e intenta nuevamente.';
    }

    if (err.status === 401) {
      return 'El nombre de usuario o la contraseña son incorrectos.';
    }

    if (err.status === 403) {
      return 'La cuenta no tiene autorización para ingresar al sistema.';
    }

    if (err.status >= 500) {
      return 'El servidor no pudo procesar el inicio de sesión. Intenta nuevamente en unos minutos.';
    }

    return 'No se pudo iniciar sesión. Revisa los datos ingresados e intenta nuevamente.';
  }

  private redirigirSegunPermisos(): void {
    const contexto = this.tenantContext.contextoParaPermisos();
    if (!contexto) {
      this.contextoNavegacion = null;
      this.loading.set(false);
      this.permisosRuntime.limpiar();
      return;
    }
    // A repeated confirmation must not start a second route transition.
    if (this.contextoNavegacion === contexto) return;
    this.contextoNavegacion = contexto;
    this.loading.set(true);

    const navegar = (ruta: string) => {
      if (this.contextoNavegacion !== contexto) return;
      this.loading.set(false);
      if (this.tenantContext.contextoParaPermisos() !== contexto || this.errorPlataforma()) {
        this.contextoNavegacion = null;
        return;
      }
      // A failure to navigate permits an explicit retry for the same context.
      const liberar = () => {
        if (this.contextoNavegacion === contexto) this.contextoNavegacion = null;
      };
      void this.router.navigateByUrl(ruta, { replaceUrl: true })
        .then(ok => { if (!ok) liberar(); }, liberar);
    };

    this.permisosRuntime.cargar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => navegar(this.permisosRuntime.rutaInicialPermitida() ?? '/perfil'),
      error: () => navegar('/perfil')
    });
  }
}
