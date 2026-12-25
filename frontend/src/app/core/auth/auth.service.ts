import { Injectable, signal, computed } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { EMPTY, Observable, catchError, defaultIfEmpty, defer, filter, finalize, map, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { LoginRequest, LoginResponse } from '../models/auth.model';

const TOKEN_KEY = 'solqaryn_token';
const USER_KEY = 'solqaryn_user';
const NOMBRE_COMPLETO_KEY = 'solqaryn_nombre_completo';
const ROL_KEY = 'solqaryn_rol';
const FOTO_PERFIL_KEY = 'solqaryn_foto_perfil';
const EXPIRA_KEY = 'solqaryn_expira_en';
const ENTRADA_KEY = 'solqaryn_entrada_empresa_pendiente';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = `${environment.apiUrl}/auth`;
  private readonly _generacionSesion = signal(0);
  // This is an in-memory identity generation, not a product or token version.
  readonly generacionSesion = this._generacionSesion.asReadonly();
  private readonly _token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private readonly _nombreUsuario = signal<string | null>(localStorage.getItem(USER_KEY));
  private readonly _nombreCompleto = signal<string | null>(localStorage.getItem(NOMBRE_COMPLETO_KEY));
  private readonly _rol = signal<string | null>(localStorage.getItem(ROL_KEY));
  private readonly _fotoPerfilUrl = signal<string | null>(localStorage.getItem(FOTO_PERFIL_KEY));
  private readonly _expiraEn = signal<string | null>(localStorage.getItem(EXPIRA_KEY));

  readonly isAuthenticated = computed(() => !!this._token()?.trim() && !this.isTokenExpired());
  readonly nombreUsuario = computed(() => this._nombreUsuario());
  readonly nombreCompleto = computed(() => this._nombreCompleto());
  readonly rol = computed(() => this._rol());
  readonly fotoPerfilUrl = computed(() => this._fotoPerfilUrl());
  readonly esAdministrador = computed(() => this._rol() === 'Administrador');
  readonly expiraEn = computed(() => this._expiraEn());
  // UI convenience only: the API verifies the signed claim and current membership.
  readonly empresaEntradaId = computed(() => {
    try {
      const raw=this._token()?.split('.')[1]; if(!raw)return null;
      const value=Number(JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/'))).empresaEntrada);
      return Number.isSafeInteger(value)&&value>0&&value<=2147483647?value:null;
    } catch { return null; }
  });

  private claims(token: string | null): {empresaEntrada?: unknown; sesionPlataforma?: unknown} {
    try { const raw=token?.split('.')[1]; const data=raw ? JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/'))) : {}; return data && typeof data==='object' && !Array.isArray(data) ? data : {}; }
    catch { return {}; }
  }
  readonly sesionPlataforma = computed(() => this.claims(this._token()).sesionPlataforma === 'true');

  private entradaEnCurso: Observable<ApiResponse<LoginResponse>> | null = null;

  loginDesdeEmpresa(): Observable<ApiResponse<LoginResponse>> {
    if(this.entradaEnCurso)return this.entradaEnCurso;
    const operacion=defer(() => {
      let prueba:string|null=null;
      try { prueba=sessionStorage.getItem(ENTRADA_KEY);sessionStorage.removeItem(ENTRADA_KEY); } catch { prueba=null; }
      this.logout();
      if(!prueba||! /^[A-Za-z0-9_-]{1,600}$/.test(prueba))return throwError(()=>new HttpErrorResponse({status:401}));
      const version=this.generacionSesion();
      const vigente=()=>version===this.generacionSesion();
      return this.http.post<ApiResponse<LoginResponse>>('/entrada-empresa',{canjear:true,prueba}).pipe(
        defaultIfEmpty(null),filter(vigente),map(res=>this.validarRespuesta(res)),
        tap(res=>{
          if (res.data.sesionPlataforma === true || this.claims(res.data.token).sesionPlataforma === 'true' || !Number.isSafeInteger(res.data.empresaEntradaId)||!res.data.empresaEntradaId||res.data.empresaEntradaId<=0) throw new HttpErrorResponse({status:401});
          this.aplicarSesion(res.data);
          if (this.empresaEntradaId()!==res.data.empresaEntradaId) {this.logout();throw new HttpErrorResponse({status:401});}
        }),catchError(e=>vigente()?throwError(()=>e):EMPTY)
      );
    }).pipe(finalize(()=>{if(this.entradaEnCurso===operacion)this.entradaEnCurso=null;}),shareReplay({bufferSize:1,refCount:true}));
    this.entradaEnCurso=operacion;
    return operacion;
  }

  constructor(private http: HttpClient) {}

  login(request: LoginRequest, directo = false): Observable<ApiResponse<LoginResponse>> {
    return defer(() => {
      this.logout();
      const version = this.generacionSesion();
      const vigente = () => version === this.generacionSesion();
      return this.http.post<ApiResponse<LoginResponse>>(`${this.apiUrl}/login`, directo ? {...request, accesoDirecto: true} : request).pipe(
        defaultIfEmpty(null),
        filter(vigente),
        map(res => this.validarRespuesta(res)),
        tap(res => {
          if (directo) {
            const claims=this.claims(res.data.token);
            const empresa=Number(claims.empresaEntrada);
            const global=claims.sesionPlataforma === 'true';
            if (global ? res.data.sesionPlataforma !== true || claims.empresaEntrada != null || res.data.empresaEntradaId != null
                       : res.data.sesionPlataforma === true || !Number.isSafeInteger(empresa) || empresa<=0 || empresa>2147483647 || empresa!==res.data.empresaEntradaId)
              throw new HttpErrorResponse({status:502,statusText:'Invalid direct session'});
          }
          this.aplicarSesion(res.data);
        }),
        catchError(error => vigente() ? throwError(() => error) : EMPTY)
      );
    });
  }

  renovarSesion(): Observable<ApiResponse<LoginResponse>> {
    return defer(() => {
      const version = this.generacionSesion();
      const token = this.getToken();
      const empresa = this.empresaEntradaId();
      const plataforma = this.sesionPlataforma();
      if (!token) return EMPTY;
      const vigente = () => version === this.generacionSesion() && token === this.getToken();
      return this.http.post<ApiResponse<LoginResponse>>(`${this.apiUrl}/renovar`, {}).pipe(
        defaultIfEmpty(null),
        filter(vigente),
        map(res => this.validarRespuesta(res)),
        tap(res => {
          if (empresa !== (res.data.empresaEntradaId ?? null) || plataforma !== (res.data.sesionPlataforma === true) || plataforma !== (this.claims(res.data.token).sesionPlataforma === 'true')) throw new HttpErrorResponse({status:401});
          this.aplicarSesion(res.data);
        }),
        catchError(error => vigente() ? throwError(() => error) : EMPTY)
      );
    });
  }

  actualizarIdentidad(datos: { nombreUsuario: string; nombreCompleto: string; fotoPerfilUrl?: string | null }): void {
    this._nombreUsuario.set(datos.nombreUsuario);
    this._nombreCompleto.set(datos.nombreCompleto);
    this._fotoPerfilUrl.set(datos.fotoPerfilUrl || null);
    localStorage.setItem(USER_KEY, datos.nombreUsuario);
    localStorage.setItem(NOMBRE_COMPLETO_KEY, datos.nombreCompleto);
    this.persistirFoto(datos.fotoPerfilUrl || null);
  }

  logout(): void {
    this._generacionSesion.update(version => version + 1);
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

  getToken(): string | null { return this._token(); }

  isTokenExpired(): boolean {
    const expiraEn = this._expiraEn();
    if (!this._token()?.trim() || !expiraEn) return true;
    const expira = Date.parse(expiraEn);
    return !Number.isFinite(expira) || Date.now() >= expira;
  }

  private validarRespuesta(res: ApiResponse<LoginResponse> | null): ApiResponse<LoginResponse> {
    if (res?.success === false) {
      throw new HttpErrorResponse({ status: 401, statusText: 'Unauthorized' });
    }
    const data = res?.data;
    const expira = typeof data?.expiraEn === 'string' ? Date.parse(data.expiraEn) : NaN;
    if (res?.success !== true || !data ||
        typeof data.token !== 'string' || !data.token.trim() ||
        typeof data.nombreUsuario !== 'string' || !data.nombreUsuario.trim() ||
        typeof data.nombreCompleto !== 'string' ||
        typeof data.rol !== 'string' || !data.rol.trim() ||
        (data.fotoPerfilUrl != null && typeof data.fotoPerfilUrl !== 'string') ||
        !Number.isFinite(expira) || expira <= Date.now()) {
      throw new HttpErrorResponse({ status: 502, statusText: 'Invalid authentication response' });
    }
    return res;
  }

  private aplicarSesion(data: LoginResponse): void {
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
