import { TelefonoEntrada } from '../../shared/telefonia/telefono-reglas';
import { ImpuestoAplicado, ResultadoCalculo } from './venta.model';

export interface CompraDetalle {
  almacenId?: number | null;
  ubicacionAlmacenId?: number | null;
  id: number;
  productoId: number;
  productoVarianteId?: number;
  productoNombre: string;
  productoMarca: string;
  productoModelo: string;
  productoColor?: string;
  productoTalla?: string;
  productoSku?: string;
  productoImagenPrincipalUrl?: string;
  cantidad: number;
  costoUnitario: number;
  subtotal: number;
}

export interface CompraDocumento {
  id: number;
  compraId: number;
  nombreOriginal: string;
  contentType: string;
  sizeBytes: number;
  esImagen: boolean;
  cargaPendiente?: boolean;
  retiroPendiente?: boolean;
  operacionCarga?: string | null;
  fechaCreacion: string;
  creadoPorNombreUsuario?: string;
}

export interface Compra {
  id: number;
  numeroCompra: string;
  fecha: string;
  proveedorId?: number | null;
  proveedorNombre: string;
  proveedorTelefono?: string;
  proveedorDocumento?: string;
  documentoReferencia?: string;
  estado: 'Borrador' | 'Confirmada' | 'Anulada';
  estadoPago: 'Pendiente' | 'Pagado' | 'Parcial';
  metodoPago: 'Efectivo' | 'Transferencia' | 'Tarjeta' | 'Otro';
  subtotal: number;
  descuento: number;
  impuesto: number;
  total: number;
  notas?: string;
  detalles: CompraDetalle[];
  impuestosAplicados: ImpuestoAplicado[];
  creadoPorNombreUsuario?: string;
  fechaCreacion: string;
  confirmadoPorNombreUsuario?: string;
  fechaConfirmacion?: string;
  anuladoPorNombreUsuario?: string;
  fechaAnulacion?: string;
  motivoAnulacion?: string;
}

export interface CompraDetalleInput {
  almacenId?: number | null;
  ubicacionAlmacenId?: number | null;
  productoId: number;
  productoVarianteId?: number | null;
  cantidad: number;
  costoUnitario: number;
}

export interface CompraFormValue {
  proveedorTelefonoEntrada?:TelefonoEntrada;
  proveedorId?: number | null;
  proveedorNombre: string;
  proveedorTelefono?: string;
  proveedorDocumento?: string;
  documentoReferencia?: string;
  metodoPago: string;
  estadoPago: string;
  descuento: number;
  impuesto: number;
  notas?: string;
  detalles: CompraDetalleInput[];
}

export type { ResultadoCalculo };
