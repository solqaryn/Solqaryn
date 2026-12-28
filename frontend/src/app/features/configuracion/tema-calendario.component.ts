import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { TemaVisual } from '../../core/models/tema-visual.model';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional, AccionConfirmacion } from '../../shared/modal-institucional/confirmacion-institucional';
import { ThemeApplierService } from '../../services/theme-applier.service';

export interface TemporadaVisual {
  id:string; nombre:string; inicioLocal:string; finLocal:string; zonaHoraria:string;
  prioridad:number; activa:boolean; tema:TemaVisual; inicioUtc?:string; finUtc?:string;
}
interface CalendarioVisual {
  version:number; zonaHoraria:string; ahoraUtc:string; programaciones:TemporadaVisual[];
  versionesRestaurables:number[]; programacionVigente:string|null;
}
type Paleta={nombre:string;tema:TemaVisual};
const copiar=(items:readonly TemporadaVisual[])=>items.map(p=>({...p,tema:{...p.tema}}));

@Component({
  selector:'app-tema-calendario',standalone:true,
  imports:[FormsModule,MatButtonModule,MatIconModule,MatTooltipModule],
  templateUrl:'./tema-calendario.component.html',styleUrl:'./tema-calendario.component.scss',
  changeDetection:ChangeDetectionStrategy.OnPush
})
export class TemaCalendarioComponent {
  readonly contextoClave=input.required<string>();
  readonly editable=input(false);
  readonly ocupadoPadre=input(false);
  readonly borrador=input<TemaVisual|null>(null);
  readonly paletas=input<readonly Paleta[]>([]);
  private readonly http=inject(HttpClient);
  private readonly alerts=inject(AppAlertService);
  private readonly theme=inject(ThemeApplierService);
  private readonly destroy=inject(DestroyRef);
  readonly estado=signal<CalendarioVisual|null>(null);
  readonly filas=signal<TemporadaVisual[]>([]);
  readonly ocupado=signal(false);
  readonly cargando=signal(false);
  readonly conflicto=signal(false);
  readonly mensaje=signal('');
  readonly preview=signal<string|null>(null);
  readonly versionRestaurar=signal<number|null>(null);
  private generacion=0;
  private destruido=false;
  constructor(){
    effect(()=>{const clave=this.contextoClave();untracked(()=>{void this.cargar(clave);});});
    this.destroy.onDestroy(()=>{this.destruido=true;this.generacion++;});
  }
  private ruta(clave:string):string|null {
    if(clave==='plataforma')return environment.apiUrl+'/tema-calendario/plataforma';
    return /^empresa:[1-9]\d*$/.test(clave)?environment.apiUrl+'/tema-calendario/empresa/'+clave.slice(8):null;
  }
  private vigente(clave:string,g:number):boolean{return !this.destruido&&g===this.generacion&&clave===this.contextoClave();}
  private async cargar(clave=this.contextoClave()):Promise<void>{
    const ruta=this.ruta(clave),g=++this.generacion;
    this.estado.set(null);this.filas.set([]);this.preview.set(null);this.versionRestaurar.set(null);this.conflicto.set(false);this.mensaje.set('');
    if(!ruta)return;
    this.cargando.set(true);
    try{
      const r=await firstValueFrom(this.http.get<ApiResponse<CalendarioVisual>>(ruta).pipe(takeUntilDestroyed(this.destroy)));
      if(!this.vigente(clave,g))return;
      if(!r.success||!r.data)throw new Error('Calendario no confirmado');
      this.aplicar(r.data);
    }catch{if(this.vigente(clave,g))this.mensaje.set('No se pudo consultar el calendario. Reintenta la lectura.');}
    finally{if(this.vigente(clave,g))this.cargando.set(false);}
  }
  private aplicar(data:CalendarioVisual):void {
    this.estado.set(data);this.filas.set(copiar(data.programaciones));this.conflicto.set(false);
    this.versionRestaurar.set(null);this.preview.set(null);
  }
  readonly modificado=computed(()=>!!this.estado()&&JSON.stringify(this.filas())!==JSON.stringify(this.estado()!.programaciones));
  readonly bloqueado=computed(()=>this.ocupado()||this.ocupadoPadre()||this.cargando()||this.conflicto()||!this.editable()||!this.estado()?.zonaHoraria);
  readonly conflictoFechas=computed(()=>this.filas().some((a,i)=>this.filas().slice(i+1).some(b=>
    a.activa&&b.activa&&a.prioridad===b.prioridad&&a.zonaHoraria===b.zonaHoraria&&a.inicioLocal<b.finLocal&&b.inicioLocal<a.finLocal)));
  readonly valido=computed(()=>!this.conflictoFechas()&&this.filas().length<=12&&this.filas().every(x=>
    x.nombre.trim().length>0&&x.nombre.trim().length<=60&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.inicioLocal)&&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.finLocal)&&x.inicioLocal<x.finLocal&&x.prioridad>=1&&x.prioridad<=10&&!!x.zonaHoraria));
  readonly vista=computed(()=>this.filas().find(x=>x.id===this.preview())??null);
  agregar():void{
    const zona=this.estado()?.zonaHoraria,tema=this.borrador()??this.paletas()[0]?.tema;
    if(this.bloqueado()||!zona||!tema||this.filas().length>=12)return;
    const id=crypto.randomUUID();
    this.filas.update(x=>[...x,{id,nombre:'',inicioLocal:'',finLocal:'',zonaHoraria:zona,prioridad:1,activa:false,tema:{...tema}}]);
    this.preview.set(id);
  }
  cambiar(id:string,parcial:Partial<TemporadaVisual>):void{
    if(this.bloqueado())return;
    this.filas.update(x=>x.map(p=>p.id===id?{...p,...parcial}:p));
  }
  fecha(id:string,campo:'inicioLocal'|'finLocal',valor:string):void{
    const zona=this.estado()?.zonaHoraria;
    if(!zona)return;
    this.cambiar(id,{[campo]:valor,zonaHoraria:zona});
  }
  paleta(id:string,nombre:string):void{
    const tema=this.paletas().find(x=>x.nombre===nombre)?.tema;
    if(tema)this.cambiar(id,{tema:{...tema}});
  }
  usarBorrador(id:string):void{const tema=this.borrador();if(tema)this.cambiar(id,{tema:{...tema}});}
  quitar(id:string):void{if(!this.bloqueado()){this.filas.update(x=>x.filter(p=>p.id!==id));if(this.preview()===id)this.preview.set(null);}}
  estadoTemporada(fila:TemporadaVisual):string{
    if(!fila.activa)return 'Retirada';
    const e=this.estado(),original=e?.programaciones.find(x=>x.id===fila.id);
    if(!e||!original||JSON.stringify(original)!==JSON.stringify(fila))return 'Habilitada en borrador';
    if(e.programacionVigente===fila.id)return 'Vigente al consultar';
    const ahora=Date.parse(e.ahoraUtc);
    if(Date.parse(fila.finUtc||'')<=ahora)return 'Vencida';
    if(Date.parse(fila.inicioUtc||'')>ahora)return 'Programada';
    return 'Desplazada por prioridad';
  }
  private async confirmar(accion:AccionConfirmacion,detalle:string,op:()=>Promise<void>,datos:()=>boolean=()=>true):Promise<void>{
    const clave=this.contextoClave(),g=this.generacion;
    const resultado=await ejecutarConfirmacionInstitucional({
      ocupado:this.ocupado,autoridad:()=>this.vigente(clave,g)?clave:null,
      permisoVigente:()=>this.editable()&&!this.ocupadoPadre(),
      datosVigentes:datos,solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(accion,'Calendario de identidad visual',detalle)),
      aceptar:x=>x===true,ejecutar:op
    });
    if(!this.vigente(clave,g))return;
    if(resultado.estado==='error-confirmacion')this.mensaje.set('No se abrió la confirmación; no se enviaron cambios.');
    if(resultado.estado==='resultado-incierto'){
      const e=resultado.error;
      if(e instanceof HttpErrorResponse&&e.status===400){this.mensaje.set('El servidor rechazó los cambios: revisa fechas, zona, prioridad y contraste.');return;}
      this.conflicto.set(true);
      this.mensaje.set(e instanceof HttpErrorResponse&&e.status===409?'Otra sesión modificó el calendario. Recarga la versión vigente.':'Resultado no confirmado. Recarga antes de volver a guardar.');
    }
  }
  async guardar():Promise<void>{
    const e=this.estado(),clave=this.contextoClave(),ruta=this.ruta(clave),g=this.generacion;
    if(!e||!ruta||this.bloqueado()||!this.modificado()||!this.valido())return;
    const borrador=JSON.stringify(this.filas());
    await this.confirmar('guardar','Solo se publicará el calendario de este ámbito; el tema base no se modifica.',async()=>{
      const programaciones=this.filas().map(({id,nombre,inicioLocal,finLocal,zonaHoraria,prioridad,activa,tema})=>({id,nombre,inicioLocal,finLocal,zonaHoraria,prioridad,activa,tema}));
      const r=await firstValueFrom(this.http.put<ApiResponse<CalendarioVisual>>(ruta,{version:e.version,programaciones}).pipe(takeUntilDestroyed(this.destroy)));
      if(!r.success||!r.data||r.data.version!==e.version+1)throw new Error('Resultado no confirmado');
      if(this.vigente(clave,g)){this.aplicar(r.data);this.mensaje.set('Calendario guardado.');this.actualizarTema(clave);}
    },()=>this.estado()===e&&JSON.stringify(this.filas())===borrador&&this.valido()&&!this.conflicto());
  }
  async restaurar():Promise<void>{
    const e=this.estado(),v=this.versionRestaurar(),clave=this.contextoClave(),ruta=this.ruta(clave),g=this.generacion;
    if(!e||!ruta||v===null||this.bloqueado()||this.modificado()||!e.versionesRestaurables.includes(v))return;
    await this.confirmar('restaurar','Se restituirá la versión '+v+' como una nueva revisión, conservando el historial.',async()=>{
      const r=await firstValueFrom(this.http.post<ApiResponse<CalendarioVisual>>(ruta+'/restaurar',{version:e.version,versionAnterior:v}).pipe(takeUntilDestroyed(this.destroy)));
      if(!r.success||!r.data||r.data.version!==e.version+1)throw new Error('Resultado no confirmado');
      if(this.vigente(clave,g)){this.aplicar(r.data);this.mensaje.set('Revisión restaurada.');this.actualizarTema(clave);}
    },()=>this.estado()===e&&this.versionRestaurar()===v&&!this.modificado()&&!this.conflicto());
  }
  private actualizarTema(clave:string):void{this.theme.aplicarTemaGuardado(clave==='plataforma'?undefined:Number(clave.slice(8)));}
  async cancelar():Promise<void>{
    const e=this.estado();if(!e||!this.modificado()||this.ocupado())return;
    await this.confirmar('cancelar','Solo se descartarán los cambios del calendario local.',async()=>{this.filas.set(copiar(e.programaciones));this.preview.set(null);},()=>this.estado()===e);
  }
  async recargar():Promise<void>{
    if(this.ocupado()||this.cargando())return;
    const clave=this.contextoClave(),g=this.generacion;
    if(this.modificado()&&!await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Calendario de identidad visual','Se descartará el borrador para consultar la revisión vigente.')))return;
    if(this.vigente(clave,g))await this.cargar(clave);
  }
}
