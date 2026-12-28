import { instalarRespuestaTactil } from './app/core/ui/action-touch-feedback';
import { registerLocaleData } from '@angular/common';
import localeEsHn from '@angular/common/locales/es-HN';
import { provideHttpClient, withInterceptors, HttpErrorResponse } from '@angular/common/http';
import { Component, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy, RouteReuseStrategy, provideRouter, RouterOutlet, UrlMatcher } from '@angular/router';
import { throwError } from 'rxjs';
import { StorefrontDirectorioPublicoComponent } from './app/features/storefront/storefront-directorio.public-qa.component';
import { StorefrontJourneyComponent, limpiarMarcaPublica } from './app/features/storefront/storefront-journey.public-qa.component';
import { StorefrontVerifiedScope } from './app/features/storefront/storefront-verified-scope';
import { storefrontPublicTransport } from './app/features/storefront/storefront-transport.public-qa';
import { actualizarFaviconIdentidad } from './app/core/ui/identity-favicon';
import { STOREFRONT_CONFIG, STOREFRONT_ADMIN_ENTRY } from './app/features/storefront/storefront.config';

registerLocaleData(localeEsHn, 'es-HN');
instalarRespuestaTactil(document);
const plataforma='solqarynqa.cloud';
const previewQa='solqarynqapublica.vercel.app';
const esPlataforma=(h:string)=>h===plataforma||h===previewQa;
const reservados=new Set(['api','admin','login','dashboard','tienda','tiendas','assets','configuracion','usuarios','roles','health','www','mx-qa','productos','producto','categorias','categoria','carrito','checkout','cuenta','pedido','ofertas','servicio-publico','servicio-publicacion-direccion']);
const slug=/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;
const idslug=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,178}[A-Za-z0-9])?$/;
const idpedido=(id:string)=>{const m=/^(?:erp-)?([1-9][0-9]{0,9})$/.exec(id);return m?Number(m[1])<=2147483647:!/^erp-|^[0-9]+$/.test(id)&&/^[A-Za-z0-9_-]{8,80}$/.test(id);};
const pages=['inicio','productos','ofertas','categorias','categoria','producto','carrito','checkout','cuenta','pedido'] as const;
function matcher(page:string):UrlMatcher {
 return segmentos=>{
   const host=globalThis.location.hostname;
   const path=globalThis.location.pathname;
   if(path.length>512||path.includes('//')||/[%\\?#\x00-\x20\x7f]/.test(path))return null;
   let start=0;
   if(esPlataforma(host)) {
     if(!segmentos[0]||!slug.test(segmentos[0].path)||reservados.has(segmentos[0].path))return null;
     start=1;
   }else if(host.endsWith('.'+plataforma)){
     const nombre=host.slice(0,-(plataforma.length+1));if(!slug.test(nombre)||reservados.has(nombre))return null;
   }else if(host.endsWith('.vercel.app')||host.endsWith('.onrender.com')||!host.includes('.'))return null;
   const remainder=segmentos.slice(start);
   const posParams:Record<string,(typeof segmentos)[number]>={};
   if(start)posParams['tenant']=segmentos[0];
   if(page==='inicio')return remainder.length===0?{consumed:segmentos,posParams}:null;
   if(remainder[0]?.path!==page)return null;
   if(page==='producto'||page==='categoria'||page==='pedido'){
      if(remainder.length!==2||!(page==='pedido'?idpedido(remainder[1].path):idslug.test(remainder[1].path)))return null;
      posParams[page==='pedido'?'id':'slug']=remainder[1];
      return {consumed:segmentos,posParams};
   }
   return remainder.length===1?{consumed:segmentos,posParams}:null;
 }
}
class ScopedReuse extends BaseRouteReuseStrategy {
 override shouldReuseRoute(future:ActivatedRouteSnapshot,current:ActivatedRouteSnapshot):boolean {
   if(future.routeConfig!==current.routeConfig)return false;
   if(future.data['journeyPage'])return future.url.map(s=>s.path).join('/')===current.url.map(s=>s.path).join('/');
   return true;
 }
}
@Component({selector:'app-root',standalone:true,imports:[RouterOutlet],template:'<router-outlet />'})
class PublicQaRoot { constructor(){ actualizarFaviconIdentidad(document); } }
@Component({standalone:true,template:'<main><h1>Dirección no disponible</h1></main>'})
class NotFound {constructor(){ limpiarMarcaPublica(document); document.title='Dirección no disponible'; }}
bootstrapApplication(PublicQaRoot, {
 providers:[provideZoneChangeDetection({eventCoalescing:true}),
  {provide:STOREFRONT_ADMIN_ENTRY,useValue:globalThis.location.hostname===previewQa?'https://solqarynqa-nu.vercel.app/entrada-empresa':`https://admin.${plataforma}/entrada-empresa`},
  {provide:STOREFRONT_CONFIG,useValue:Object.freeze({utilizarDatosBaseDatos:true,modoCarrito:"ambos",mostrarControlesVistaPrevia:false,endpointCheckoutTarjeta:null,origenesCheckoutPermitidos:Object.freeze([])})},{provide:RouteReuseStrategy,useClass:ScopedReuse},
  provideRouter([{matcher:segments=>esPlataforma(globalThis.location.hostname)&&segments.length===0?{consumed:[]}:null,component:StorefrontDirectorioPublicoComponent},...pages.map(page=>({
    matcher:matcher(page),data:{journeyPage:page,tiendaPublicada:true,soloOfertas:page==='ofertas'},
    component:StorefrontJourneyComponent,providers:[StorefrontVerifiedScope,provideHttpClient(withInterceptors([storefrontPublicTransport]))]
  })),{path:'**',component:NotFound}]),
  provideHttpClient(withInterceptors([()=>throwError(()=>new HttpErrorResponse({status:403,statusText:'Operación fuera del portal público'}))]))]
}).catch(error=>console.error(error));
