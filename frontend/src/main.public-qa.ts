import { registerLocaleData } from '@angular/common';
import localeEsHn from '@angular/common/locales/es-HN';
import { provideHttpClient, withInterceptors, HttpErrorResponse } from '@angular/common/http';
import { Component, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet, UrlMatcher } from '@angular/router';
import { throwError } from 'rxjs';
import { StorefrontPublicacionComponent } from './app/features/storefront/storefront-publicacion.component';

registerLocaleData(localeEsHn, 'es-HN');
const plataforma = 'solqarynqa.cloud';
const reservados = new Set(['api','admin','login','dashboard','tienda','tiendas','assets','configuracion','usuarios','roles','health','www','mx-qa']);
const slug = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;
const portada: UrlMatcher = segmentos => {
  const host = globalThis.location.hostname;
  if (host === plataforma && segmentos.length === 1 && slug.test(segmentos[0].path) && !reservados.has(segmentos[0].path)) return { consumed: segmentos };
  if (segmentos.length !== 0) return null;
  if (host.endsWith('.' + plataforma)) {
    const nombre = host.slice(0, -(plataforma.length + 1));
    if (slug.test(nombre) && !reservados.has(nombre)) return { consumed: segmentos };
  }
  if (!host.endsWith('.vercel.app') && !host.endsWith('.onrender.com') && host !== plataforma && !host.endsWith('.' + plataforma) && host.includes('.')) return { consumed: segmentos };
  return null;
};
@Component({selector:'app-root',standalone:true,imports:[RouterOutlet],template:'<router-outlet />'})
class PublicQaRoot {}
@Component({standalone:true,template:'<main><h1>Dirección no disponible</h1></main>'})
class NotFound {}
bootstrapApplication(PublicQaRoot, {
  providers: [provideZoneChangeDetection({eventCoalescing:true}), provideRouter([
    {matcher:portada, data:{tiendaPublicada:true},component:StorefrontPublicacionComponent},
    {path:'**',component:NotFound}
  ]), provideHttpClient(withInterceptors([() => throwError(() => new HttpErrorResponse({status:403,statusText:'Operación no disponible en la portada pública'}))]))]
}).catch(error => console.error(error));
