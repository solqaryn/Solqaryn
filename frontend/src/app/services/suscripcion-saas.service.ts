import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';
import {
  EntitlementModuloSaaS,
  LimiteSuscripcionSaaS,
  PaginaSuscripcionSaaS,
  SuscripcionSaaS, PlanModulosPlataforma
} from '../core/models/suscripcion-saas.model';

@Injectable({ providedIn: 'root' })
export class SuscripcionSaaSService {
  private readonly apiUrl = `${environment.apiUrl}/saas/tenants`;

  constructor(private readonly http: HttpClient) {}

  obtenerActual(empresaId: number): Observable<ApiResponse<SuscripcionSaaS>> {
    return this.http.get<ApiResponse<SuscripcionSaaS>>(`${this.tenantUrl(empresaId)}/suscripcion`);
  }

  obtenerLimites(
    empresaId: number,
    clave?: string,
    pagina = 1,
    tamanoPagina = 50
  ): Observable<ApiResponse<PaginaSuscripcionSaaS<LimiteSuscripcionSaaS>>> {
    let params = new HttpParams()
      .set('pagina', pagina)
      .set('tamanoPagina', tamanoPagina);
    const normalizada = clave?.trim();
    if (normalizada) params = params.set('clave', normalizada);

    return this.http.get<ApiResponse<PaginaSuscripcionSaaS<LimiteSuscripcionSaaS>>>(
      `${this.tenantUrl(empresaId)}/limites`,
      { params }
    );
  }

  obtenerEntitlementModulo(
    empresaId: number,
    moduloClave: string
  ): Observable<ApiResponse<EntitlementModuloSaaS>> {
    const clave = moduloClave.trim().toUpperCase();
    if (!clave) throw new Error('La clave del módulo es obligatoria.');

    return this.http.get<ApiResponse<EntitlementModuloSaaS>>(
      `${this.tenantUrl(empresaId)}/modulos/${encodeURIComponent(clave)}/entitlement`
    );
  }

  obtenerModulos(empresaId:number):Observable<ApiResponse<{clave:string;nombre:string;habilitado:boolean}[]>>{
    return this.http.get<ApiResponse<{clave:string;nombre:string;habilitado:boolean}[]>>(`${this.tenantUrl(empresaId)}/modulos`);
  }

  private tenantUrl(empresaId: number): string {
    if (!Number.isInteger(empresaId) || empresaId <= 0) {
      throw new Error('Se requiere una empresa verificada.');
    }
    return `${this.apiUrl}/${empresaId}`;
  }

  catalogoModulosPlataforma():Observable<ApiResponse<string[]>>{return this.http.get<ApiResponse<string[]>>(`${environment.apiUrl}/saas/plataforma/catalogo-modulos`);}
  planesPlataforma():Observable<ApiResponse<PlanModulosPlataforma[]>>{return this.http.get<ApiResponse<PlanModulosPlataforma[]>>(`${environment.apiUrl}/saas/plataforma/planes`);}
  guardarPlanPlataforma(plan:PlanModulosPlataforma):Observable<ApiResponse<PlanModulosPlataforma>>{
    return plan.id>0?this.http.put<ApiResponse<PlanModulosPlataforma>>(`${environment.apiUrl}/saas/plataforma/planes/${plan.id}`,plan):
      this.http.post<ApiResponse<PlanModulosPlataforma>>(`${environment.apiUrl}/saas/plataforma/planes`,plan);
  }
  asignarPlanPlataforma(empresaId:number,planId:number):Observable<ApiResponse<SuscripcionSaaS>>{
    return this.http.put<ApiResponse<SuscripcionSaaS>>(`${environment.apiUrl}/saas/plataforma/empresas/${empresaId}/plan`,{planId});
  }

}
