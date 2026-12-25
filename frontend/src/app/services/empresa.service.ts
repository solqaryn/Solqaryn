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

  getAllPlataforma():Observable<ApiResponse<EmpresaResumen[]>>{return this.http.get<ApiResponse<EmpresaResumen[]>>(`${this.apiUrl}/plataforma`);}
  eliminarPlataforma(id:number):Observable<ApiResponse<boolean>>{
    return this.http.delete<ApiResponse<boolean>>(`${this.apiUrl}/plataforma/${id}`);
  }
  crearAdministradorPlataforma(empresaId:number,valor:CreateUsuarioValue):Observable<ApiResponse<Usuario>>{
    return this.http.post<ApiResponse<Usuario>>(`${this.apiUrl}/plataforma/${empresaId}/administrador`,valor);
  }

}
