import type { DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { DocumentoEntrada, DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
import { TelefonoEntrada } from '../../shared/telefonia/telefono-reglas';
export interface Proveedor {
  documentoRegistrado?: boolean;
  documentoResumen?: DocumentoIdentidadResumen;
  id: number;
  nombre: string;
  telefono?: string;
  documento?: string;
  correo?: string;
  direccion?: string;
  direccionGeografica?:DireccionGeograficaEntrada|null;
  direccionEntrada?:DireccionGeograficaEntrada|null;
  activo: boolean;
  totalCompras: number;
  totalComprado: number;
  creadoPorNombreUsuario?: string;
  fechaCreacion: string;
}

export interface ProveedorFormValue {
  documentoEntrada?: DocumentoEntrada;
  telefonoEntrada?: TelefonoEntrada;
  nombre: string;
  telefono?: string;
  documento?: string;
  correo?: string;
  direccion?: string;
  direccionGeografica?:DireccionGeograficaEntrada|null;
  direccionEntrada?:DireccionGeograficaEntrada|null;
  activo?: boolean;
}
