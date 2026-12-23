import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiResponse } from '../core/models/api-response.model';
import { TemaVisual } from '../core/models/tema-visual.model';
/** El tema proviene exclusivamente de la portada resuelta. */
@Injectable({providedIn:'root'})
export class TemaVisualService {
  get(): Observable<ApiResponse<TemaVisual>> { return throwError(() => new Error('Sólo se admite el tema publicado.')); }
  getEmpresa(_empresaId:number): Observable<ApiResponse<TemaVisual>> { return this.get(); }
}
