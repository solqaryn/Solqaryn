export const STOREFRONT_BASE_PATH = 'tienda' as const;

/**
 * URLs públicas canónicas definidas por el Plan Maestro v1.1.
 * Fase 9 incorpora /tienda/ofertas como destino público de promociones vigentes.
 * Este módulo construye rutas; no genera slugs. Los slugs deben venir del contrato público.
 */
export const STOREFRONT_PATHS = {
  inicio: '/tienda',
  productos: '/tienda/productos',
  categorias: '/tienda/categorias',
  ofertas: '/tienda/ofertas',
  carrito: '/tienda/carrito',
  checkout: '/tienda/checkout',
  cuenta: '/tienda/cuenta',
  categoria: (slug: string) => `/tienda/categoria/${encodeURIComponent(slug)}`,
  producto: (slug: string) => `/tienda/producto/${encodeURIComponent(slug)}`,
  pedido: (id: string | number) => `/tienda/pedido/${encodeURIComponent(String(id))}`
} as const;

// The legacy constant remains available for administrative QA regression tests.
// Public components receive a verified scope and create links exclusively from it.
import { Injectable, inject } from '@angular/core';
import { StorefrontVerifiedScope } from './storefront-verified-scope';

@Injectable({providedIn:'root'})
export class StorefrontNavigationPaths {
  private readonly scope=inject(StorefrontVerifiedScope,{optional:true});
  private get base():string {return this.scope ? this.scope.require().basePath : '/tienda';}
  get inicio(){return this.base||'/';}
  get productos(){return this.base+'/productos';}
  get categorias(){return this.base+'/categorias';}
  get ofertas(){return this.base+'/ofertas';}
  get carrito(){return this.base+'/carrito';}
  get checkout(){return this.base+'/checkout';}
  get cuenta(){return this.base+'/cuenta';}
  categoria(slug:string){return this.base+'/categoria/'+encodeURIComponent(slug);}
  producto(slug:string){return this.base+'/producto/'+encodeURIComponent(slug);}
  pedido(id:string|number){return this.base+'/pedido/'+encodeURIComponent(String(id));}
  key(clave:string):string {return this.scope?this.scope.storageKey(clave):clave;}
  compartible(ruta:string):string|null {return this.scope?.canonical(ruta)??null;}
  pertenece(ruta:string):boolean {
    if(!ruta.startsWith('/')||ruta.startsWith('//')||ruta.includes('\\'))return false;
    const pathname=ruta.split(/[?#]/,1)[0];
    if(!this.scope)return pathname===this.base||pathname.startsWith(this.base+'/');
    if(this.base && pathname!==this.base && !pathname.startsWith(this.base+'/'))return false;
    const rest=pathname.slice(this.base.length)||'/';
    return /^\/(?:$|productos\/?$|ofertas\/?$|categorias\/?$|categoria\/[a-z0-9-]+\/?$|producto\/[a-z0-9-]+\/?$|carrito\/?$|checkout\/?$|cuenta\/?$|pedido\/[a-z0-9_-]+\/?$)/i.test(rest);
  }
  retornoSeguro(ruta:unknown):string|null {
    if(typeof ruta!=='string'||ruta.length>512||!this.pertenece(ruta)||/[\x00-\x20\x7f]/.test(ruta))return null;
    const url=new URL(ruta,'https://publico.invalid');
    if(url.origin!=='https://publico.invalid'||!this.pertenece(url.pathname)||url.pathname===this.cuenta||url.pathname===this.cuenta+'/')return null;
    const permitidos=new Set(['q','categoria','sort','page','ofertas']);
    for(const [key,val] of url.searchParams)if(!permitidos.has(key)||val.length>180)return url.pathname;
    return url.pathname+url.search;
  }
}
