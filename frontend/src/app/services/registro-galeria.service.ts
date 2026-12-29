import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export const MODULOS_REGISTRO_GALERIA = {
  almacenes: 'Almacenes',
  'ubicaciones-almacen': 'UbicacionesAlmacen',
  proveedores: 'Proveedores',
  cajas: 'Caja',
  'activos-fijos': 'ActivosFijos'
} as const;
export type TipoRegistroGaleria = keyof typeof MODULOS_REGISTRO_GALERIA;
export function tipoRegistroGaleriaValido(tipo: string): tipo is TipoRegistroGaleria {
  return Object.hasOwn(MODULOS_REGISTRO_GALERIA, tipo);
}

export interface RegistroImagen {
  id: string;
  portada: boolean;
}
export interface RegistroGaleria {
  version: string;
  imagenes: RegistroImagen[];
  retirosPendientes: number;
}

@Injectable({ providedIn: 'root' })
export class RegistroGaleriaService {
  private readonly http = inject(HttpClient);

  private ruta(tipo: TipoRegistroGaleria, registroId: number, empresaId: number): string {
    if (!tipoRegistroGaleriaValido(tipo)) throw new Error('Tipo de registro no permitido.');
    if (![registroId, empresaId].every(id => Number.isSafeInteger(id) && id > 0))
      throw new Error('El registro y la empresa deben ser válidas.');
    return `${environment.apiUrl}/${tipo}/${registroId}/galeria/empresas/${empresaId}`;
  }

  obtener(tipo: TipoRegistroGaleria, registroId: number, empresaId: number) {
    return this.http.get<ApiResponse<RegistroGaleria>>(this.ruta(tipo, registroId, empresaId));
  }

  imagen(tipo: TipoRegistroGaleria, registroId: number, empresaId: number, imagenId: string) {
    if (!/^[a-f0-9]{32}$/.test(imagenId)) throw new Error('Identificador de fotografía no válido.');
    return this.http.get(`${this.ruta(tipo, registroId, empresaId)}/imagenes/${imagenId}`, { responseType: 'blob' });
  }

  guardar(tipo: TipoRegistroGaleria, registroId: number, empresaId: number, version: string, orden: string[], archivos: File[]) {
    const datos = new FormData();
    datos.append('Version', version);
    for (const ref of orden) datos.append('Orden', ref);
    for (const archivo of archivos) datos.append('Archivos', archivo, archivo.name);
    return this.http.put<ApiResponse<RegistroGaleria>>(this.ruta(tipo, registroId, empresaId), datos);
  }
}
