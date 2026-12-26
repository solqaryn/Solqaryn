import {Component,inject,signal,DestroyRef} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatTooltipModule} from '@angular/material/tooltip';
import {environment} from '../../../environments/environment';
import {LocalizacionSelectorComponent} from './localizacion-selector.component';
import {FormatoRegionalService} from './formato-regional.service';
import {AppAlertService} from '../alerts/app-alert.service';
import {AuthService} from '../../core/auth/auth.service';
import type {LocalizacionEntrada,LocalizacionResumen} from './localizacion.model';
@Component({selector:'app-localizacion-personal-card',standalone:true,imports:[LocalizacionSelectorComponent,MatButtonModule,MatIconModule,MatTooltipModule],
 template:`@if(!auth.esRevisionPlataforma()){<section class="card form-card" aria-label="Preferencias regionales"><h2>Preferencias regionales personales</h2><p>El idioma y la zona de visualización no cambian el cierre comercial ni la moneda del negocio. La interfaz institucional actual conserva sus textos en español.</p>
 @if(cargado()){<app-localizacion-selector modo="propia" [actual]="actual()" [pendiente]="borrador()" [deshabilitado]="guardando()" (cambio)="borrador.set($event)"></app-localizacion-selector>
 <div class="acciones"><button mat-icon-button type="button" aria-label="Cancelar preferencia regional" matTooltip="Cancelar" [disabled]="!borrador()||guardando()" (click)="borrador.set(null)"><mat-icon>undo</mat-icon></button>
 <button mat-icon-button type="button" aria-label="Guardar preferencia regional" matTooltip="Guardar" [disabled]="!borrador()||guardando()" (click)="guardar()"><mat-icon>save</mat-icon></button></div>}
 @else{<button mat-icon-button type="button" aria-label="Recargar preferencias regionales" (click)="cargar()"><mat-icon>refresh</mat-icon></button>}
 </section>}`,styles:[`.acciones{display:flex;justify-content:flex-end;gap:.5rem}section{min-width:0}`]})
export class LocalizacionPersonalCardComponent{
 readonly auth=inject(AuthService);private http=inject(HttpClient,{optional:true});private state=inject(FormatoRegionalService);private alerts=inject(AppAlertService);private destroy=inject(DestroyRef);
 readonly actual=signal<LocalizacionResumen|null>(null);readonly borrador=signal<LocalizacionEntrada|null>(null);readonly cargado=signal(false);readonly guardando=signal(false);
 constructor(){this.cargar();}
 cargar(){if(!this.http||this.auth.esRevisionPlataforma?.())return;const gen=this.auth.generacionSesion();this.http.get<{success:boolean;data?:LocalizacionResumen}>(environment.apiUrl+"/perfil/localizacion").pipe(takeUntilDestroyed(this.destroy)).subscribe({next:r=>{if(this.auth.generacionSesion()===gen&&r.success){this.actual.set(r.data??null);this.cargado.set(true);}},error:()=>this.cargado.set(false)});}
 async guardar(){const e=this.borrador(),ambito=this.state.estado().ambito,gen=this.auth.generacionSesion();if(!e||!this.http||this.guardando())return;this.guardando.set(true);
  const confirmado=await this.alerts.confirmar({titulo:"Guardar preferencia regional",mensaje:"Se actualizará únicamente tu presentación personal en el ámbito activo.",tipo:"confirm"});
  if(!confirmado||gen!==this.auth.generacionSesion()||ambito!==this.state.estado().ambito||e!==this.borrador()){this.guardando.set(false);return;}
  this.http.put<{success:boolean;data?:LocalizacionResumen}>(environment.apiUrl+"/perfil/localizacion",e).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:r=>{this.guardando.set(false);if(gen!==this.auth.generacionSesion()||ambito!==this.state.estado().ambito)return;if(!r.success||!r.data){void this.alerts.notificar({titulo:"Preferencia no guardada",mensaje:"No se confirmó el cambio.",tipo:"error"});return;}this.actual.set(r.data);this.borrador.set(null);this.state.aplicarPreferencia(ambito,r.data);void this.alerts.notificar({titulo:"Preferencia guardada",mensaje:"Se actualizó tu presentación regional.",tipo:"success"});},error:()=>{this.guardando.set(false);void this.alerts.notificar({titulo:"Preferencia no guardada",mensaje:"Consulta de nuevo antes de reintentar.",tipo:"error"});}});
 }
}
