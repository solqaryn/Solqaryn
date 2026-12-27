import type { TransporteRecuperacion, RespuestaRecuperacion } from '../../shared/recuperacion/recuperar-password.component';
import type { ContactosRecuperacionApi, ContactoRecuperacion, DesafioContacto } from '../../shared/recuperacion/contactos-recuperacion.model';
import { fiscalCheckoutValido } from './storefront-checkout.rules';
import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import {
  CrearPedidoCheckoutRequest,
  TiendaCuentaPerfil,
  TiendaCuentaSesion,
  TiendaDireccionCliente,
  TiendaNotificacionPedido,
  TiendaPedidoCuenta
} from './storefront.models';

import { StorefrontVerifiedScope } from './storefront-verified-scope';
import { STOREFRONT_ADMIN_ENTRY, entradaAdministrativaQaSegura } from './storefront.config';

const SESSION_KEY = 'storefront:cuenta:session:v1';

@Injectable({ providedIn: 'root' })
export class StorefrontCuentaService {
  private readonly scope = inject(StorefrontVerifiedScope,{optional:true});
  private sessionKey() { return this.scope ? this.scope.storageKey(SESSION_KEY) : SESSION_KEY; }
  private readonly http = inject(HttpClient);
  private readonly adminEntry = inject(STOREFRONT_ADMIN_ENTRY);
  private readonly document = inject(DOCUMENT);
  private readonly baseUrl = `${environment.apiUrl}/tienda/cuenta`;

  readonly transporteRecuperacion:TransporteRecuperacion=(op,body)=>this.http.post<RespuestaRecuperacion>(`${this.baseUrl}/recuperacion/${op}`,body,{withCredentials:false});
  olvidarSesionLocal():void{this.limpiarSesion();}
  private revisionSesion = 0;
  private readonly _perfil = signal<TiendaCuentaPerfil | null>(null);
  readonly perfil = this._perfil.asReadonly();
  readonly autenticado = computed(() => this._perfil() !== null);

  identidadRecuperacion():string {
    const p=this._perfil();const ambito=this.scope?.current()?.ambito;
    return p&&ambito?ambito+':'+p.id+':'+this.revisionSesion:'';
  }
  private consultaRecuperacion<T>(metodo:'GET'|'POST',ruta:string,dto?:unknown):Observable<ApiResponse<T>>{
    return defer(()=>{
      const identidad=this.identidadRecuperacion();if(!identidad)throw new Error('Sesión no disponible.');
      const url=`${this.baseUrl}/contactos-recuperacion${ruta}`,headers=this.headers();
      const req=metodo==='GET'?this.http.get<ApiResponse<T>>(url,{headers}):this.http.post<ApiResponse<T>>(url,dto,{headers});
      return req.pipe(map(r=>{if(this.identidadRecuperacion()!==identidad)throw new Error('Sesión no disponible.');return r;}));
    });
  }
  readonly contactosRecuperacion:ContactosRecuperacionApi={
    listar:()=>this.consultaRecuperacion<ContactoRecuperacion[]>('GET',''),
    solicitar:dto=>this.consultaRecuperacion<DesafioContacto>('POST','/solicitar',dto),
    confirmar:dto=>this.consultaRecuperacion<ContactoRecuperacion>('POST','/confirmar',dto),
    revocar:dto=>this.consultaRecuperacion<object>('POST','/revocar',dto)
  };

  registrar(nombre: string, correo: string, clave: string): Observable<TiendaCuentaPerfil> {
    return this.iniciarSesion('registrar', { nombre, correo, clave });
  }

  login(correo: string, clave: string): Observable<TiendaCuentaPerfil> {
    return this.iniciarSesion('login', { correo, clave });
  }

  // Only the verified public entry uses the unified contract; the private
  // administrative regression surface retains its existing client-only API.
  acceso(identificador: string, clave: string): Observable<'cliente' | 'personal'> {
    if (!this.scope) return this.login(identificador, clave).pipe(map(() => 'cliente' as const));
    return defer(() => {
      const revision = ++this.revisionSesion;
      const ambito = this.scope!.require().ambito;
      return this.http.post<ApiResponse<{ tipo: string; sesion?: TiendaCuentaSesion; codigo?: string }>>(`${this.baseUrl}/acceso`, { correo: identificador, clave }).pipe(
        map(res => {
          if (revision !== this.revisionSesion || this.scope!.require().ambito !== ambito || !res.success || !res.data)
            throw new Error('No fue posible validar el acceso.');
          if (res.data.tipo === 'cliente') {
            this.aplicarSesion(this.validarSesion({success:true,data:res.data.sesion!} as ApiResponse<TiendaCuentaSesion>));
            return 'cliente' as const;
          }
          if (res.data.tipo !== 'personal' || !/^[0-9a-f]{64}$/.test(res.data.codigo ?? '')) throw new Error('No fue posible validar el acceso.');
          // No ERP token, password or company ID goes into URLs or public storage.
          // The browser supplies the real Origin on this cross-origin form POST.
          const destino = entradaAdministrativaQaSegura(this.adminEntry);
          if (!destino) throw new Error('No fue posible validar el acceso.');
          const form=this.document.createElement('form');
          form.method='POST'; form.action=destino;
          const campo=this.document.createElement('input'); campo.type='hidden'; campo.name='codigo'; campo.value=res.data.codigo!;
          form.appendChild(campo); this.document.body.appendChild(form);
          try { form.submit(); } finally { form.remove(); }
          return 'personal' as const;
        })
      );
    });
  }

  private iniciarSesion(accion: 'registrar' | 'login', datos: { nombre?: string; correo: string; clave: string }): Observable<TiendaCuentaPerfil> {
    return defer(() => {
      const revision = ++this.revisionSesion;
      return this.http.post<ApiResponse<TiendaCuentaSesion>>(`${this.baseUrl}/${accion}`, datos).pipe(
        map(res => this.validarSesion(res)),
        tap(sesion => {
          if (revision !== this.revisionSesion) throw new Error('La sesión cambió antes de completar el acceso.');
          this.aplicarSesion(sesion);
        }),
        map(sesion => sesion.perfil)
      );
    });
  }

  restaurar(): Observable<TiendaCuentaPerfil | null> {
    return defer(() => {
      const token = this.token();
      const revision = this.revisionSesion;
      if (!token) {
        this._perfil.set(null);
        return of(null);
      }
      const vigente = () => revision === this.revisionSesion && token === this.token();
      return this.http.get<ApiResponse<TiendaCuentaPerfil>>(this.baseUrl, { headers: this.headers() }).pipe(
        map(res => {
          if (!vigente()) return null;
          if (!res.success || !this.perfilValido(res.data)) throw new Error('Sesión de cliente no válida.');
          return res.data;
        }),
        tap(perfil => { if (perfil && vigente()) this._perfil.set(perfil); }),
        catchError(() => {
          if (vigente()) this.limpiarSesion();
          return of(null);
        })
      );
    });
  }

  logout(): Observable<void> {
    return defer(() => {
      const headers = this.headers();
      // Invalidar localmente antes de esperar la red. La respuesta de un cierre
      // anterior no puede borrar una sesión iniciada posteriormente.
      this.limpiarSesion();
      return this.http.post<ApiResponse<object>>(`${this.baseUrl}/logout`, {}, { headers }).pipe(
        map(() => undefined),
        catchError(() => of(undefined))
      );
    });
  }

  direcciones(): Observable<TiendaDireccionCliente[]> {
    return this.getLista<TiendaDireccionCliente>('direcciones');
  }

  guardarDireccion(valor: Omit<TiendaDireccionCliente, 'id'>): Observable<TiendaDireccionCliente> {
    return this.http.post<ApiResponse<TiendaDireccionCliente>>(`${this.baseUrl}/direcciones`, valor, { headers: this.headers() }).pipe(
      map(res => {
        if (!res.success || !res.data) throw new Error(res.message || 'No se pudo guardar la dirección.');
        return res.data;
      })
    );
  }

  eliminarDireccion(id: number): Observable<void> {
    return this.http.delete<ApiResponse<object>>(`${this.baseUrl}/direcciones/${id}`, { headers: this.headers() }).pipe(
      map(res => {
        if (!res.success) throw new Error(res.message || 'No se pudo eliminar la dirección.');
      })
    );
  }

  favoritos(): Observable<number[]> {
    return this.getLista<number>('favoritos');
  }

  agregarFavorito(productoId: number): Observable<void> {
    return this.http.put<ApiResponse<object>>(`${this.baseUrl}/favoritos/${productoId}`, {}, { headers: this.headers() }).pipe(
      map(res => {
        if (!res.success) throw new Error(res.message || 'No se pudo guardar el favorito.');
      })
    );
  }

  quitarFavorito(productoId: number): Observable<void> {
    return this.http.delete<ApiResponse<object>>(`${this.baseUrl}/favoritos/${productoId}`, { headers: this.headers() }).pipe(
      map(res => {
        if (!res.success) throw new Error(res.message || 'No se pudo quitar el favorito.');
      })
    );
  }

  pedidos(): Observable<TiendaPedidoCuenta[]> {
    return this.getLista<TiendaPedidoCuenta>('pedidos');
  }

  pedido(id: number): Observable<TiendaPedidoCuenta> {
    return this.http.get<ApiResponse<TiendaPedidoCuenta>>(`${this.baseUrl}/pedidos/${id}`, { headers: this.headers() }).pipe(
      map(res => {
        if (!res.success || !res.data || res.data.id !== id) throw new Error('No se pudo verificar el pedido solicitado.');
        return res.data;
      })
    );
  }

  crearPedidoCheckout(datos: CrearPedidoCheckoutRequest, clave: string): Observable<TiendaPedidoCuenta> {
    return this.http.post<ApiResponse<TiendaPedidoCuenta>>(`${this.baseUrl}/pedidos/checkout`, datos, {
      headers: this.headers().set('X-Storefront-Order-Key', clave)
    }).pipe(map(res => this.validarPedidoCheckout(res)));
  }

  pedidoCheckout(id: number, clave?: string): Observable<TiendaPedidoCuenta> {
    const headers = clave ? this.headers().set('X-Storefront-Order-Key', clave) : this.headers();
    return this.http.get<ApiResponse<TiendaPedidoCuenta>>(`${this.baseUrl}/pedidos/checkout/${id}`, { headers })
      .pipe(map(res => this.validarPedidoCheckout(res, id)));
  }

  private validarPedidoCheckout(res: ApiResponse<TiendaPedidoCuenta>, esperado?: number): TiendaPedidoCuenta {
    const data = res.data;
    if (!res.success || !data || !Number.isSafeInteger(data.id) || data.id <= 0 ||
        (esperado !== undefined && data.id !== esperado) ||
        typeof data.estado !== 'string' || !data.estado.trim() ||
        !Number.isFinite(data.total) || data.total < 0 || typeof data.subtotal !== 'number' || !Number.isFinite(data.subtotal) || data.subtotal < 0 ||
        typeof data.costoEnvio !== 'number' || !Number.isFinite(data.costoEnvio) || data.costoEnvio < 0 ||
        !fiscalCheckoutValido(data.fiscal, data.subtotal, data.costoEnvio, data.total, data.moneda) ||
        !data.moneda || !/^[A-Z]{3}$/.test(data.moneda) ||
        !Array.isArray(data.lineas) || !data.lineas.length ||
        !data.lineas.every(linea => linea && Number.isSafeInteger(linea.productoId) && linea.productoId > 0
          && (linea.productoVarianteId == null || (Number.isSafeInteger(linea.productoVarianteId) && linea.productoVarianteId > 0))
          && typeof linea.nombre === 'string' && Boolean(linea.nombre.trim())
          && (linea.modelo == null || typeof linea.modelo === 'string')
          && Number.isFinite(linea.cantidad) && linea.cantidad > 0
          && Number.isFinite(linea.precioUnitario) && linea.precioUnitario >= 0
          && Number.isFinite(linea.total) && linea.total >= 0) ||
        !Number.isFinite(Date.parse(data.fechaUtc))) {
      throw new Error('No se pudo verificar el pedido registrado.');
    }
    return data;
  }

  notificaciones(): Observable<TiendaNotificacionPedido[]> {
    return this.getLista<TiendaNotificacionPedido>('notificaciones');
  }

  private getLista<T>(path: string): Observable<T[]> {
    return this.http.get<ApiResponse<T[]>>(`${this.baseUrl}/${path}`, { headers: this.headers() }).pipe(
      map(res => {
        if (!res.success || !Array.isArray(res.data)) throw new Error(res.message || 'Respuesta de cuenta no válida.');
        return res.data;
      })
    );
  }

  private validarSesion(res: ApiResponse<TiendaCuentaSesion>): TiendaCuentaSesion {
    const data = res.data;
    if (!res.success || !data || typeof data.token !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(data.token)
      || !Number.isFinite(Date.parse(data.expiraUtc)) || !this.perfilValido(data.perfil)) {
      throw new Error(res.message || 'No se pudo iniciar la sesión de cliente.');
    }
    return data;
  }

  private perfilValido(perfil: TiendaCuentaPerfil | null | undefined): perfil is TiendaCuentaPerfil {
    return Boolean(perfil
      && Number.isSafeInteger(perfil.id)
      && perfil.id > 0
      && typeof perfil.nombre === 'string'
      && perfil.nombre.trim()
      && typeof perfil.correo === 'string'
      && perfil.correo.includes('@'));
  }

  private aplicarSesion(sesion: TiendaCuentaSesion): void {
    try {
      this.document.defaultView?.sessionStorage.setItem(this.sessionKey(), sesion.token);
    } catch {
      throw new Error('El navegador no permitió guardar la sesión de cliente.');
    }
    this._perfil.set(sesion.perfil);
  }

  private limpiarSesion(): void {
    ++this.revisionSesion;
    try {
      this.document.defaultView?.sessionStorage.removeItem(this.sessionKey());
    } catch {
      // La sesión también queda invalidada en memoria.
    }
    this._perfil.set(null);
  }

  private token(): string {
    try {
      return this.document.defaultView?.sessionStorage.getItem(this.sessionKey())?.trim() || '';
    } catch {
      return '';
    }
  }

  private headers(): HttpHeaders {
    const token = this.token();
    return token ? new HttpHeaders({ 'X-Storefront-Session': token }) : new HttpHeaders();
  }
}
