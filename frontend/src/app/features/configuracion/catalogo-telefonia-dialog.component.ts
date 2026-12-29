import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiResponse } from '../../core/models/api-response.model';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { CatalogoGeograficoService, GeoPais, GeoFuente, ReglaTelefonicaGlobal, ReglaTelefonicaGuardar } from '../../services/catalogo-geografico.service';

@Component({
 selector:'app-catalogo-telefonia-dialog',standalone:true,
 imports:[FormsModule,MatDialogModule,MatButtonModule,MatIconModule,MatTooltipModule],
 template:`
 <h2 mat-dialog-title>Reglas telefónicas internacionales</h2>
 <mat-dialog-content>
 <p>Las reglas son independientes por país y prefijo; las versiones históricas no se modifican. Registra fuentes verificadas en el catálogo geográfico.</p>
 <div class="fila"><label>Buscar país o prefijo <input [(ngModel)]="buscar" maxlength="100"></label>
 <button mat-icon-button type="button" [disabled]="ocupadoUI()" (click)="cargar(1)" aria-label="Buscar" matTooltip="Buscar"><mat-icon>search</mat-icon></button>
 @if(puede('Crear')){<button mat-icon-button type="button" [disabled]="ocupadoUI()" (click)="nuevo()" aria-label="Registrar regla" matTooltip="Registrar regla"><mat-icon>add</mat-icon></button>}
 </div>
 @if(editor()){
 <fieldset><legend>Nueva versión de regla telefónica</legend>
 <div class="fila">
 <label>Buscar país <input [(ngModel)]="buscarPais" maxlength="100"></label><button mat-icon-button (click)="consultarPaises(1)" [disabled]="ocupadoUI()" aria-label="Buscar país" matTooltip="Buscar país"><mat-icon>search</mat-icon></button>
 <label>País <select [ngModel]="editor()?.paisId" (ngModelChange)="elegirPais($event)" [disabled]="ocupadoUI()"><option [ngValue]="0">Seleccionar</option>@for(p of paises();track p.id){<option [ngValue]="p.id">{{p.nombre}} ({{p.isoAlfa2}})</option>}</select></label>
 <button mat-icon-button [disabled]="paginaPais()<=1||ocupadoUI()" (click)="consultarPaises(paginaPais()-1)" aria-label="Países anteriores"><mat-icon>chevron_left</mat-icon></button>
 <button mat-icon-button [disabled]="paginaPais()*25>=totalPaises()||ocupadoUI()" (click)="consultarPaises(paginaPais()+1)" aria-label="Países siguientes"><mat-icon>chevron_right</mat-icon></button>
 <label>Prefijo <select [(ngModel)]="editor()!.prefijoId" [disabled]="ocupadoUI()"><option [ngValue]="0">Seleccionar</option>@for(p of paisElegido()?.prefijos??[];track p.id){<option [ngValue]="p.id">+{{p.codigo}}</option>}</select></label>
 </div>
 <div class="fila">
 <label>Buscar fuente <input [(ngModel)]="buscarFuente" maxlength="100"></label><button mat-icon-button (click)="consultarFuentes(1)" [disabled]="ocupadoUI()" aria-label="Buscar fuente"><mat-icon>search</mat-icon></button>
 <label>Fuente <select [(ngModel)]="editor()!.fuenteId" [disabled]="ocupadoUI()"><option [ngValue]="0">Seleccionar</option>@for(f of fuentes();track f.id){<option [ngValue]="f.id">{{f.proveedor}} · {{f.version}}</option>}</select></label>
 <button mat-icon-button [disabled]="paginaFuente()<=1||ocupadoUI()" (click)="consultarFuentes(paginaFuente()-1)" aria-label="Fuentes anteriores"><mat-icon>chevron_left</mat-icon></button>
 <button mat-icon-button [disabled]="paginaFuente()*25>=totalFuentes()||ocupadoUI()" (click)="consultarFuentes(paginaFuente()+1)" aria-label="Fuentes siguientes"><mat-icon>chevron_right</mat-icon></button>
 </div>
 @for(r of editor()!.rangos;track $index){
 <div class="fila"><label>Inicio nacional <input [(ngModel)]="r.prefijoNacional" maxlength="14"></label><label>Mínimo <input type="number" min="1" max="14" [(ngModel)]="r.longitudMin"></label><label>Máximo <input type="number" min="1" max="14" [(ngModel)]="r.longitudMax"></label><label>Troncal (opcional) <input [(ngModel)]="r.troncal" maxlength="6"></label><button mat-icon-button (click)="quitar($index)" [disabled]="ocupadoUI()||editor()!.rangos.length<=1" aria-label="Quitar rango"><mat-icon>delete_outline</mat-icon></button></div>}
 <div class="fila"><button mat-icon-button (click)="agregar()" [disabled]="ocupadoUI()||editor()!.rangos.length>=100" aria-label="Añadir rango"><mat-icon>add</mat-icon></button>
 <button mat-icon-button (click)="cancelar()" [disabled]="ocupadoUI()" aria-label="Cancelar"><mat-icon>close</mat-icon></button>
 <button mat-icon-button color="primary" (click)="guardar()" [disabled]="ocupadoUI()||!puede('Crear')||!valido()" aria-label="Guardar regla"><mat-icon>save</mat-icon></button></div>
 </fieldset>}
 @if(error()){<p role="alert">{{error()}}</p>} @if(ocupadoUI()){<p role="status">Procesando…</p>}
 <div class="lista">@for(e of reglas();track e.regla.id){
 <article><strong>{{e.regla.pais}} +{{e.regla.prefijo}} · v{{e.regla.version}}</strong> <span>{{e.activa?'Activa':'Inactiva'}}</span>
 <span>{{e.regla.rangos.length}} rangos</span>
 @if(puede(e.activa?'Desactivar':'Activar')){<button mat-icon-button [disabled]="ocupadoUI()||!!editor()" (click)="estado(e)" [attr.aria-label]="e.activa?'Desactivar regla':'Activar regla'"><mat-icon>{{e.activa?'toggle_off':'toggle_on'}}</mat-icon></button>}
 </article>}@empty{@if(consultaConfirmada()&&!ocupadoUI()){<p>No hay reglas con estos filtros.</p>}}</div>
 <div class="fila"><button mat-icon-button [disabled]="pagina()<=1||ocupadoUI()||!!editor()" (click)="cargar(pagina()-1)" aria-label="Anterior"><mat-icon>chevron_left</mat-icon></button><span>{{pagina()}}</span><button mat-icon-button [disabled]="pagina()*25>=total()||ocupadoUI()||!!editor()" (click)="cargar(pagina()+1)" aria-label="Siguiente"><mat-icon>chevron_right</mat-icon></button></div>
 </mat-dialog-content><mat-dialog-actions align="end"><button mat-icon-button [disabled]="ocupadoUI()" (click)="cerrar()" aria-label="Cerrar"><mat-icon>close</mat-icon></button></mat-dialog-actions>`,
 styles:[`.fila{display:flex;gap:.5rem;align-items:end;flex-wrap:wrap;margin:.4rem 0}.fila label{flex:1 1 8rem;min-width:0;display:flex;flex-direction:column;gap:.3rem}input,select{width:100%;min-width:0;box-sizing:border-box;padding:.4rem;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:.25rem}option{color:CanvasText;background:Canvas}fieldset{min-width:0;border:1px solid currentColor;border-radius:.5rem}.lista article{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;border-bottom:1px solid var(--color-borde);padding:.4rem}strong{flex:1 1 12rem}`]
})
export class CatalogoTelefoniaDialogComponent implements OnInit {
 private readonly api=inject(CatalogoGeograficoService);private readonly auth=inject(AuthService);private readonly tenant=inject(TenantContextService);
 private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);private readonly dialog=inject(MatDialogRef<CatalogoTelefoniaDialogComponent>);
 private readonly sesion=this.auth.generacionSesion();private readonly permisos=signal(new Set<string>());
 readonly consultaConfirmada=signal(false);readonly ocupado=signal(false);readonly confirmando=signal(false);readonly error=signal('');readonly reglas=signal<ReglaTelefonicaGlobal[]>([]);readonly total=signal(0);readonly pagina=signal(1);
 readonly paises=signal<GeoPais[]>([]);readonly paginaPais=signal(1);readonly totalPaises=signal(0);readonly paisElegido=signal<GeoPais|null>(null);
 readonly fuentes=signal<GeoFuente[]>([]);readonly paginaFuente=signal(1);readonly totalFuentes=signal(0);
 readonly editor=signal<ReglaTelefonicaGuardar|null>(null);buscar='';buscarPais='';buscarFuente='';
 constructor(){effect(()=>{if(!this.vigente())this.dialog.close();});this.dialog.keydownEvents().pipe(takeUntilDestroyed(this.destroy)).subscribe(e=>{if(e.key==='Escape'){e.preventDefault();void this.cerrar();}});}
 ocupadoUI(){return this.ocupado()||this.confirmando();}
 ngOnInit(){void this.cargar(1);}
 vigente(){return !this.destroy.destroyed&&this.auth.isAuthenticated()&&this.auth.generacionSesion()===this.sesion&&this.auth.sesionPlataforma()&&!this.tenant.contextoVerificado();}
 puede(p:string){return this.vigente()&&this.permisos().has('ConfiguracionPlataforma:'+p);}
 private async leer<T>(r:Observable<ApiResponse<T>>):Promise<T>{const a=await firstValueFrom(r.pipe(takeUntilDestroyed(this.destroy)));if(!a.success||a.data==null||!this.vigente())throw Error();return a.data;}
 async cargar(p:number){if(this.ocupadoUI()||this.editor()||!this.vigente())return;this.ocupado.set(true);this.consultaConfirmada.set(false);this.reglas.set([]);this.total.set(0);this.error.set('');try{this.permisos.set(new Set(await this.leer(this.auth.capacidadesPlataforma())));if(!this.puede('Ver'))throw Error();const r=await this.leer(this.api.telefoniaGlobal(this.buscar,p));this.reglas.set(r.items);this.total.set(r.total);this.pagina.set(p);this.consultaConfirmada.set(true);}catch{if(this.vigente())this.error.set('No se pudo consultar el catálogo.');}finally{this.ocupado.set(false);}}
 async consultarPaises(p:number){if(!this.puede('Crear')||this.ocupadoUI())return;this.ocupado.set(true);try{const r=await this.leer(this.api.paisesPlataforma(this.buscarPais,p,true));this.paises.set(r.items.map(x=>x.pais));this.totalPaises.set(r.total);this.paginaPais.set(p);}catch{this.error.set('No se pudieron consultar países.');}finally{this.ocupado.set(false);}}
 async consultarFuentes(p:number){if(!this.puede('Crear')||this.ocupadoUI())return;this.ocupado.set(true);try{const r=await this.leer(this.api.fuentes(this.buscarFuente,p));this.fuentes.set(r.items);this.totalFuentes.set(r.total);this.paginaFuente.set(p);}catch{this.error.set('No se pudieron consultar fuentes.');}finally{this.ocupado.set(false);}}
 elegirPais(id:number){const e=this.editor();if(!e)return;e.paisId=id;e.prefijoId=0;this.paisElegido.set(this.paises().find(p=>p.id===id)??null);}
 async nuevo(){if(!this.puede('Crear')||this.ocupadoUI()||this.editor())return;this.editor.set({paisId:0,prefijoId:0,fuenteId:0,rangos:[{prefijoNacional:'',longitudMin:1,longitudMax:14,troncal:null}]});this.paisElegido.set(null);await this.consultarPaises(1);await this.consultarFuentes(1);}
 agregar(){this.editor()?.rangos.push({prefijoNacional:'',longitudMin:1,longitudMax:14,troncal:null});}
 quitar(i:number){if((this.editor()?.rangos.length??0)>1)this.editor()?.rangos.splice(i,1);}
 valido(){const e=this.editor();return !!e&&e.paisId>0&&e.prefijoId>0&&e.fuenteId>0&&e.rangos.length>0&&e.rangos.every(r=>typeof r.prefijoNacional==='string'&&/^[0-9]*$/.test(r.prefijoNacional)&&Number.isInteger(r.longitudMin)&&Number.isInteger(r.longitudMax)&&r.longitudMin>=1&&r.longitudMax>=r.longitudMin&&r.longitudMax<=14&&(!r.troncal||/^[0-9]+$/.test(r.troncal)));}
 async cancelar(){if(this.ocupadoUI()||!this.editor())return;this.confirmando.set(true);try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Regla telefónica','Se descartará el borrador.'))&&this.vigente())this.editor.set(null);}finally{this.confirmando.set(false);}}
 async cerrar(){if(this.ocupadoUI())return;if(this.editor()){await this.cancelar();if(this.editor())return;}this.dialog.close();}
 async guardar(){const e=this.editor();if(this.ocupadoUI()||!e||!this.valido())return;const dto=structuredClone(e);const firma=JSON.stringify(e);await this.mutar('Crear','crear','Registrar una nueva versión, sin activar automáticamente.',()=>this.editor()===e&&JSON.stringify(e)===firma,()=>this.leer(this.api.registrarTelefonia(dto)));}
 async estado(e:ReglaTelefonicaGlobal){const p=e.activa?'Desactivar':'Activar';await this.mutar(p,e.activa?'desactivar':'activar','Cambiar el estado de la regla vigente; no modifica teléfonos históricos.',()=>this.reglas().includes(e),()=>this.leer(this.api.estadoTelefonia(e.regla.id,!e.activa,e.regla.revision)));}
 private async mutar(p:string,a:'crear'|'activar'|'desactivar',mensaje:string,datos:()=>boolean,accion:()=>Promise<ReglaTelefonicaGlobal>){if(!this.puede(p)||this.ocupadoUI())return;let ok=false;await ejecutarConfirmacionInstitucional({ocupado:this.confirmando,autoridad:()=>this.vigente()?this.sesion:null,permisoVigente:()=>this.puede(p)&&!this.ocupado(),datosVigentes:datos,solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(a,'Reglas telefónicas',mensaje)),aceptar:v=>v===true,ejecutar:async()=>{this.ocupado.set(true);try{await accion();ok=true;this.editor.set(null);}catch{this.error.set('No se confirmó la operación. Consulta el catálogo antes de reintentar.');}finally{this.ocupado.set(false);}}});if(ok&&this.vigente()){await this.alerts.notificar({titulo:'Regla actualizada',mensaje:'Operación confirmada.',tipo:'success'});await this.cargar(this.pagina());}}
}
