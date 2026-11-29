import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export interface SucursalImagen {
  id: string;
  portada: boolean;
}
export interface SucursalGaleria {
  version: string;
  imagenes: SucursalImagen[];
  retirosPendientes: number;
}

@Injectable({ providedIn: 'root' })
export class SucursalGaleriaService {
  private readonly http = inject(HttpClient);

  private ruta(sucursalId: number, empresaId: number): string {
    if (![sucursalId, empresaId].every(id => Number.isSafeInteger(id) && id > 0))
      throw new Error('La sucursal y la empresa deben ser válidas.');
    return `${environment.apiUrl}/sucursales/${sucursalId}/galeria/empresas/${empresaId}`;
  }

  obtener(sucursalId: number, empresaId: number) {
    return this.http.get<ApiResponse<SucursalGaleria>>(this.ruta(sucursalId, empresaId));
  }

  imagen(sucursalId: number, empresaId: number, imagenId: string) {
    if (!/^[a-f0-9]{32}$/.test(imagenId)) throw new Error('Identificador de fotografía no válido.');
    return this.http.get(`${this.ruta(sucursalId, empresaId)}/imagenes/${imagenId}`, { responseType: 'blob' });
  }

  guardar(sucursalId: number, empresaId: number, version: string, orden: string[], archivos: File[]) {
    const datos = new FormData();
    datos.append('Version', version);
    for (const ref of orden) datos.append('Orden', ref);
    for (const archivo of archivos) datos.append('Archivos', archivo, archivo.name);
    return this.http.put<ApiResponse<SucursalGaleria>>(this.ruta(sucursalId, empresaId), datos);
  }
}
