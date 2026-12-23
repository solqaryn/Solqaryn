import {DOCUMENT} from '@angular/common';
import {Injectable,inject} from '@angular/core';
import {CategoriaTienda,ProductoTienda} from './storefront.models';
import {StorefrontVerifiedScope} from './storefront-verified-scope';
/** QA publishes only the verified QA canonical address, never a production or private URL. */
@Injectable({providedIn:'root'})
export class StorefrontSeoService {
 private readonly doc=inject(DOCUMENT);
 private readonly scope=inject(StorefrontVerifiedScope);
 limpiarEntradaPublica():void {
   for(const name of ['robots','googlebot']){
     let meta=this.doc.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
     if(!meta){meta=this.doc.createElement('meta');meta.name=name;this.doc.head.append(meta);}meta.content='noindex,nofollow,noarchive';
   }
   this.doc.querySelectorAll('link[rel=canonical],script[type="application/ld+json"],meta[property="og:url"]').forEach(el=>el.remove());
 }
 aplicarEntradaPublica(ruta:string):void {
   this.limpiarEntradaPublica();
   const url=this.scope.canonical(ruta);if(!url)return;
   const link=this.doc.createElement('link');link.rel='canonical';link.href=url;this.doc.head.append(link);
   const og=this.doc.createElement('meta');og.setAttribute('property','og:url');og.content=url;this.doc.head.append(og);
 }
 private aplicar(nombre:string):void {this.doc.title=nombre.trim()||'Dirección no disponible';}
 aplicarRuta(url:string,nombre=''):void {this.aplicar(nombre);this.aplicarEntradaPublica(url);}
 aplicarProducto(_producto:ProductoTienda,nombre:string,_imagen?:string,_precio?:number,_disponible?:boolean,_moneda?:string):void{this.aplicar(nombre);this.aplicarEntradaPublica(this.doc.location.pathname);}
 aplicarCategoria(_categoria:CategoriaTienda,nombre:string):void{this.aplicar(nombre);this.aplicarEntradaPublica(this.doc.location.pathname);}
 aplicarNoIndex(nombre=''):void{this.aplicar(nombre);this.limpiarEntradaPublica();}
}
