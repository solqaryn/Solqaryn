import { Component, DestroyRef, effect, ChangeDetectionStrategy, inject, input, output, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { environment } from '../../../environments/environment';

export interface DireccionGeograficaEntrada{
  paisId:number;divisionId:number|null;localidadId:number|null;zona:string|null;codigoPostal:string|null;complemento?:string|null;
}
export interface DireccionGeograficaResumen extends DireccionGeograficaEntrada{
  paisCodigo:string;paisNombre:string;divisionNombre:string|null;localidadNombre:string|null;caminoDivisiones:readonly number[];
}
interface Pais {id:number;codigo:string;nombre:string}
interface Division {id:number;paisId:number;padreId:number|null;nivelId:number;orden:number;nivel:string;nombre:string}
interface Localidad {id:number;paisId:number;divisionId:number;nombre:string}
interface Pagina<T>{items:T[];total:number}
type Modo='empresa'|'plataforma'|'publico';

@Component({
 selector:'app-direccion-selector',standalone:true,changeDetection:ChangeDetectionStrategy.OnPush,
 imports:[MatButtonModule,MatIconModule,MatTooltipModule],
 template:`
 <fieldset [disabled]="deshabilitado()"><legend>Dirección geográfica</legend>
 @if(actual();as a){<p>Dirección registrada: {{resumen()?.paisNombre||'Referencia territorial guardada'}} @if(resumen()?.divisionNombre){ · {{resumen()?.divisionNombre}}} @if(resumen()?.localidadNombre){ · {{resumen()?.localidadNombre}}} @if(a.zona){ · {{a.zona}}} @if(a.codigoPostal){ · {{a.codigoPostal}}}</p>}
 @else{<p>Sin dirección geográfica confirmada. El texto existente se conserva.</p>}
 @if(!editando()){<button mat-icon-button type="button" aria-label="Seleccionar dirección geográfica" matTooltip="Seleccionar" (click)="abrir()"><mat-icon>edit</mat-icon></button>}
 @else{
 <label>Buscar país<input type="search" #b (input)="buscaPais.set(b.value)" (keyup.enter)="paisesPag(1)" maxlength="100"></label>
 <button mat-icon-button type="button" aria-label="Buscar países" matTooltip="Buscar" (click)="paisesPag(1)"><mat-icon>search</mat-icon></button>
 <label>País<select [value]="pais()?.id??''" (change)="elegirPais($event)"><option value="">Seleccionar</option>@for(p of paises();track p.id){<option [value]="p.id">{{p.nombre}} ({{p.codigo}})</option>}</select></label>
 <button mat-icon-button type="button" aria-label="País anterior" [disabled]="paginaPais()<=1" (click)="paisesPag(paginaPais()-1)"><mat-icon>chevron_left</mat-icon></button>
 <button mat-icon-button type="button" aria-label="País siguiente" [disabled]="paginaPais()*25>=totalPais()" (click)="paisesPag(paginaPais()+1)"><mat-icon>chevron_right</mat-icon></button>
 @if(pais()){
   @for(d of camino();track d.id;let i=$index){<span class="ruta">{{d.nivel}}: {{d.nombre}} <button mat-icon-button type="button" aria-label="Cambiar división" matTooltip="Cambiar" (click)="volver(i)"><mat-icon>close</mat-icon></button></span>}
   <label>Buscar división<input type="search" #bd (input)="buscaDivision.set(bd.value)" (keyup.enter)="divisionesPag(1)" maxlength="100"></label>
   <button mat-icon-button type="button" aria-label="Buscar divisiones" (click)="divisionesPag(1)"><mat-icon>search</mat-icon></button>
   <label>Siguiente división (opcional)<select [value]="''" (change)="elegirDivision($event)"><option value="">Seleccionar</option>@for(d of divisiones();track d.id){<option [value]="d.id">{{d.nivel}} · {{d.nombre}}</option>}</select></label>
   <button mat-icon-button type="button" aria-label="División anterior" [disabled]="paginaDivision()<=1" (click)="divisionesPag(paginaDivision()-1)"><mat-icon>chevron_left</mat-icon></button>
   <button mat-icon-button type="button" aria-label="División siguiente" [disabled]="paginaDivision()*25>=totalDivision()" (click)="divisionesPag(paginaDivision()+1)"><mat-icon>chevron_right</mat-icon></button>
   @if(camino().length){
    <label>Buscar localidad<input type="search" #bl (input)="buscaLocalidad.set(bl.value)" (keyup.enter)="localidadesPag(1)" maxlength="100"></label>
    <button mat-icon-button type="button" aria-label="Buscar localidades" (click)="localidadesPag(1)"><mat-icon>search</mat-icon></button>
    <label>Localidad (opcional)<select [value]="localidad()?.id??''" (change)="elegirLocalidad($event)"><option value="">Sin localidad</option>@for(l of localidades();track l.id){<option [value]="l.id">{{l.nombre}}</option>}</select></label>
    <button mat-icon-button type="button" aria-label="Localidad anterior" [disabled]="paginaLocalidad()<=1" (click)="localidadesPag(paginaLocalidad()-1)"><mat-icon>chevron_left</mat-icon></button>
    <button mat-icon-button type="button" aria-label="Localidad siguiente" [disabled]="paginaLocalidad()*25>=totalLocalidad()" (click)="localidadesPag(paginaLocalidad()+1)"><mat-icon>chevron_right</mat-icon></button>
   }
   <label>Zona (opcional)<input [value]="zona()" (input)="zona.set($any($event.target).value)" maxlength="150"></label>
   @if(!cobertura()){<label>Código postal (opcional)<input [value]="postal()" (input)="postal.set($any($event.target).value)" maxlength="32"></label>}
 }
 @if(cargando()){<small role="status">Consultando referencias…</small>}
 @if(error()){<small role="alert">No se pudo consultar el catálogo. Reintenta la búsqueda.</small>}
 <button mat-icon-button type="button" aria-label="Aplicar selección geográfica" matTooltip="Aplicar selección" [disabled]="!pais()||cargando()||error()" (click)="aplicar()"><mat-icon>check</mat-icon></button>
 <button mat-icon-button type="button" aria-label="Cancelar selección geográfica" matTooltip="Cancelar selección" (click)="cancelar()"><mat-icon>close</mat-icon></button>
 }
 </fieldset>`,
 styles:[`fieldset{display:flex;flex-wrap:wrap;gap:.45rem;align-items:end;min-width:0;border:1px solid currentColor;border-radius:.5rem;padding:.6rem}label{display:flex;flex-flow:column;flex:1 1 10rem;min-width:0}input,select{font:inherit;color:inherit;background:transparent;min-width:0;width:100%;box-sizing:border-box;padding:.4rem;border:1px solid currentColor;border-radius:.25rem}option{background:Canvas;color:CanvasText}p,small,.ruta{flex-basis:100%;overflow-wrap:anywhere;margin:0}`]
})
export class DireccionSelectorComponent{
 readonly modo=input<Modo>('empresa');readonly actual=input<DireccionGeograficaEntrada|null>(null);readonly cobertura=input(false);readonly deshabilitado=input(false);
 readonly cambio=output<DireccionGeograficaEntrada|undefined>();
 readonly resumen=signal<DireccionGeograficaResumen|null>(null);
 readonly editando=signal(false);readonly error=signal(false);readonly cargando=signal(false);
 readonly pais=signal<Pais|null>(null);readonly camino=signal<Division[]>([]);readonly localidad=signal<Localidad|null>(null);
 readonly zona=signal('');readonly postal=signal('');
 readonly paises=signal<Pais[]>([]);readonly divisiones=signal<Division[]>([]);readonly localidades=signal<Localidad[]>([]);
 readonly buscaPais=signal('');readonly buscaDivision=signal('');readonly buscaLocalidad=signal('');
 readonly paginaPais=signal(1);readonly paginaDivision=signal(1);readonly paginaLocalidad=signal(1);
 readonly totalPais=signal(0);readonly totalDivision=signal(0);readonly totalLocalidad=signal(0);
 private readonly destroy=inject(DestroyRef);private readonly http=inject(HttpClient);private secPais=0;private secDivision=0;private secLocalidad=0;private pendientes=0;
 constructor(){effect(()=>{
   const a=this.actual(),modo=this.modo();this.resumen.set(null);
   if(!a)return;
   let params=new HttpParams().set('paisId',a.paisId);
   if(a.divisionId!==null)params=params.set('divisionId',a.divisionId);
   if(a.localidadId!==null)params=params.set('localidadId',a.localidadId);
   this.http.get<{success:boolean;data?:DireccionGeograficaResumen}>(this.url('resumen'),{params}).pipe(takeUntilDestroyed(this.destroy)).subscribe({
     next:r=>{if(this.actual()===a&&this.modo()===modo&&r.success)this.resumen.set(r.data??null);},error:()=>{}
   });
 });}
 private url(tipo:string){const m=this.modo();return environment.apiUrl+(m==='publico'?'/tienda/geografia/':m==='plataforma'?'/geografia/plataforma/direcciones/':'/geografia/direcciones/')+tipo;}
 private parametros(b:string,p:number){let params=new HttpParams().set('pagina',p).set('tamano',25);if(b.trim())params=params.set('buscar',b.trim().slice(0,100));return params;}
 private consultar<T>(url:string,params:HttpParams,vigente:()=>boolean,aceptar:(p:Pagina<T>)=>void){
  this.pendientes++;this.cargando.set(true);this.error.set(false);let cerrado=false;const fin=()=>{if(!cerrado){cerrado=true;this.pendientes--;this.cargando.set(this.pendientes>0);}};
  this.http.get<{success:boolean;data?:Pagina<T>}>(url,{params}).pipe(takeUntilDestroyed(this.destroy)).subscribe({
   next:r=>{if(vigente()){if(r.success&&r.data)aceptar(r.data);else this.error.set(true);}fin();},error:()=>{if(vigente())this.error.set(true);fin();},complete:fin});
 }
 abrir(){if(this.deshabilitado())return;this.editando.set(true);this.zona.set(this.actual()?.zona??'');this.postal.set(this.actual()?.codigoPostal??'');this.paisesPag(1);}
 cancelar(){this.secPais++;this.secDivision++;this.secLocalidad++;this.editando.set(false);this.pais.set(null);this.camino.set([]);this.localidad.set(null);this.zona.set('');this.postal.set('');}
 paisesPag(p:number){const seq=++this.secPais,modo=this.modo();this.consultar<Pais>(this.url('paises'),this.parametros(this.buscaPais(),p),()=>this.editando()&&seq===this.secPais&&modo===this.modo(),r=>{const seleccion=this.pais();this.paises.set(seleccion&&!r.items.some(x=>x.id===seleccion.id)?[seleccion,...r.items]:r.items);this.totalPais.set(r.total);this.paginaPais.set(p);});}
 elegirPais(e:Event){this.pais.set(this.paises().find(p=>p.id===Number((e.target as HTMLSelectElement).value))??null);this.volver(0);}
 volver(i:number){this.camino.set(this.camino().slice(0,i));this.localidad.set(null);this.secDivision++;this.secLocalidad++;this.divisiones.set([]);this.localidades.set([]);this.divisionesPag(1);if(this.camino().length)this.localidadesPag(1);}
 divisionesPag(p:number){const pais=this.pais();if(!pais)return;const padre=this.camino().at(-1)?.id??null,seq=++this.secDivision,modo=this.modo();let params=this.parametros(this.buscaDivision(),p).set('paisId',pais.id);if(padre!==null)params=params.set('padreId',padre);
  this.consultar<Division>(this.url('divisiones'),params,()=>this.editando()&&seq===this.secDivision&&modo===this.modo()&&this.pais()?.id===pais.id&&(this.camino().at(-1)?.id??null)===padre,r=>{this.divisiones.set(r.items.filter(x=>x.paisId===pais.id&&x.padreId===padre));this.totalDivision.set(r.total);this.paginaDivision.set(p);});}
 elegirDivision(e:Event){const d=this.divisiones().find(x=>x.id===Number((e.target as HTMLSelectElement).value));if(!d)return;this.camino.update(x=>[...x,d]);this.volver(this.camino().length);}
 localidadesPag(p:number){const pais=this.pais(),division=this.camino().at(-1);if(!pais||!division)return;const seq=++this.secLocalidad,modo=this.modo();
  this.consultar<Localidad>(this.url('localidades'),this.parametros(this.buscaLocalidad(),p).set('paisId',pais.id).set('divisionId',division.id),()=>this.editando()&&seq===this.secLocalidad&&modo===this.modo()&&this.pais()?.id===pais.id&&this.camino().at(-1)?.id===division.id,r=>{const seleccion=this.localidad();const lista=r.items.filter(x=>x.paisId===pais.id&&x.divisionId===division.id);this.localidades.set(seleccion&&!lista.some(x=>x.id===seleccion.id)?[seleccion,...lista]:lista);this.totalLocalidad.set(r.total);this.paginaLocalidad.set(p);});}
 elegirLocalidad(e:Event){this.localidad.set(this.localidades().find(x=>x.id===Number((e.target as HTMLSelectElement).value))??null);}
 aplicar(){const p=this.pais();if(!p)return;this.cambio.emit(p?{paisId:p.id,divisionId:this.camino().at(-1)?.id??null,localidadId:this.localidad()?.id??null,zona:this.zona().trim()||null,codigoPostal:this.cobertura()?null:this.postal().trim()||null}:undefined);this.cancelar();}
}
