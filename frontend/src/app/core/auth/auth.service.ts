import { DestroyRef, Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, defer, finalize, shareReplay, switchMap, take, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { LoginRequest, LoginResponse } from '../models/auth.model';
import { ApiAvailabilityService } from './api-availability.service';

const TOKEN_KEY = 'solqaryn_token';
const USER_KEY = 'solqaryn_user';
const NOMBRE_COMPLETO_KEY = 'solqaryn_nombre_completo';
const ROL_KEY = 'solqaryn_rol';
const FOTO_PERFIL_KEY = 'solqaryn_foto_perfil';
const EXPIRA_KEY = 'solqaryn_expira_en';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = `${environment.apiUrl}/auth`;

  private readonly _token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private readonly _nombreUsuario = signal<string | null>(localStorage.getItem(USER_KEY));
  private readonly _nombreCompleto = signal<string | null>(localStorage.getItem(NOMBRE_COMPLETO_KEY));
  private readonly _rol = signal<string | null>(localStorage.getItem(ROL_KEY));
  private readonly _fotoPerfilUrl = signal<string | null>(localStorage.getItem(FOTO_PERFIL_KEY));
  private readonly _expiraEn = signal<string | null>(localStorage.getItem(EXPIRA_KEY));

  readonly isAuthenticated = computed(() => !!this._token() && !this.isTokenExpired());
  readonly nombreUsuario = computed(() => this._nombreUsuario());
  readonly nombreCompleto = computed(() => this._nombreCompleto());
  readonly rol = computed(() => this._rol());
  readonly fotoPerfilUrl = computed(() => this._fotoPerfilUrl());
  readonly esAdministrador = computed(() => this._rol() === 'Administrador');
  readonly expiraEn = computed(() => this._expiraEn());

  // Track observed session transitions, not merely the current token value.
  private sessionRevision = 0;
  private loginEnCurso: { revision: number } | null = null;
  private renewalInFlight: { token: string; revision: number; request: Observable<ApiResponse<LoginResponse>> } | null = null;

  constructor(private http: HttpClient, private readonly apiAvailability: ApiAvailabilityService, destroyRef: DestroyRef) {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage &&
          (event.key === null || (event.key === TOKEN_KEY && event.oldValue !== event.newValue))) {
        this.sessionRevision++;
      }
    };
    window.addEventListener('storage', onStorage);
    destroyRef.onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  login(request: LoginRequest): Observable<ApiResponse<LoginResponse>> {
    const revision = this.sessionRevision;
    const token = this._token();
    const persistido = localStorage.getItem(TOKEN_KEY);
    const vigente = () => this.sessionRevision === revision &&
      this._token() === token && localStorage.getItem(TOKEN_KEY) === persistido;

    return defer(() => {
      if (!vigente() || this.loginEnCurso?.revision === revision) {
        return throwError(() => new Error('El inicio de sesión ya no está vigente.'));
      }
      const intento = { revision };
      this.loginEnCurso = intento;
      const activo = () => this.loginEnCurso === intento && vigente();
      return this.apiAvailability.esperarAntesDeAutenticar().pipe(
        take(1),
        switchMap(() => activo()
          ? this.http.post<ApiResponse<LoginResponse>>(`${this.apiUrl}/login`, request)
          : throwError(() => new Error('El inicio de sesión ya no está vigente.'))),
        tap(res => {
          if (!activo()) throw new Error('El inicio de sesión ya no está vigente.');
          if (res.success) this.aplicarSesion(res.data);
        }),
        finalize(() => {
          if (this.loginEnCurso === intento) this.loginEnCurso = null;
        })
      );
    });
  }

  renovarSesion(): Observable<ApiResponse<LoginResponse>> {
    // Capture the session at invocation and validate again at subscription.
    // Cold HttpClient requests must share one in-flight POST for this session.
    const tokenOrigen = this._token();
    const revisionOrigen = this.sessionRevision;
    const vigente = () => !!tokenOrigen && this.sessionRevision === revisionOrigen &&
      this._token() === tokenOrigen && localStorage.getItem(TOKEN_KEY) === tokenOrigen;

    return defer(() => {
      if (!tokenOrigen || !vigente()) {
        return throwError(() => new Error('La sesión cambió antes de su renovación.'));
      }
      const actual = this.renewalInFlight;
      if (actual?.token === tokenOrigen && actual.revision === revisionOrigen) {
        return actual.request;
      }

      const request: Observable<ApiResponse<LoginResponse>> = this.http
        .post<ApiResponse<LoginResponse>>(`${this.apiUrl}/renovar`, {}).pipe(
          tap(res => {
            if (!vigente()) throw new Error('La sesión cambió durante la renovación.');
            if (res.success) this.aplicarSesion(res.data);
          }),
          finalize(() => {
            // Completion of A must not erase a newer in-flight request for B.
            if (this.renewalInFlight?.request === request) this.renewalInFlight = null;
          }),
          shareReplay({ bufferSize: 1, refCount: true })
        );
      this.renewalInFlight = { token: tokenOrigen, revision: revisionOrigen, request };
      return request;
    });
  }

  actualizarIdentidad(datos: {
    nombreUsuario: string;
    nombreCompleto: string;
    fotoPerfilUrl?: string | null;
  }): void {
    this._nombreUsuario.set(datos.nombreUsuario);
    this._nombreCompleto.set(datos.nombreCompleto);
    this._fotoPerfilUrl.set(datos.fotoPerfilUrl || null);

    localStorage.setItem(USER_KEY, datos.nombreUsuario);
    localStorage.setItem(NOMBRE_COMPLETO_KEY, datos.nombreCompleto);
    this.persistirFoto(datos.fotoPerfilUrl || null);
  }

  logout(): void {
    this.sessionRevision++;
    this._token.set(null);
    this._nombreUsuario.set(null);
    this._nombreCompleto.set(null);
    this._rol.set(null);
    this._fotoPerfilUrl.set(null);
    this._expiraEn.set(null);

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(NOMBRE_COMPLETO_KEY);
    localStorage.removeItem(ROL_KEY);
    localStorage.removeItem(FOTO_PERFIL_KEY);
    localStorage.removeItem(EXPIRA_KEY);
  }

  /** Monotonic local revision for requests tied to an observed session. */
  getSessionRevision(): number {
    return this.sessionRevision;
  }

  getToken(): string | null {
    return this._token();
  }

  isTokenExpired(): boolean {
    const expiraEn = this._expiraEn();
    if (!expiraEn) return false;
    const expira = Date.parse(expiraEn);
    return Number.isFinite(expira) && Date.now() >= expira;
  }

  private aplicarSesion(data: LoginResponse): void {
    this.sessionRevision++;
    this._token.set(data.token);
    this._nombreUsuario.set(data.nombreUsuario);
    this._nombreCompleto.set(data.nombreCompleto);
    this._rol.set(data.rol);
    this._fotoPerfilUrl.set(data.fotoPerfilUrl || null);
    this._expiraEn.set(data.expiraEn);

    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, data.nombreUsuario);
    localStorage.setItem(NOMBRE_COMPLETO_KEY, data.nombreCompleto);
    localStorage.setItem(ROL_KEY, data.rol);
    localStorage.setItem(EXPIRA_KEY, data.expiraEn);
    this.persistirFoto(data.fotoPerfilUrl || null);
  }

  private persistirFoto(url: string | null): void {
    if (url) localStorage.setItem(FOTO_PERFIL_KEY, url);
    else localStorage.removeItem(FOTO_PERFIL_KEY);
  }
}
