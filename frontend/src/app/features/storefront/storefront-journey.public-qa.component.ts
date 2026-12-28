import {DOCUMENT} from '@angular/common';
import {HttpBackend,HttpClient,HttpErrorResponse} from '@angular/common/http';
import {ChangeDetectionStrategy,Component,DestroyRef,Injector,afterNextRender,inject,signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute} from '@angular/router';
import {catchError,of} from 'rxjs';
import {ThemeApplierService} from '../../services/theme-applier.service';
import {StorefrontComponent} from './storefront.component';
import {StorefrontProductosComponent} from './storefront-productos.component';
import {StorefrontProductoComponent} from './storefront-producto.component';
import {StorefrontCategoriasComponent} from './storefront-categorias.component';
import {StorefrontCategoriaComponent} from './storefront-categoria.component';
import {StorefrontCarritoComponent} from './storefront-carrito.component';
import {StorefrontCheckoutComponent} from './storefront-checkout.component';
import {StorefrontCuentaComponent} from './storefront-cuenta.component';
import {StorefrontPedidoComponent} from './storefront-pedido.component';
import {StorefrontIdentidadService} from './storefront-identidad.service';
import {StorefrontCarritoService} from './storefront-carrito.service';
import {StorefrontCuentaService} from './storefront-cuenta.service';
import {StorefrontPedidoService} from './storefront-pedido.service';
import {StorefrontService} from './storefront.service';
import {StorefrontNavigationPaths} from './storefront.paths';
import {StorefrontVerifiedScope} from './storefront-verified-scope';
import {StorefrontSeoService} from './storefront-seo.service';
import {TiendaBootstrapPublico} from './storefront.models';
import {actualizarFaviconIdentidad} from '../../core/ui/identity-favicon';

type MarcaPublicaVerificada = {host:string;basePath:string};
const marcasVerificadas = new WeakMap<Document,MarcaPublicaVerificada>();
export function coincideMarcaPublica(marca:MarcaPublicaVerificada|undefined,host:string,ruta:string):boolean {
 return !!marca && marca.host===host && (marca.basePath==='' || ruta===marca.basePath || ruta.startsWith(marca.basePath+'/'));
}
export function limpiarMarcaPublica(doc:Document):void { marcasVerificadas.delete(doc); actualizarFaviconIdentidad(doc); }
interface Publication {slug:string;ambito:string;basePath:string;principal:string;portada:TiendaBootstrapPublico;}
@Component({
 selector:'app-storefront-journey',standalone:true,
 imports:[StorefrontComponent,StorefrontProductosComponent,StorefrontProductoComponent,StorefrontCategoriasComponent,
   StorefrontCategoriaComponent,StorefrontCarritoComponent,StorefrontCheckoutComponent,StorefrontCuentaComponent,StorefrontPedidoComponent],
 providers:[StorefrontIdentidadService,StorefrontCarritoService,StorefrontCuentaService,StorefrontPedidoService,
   StorefrontService,StorefrontNavigationPaths,StorefrontSeoService],
 changeDetection:ChangeDetectionStrategy.OnPush,
 template:`
 @if (estado()==='lista') {
   @switch (pagina) {
    @case ('inicio') { <app-storefront /> }
    @case ('productos') { <app-storefront-productos /> }
    @case ('ofertas') { <app-storefront-productos /> }
    @case ('producto') { <app-storefront-producto /> }
    @case ('categorias') { <app-storefront-categorias /> }
    @case ('categoria') { <app-storefront-categoria /> }
    @case ('carrito') { <app-storefront-carrito /> }
    @case ('checkout') { <app-storefront-checkout /> }
    @case ('cuenta') { <app-storefront-cuenta /> }
    @case ('pedido') { <app-storefront-pedido /> }
   }
 } @else {
  <main id="contenido-principal" class="publication-state" tabindex="-1" #estadoPagina [attr.aria-busy]="estado()==='cargando'">
    @switch (estado()) {
      @case ('cargando') { <div class="solqaryn-loading" role="status" aria-live="polite" aria-busy="true"><span class="solqaryn-loading__copy">Cargando catálogo…</span><span class="solqaryn-loading__bar" aria-hidden="true"></span><span class="solqaryn-loading__row" aria-hidden="true"></span><span class="solqaryn-loading__row" aria-hidden="true"></span></div> }
      @case ('no-encontrada') { <h1>Dirección no disponible</h1> }
      @case ('error') { <div role="alert"><h1>No pudimos cargar esta dirección</h1></div><button type="button" (click)="estadoPagina.focus(); resolver(true)">Reintentar</button> }
    }
  </main>
 }`,
 styles:[`
   .publication-state { padding: 24px; max-width: 100%; overflow-wrap: anywhere; }
   .publication-state button { min-height: 44px; padding: 8px 16px; cursor: pointer; }
   .publication-state button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
 `]
})
export class StorefrontJourneyComponent {
 private readonly doc=inject(DOCUMENT);
 private readonly injector=inject(Injector);
 private readonly destroy=inject(DestroyRef);
 private readonly scope=inject(StorefrontVerifiedScope);
 private readonly route=inject(ActivatedRoute);
 private readonly identity=inject(StorefrontIdentidadService);
 private readonly theme=inject(ThemeApplierService);
 private readonly seo=inject(StorefrontSeoService);
 private readonly http=new HttpClient(inject(HttpBackend));
 private reloj=0;
 readonly pagina=this.route.snapshot.data['journeyPage'];
 readonly estado=signal<'cargando'|'lista'|'no-encontrada'|'error'>('cargando');
 constructor(){
   this.scope.clear();
   this.seo.limpiarEntradaPublica();
   this.destroy.onDestroy(()=>{clearTimeout(this.reloj);this.scope.clear();this.seo.limpiarEntradaPublica();});
   this.resolver();
 }
 private programarTema(p:Publication,ruta:string):void{
   clearTimeout(this.reloj);
   const limite=Date.parse(p.portada.tema.proximoCambioUtc||'');
   if(!Number.isFinite(limite))return;
   this.reloj=window.setTimeout(()=>{
     if(this.estado()!=='lista'||this.doc.location.pathname!==ruta)return;
     this.http.get<Publication>('/servicio-publicacion-direccion',{params:{ruta}}).pipe(takeUntilDestroyed(this.destroy)).subscribe({
       next:n=>{
         if(this.doc.location.pathname!==ruta||this.estado()!=='lista')return;
         if(n.slug!==p.slug||n.ambito!==p.ambito||n.basePath!==p.basePath||n.principal!==p.principal){
           this.scope.clear();limpiarMarcaPublica(this.doc);this.theme.aplicarTemaPlataforma();this.estado.set('no-encontrada');return;
         }
         this.theme.aplicar(n.portada.tema);this.programarTema(n,ruta);
       },error:()=>{if(this.doc.location.pathname===ruta&&this.estado()==='lista'){this.theme.aplicarTemaPlataforma();}}
     });
   },Math.min(2147483647,Math.max(250,limite-Date.now()+100)));
 }
 resolver(reintento=false): void {
   if(this.estado()==='lista')return;
   this.scope.clear();
   const ruta=this.doc.location.pathname;
   if(!coincideMarcaPublica(marcasVerificadas.get(this.doc),this.doc.location.hostname,ruta)) {
     limpiarMarcaPublica(this.doc);
     this.doc.title='Catálogo en línea';
     this.theme.aplicarTemaPlataforma();
   }
   this.estado.set('cargando');
   this.http.get<Publication>('/servicio-publicacion-direccion',{params:{ruta}}).pipe(
     catchError((err:HttpErrorResponse)=>{limpiarMarcaPublica(this.doc);this.theme.aplicarTemaPlataforma();this.estado.set(err.status===404?'no-encontrada':'error');this.doc.title='Dirección no disponible';return of(null);}),
     takeUntilDestroyed(this.destroy)
   ).subscribe(publicacion=>{
      if(!publicacion)return;
      try {
        if(typeof publicacion.principal!=='string')throw new Error('Principal ausente');
        this.scope.bind(publicacion.slug,publicacion.ambito,publicacion.basePath,ruta,publicacion.principal);
        this.identity.usarPublicacion(publicacion.portada);
        marcasVerificadas.set(this.doc,{host:this.doc.location.hostname,basePath:publicacion.basePath});
        this.theme.aplicar(publicacion.portada.tema);
        this.programarTema(publicacion,ruta);
        this.doc.title=publicacion.portada.identidad.nombreComercial.trim()||'Dirección no disponible';
        this.seo.aplicarEntradaPublica(ruta);
        actualizarFaviconIdentidad(this.doc,publicacion.portada.identidad.logoUrl);
        this.estado.set('lista');
        if (reintento) afterNextRender(() => {
          if (this.doc.activeElement === this.doc.body) {
            (this.doc.querySelector<HTMLElement>('main[tabindex="-1"]') ||
              this.doc.querySelector<HTMLElement>('.skip-link'))?.focus();
          }
        }, {injector:this.injector});
      }catch{this.scope.clear();limpiarMarcaPublica(this.doc);this.theme.aplicarTemaPlataforma();this.doc.title='Dirección no disponible';this.estado.set('error');}
   });
 }
}
