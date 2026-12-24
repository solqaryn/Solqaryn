import { Directive, DestroyRef, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppAlertService } from '../alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from './confirmacion-institucional';

/**
 * Apertura iniciada mediante una acción explícita de alta/edición, no un guard.
 * Los enlaces de consulta y la entrada directa a una URL conservan su contrato.
 * La autorización efectiva sigue en el guard y la API.
 */
@Directive({
  selector: 'button[appAperturaRutaInstitucional]',
  standalone: true,
  host: {
    '(click)': 'abrir($event)',
    '[attr.aria-busy]': 'pendiente() ? "true" : null'
  }
})
export class AperturaRutaInstitucionalDirective {
  readonly destino = input.required<string | readonly (string | number)[]>({alias:'appAperturaRutaInstitucional'});
  readonly modulo = input.required<string>({alias:'moduloApertura'});
  readonly accion = input.required<'Crear' | 'Editar'>({alias:'accionApertura'});
  readonly pendiente = signal(false);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly inicial = this.tenant.contextoVerificado();

  async abrir(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.pendiente() || this.destroyRef.destroyed) return;
    const modulo=this.modulo(), accion=this.accion();
    const comandos = (destino: string | readonly (string | number)[]) =>
      typeof destino === 'string' ? [destino] : [...destino];
    const ruta = comandos(this.destino());
    if (!ruta.length || typeof ruta[0] !== 'string' || !ruta[0].startsWith('/') || ruta[0].startsWith('//')) return;
    const tree = this.router.createUrlTree(ruta);
    const url = this.router.serializeUrl(tree);
    const permiso = () => !this.destroyRef.destroyed && !!this.inicial &&
      this.inicial===this.tenant.contextoVerificado() &&
      modulo===this.modulo() && accion===this.accion() && this.permisos.puede(modulo,accion);
    await ejecutarConfirmacionInstitucional({
      ocupado:this.pendiente,
      autoridad:()=>this.tenant.contextoVerificado(),
      permisoVigente:permiso,
      datosVigentes:()=>url===this.router.serializeUrl(this.router.createUrlTree(comandos(this.destino()))),
      solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(accion==='Crear'?'abrirAlta':'editar',
        accion==='Crear'?'Nuevo registro':'Registro seleccionado',
        'Se abrirá el formulario de la empresa activa. Aún no se guardará ningún cambio.')),
      aceptar:respuesta=>respuesta===true,
      ejecutar:async()=>this.router.navigateByUrl(tree)
    });
  }
}
