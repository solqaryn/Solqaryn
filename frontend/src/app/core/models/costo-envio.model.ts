import type { DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
export interface CostoEnvio {
  coberturaGeografica?:DireccionGeograficaEntrada|null;
  id: number;
  nombre: string;
  descripcion?: string;
  departamento?: string;
  ciudad?: string;
  zona?: string;
  modalidad?: string;
  monto: number;
  vigenteDesde?: string;
  vigenteHasta?: string;
  prioridad: number;
  esPredeterminado: boolean;
  activo: boolean;
  estaVigente: boolean;
  fechaCreacion: string;
  fechaActualizacion: string;
}

export interface GuardarCostoEnvio {
  coberturaEntrada?:DireccionGeograficaEntrada|null;
  nombre: string;
  descripcion?: string;
  departamento?: string;
  ciudad?: string;
  zona?: string;
  modalidad?: string;
  monto: number;
  vigenteDesde?: string | null;
  vigenteHasta?: string | null;
  prioridad: number;
  esPredeterminado: boolean;
  activo: boolean;
}

export interface ResolverCostoEnvio {
  destinoGeografico?:DireccionGeograficaEntrada|null;
  departamento?: string;
  ciudad?: string;
  zona?: string;
  modalidad?: string;
  fechaUtc?: string;
}
