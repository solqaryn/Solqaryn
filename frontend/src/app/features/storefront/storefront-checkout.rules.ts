import {monedaRegional} from "../../shared/localizacion/formato-regional";
import { CheckoutEnvioRequest, CheckoutLineaValidada, DatosCompradorCheckout, FiscalCheckout } from './storefront.models';
import { normalizarTelefonoWhatsApp } from '../../core/services/whatsapp-share.service';

/** V6 legacy receipts have no fiscal breakdown. New snapshots must reconcile exactly. */
export function fiscalCheckoutValido(fiscal: FiscalCheckout | null | undefined, subtotal: number, envio: number, total: number, monedaEsperada?:string|null): boolean {
  const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;
  if (fiscal == null) return igual(total, subtotal + envio);
  const montos = [fiscal.importeProductos, fiscal.subtotal, fiscal.totalDescuento, fiscal.impuestoIncluido, fiscal.impuestoAdicional];
  const legado=fiscal.version===1&&fiscal.decimalesMoneda==null&&fiscal.codigoMoneda==null&&fiscal.especificacionMonedaId==null;
  const normalizado=fiscal.version===2&&Number.isInteger(fiscal.decimalesMoneda)&&fiscal.decimalesMoneda!>=0&&fiscal.decimalesMoneda!<=2&&
    typeof fiscal.codigoMoneda==='string'&&/^[A-Z]{3}$/.test(fiscal.codigoMoneda)&&(!monedaEsperada||fiscal.codigoMoneda===monedaEsperada)&&
    Number.isSafeInteger(fiscal.especificacionMonedaId)&&fiscal.especificacionMonedaId!>0;
  const precision=normalizado?fiscal.decimalesMoneda!:2;
  const importeValido=(m:number)=>Number.isFinite(m)&&m>=0&&Math.abs(m*10**precision-Math.round(m*10**precision))<0.00001;
  if ((!legado&&!normalizado) || !montos.every(m => importeValido(m)) ||
      (normalizado&&![subtotal,envio,total].every(importeValido)) ||
      !Array.isArray(fiscal.impuestos) || !fiscal.impuestos.every(i => i && importeValido(i.monto) && i.monto > 0 &&
        typeof i.incluidoEnPrecio === 'boolean' && typeof i.nombre === 'string' && typeof i.codigo === 'string')) return false;
  return igual(fiscal.subtotal, subtotal) && igual(fiscal.importeProductos - fiscal.totalDescuento, subtotal) &&
    igual(fiscal.impuestoIncluido, fiscal.impuestos.filter(i => i.incluidoEnPrecio).reduce((s,i) => s+i.monto,0)) &&
    igual(fiscal.impuestoAdicional, fiscal.impuestos.filter(i => !i.incluidoEnPrecio).reduce((s,i) => s+i.monto,0)) &&
    igual(total, subtotal + envio + fiscal.impuestoAdicional);
}

export function urlCheckoutPermitida(url: string, origenesPermitidos: readonly string[]): string {
  try {
    const destino = new URL(url);
    const permitidos = new Set(origenesPermitidos.map(origen => {
      try { return new URL(origen).origin; } catch { return ''; }
    }).filter(Boolean));
    return destino.protocol === 'https:' && permitidos.has(destino.origin) ? destino.toString() : '';
  } catch {
    return '';
  }
}

export function normalizarDatosComprador(datos: DatosCompradorCheckout): DatosCompradorCheckout {
  return {
    nombre: datos.nombre.trim().replace(/\s+/g, ' ').slice(0, 120),
    telefono: normalizarTelefonoWhatsApp(datos.telefono),
    ...(datos.telefonoEntrada?{telefonoEntrada:datos.telefonoEntrada}:{}),
    correo: datos.correo?.trim().toLowerCase().slice(0, 160) || undefined,
    notas: datos.notas?.trim().slice(0, 600) || undefined
  };
}

export interface ProductoMensajeWhatsApp {
  nombre: string;
  modelo?: string;
  sku?: string;
  unidades: number;
  precioUnitario: number;
  subtotal: number;
  enlace?: string;
}

export function mensajeWhatsappCompraDirecta(
  comercio: string,
  moneda: string,
  producto: ProductoMensajeWhatsApp
): string {
  const formato = {format:(m:number)=>monedaRegional(m,moneda)??'Importe no disponible'};
  const marca = limpiarTextoWhatsapp(comercio || 'Empresa');
  const nombre = limpiarTextoWhatsapp(producto.nombre);
  const modelo = producto.modelo ? limpiarTextoWhatsapp(producto.modelo) : '';
  const sku = producto.sku ? limpiarTextoWhatsapp(producto.sku) : '';
  const enlace = enlaceProductoSeguro(producto.enlace);

  return [
    `🛍️ *Solicitud de compra — ${marca}*`,
    '',
    `📦 *${nombre}*`,
    modelo ? `Modelo: ${modelo}` : '',
    sku ? `SKU: ${sku}` : '',
    enlace ? `🔗 *Ver producto:* ${enlace}` : '',
    '',
    `Cantidad: *${producto.unidades}*`,
    `Precio unitario: ${formato.format(producto.precioUnitario)}`,
    `💰 *TOTAL: ${formato.format(producto.subtotal)}*`,
    '',
    `✅ Solicitud generada desde *${marca}*.`,
    'La empresa confirmará disponibilidad, entrega y condiciones.'
  ].filter((linea, indice, lineas) => linea !== '' || (indice > 0 && lineas[indice - 1] !== '')).join('\n').trim();
}

export function mensajeWhatsappCheckout(
  comercio: string,
  comprador: DatosCompradorCheckout,
  referencia: string,
  moneda: string,
  lineas: readonly CheckoutLineaValidada[],
  total: number,
  enlacesProducto: Readonly<Record<number, string>> = {},
  envio?: { monto: number; nombre: string; cobertura?: CheckoutEnvioRequest },
  fiscal?: FiscalCheckout | null
): string {
  const formato = {format:(m:number)=>monedaRegional(m,moneda)??'Importe no disponible'};
  const marca = limpiarTextoWhatsapp(comercio || 'Empresa');
  const nombreCliente = limpiarTextoWhatsapp(comprador.nombre);
  const referenciaLimpia = limpiarTextoWhatsapp(referencia);
  const bloquesProductos = lineas.map((linea, indice) => {
    const nombre = limpiarTextoWhatsapp(linea.nombre);
    const modelo = linea.modelo ? `\nModelo: ${limpiarTextoWhatsapp(linea.modelo)}` : '';
    const sku = linea.sku ? `\nSKU: ${limpiarTextoWhatsapp(linea.sku)}` : '';
    const enlace = enlaceProductoSeguro(enlacesProducto[linea.productoId]);
    return [
      `📦 *Producto ${indice + 1}*`,
      `*${nombre}*${modelo}${sku}`,
      enlace ? `🔗 Ver producto: ${enlace}` : '',
      `Cantidad: ${linea.unidades}`,
      `Precio unitario: ${formato.format(linea.precioUnitario)}`,
      `Subtotal: *${formato.format(linea.total)}*`
    ].filter(Boolean).join('\n');
  }).join('\n\n');

  const contacto = comprador.telefono
    ? `📱 *Teléfono:* ${limpiarTextoWhatsapp(comprador.telefono)}`
    : '';
  const correo = comprador.correo
    ? `✉️ *Correo:* ${limpiarTextoWhatsapp(comprador.correo)}`
    : '';
  const notas = comprador.notas
    ? `\n\n📝 *Nota del cliente*\n${limpiarTextoWhatsapp(comprador.notas)}`
    : '';

  return [
    `🛍️ *Nueva solicitud de compra — ${marca}*`,
    '',
    `🔖 *Referencia:* ${referenciaLimpia}`,
    '',
    '👤 *Cliente*',
    nombreCliente,
    contacto,
    correo,
    '',
    '────────────',
    '*Detalle del pedido*',
    '',
    bloquesProductos,
    '',
    ...(fiscal ? [
      `Productos antes de descuentos: ${formato.format(fiscal.importeProductos)}`,
      `Descuentos aplicados: ${formato.format(fiscal.totalDescuento)}`,
      `Subtotal productos: ${formato.format(fiscal.subtotal)}`,
      `Impuestos incluidos (no sumar): ${formato.format(fiscal.impuestoIncluido)}`,
      `Impuestos adicionales: ${formato.format(fiscal.impuestoAdicional)}`
    ] : []),
    ...(envio ? [
      '🚚 *Envío*',
      limpiarTextoWhatsapp(envio.nombre),
      Object.values(envio.cobertura ?? {}).filter(Boolean).map(valor => limpiarTextoWhatsapp(String(valor))).join(' · '),
      `Costo de envío: *${formato.format(envio.monto)}*`
    ] : []),
    '────────────',
    `💰 *TOTAL: ${formato.format(total)}*`,
    notas,
    '',
    `✅ Solicitud generada desde *${marca}*.`,
    'La empresa confirmará disponibilidad, entrega y condiciones antes de finalizar la compra.'
  ].filter(linea => linea !== '').join('\n');
}

function limpiarTextoWhatsapp(valor: string): string {
  return valor
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function enlaceProductoSeguro(valor: string | undefined): string {
  if (!valor) return '';
  try {
    const url = new URL(valor);
    const loopbackHttp = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    return url.protocol === 'https:' || loopbackHttp ? url.toString() : '';
  } catch {
    return '';
  }
}
