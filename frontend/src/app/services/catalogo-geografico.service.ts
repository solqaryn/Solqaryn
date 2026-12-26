import { ReglaTelefonica, RangoTelefonico } from '../shared/telefonia/telefono-reglas';
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export interface ReglaTelefonicaGlobal { regla:ReglaTelefonica; fuenteId:number; fechaRegistroUtc:string; activa:boolean; }
export interface ReglaTelefonicaGuardar { paisId:number; prefijoId:number; fuenteId:number; rangos:RangoTelefonico[]; }
export type GeoTipo = 'Region' | 'Prefijo' | 'Idioma' | 'Moneda' | 'ZonaHoraria';
export interface GeoPagina<T> { items: T[]; total: number; pagina: number; tamano: number; }
export interface GeoReferencia { id: number; codigo: string; nombre: string; }
export interface GeoReferenciaPlataforma extends GeoReferencia { activo: boolean; revision: number; fuenteId: number; }
export interface GeoVinculo { referenciaId: number; fuenteId: number; }
export interface GeoPais {
  id: number; isoAlfa2: string; isoAlfa3: string; nombre: string; region: GeoReferencia;
  prefijos: GeoReferencia[]; idiomas: GeoReferencia[]; monedas: GeoReferencia[]; zonasHorarias: GeoReferencia[];
}
export interface GeoPaisPlataforma {
  pais: GeoPais; activo: boolean; revision: number; fuenteId: number;
  prefijos: GeoVinculo[]; idiomas: GeoVinculo[]; monedas: GeoVinculo[]; zonasHorarias: GeoVinculo[];
}
export interface GeoPaisGuardar {
  isoAlfa2: string; isoAlfa3: string; nombre: string; regionId: number; fuenteId: number; revision: number | null;
  prefijos: GeoVinculo[]; idiomas: GeoVinculo[]; monedas: GeoVinculo[]; zonasHorarias: GeoVinculo[];
}
export interface GeoFuente { id: number; proveedor: string; version: string; documento: string; licencia: string; sha256: string; fechaRegistroUtc: string; }
export type GeoFuenteGuardar = Omit<GeoFuente, 'id' | 'fechaRegistroUtc'>;
export interface GeoReferenciaGuardar { codigo: string; nombre: string | null; fuenteId: number; revision: number | null; }

export type GeoTipoTerritorial = 'Nivel' | 'Division' | 'Localidad';
export interface GeoTerritorio {
  id: number; paisId: number; nivelId: number | null; padreId: number | null; divisionId: number | null;
  orden: number | null; codigo: string | null; nombre: string; nombrePlural: string | null;
}
export interface GeoTerritorioGlobal { registro: GeoTerritorio; activo: boolean; revision: number; fuenteId: number; }
export type GeoTerritorioGuardar = Omit<GeoTerritorio,'id'> & { fuenteId: number; revision: number | null };
export interface GeoTerritorioFiltros { nivelId?: number; padreId?: number; divisionId?: number; }
@Injectable({ providedIn: 'root' })
export class CatalogoGeograficoService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/geografia`;
  private params(buscar: string, pagina: number, activo?: boolean): HttpParams {
    let params = new HttpParams().set('pagina', pagina).set('tamano', 25);
    if (buscar.trim()) params = params.set('buscar', buscar.trim());
    if (activo !== undefined) params = params.set('activo', activo);
    return params;
  }
  paisesPlataforma(buscar: string, pagina: number, activo?: boolean) {
    return this.http.get<ApiResponse<GeoPagina<GeoPaisPlataforma>>>(`${this.api}/plataforma/paises`, { params: this.params(buscar, pagina, activo) });
  }
  paisesEmpresa(buscar: string, pagina: number) {
    return this.http.get<ApiResponse<GeoPagina<GeoPais>>>(`${this.api}/paises`, { params: this.params(buscar, pagina) });
  }
  fuentes(buscar: string, pagina: number) {
    return this.http.get<ApiResponse<GeoPagina<GeoFuente>>>(`${this.api}/plataforma/fuentes`, { params: this.params(buscar, pagina) });
  }
  referencias(tipo: GeoTipo, buscar: string, pagina: number, activo?: boolean) {
    return this.http.get<ApiResponse<GeoPagina<GeoReferenciaPlataforma>>>(`${this.api}/plataforma/referencias/${tipo}`, { params: this.params(buscar, pagina, activo) });
  }
  guardarPais(id: number | null, dto: GeoPaisGuardar) {
    const url = `${this.api}/plataforma/paises`;
    return id === null ? this.http.post<ApiResponse<GeoPaisPlataforma>>(url, dto) : this.http.put<ApiResponse<GeoPaisPlataforma>>(`${url}/${id}`, dto);
  }
  estadoPais(id: number, activo: boolean, revision: number) {
    return this.http.patch<ApiResponse<GeoPaisPlataforma>>(`${this.api}/plataforma/paises/${id}/${activo ? 'activar' : 'desactivar'}`, { revision });
  }
  registrarFuente(dto: GeoFuenteGuardar) {
    return this.http.post<ApiResponse<GeoFuente>>(`${this.api}/plataforma/fuentes`, dto);
  }
  guardarReferencia(tipo: GeoTipo, id: number | null, dto: GeoReferenciaGuardar) {
    const url = `${this.api}/plataforma/referencias/${tipo}`;
    return id === null ? this.http.post<ApiResponse<GeoReferenciaPlataforma>>(url, dto) : this.http.put<ApiResponse<GeoReferenciaPlataforma>>(`${url}/${id}`, dto);
  }
  territorioGlobal(tipo: GeoTipoTerritorial,paisId: number,buscar: string,pagina: number,activo?: boolean,filtros: GeoTerritorioFiltros = {}) {
    return this.http.get<ApiResponse<GeoPagina<GeoTerritorioGlobal>>>(`${this.api}/plataforma/territorial/${tipo}`, {params: this.territorioParams(paisId,buscar,pagina,activo,filtros)});
  }
  territorioEmpresa(tipo: GeoTipoTerritorial,paisId: number,buscar: string,pagina: number,filtros: GeoTerritorioFiltros = {}) {
    return this.http.get<ApiResponse<GeoPagina<GeoTerritorio>>>(`${this.api}/territorial/${tipo}`, {params: this.territorioParams(paisId,buscar,pagina,undefined,filtros)});
  }
  private territorioParams(paisId: number,buscar: string,pagina: number,activo: boolean | undefined,filtros: GeoTerritorioFiltros): HttpParams {
    let p=this.params(buscar,pagina,activo).set('paisId',paisId);
    for(const [clave,valor] of Object.entries(filtros)) if(valor !== undefined) p=p.set(clave,valor);
    return p;
  }
  guardarTerritorio(tipo: GeoTipoTerritorial,id:number|null,dto: GeoTerritorioGuardar) {
    const url=`${this.api}/plataforma/territorial/${tipo}`;
    return id===null ? this.http.post<ApiResponse<GeoTerritorioGlobal>>(url,dto) : this.http.put<ApiResponse<GeoTerritorioGlobal>>(`${url}/${id}`,dto);
  }
  estadoTerritorio(tipo: GeoTipoTerritorial,id:number,activo:boolean,revision:number) {
    return this.http.patch<ApiResponse<GeoTerritorioGlobal>>(`${this.api}/plataforma/territorial/${tipo}/${id}/${activo?'activar':'desactivar'}`,{revision});
  }
  telefoniaGlobal(buscar:string,pagina:number,activa?:boolean){
    let params=this.params(buscar,pagina);if(activa!==undefined)params=params.set('activa',activa);
    return this.http.get<ApiResponse<GeoPagina<ReglaTelefonicaGlobal>>>(`${this.api}/telefonia/plataforma`,{params});
  }
  registrarTelefonia(dto:ReglaTelefonicaGuardar){
    return this.http.post<ApiResponse<ReglaTelefonicaGlobal>>(`${this.api}/telefonia/plataforma`,dto);
  }
  estadoTelefonia(id:number,activa:boolean,revision:number){
    return this.http.patch<ApiResponse<ReglaTelefonicaGlobal>>(`${this.api}/telefonia/plataforma/${id}/${activa?'activar':'desactivar'}`,{revision});
  }
  estadoReferencia(tipo: GeoTipo, id: number, activo: boolean, revision: number) {
    return this.http.patch<ApiResponse<GeoReferenciaPlataforma>>(`${this.api}/plataforma/referencias/${tipo}/${id}/${activo ? 'activar' : 'desactivar'}`, { revision });
  }
}
