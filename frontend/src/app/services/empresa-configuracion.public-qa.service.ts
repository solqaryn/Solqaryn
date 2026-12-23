import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { ApiResponse } from '../core/models/api-response.model';
import { EmpresaConfiguracion } from '../core/models/empresa-configuracion.model';
/** La portada publicada no tiene configuración global ni administrativa. */
@Injectable({providedIn:'root'})
export class EmpresaConfiguracionService {
  getPublica(): Observable<ApiResponse<EmpresaConfiguracion>> { return throwError(() => new Error('Sólo se admite la identidad de la publicación resuelta.')); }
}
