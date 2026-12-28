import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import type { Campana, CampanaEntrada, ClaseOpcion, Opciones } from './vitrina-comercial.model';

@Injectable({ providedIn: 'root' })
export class VitrinaComercialService {
  private readonly http=inject(HttpClient);
  private base(empresa: number) { return environment.apiUrl+'/empresas/'+empresa+'/vitrina/campanas'; }
  private params(pagina: number,tamano: number,termino: string) {
    return new HttpParams().set('pagina',pagina).set('tamano',tamano).set('termino',termino);
  }
  pagina(empresa:number,pagina:number,tamano:number,termino:string) {
    return this.http.get<ApiResponse<PagedResult<Campana>>>(this.base(empresa)+'/pagina',{params:this.params(pagina,tamano,termino)});
  }
  opciones(empresa:number,clase:ClaseOpcion,pagina:number,tamano:number,termino:string,seleccionados:number[]) {
    let params=this.params(pagina,tamano,termino).set('clase',clase);
    for(const id of seleccionados)params=params.append('seleccionados',id);
    return this.http.get<ApiResponse<Opciones>>(this.base(empresa)+'/opciones',{params});
  }
  guardar(empresa:number,id:number|null,datos:CampanaEntrada) {
    return id===null ? this.http.post<ApiResponse<Campana>>(this.base(empresa),datos) :
      this.http.put<ApiResponse<Campana>>(this.base(empresa)+'/'+id,datos);
  }
}
