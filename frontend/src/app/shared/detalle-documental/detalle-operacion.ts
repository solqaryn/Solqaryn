import type { Compra, CompraDocumento } from '../../core/models/compra.model';
import type { Venta, ImpuestoAplicado } from '../../core/models/venta.model';
import type { ApiResponse } from '../../core/models/api-response.model';
import { idComercial } from './pagina-comercial';

const fecha = (v: unknown): boolean => typeof v === 'string' && Number.isFinite(Date.parse(v));
const importe = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const texto = (v: unknown): boolean => typeof v === 'string';
const fechaOpcional = (v: unknown): boolean => v == null || fecha(v);
function unicos<T>(values: T[], key: (value: T) => number, valido: (value: T) => boolean): boolean {
  return Array.isArray(values) && values.every(value => !!value && idComercial(key(value)) && valido(value)) &&
    new Set(values.map(key)).size === values.length;
}
function impuesto(i: ImpuestoAplicado): boolean {
  return texto(i.nombre) && importe(i.tasa) && importe(i.baseImponible) && importe(i.monto);
}
function base(d: Compra | Venta): boolean {
  return idComercial(d.id) && ['Borrador','Confirmada','Anulada'].includes(d.estado) &&
    ['Pendiente','Pagado','Parcial'].includes(d.estadoPago) && texto(d.metodoPago) &&
    fecha(d.fecha) && fecha(d.fechaCreacion) && fechaOpcional(d.fechaConfirmacion) && fechaOpcional(d.fechaAnulacion) &&
    [d.subtotal,d.descuento,d.impuesto,d.total].every(importe) &&
    unicos(d.impuestosAplicados, i => i.impuestoId, impuesto);
}
function linea(d: Compra['detalles'][number] | Venta['detalles'][number]): boolean {
  return idComercial(d.productoId) && (d.productoVarianteId == null || idComercial(d.productoVarianteId)) &&
    texto(d.productoNombre) && typeof d.cantidad === 'number' && Number.isFinite(d.cantidad) &&
    d.cantidad > 0 && importe(d.subtotal);
}
export function compraDetalleValido(d: Compra): boolean {
  return base(d) && texto(d.numeroCompra) && !!d.numeroCompra.trim() && texto(d.proveedorNombre) &&
    unicos(d.detalles, l => l.id, l => linea(l) && importe(l.costoUnitario));
}
export function ventaDetalleValido(d: Venta): boolean {
  return base(d) && texto(d.numeroVenta) && !!d.numeroVenta.trim() && texto(d.clienteNombre) &&
    importe(d.costoEnvio) && typeof d.envioExonerado === 'boolean' && Number.isFinite(d.utilidadBruta) &&
    (d.facturaId == null || idComercial(d.facturaId)) &&
    unicos(d.detalles, l => l.id, l => linea(l) && importe(l.precioUnitario)) &&
    unicos(d.descuentosAplicados, l => l.descuentoId, l => texto(l.nombre) && importe(l.monto));
}
export const TIPOS_COMPROBANTE = ['image/jpeg','image/png','image/webp','application/pdf'] as const;
export function documentoCompraValido(d: CompraDocumento, compraId: number): boolean {
  return !!d && idComercial(d.id) && d.compraId === compraId && texto(d.nombreOriginal) && !!d.nombreOriginal.trim() &&
    typeof d.contentType === 'string' && TIPOS_COMPROBANTE.some(tipo => tipo === d.contentType.toLowerCase()) && Number.isSafeInteger(d.sizeBytes) && d.sizeBytes > 0 &&
    typeof d.esImagen === 'boolean' && d.esImagen === d.contentType.toLowerCase().startsWith('image/') && fecha(d.fechaCreacion) &&
    (d.cargaPendiente === undefined || typeof d.cargaPendiente === 'boolean') &&
    (d.retiroPendiente === undefined || typeof d.retiroPendiente === 'boolean') &&
    !(d.cargaPendiente && d.retiroPendiente) &&
    (d.cargaPendiente ? typeof d.operacionCarga === 'string' && /^[a-f0-9]{32}$/.test(d.operacionCarga) :
      d.operacionCarga == null);
}
export function documentosCompraValidos(d: CompraDocumento[], compraId: number): boolean {
  return unicos(d, x => x.id, x => documentoCompraValido(x, compraId));
}
export function transicionOperacionConfirmada<T extends Compra | Venta>(
  respuesta: ApiResponse<T> | null | undefined, id: number, estado: 'Confirmada' | 'Anulada', validar: (d: T) => boolean
): boolean {
  return respuesta?.success === true && !!respuesta.data && respuesta.data.id === id &&
    respuesta.data.estado === estado && validar(respuesta.data);
}
