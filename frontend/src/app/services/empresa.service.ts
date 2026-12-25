import { CreateUsuarioValue,Usuario } from '../core/models/usuario.model';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export interface EmpresaResumen {
  id: number;
  nombre: string;
  activa: boolean;
  fechaCreacion: string;
  fechaActualizacion: string;
}

export type ModalidadPublicacion = 'slug'|'subdominio'|'dominio'|'ninguna';
export interface PublicacionEmpresaVista {
  slug:string; publicada:boolean; slugAutorizado:boolean; subdominioAutorizado:boolean; dominioPropioAutorizado:boolean; slugHabilitado:boolean; subdominioHabilitado:boolean; dominioPropioHabilitado:boolean; slugPrivadoHabilitado:boolean; subdominioPrivadoHabilitado:boolean; dominioPropioPrivadoHabilitado:boolean;
  dominioPropio:string|null; estadoDominio:'sin-dominio'|'pendiente'|'verificado'; principal:ModalidadPublicacion;
  principalConfigurada:ModalidadPublicacion; desafioNombre:string|null; desafioValor:string|null;
  dominioVerificadoUtc:string|null; dominioValidoHastaUtc:string|null; version:string|null;
}
export interface VinculacionDominioVista { estado:string; desafios:ReadonlyArray<{tipo:string;nombre:string;valor:string}>; }
export interface EditarPublicacionEmpresa {
  slug:string; publicada:boolean; slugAutorizado:boolean; subdominioAutorizado:boolean; dominioPropioAutorizado:boolean; slugHabilitado:boolean; subdominioHabilitado:boolean; dominioPropioHabilitado:boolean; slugPrivadoHabilitado:boolean; subdominioPrivadoHabilitado:boolean; dominioPropioPrivadoHabilitado:boolean;
  dominioPropio:string|null; principal:ModalidadPublicacion; version:string|null;
}

@Injectable({ providedIn: 'root' })
export class EmpresaService {
  private readonly apiUrl = `${environment.apiUrl}/empresas`;

  constructor(private http: HttpClient) {}

  getAll(activa?: boolean): Observable<ApiResponse<EmpresaResumen[]>> {
    const params: Record<string, string | number | boolean> = {};
    if (activa !== undefined) {
      params['activa'] = activa;
    }

    return this.http.get<ApiResponse<EmpresaResumen[]>>(this.apiUrl, { params });
  }

  publicacionPlataforma(id:number):Observable<ApiResponse<PublicacionEmpresaVista>>{
    return this.http.get<ApiResponse<PublicacionEmpresaVista>>(`${environment.apiUrl}/saas/plataforma/empresas/${id}/publicacion`);
  }
  guardarPublicacionPlataforma(id:number, valor:EditarPublicacionEmpresa):Observable<ApiResponse<PublicacionEmpresaVista>>{
    return this.http.put<ApiResponse<PublicacionEmpresaVista>>(`${environment.apiUrl}/saas/plataforma/empresas/${id}/publicacion`,valor);
  }
  vincularDominioPlataforma(id:number,version:string|null):Observable<ApiResponse<VinculacionDominioVista>>{
    return this.http.post<ApiResponse<VinculacionDominioVista>>(`${environment.apiUrl}/saas/plataforma/empresas/${id}/publicacion/vincular`,{version});
  }
  verificarPublicacionPlataforma(id:number,version:string|null):Observable<ApiResponse<PublicacionEmpresaVista>>{
    return this.http.post<ApiResponse<PublicacionEmpresaVista>>(`${environment.apiUrl}/saas/plataforma/empresas/${id}/publicacion/verificar`,{version});
  }
  getAllPlataforma():Observable<ApiResponse<EmpresaResumen[]>>{return this.http.get<ApiResponse<EmpresaResumen[]>>(`${this.apiUrl}/plataforma`);}
  estadoPlataforma(id:number,activa:boolean):Observable<ApiResponse<EmpresaResumen>>{return this.http.patch<ApiResponse<EmpresaResumen>>(`${this.apiUrl}/${id}/${activa?'activar':'desactivar'}`,{});}
  cerrarAccesosPlataforma(id:number):Observable<ApiResponse<number>>{return this.http.post<ApiResponse<number>>(`${this.apiUrl}/plataforma/${id}/cerrar-accesos`,{});}
  cerrarSuscripcionPlataforma(id:number):Observable<ApiResponse<number>>{return this.http.post<ApiResponse<number>>(`${this.apiUrl}/plataforma/${id}/cerrar-suscripcion`,{});}
  eliminarPlataforma(id:number):Observable<ApiResponse<boolean>>{
    return this.http.delete<ApiResponse<boolean>>(`${this.apiUrl}/plataforma/${id}`);
  }
  crearAdministradorPlataforma(empresaId:number,valor:CreateUsuarioValue):Observable<ApiResponse<Usuario>>{
    return this.http.post<ApiResponse<Usuario>>(`${this.apiUrl}/plataforma/${empresaId}/administrador`,valor);
  }

}
