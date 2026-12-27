import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { ReglaTelefonica, TelefonoEdicion, resolverEdicionTelefono } from './telefono-reglas';

@Component({
  selector:'app-telefono-regla-selector',
  standalone:true,
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`
  <fieldset class="regla">
    <legend>País y prefijo del teléfono</legend>
    <label>Buscar país o prefijo
      <input type="search" #busqueda (input)="actualizarBusqueda(busqueda.value)" (keyup.enter)="buscarAhora()" autocomplete="off">
    </label>
    <label>Regla vigente
      <select [value]="seleccion()?.id??''" [disabled]="cargando()" (change)="elegir($event)">
        <option value="">Seleccionar país y prefijo</option>
        @for(r of reglas();track r.id){<option [value]="r.id">{{r.pais}} ({{r.isoAlfa2}}) +{{r.prefijo}}</option>}
      </select>
    </label>
    @if(total()>50){
      <button type="button" aria-label="Página anterior" title="Página anterior" [disabled]="pagina()<=1" (click)="cargar(pagina()-1)">‹</button>
      <span>{{pagina()}}</span>
      <button type="button" aria-label="Página siguiente" title="Página siguiente" [disabled]="pagina()*50>=total()" (click)="cargar(pagina()+1)">›</button>
    }
    @if(cargando()){<small role="status">Consultando reglas vigentes…</small>}
    @if(error()){<small role="alert">{{error()}} <button type="button" aria-label="Reintentar consulta" title="Reintentar consulta" (click)="cargar(pagina())">↻</button></small>}
    @if(resultado().e164){<small>Formato internacional: {{resultado().e164}}</small>}
    @else if(!resultado().valido){<small>Selecciona una regla y revisa el número. No se infiere el país.</small>}
  </fieldset>`,
  styles:[`.regla{min-width:0;display:flex;align-items:start;gap:.45rem;flex-wrap:wrap;border:1px solid var(--color-borde,#9ca3af);border-radius:.5rem;padding:.5rem;margin:0 0 .5rem;color:inherit}legend{font-size:.85rem}label{font-size:.8rem;display:flex;flex-direction:column;gap:.2rem;flex:1 1 8rem;min-width:0}input,select{min-width:0;width:100%;font:inherit;color:inherit;background:var(--color-fondo-tarjeta,transparent);border:1px solid currentColor;border-radius:.25rem;padding:.35rem;min-height:44px;box-sizing:border-box}button{background:transparent;color:inherit;border:1px solid currentColor;border-radius:.25rem;width:44px;height:44px;min-width:44px;min-height:44px;flex:0 0 auto;cursor:pointer}button:disabled{opacity:.45;cursor:default}small{flex-basis:100%;font-size:.8rem}select option{color:CanvasText;background:Canvas}`]
})
export class TelefonoReglaSelectorComponent implements OnInit{
  readonly valor=input<string|null|undefined>('');
  readonly original=input<string|null|undefined>('');
  readonly requerido=input(false);
  readonly publico=input(false);
  readonly reglas=signal<ReglaTelefonica[]>([]);
  readonly seleccion=signal<ReglaTelefonica|undefined>(undefined);
  readonly buscar=signal('');
  readonly pagina=signal(1);
  readonly total=signal(0);
  readonly cargando=signal(false);
  readonly error=signal('');
  private readonly http=inject(HttpClient);
  private readonly destroy=inject(DestroyRef);
  private solicitud=0;
  private espera?:ReturnType<typeof setTimeout>;
  ngOnInit():void{
    this.destroy.onDestroy(()=>this.cancelarEspera());
    this.cargar(1);
  }
  private cancelarEspera():void{
    if(this.espera!==undefined)clearTimeout(this.espera);
    this.espera=undefined;
  }
  actualizarBusqueda(valor:string):void{
    this.buscar.set(valor);
    this.cancelarEspera();
    ++this.solicitud; // descarta la consulta previa durante la espera
    this.cargando.set(true);
    this.error.set('');
    this.espera=setTimeout(()=>{this.espera=undefined;this.cargar(1);},300);
  }
  buscarAhora():void{if(this.espera!==undefined){this.cancelarEspera();this.cargar(1);}}
  cargar(pagina:number):void{
    this.cancelarEspera();
    const sec=++this.solicitud;
    this.cargando.set(true);this.error.set('');
    let params=new HttpParams().set('pagina',pagina).set('tamano',50);
    const buscar=this.buscar().trim();if(buscar)params=params.set('buscar',buscar.slice(0,100));
    const url=environment.apiUrl+(this.publico()?'/tienda/telefonia':'/geografia/telefonia/vigentes');
    this.http.get<{success:boolean;data?:{items:ReglaTelefonica[];total:number}}>(url,{params}).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:r=>{if(sec!==this.solicitud)return;this.cargando.set(false);if(!r.success||!r.data){this.error.set('No se pudo verificar el catálogo.');return;}this.reglas.set(r.data.items);this.total.set(r.data.total);this.pagina.set(pagina);},
      error:()=>{if(sec===this.solicitud){this.cargando.set(false);this.error.set('No se pudo consultar el catálogo telefónico.');}}
    });
  }
  elegir(evento:Event):void{
    const id=Number((evento.target as HTMLSelectElement).value);
    this.seleccion.set(this.reglas().find(r=>r.id===id));
  }
  resultado(valor=this.valor(),original=this.original(),requerido=this.requerido()):TelefonoEdicion{
    return resolverEdicionTelefono(valor,original,this.seleccion(),requerido);
  }
  reset():void{this.seleccion.set(undefined);}
}
