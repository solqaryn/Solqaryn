import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { CategoriaCatalogoPublico, ProductoCatalogoResumenPublico, TiendaBootstrapPublico } from './storefront.models';
/** No se incluye la API anterior de catálogo, carrito ni checkout en P2. */
@Injectable({providedIn:'root'})
export class StorefrontService {
  obtenerBootstrap(_force = false): Observable<TiendaBootstrapPublico> { return this.denegar(); }
  obtenerCategorias(_force = false): Observable<CategoriaCatalogoPublico[]> { return this.denegar(); }
  obtenerDestacados(_limite = 4): Observable<ProductoCatalogoResumenPublico[]> { return this.denegar(); }
  private denegar<T>(): Observable<T> { return throwError(() => new Error('Sólo se admite la portada resuelta.')); }
}
