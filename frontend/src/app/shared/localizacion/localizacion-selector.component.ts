import {ChangeDetectionStrategy,Component,DestroyRef,inject,input,output,signal} from '@angular/core';
import {HttpClient,HttpParams} from '@angular/common/http';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatTooltipModule} from '@angular/material/tooltip';
import {environment} from '../../../environments/environment';
import type {LocalizacionEntrada,LocalizacionResumen,OpcionIdioma,OpcionZona} from './localizacion.model';
type Ambito='plataforma'|'empresa'|'propia';
interface Pais {id:number;codigo:string;nombre:string}
@Component({
 selector:'app-localizacion-selector',standalone:true,changeDetection:ChangeDetectionStrategy.OnPush,
 imports:[MatButtonModule,MatIconModule,MatTooltipModule],
 template:`
 <fieldset [disabled]="deshabilitado()"><legend>Idioma y zona horaria</legend>
 @if(pendiente()&&vista()?.paisId===pendiente()?.paisId&&vista()?.idiomaId===pendiente()?.idiomaId&&vista()?.zonaHorariaId===pendiente()?.zonaHorariaId){<p role="status">Selección pendiente de guardar: {{vista()?.locale}} · {{vista()?.codigoZona}}</p>}
 <p>{{actual()?.locale||'Formato regional sin seleccionar'}} · {{actual()?.zonaHoraria||'Zona no definida'}}</p>
 @if(!editando()){<button mat-icon-button type="button" aria-label="Seleccionar localización regional" matTooltip="Seleccionar" (click)="abrir()"><mat-icon>edit</mat-icon></button>}
 @else{
 <label>Buscar país<input type="search" #buscar [value]="busqueda()" (input)="busqueda.set(buscar.value)" (keyup.enter)="cargar(1)" maxlength="100"></label>
 <button mat-icon-button type="button" (click)="cargar(1)" aria-label="Buscar países"><mat-icon>search</mat-icon></button>
 <label>País de localización<select (change)="elegirPais($event)" [value]="pais()??''"><option value="">Seleccionar</option>@for(p of paises();track p.id){<option [value]="p.id">{{p.nombre}} ({{p.codigo}})</option>}</select></label>
 <button mat-icon-button type="button" (click)="cargar(pagina()-1)" [disabled]="pagina()<=1" aria-label="Página anterior"><mat-icon>chevron_left</mat-icon></button>
 <button mat-icon-button type="button" (click)="cargar(pagina()+1)" [disabled]="pagina()*25>=total()" aria-label="Página siguiente"><mat-icon>chevron_right</mat-icon></button>
 @if(pais()){
  <label>Idioma y formato regional<select [value]="idioma()??''" (change)="idioma.set(numero($event))"><option value="">Seleccionar</option>@for(i of idiomas();track i.id){<option [value]="i.id">{{i.nombre}} · {{i.locale}}</option>}</select></label>
  <label>Zona horaria IANA<select [value]="zona()??''" (change)="zona.set(numero($event))"><option value="">Seleccionar</option>@for(z of zonas();track z.id){<option [value]="z.id">{{z.codigo}}</option>}</select></label>
 }
 @if(error()){<small role="alert">No fue posible consultar referencias regionales. Reintenta.</small>}
 @if(cargando()){<small role="status">Consultando…</small>}
 <button mat-icon-button type="button" aria-label="Aplicar localización regional" matTooltip="Aplicar" [disabled]="!pais()||!idioma()||!zona()||cargando()||error()" (click)="aplicar()"><mat-icon>check</mat-icon></button>
 <button mat-icon-button type="button" aria-label="Cancelar localización regional" matTooltip="Cancelar" (click)="cancelar()"><mat-icon>close</mat-icon></button>
 }
 </fieldset>`,
 styles:[`fieldset{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;min-width:0;padding:.5rem;border:1px solid currentColor;border-radius:.5rem}p,small{flex-basis:100%;margin:0;overflow-wrap:anywhere}label{display:flex;flex-direction:column;flex:1 1 11rem;min-width:0}input,select{font:inherit;color:inherit;background:transparent;width:100%;min-width:0;padding:.4rem;box-sizing:border-box;border:1px solid currentColor;border-radius:.3rem}option{background:Canvas;color:CanvasText}`]
})
export class LocalizacionSelectorComponent{
 readonly modo=input<Ambito>('empresa');readonly actual=input<LocalizacionResumen|null>(null);readonly pendiente=input<LocalizacionEntrada|null>(null);readonly vista=signal<(LocalizacionEntrada&{locale:string;codigoZona:string})|null>(null);readonly deshabilitado=input(false);readonly cambio=output<LocalizacionEntrada>();
 readonly editando=signal(false);readonly pais=signal<number|null>(null);readonly idioma=signal<number|null>(null);readonly zona=signal<number|null>(null);
 readonly paises=signal<Pais[]>([]);readonly idiomas=signal<OpcionIdioma[]>([]);readonly zonas=signal<OpcionZona[]>([]);
 readonly pagina=signal(1);readonly total=signal(0);readonly busqueda=signal('');readonly cargando=signal(false);readonly error=signal(false);
 private http=inject(HttpClient);private destroy=inject(DestroyRef);private revision=0;
 numero(e:Event):number|null{const n=Number((e.target as HTMLSelectElement).value);return Number.isSafeInteger(n)&&n>0?n:null;}
 abrir(){this.editando.set(true);this.cargar(1);}
 cancelar(){++this.revision;this.editando.set(false);this.pais.set(null);this.idioma.set(null);this.zona.set(null);this.cargando.set(false);this.error.set(false);}
 cargar(p:number){const id=++this.revision,m=this.modo();this.cargando.set(true);this.error.set(false);
  const ruta=m==='propia'?'/perfil/localizacion/paises':m==='plataforma'?'/geografia/plataforma/direcciones/paises':'/geografia/direcciones/paises';
  this.http.get<{success:boolean;data?:{items:Pais[];total:number}}>(environment.apiUrl+ruta,{params:new HttpParams().set('pagina',p).set('tamano',25).set('buscar',this.busqueda().trim())}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:r=>{if(id!==this.revision||m!==this.modo())return;this.cargando.set(false);if(r.success&&r.data){this.paises.set(r.data.items);this.pagina.set(p);this.total.set(r.data.total);}else this.error.set(true);},error:()=>{if(id===this.revision){this.error.set(true);this.cargando.set(false);}}});
 }
 elegirPais(e:Event){const p=this.numero(e);this.pais.set(p);this.idioma.set(null);this.zona.set(null);this.idiomas.set([]);this.zonas.set([]);const id=++this.revision,m=this.modo();if(!p){this.cargando.set(false);return;}this.cargando.set(true);this.error.set(false);
  const ruta=m==='propia'?'/perfil/localizacion/opciones/':'/geografia/localizacion/'+m+'/';
  this.http.get<{success:boolean;data?:{idiomas:OpcionIdioma[];zonas:OpcionZona[]}}>(environment.apiUrl+ruta+p).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:r=>{if(id!==this.revision||m!==this.modo()||p!==this.pais())return;this.cargando.set(false);if(r.success&&r.data){this.idiomas.set(r.data.idiomas);this.zonas.set(r.data.zonas);}else this.error.set(true);},error:()=>{if(id===this.revision){this.error.set(true);this.cargando.set(false);}}});
 }
 aplicar(){const p=this.pais(),i=this.idioma(),z=this.zona();if(p&&i&&z&&this.idiomas().some(x=>x.id===i)&&this.zonas().some(x=>x.id===z)){this.vista.set({paisId:p,idiomaId:i,zonaHorariaId:z,locale:this.idiomas().find(x=>x.id===i)!.locale,codigoZona:this.zonas().find(x=>x.id===z)!.codigo});this.cambio.emit({paisId:p,idiomaId:i,zonaHorariaId:z});this.cancelar();}}
}
