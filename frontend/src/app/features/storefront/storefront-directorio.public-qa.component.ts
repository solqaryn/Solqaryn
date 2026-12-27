import {Component,DestroyRef,inject,signal,ChangeDetectionStrategy} from '@angular/core';
import {HttpBackend,HttpClient,HttpErrorResponse} from '@angular/common/http';
import {DOCUMENT} from '@angular/common';
import {limpiarMarcaPublica} from './storefront-journey.public-qa.component';
import {actualizarFaviconIdentidad} from '../../core/ui/identity-favicon';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
interface Empresa {slug:string;nombreComercial:string;principal:string;}
interface Pagina {empresas:Empresa[];hayMas:boolean;}
@Component({standalone:true,selector:'app-public-directory',changeDetection:ChangeDetectionStrategy.OnPush,
 template:`<main class="directory" aria-labelledby="directorio-titulo">
  <header class="intro"><div class="marca">@if(logo()){<img [src]="logo()" alt="" width="64" height="64" (error)="logo.set(null)">}<span>{{nombre()}}</span></div><h1 id="directorio-titulo">Directorio de empresas</h1><p>Encuentra una empresa publicada y accede a su dirección principal.</p></header>
  <form class="search" (submit)="buscar($event)"><label for="busqueda-directorio">Buscar por nombre o identificador</label><div><input id="busqueda-directorio" type="search" maxlength="80" [value]="consulta()" (input)="consulta.set($any($event.target).value)" placeholder="Nombre de la empresa"><button type="submit">Buscar</button></div></form>
  <section aria-live="polite" [attr.aria-busy]="cargando()">
  @if(cargando()){<div class="solqaryn-loading" role="status" aria-live="polite" aria-busy="true"><span class="solqaryn-loading__copy">Cargando empresas…</span><span class="solqaryn-loading__bar" aria-hidden="true"></span><span class="solqaryn-loading__row" aria-hidden="true"></span><span class="solqaryn-loading__row" aria-hidden="true"></span></div>}
  @else if(error()){<p role="alert">No pudimos cargar el directorio.</p><button type="button" (click)="cargar(pagina())">Reintentar</button>}
  @else if(empresas().length===0){<p>No hay empresas publicadas que coincidan con la búsqueda.</p>}
  @else {<ul class="results">@for(e of empresas();track e.slug){<li><a [href]="e.principal"><strong>{{e.nombreComercial}}</strong><span>{{e.principal}}</span></a><button type="button" (click)="copiar(e.principal)" [attr.aria-label]="'Copiar enlace de '+e.nombreComercial">Copiar enlace</button></li>}</ul>
  <nav aria-label="Paginación"><button type="button" [disabled]="pagina()<=1" (click)="cargar(pagina()-1)">Anterior</button><span>Página {{pagina()}}</span><button type="button" [disabled]="!hayMas()" (click)="cargar(pagina()+1)">Siguiente</button></nav>}
  </section><p role="status">{{aviso()}}</p></main>`,
 styles:[`:host{display:block;min-height:100vh;background:#f6f8fa;color:#1d2939}.directory{max-width:860px;margin:auto;padding:36px 20px;box-sizing:border-box}.intro{margin-bottom:24px}.marca{display:flex;gap:12px;align-items:center;font-weight:700;letter-spacing:.12em;color:#1e5278}.marca img{width:64px;height:64px;object-fit:contain;border-radius:50%;}.intro h1{font-size:clamp(1.7rem,4vw,2.5rem);margin:.4rem 0}.search label{display:block;font-weight:600;margin-bottom:8px}.search div{display:flex;gap:8px}.search input{flex:1;min-width:0;border:1px solid #8d99a6;border-radius:8px;padding:12px;font:inherit}.directory button{min-height:44px;padding:8px 14px;border:1px solid #345c80;border-radius:8px;background:white;color:#1e5278;font:inherit;cursor:pointer}.search button{background:#1e5278;color:white}.directory button:disabled{opacity:.5;cursor:default}.results{padding:0;list-style:none;display:grid;gap:12px}.results li{background:white;border:1px solid #d9e0e8;border-radius:10px;padding:14px;display:flex;align-items:center;gap:12px;justify-content:space-between}.results a{color:#1d2939;text-decoration:none;min-width:0;display:grid;gap:5px;overflow-wrap:anywhere}.results a:hover strong{text-decoration:underline}.results span{font-size:.9rem;color:#46566b}.directory nav{display:flex;gap:12px;align-items:center;justify-content:center}.directory :focus-visible{outline:3px solid #216aaf;outline-offset:2px}@media(max-width:420px){.results li{align-items:flex-start;flex-direction:column}.directory{padding:22px 14px}}`]})
export class StorefrontDirectorioPublicoComponent {
 private readonly http=new HttpClient(inject(HttpBackend));private readonly destroy=inject(DestroyRef);private revision=0;private activa='';
 readonly consulta=signal('');readonly empresas=signal<Empresa[]>([]);readonly pagina=signal(1);readonly hayMas=signal(false);readonly cargando=signal(false);readonly error=signal(false);readonly aviso=signal('');
 readonly nombre=signal('');readonly logo=signal<string|null>(null);
 private readonly doc=inject(DOCUMENT);
 constructor(){
  this.doc.title='Directorio de empresas';
  limpiarMarcaPublica(this.doc);
  this.destroy.onDestroy(()=>actualizarFaviconIdentidad(this.doc));
  this.http.get<{nombre:string;logoUrl:string|null}>('/servicio-publico/identidad-plataforma').pipe(takeUntilDestroyed(this.destroy)).subscribe({
   next:r=>{if(!r?.nombre?.trim())return;this.nombre.set(r.nombre);this.doc.title='Directorio de empresas | '+r.nombre;const logo=r.logoUrl==='/servicio-publico/logo-plataforma'?r.logoUrl:null;this.logo.set(logo);actualizarFaviconIdentidad(this.doc,logo);},error:()=>{}
  });
  this.cargar(1);
 }
 buscar(e:Event){e.preventDefault();this.activa=this.consulta().trim();this.cargar(1);}
 cargar(n:number){if(n<1||n>50)return;const revision=++this.revision;this.cargando.set(true);this.error.set(false);this.aviso.set('');this.empresas.set([]);this.hayMas.set(false);
  this.http.get<Pagina>('/servicio-publico/directorio',{params:{q:this.activa,pagina:String(n)}}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:r=>{if(revision!==this.revision)return;try{if(!Array.isArray(r.empresas)||typeof r.hayMas!=='boolean'||r.empresas.length>24)throw Error();for(const e of r.empresas){const u=new URL(e.principal);if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!e.nombreComercial||!e.slug)throw Error();}this.empresas.set(r.empresas);this.pagina.set(n);this.hayMas.set(r.hayMas&&n<50);}catch{this.error.set(true);}this.cargando.set(false);},error:(_e:HttpErrorResponse)=>{if(revision===this.revision){this.error.set(true);this.cargando.set(false);}}});
 }
 async copiar(url:string){try{await navigator.clipboard.writeText(url);this.aviso.set('Enlace copiado.');}catch{this.aviso.set('Copia la dirección que aparece debajo del nombre de la empresa.');}}
}
