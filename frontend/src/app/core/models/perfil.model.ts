import { TelefonoEntrada } from '../../shared/telefonia/telefono-reglas';
export interface Perfil {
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
  telefonoEntrada?:TelefonoEntrada;
  nombreUsuario: string;
  nombreCompleto: string;
}

export interface CambiarPasswordValue {
  passwordActual: string;
  passwordNueva: string;
}
