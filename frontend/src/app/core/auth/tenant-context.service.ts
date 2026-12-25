import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { EMPTY, Observable, catchError, defer, filter, finalize, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { AuthService } from './auth.service';

const EMPRESA_SOLICITADA_KEY = 'solqaryn_empresa_solicitada_id';

export interface TenantContextoVerificado {
  usuarioId: number;
  empresaId: number;
  rolId: number;
  rolNombre: string;
  esAdministrador: boolean;
  esRevisionPlataforma?: boolean;
}

/** A stored preference never grants authority; only the current backend verification does. */
@Injectable({ providedIn: 'root' })
export class TenantContextService {
  private readonly apiUrl = `${environment.apiUrl}/tenant-context`;
  private seleccion = 0;
  private pendiente: {
    empresaId: number;
    sesion: number;
    seleccion: number;
    respuesta: Observable<ApiResponse<TenantContextoVerificado>>;
  } | null = null;
  private readonly _empresaSolicitadaId = signal<number | null>(this.leerEmpresaSolicitada());
  private readonly _contextoVerificado = signal<TenantContextoVerificado | null>(null);
  private readonly _sesionVerificada = signal<number | null>(null);

  readonly empresaSolicitadaId = computed(() => this._empresaSolicitadaId());
  readonly contextoVerificado = computed(() => this._sesionVerificada() === this.auth.generacionSesion()
    ? this._contextoVerificado() : null);
  readonly empresaIdVerificada = computed(() => this.contextoVerificado()?.empresaId ?? null);
  readonly rolVerificado = computed(() => this.contextoVerificado()?.rolNombre ?? null);
  readonly tieneContextoVerificado = computed(() => this.contextoVerificado() !== null);

  constructor(private readonly http: HttpClient, private readonly auth: AuthService) {}

  seleccionarEmpresa(empresaId: number): Observable<ApiResponse<TenantContextoVerificado>> {
    return defer(() => {
      if (this.auth.sesionPlataforma?.() || !this.esId(empresaId) || (this.auth.empresaEntradaId?.() != null && this.auth.empresaEntradaId()!==empresaId)) {
        this.limpiar();
        return throwError(() => new Error('El identificador de empresa no es válido.'));
      }
      const sesion = this.auth.generacionSesion();
      // Both route guards can subscribe before HTTP completes. Sharing only the
      // current verification keeps one guard from invalidating the other.
      const pendiente = this.pendiente;
      if (pendiente && pendiente.empresaId === empresaId && pendiente.sesion === sesion &&
          pendiente.seleccion === this.seleccion) return pendiente.respuesta;
      const seleccion = ++this.seleccion;
      const vigente = () => seleccion === this.seleccion && sesion === this.auth.generacionSesion();
      this._empresaSolicitadaId.set(empresaId);
      this._contextoVerificado.set(null);
      this._sesionVerificada.set(null);
      this.guardarPreferencia(empresaId);
      const respuesta = this.http.get<ApiResponse<TenantContextoVerificado>>(`${this.apiUrl}/${empresaId}`).pipe(
        filter(vigente),
        tap(respuesta => {
          const contexto = respuesta?.success === true ? respuesta.data : null;
          if (!this.esContextoCoincidente(contexto, empresaId))
            throw new Error('El servidor no confirmó un contexto tenant válido.');
          this._contextoVerificado.set(Object.freeze({ ...contexto }));
          this._sesionVerificada.set(sesion);
        }),
        catchError(error => {
          if (!vigente()) return EMPTY;
          this.limpiar();
          return throwError(() => error);
        }),
        finalize(() => {
          // An obsolete request must never clear a newer in-flight selection.
          if (this.pendiente?.seleccion === seleccion) this.pendiente = null;
        }),
        shareReplay({ bufferSize: 1, refCount: true })
      );
      this.pendiente = { empresaId, sesion, seleccion, respuesta };
      return respuesta;
    });
  }

  limpiar(): void {
    ++this.seleccion;
    this.pendiente = null;
    this._empresaSolicitadaId.set(null);
    this._contextoVerificado.set(null);
    this._sesionVerificada.set(null);
    this.guardarPreferencia(null);
  }

  private esId(value: number): boolean {
    return Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
  }

  private esContextoCoincidente(contexto: TenantContextoVerificado | null | undefined,
    empresaSolicitadaId: number): contexto is TenantContextoVerificado {
    return !!contexto && this.esId(contexto.usuarioId) && this.esId(contexto.empresaId) &&
      contexto.empresaId === empresaSolicitadaId && this.esId(contexto.rolId) &&
      typeof contexto.rolNombre === 'string' && contexto.rolNombre.trim().length > 0 &&
      typeof contexto.esAdministrador === 'boolean' && (contexto.esRevisionPlataforma === true)===(this.auth.esRevisionPlataforma?.()===true);
  }

  private guardarPreferencia(empresaId: number | null): void {
    try {
      if (empresaId === null) localStorage.removeItem(EMPRESA_SOLICITADA_KEY);
      else localStorage.setItem(EMPRESA_SOLICITADA_KEY, String(empresaId));
    } catch { /* Optional preference storage is not authority. */ }
  }

  private leerEmpresaSolicitada(): number | null {
    try {
      const raw = localStorage.getItem(EMPRESA_SOLICITADA_KEY);
      if (!raw) return null;
      const value = Number(raw);
      return this.esId(value) ? value : null;
    } catch { return null; }
  }
}
