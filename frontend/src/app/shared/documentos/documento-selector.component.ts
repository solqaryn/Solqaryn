import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { environment } from '../../../environments/environment';
import { DocumentoEntrada, DocumentoIdentidadResumen, ReglaDocumentoPais, validarFormatoDocumento } from './documento-reglas';

export type DocumentoEdicion={valido:true;entrada?:DocumentoEntrada}|{valido:false;motivo:string};
@Component({
  selector:'app-documento-selector',standalone:true,imports:[MatIconModule,MatButtonModule,MatTooltipModule],
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`
  <fieldset class="documento">
    <legend>Documento de identidad o fiscal</legend>
    @if(existente()){<p>{{resumen()?.tipo || 'Documento registrado'}} · {{resumen()?.pais || 'Sin tipo confirmado'}} · ****</p>}
    <label>Operación
      <select [value]="modo()" [disabled]="deshabilitado()" (change)="cambiarModo($event)">
        <option value="conservar">{{existente()?'Conservar el registro':'Sin documento'}}</option>
        <option value="registrar">{{existente()?'Sustituir documento':'Registrar documento'}}</option>
        @if(existente()){<option value="eliminar">Retirar documento</option>}
      </select>
    </label>
    @if(modo()==='registrar'){
      <label>Buscar por país o tipo
        <input type="search" #busqueda (keyup.enter)="buscar.set(busqueda.value);cargar(1)" (input)="buscar.set(busqueda.value)" autocomplete="off">
      </label>
      <button mat-icon-button type="button" aria-label="Buscar tipos de documento" matTooltip="Buscar" (click)="cargar(1)"><mat-icon>search</mat-icon></button>
      <label>País emisor y tipo de documento
        <select [value]="seleccion()?.reglaId??''" (change)="elegir($event)" [disabled]="deshabilitado()">
          <option value="">Seleccionar regla vigente</option>
          @for(r of reglas();track r.reglaId){<option [value]="r.reglaId">{{r.tipo.pais}} · {{r.tipo.nombre}}</option>}
        </select>
      </label>
      @if(total()>50){
        <button mat-icon-button type="button" aria-label="Página anterior" matTooltip="Anterior" [disabled]="pagina()<=1" (click)="cargar(pagina()-1)"><mat-icon>chevron_left</mat-icon></button>
        <button mat-icon-button type="button" aria-label="Página siguiente" matTooltip="Siguiente" [disabled]="pagina()*50>=total()" (click)="cargar(pagina()+1)"><mat-icon>chevron_right</mat-icon></button>
      }
      <label>Valor del documento
        <input type="text" autocomplete="off" spellcheck="false" maxlength="100" [disabled]="deshabilitado()" [value]="valor()" (input)="cambiarValor($event)">
      </label>
      @if(cargando()){<small role="status">Consultando reglas…</small>}
      @if(error()){<small role="alert">{{error()}} <button mat-icon-button type="button" aria-label="Reintentar consulta" matTooltip="Reintentar" (click)="cargar(pagina())"><mat-icon>refresh</mat-icon></button></small>}
      <small>Validación de formato; no verifica titularidad.</small>
    }
    @if(modo()==='eliminar'){<small>El retiro será efectivo al confirmar el guardado. No altera documentos históricos.</small>}
  </fieldset>`,
  styles:[`.documento{min-width:0;display:flex;gap:.5rem;flex-wrap:wrap;align-items:end;border:1px solid var(--color-borde,#9ca3af);border-radius:.5rem;padding:.6rem;margin:.3rem 0}legend{font-size:.85rem}p,small{flex-basis:100%;margin:0;font-size:.82rem}label{flex:1 1 12rem;min-width:0;font-size:.8rem;display:flex;flex-direction:column;gap:.2rem}input,select{font:inherit;width:100%;min-width:0;box-sizing:border-box;background:var(--color-fondo-tarjeta,transparent);color:inherit;border:1px solid currentColor;border-radius:.25rem;padding:.4rem}select option{background:Canvas;color:CanvasText}`]
})
export class DocumentoSelectorComponent{
  readonly existente=input(false);
  readonly resumen=input<DocumentoIdentidadResumen|null|undefined>();
  readonly categoria=input<'fiscal'|'personal'|'cualquier'>('cualquier');
  readonly deshabilitado=input(false);
  readonly cambio=output<void>();
  readonly modo=signal<'conservar'|'registrar'|'eliminar'>('conservar');
  readonly reglas=signal<ReglaDocumentoPais[]>([]);
  readonly seleccion=signal<ReglaDocumentoPais|undefined>(undefined);
  readonly valor=signal('');
  readonly buscar=signal('');
  readonly pagina=signal(1);
  readonly total=signal(0);
  readonly cargando=signal(false);
  readonly error=signal('');
  private readonly http=inject(HttpClient);
  private readonly destroy=inject(DestroyRef);
  private sec=0;
  modificado():boolean{return this.modo()!=='conservar';}
  cambiarModo(evento:Event):void{
    const modo=(evento.target as HTMLSelectElement).value;
    if(modo!=='conservar'&&modo!=='registrar'&&modo!=='eliminar')return;
    if(modo==='eliminar'&&!this.existente())return;
    this.modo.set(modo);this.valor.set('');this.seleccion.set(undefined);this.cambio.emit();
    if(modo==='registrar')this.cargar(1);
  }
  cambiarValor(evento:Event):void{this.valor.set((evento.target as HTMLInputElement).value);this.cambio.emit();}
  cargar(pagina:number):void{
    const sec=++this.sec;this.cargando.set(true);this.error.set('');
    let params=new HttpParams().set('pagina',pagina).set('tamano',50);
    if(this.categoria()!=='cualquier')params=params.set(this.categoria(),true);
    if(this.buscar().trim())params=params.set('buscar',this.buscar().trim().slice(0,100));
    this.http.get<{success:boolean;data?:{items:ReglaDocumentoPais[];total:number}}>(environment.apiUrl+'/geografia/documentos/vigentes',{params})
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:r=>{if(sec!==this.sec)return;this.cargando.set(false);if(!r.success||!r.data){this.error.set('No se confirmó el catálogo.');return;}this.reglas.set(r.data.items);this.total.set(r.data.total);this.pagina.set(pagina);},
        error:()=>{if(sec===this.sec){this.cargando.set(false);this.error.set('No se pudo consultar el catálogo documental.');}}
      });
  }
  elegir(evento:Event):void{
    this.seleccion.set(this.reglas().find(r=>r.reglaId===Number((evento.target as HTMLSelectElement).value)));this.cambio.emit();
  }
  resultado():DocumentoEdicion{
    if(this.modo()==='conservar')return {valido:true};
    if(this.modo()==='eliminar')return this.existente()?{valido:true,entrada:{eliminar:true}}:{valido:false,motivo:'No hay documento que retirar.'};
    const regla=this.seleccion();if(!regla)return {valido:false,motivo:'Selecciona país emisor y tipo de documento.'};
    const resultado=validarFormatoDocumento(this.valor(),regla,true);
    if(!resultado.valido||!resultado.canonico)return {valido:false,motivo:resultado.valido?'Escribe el documento.':resultado.motivo};
    return {valido:true,entrada:{reglaId:regla.reglaId,revision:regla.revision,valor:resultado.canonico}};
  }
  reset():void{this.sec++;this.modo.set('conservar');this.seleccion.set(undefined);this.valor.set('');this.error.set('');this.cargando.set(false);}
}
