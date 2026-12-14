import { fechaReporteValida, idReporteOpcional, idReporteValido, numeroReporteValido } from './consulta-reporte';
import type { ReporteVentasDetalleDto, ReporteVentasFiltroDto, ReporteVentasResumenDto } from '../../core/models/reporte-ventas.models';
import type { ReporteComprasDetalleDto, ReporteComprasFiltroDto } from '../../core/models/reporte-compras.models';
import type { ReporteRentabilidadDto } from '../../core/models/reporte-rentabilidad.models';

function rangoValido(desde?: string | null, hasta?: string | null): boolean {
  return (!desde || fechaReporteValida(desde)) && (!hasta || fechaReporteValida(hasta)) &&
    (!desde || !hasta || Date.parse(desde) <= Date.parse(hasta));
}
function paginacionValida(f: { page: number; pageSize: number }): boolean {
  return idReporteValido(f.page) && idReporteValido(f.pageSize);
}
export function filtroVentasValido(f: ReporteVentasFiltroDto): boolean {
  return paginacionValida(f) && rangoValido(f.desde, f.hasta) &&
    [f.vendedorId, f.clienteId, f.sucursalId, f.categoriaId, f.productoId, f.varianteId,
      f.marcaId, f.modeloId, f.colorId, f.tallaId].every(idReporteOpcional);
}
export function filtroComprasValido(f: ReporteComprasFiltroDto): boolean {
  return paginacionValida(f) && rangoValido(f.desdeUtc, f.hastaUtc) &&
    [f.proveedorId, f.productoId, f.productoVarianteId].every(idReporteOpcional);
}
export function resumenVentasValido(r: ReporteVentasResumenDto | null): boolean {
  return !!r && [r.importeBruto, r.subtotal, r.descuento, r.impuesto, r.total,
    r.costoTotal, r.utilidadBruta].every(numeroReporteValido);
}
export function filaVentasValida(r: ReporteVentasDetalleDto, f: ReporteVentasFiltroDto): boolean {
  return idReporteValido(r.ventaId) && idReporteValido(r.productoId) &&
    idReporteOpcional(r.productoVarianteId) && fechaReporteValida(r.fecha) &&
    typeof r.numeroVenta === 'string' && typeof r.productoNombre === 'string' &&
    [r.cantidad, r.precioUnitario, r.costoUnitario, r.subtotal, r.utilidadBruta].every(numeroReporteValido) &&
    (!f.productoId || r.productoId === f.productoId) &&
    (!f.varianteId || r.productoVarianteId === f.varianteId) &&
    (!f.clienteId || r.clienteId === f.clienteId) &&
    (!f.vendedorId || r.vendedorId === f.vendedorId) &&
    (!f.sucursalId || r.sucursalId === f.sucursalId) &&
    (!f.categoriaId || r.categoriaId === f.categoriaId);
}
export function filaComprasValida(r: ReporteComprasDetalleDto, f: ReporteComprasFiltroDto): boolean {
  return idReporteValido(r.ordenCompraId) && idReporteValido(r.ordenCompraDetalleId) &&
    idReporteValido(r.proveedorId) && idReporteValido(r.productoId) &&
    idReporteOpcional(r.productoVarianteId) && fechaReporteValida(r.fechaCreacionUtc) &&
    typeof r.numeroOrden === 'string' && typeof r.proveedorNombre === 'string' && typeof r.moneda === 'string' &&
    [r.cantidadOrdenada, r.precioUnitarioOrdenado, r.cantidadRecibida, r.cantidadAceptada,
      r.cantidadDanada, r.cantidadFaltante, r.cantidadSobrante, r.cantidadDevueltaEfectiva].every(numeroReporteValido) &&
    [r.precioUnitarioFacturado, r.variacionPrecioAbsoluta, r.desviacionEntregaDias,
      r.cantidadEvaluadaOrdenada, r.cantidadEvaluadaAceptada, r.cantidadEvaluadaDanada,
      r.cantidadEvaluadaSobrante].every(v => v == null || numeroReporteValido(v)) &&
    (!f.proveedorId || r.proveedorId === f.proveedorId) &&
    (!f.productoId || r.productoId === f.productoId) &&
    (!f.productoVarianteId || r.productoVarianteId === f.productoVarianteId);
}
export function rentabilidadValida(rows: ReporteRentabilidadDto[]): boolean {
  return Array.isArray(rows) && rows.every(r => !!r && idReporteOpcional(r.agrupacionId) &&
    typeof r.agrupacion === 'string' && typeof r.nombre === 'string' &&
    typeof r.semantica === 'string' && r.semantica.trim().length > 0 &&
    typeof r.incluyeDescuentoEncabezadoEnUtilidad === 'boolean' &&
    [r.venta, r.costo, r.utilidadBruta].every(numeroReporteValido)) &&
    rows.every(r => r.semantica === rows[0].semantica &&
      r.incluyeDescuentoEncabezadoEnUtilidad === rows[0].incluyeDescuentoEncabezadoEnUtilidad);
}
