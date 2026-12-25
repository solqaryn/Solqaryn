import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { SessionActivityService } from '../auth/session-activity.service';

const EMPRESA_SOLICITADA_KEY = 'solqaryn_empresa_solicitada_id';
const TENANT_HEADER = 'X-Empresa-Id';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const sessionActivity = inject(SessionActivityService);
  const token = authService.getToken();
  const version = authService.generacionSesion();
  if (token && authService.isTokenExpired()) {
    sessionActivity.cerrarPor401();
    return throwError(() => ({ status: 401, message: 'Token expirado' }));
  }

  const empresaSolicitadaRaw = localStorage.getItem(EMPRESA_SOLICITADA_KEY);
  const empresaSolicitadaId = Number(empresaSolicitadaRaw);
  const entrada=authService.empresaEntradaId?.();
  const tenantSolicitado = entrada!=null?String(entrada):Number.isSafeInteger(empresaSolicitadaId) &&
    empresaSolicitadaId > 0 && empresaSolicitadaId <= 2147483647 ? String(empresaSolicitadaId) : null;

  // The header is only a requested tenant; the backend verifies membership/RBAC.
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (token && tenantSolicitado && !authService.sesionPlataforma?.()) headers[TENANT_HEADER] = tenantSolicitado;
  const authReq = Object.keys(headers).length > 0 ? req.clone({ setHeaders: headers }) : req;
  return next(authReq).pipe(
    catchError(error => {
      // A request from an old login or pre-renewal token cannot close a new session.
      if (error.status === 401 && token && token === authService.getToken() &&
          version === authService.generacionSesion()) sessionActivity.cerrarPor401();
      return throwError(() => error);
    })
  );
};
