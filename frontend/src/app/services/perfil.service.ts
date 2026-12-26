import type { ContactosRecuperacionApi, ContactoRecuperacion, DesafioContacto } from '../shared/recuperacion/contactos-recuperacion.model';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';
import { ActualizarPerfilValue, CambiarPasswordValue, Perfil } from '../core/models/perfil.model';

@Injectable({ providedIn: 'root' })
export class PerfilService {
  private readonly apiUrl = `${environment.apiUrl}/perfil`;

  constructor(private http: HttpClient) {}

  readonly contactosRecuperacion: ContactosRecuperacionApi = {
    listar:()=>this.http.get<ApiResponse<ContactoRecuperacion[]>>(`${this.apiUrl}/contactos-recuperacion`),
    solicitar:dto=>this.http.post<ApiResponse<DesafioContacto>>(`${this.apiUrl}/contactos-recuperacion/solicitar`,dto),
    confirmar:dto=>this.http.post<ApiResponse<ContactoRecuperacion>>(`${this.apiUrl}/contactos-recuperacion/confirmar`,dto),
    revocar:dto=>this.http.post<ApiResponse<object>>(`${this.apiUrl}/contactos-recuperacion/revocar`,dto)
  };

  get(): Observable<ApiResponse<Perfil>> {
    return this.http.get<ApiResponse<Perfil>>(this.apiUrl);
  }

  update(valor: ActualizarPerfilValue): Observable<ApiResponse<Perfil>> {
    return this.http.put<ApiResponse<Perfil>>(this.apiUrl, valor);
  }

  actualizarFoto(foto: File): Observable<ApiResponse<Perfil>> {
    const formData = new FormData();
    formData.append('foto', foto, foto.name);
    return this.http.put<ApiResponse<Perfil>>(`${this.apiUrl}/foto`, formData);
  }

  eliminarFoto(): Observable<ApiResponse<Perfil>> {
    return this.http.delete<ApiResponse<Perfil>>(`${this.apiUrl}/foto`);
  }

  cambiarPassword(valor: CambiarPasswordValue): Observable<ApiResponse<object>> {
    return this.http.put<ApiResponse<object>>(`${this.apiUrl}/password`, valor);
  }
}
