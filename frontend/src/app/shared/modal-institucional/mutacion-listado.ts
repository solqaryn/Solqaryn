import { HttpErrorResponse } from '@angular/common/http';
import type { WritableSignal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Observable } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { AppAlertData } from '../alerts/app-alert.service';
import type { crearAccionesInstitucionales } from './acciones-institucionales';
import { ejecutarConfirmacionInstitucional } from './confirmacion-institucional';

type Acciones = Pick<ReturnType<typeof crearAccionesInstitucionales>, 'contexto' | 'vigente' | 'confirmar'>;
type AccionMutacion = 'Activar' | 'Desactivar' | 'EliminarLogico';

interface MutacionListado<T> {
  acciones: Acciones;
  ocupado: WritableSignal<boolean>;
  accion: AccionMutacion;
  confirmacion: AppAlertData;
  solicitud: () => Observable<ApiResponse<T>>;
  validar: (datos: T) => boolean;
  alConfirmar: () => void;
  alFallar: (error: unknown) => void;
}

/** Serializa confirmación y escritura. No aplica respuestas de otra sesión,
 * empresa o permiso revocado ni confunde un HTTP 200 rechazado con éxito.
 * La lectura posterior corresponde al consumidor; no se reintenta la escritura. */
export async function ejecutarMutacionListado<T>(op: MutacionListado<T>): Promise<void> {
  const inicial = op.acciones.contexto();
  const vigente = () => op.acciones.vigente(inicial, 'Ver') && op.acciones.vigente(inicial, op.accion);
  const resultado = await ejecutarConfirmacionInstitucional({
    ocupado: op.ocupado,
    autoridad: () => op.acciones.contexto(),
    permisoVigente: vigente,
    solicitar: () => op.acciones.confirmar(op.accion, op.confirmacion),
    aceptar: respuesta => respuesta === true,
    ejecutar: async (_, sigueVigente) => {
      const respuesta = await firstValueFrom(op.solicitud());
      if (!sigueVigente()) return;
      if (respuesta?.success !== true || !op.validar(respuesta.data)) {
        op.alFallar(null);
        return;
      }
      op.alConfirmar();
    }
  });
  if ((resultado.estado === 'error-confirmacion' || resultado.estado === 'resultado-incierto') && vigente()) {
    op.alFallar(resultado.error);
  }
}

export function estadoRegistroConfirmado(datos: unknown, id: number, campo: 'activo' | 'activa', esperado: boolean): boolean {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return false;
  const registro = datos as Record<string, unknown>;
  return Number.isSafeInteger(id) && id > 0 && registro['id'] === id && registro[campo] === esperado;
}

export function eliminacionRegistroConfirmada(datos: unknown): boolean {
  return !!datos && typeof datos === 'object' && !Array.isArray(datos) && Object.keys(datos).length === 0;
}

export function mensajeErrorMutacionListado(error: unknown, alternativo: string): string {
  const mensaje = error instanceof HttpErrorResponse ? error.error?.message : null;
  return typeof mensaje === 'string' && mensaje.trim() ? mensaje : alternativo;
}
