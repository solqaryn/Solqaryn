import {DOCUMENT} from '@angular/common';
import {Injectable,inject} from '@angular/core';
import {CategoriaTienda,ProductoTienda} from './storefront.models';
import {StorefrontVerifiedScope} from './storefront-verified-scope';
/** Public QA must never advertise canonical production URLs or index tenant data. */
@Injectable({providedIn:'root'})
export class StorefrontSeoService {
 private readonly doc=inject(DOCUMENT);
 private readonly scope=inject(StorefrontVerifiedScope);
 private aplicar(nombre:string):void {
   this.scope.require();
   this.doc.title=nombre.trim()||'Dirección no disponible';
   this.doc.querySelectorAll('link[rel=canonical],script[type="application/ld+json"]').forEach(el=>el.remove());
 }
 aplicarRuta(_url:string,nombre=''):void {this.aplicar(nombre);}
 aplicarProducto(_producto:ProductoTienda,nombre:string,_imagen?:string,_precio?:number,_disponible?:boolean,_moneda?:string):void{this.aplicar(nombre);}
 aplicarCategoria(_categoria:CategoriaTienda,nombre:string):void{this.aplicar(nombre);}
 aplicarNoIndex(nombre=''):void{this.aplicar(nombre);}
}
