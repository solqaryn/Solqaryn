import type { DetalleDocumentalConsulta } from '../../shared/detalle-documental/detalle-documental-consulta';
import { idComercial } from '../../shared/detalle-documental/pagina-comercial';
import type { ApiResponse } from '../../core/models/api-response.model';

export { DetalleDocumentalConsulta as DetalleProveedorConsulta, idDetalleDocumental as idDetalleProveedor } from '../../shared/detalle-documental/detalle-documental-consulta';

export function importeProveedor(valor: unknown): boolean {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0;
}

export function fechaProveedor(valor: unknown): boolean {
  return typeof valor === 'string' && Number.isFinite(Date.parse(valor));
}

export function lineasProveedor<T extends { id: number }>(lineas: T[], valida: (linea: T) => boolean): boolean {
  return Array.isArray(lineas) && lineas.every(l => !!l && idComercial(l.id) && valida(l)) &&
    new Set(lineas.map(l => l.id)).size === lineas.length;
}

/** Un HTTP exitoso no confirma una transición si el estado resultante no coincide. */
export function aplicarTransicionProveedor<T extends { id: number; estado: number | string }>(
  consulta: DetalleDocumentalConsulta<T>, version: number, respuesta: ApiResponse<T>,
  esperado: 'Registrada' | 'Confirmada' | 'Anulada', puedeVer: boolean
): boolean {
  if (!consulta.vigente(version)) return false;
  const codigo = esperado === 'Anulada' ? 3 : 2;
  if (!puedeVer || !respuesta?.data || (respuesta.data.estado !== codigo && respuesta.data.estado !== esperado)) {
    consulta.resultadoIncierto(version);
    return false;
  }
  return consulta.aplicarAccion(version, respuesta);
}

/** Una finalización sin respuesta verificable requiere reconciliación, no reenvío. */
export function finalizarSinRespuestaProveedor<T extends { id: number }>(
  consulta: DetalleDocumentalConsulta<T>, version: number
): void {
  if (consulta.vigente(version) && consulta.ocupado()) {
    consulta.resultadoIncierto(version);
    consulta.terminarAccion(version);
  }
}
