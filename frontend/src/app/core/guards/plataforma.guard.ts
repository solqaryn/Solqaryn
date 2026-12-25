import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { TenantContextService } from '../auth/tenant-context.service';
import { PermisosRuntimeService } from '../auth/permisos-runtime.service';
import { EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';

export const plataformaGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const tenant = inject(TenantContextService);
  const permisos = inject(PermisosRuntimeService);
  const router = inject(Router);
  const empresa = inject(EmpresaConfiguracionService);
  if (!auth.isAuthenticated() || !auth.sesionPlataforma()) return router.parseUrl('/login');
  tenant.limpiar(); permisos.limpiar();
  const sesion = auth.generacionSesion();
  const rechazar = () => {
    if (sesion === auth.generacionSesion()) auth.logout();
    return router.parseUrl('/login');
  };
  return empresa.capacidadesPlataforma().pipe(
    map(res => sesion === auth.generacionSesion() && auth.sesionPlataforma() && res.success === true && res.data?.ver === true ? true : rechazar()),
    catchError(() => of(rechazar()))
  );
};
