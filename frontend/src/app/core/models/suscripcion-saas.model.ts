export interface SuscripcionSaaS {
  id: number;
  planCodigo: string;
  planNombre: string;
  estado: number | string;
  inicioUtc: string;
  finUtc?: string | null;
}

export interface LimiteSuscripcionSaaS {
  clave: string;
  valorMaximo?: number | null;
}

export interface EntitlementModuloSaaS {
  moduloClave: string;
  habilitado: boolean;
  motivo: number | string;
  planId?: number | null;
  planCodigo?: string | null;
}

export interface PaginaSuscripcionSaaS<T> {
  items: T[];
  pagina: number;
  tamanoPagina: number;
  total: number;
}

export interface OnboardingSuscripcionSaaS {
  planCodigo: string;
  inicioUtc: string;
}

export interface RespaldoPlanPlataforma {habilitado:boolean;retencionSemanas:number|null;maxMiB:number|null;}
export interface PlanModulosPlataforma {id:number;codigo:string;nombre:string;activo:boolean;asignado?:boolean;modulos:string[];respaldos?:RespaldoPlanPlataforma|null;}

export interface PlanActualEmpresaPlataforma {empresaId:number;planId:number|null;planNombre:string|null;planActivo:boolean|null;suscripcionId:number|null;}
