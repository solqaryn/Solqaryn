import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, defer, map, of, throwError, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EmpresaSeleccionable, TenantContextService } from './tenant-context.service';

const TOKEN_KEY = 'solqaryn_token';
interface PreferenceReply {
  codigo: 'OK' | 'SIN_PREFERENCIA';
  empresaId: number | null;
  version: number | null;
}
interface PreferenceSession {
  token: string;
  resolved: boolean;
  version: number | null;
  empresaId: number | null;
}

/** A personal hint from the authenticated API, never a tenant grant. */
@Injectable({ providedIn: 'root' })
export class TenantPreferenceService {
  private readonly http = inject(HttpClient);
  private readonly tenant = inject(TenantContextService);
  private readonly api = `${environment.apiUrl.replace(/\/$/, '')}/tenant-context/preferencia`;
  private session: PreferenceSession | null = null;

  resolver(empresas: readonly EmpresaSeleccionable[]): Observable<number | null> {
    return defer(() => {
      const token = localStorage.getItem(TOKEN_KEY);
      this.session = null;
      if (!token) return of(null);
      const session: PreferenceSession = { token, resolved: false, version: null, empresaId: null };
      this.session = session;
      return this.http.post<unknown>(`${this.api}/resolver`, {}).pipe(
        timeout({ first: 15_000 }),
        map(raw => {
          this.exigirSesion(session);
          const reply = this.validar(raw);
          if (reply.codigo === 'OK' && !empresas.some(e => e.empresaId === reply.empresaId)) {
            throw new Error('La preferencia no pertenece al listado autorizado.');
          }
          session.resolved = true;
          session.version = reply.version;
          session.empresaId = reply.empresaId;
          return reply.empresaId;
        }),
        catchError(error => {
          // A late response must not turn A's list into an automatic selection for B.
          if (!this.vigente(session)) return throwError(() => error);
          session.resolved = false;
          session.empresaId = null;
          return of(null); // Manual choice remains available; no localStorage fallback.
        })
      );
    });
  }

  recordar(empresaId: number): Observable<boolean> {
    return defer(() => {
      const session = this.session;
      if (!session) return of(false);
      this.exigirSesion(session);
      const contexto = this.tenant.contextoParaPermisos();
      if (!contexto || contexto.empresaId !== empresaId) {
        return throwError(() => new Error('La empresa no ha sido confirmada por el servidor.'));
      }
      if (!session.resolved) return of(false);
      if (session.empresaId === empresaId) return of(true);
      // Created once per attempt; never blind-retry a POST or a conflict.
      const body = { empresaId, versionEsperada: session.version, operacionId: crypto.randomUUID() };
      return this.http.post<unknown>(`${this.api}/recordar`, body).pipe(
        timeout({ first: 15_000 }),
        map(raw => {
          this.exigirSesion(session);
          if (this.tenant.contextoParaPermisos() !== contexto) {
            throw new Error('El contexto cambió durante el guardado de preferencia.');
          }
          const reply = this.validar(raw);
          if (reply.codigo !== 'OK' || reply.empresaId !== empresaId ||
              reply.version !== (body.versionEsperada ?? 0) + 1) {
            throw new Error('La preferencia no fue confirmada.');
          }
          session.version = reply.version;
          session.empresaId = empresaId;
          return true;
        }),
        catchError(error => {
          if (!this.vigente(session) || this.tenant.contextoParaPermisos() !== contexto) {
            return throwError(() => error);
          }
          // Saving a hint is not authorization. Preserve the independently verified
          // context, but require a fresh resolution before another write (409/timeout).
          session.resolved = false;
          return of(false);
        })
      );
    });
  }

  private vigente(session: PreferenceSession): boolean {
    return this.session === session && localStorage.getItem(TOKEN_KEY) === session.token;
  }

  private exigirSesion(session: PreferenceSession): void {
    if (!this.vigente(session)) throw new Error('La identidad cambió durante la preferencia.');
  }

  private validar(raw: unknown): PreferenceReply {
    if (!raw || typeof raw !== 'object') throw new Error('Preferencia no válida.');
    const value = raw as Record<string, unknown>;
    const version = value['version'];
    const empresaId = value['empresaId'];
    const codigo = value['codigo'];
    if (version !== null && !(typeof version === 'number' && Number.isSafeInteger(version) && version > 0)) {
      throw new Error('Versión de preferencia no válida.');
    }
    if (codigo === 'SIN_PREFERENCIA' && empresaId === null) {
      return { codigo, empresaId: null, version: version as number | null };
    }
    if (codigo === 'OK' && typeof empresaId === 'number' && Number.isSafeInteger(empresaId) &&
        empresaId > 0 && typeof version === 'number') {
      return { codigo, empresaId, version };
    }
    throw new Error('Respuesta de preferencia no válida.');
  }
}
