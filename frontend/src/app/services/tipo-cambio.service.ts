import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export interface TipoCambioReferencia {
  id:number; parTipoCambioId:number; origenEspecificacionId:number; codigoOrigen:string;
  destinoEspecificacionId:number; codigoDestino:string; fuenteId:number; version:number;
  destinoPorOrigen:string; desdeUtc:string; hastaUtc:string; fechaRegistroUtc:string;
  publicadaUtc:string|null; retiradaUtc:string|null; revision:number;
}
export interface TipoCambioRegistro {
  origenEspecificacionId:number; destinoEspecificacionId:number; fuenteId:number;
  destinoPorOrigen:string; desdeUtc:string; hastaUtc:string;
}
export interface CotizacionTipoCambio {
  tasaId:number; origenEspecificacionId:number; codigoOrigen:string;
  destinoEspecificacionId:number; codigoDestino:string; fuenteId:number; fuenteProveedor:string; fuenteVersion:string; tasa:string;
  fechaOperacionUtc:string; venceUtc:string; importeOrigen:string; decimalesOrigen:number;
  importeDestino:string; decimalesDestino:number;
}
export interface TipoCambioPagina {items:TipoCambioReferencia[];total:number;pagina:number;tamano:number}

@Injectable({providedIn:'root'})
export class TipoCambioService {
  private readonly http=inject(HttpClient);
  private readonly url=environment.apiUrl+'/geografia/tipos-cambio';

  listar(pagina=1,tamano=25,origen?:number,destino?:number,publicada?:boolean){
    let params=new HttpParams().set('pagina',pagina).set('tamano',tamano);
    if(origen!==undefined)params=params.set('origen',origen);
    if(destino!==undefined)params=params.set('destino',destino);
    if(publicada!==undefined)params=params.set('publicada',publicada);
    return this.http.get<ApiResponse<TipoCambioPagina>>(this.url+'/plataforma',{params});
  }
  registrar(dto:TipoCambioRegistro){
    return this.http.post<ApiResponse<TipoCambioReferencia>>(this.url+'/plataforma',dto);
  }
  estado(id:number,revision:number,publicar:boolean){
    return this.http.patch<ApiResponse<TipoCambioReferencia>>(
      this.url+'/plataforma/'+id+'/'+(publicar?'publicar':'retirar'),{revision});
  }
  destinos(buscar:string,pagina=1){
    const params=new HttpParams().set('buscar',buscar).set('pagina',pagina).set('tamano',25);
    return this.http.get<ApiResponse<{items:{especificacionId:number;codigo:string;nombre:string;decimales:number}[];total:number}>>(this.url+'/destinos',{params});
  }
  // El contexto y la moneda origen son resueltos por el servidor. No se
  // transmite empresa, tasa, fecha de negocio ni código como autoridad.
  cotizar(destinoEspecificacionId:number,importeOrigen:string){
    return this.http.post<ApiResponse<CotizacionTipoCambio>>(this.url+'/cotizacion',{destinoEspecificacionId,importeOrigen});
  }
}

export { decimalFxValido } from "./decimal-fx";
