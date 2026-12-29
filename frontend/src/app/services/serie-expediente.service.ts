import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export interface EventoSerie {
  empresaId:number; varianteId:number; serieId:number; loteId:number|null; partidaId:number; eventoId:number;
  etapa:number; detalleOrigenId:number; recepcionId:number; recepcionDetalleId:number; numeroRecepcion:string; fechaEventoUtc:string; transferenciaId?:number|null; movimientoId?:number|null;
}
export interface EvidenciaSerie {
  id:string; eventoId:number; serieId:number; loteId:number|null; partidaId:number; tipo:number; etapa:number; detalleOrigenId:number;
  recepcionId:number; recepcionDetalleId:number; numeroRecepcion:string; fechaEventoUtc:string;
  fechaRegistroUtc:string; responsableUsuarioId:number; retencionDias:number; retenerHastaUtc:string;
  mime:string; bytes:number; estado:number; retiradoUtc:string|null;
}
export interface ExpedienteSerie { serieId:number; loteId:number|null; serieVisible:string; estado:number; eventos:EventoSerie[]; evidencias:EvidenciaSerie[]; puedeAnexar:boolean; puedeRetirar:boolean; siguienteDesdeEvento:number|null }
export const evidenciaIdValido=(id:string)=>/^[a-f0-9]{32}$/.test(id);
export const expedienteIdValido=(id:number)=>Number.isSafeInteger(id)&&id>0&&id<=2147483647;
export const tiposEvidencia=['','Condición','Despacho','Entrega','Garantía','Mantenimiento','Devolución'];
export const etapasEvidencia=['','Entrada','Reserva','Liberación','Salida','Reversión','Anulación de entrada','Devolución a proveedor','Anulación devolución a proveedor','Devolución cliente apta','Anulación de devolución apta','Devolución cliente cuarentena','Anulación de devolución en cuarentena','Despacho de transferencia','Recepción de transferencia','Cancelación de transferencia'];
export const mimesEvidencia=new Set(['image/jpeg','image/png','image/webp','application/pdf']);
export function archivoEvidenciaValido(f:File):boolean {
  const ext:Record<string,RegExp>={'image/jpeg':/\.jpe?g$/i,'image/png':/\.png$/i,'image/webp':/\.webp$/i,'application/pdf':/\.pdf$/i};
  return f.size>0&&f.size<=10*1024*1024&&!!ext[f.type]?.test(f.name);
}
const fechaValida=(v:string)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function expedienteValido(data:ExpedienteSerie|undefined,empresa:number,variante:number,serie:number,evento:number|null):data is ExpedienteSerie {
  if(!data||data.serieId!==serie||!(data.loteId===null||expedienteIdValido(data.loteId))||typeof data.serieVisible!=='string'||!/^••••( .{4})?$/.test(data.serieVisible)||!Number.isInteger(data.estado)||data.estado<1||data.estado>7||!Array.isArray(data.eventos)||!Array.isArray(data.evidencias)||data.eventos.length>100||data.evidencias.length>100||
     typeof data.puedeAnexar!=='boolean'||typeof data.puedeRetirar!=='boolean'||
     !(data.siguienteDesdeEvento===null||expedienteIdValido(data.siguienteDesdeEvento)))return false;
  if(!data.eventos.every(e=>e&&e.empresaId===empresa&&e.varianteId===variante&&e.serieId===serie&&(e.loteId===null||expedienteIdValido(e.loteId))&&
     [e.partidaId,e.eventoId,e.detalleOrigenId,e.recepcionId,e.recepcionDetalleId].every(expedienteIdValido)&&
     e.etapa>=1&&e.etapa<=15&&Number.isInteger(e.etapa)&&typeof e.numeroRecepcion==='string'&&fechaValida(e.fechaEventoUtc)&&
     (e.etapa<13||((typeof e.transferenciaId==='number'&&expedienteIdValido(e.transferenciaId))&&(typeof e.movimientoId==='number'&&expedienteIdValido(e.movimientoId))))))return false;
  return new Set(data.eventos.map(e=>e.eventoId)).size===data.eventos.length&&
    (evento!==null||data.evidencias.length===0)&&data.evidencias.every(e=>e&&e.eventoId===evento&&e.serieId===serie&&data.eventos.some(x=>x.eventoId===e.eventoId&&x.loteId===e.loteId)&&evidenciaIdValido(e.id)&&
      [e.partidaId,e.detalleOrigenId,e.recepcionId,e.recepcionDetalleId,e.responsableUsuarioId].every(expedienteIdValido)&&
      Number.isInteger(e.tipo)&&e.tipo>=1&&e.tipo<=6&&Number.isInteger(e.etapa)&&e.etapa>=1&&e.etapa<=15&&
      [0,1,2,3].includes(e.estado)&&Number.isInteger(e.bytes)&&e.bytes>0&&e.bytes<=10*1024*1024&&mimesEvidencia.has(e.mime)&&
      typeof e.numeroRecepcion==='string'&&[e.fechaRegistroUtc,e.fechaEventoUtc,e.retenerHastaUtc].every(fechaValida)&&
      Number.isInteger(e.retencionDias)&&e.retencionDias>=0&&e.retencionDias<=3650&&
      (e.estado===3?typeof e.retiradoUtc==='string'&&fechaValida(e.retiradoUtc):e.retiradoUtc===null))&&
    new Set(data.evidencias.map(e=>e.id)).size===data.evidencias.length;
}

@Injectable({providedIn:'root'})
export class SerieExpedienteService {
  private readonly http=inject(HttpClient);
  private base(empresa:number,variante:number,serie:number):string {
    if(![empresa,variante,serie].every(expedienteIdValido))throw new Error('Identidad de expediente inválida.');
    return `${environment.apiUrl}/trazabilidad-inventario/variantes/${variante}/series/${serie}/expediente/empresas/${empresa}`;
  }
  consultar(empresa:number,variante:number,serie:number,desde=0,evento:number|null=null) {
    if(!Number.isInteger(desde)||desde<0||(evento!==null&&!expedienteIdValido(evento)))throw new Error('Evento inválido.');
    let params=new HttpParams().set('desdeEvento',desde);
    if(evento!==null)params=params.set('eventoId',evento);
    return this.http.get<ApiResponse<ExpedienteSerie>>(this.base(empresa,variante,serie),{params});
  }
  anexar(empresa:number,variante:number,serie:number,evento:number,id:string,tipo:number,dias:number,archivo:File) {
    if(!expedienteIdValido(evento)||!evidenciaIdValido(id)||!Number.isInteger(tipo)||tipo<1||tipo>6||
       !Number.isInteger(dias)||dias<0||dias>3650||!archivoEvidenciaValido(archivo))throw new Error('Evidencia inválida.');
    const body=new FormData();body.append('Id',id);body.append('EventoId',String(evento));body.append('Tipo',String(tipo));body.append('RetencionDias',String(dias));body.append('Archivo',archivo);
    return this.http.post<ApiResponse<EvidenciaSerie>>(`${this.base(empresa,variante,serie)}/eventos/${evento}/evidencias`,body);
  }
  archivo(empresa:number,variante:number,serie:number,evento:number,id:string) {
    return this.http.get(`${this.recurso(empresa,variante,serie,evento,id)}/archivo`,{responseType:'blob'});
  }
  retirar(empresa:number,variante:number,serie:number,evento:number,id:string) {
    return this.http.post<ApiResponse<EvidenciaSerie>>(`${this.recurso(empresa,variante,serie,evento,id)}/retirar`,{});
  }
  private recurso(empresa:number,variante:number,serie:number,evento:number,id:string) {
    if(!expedienteIdValido(evento)||!evidenciaIdValido(id))throw new Error('Evidencia inválida.');
    return `${this.base(empresa,variante,serie)}/eventos/${evento}/evidencias/${id}`;
  }
}
