import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty, firstValueFrom, take } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { clasificarResultadoError, RechazoOperacion } from '../../shared/alerts/resultado-institucional';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';

interface AgendaRespaldo {activa:boolean;diaUtc:number;horaUtc:number;version:string|null}
interface TrabajoRespaldo {id:string;periodoUtc:string;estado:string;creadoUtc:string;finalUtc:string|null;expiraUtc:string|null;bytes:number|null;codigoError:string|null}
interface VistaRespaldo {empresaId:number;contratado:boolean;operativo:boolean;limite:{copiasSemanales:number;retencionSemanas:number;maxBytes:number}|null;agenda:AgendaRespaldo;trabajos:TrabajoRespaldo[]}
const VACIA:AgendaRespaldo={activa:false,diaUtc:0,horaUtc:0,version:null};
const ESTADOS:Readonly<Record<string,string>>={Pendiente:'Pendiente',Procesando:'En proceso',Disponible:'Disponible',Fallido:'No completado',Vencido:'Vencido'};

@Component({
 selector:'app-respaldo-empresa-card',standalone:true,
 imports:[FechaRegionalPipe, FormsModule,MatButtonModule,MatIconModule,MatTooltipModule,MatSlideToggleModule,MatSelectModule,MatFormFieldModule],
 changeDetection:ChangeDetectionStrategy.OnPush,
 template:`
 @if(puedeVer()&&tenant.contextoVerificado()){
 <section class="card respaldos" aria-labelledby="respaldo-empresa-title" [attr.aria-busy]="cargando()||ocupado()">
  <header><div><h2 id="respaldo-empresa-title">Respaldos de la empresa</h2>
  <p>Copia cifrada de los datos y archivos propios de esta empresa. No incluye credenciales ni datos de otras empresas. No restaura la base activa.</p></div>
  <button mat-icon-button type="button" [disabled]="cargando()||ocupado()||sucio()" (click)="recargar()" aria-label="Recargar respaldos" matTooltip="Recargar respaldos"><mat-icon aria-hidden="true">refresh</mat-icon></button></header>
  @if(cargando()){<p role="status">Consultando servicio de respaldos…</p>}
  @if(vista();as v){
   @if(!v.contratado){<p>El plan vigente no incluye este servicio.</p>}@else{
    @if(!v.operativo){<p class="aviso" role="status">El servicio del servidor aún no está habilitado. No se pueden solicitar copias.</p>}
    @if(v.limite;as l){<div class="limites"><span>{{l.copiasSemanales}} copia por semana</span><span>Retención: {{l.retencionSemanas}} semanas</span><span>Cuota: {{mib(l.maxBytes)}} MiB</span></div>}
    <section class="agenda">
      <h3>Agenda semanal</h3><p>El horario se expresa en UTC.</p>
      <mat-slide-toggle [checked]="agenda().activa" [disabled]="!puedeGestionar()||ocupado()" (change)="editar({activa:$event.checked})" aria-label="Activar agenda de respaldos">Programación automática</mat-slide-toggle>
      <div class="campos">
        <mat-form-field appearance="outline"><mat-label>Día UTC</mat-label><mat-select [value]="agenda().diaUtc" [disabled]="!puedeGestionar()||ocupado()" (selectionChange)="editar({diaUtc:$event.value})">@for(d of dias;track $index){<mat-option [value]="$index">{{d}}</mat-option>}</mat-select></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Hora UTC</mat-label><mat-select [value]="agenda().horaUtc" [disabled]="!puedeGestionar()||ocupado()" (selectionChange)="editar({horaUtc:$event.value})">@for(h of horas;track h){<mat-option [value]="h">{{hora(h)}}</mat-option>}</mat-select></mat-form-field>
      </div>
      <div class="acciones">
       <button mat-icon-button type="button" [disabled]="!puedeGestionar()||!sucio()||ocupado()" (click)="guardar()" aria-label="Guardar agenda de respaldos" matTooltip="Guardar agenda"><mat-icon aria-hidden="true">save</mat-icon></button>
       <button mat-icon-button type="button" [disabled]="!sucio()||ocupado()" (click)="descartar()" aria-label="Descartar cambios de agenda" matTooltip="Descartar cambios"><mat-icon aria-hidden="true">close</mat-icon></button>
       <button mat-icon-button type="button" [disabled]="!puedeGestionar()||!v.operativo||ocupado()||sucio()||semanaSolicitada()" (click)="solicitar()" aria-label="Solicitar respaldo semanal" matTooltip="Solicitar respaldo semanal"><mat-icon aria-hidden="true">backup</mat-icon></button>
      </div>
    </section>
    <h3>Historial de respaldos</h3>
    @if(!v.trabajos.length){<p>Todavía no hay respaldos disponibles.</p>}@else{
      <div role="list" class="historial">
      @for(t of v.trabajos;track t.id){<article role="listitem">
        <div><strong>{{t.periodoUtc| fechaRegional:'dd/MM/yyyy':'UTC'}}</strong><small>{{estado(t.estado)}} @if(t.bytes){ · {{mib(t.bytes)}} MiB}</small>@if(t.expiraUtc){<small>Vence {{t.expiraUtc| fechaRegional:'dd/MM/yyyy HH:mm':'UTC'}} UTC</small>}</div>
        <button mat-icon-button type="button" [disabled]="!puedeDescargar()||!disponible(t)||ocupado()||sucio()" (click)="descargar(t)" [attr.aria-label]="'Descargar copia del '+(t.periodoUtc| fechaRegional:'dd/MM/yyyy':'UTC')" matTooltip="Descargar respaldo"><mat-icon aria-hidden="true">download</mat-icon></button>
      </article>}
      </div>
    }
   }
  }
 </section>}
 `,
 styles:[`
 :host{display:block;min-width:0}.respaldos{margin-block:1rem;padding:clamp(12px,3vw,24px);border:1px solid var(--color-border);border-radius:12px}header{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}h2,h3,p{margin:0 0 10px;overflow-wrap:anywhere}h2{font-size:1.15rem}h3{font-size:1rem}.limites,.campos,.acciones{display:flex;flex-wrap:wrap;gap:12px;align-items:center}.limites span{border:1px solid var(--color-border);padding:8px;border-radius:8px}.agenda{margin-block:12px;border:1px solid var(--color-border);border-radius:8px;padding:12px}.campos{margin-top:12px}.campos mat-form-field{flex:1 1 160px;min-width:0}.acciones{justify-content:flex-end}.historial{display:grid;gap:8px}.historial article{padding:10px;border:1px solid var(--color-border);border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;min-width:0}.historial article>div{min-width:0}.historial small{display:block;overflow-wrap:anywhere}.aviso,[role="alert"]{color:var(--color-error)}@media(max-width:360px){.campos mat-form-field{flex-basis:100%}}

    .respaldos{margin:0;padding:clamp(12px,2vw,20px);width:100%;box-sizing:border-box}header{flex-wrap:wrap}header>div{flex:1 1 12rem;min-width:0}.agenda{padding:.75rem}.campos{gap:.65rem}.historial article{flex-wrap:wrap}.historial article>div{flex:1 1 12rem}
`]
})
export class RespaldoEmpresaCardComponent{
 readonly tenant=inject(TenantContextService);private readonly permisos=inject(PermisosRuntimeService);private readonly http=inject(HttpClient);private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);
 private readonly reload=signal(0);private readonly api=environment.apiUrl+'/respaldos-empresa';
 readonly vista=signal<VistaRespaldo|null>(null);readonly agenda=signal<AgendaRespaldo>({...VACIA});readonly cargando=signal(false);readonly ocupado=signal(false);readonly error=signal('');readonly mensaje=signal('');
 readonly puedeVer=computed(()=>!this.permisos.esRevisionPlataforma()&&this.permisos.puede('Configuracion','VerRespaldos'));
 readonly puedeGestionar=computed(()=>this.puedeVer()&&this.permisos.puede('Configuracion','GestionarRespaldos'));
 readonly puedeDescargar=computed(()=>this.puedeVer()&&this.permisos.puede('Configuracion','DescargarRespaldo'));
 readonly sucio=computed(()=>!!this.vista()&&JSON.stringify(this.agenda())!==JSON.stringify(this.vista()!.agenda));
 readonly dias=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];readonly horas=Array.from({length:24},(_,i)=>i);
 constructor(){
  effect(onCleanup=>{
   this.reload();const ctx=this.tenant.contextoVerificado();const puede=this.puedeVer();
   this.vista.set(null);this.agenda.set({...VACIA});this.cargando.set(false);this.error.set('');this.mensaje.set('');
   if(!ctx||!puede||ctx.esRevisionPlataforma)return;
   this.cargando.set(true);
   const sub=this.http.get<ApiResponse<VistaRespaldo>>(this.api).pipe(take(1),defaultIfEmpty(null),takeUntilDestroyed(this.destroy)).subscribe({
    next:r=>{
     if(!this.vigente(ctx))return;
     this.cargando.set(false);
     const v=r?.data;
     if(r?.success!==true||!v||v.empresaId!==ctx.empresaId||typeof v.contratado!=='boolean'||typeof v.operativo!=='boolean'||!v.agenda||!Array.isArray(v.trabajos)){void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:'No se verificó la respuesta de respaldos.',tipo:'error'});return;}
     this.vista.set(v);this.agenda.set({...v.agenda});
    },error:()=>{if(this.vigente(ctx)){this.cargando.set(false);void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:'No se pudo consultar el servicio de respaldos.',tipo:'error'});}}
   });
   onCleanup(()=>sub.unsubscribe());
  });
 }
 private vigente(ctx:TenantContextoVerificado):boolean{return !this.destroy.destroyed&&this.tenant.contextoVerificado()===ctx&&!ctx.esRevisionPlataforma&&this.puedeVer();}
 recargar():void{if(!this.ocupado()&&!this.sucio())this.reload.update(v=>v+1)}
 editar(delta:Partial<AgendaRespaldo>):void{if(this.puedeGestionar()&&!this.ocupado()&&this.vista())this.agenda.update(v=>({...v,...delta}));}
 hora(h:number):string{return String(h).padStart(2,'0')+':00'}
 mib(n:number):string{return (n/1048576).toFixed(n>=1048576?0:2)}
 estado(e:string):string{return ESTADOS[e]??'Estado no verificado'}
 disponible(t:TrabajoRespaldo):boolean{return t.estado==='Disponible'&&t.expiraUtc!==null&&Date.parse(t.expiraUtc)>Date.now()&&/^[0-9a-f]{32}$/.test(t.id)}
 semanaSolicitada():boolean{
  const n=new Date();n.setUTCHours(0,0,0,0);n.setUTCDate(n.getUTCDate()-(n.getUTCDay()+6)%7);
  return this.vista()?.trabajos.some(t=>Date.parse(t.periodoUtc)===n.getTime())===true;
 }
 async guardar():Promise<void>{
  const ctx=this.tenant.contextoVerificado(),v=this.vista(),forma={...this.agenda()};
  if(!ctx||!v||!this.sucio()||!this.puedeGestionar()||this.ocupado())return;
  const r=await ejecutarConfirmacionInstitucional({ocupado:this.ocupado,autoridad:()=>this.tenant.contextoVerificado(),permisoVigente:()=>this.puedeGestionar(),datosVigentes:()=>this.vigente(ctx)&&this.vista()===v&&JSON.stringify(forma)===JSON.stringify(this.agenda()),
    solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('guardar','Agenda semanal','Solo cambia la programación de esta empresa.')),aceptar:x=>x===true,
    ejecutar:async()=>{const res=await firstValueFrom(this.http.put<ApiResponse<AgendaRespaldo>>(this.api+'/agenda',forma).pipe(takeUntilDestroyed(this.destroy)));if(res.success===false)throw new RechazoOperacion(res.message||'La operación no pudo ejecutarse.');if(res.success!==true||!res.data)throw new Error('No confirmado');return res.data;}});
  if(!this.vigente(ctx))return;
  if(r.estado==='ejecutada'){this.vista.set({...v,agenda:r.resultado});this.agenda.set({...r.resultado});void this.alerts.notificar({titulo:'Operación realizada',mensaje:'Agenda actualizada.',tipo:'success'});this.error.set('');}
  else if(r.estado==='resultado-incierto'){await this.resultadoIncierto(ctx,r.error);}
  else if(r.estado==='error-confirmacion')void this.alerts.notificar({titulo:'Confirmación no abierta',mensaje:'No se enviaron cambios.',tipo:'error'});
 }
 async descartar():Promise<void>{
  const ctx=this.tenant.contextoVerificado(),v=this.vista(),forma={...this.agenda()};
  if(!ctx||!v||!this.sucio()||this.ocupado())return;
  this.ocupado.set(true);
  try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Agenda semanal','Se perderán los cambios no guardados.'))===true&&this.vigente(ctx)&&this.vista()===v&&JSON.stringify(forma)===JSON.stringify(this.agenda()))this.agenda.set({...v.agenda});}
  finally{this.ocupado.set(false);}
 }
 async solicitar():Promise<void>{
  const ctx=this.tenant.contextoVerificado(),v=this.vista();
  if(!ctx||!v?.operativo||this.semanaSolicitada()||this.sucio()||this.ocupado()||!this.puedeGestionar())return;
  const r=await ejecutarConfirmacionInstitucional({ocupado:this.ocupado,autoridad:()=>this.tenant.contextoVerificado(),permisoVigente:()=>this.puedeGestionar(),datosVigentes:()=>this.vigente(ctx)&&this.vista()===v&&!this.semanaSolicitada()&&!this.sucio(),
    solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('crear','Respaldo semanal','Se solicita una copia de los datos propios de esta empresa.')),aceptar:x=>x===true,
    ejecutar:async()=>{const res=await firstValueFrom(this.http.post<ApiResponse<TrabajoRespaldo>>(this.api+'/solicitar',{}).pipe(takeUntilDestroyed(this.destroy)));if(res.success===false)throw new RechazoOperacion(res.message||'La operación no pudo ejecutarse.');if(res.success!==true||!res.data)throw new Error('No confirmado');return res.data;}});
  if(!this.vigente(ctx))return;
  if(r.estado==='ejecutada'){this.vista.set({...v,trabajos:[r.resultado,...v.trabajos.filter(t=>t.id!==r.resultado.id)]});void this.alerts.notificar({titulo:'Operación realizada',mensaje:'Solicitud registrada. Consulta su estado en el historial.',tipo:'success'});this.error.set('');}
  else if(r.estado==='resultado-incierto'){await this.resultadoIncierto(ctx,r.error);}
  else if(r.estado==='error-confirmacion')void this.alerts.notificar({titulo:'Confirmación no abierta',mensaje:'No se envió la solicitud.',tipo:'error'});
 }
 private async resultadoIncierto(ctx:TenantContextoVerificado,fallo:unknown):Promise<void>{
  const resultado=clasificarResultadoError(fallo);
  if(resultado.rechazado){await this.alerts.notificar({titulo:'Operación no ejecutada',mensaje:resultado.mensaje,tipo:'error'}).catch(()=>undefined);return;}
  this.vista.set(null);this.agenda.set({...VACIA});
  await this.alerts.notificar({titulo:'Resultado no confirmado',mensaje:resultado.mensaje,tipo:'warning'}).catch(()=>undefined);
  if(this.vigente(ctx))this.recargar();
 }
 async descargar(t:TrabajoRespaldo):Promise<void>{
  const ctx=this.tenant.contextoVerificado(),v=this.vista();
  if(!ctx||!v||!v.trabajos.includes(t)||!this.disponible(t)||!this.puedeDescargar()||this.ocupado()||this.sucio())return;
  this.ocupado.set(true);
  try{
    const archivo=await firstValueFrom(this.http.get(this.api+'/'+encodeURIComponent(t.id)+'/descarga',{responseType:'blob'}).pipe(takeUntilDestroyed(this.destroy)));
    if(!this.vigente(ctx)||!this.puedeDescargar()||this.vista()!==v||!this.disponible(t))return;
    if(archivo.type!=='application/zip'||!archivo.size)throw new Error('Archivo inválido');
    const url=URL.createObjectURL(archivo);const link=document.createElement('a');link.href=url;link.download='solqaryn-respaldo-'+t.id+'.zip';link.rel='noopener';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);void this.alerts.notificar({titulo:'Descarga iniciada',mensaje:'La copia fue verificada y se inició la descarga.',tipo:'success'});
  }catch{if(this.vigente(ctx))void this.alerts.notificar({titulo:'Descarga no realizada',mensaje:'No fue posible verificar y descargar la copia.',tipo:'error'});}
  finally{this.ocupado.set(false);}
 }
}
