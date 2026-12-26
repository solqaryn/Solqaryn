import type { Observable } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { TelefonoEntrada } from '../telefonia/telefono-reglas';
export type CanalContacto=1|2|3;
export interface ContactoRecuperacion {
  canal:CanalContacto;proposito:1;verificado:boolean;disponible:boolean;entregaHabilitada:boolean;
  destinoEnmascarado:string|null;verificadoUtc:string|null;consentimientoUtc:string|null;
}
export interface SolicitudContacto {canal:CanalContacto;correo:string|null;telefono:TelefonoEntrada|null;consentimiento:boolean;consentimientoVersion:string;passwordActual:string;}
export interface DesafioContacto {referencia:string;canal:CanalContacto;destinoEnmascarado:string;expiraUtc:string;}
export interface ConfirmacionContacto {referencia:string;comprobante:string;}
export interface RevocacionContacto {canal:CanalContacto;passwordActual:string;}
export interface ContactosRecuperacionApi {
  listar():Observable<ApiResponse<ContactoRecuperacion[]>>;
  solicitar(dto:SolicitudContacto):Observable<ApiResponse<DesafioContacto>>;
  confirmar(dto:ConfirmacionContacto):Observable<ApiResponse<ContactoRecuperacion>>;
  revocar(dto:RevocacionContacto):Observable<ApiResponse<object>>;
}
