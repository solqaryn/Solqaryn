import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { environment } from '../../../environments/environment';

export interface MonedaEspecificacion {
  id:number; monedaId:number; codigo:string; nombre:string; simbolo:string; decimales:number; version:number; revision:number;
}
export interface MonedaBaseEntrada { paisId:number; especificacionId:number; revision:number; }
export interface MonedaBaseResumen { paisId:number|null; especificacionId:number|null; codigo:string; simbolo:string; decimales:number; legado:boolean; }
export type MonedaEdicion={valido:true;entrada?:MonedaBaseEntrada}|{valido:false;motivo:string};

/** GEO-05. No autoselcciona ni cambia código histórico. */
@Component({
  selector:'app-moneda-selector',standalone:true,imports:[MatIconModule,MatButtonModule,MatTooltipModule],
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`
  <fieldset class="monedas">
    <legend>Moneda base</legend>
    @if(actual();as a){<small>Actual: {{a.codigo}} · {{a.decimales}} decimales @if(a.legado){ · Registro histórico sin referencia confirmada}</small>}
    <button mat-icon-button type="button" aria-label="Seleccionar moneda del catálogo" matTooltip="Seleccionar moneda" [disabled]="deshabilitado()" (click)="abrir()"><mat-icon>edit</mat-icon></button>
    @if(editar()){
      <label>Buscar país <input aria-label="Buscar país monetario" type="search" #paisBusca (keyup.enter)="buscarPais.set(paisBusca.value);cargarPaises(1)" (input)="buscarPais.set(paisBusca.value)" maxlength="100"></label>
      <button mat-icon-button type="button" aria-label="Consultar países monetarios" matTooltip="Buscar país" (click)="cargarPaises(1)"><mat-icon>search</mat-icon></button>
      <label>País de la moneda
        <select aria-label="País de la moneda" [disabled]="deshabilitado()||cargandoPaises()" [value]="paisSeleccionado()??''" (change)="elegirPais($event)">
          <option value="">Seleccionar país</option>
          @for(p of paises();track p.id){<option [value]="p.id">{{p.nombre}} ({{p.isoAlfa2}})</option>}
        </select>
      </label>
      @if(totalPaises()>50){
        <button mat-icon-button type="button" aria-label="Página anterior de países" matTooltip="Anterior" [disabled]="paginaPaises()<=1||cargandoPaises()" (click)="cargarPaises(paginaPaises()-1)"><mat-icon>chevron_left</mat-icon></button>
        <button mat-icon-button type="button" aria-label="Página siguiente de países" matTooltip="Siguiente" [disabled]="paginaPaises()*50>=totalPaises()||cargandoPaises()" (click)="cargarPaises(paginaPaises()+1)"><mat-icon>chevron_right</mat-icon></button>
      }
      @if(cargandoPaises()){<small role="status">Consultando países…</small>}
      @if(errorPais()){<small role="alert">{{errorPais()}} <button mat-icon-button type="button" aria-label="Reintentar países" matTooltip="Reintentar" (click)="cargarPaises(paginaPaises())"><mat-icon>refresh</mat-icon></button></small>}
      @if(paisSeleccionado()){
      <label>Buscar moneda <input type="search" aria-label="Buscar moneda" #busqueda (keyup.enter)="buscar.set(busqueda.value);cargar(1)" (input)="buscar.set(busqueda.value)" maxlength="100"></label>
      <button mat-icon-button type="button" aria-label="Consultar monedas" matTooltip="Buscar" (click)="cargar(1)"><mat-icon>search</mat-icon></button>
      <label>Moneda vigente
        <select aria-label="Moneda vigente" [disabled]="deshabilitado()||cargando()" [value]="seleccion()?.id??''" (change)="elegir($event)">
          <option value="">Seleccionar moneda</option>
          @for(m of monedas();track m.id){<option [value]="m.id" [disabled]="m.decimales>2">{{m.codigo}} · {{m.nombre}} · {{m.decimales}} decimales</option>}
        </select>
      </label>
      @if(total()>50){
        <button mat-icon-button type="button" aria-label="Página anterior" matTooltip="Anterior" [disabled]="pagina()<=1||cargando()" (click)="cargar(pagina()-1)"><mat-icon>chevron_left</mat-icon></button>
        <button mat-icon-button type="button" aria-label="Página siguiente" matTooltip="Siguiente" [disabled]="pagina()*50>=total()||cargando()" (click)="cargar(pagina()+1)"><mat-icon>chevron_right</mat-icon></button>
      }
      }
      <button mat-icon-button type="button" aria-label="Cancelar selección monetaria" matTooltip="Cancelar selección" (click)="reset();cambio.emit()"><mat-icon>close</mat-icon></button>
      @if(cargando()){<small role="status">Consultando catálogo…</small>}
      @if(error()){<small role="alert">{{error()}} <button mat-icon-button type="button" aria-label="Reintentar catálogo monetario" matTooltip="Reintentar" (click)="cargar(pagina())"><mat-icon>refresh</mat-icon></button></small>}
      <small>Elegir otra moneda no convierte ni modifica importes históricos. La selección se aplica al confirmar el guardado.</small>
    }
  </fieldset>`,
  styles:[`.monedas{min-width:0;display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;border:1px solid var(--color-borde,#9ca3af);border-radius:.5rem;padding:.6rem}small{flex-basis:100%;font-size:.82rem}label{min-width:0;flex:1 1 12rem;display:flex;flex-direction:column;gap:.2rem;font-size:.8rem}input,select{min-width:0;width:100%;font:inherit;box-sizing:border-box;background:var(--color-fondo-tarjeta,transparent);color:inherit;border:1px solid currentColor;border-radius:.25rem;padding:.4rem}select option{background:Canvas;color:CanvasText}`]
})
export class MonedaSelectorComponent{
  readonly plataforma=input(false);
  readonly paisSeleccionado=signal<number|null>(null);
  readonly paises=signal<{id:number;nombre:string;isoAlfa2:string}[]>([]);
  readonly buscarPais=signal('');
  readonly paginaPaises=signal(1);
  readonly totalPaises=signal(0);
  readonly cargandoPaises=signal(false);
  readonly errorPais=signal('');
  readonly actual=input<MonedaBaseResumen|null>(null);
  readonly deshabilitado=input(false);
  readonly cambio=output<void>();
  readonly editar=signal(false);
  readonly monedas=signal<MonedaEspecificacion[]>([]);
  readonly seleccion=signal<MonedaEspecificacion|undefined>(undefined);
  readonly buscar=signal('');
  readonly pagina=signal(1);
  readonly total=signal(0);
  readonly cargando=signal(false);
  readonly error=signal('');
  private readonly http=inject(HttpClient);
  private readonly destroy=inject(DestroyRef);
  private sec=0;
  private secPais=0;
  modificado():boolean{return this.editar();}
  abrir():void{this.editar.set(true);this.cambio.emit();this.cargarPaises(1);}
  cargarPaises(pagina:number):void{
    if(!this.editar())return;
    const sec=++this.secPais;this.cargandoPaises.set(true);this.errorPais.set('');
    let params=new HttpParams().set('pagina',pagina).set('tamano',50);
    if(this.buscarPais().trim())params=params.set('buscar',this.buscarPais().trim().slice(0,100));
    if(this.plataforma())params=params.set('activo',true);
    type Pais={id:number;nombre:string;isoAlfa2:string};
    this.http.get<{success:boolean;data?:{items:(Pais|{pais:Pais})[];total:number}}>(environment.apiUrl+'/geografia/'+(this.plataforma()?'plataforma/paises':'paises'),{params})
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:r=>{if(sec!==this.secPais)return;this.cargandoPaises.set(false);if(!r.success||!r.data){this.errorPais.set('No se confirmó el catálogo de países.');return;}this.paises.set(r.data.items.map(p=>'pais' in p?p.pais:p));this.paginaPaises.set(pagina);this.totalPaises.set(r.data.total);},
        error:()=>{if(sec===this.secPais){this.cargandoPaises.set(false);this.errorPais.set('No se pudo consultar países.');}}
      });
  }
  elegirPais(evento:Event):void{
    const valor=Number((evento.target as HTMLSelectElement).value);
    this.sec++;this.paisSeleccionado.set(this.paises().some(p=>p.id===valor)?valor:null);
    this.seleccion.set(undefined);this.monedas.set([]);this.cargando.set(false);this.error.set('');this.cambio.emit();
    if(this.paisSeleccionado())this.cargar(1);
  }
  cargar(pagina:number):void{
    const pais=this.paisSeleccionado();if(!pais||!this.editar())return;
    const sec=++this.sec;this.cargando.set(true);this.error.set('');
    let params=new HttpParams().set('paisId',pais).set('pagina',pagina).set('tamano',50);
    if(this.buscar().trim())params=params.set('buscar',this.buscar().trim().slice(0,100));
    this.http.get<{success:boolean;data?:{items:MonedaEspecificacion[];total:number}}>(environment.apiUrl+'/geografia/monedas/'+(this.plataforma()?'plataforma/vigentes':'vigentes'),{params})
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:r=>{if(sec!==this.sec||pais!==this.paisSeleccionado())return;this.cargando.set(false);if(!r.success||!r.data){this.error.set('No se confirmó el catálogo.');return;}this.monedas.set(r.data.items);this.total.set(r.data.total);this.pagina.set(pagina);},
        error:()=>{if(sec===this.sec){this.cargando.set(false);this.error.set('No se pudo consultar el catálogo monetario.');}}
      });
  }
  elegir(evento:Event):void{
    this.seleccion.set(this.monedas().find(m=>m.id===Number((evento.target as HTMLSelectElement).value)&&m.decimales<=2));
    this.cambio.emit();
  }
  resultado():MonedaEdicion{
    if(!this.editar())return {valido:true};
    const paisId=this.paisSeleccionado(),m=this.seleccion();
    if(!paisId||!m||m.decimales>2)return {valido:false,motivo:'Selecciona una moneda vigente y operable.'};
    return {valido:true,entrada:{paisId,especificacionId:m.id,revision:m.revision}};
  }
  reset():void{this.sec++;this.secPais++;this.paisSeleccionado.set(null);this.paises.set([]);this.buscarPais.set('');this.paginaPaises.set(1);this.totalPaises.set(0);this.cargandoPaises.set(false);this.errorPais.set('');this.editar.set(false);this.seleccion.set(undefined);this.monedas.set([]);this.buscar.set('');this.error.set('');this.cargando.set(false);this.pagina.set(1);this.total.set(0);}
}
