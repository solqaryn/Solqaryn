import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { CatalogoGeograficoService, GeoReferenciaPlataforma, GeoFuente } from '../../services/catalogo-geografico.service';
import { MonedaEspecificacion } from '../../shared/monedas/moneda-selector.component';


type Pagina<T>={items:T[];total:number};
type ReglaGlobal={regla:MonedaEspecificacion;activa:boolean;fuenteId:number;fechaRegistroUtc:string};
type Editor={monedaId:number;fuenteId:number;simbolo:string;decimales:number};

@Component({
 standalone:true,imports:[FormsModule,MatDialogModule,MatButtonModule,MatIconModule,MatTooltipModule],
 template:`
 <h2 mat-dialog-title>Catálogo monetario ISO 4217</h2>
 <mat-dialog-content>
 <p>Administra versiones verificables de símbolo y precisión. La moneda histórica no se reetiqueta. Las unidades de más de dos decimales no se pueden seleccionar como operativas con el contrato actual.</p>
 <div class="fila"><label>Buscar moneda<input [(ngModel)]="buscar" aria-label="Buscar especificación monetaria" (keyup.enter)="cargar(1)"></label>
 <button mat-icon-button (click)="cargar(1)" [disabled]="busy()||!!editor()" aria-label="Buscar"><mat-icon>search</mat-icon></button>
 @if(puede('Crear')){<button mat-icon-button (click)="nuevo()" [disabled]="busy()||!!editor()" aria-label="Registrar versión monetaria" matTooltip="Registrar versión"><mat-icon>add</mat-icon></button>}</div>
 @if(editor();as e){<fieldset [disabled]="busy()"><legend>Registrar especificación</legend>
 <div class="fila"><label>Buscar moneda<input [(ngModel)]="buscarRef" (keyup.enter)="refs(1)"></label><button mat-icon-button (click)="refs(1)" aria-label="Buscar monedas"><mat-icon>search</mat-icon></button>
 <label>Moneda ISO<select [(ngModel)]="e.monedaId" aria-label="Moneda ISO"><option [ngValue]="0">Seleccionar</option>@for(m of monedas();track m.id){<option [ngValue]="m.id">{{m.codigo}} · {{m.nombre}}</option>}</select></label>
 <button mat-icon-button (click)="refs(paginaRef()-1)" [disabled]="paginaRef()<=1" aria-label="Monedas anteriores"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="refs(paginaRef()+1)" [disabled]="paginaRef()*25>=totalRef()" aria-label="Monedas siguientes"><mat-icon>chevron_right</mat-icon></button></div>
 <div class="fila"><label>Buscar fuente<input [(ngModel)]="buscarFuente" (keyup.enter)="fuentesPag(1)"></label><button mat-icon-button (click)="fuentesPag(1)" aria-label="Buscar fuentes"><mat-icon>search</mat-icon></button>
 <label>Fuente verificada<select [(ngModel)]="e.fuenteId" aria-label="Fuente verificada"><option [ngValue]="0">Seleccionar</option>@for(f of fuentes();track f.id){<option [ngValue]="f.id">{{f.proveedor}} · {{f.version}}</option>}</select></label>
 <button mat-icon-button (click)="fuentesPag(paginaFuente()-1)" [disabled]="paginaFuente()<=1" aria-label="Fuentes anteriores"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="fuentesPag(paginaFuente()+1)" [disabled]="paginaFuente()*25>=totalFuente()" aria-label="Fuentes siguientes"><mat-icon>chevron_right</mat-icon></button></div>
 <div class="fila"><label>Símbolo<input [(ngModel)]="e.simbolo" maxlength="12" aria-label="Símbolo"></label><label>Decimales<input type="number" min="0" max="4" step="1" [(ngModel)]="e.decimales" aria-label="Decimales"></label></div>
 <button mat-icon-button (click)="cancelar()" aria-label="Cancelar"><mat-icon>close</mat-icon></button>
 <button mat-icon-button color="primary" (click)="guardar()" [disabled]="!valido()" aria-label="Guardar especificación monetaria"><mat-icon>save</mat-icon></button>
 </fieldset>}
 @if(error()){<p role="alert">{{error()}}</p>} @if(busy()){<p role="status">Procesando…</p>}
 @for(r of reglas();track r.regla.id){<article><strong>{{r.regla.codigo}} · {{r.regla.simbolo}} · {{r.regla.decimales}} decimales · v{{r.regla.version}}</strong><span>{{r.activa?'Activa':'Inactiva'}}</span>
 @if(puede(r.activa?'Desactivar':'Activar')){<button mat-icon-button (click)="estado(r)" [disabled]="busy()||!!editor()" [attr.aria-label]="r.activa?'Desactivar regla':'Activar regla'"><mat-icon>{{r.activa?'toggle_off':'toggle_on'}}</mat-icon></button>}</article>}@empty{@if(consultaConfirmada()&&!busy()){<p>Sin especificaciones.</p>}}
 <button mat-icon-button (click)="cargar(pagina()-1)" [disabled]="pagina()<=1||busy()||!!editor()" aria-label="Anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="cargar(pagina()+1)" [disabled]="pagina()*25>=total()||busy()||!!editor()" aria-label="Siguiente"><mat-icon>chevron_right</mat-icon></button>
 </mat-dialog-content><mat-dialog-actions align="end"><button mat-icon-button (click)="cerrar()" [disabled]="busy()" aria-label="Cerrar"><mat-icon>close</mat-icon></button></mat-dialog-actions>`,
 styles:[`.fila{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin:.5rem 0}.fila label{flex:1 1 10rem;min-width:0;display:flex;flex-direction:column;gap:.25rem}input,select{min-width:0;width:100%;box-sizing:border-box;padding:.4rem;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:.25rem}option{color:CanvasText;background:Canvas}fieldset{min-width:0;border:1px solid currentColor;border-radius:.5rem}article{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;padding:.5rem;border-bottom:1px solid currentColor}strong{flex:1 1 12rem}`]
})
export class CatalogoMonedasDialogComponent implements OnInit{
 private readonly api=inject(CatalogoGeograficoService);private readonly http=inject(HttpClient);private readonly auth=inject(AuthService);private readonly tenant=inject(TenantContextService);private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);private readonly dialog=inject(MatDialogRef<CatalogoMonedasDialogComponent>);
 private readonly sesion=this.auth.generacionSesion();private readonly permisos=signal(new Set<string>());private readonly base=environment.apiUrl+'/geografia/monedas/plataforma';
 readonly consultaConfirmada=signal(false);readonly ocupado=signal(false);readonly confirmando=signal(false);readonly error=signal('');readonly editor=signal<Editor|null>(null);readonly reglas=signal<ReglaGlobal[]>([]);readonly total=signal(0);readonly pagina=signal(1);
 readonly monedas=signal<GeoReferenciaPlataforma[]>([]);readonly fuentes=signal<GeoFuente[]>([]);readonly paginaRef=signal(1);readonly totalRef=signal(0);readonly paginaFuente=signal(1);readonly totalFuente=signal(0);buscar='';buscarRef='';buscarFuente='';
 constructor(){effect(()=>{if(!this.vigente())this.dialog.close();});this.dialog.keydownEvents().pipe(takeUntilDestroyed(this.destroy)).subscribe(e=>{if(e.key==='Escape'){e.preventDefault();void this.cerrar();}});}
 ngOnInit(){void this.cargar(1);}
 busy(){return this.ocupado()||this.confirmando();}
 vigente(){return !this.destroy.destroyed&&this.auth.isAuthenticated()&&this.auth.generacionSesion()===this.sesion&&this.auth.sesionPlataforma()&&!this.tenant.contextoVerificado();}
 puede(p:string){return this.vigente()&&this.permisos().has('ConfiguracionPlataforma:'+p);}
 private async leer<T>(r:Observable<ApiResponse<T>>):Promise<T>{const a=await firstValueFrom(r.pipe(takeUntilDestroyed(this.destroy)));if(!a.success||a.data==null||!this.vigente())throw Error();return a.data;}
 private params(b:string,p:number){return new HttpParams().set('buscar',b.trim()).set('pagina',p).set('tamano',25);}
 async cargar(p:number){if(this.busy()||this.editor()||!this.vigente())return;this.ocupado.set(true);this.consultaConfirmada.set(false);this.reglas.set([]);this.total.set(0);this.error.set('');try{this.permisos.set(new Set(await this.leer(this.auth.capacidadesPlataforma())));if(!this.puede('Ver'))throw Error();const r=await this.leer(this.http.get<ApiResponse<Pagina<ReglaGlobal>>>(this.base,{params:this.params(this.buscar,p)}));this.reglas.set(r.items);this.total.set(r.total);this.pagina.set(p);this.consultaConfirmada.set(true);}catch{this.error.set('No se pudo consultar el catálogo.');}finally{this.ocupado.set(false);}}
 async refs(p:number){if(this.busy()||!this.editor()||!this.puede('Crear'))return;this.ocupado.set(true);try{const r=await this.leer(this.api.referencias('Moneda',this.buscarRef,p,true));this.monedas.set(r.items);this.totalRef.set(r.total);this.paginaRef.set(p);}catch{this.error.set('No se pudieron consultar monedas.');}finally{this.ocupado.set(false);}}
 async fuentesPag(p:number){if(this.busy()||!this.editor()||!this.puede('Crear'))return;this.ocupado.set(true);try{const r=await this.leer(this.api.fuentes(this.buscarFuente,p));this.fuentes.set(r.items);this.totalFuente.set(r.total);this.paginaFuente.set(p);}catch{this.error.set('No se pudieron consultar fuentes.');}finally{this.ocupado.set(false);}}
 async nuevo(){if(this.busy()||!this.puede('Crear')||this.editor())return;this.editor.set({monedaId:0,fuenteId:0,simbolo:'',decimales:2});await this.refs(1);await this.fuentesPag(1);}
 valido(){const e=this.editor();return !!e&&e.monedaId>0&&e.fuenteId>0&&!!e.simbolo.trim()&&e.simbolo.length<=12&&Number.isInteger(e.decimales)&&e.decimales>=0&&e.decimales<=4;}
 async cancelar(){if(this.busy()||!this.editor())return;this.confirmando.set(true);try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Catálogo monetario','Se descartará el borrador.'))&&this.vigente())this.editor.set(null);}finally{this.confirmando.set(false);}}
 async cerrar(){if(this.busy())return;if(this.editor()){await this.cancelar();if(this.editor())return;}this.dialog.close();}
 async guardar(){const e=this.editor();if(this.busy()||!e||!this.valido())return;const firma=JSON.stringify(e);const dto={...e,simbolo:e.simbolo.trim()};await this.mutar('Crear','crear',()=>this.editor()===e&&JSON.stringify(e)===firma,()=>this.leer(this.http.post<ApiResponse<unknown>>(this.base,dto)));}
 async estado(r:ReglaGlobal){await this.mutar(r.activa?'Desactivar':'Activar',r.activa?'desactivar':'activar',()=>this.reglas().includes(r),()=>this.leer(this.http.patch<ApiResponse<unknown>>(this.base+'/'+r.regla.id+'/'+(r.activa?'desactivar':'activar'),{revision:r.regla.revision})));}
 private async mutar(p:string,a:'crear'|'activar'|'desactivar',datos:()=>boolean,accion:()=>Promise<unknown>){if(!this.puede(p)||this.busy())return;let ok=false;await ejecutarConfirmacionInstitucional({ocupado:this.confirmando,autoridad:()=>this.vigente()?this.sesion:null,permisoVigente:()=>this.puede(p)&&!this.ocupado(),datosVigentes:datos,solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(a,'Catálogo monetario','Confirma la operación; el historial se conserva.')),aceptar:v=>v===true,ejecutar:async()=>{this.ocupado.set(true);try{await accion();ok=true;this.editor.set(null);}catch{this.error.set('No se confirmó la operación. Consulta el catálogo antes de reintentar.');}finally{this.ocupado.set(false);}}});if(ok&&this.vigente()){await this.alerts.notificar({titulo:'Catálogo actualizado',mensaje:'Operación confirmada.',tipo:'success'});await this.cargar(this.pagina());}}
}
