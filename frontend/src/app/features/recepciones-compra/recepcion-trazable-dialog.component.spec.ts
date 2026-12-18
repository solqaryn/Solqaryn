import type { RecepcionCompraDetalle } from '../../core/models/recepcion-compra.model';
import { requiereTraza, validarPartidas } from './recepcion-trazable-dialog.component';

function detalle(id: number, cantidadAceptada: number, lote = false, serie = false): RecepcionCompraDetalle {
  return { id, ordenCompraDetalleId: id, productoId: 4, productoVarianteId: 5, almacenId: 6,
    cantidadAceptada, cantidadRecibida: cantidadAceptada, cantidadDanada: 0, cantidadFaltante: 0,
    cantidadSobrante: 0, costoUnitarioSnapshot: 10, controlaLote: lote, controlaNumeroSerie: serie };
}
function fila(detalleId: number, key: number, cantidad: number, loteId: number | null, serieId: number | null) {
  return { key, detalleId, cantidad, codigo: 'QA', buscando: false,
    seleccion: { loteId, serieId, cantidad: 1, loteCodigo: loteId ? 'QA-L' : null, numeroSerie: serieId ? 'QA-S' : null } };
}

describe('QA-FN-01 P2 selección de recepción', () => {
  it('serializa el contrato de confirmación con el ID del detalle y cantidades exactas', () => {
    expect(validarPartidas([detalle(20, 5, true)], [fila(20, 1, 2, 7, null), fila(20, 2, 3, 8, null)])).toEqual({
      detalles: [{ recepcionCompraDetalleId: 20, partidas: [
        { loteId: 7, serieId: null, cantidad: 2 }, { loteId: 8, serieId: null, cantidad: 3 }
      ] }]
    });
  });
  it('no permite faltantes, excedentes, decimales, partidas no verificadas ni duplicación de lote', () => {
    const l = detalle(20, 5, true);
    for (const fs of [[fila(20, 1, 4, 7, null)], [fila(20, 1, 6, 7, null)], [fila(20, 1, 5.5, 7, null)],
      [{ ...fila(20, 1, 5, 7, null), seleccion: undefined }], [fila(20, 1, 2, 7, null), fila(20, 2, 3, 7, null)]])
      expect(validarPartidas([l], fs)).toBeNull();
  });
  it('no permite repetir una serie en dos detalles ni asignar más de una unidad por serie', () => {
    expect(validarPartidas([detalle(20, 1, true, true), detalle(21, 1, true, true)],
      [fila(20, 1, 1, 7, 8), fila(21, 2, 1, 7, 8)])).toBeNull();
    expect(validarPartidas([detalle(20, 2, true, true)], [fila(20, 1, 2, 7, 8)])).toBeNull();
  });
  it('conserva la confirmación ordinaria y no pide identificadores para cantidades no aceptadas', () => {
    expect(requiereTraza(detalle(20, 5))).toBe(false);
    expect(requiereTraza(detalle(20, 0, true, true))).toBe(false);
    expect(requiereTraza(detalle(20, 5, true, true))).toBe(true);
  });
});
