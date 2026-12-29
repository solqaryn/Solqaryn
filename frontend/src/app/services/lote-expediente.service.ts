import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export interface EventoLote {
  empresaId:number; varianteId:number; loteId:number; partidaId:number; eventoId:number;
  etapa:number; detalleOrigenId:number; recepcionId:number; recepcionDetalleId:number; numeroRecepcion:string; fechaEventoUtc:string;
}
export interface EvidenciaLote {
  id:string; eventoId:number; partidaId:number; tipo:number; etapa:number; detalleOrigenId:number;
  recepcionId:number; recepcionDetalleId:number; numeroRecepcion:string; fechaEventoUtc:string;
  fechaRegistroUtc:string; responsableUsuarioId:number; retencionDias:number; retenerHastaUtc:string;
  mime:string; bytes:number; estado:number; retiradoUtc:string|null;
}
export interface ExpedienteLote { eventos:EventoLote[]; evidencias:EvidenciaLote[]; puedeAnexar:boolean; puedeRetirar:boolean; siguienteDesdeEvento:number|null }
export const evidenciaIdValido=(id:string)=>/^[a-f0-9]{32}$/.test(id);
export const expedienteIdValido=(id:number)=>Number.isSafeInteger(id)&&id>0&&id<=2147483647;
export const tiposEvidencia=['','Recepción','Inspección','Etiqueta / fabricación','Etiqueta / vencimiento','Daños','Control de calidad'];
export const etapasEvidencia=['','Entrada','Reserva','Liberación','Salida','Reversión','Anulación de entrada','Devolución a proveedor','Anulación devolución a proveedor','Devolución cliente apta','Anulación de devolución apta','Devolución cliente cuarentena','Anulación de devolución en cuarentena','Despacho de transferencia','Recepción de transferencia','Cancelación de transferencia'];
export const mimesEvidencia=new Set(['image/jpeg','image/png','image/webp','application/pdf']);
export function archivoEvidenciaValido(f:File):boolean {
  const ext:Record<string,RegExp>={'image/jpeg':/\.jpe?g$/i,'image/png':/\.png$/i,'image/webp':/\.webp$/i,'application/pdf':/\.pdf$/i};
  return f.size>0&&f.size<=10*1024*1024&&!!ext[f.type]?.test(f.name);
}
const fechaValida=(v:string)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export function expedienteValido(data:ExpedienteLote|undefined,empresa:number,variante:number,lote:number,evento:number|null):data is ExpedienteLote {
  if(!data||!Array.isArray(data.eventos)||!Array.isArray(data.evidencias)||data.eventos.length>100||data.evidencias.length>100||
     typeof data.puedeAnexar!=='boolean'||typeof data.puedeRetirar!=='boolean'||
     !(data.siguienteDesdeEvento===null||expedienteIdValido(data.siguienteDesdeEvento)))return false;
  if(!data.eventos.every(e=>e&&e.empresaId===empresa&&e.varianteId===variante&&e.loteId===lote&&
     [e.partidaId,e.eventoId,e.detalleOrigenId,e.recepcionId,e.recepcionDetalleId].every(expedienteIdValido)&&
     e.etapa>=1&&e.etapa<=15&&Number.isInteger(e.etapa)&&typeof e.numeroRecepcion==='string'&&fechaValida(e.fechaEventoUtc)))return false;
  return new Set(data.eventos.map(e=>e.eventoId)).size===data.eventos.length&&
    (evento!==null||data.evidencias.length===0)&&data.evidencias.every(e=>e&&e.eventoId===evento&&evidenciaIdValido(e.id)&&
      [e.partidaId,e.detalleOrigenId,e.recepcionId,e.recepcionDetalleId,e.responsableUsuarioId].every(expedienteIdValido)&&
      Number.isInteger(e.tipo)&&e.tipo>=1&&e.tipo<=6&&Number.isInteger(e.etapa)&&e.etapa>=1&&e.etapa<=15&&
      [0,1,2,3].includes(e.estado)&&Number.isInteger(e.bytes)&&e.bytes>0&&e.bytes<=10*1024*1024&&mimesEvidencia.has(e.mime)&&
      typeof e.numeroRecepcion==='string'&&[e.fechaRegistroUtc,e.fechaEventoUtc,e.retenerHastaUtc].every(fechaValida)&&
      Number.isInteger(e.retencionDias)&&e.retencionDias>=0&&e.retencionDias<=3650&&
      (e.estado===3?typeof e.retiradoUtc==='string'&&fechaValida(e.retiradoUtc):e.retiradoUtc===null))&&
    new Set(data.evidencias.map(e=>e.id)).size===data.evidencias.length;
}

@Injectable({providedIn:'root'})
export class LoteExpedienteService {
  private readonly http=inject(HttpClient);
  private base(empresa:number,variante:number,lote:number):string {
    if(![empresa,variante,lote].every(expedienteIdValido))throw new Error('Identidad de expediente inválida.');
    return `${environment.apiUrl}/trazabilidad-inventario/variantes/${variante}/lotes/${lote}/expediente/empresas/${empresa}`;
  }
  consultar(empresa:number,variante:number,lote:number,desde=0,evento:number|null=null) {
    if(!Number.isInteger(desde)||desde<0||(evento!==null&&!expedienteIdValido(evento)))throw new Error('Evento inválido.');
    let params=new HttpParams().set('desdeEvento',desde);
    if(evento!==null)params=params.set('eventoId',evento);
    return this.http.get<ApiResponse<ExpedienteLote>>(this.base(empresa,variante,lote),{params});
  }
  anexar(empresa:number,variante:number,lote:number,evento:number,id:string,tipo:number,dias:number,archivo:File) {
    if(!expedienteIdValido(evento)||!evidenciaIdValido(id)||!Number.isInteger(tipo)||tipo<1||tipo>6||
       !Number.isInteger(dias)||dias<0||dias>3650||!archivoEvidenciaValido(archivo))throw new Error('Evidencia inválida.');
    const body=new FormData();body.append('Id',id);body.append('EventoId',String(evento));body.append('Tipo',String(tipo));body.append('RetencionDias',String(dias));body.append('Archivo',archivo);
    return this.http.post<ApiResponse<EvidenciaLote>>(`${this.base(empresa,variante,lote)}/eventos/${evento}/evidencias`,body);
  }
  archivo(empresa:number,variante:number,lote:number,evento:number,id:string) {
    return this.http.get(`${this.recurso(empresa,variante,lote,evento,id)}/archivo`,{responseType:'blob'});
  }
  retirar(empresa:number,variante:number,lote:number,evento:number,id:string) {
    return this.http.post<ApiResponse<EvidenciaLote>>(`${this.recurso(empresa,variante,lote,evento,id)}/retirar`,{});
  }
  private recurso(empresa:number,variante:number,lote:number,evento:number,id:string) {
    if(!expedienteIdValido(evento)||!evidenciaIdValido(id))throw new Error('Evidencia inválida.');
    return `${this.base(empresa,variante,lote)}/eventos/${evento}/evidencias/${id}`;
  }
}
