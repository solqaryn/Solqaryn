import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { clasificarResultadoError, RechazoOperacion } from '../../shared/alerts/resultado-institucional';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';

type Proposito='Login'|'SolicitudRecuperacion'|'ComprobanteRecuperacion'|'VerificacionContacto';
interface Valores {umbral:number;ventanaSegundos:number;bloqueoBaseSegundos:number;bloqueoMaximoSegundos:number}
interface Vista {proposito:Proposito;valores:Valores;limitesPlataforma:Valores;revisionGlobal:number;revisionEmpresa:number|null;heredada:boolean;ajustadaPorLimites:boolean;actualizadaUtc:string}
const TITULOS:Record<Proposito,string>={Login:'Inicio de sesión',SolicitudRecuperacion:'Solicitudes de recuperación',ComprobanteRecuperacion:'Comprobación de recuperación',VerificacionContacto:'Verificación de contactos'};
const API=environment.apiUrl+'/seguridad/politicas-intentos';
const entero=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
const valida=(v:Valores|null|undefined):v is Valores=>!!v&&[3,5,10].includes(v.umbral)&&entero(v.ventanaSegundos,60,86400)&&entero(v.bloqueoBaseSegundos,30,86400)&&entero(v.bloqueoMaximoSegundos,v.bloqueoBaseSegundos,86400);
const validaVista=(v:Vista|null|undefined):v is Vista=>!!v&&Object.hasOwn(TITULOS,v.proposito)&&valida(v.valores)&&valida(v.limitesPlataforma)&&entero(v.revisionGlobal,1,Number.MAX_SAFE_INTEGER)&&(v.revisionEmpresa===null||entero(v.revisionEmpresa,1,Number.MAX_SAFE_INTEGER))&&typeof v.heredada==='boolean'&&typeof v.ajustadaPorLimites==='boolean';

@Component({
 selector:'app-politica-intentos-card',standalone:true,imports:[FormsModule,MatButtonModule,MatIconModule,MatTooltipModule],
 changeDetection:ChangeDetectionStrategy.OnPush,
 template:`
 @if(puedeVer()){
 <section class="card politica" aria-labelledby="politica-intentos-titulo" [attr.aria-busy]="cargando()||ocupado()">
 <header><div><h2 id="politica-intentos-titulo">Seguridad de acceso</h2>
 <p>{{plataforma()?'Política de plataforma y límites obligatorios para empresas.':'Política de acceso para clientes de esta empresa. El personal se rige por la política global.'}}</p></div>
 <button mat-icon-button type="button" aria-label="Recargar políticas de acceso" matTooltip="Recargar políticas" [disabled]="cargando()||ocupado()||hayCambios()" (click)="recargar()"><mat-icon aria-hidden="true">refresh</mat-icon></button></header>
 @if(cargando()){<p role="status">Consultando políticas de acceso…</p>}
 @for (row of filas();track row.proposito) {
 @if(borradores()[row.proposito];as forma){
 <section class="sub" [attr.aria-labelledby]="'intento-'+row.proposito">
 <h3 [id]="'intento-'+row.proposito">{{titulos[row.proposito]}}</h3>
 @if(!plataforma()){<p>{{row.heredada?'Hereda plataforma':row.ajustadaPorLimites?'Ajustada por límites de plataforma':'Política propia'}}</p>}
 <div class="campos">
 <label>Intentos permitidos<select [ngModel]="forma.umbral" (ngModelChange)="editar(row.proposito,'umbral',+$event)" [disabled]="!puedeEditar()||ocupado()">@for(n of opciones(row);track n){<option [ngValue]="n">{{n}}</option>}</select></label>
 <label>Ventana (segundos)<input type="number" step="1" [min]="plataforma()?60:row.limitesPlataforma.ventanaSegundos" max="86400" [ngModel]="forma.ventanaSegundos" (ngModelChange)="editar(row.proposito,'ventanaSegundos',$event)" [disabled]="!puedeEditar()||ocupado()"></label>
 <label>Bloqueo inicial (segundos)<input type="number" step="1" [min]="plataforma()?30:row.limitesPlataforma.bloqueoBaseSegundos" [max]="forma.bloqueoMaximoSegundos" [ngModel]="forma.bloqueoBaseSegundos" (ngModelChange)="editar(row.proposito,'bloqueoBaseSegundos',$event)" [disabled]="!puedeEditar()||ocupado()"></label>
 <label>Bloqueo máximo (segundos)<input type="number" step="1" [min]="forma.bloqueoBaseSegundos" max="86400" [ngModel]="forma.bloqueoMaximoSegundos" (ngModelChange)="editar(row.proposito,'bloqueoMaximoSegundos',$event)" [disabled]="!plataforma()||!puedeEditar()||ocupado()"></label>
 </div>
 <div class="acciones">
 <button mat-icon-button type="button" [disabled]="!puedeEditar()||ocupado()||!sucio(row)||!validaForma(row,forma)" (click)="guardar(row,false)" [attr.aria-label]="'Guardar '+titulos[row.proposito]" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button>
 <button mat-icon-button type="button" [disabled]="!puedeEditar()||ocupado()||!sucio(row)" (click)="descartar(row)" [attr.aria-label]="'Cancelar cambios '+titulos[row.proposito]" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">close</mat-icon></button>
 @if(!plataforma()&&!row.heredada){<button mat-icon-button type="button" [disabled]="!puedeEditar()||ocupado()||sucio(row)" (click)="guardar(row,true)" [attr.aria-label]="'Restaurar política global '+titulos[row.proposito]" matTooltip="Restaurar política global"><mat-icon aria-hidden="true">restore</mat-icon></button>}
 </div>
 </section>
 }}
 </section>}
 `,
 styles:[`
 :host{display:block;min-width:0}.politica{margin-block:1rem;padding:clamp(12px,3vw,24px);border:1px solid var(--color-border);border-radius:12px}header{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
 h2,h3,p{margin:0 0 10px;overflow-wrap:anywhere}h2{font-size:1.15rem}h3{font-size:1rem}.sub{margin-block:12px;padding:12px;border:1px solid var(--color-border);border-radius:8px;min-width:0}
 .campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:12px}.campos label{display:grid;gap:6px;min-width:0;font-size:.85rem}.campos input,.campos select{box-sizing:border-box;width:100%;min-width:0;min-height:44px;padding:8px;border:1px solid currentColor;border-radius:6px;color:inherit;background:var(--color-fondo-tarjeta,Canvas);font:inherit}.campos select option{color:CanvasText;background:Canvas}.acciones{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:10px}

    .politica{display:flex;flex-wrap:wrap;align-items:flex-start;gap:.75rem;margin:0;padding:clamp(12px,2vw,20px);width:100%;box-sizing:border-box}.politica>header,.politica>p{flex:1 1 100%;min-width:0}.politica .sub{flex:1 1 28rem;min-width:min(100%,28rem);margin:0;box-sizing:border-box;border-radius:10px}.campos{gap:.65rem}.acciones{border-top:1px solid var(--color-border);padding-top:.5rem}
`]
})
export class PoliticaIntentosCardComponent {
 readonly plataforma=input(false);readonly globalVer=input(false);readonly globalEditar=input(false);
 private readonly tenant=inject(TenantContextService);private readonly permisos=inject(PermisosRuntimeService);private readonly auth=inject(AuthService);
 private readonly http=inject(HttpClient);private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);
 private readonly reload=signal(0);readonly filas=signal<Vista[]>([]);readonly borradores=signal<Partial<Record<Proposito,Valores>>>({});
 readonly titulos=TITULOS;readonly cargando=signal(false);readonly ocupado=signal(false);
 readonly puedeVer=computed(()=>this.auth.isAuthenticated()&&(this.plataforma()?this.globalVer():!!this.tenant.contextoVerificado()&&!this.permisos.esRevisionPlataforma()&&this.permisos.puede('Configuracion','Ver')));
 readonly puedeEditar=computed(()=>this.puedeVer()&&(this.plataforma()?this.globalEditar():this.permisos.puede('Configuracion','Editar')));
 readonly hayCambios=computed(()=>this.filas().some(r=>this.sucio(r)));
 private claveContexto=computed(()=>this.puedeVer()?this.auth.generacionSesion()+':'+(this.plataforma()?'global':this.tenant.contextoVerificado()?.empresaId):null);
 private ruta():string{return API+(this.plataforma()?'/plataforma':'/empresa/'+this.tenant.contextoVerificado()?.empresaId);}
 private vigente(ctx:string|null):boolean{return !!ctx&&!this.destroy.destroyed&&ctx===this.claveContexto();}
 constructor(){effect(onCleanup=>{
  this.reload();const ctx=this.claveContexto();this.filas.set([]);this.borradores.set({});this.cargando.set(false);
  if(!ctx)return;
  this.cargando.set(true);
  const sub=this.http.get<ApiResponse<Vista[]>>(this.ruta()).pipe(takeUntilDestroyed(this.destroy)).subscribe({
   next:r=>{if(!this.vigente(ctx))return;this.cargando.set(false);if(r.success!==true||!Array.isArray(r.data)||r.data.length!==4||!r.data.every(validaVista)||new Set(r.data.map(x=>x.proposito)).size!==4){void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:'No se pudieron verificar las políticas.',tipo:'error'});return;}
    this.filas.set(r.data);this.borradores.set(Object.fromEntries(r.data.map(x=>[x.proposito,{...x.valores}])));},
   error:()=>{if(this.vigente(ctx)){this.cargando.set(false);void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:'No se pudieron consultar las políticas.',tipo:'error'});}}
  });onCleanup(()=>sub.unsubscribe());
 });}
 recargar():void{if(!this.ocupado()&&!this.hayCambios())this.reload.update(n=>n+1);}
 opciones(r:Vista):number[]{return [3,5,10].filter(n=>this.plataforma()||n<=r.limitesPlataforma.umbral);}
 validaForma(r:Vista,v:Valores):boolean{return valida(v)&&(this.plataforma()||v.umbral<=r.limitesPlataforma.umbral&&v.ventanaSegundos>=r.limitesPlataforma.ventanaSegundos&&v.bloqueoBaseSegundos>=r.limitesPlataforma.bloqueoBaseSegundos&&v.bloqueoMaximoSegundos===r.limitesPlataforma.bloqueoMaximoSegundos);}
 sucio(r:Vista):boolean{return JSON.stringify(this.borradores()[r.proposito])!==JSON.stringify(r.valores);}
 editar(p:Proposito,k:keyof Valores,v:number):void{if(!this.puedeEditar()||this.ocupado())return;const b=this.borradores()[p];if(b)this.borradores.update(all=>({...all,[p]:{...b,[k]:v}}));}
 async descartar(r:Vista):Promise<void>{
  const ctx=this.claveContexto(),forma=this.borradores()[r.proposito];if(!forma||!this.sucio(r)||!this.puedeEditar()||this.ocupado())return;
  await ejecutarConfirmacionInstitucional({ocupado:this.ocupado,autoridad:()=>this.claveContexto(),permisoVigente:()=>this.puedeEditar(),datosVigentes:()=>this.vigente(ctx)&&this.filas().includes(r)&&this.borradores()[r.proposito]===forma,
   solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Descartar cambios','Solo se descartan los cambios de esta política.')),aceptar:x=>x===true,
   ejecutar:async()=>{this.borradores.update(a=>({...a,[r.proposito]:{...r.valores}}));}});
 }
 async guardar(r:Vista,restaurar:boolean):Promise<void>{
  const ctx=this.claveContexto(),forma=this.borradores()[r.proposito];if(!forma||!this.puedeEditar()||this.ocupado()||this.cargando()||(!restaurar&&(!this.sucio(r)||!this.validaForma(r,forma)))||(restaurar&&(this.plataforma()||r.heredada||this.sucio(r))))return;
  const url=this.ruta()+'/'+r.proposito;
  const resultado=await ejecutarConfirmacionInstitucional({ocupado:this.ocupado,autoridad:()=>this.claveContexto(),permisoVigente:()=>this.puedeEditar(),datosVigentes:()=>this.vigente(ctx)&&this.filas().includes(r)&&this.borradores()[r.proposito]===forma,
   solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('guardar','Política de acceso',restaurar?'Se restaurará únicamente la política heredada.':'Se actualizará únicamente esta política.')),aceptar:x=>x===true,
   ejecutar:async()=>{const rev={revisionGlobal:r.revisionGlobal,revisionEmpresa:r.revisionEmpresa};const res=await firstValueFrom((restaurar?this.http.post<ApiResponse<Vista>>(url+'/restaurar',rev):this.http.put<ApiResponse<Vista>>(url,{...rev,valores:forma})).pipe(takeUntilDestroyed(this.destroy)));
    if(res.success===false)throw new RechazoOperacion(res.message||'La operación no se realizó.');if(res.success!==true||!validaVista(res.data)||res.data.proposito!==r.proposito)throw new Error('Resultado no confirmado');return res.data;}});
  if(!this.vigente(ctx))return;
  if(resultado.estado==='ejecutada'){const v=resultado.resultado;this.filas.update(a=>a.map(x=>x.proposito===v.proposito?v:x));this.borradores.update(a=>({...a,[v.proposito]:{...v.valores}}));void this.alerts.notificar({titulo:'Configuración guardada',mensaje:'Se actualizó únicamente esta política.',tipo:'success'});}
  else if(resultado.estado==='resultado-incierto'){const e=clasificarResultadoError(resultado.error);void this.alerts.notificar({titulo:'Operación no confirmada',mensaje:e.mensaje,tipo:'error'});if(!e.rechazado)this.reload.update(n=>n+1);}
  else if(resultado.estado==='error-confirmacion')void this.alerts.notificar({titulo:'Confirmación no abierta',mensaje:'No se enviaron cambios.',tipo:'error'});
 }
}
