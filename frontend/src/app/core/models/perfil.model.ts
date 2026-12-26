import { DocumentoEntrada, DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
import { TelefonoEntrada } from '../../shared/telefonia/telefono-reglas';
export interface Perfil {
  documentoRegistrado?:boolean; documentoResumen?:DocumentoIdentidadResumen;
  telefonoE164?:string|null;
  telefonoReglaId?:number|null;
  id: number;
  nombreUsuario: string;
  nombreCompleto: string;
  rol: string;
  fotoPerfilUrl?: string;
  fechaCreacion: string;
}

export interface ActualizarPerfilValue {
  documentoEntrada?:DocumentoEntrada;
  telefonoEntrada?:TelefonoEntrada;
  nombreUsuario: string;
  nombreCompleto: string;
}

export interface CambiarPasswordValue {
  passwordActual: string;
  passwordNueva: string;
}
