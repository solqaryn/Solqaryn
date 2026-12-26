import type { DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { DocumentoEntrada, DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
export interface Cliente {
  documentoRegistrado?: boolean;
  documentoResumen?: DocumentoIdentidadResumen;
  id: number;
  nombre: string;
  telefono?: string;
  identidadORTN?: string;
  correo?: string;
  direccion?: string;
  direccionGeografica?:DireccionGeograficaEntrada|null;
  direccionEntrada?:DireccionGeograficaEntrada|null;
  activo: boolean;
  totalVentas: number;
  totalVendido: number;
  tipoClienteId: number;
  tipoClienteNombre: string;
  tipoClienteColorHex: string;
  creadoPorNombreUsuario?: string;
  fechaCreacion: string;
}

export interface ClienteFormValue {
  documentoEntrada?: DocumentoEntrada;
  nombre: string;
  telefono?: string;
  identidadORTN?: string;
  correo?: string;
  direccion?: string;
  direccionGeografica?:DireccionGeograficaEntrada|null;
  direccionEntrada?:DireccionGeograficaEntrada|null;
  tipoClienteId?: number;
  activo?: boolean;
}
