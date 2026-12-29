import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import type { Activo } from './activos-fijos.service';
export interface ProyeccionCiclo {
  estado:number; kilometros:number|null; horas:number|null; proximaFecha:string|null;
  proximosKilometros:number|null; proximasHoras:number|null;
}
export interface EstadoCiclo { activo:Activo; proyeccion:ProyeccionCiclo; ultimoEvento:string|null; mantenimientoVencido:boolean }
export interface EventoActivo {
  id:number;empresaId:number;activoFijoId:number;tipo:number;fecha:string;motivo:string;responsable:string;
  versionOrigen:number; versionResultado:number; documentoId:string|null; documentoNombre:string|null;
  costo:number|null; moneda:string; fechaRegistroUtc:string; proyeccionAnterior:ProyeccionCiclo;proyeccionNueva:ProyeccionCiclo;
  fichaAnterior:Activo; fichaNueva:Activo;
}
export interface EventoEntrada {
  operacionId:string;version:number;tipo:number;fecha:string;motivo:string;
  sucursalId:number|null;almacenId:number|null;ubicacionAlmacenId:number|null;custodioUsuarioId:number|null;
  condicion:number|null;garantiaHasta:string|null;kilometros:number|null;horas:number|null;
  proximaFecha:string|null;proximosKilometros:number|null;proximasHoras:number|null;costo:number|null;documentoId:string|null;
}
@Injectable({providedIn:'root'})
export class ActivoCicloApi {
  private readonly http=inject(HttpClient);
  private base(e:number,a:number){if(!Number.isSafeInteger(e)||e<=0||!Number.isSafeInteger(a)||a<=0)throw Error('Identidad inválida.');return environment.apiUrl+'/empresas/'+e+'/activos-fijos/'+a+'/ciclo';}
  estado(e:number,a:number){return this.http.get<ApiResponse<EstadoCiclo>>(this.base(e,a));}
  historial(e:number,a:number,p:number){return this.http.get<ApiResponse<PagedResult<EventoActivo>>>(this.base(e,a)+'/historial',{params:new HttpParams().set('pagina',p).set('tamano',20)});}
  registrar(e:number,a:number,d:EventoEntrada){return this.http.post<ApiResponse<EventoActivo>>(this.base(e,a)+(d.tipo===10?'/disposicion':'/eventos'),d);}
}
