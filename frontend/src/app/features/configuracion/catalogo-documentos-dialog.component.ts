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
import { CatalogoGeograficoService, GeoPais, GeoFuente } from '../../services/catalogo-geografico.service';
import { TipoDocumentoPais, ReglaDocumentoPais } from '../../shared/documentos/documento-reglas';

type Pagina<T>={items:T[];total:number};
type ReglaGlobal={regla:ReglaDocumentoPais;activa:boolean;fuenteId:number;fechaRegistroUtc:string};
type Editor={modo:'tipo'|'regla';paisId:number;tipoDocumentoId:number;fuenteId:number;codigo:string;nombre:string;fiscal:boolean;personal:boolean;mascaraCanonica:string;separadores:string;longitudMin:number;longitudMax:number;algoritmoChecksum:string|null;obligatorioEnTramiteFiscal:boolean};

@Component({selector:'app-catalogo-documentos-dialog',standalone:true,
 imports:[FormsModule,MatDialogModule,MatButtonModule,MatIconModule,MatTooltipModule],
 template:`
 <h2 mat-dialog-title>Documentos por país</h2><mat-dialog-content>
 <p>Registra tipos y versiones con fuente comprobada. Validar formato no acredita titularidad.</p>
 <div class="fila"><label>Buscar país o tipo<input [(ngModel)]="buscar" maxlength="100"></label>
 <button mat-icon-button (click)="cargar(1)" [disabled]="busy()||!!editor()" aria-label="Buscar reglas" matTooltip="Buscar"><mat-icon>search</mat-icon></button>
 @if(puede('Crear')){<button mat-icon-button (click)="nuevo('tipo')" [disabled]="busy()||!!editor()" aria-label="Registrar tipo" matTooltip="Registrar tipo"><mat-icon>add</mat-icon></button><button mat-icon-button (click)="nuevo('regla')" [disabled]="busy()||!!editor()" aria-label="Registrar versión de regla" matTooltip="Registrar versión"><mat-icon>post_add</mat-icon></button>}
 </div>
 @if(editor();as e){<fieldset [disabled]="busy()"><legend>{{e.modo==='tipo'?'Nuevo tipo documental':'Nueva regla versionada'}}</legend>
 <div class="fila">
 @if(e.modo==='tipo'){
 <label>Buscar país<input [(ngModel)]="buscarRef"></label><button mat-icon-button (click)="refs(1)" aria-label="Buscar país"><mat-icon>search</mat-icon></button>
 <label>País emisor<select [(ngModel)]="e.paisId"><option [ngValue]="0">Seleccionar</option>@for(p of paises();track p.id){<option [ngValue]="p.id">{{p.nombre}}</option>}</select></label>
 } @else {
 <label>Buscar tipo<input [(ngModel)]="buscarRef"></label><button mat-icon-button (click)="refs(1)" aria-label="Buscar tipo"><mat-icon>search</mat-icon></button>
 <label>Tipo documental<select [(ngModel)]="e.tipoDocumentoId"><option [ngValue]="0">Seleccionar</option>@for(t of tipos();track t.id){<option [ngValue]="t.id">{{t.pais}} · {{t.nombre}}</option>}</select></label>
 }
 <button mat-icon-button (click)="refs(paginaRef()-1)" [disabled]="paginaRef()<=1" aria-label="Referencias anteriores"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="refs(paginaRef()+1)" [disabled]="paginaRef()*25>=totalRef()" aria-label="Referencias siguientes"><mat-icon>chevron_right</mat-icon></button>
 </div>
 <div class="fila"><label>Buscar fuente<input [(ngModel)]="buscarFuente"></label><button mat-icon-button (click)="fuentesPag(1)" aria-label="Buscar fuente"><mat-icon>search</mat-icon></button>
 <label>Fuente verificada<select [(ngModel)]="e.fuenteId"><option [ngValue]="0">Seleccionar</option>@for(f of fuentes();track f.id){<option [ngValue]="f.id">{{f.proveedor}} · {{f.version}}</option>}</select></label>
 <button mat-icon-button (click)="fuentesPag(paginaFuente()-1)" [disabled]="paginaFuente()<=1" aria-label="Fuentes anteriores"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="fuentesPag(paginaFuente()+1)" [disabled]="paginaFuente()*25>=totalFuente()" aria-label="Fuentes siguientes"><mat-icon>chevron_right</mat-icon></button></div>
 @if(e.modo==='tipo'){<div class="fila"><label>Código<input [(ngModel)]="e.codigo" maxlength="32"></label><label>Nombre<input [(ngModel)]="e.nombre" maxlength="150"></label><label>Fiscal<input type="checkbox" [(ngModel)]="e.fiscal"></label><label>Personal<input type="checkbox" [(ngModel)]="e.personal"></label></div>}
 @else {<div class="fila"><label>Máscara A/N/X (opcional)<input [(ngModel)]="e.mascaraCanonica" maxlength="50"></label><label>Separadores permitidos<input [(ngModel)]="e.separadores" maxlength="3"></label><label>Longitud mínima<input type="number" min="1" max="50" [(ngModel)]="e.longitudMin"></label><label>Longitud máxima<input type="number" min="1" max="50" [(ngModel)]="e.longitudMax"></label><label>Checksum<select [(ngModel)]="e.algoritmoChecksum"><option [ngValue]="null">Sin checksum verificado</option><option value="LUHN_DECIMAL">Luhn decimal</option></select></label><label>Obligatorio si procede trámite fiscal<input type="checkbox" [(ngModel)]="e.obligatorioEnTramiteFiscal"></label></div>}
 <button mat-icon-button (click)="cancelar()" aria-label="Cancelar"><mat-icon>close</mat-icon></button>
 <button mat-icon-button color="primary" (click)="guardar()" [disabled]="!valido()" aria-label="Guardar documento de catálogo"><mat-icon>save</mat-icon></button>
 </fieldset>}
 @if(error()){<p role="alert">{{error()}}</p>} @if(busy()){<p role="status">Procesando…</p>}
 @for(r of reglas();track r.regla.reglaId){<article><strong>{{r.regla.tipo.pais}} · {{r.regla.tipo.nombre}} · v{{r.regla.version}}</strong><span>{{r.activa?'Activa':'Inactiva'}}</span>
 @if(puede(r.activa?'Desactivar':'Activar')){<button mat-icon-button (click)="estado(r)" [disabled]="busy()||!!editor()" [attr.aria-label]="r.activa?'Desactivar regla':'Activar regla'"><mat-icon>{{r.activa?'toggle_off':'toggle_on'}}</mat-icon></button>}</article>}@empty{@if(consultaConfirmada()&&!busy()){<p>Sin reglas para estos filtros.</p>}}
 <button mat-icon-button (click)="cargar(pagina()-1)" [disabled]="pagina()<=1||busy()||!!editor()" aria-label="Anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="cargar(pagina()+1)" [disabled]="pagina()*25>=total()||busy()||!!editor()" aria-label="Siguiente"><mat-icon>chevron_right</mat-icon></button>
 </mat-dialog-content><mat-dialog-actions align="end"><button mat-icon-button (click)="cerrar()" [disabled]="busy()" aria-label="Cerrar"><mat-icon>close</mat-icon></button></mat-dialog-actions>`,
 styles:[`.fila{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin:.5rem 0}.fila label{flex:1 1 9rem;min-width:0;display:flex;flex-direction:column;gap:.25rem}input,select{min-width:0;width:100%;box-sizing:border-box;padding:.4rem;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:.25rem}input[type=checkbox]{width:auto}option{color:CanvasText;background:Canvas}fieldset{min-width:0;border:1px solid currentColor;border-radius:.5rem}article{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;padding:.5rem;border-bottom:1px solid currentColor}strong{flex:1 1 12rem}`]
})
export class CatalogoDocumentosDialogComponent implements OnInit{
 private readonly api=inject(CatalogoGeograficoService);private readonly http=inject(HttpClient);private readonly auth=inject(AuthService);private readonly tenant=inject(TenantContextService);private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);private readonly dialog=inject(MatDialogRef<CatalogoDocumentosDialogComponent>);
 private readonly sesion=this.auth.generacionSesion();private readonly permisos=signal(new Set<string>());private readonly base=environment.apiUrl+'/geografia/documentos/plataforma';
 readonly consultaConfirmada=signal(false);readonly ocupado=signal(false);readonly confirmando=signal(false);readonly error=signal('');readonly editor=signal<Editor|null>(null);readonly reglas=signal<ReglaGlobal[]>([]);readonly total=signal(0);readonly pagina=signal(1);
 readonly tipos=signal<TipoDocumentoPais[]>([]);readonly paises=signal<GeoPais[]>([]);readonly fuentes=signal<GeoFuente[]>([]);readonly paginaRef=signal(1);readonly totalRef=signal(0);readonly paginaFuente=signal(1);readonly totalFuente=signal(0);buscar='';buscarRef='';buscarFuente='';
 constructor(){effect(()=>{if(!this.vigente())this.dialog.close();});this.dialog.keydownEvents().pipe(takeUntilDestroyed(this.destroy)).subscribe(e=>{if(e.key==='Escape'){e.preventDefault();void this.cerrar();}});}
 ngOnInit(){void this.cargar(1);}
 busy(){return this.ocupado()||this.confirmando();}
 vigente(){return !this.destroy.destroyed&&this.auth.isAuthenticated()&&this.auth.generacionSesion()===this.sesion&&this.auth.sesionPlataforma()&&!this.tenant.contextoVerificado();}
 puede(p:string){return this.vigente()&&this.permisos().has('ConfiguracionPlataforma:'+p);}
 private async leer<T>(r:Observable<ApiResponse<T>>):Promise<T>{const a=await firstValueFrom(r.pipe(takeUntilDestroyed(this.destroy)));if(!a.success||a.data==null||!this.vigente())throw Error();return a.data;}
 private params(b:string,p:number){return new HttpParams().set('buscar',b.trim()).set('pagina',p).set('tamano',25);}
 async cargar(p:number){if(this.busy()||this.editor()||!this.vigente())return;this.ocupado.set(true);this.consultaConfirmada.set(false);this.reglas.set([]);this.total.set(0);this.error.set('');try{this.permisos.set(new Set(await this.leer(this.auth.capacidadesPlataforma())));if(!this.puede('Ver'))throw Error();const r=await this.leer(this.http.get<ApiResponse<Pagina<ReglaGlobal>>>(this.base,{params:this.params(this.buscar,p)}));this.reglas.set(r.items);this.total.set(r.total);this.pagina.set(p);this.consultaConfirmada.set(true);}catch{this.error.set('No se pudo consultar el catálogo.');}finally{this.ocupado.set(false);}}
 async refs(p:number){const e=this.editor();if(this.busy()||!e||!this.puede('Crear'))return;this.ocupado.set(true);try{if(e.modo==='tipo'){const r=await this.leer(this.api.paisesPlataforma(this.buscarRef,p,true));this.paises.set(r.items.map(x=>x.pais));this.totalRef.set(r.total);}else{const r=await this.leer(this.http.get<ApiResponse<Pagina<TipoDocumentoPais>>>(this.base+'/tipos',{params:this.params(this.buscarRef,p)}));this.tipos.set(r.items);this.totalRef.set(r.total);}this.paginaRef.set(p);}catch{this.error.set('No se pudo consultar referencias.');}finally{this.ocupado.set(false);}}
 async fuentesPag(p:number){if(this.busy()||!this.editor()||!this.puede('Crear'))return;this.ocupado.set(true);try{const r=await this.leer(this.api.fuentes(this.buscarFuente,p));this.fuentes.set(r.items);this.totalFuente.set(r.total);this.paginaFuente.set(p);}catch{this.error.set('No se pudieron consultar fuentes.');}finally{this.ocupado.set(false);}}
 async nuevo(modo:'tipo'|'regla'){if(this.busy()||!this.puede('Crear')||this.editor())return;this.editor.set({modo,paisId:0,tipoDocumentoId:0,fuenteId:0,codigo:'',nombre:'',fiscal:false,personal:false,mascaraCanonica:'',separadores:'',longitudMin:1,longitudMax:50,algoritmoChecksum:null,obligatorioEnTramiteFiscal:false});await this.refs(1);await this.fuentesPag(1);}
 valido(){const e=this.editor();return !!e&&e.fuenteId>0&&(e.modo==='tipo'?e.paisId>0&&/^[A-Z0-9][A-Z0-9_-]{0,31}$/i.test(e.codigo)&&!!e.nombre.trim()&&(e.fiscal||e.personal):e.tipoDocumentoId>0&&Number.isInteger(e.longitudMin)&&Number.isInteger(e.longitudMax)&&e.longitudMin>0&&e.longitudMax>=e.longitudMin&&e.longitudMax<=50&&/^[ANX]*$/.test(e.mascaraCanonica)&&(!e.mascaraCanonica||e.longitudMin===e.mascaraCanonica.length&&e.longitudMax===e.mascaraCanonica.length)&&/^[ .-]*$/.test(e.separadores));}
 async cancelar(){if(this.busy()||!this.editor())return;this.confirmando.set(true);try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Catálogo documental','Se descartará el borrador.'))&&this.vigente())this.editor.set(null);}finally{this.confirmando.set(false);}}
 async cerrar(){if(this.busy())return;if(this.editor()){await this.cancelar();if(this.editor())return;}this.dialog.close();}
 async guardar(){const e=this.editor();if(this.busy()||!e||!this.valido())return;const firma=JSON.stringify(e);const dto=e.modo==='tipo'?{paisId:e.paisId,codigo:e.codigo,nombre:e.nombre,fiscal:e.fiscal,personal:e.personal,fuenteId:e.fuenteId}:{tipoDocumentoId:e.tipoDocumentoId,fuenteId:e.fuenteId,mascaraCanonica:e.mascaraCanonica,separadores:e.separadores,longitudMin:e.longitudMin,longitudMax:e.longitudMax,algoritmoChecksum:e.algoritmoChecksum,obligatorioEnTramiteFiscal:e.obligatorioEnTramiteFiscal};await this.mutar('Crear','crear',()=>this.editor()===e&&JSON.stringify(e)===firma,()=>this.leer(this.http.post<ApiResponse<unknown>>(this.base+(e.modo==='tipo'?'/tipos':'/reglas'),dto)));}
 async estado(r:ReglaGlobal){await this.mutar(r.activa?'Desactivar':'Activar',r.activa?'desactivar':'activar',()=>this.reglas().includes(r),()=>this.leer(this.http.patch<ApiResponse<unknown>>(this.base+'/reglas/'+r.regla.reglaId+'/'+(r.activa?'desactivar':'activar'),{revision:r.regla.revision})));}
 private async mutar(p:string,a:'crear'|'activar'|'desactivar',datos:()=>boolean,accion:()=>Promise<unknown>){if(!this.puede(p)||this.busy())return;let ok=false;await ejecutarConfirmacionInstitucional({ocupado:this.confirmando,autoridad:()=>this.vigente()?this.sesion:null,permisoVigente:()=>this.puede(p)&&!this.ocupado(),datosVigentes:datos,solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(a,'Catálogo documental','Confirma la operación; el historial se conserva.')),aceptar:v=>v===true,ejecutar:async()=>{this.ocupado.set(true);try{await accion();ok=true;this.editor.set(null);}catch{this.error.set('No se confirmó la operación. Consulta el catálogo antes de reintentar.');}finally{this.ocupado.set(false);}}});if(ok&&this.vigente()){await this.alerts.notificar({titulo:'Catálogo actualizado',mensaje:'Operación confirmada.',tipo:'success'});await this.cargar(this.pagina());}}
}
