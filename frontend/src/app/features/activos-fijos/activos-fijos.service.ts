import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';

export interface TipoActivo {
  id:number; codigo:string; nombre:string; clase:number; exigeSerie:boolean; exigePlaca:boolean; activo:boolean; version:number; empresaId:number;
}
export type TipoEntrada=Omit<TipoActivo,'id'|'activo'|'version'|'empresaId'>&{version:number|null};
export interface Activo {
  id:number; tipoId:number; tipoNombre:string; codigo:string; nombre:string; serie:string|null; placa:string|null;
  fechaAdquisicion:string; valorAdquisicion:number; moneda:string; condicion:number; sucursalId:number; sucursal:string;
  almacenId:number|null; almacen:string|null; ubicacionAlmacenId:number|null; ubicacion:string|null;
  custodioUsuarioId:number; custodio:string; garantiaHasta:string|null; compraId:number|null; compraReferencia:string|null;
  referenciaOrigen:string|null; descripcion:string|null; activo:boolean; version:number; empresaId:number; estadoCiclo?:number; tieneHistorial?:boolean;
}
export type ActivoEntrada=Pick<Activo,'tipoId'|'codigo'|'nombre'|'serie'|'placa'|'fechaAdquisicion'|'valorAdquisicion'|'condicion'|'sucursalId'|
  'almacenId'|'ubicacionAlmacenId'|'custodioUsuarioId'|'garantiaHasta'|'compraId'|'referenciaOrigen'|'descripcion'>&{version:number|null};
export interface OpcionActivo {id:number;nombre:string;padreId:number|null}
export type ClaseReferenciaActivo="sucursales"|"almacenes"|"ubicaciones"|"custodios"|"compras";
export interface ReferenciasActivo {pagina:PagedResult<OpcionActivo>;seleccionada:OpcionActivo|null}
export interface OpcionesActivo {sucursales:OpcionActivo[];almacenes:OpcionActivo[];ubicaciones:OpcionActivo[];custodios:OpcionActivo[];moneda:string}
export interface DocumentoActivo {id:string;tipo:number;nombre:string;mime:string;bytes:number;estado:number;fechaCreacion:string;retenerHastaUtc:string;fechaRetiro:string|null;empresaId:number;activoFijoId:number}

@Injectable({providedIn:'root'})
export class ActivosFijosService {
  private readonly http=inject(HttpClient);
  private base(e:number){if(!Number.isSafeInteger(e)||e<=0)throw Error('Empresa inválida.');return environment.apiUrl+'/empresas/'+e+'/activos-fijos';}
  private params(pagina:number,tamano:number,termino:string){return new HttpParams().set('pagina',pagina).set('tamano',tamano).set('termino',termino);}
  pagina(e:number,p:number,n:number,q:string){return this.http.get<ApiResponse<PagedResult<Activo>>>(this.base(e),{params:this.params(p,n,q)});}
  tipos(e:number,p:number,n:number,q:string){return this.http.get<ApiResponse<PagedResult<TipoActivo>>>(this.base(e)+'/tipos',{params:this.params(p,n,q)});}
  obtenerTipo(e:number,id:number){return this.http.get<ApiResponse<TipoActivo>>(this.base(e)+"/tipos/"+id);}
  opciones(e:number){return this.http.get<ApiResponse<OpcionesActivo>>(this.base(e)+'/opciones');}
  referencias(e:number,clase:ClaseReferenciaActivo,padre:number|null,seleccionado:number|null,termino:string){
    let params=this.params(1,50,termino);if(padre)params=params.set('padre',padre);if(seleccionado)params=params.set('seleccionado',seleccionado);
    return this.http.get<ApiResponse<ReferenciasActivo>>(this.base(e)+'/referencias/'+clase,{params});
  }
  obtener(e:number,id:number){return this.http.get<ApiResponse<Activo>>(this.base(e)+'/'+id);}
  guardar(e:number,id:number|null,d:ActivoEntrada){return id===null?this.http.post<ApiResponse<Activo>>(this.base(e),d):this.http.put<ApiResponse<Activo>>(this.base(e)+'/'+id,d);}
  guardarTipo(e:number,id:number|null,d:TipoEntrada){return id===null?this.http.post<ApiResponse<TipoActivo>>(this.base(e)+'/tipos',d):this.http.put<ApiResponse<TipoActivo>>(this.base(e)+'/tipos/'+id,d);}
  estado(e:number,id:number,activo:boolean,version:number,tipo=false){
    return this.http.post<ApiResponse<Activo|TipoActivo>>(this.base(e)+(tipo?'/tipos':'')+'/'+id+'/'+(activo?'activar':'desactivar'),{version});
  }
  private docBase(e:number,a:number){if(!Number.isSafeInteger(e)||e<=0||!Number.isSafeInteger(a)||a<=0)throw Error('Identidad inválida.');return environment.apiUrl+'/activos-fijos/'+a+'/documentos/empresas/'+e;}
  documentos(e:number,a:number){return this.http.get<ApiResponse<DocumentoActivo[]>>(this.docBase(e,a));}
  anexar(e:number,a:number,id:string,nombre:string,tipo:number,retencion:number,archivo:File){
    const fd=new FormData();fd.append('Id',id);fd.append('Nombre',nombre);fd.append('Tipo',String(tipo));fd.append('RetencionDias',String(retencion));fd.append('Archivo',archivo,archivo.name);
    return this.http.post<ApiResponse<DocumentoActivo>>(this.docBase(e,a),fd);
  }
  descargar(e:number,a:number,id:string){if(!/^[a-f0-9]{32}$/.test(id))throw Error('Documento inválido.');return this.http.get(this.docBase(e,a)+'/'+id+'/archivo',{responseType:'blob'});}
  retirar(e:number,a:number,id:string){if(!/^[a-f0-9]{32}$/.test(id))throw Error('Documento inválido.');return this.http.post<ApiResponse<DocumentoActivo>>(this.docBase(e,a)+'/'+id+'/retirar',{});}
}
