import { Component, DestroyRef, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty } from 'rxjs';

import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { RecuperarPasswordComponent, TransporteRecuperacion, RespuestaRecuperacion } from '../../shared/recuperacion/recuperar-password.component';
import { tomarFragmentoRecuperacion } from '../../shared/recuperacion/recuperacion-fragmento';
import { environment } from '../../../environments/environment';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/auth/auth.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { SessionActivityService } from '../../core/auth/session-activity.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    RecuperarPasswordComponent,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatProgressSpinnerModule
],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  readonly authService = inject(AuthService);
  readonly tenantContext = inject(TenantContextService);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly sessionActivity = inject(SessionActivityService);
  readonly identidad = inject(EmpresaIdentidadService);
  private readonly logoLoginFallido = signal('');
  readonly logoLogin = computed(() => {
    if (!this.identidad.identidadVigente(null)) return '';
    const logo=this.identidad.logoUrl().trim();
    if(!logo||logo===this.logoLoginFallido()||/[\x00-\x20\x7f\\]/.test(logo))return '';
    if(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(logo)||/^\/(?!\/)[^\\]*$/.test(logo))return logo;
    try{const url=new URL(logo);return url.protocol==='https:'&&!url.username&&!url.password?logo:'';}catch{return '';}
  });
  reportarErrorLogoLogin(url:string):void { this.logoLoginFallido.set(url); }
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private contextoRedireccion: TenantContextoVerificado | null = null;

  enlaceRecuperacion = tomarFragmentoRecuperacion(window.location,window.history);
  readonly recuperar = signal(!!this.enlaceRecuperacion);
  private readonly httpAnonimo = new HttpClient(inject(HttpBackend));
  readonly transporteRecuperacion:TransporteRecuperacion=(op,body)=>this.httpAnonimo.post<RespuestaRecuperacion>(`${environment.apiUrl}/auth/recuperacion/${op}`,body,{withCredentials:false});
  cerrarRecuperacion(restablecida:boolean):void {
    this.enlaceRecuperacion=null;this.recuperar.set(false);this.form.controls.password.reset();
    if(restablecida){this.authService.logout();this.tenantContext.limpiar();this.permisosRuntime.limpiar();this.avisoRecuperacion.set('Contraseña actualizada. Inicia sesión nuevamente.');}
  }
  readonly avisoRecuperacion=signal('');
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly hidePassword = signal(true);

  readonly form = this.fb.group({
    nombreUsuario: ['', [Validators.required, Validators.maxLength(50)]],
    password: ['', [Validators.required, Validators.maxLength(128)]]
  });

  constructor() {
    this.identidad.usarPlataforma();
    if(this.recuperar())return;
    if (new URLSearchParams(window.location.search).get('acceso') === 'empresa') {
      this.loading.set(true);
      this.tenantContext.limpiar(); this.permisosRuntime.limpiar();
      this.authService.loginDesdeEmpresa().pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
        next: res => { if(!res||!res.data.empresaEntradaId){this.fallarEntrada();return;}
          this.sessionActivity.limpiarMensajePendiente(); this.sessionActivity.iniciar();
          this.confirmarEntrada(res.data.empresaEntradaId);
        }, error:()=>this.fallarEntrada()
      });
      return;
    }
    if (this.authService.isAuthenticated() && this.authService.sesionPlataforma()) {
      this.entrarPlataforma(); return;
    }
    const entrada = this.authService.empresaEntradaId?.();
    if (this.authService.isAuthenticated() && entrada) {
      this.loading.set(true);this.confirmarEntrada(entrada);return;
    }

    if (this.authService.isAuthenticated()) {
      if (this.tenantContext.tieneContextoVerificado()) {
        this.redirigirSegunPermisos();
      } else {
        // Nunca reutilizar una empresa elegida por una sesión antigua.
        this.authService.logout(); this.tenantContext.limpiar(); this.permisosRuntime.limpiar();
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

    this.contextoRedireccion = null;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.hidePassword.set(true);

    this.tenantContext.limpiar(); this.permisosRuntime.limpiar();
    const valor = this.form.getRawValue();
    let emitido = false;
    this.authService.login({
      nombreUsuario: valor.nombreUsuario!.trim(),
      password: valor.password!
    }, true).subscribe({
      next: res => {
        emitido = true;
        if (this.destroyRef.destroyed) return;
        this.sessionActivity.limpiarMensajePendiente();
        this.sessionActivity.iniciar();
        this.permisosRuntime.limpiar();
        // La actividad puede cerrar una sesión caducada antes de la selección.
        if (!this.authService.isAuthenticated() || this.authService.isTokenExpired()) {
          this.loading.set(false);
          return;
        }

        if (res.data.sesionPlataforma === true && this.authService.sesionPlataforma()) {
          this.entrarPlataforma(); return;
        }
        const empresa = res.data.empresaEntradaId;
        if (empresa && empresa === this.authService.empresaEntradaId()) {
          this.confirmarEntrada(empresa); return;
        }
        this.fallarEntrada();
      },
      error: (err: HttpErrorResponse) => {
        if (this.destroyRef.destroyed) return;
        this.loading.set(false);
        this.errorMessage.set(this.obtenerMensajeLogin(err));
      },
      complete: () => {
        // Una respuesta obsoleta puede completar sin emitir tras otro login/logout.
        if (!emitido && !this.destroyRef.destroyed) this.loading.set(false);
      }
    });
  }

  private entrarPlataforma(): void {
    this.tenantContext.limpiar(); this.permisosRuntime.limpiar();
    this.loading.set(true);
    void this.router.navigateByUrl('/plataforma', { replaceUrl: true }).finally(() => {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    });
  }

  private confirmarEntrada(empresa:number):void {
    this.tenantContext.seleccionarEmpresa(empresa).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res=>{if(res && this.tenantContext.tieneContextoVerificado())this.redirigirSegunPermisos();else this.fallarEntrada();},
      error:()=>this.fallarEntrada()
    });
  }

  private fallarEntrada():void {
    this.authService.logout();this.tenantContext.limpiar();this.permisosRuntime.limpiar();
    this.loading.set(false);this.errorMessage.set('No fue posible verificar el acceso. Vuelve a ingresar desde la dirección de tu empresa.');
    void this.router.navigate([], {queryParams:{acceso:null},queryParamsHandling:'merge',replaceUrl:true});
  }

  tenantConfirmado(): void {
    if (!this.tenantContext.tieneContextoVerificado()) return;
    this.redirigirSegunPermisos();
  }

  private obtenerMensajeLogin(err: HttpErrorResponse): string {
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
    if (this.destroyRef.destroyed) return;
    const contexto = this.tenantContext.contextoVerificado();
    if (!contexto) {
      this.contextoRedireccion = null;
      this.loading.set(false);
      this.permisosRuntime.limpiar();
      return;
    }

    // Una misma membresía sólo puede iniciar una carga y una navegación.
    if (this.contextoRedireccion === contexto) return;
    this.contextoRedireccion = contexto;
    this.loading.set(true);
    const completar = (autorizado: boolean) => {
      if (this.destroyRef.destroyed || this.contextoRedireccion !== contexto) return;
      if (this.tenantContext.contextoVerificado() !== contexto) {
        this.contextoRedireccion = null;
        this.loading.set(false);
        return;
      }
      if (this.authService.isTokenExpired()) {
        this.contextoRedireccion = null;
        this.loading.set(false);
        this.tenantContext.limpiar();
        this.permisosRuntime.limpiar();
        this.sessionActivity.cerrarPor401();
        return;
      }
      this.loading.set(false);
      const ruta = autorizado ? this.permisosRuntime.rutaInicialPermitida() ?? '/perfil' : '/perfil';
      void this.router.navigateByUrl(ruta, { replaceUrl: true });
    };
    this.permisosRuntime.cargar().pipe(defaultIfEmpty(false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: completar,
      error: () => completar(false)
    });
  }
}
