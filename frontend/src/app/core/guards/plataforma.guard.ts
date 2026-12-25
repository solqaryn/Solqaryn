import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError,map,of } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { TenantContextService } from '../auth/tenant-context.service';
import { PermisosRuntimeService } from '../auth/permisos-runtime.service';

export const plataformaGuard: CanActivateFn = (route) => {
  const auth=inject(AuthService),tenant=inject(TenantContextService),permisos=inject(PermisosRuntimeService),router=inject(Router);
  if(!auth.isAuthenticated()||!auth.sesionPlataforma())return router.parseUrl('/login');
  tenant.limpiar();permisos.limpiar();
  const sesion=auth.generacionSesion(),necesario=route.data?.['permisoPlataforma'] as string|undefined;
  const rechazar=()=>{if(sesion===auth.generacionSesion())auth.logout();return router.parseUrl('/login');};
  return auth.capacidadesPlataforma().pipe(
    map(res=>sesion!==auth.generacionSesion()||!auth.sesionPlataforma()||res.success!==true||!Array.isArray(res.data)||res.data.length===0
      ? rechazar():necesario&&!res.data.includes(necesario)?router.parseUrl('/plataforma'):true),
    catchError(()=>of(rechazar())));
};
