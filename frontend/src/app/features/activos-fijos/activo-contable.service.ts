import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';

export interface ActivoContable {
  activoId:number;empresaId:number;compraId:number|null;asientoAdquisicionId:number;
  cuentaActivoId:number;cuentaAcumuladaId:number;cuentaGastoDepreciacionId:number;cuentaPerdidaBajaId:number;
  perfilFiscalId:number;perfilFiscalVersion:string;referenciaRegla:string;metodo:number;inicio:string;vidaMeses:number;
  vidaUnidades:number|null;moneda:string;decimales:number;redondeo:string;costo:number;residual:number;acumulado:number;
  valorLibro:number;mes:number;avance:number;dispuestoContablemente:boolean;version:number;
}
export interface EventoContableActivo {
  id:number;empresaId:number;activoId:number;tipo:number;fecha:string;periodoId:number;asientoId:number|null;
  reversionDeId:number|null;eventoDisposicionId:number|null;importe:number;acumuladoAnterior:number;acumuladoNuevo:number;
  valorLibroAnterior:number;valorLibroNuevo:number;avanceAnterior:number;avanceNuevo:number;mesAnterior:number;mesNuevo:number;
  dispuestoAnterior:boolean;dispuestoNuevo:boolean;version:number;motivo:string;responsable:string;registroUtc:string;
}
export interface OpcionesContablesActivo {
  empresaId:number;activoId:number;perfilFiscalId:number|null;perfilNombre:string|null;perfilVersion:string|null;
  moneda:string;fechaCivil:string;eventoDisposicionId:number|null;eventoReversibleId:number|null;
  periodos:{id:number;desde:string;hasta:string}[];
}
export interface ReferenciaContableActivo {id:number;etiqueta:string;}
export type ClaseReferenciaContable='activo'|'gasto'|'adquisicion';
export interface ContratoContableEntrada {
  asientoAdquisicionId:number|null;cuentaActivoId:number|null;cuentaAcumuladaId:number|null;
  cuentaGastoDepreciacionId:number|null;cuentaPerdidaBajaId:number|null;metodo:number;inicio:string;vidaMeses:number;
  vidaUnidades:number|null;residual:number;perfilFiscalEsperadoId:number;referenciaRegla:string;operacionId:string;versionActivo:number;
}
export interface MovimientoContableEntrada {fecha:string;operacionId:string;version:number;motivo:string;}

@Injectable({providedIn:'root'})
export class ActivoContableApi {
  private readonly http=inject(HttpClient);
  private base(e:number,a:number){
    if(!Number.isSafeInteger(e)||e<=0||!Number.isSafeInteger(a)||a<=0)throw Error('Identidad inválida.');
    return environment.apiUrl+'/empresas/'+e+'/activos-fijos/'+a+'/contabilidad';
  }
  obtener(e:number,a:number){return this.http.get<ApiResponse<ActivoContable|null>>(this.base(e,a));}
  opciones(e:number,a:number){return this.http.get<ApiResponse<OpcionesContablesActivo>>(this.base(e,a)+'/opciones');}
  historial(e:number,a:number,p:number){return this.http.get<ApiResponse<PagedResult<EventoContableActivo>>>(this.base(e,a)+'/historial',{params:new HttpParams().set('pagina',p).set('tamano',20)});}
  referencias(e:number,a:number,clase:ClaseReferenciaContable,q:string,p:number){return this.http.get<ApiResponse<PagedResult<ReferenciaContableActivo>>>(this.base(e,a)+'/referencias',{params:new HttpParams().set('clase',clase).set('q',q.slice(0,80)).set('pagina',p).set('tamano',30)});}
  contrato(e:number,a:number,d:ContratoContableEntrada){return this.http.post<ApiResponse<ActivoContable>>(this.base(e,a)+'/contrato',d);}
  depreciar(e:number,a:number,d:MovimientoContableEntrada&{unidades:number|null}){return this.http.post<ApiResponse<EventoContableActivo>>(this.base(e,a)+'/depreciacion',d);}
  baja(e:number,a:number,d:MovimientoContableEntrada&{eventoDisposicionId:number}){return this.http.post<ApiResponse<EventoContableActivo>>(this.base(e,a)+'/baja',d);}
  revertir(e:number,a:number,d:MovimientoContableEntrada&{eventoId:number}){return this.http.post<ApiResponse<EventoContableActivo>>(this.base(e,a)+'/reversion',d);}
}
