import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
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
import { CatalogoGeograficoService, GeoFuente } from '../../services/catalogo-geografico.service';
import { MonedaEspecificacion } from '../../shared/monedas/moneda-selector.component';
import { CotizacionTipoCambio, TipoCambioReferencia, TipoCambioRegistro, TipoCambioService, decimalFxValido } from '../../services/tipo-cambio.service';

type Unidad={especificacionId:number;codigo:string;nombre:string;decimales:number};
type Editor={origen:number;destino:number;fuente:number;tasa:string;desde:string;hasta:string};
type Pagina<T>={items:T[];total:number};

@Component({
 standalone:true,imports:[FormsModule,MatDialogModule,MatButtonModule,MatIconModule,MatTooltipModule],
 template:`
 <h2 mat-dialog-title>{{plataforma?'Tipos de cambio de plataforma':'Cotización monetaria'}}</h2>
 <mat-dialog-content>
 <p>{{plataforma?'Tasas con origen, destino, fuente y vigencia UTC. Sólo una versión publicada por dirección.':'Consulta en la moneda base de tu empresa. No realiza cobros, pagos, transferencias ni asientos.'}}</p>
 @if(plataforma){
 <div class="fila">@if(puede('Crear')){<button mat-icon-button (click)="nuevo()" [disabled]="busy()||!!editor()" aria-label="Registrar tipo de cambio" matTooltip="Registrar tipo de cambio"><mat-icon>add</mat-icon></button>}
 <button mat-icon-button (click)="cargar(1)" [disabled]="busy()||!!editor()" aria-label="Actualizar tasas" matTooltip="Actualizar"><mat-icon>refresh</mat-icon></button></div>
 @if(editor();as e){<fieldset [disabled]="busy()"><legend>Nueva versión</legend>
 <div class="fila"><label>Buscar origen<input [(ngModel)]="buscarOrigen" (keyup.enter)="unidades(true,1)"></label><button mat-icon-button (click)="unidades(true,1)" aria-label="Buscar origen"><mat-icon>search</mat-icon></button>
 <label>Moneda origen<select [(ngModel)]="e.origen" aria-label="Moneda origen"><option [ngValue]="0">Seleccionar</option>@for(u of origenes();track u.especificacionId){<option [ngValue]="u.especificacionId">{{u.codigo}} · {{u.nombre}}</option>}</select></label>
 <button mat-icon-button (click)="unidades(true,pagOrigen()-1)" [disabled]="pagOrigen()<=1" aria-label="Origen anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="unidades(true,pagOrigen()+1)" [disabled]="pagOrigen()*25>=totOrigen()" aria-label="Origen siguiente"><mat-icon>chevron_right</mat-icon></button></div>
 <div class="fila"><label>Buscar destino<input [(ngModel)]="buscarDestino" (keyup.enter)="unidades(false,1)"></label><button mat-icon-button (click)="unidades(false,1)" aria-label="Buscar destino"><mat-icon>search</mat-icon></button>
 <label>Moneda destino<select [(ngModel)]="e.destino" aria-label="Moneda destino"><option [ngValue]="0">Seleccionar</option>@for(u of destinos();track u.especificacionId){<option [ngValue]="u.especificacionId" [disabled]="u.especificacionId===e.origen">{{u.codigo}} · {{u.nombre}}</option>}</select></label>
 <button mat-icon-button (click)="unidades(false,pagDestino()-1)" [disabled]="pagDestino()<=1" aria-label="Destino anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="unidades(false,pagDestino()+1)" [disabled]="pagDestino()*25>=totDestino()" aria-label="Destino siguiente"><mat-icon>chevron_right</mat-icon></button></div>
 <div class="fila"><label>Buscar fuente<input [(ngModel)]="buscarFuente" (keyup.enter)="fuentesPag(1)"></label><button mat-icon-button (click)="fuentesPag(1)" aria-label="Buscar fuentes"><mat-icon>search</mat-icon></button>
 <label>Fuente verificable<select [(ngModel)]="e.fuente" aria-label="Fuente verificable"><option [ngValue]="0">Seleccionar</option>@for(f of fuentes();track f.id){<option [ngValue]="f.id">{{f.proveedor}} · {{f.version}}</option>}</select></label>
 <button mat-icon-button (click)="fuentesPag(pagFuente()-1)" [disabled]="pagFuente()<=1" aria-label="Fuente anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="fuentesPag(pagFuente()+1)" [disabled]="pagFuente()*25>=totFuente()" aria-label="Fuente siguiente"><mat-icon>chevron_right</mat-icon></button></div>
 <div class="fila"><label>Destino por unidad de origen<input [(ngModel)]="e.tasa" inputmode="decimal" maxlength="21" aria-label="Tasa exacta"></label>
 <label>Desde (UTC)<input type="datetime-local" [(ngModel)]="e.desde" aria-label="Desde UTC"></label><label>Hasta (UTC)<input type="datetime-local" [(ngModel)]="e.hasta" aria-label="Hasta UTC"></label></div>
 <button mat-icon-button (click)="cancelar()" aria-label="Cancelar" matTooltip="Cancelar"><mat-icon>close</mat-icon></button><button mat-icon-button (click)="guardar()" [disabled]="!valido()" aria-label="Guardar tipo de cambio" matTooltip="Guardar borrador"><mat-icon>save</mat-icon></button>
 </fieldset>}
 @for(r of filas();track r.id){<article><div><strong>{{r.codigoOrigen}} → {{r.codigoDestino}} · {{r.destinoPorOrigen}} · v{{r.version}}</strong><small>{{r.desdeUtc}} — {{r.hastaUtc}} · Fuente {{r.fuenteId}} · {{r.retiradaUtc?'Retirada':r.publicadaUtc?'Publicada':'Borrador'}}</small></div>
 @if(!r.publicadaUtc&&!r.retiradaUtc&&puede('Activar')){<button mat-icon-button (click)="estado(r,true)" [disabled]="busy()||!!editor()" aria-label="Publicar tasa" matTooltip="Publicar tasa"><mat-icon>toggle_on</mat-icon></button>}
 @if(r.publicadaUtc&&!r.retiradaUtc&&puede('Desactivar')){<button mat-icon-button (click)="estado(r,false)" [disabled]="busy()||!!editor()" aria-label="Retirar tasa" matTooltip="Retirar tasa"><mat-icon>toggle_off</mat-icon></button>}</article>}@empty{@if(consultaConfirmada()&&!busy()){<p>Sin tasas registradas.</p>}}
 <button mat-icon-button (click)="cargar(pagina()-1)" [disabled]="pagina()<=1||busy()||!!editor()" aria-label="Anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="cargar(pagina()+1)" [disabled]="pagina()*25>=total()||busy()||!!editor()" aria-label="Siguiente"><mat-icon>chevron_right</mat-icon></button>
 }@else{
 <div class="fila"><label>Buscar destino vigente<input [(ngModel)]="buscarDestino" (keyup.enter)="unidades(false,1)" (ngModelChange)="limpiar()"></label><button mat-icon-button (click)="unidades(false,1)" [disabled]="busy()" aria-label="Buscar destino vigente"><mat-icon>search</mat-icon></button>
 <label>Destino<select [(ngModel)]="destinoCotizacion" (ngModelChange)="limpiar()" aria-label="Destino de cotización"><option [ngValue]="0">Seleccionar</option>@for(u of destinos();track u.especificacionId){<option [ngValue]="u.especificacionId">{{u.codigo}} · {{u.nombre}}</option>}</select></label>
 <button mat-icon-button (click)="unidades(false,pagDestino()-1)" [disabled]="busy()||pagDestino()<=1" aria-label="Destino anterior"><mat-icon>chevron_left</mat-icon></button><button mat-icon-button (click)="unidades(false,pagDestino()+1)" [disabled]="busy()||pagDestino()*25>=totDestino()" aria-label="Destino siguiente"><mat-icon>chevron_right</mat-icon></button>
 <label>Importe en moneda base<input [(ngModel)]="importe" (ngModelChange)="limpiar()" inputmode="decimal" maxlength="19" aria-label="Importe en moneda base"></label><button mat-icon-button (click)="cotizar()" [disabled]="busy()||!destinoCotizacion||!importeValido()" aria-label="Consultar cotización" matTooltip="Consultar cotización"><mat-icon>calculate</mat-icon></button></div>
 @if(consultaConfirmada()&&!destinos().length&&!busy()){<p>No hay destinos con tasa vigente.</p>}
 @if(cotizacion();as c){<article aria-live="polite"><div><strong>{{c.importeOrigen}} {{c.codigoOrigen}} → {{c.importeDestino}} {{c.codigoDestino}}</strong><small>Tasa: {{c.tasa}} · Fuente: {{c.fuenteProveedor}} ({{c.fuenteVersion}}) · Vence {{c.venceUtc}} · No es operación financiera.</small></div></article>}
 }
 @if(errorConsulta()){<p role="alert">{{errorConsulta()}}</p>}
 @if(busy()){<p role="status">Procesando…</p>}
 </mat-dialog-content><mat-dialog-actions align="end"><button mat-icon-button (click)="cerrar()" [disabled]="busy()" aria-label="Cerrar" matTooltip="Cerrar"><mat-icon>close</mat-icon></button></mat-dialog-actions>`,
 styles:[`.fila{display:flex;flex-wrap:wrap;gap:.5rem;align-items:end;margin:.5rem 0}.fila label{flex:1 1 10rem;min-width:0;display:flex;flex-direction:column;gap:.25rem}input,select{min-width:0;width:100%;box-sizing:border-box;padding:.4rem;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:.25rem}option{color:CanvasText;background:Canvas}fieldset{min-width:0;border:1px solid currentColor;border-radius:.5rem}article{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;padding:.5rem;border-bottom:1px solid currentColor}article div{flex:1 1 12rem;min-width:0;overflow-wrap:anywhere}small{display:block}`]
})
export class CatalogoTipoCambioDialogComponent implements OnInit{
 private readonly api=inject(TipoCambioService);private readonly geo=inject(CatalogoGeograficoService);private readonly http=inject(HttpClient);
 private readonly auth=inject(AuthService);private readonly tenant=inject(TenantContextService);private readonly alerts=inject(AppAlertService);
 private readonly destroy=inject(DestroyRef);private readonly dialog=inject(MatDialogRef<CatalogoTipoCambioDialogComponent>);
 readonly plataforma=inject<{plataforma:boolean}>(MAT_DIALOG_DATA).plataforma;
 private readonly sesion=this.auth.generacionSesion();private readonly contexto=this.tenant.contextoVerificado();private readonly permisos=signal(new Set<string>());
 readonly consultaConfirmada=signal(false);readonly errorConsulta=signal('');readonly ocupado=signal(false);readonly confirmando=signal(false);readonly filas=signal<TipoCambioReferencia[]>([]);readonly pagina=signal(1);readonly total=signal(0);
 readonly editor=signal<Editor|null>(null);readonly origenes=signal<Unidad[]>([]);readonly destinos=signal<Unidad[]>([]);readonly fuentes=signal<GeoFuente[]>([]);
 readonly pagOrigen=signal(1);readonly pagDestino=signal(1);readonly pagFuente=signal(1);readonly totOrigen=signal(0);readonly totDestino=signal(0);readonly totFuente=signal(0);
 readonly cotizacion=signal<CotizacionTipoCambio|null>(null);buscarOrigen='';buscarDestino='';buscarFuente='';destinoCotizacion=0;importe='';
 constructor(){effect(()=>{if(!this.vigente()){this.cotizacion.set(null);this.dialog.close();}});this.dialog.keydownEvents().pipe(takeUntilDestroyed(this.destroy)).subscribe(e=>{if(e.key==='Escape'){e.preventDefault();void this.cerrar();}});}
 ngOnInit(){if(this.plataforma)void this.cargar(1);else void this.unidades(false,1);}
 vigente(){return !this.destroy.destroyed&&this.auth.isAuthenticated()&&this.auth.generacionSesion()===this.sesion&&this.auth.sesionPlataforma()===this.plataforma&&this.tenant.contextoVerificado()===this.contexto&&(this.plataforma?!this.contexto:!!this.contexto&&!this.contexto.esRevisionPlataforma);}
 busy(){return this.ocupado()||this.confirmando();}
 puede(p:string){return this.plataforma&&this.vigente()&&this.permisos().has('ConfiguracionPlataforma:'+p);}
 private async leer<T>(r:Observable<ApiResponse<T>>):Promise<T>{const a=await firstValueFrom(r.pipe(takeUntilDestroyed(this.destroy)));if(!a.success||a.data==null||!this.vigente())throw Error();return a.data;}
 private async aviso(titulo:string,mensaje:string){if(this.vigente())await this.alerts.notificar({titulo,mensaje,tipo:'error'});}
 async cargar(p:number){if(this.busy()||this.editor()||!this.vigente())return;this.ocupado.set(true);this.consultaConfirmada.set(false);this.errorConsulta.set('');this.filas.set([]);this.total.set(0);try{this.permisos.set(new Set(await this.leer(this.auth.capacidadesPlataforma())));if(!this.puede('Ver'))throw Error();const r=await this.leer(this.api.listar(p));this.filas.set(r.items);this.total.set(r.total);this.pagina.set(p);this.consultaConfirmada.set(true);}catch{this.errorConsulta.set('No se pudo completar la consulta.');await this.aviso('Consulta no disponible','No se pudieron consultar tasas.');}finally{this.ocupado.set(false);}}
 async nuevo(){if(this.busy()||!this.puede('Crear'))return;this.editor.set({origen:0,destino:0,fuente:0,tasa:'',desde:'',hasta:''});await this.unidades(true,1);await this.unidades(false,1);await this.fuentesPag(1);}
 async unidades(origen:boolean,p:number){if(this.busy()||!this.vigente()||this.plataforma&&(!this.editor()||!this.puede('Crear')))return;this.ocupado.set(true);if(!this.plataforma){this.consultaConfirmada.set(false);this.errorConsulta.set('');this.destinoCotizacion=0;this.destinos.set([]);this.totDestino.set(0);}this.limpiar();try{const buscar=origen?this.buscarOrigen:this.buscarDestino;
 if(this.plataforma){const params=new HttpParams().set('activa',true).set('buscar',buscar).set('pagina',p).set('tamano',25);const r=await this.leer(this.http.get<ApiResponse<Pagina<{regla:MonedaEspecificacion;activa:boolean}>>>(environment.apiUrl+'/geografia/monedas/plataforma',{params}));
 const items=r.items.filter(x=>x.regla.decimales<=2).map(x=>({especificacionId:x.regla.id,codigo:x.regla.codigo,nombre:x.regla.nombre,decimales:x.regla.decimales}));const e=this.editor();if(e){if(origen)e.origen=0;else e.destino=0;}if(origen){this.origenes.set(items);this.totOrigen.set(r.total);this.pagOrigen.set(p);}else{this.destinos.set(items);this.totDestino.set(r.total);this.pagDestino.set(p);}}
 else{const r=await this.leer(this.api.destinos(buscar,p));this.destinoCotizacion=0;this.destinos.set(r.items);this.totDestino.set(r.total);this.pagDestino.set(p);this.consultaConfirmada.set(true);}}catch{if(!this.plataforma)this.errorConsulta.set('No se pudo completar la consulta.');await this.aviso('Consulta no disponible','No se pudieron consultar monedas.');}finally{this.ocupado.set(false);}}
 async fuentesPag(p:number){if(this.busy()||!this.editor()||!this.puede('Crear'))return;this.ocupado.set(true);try{const r=await this.leer(this.geo.fuentes(this.buscarFuente,p));const e=this.editor();if(e)e.fuente=0;this.fuentes.set(r.items);this.totFuente.set(r.total);this.pagFuente.set(p);}catch{await this.aviso('Consulta no disponible','No se pudieron consultar fuentes.');}finally{this.ocupado.set(false);}}
 private utc(v:string){const d=new Date(v+'Z');return Number.isFinite(d.getTime())?d.toISOString():null;}
 valido(){const e=this.editor();const desde=e?this.utc(e.desde):null,hasta=e?this.utc(e.hasta):null;return !!e&&e.origen>0&&e.destino>0&&e.origen!==e.destino&&e.fuente>0&&decimalFxValido(e.tasa,10,10)&&!!desde&&!!hasta&&desde<hasta;}
 importeValido(){return decimalFxValido(this.importe,16,2);}
 limpiar(){this.cotizacion.set(null);}
 async cotizar(){if(this.plataforma||this.busy()||!this.vigente()||!this.importeValido()||this.destinoCotizacion<=0)return;this.ocupado.set(true);this.limpiar();const destino=this.destinoCotizacion,importe=this.importe;try{const c=await this.leer(this.api.cotizar(destino,importe));if(this.destinoCotizacion===destino&&this.importe===importe)this.cotizacion.set(c);}catch{await this.aviso('Cotización no disponible','Comprueba el importe y una tasa vigente. No se realizó ninguna operación.');}finally{this.ocupado.set(false);}}
 async cancelar(){if(this.busy()||!this.editor())return;this.confirmando.set(true);try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Tipos de cambio','Se descartará el borrador.'))&&this.vigente())this.editor.set(null);}finally{this.confirmando.set(false);}}
 async cerrar(){if(this.busy())return;if(this.editor()){await this.cancelar();if(this.editor())return;}this.dialog.close();}
 async guardar(){const e=this.editor();if(!e||!this.valido()||this.busy())return;const firma=JSON.stringify(e);const dto:TipoCambioRegistro={origenEspecificacionId:e.origen,destinoEspecificacionId:e.destino,fuenteId:e.fuente,destinoPorOrigen:e.tasa,desdeUtc:this.utc(e.desde)!,hastaUtc:this.utc(e.hasta)!};await this.mutar('Crear','crear',()=>this.editor()===e&&JSON.stringify(e)===firma,()=>this.leer(this.api.registrar(dto)));}
 async estado(r:TipoCambioReferencia,publicar:boolean){await this.mutar(publicar?'Activar':'Desactivar',publicar?'activar':'desactivar',()=>this.filas().includes(r),()=>this.leer(this.api.estado(r.id,r.revision,publicar)));}
 private async mutar(p:string,a:'crear'|'activar'|'desactivar',datos:()=>boolean,accion:()=>Promise<unknown>){if(!this.puede(p)||this.busy())return;let ok=false;await ejecutarConfirmacionInstitucional({ocupado:this.confirmando,autoridad:()=>this.vigente()?this.sesion:null,permisoVigente:()=>this.puede(p)&&!this.ocupado(),datosVigentes:datos,solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(a,'Tipos de cambio','Confirma la operación. Se conserva el historial.')),aceptar:v=>v===true,ejecutar:async()=>{this.ocupado.set(true);try{await accion();ok=true;this.editor.set(null);}catch{await this.aviso('Operación no confirmada','Consulta las tasas antes de reintentar.');}finally{this.ocupado.set(false);}}});if(ok&&this.vigente()){await this.alerts.notificar({titulo:'Catálogo actualizado',mensaje:'Operación confirmada.',tipo:'success'});await this.cargar(this.pagina());}}
}
