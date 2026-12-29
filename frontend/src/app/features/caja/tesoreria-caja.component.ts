import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ChangeDetectionStrategy, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { HistorialComercialButtonComponent } from '../../shared/historial-comercial/historial-comercial-button.component';
import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CajaAccionUi, CajaFlujoShellComponent, CajaSesionVista, CajaVista, MovimientoCajaUi,
  ArqueoCajaUi, AperturaCajaUi } from './caja-flujo-shell.component';

type Api<T> = { success: boolean; data: T };
type CuentaTraslado = {id:number;nombre:string;moneda:string};
type SolicitudTraslado = {cajaSesionId:number;cuentaId:number;haciaBanco:boolean;monto:number;referencia:string;clave:string};
type SolicitudMovimientoCaja = MovimientoCajaUi & {cajaSesionId:number;claveIdempotencia:string};
type CajaSucursal = {id:number;codigo:string;nombre:string};
type CajaUbicacion = {id:number;sucursalId:number;almacenId:number;codigo:string;nombre:string;almacenNombre:string};
type CajaResponsable = {id:number;nombre:string};
type CajaOpcionesFisicas = {sucursales:CajaSucursal[];ubicaciones:CajaUbicacion[];responsables:CajaResponsable[]};
type CajaIdentidadFisica = {codigo:string;sucursalId:number;ubicacionAlmacenId:number;responsableUsuarioId:number};


@Component({
  selector: 'app-tesoreria-caja',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, MatTooltipModule, FormsModule, CajaFlujoShellComponent, MatSlideToggleModule, RegistroGaleriaComponent, HistorialComercialButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`:host{display:block;margin-block:1rem}.controls{display:flex;flex-wrap:wrap;gap:.7rem;align-items:end}
  .controls label{display:grid;gap:.25rem;min-width:0}.controls select,.controls input{max-width:100%;min-height:2.5rem}
  .controls button{min-height:2.5rem}`],
  template: `
  <section aria-label="Cajas de la empresa">
    <div class="controls">
      <label>Caja
        <select aria-label="Seleccionar caja" [ngModel]="caja()?.id ?? null" [disabled]="busy() || confirmando() || !!modoFisico || !!galeriaCajaId()" (ngModelChange)="seleccionar($event)">
          <option [ngValue]="null">Seleccionar caja</option>
          @for (item of cajas(); track item.id) { <option [ngValue]="item.id">{{item.codigo ? item.codigo+' · ' : ''}}{{item.nombre}}</option> }
        </select>
      </label>
      @if (ver() && crear()) {
        <button type="button" [disabled]="busy() || confirmando() || !sinPendientes() || !!modoFisico || !!galeriaCajaId()" (click)="nuevaCaja()" mat-icon-button aria-label="Nueva caja" title="Nueva caja" matTooltip="Nueva caja"><mat-icon aria-hidden="true">add</mat-icon></button>
      }
      @if (caja(); as c) {
        <button type="button" mat-icon-button [disabled]="busy() || confirmando() || !!modoFisico || !ver() || !!galeriaCajaId()" (click)="abrirGaleria(c)" aria-label="Fotografías privadas de caja" title="Fotografías privadas de caja" matTooltip="Fotografías privadas de caja"><mat-icon aria-hidden="true">photo_library</mat-icon></button>
        <mat-slide-toggle class="status-toggle" [checked]="c.estado === 2" [disabled]="!puedeCambiarEstado(c) || busy() || confirmando() || !sinPendientes() || !!modoFisico || !!galeriaCajaId() || turnoActivo(c) || (c.estado !== 2 && !c.identidadFisicaCompleta)" (change)="cambiarEstadoSwitch(c,$event)" [aria-label]="c.estado === 2 ? 'Desactivar caja' : 'Activar caja'" [title]="c.estado === 2 ? 'Desactivar caja' : 'Activar caja'"></mat-slide-toggle>
        @if(actualizar()){
          <button type="button" mat-icon-button [disabled]="busy() || confirmando() || !sinPendientes() || !!modoFisico || !!galeriaCajaId() || turnoActivo(c)" (click)="editarIdentidad(c)" aria-label="Editar identidad física de caja" matTooltip="Editar identidad física de caja"><mat-icon aria-hidden="true">edit</mat-icon></button>
        }
      }
      <button type="button" [disabled]="busy() || confirmando() || !ver() || !!modoFisico || !!galeriaCajaId()" (click)="cargar()" mat-icon-button aria-label="Actualizar cajas" title="Actualizar cajas" matTooltip="Actualizar cajas"><mat-icon aria-hidden="true">refresh</mat-icon></button>
    </div>
    @if(caja(); as c) {
      @if(ver() && !modoFisico && !galeriaCajaId()){<app-historial-comercial-button [registro]="{tipo:'cajas',id:c.id}" [titulo]="c.nombre"/>}
      @if(c.identidadFisicaCompleta){
        <p aria-label="Identidad física actual de caja">Código {{c.codigo}} · {{nombreSucursal(c.sucursalId)}} · {{nombreUbicacion(c.ubicacionAlmacenId)}} · {{nombreResponsable(c.responsableUsuarioId)}}</p>
      } @else { <p role="status">Sin identidad física acreditada. El historial se conserva sin inferir una ubicación.</p> }
    }
    @if(modoFisico){
      <section aria-label="Identidad física de caja">
        <h2>{{modoFisico==='crear'?'Nueva caja':'Editar identidad física'}}</h2>
        @if(opcionesCargando()){<p role="status">Cargando opciones autorizadas…</p>}
        @if(opcionesError()){<p role="alert">{{opcionesError()}}</p><button type="button" mat-icon-button (click)="cargarOpciones()" aria-label="Reintentar opciones de caja" matTooltip="Reintentar opciones de caja"><mat-icon aria-hidden="true">refresh</mat-icon></button>}
        <div class="controls">
          @if(modoFisico==='crear'){<label>Nombre <input maxlength="150" [(ngModel)]="nombre" [disabled]="busy()||confirmando()"></label>}
          <label>Código <input maxlength="40" [(ngModel)]="codigoFisico" [disabled]="busy()||confirmando()"></label>
          <label>Sucursal <select aria-label="Sucursal de caja" [ngModel]="sucursalFisica" (ngModelChange)="seleccionarSucursalFisica($event)" [disabled]="busy()||confirmando()||opcionesCargando()">
            <option [ngValue]="null">Seleccionar sucursal</option>
            @for(s of opcionesFisicas()?.sucursales??[];track s.id){<option [ngValue]="s.id">{{s.codigo}} · {{s.nombre}}</option>}
          </select></label>
          <label>Ubicación <select aria-label="Ubicación de caja" [(ngModel)]="ubicacionFisica" [disabled]="busy()||confirmando()||!sucursalFisica||opcionesCargando()">
            <option [ngValue]="null">Seleccionar ubicación</option>
            @for(u of ubicacionesSucursal();track u.id){<option [ngValue]="u.id">{{u.almacenNombre}} · {{u.codigo}} · {{u.nombre}}</option>}
          </select></label>
          <label>Responsable operativo <select aria-label="Responsable operativo de caja" [(ngModel)]="responsableFisico" [disabled]="busy()||confirmando()||opcionesCargando()">
            <option [ngValue]="null">Seleccionar responsable</option>
            @for(r of opcionesFisicas()?.responsables??[];track r.id){<option [ngValue]="r.id">{{r.nombre}}</option>}
          </select></label>
          <button type="button" mat-icon-button [disabled]="busy()||confirmando()||!sinPendientes()||!identidadValida()||(modoFisico==='crear'&&!nombre.trim())" (click)="guardarIdentidad()" [attr.aria-label]="modoFisico==='crear'?'Crear caja':'Guardar identidad física'" [matTooltip]="modoFisico==='crear'?'Crear caja':'Guardar identidad física'"><mat-icon aria-hidden="true">save</mat-icon></button>
          <button type="button" mat-icon-button [disabled]="busy()||confirmando()" (click)="cancelarIdentidad()" aria-label="Cancelar identidad física" matTooltip="Cancelar identidad física"><mat-icon aria-hidden="true">close</mat-icon></button>
        </div>
      </section>
    }
    @if (error()) { <p role="alert">{{error()}}</p> }
    @if (aviso()) { <p role="status">{{aviso()}}</p> }
    @if (galeriaCajaId()) {
      @if (caja(); as c) {
      @if (empresaGaleria(); as empresa) {
        <section aria-label="Galería privada de caja seleccionada">
          <button type="button" mat-icon-button [disabled]="galeriaCaja()?.ocupada() || confirmando()" (click)="cerrarGaleria()" aria-label="Cerrar fotografías" title="Cerrar fotografías" matTooltip="Cerrar fotografías"><mat-icon aria-hidden="true">close</mat-icon></button>
          <app-registro-galeria tipo="cajas" [registroId]="c.id" [empresaId]="empresa" [soloLectura]="c.estado !== 2 || !c.identidadFisicaCompleta" />
        </section>
      }
    }
      }
    @if (caja()) {
      <div [hidden]="!!galeriaCajaId()" [attr.inert]="galeriaCajaId() ? '' : null">
      <app-caja-flujo-shell [caja]="caja()" [sesion]="sesion()" [puedeOperar]="ver() && !busy() && !confirmando() && !modoFisico && !movimientoPendiente() && movimientoSeguro() && !trasladoPendiente()"
        [permisoCrear]="crear()" [permisoActualizar]="actualizar()" [permisoCerrar]="cerrar()"
        (aperturaSolicitada)="abrir($event)" (movimientoSolicitado)="registrar($event)"
        (arqueoSolicitado)="cerrarSesion($event)" (accion)="cambiarPaso($event)" />
      @if (movimientoPendiente()) {
        <p role="status">Existe un movimiento de caja pendiente de confirmar. Recupera el resultado mediante su misma solicitud.</p>
        <button type="button" [disabled]="busy() || confirmando() || !crear() || !movimientoSeguro()" (click)="reintentarMovimiento()" mat-icon-button aria-label="Reintentar movimiento pendiente" title="Reintentar movimiento pendiente" matTooltip="Reintentar movimiento pendiente"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      }
      <details (toggle)="historialAbierto($event)">
        <summary>Historial de la caja</summary>
        @if (historial().length === 0) { <p>No hay sesiones cargadas para esta caja.</p> }
        @for (h of historial(); track h.id) {
          <button type="button" [disabled]="busy() || confirmando()" (click)="leerSesion(h.id)">Turno {{h.id}} · {{etiquetaSesion(h.estado)}}</button>
        }
        @if (hayMas()) {
          <button type="button" [disabled]="busy() || confirmando()" (click)="cargarHistorial(false)">Ver sesiones anteriores</button>
        }
      </details>
      @if (puedeTrasladar() && sesion()?.estado === 2) {
        <details (toggle)="cuentasAbiertas($event)">
          <summary>Traslado entre caja y banco</summary>
          <div class="controls">
            <label>Sentido
              <select [ngModel]="haciaBanco" (ngModelChange)="haciaBanco=$event" [disabled]="busy() || confirmando() || trasladoPendiente() !== null">
                <option [ngValue]="true">De caja a banco</option>
                <option [ngValue]="false">De banco a caja</option>
              </select>
            </label>
            <label>Cuenta
              <select aria-label="Cuenta para traslado" [(ngModel)]="cuentaBanco" [disabled]="busy() || confirmando() || trasladoPendiente() !== null">
                <option [ngValue]="null">Seleccionar cuenta</option>
                @for (c of cuentasBanco(); track c.id) { <option [ngValue]="c.id">{{c.nombre}} ({{c.moneda}})</option> }
              </select>
            </label>
            @if (!busy() && cuentasBanco().length === 0) { <p role="status">No hay cuentas activas para el traslado.</p> }
            <label>Importe <input type="number" min=".01" step=".01" [(ngModel)]="montoTraslado" [disabled]="busy() || confirmando() || trasladoPendiente() !== null"></label>
            <label>Referencia <input maxlength="100" [(ngModel)]="refTraslado" [disabled]="busy() || confirmando() || trasladoPendiente() !== null"></label>
            <button type="button" [disabled]="busy() || confirmando() || !trasladoPendiente() && (!cuentaBanco || !montoTraslado || !refTraslado.trim())"
              (click)="trasladar()" mat-icon-button [attr.aria-label]="trasladoPendiente() ? 'Reintentar el mismo traslado' : 'Registrar traslado'" [title]="trasladoPendiente() ? 'Reintentar el mismo traslado' : 'Registrar traslado'" [matTooltip]="trasladoPendiente() ? 'Reintentar el mismo traslado' : 'Registrar traslado'"><mat-icon aria-hidden="true">{{ trasladoPendiente() ? 'refresh' : 'swap_horiz' }}</mat-icon></button>
          </div>
        </details>
      }
      @if (sesion()?.estado === 4) {
        <button type="button" [disabled]="busy() || confirmando()" (click)="seleccionar(caja()?.id ?? null)" mat-icon-button aria-label="Volver a sesión activa" title="Volver a sesión activa" matTooltip="Volver a sesión activa"><mat-icon aria-hidden="true">arrow_back</mat-icon></button>
      }
      </div>
    } @else if (!busy() && cajas().length === 0 && !error()) {
      <p role="status">No hay cajas disponibles para esta empresa.</p>
    }
  </section>`
})
export class TesoreriaCajaComponent {
  private readonly http=inject(HttpClient);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly tenant=inject(TenantContextService);
  private readonly destroy=inject(DestroyRef);
  private readonly alerts=inject(AppAlertService);
  private readonly api=`${environment.apiUrl}/cajas`;
  readonly cajas=signal<CajaVista[]>([]);
  readonly historial=signal<CajaSesionVista[]>([]);
  readonly hayMas=signal(false);
  readonly cuentasBanco=signal<CuentaTraslado[]>([]);
  readonly trasladoPendiente=signal<SolicitudTraslado|null>(null);
  readonly puedeTrasladar=computed(()=>this.ver()&&this.crear()&&this.permisos.puede('Finanzas','Crear')&&this.permisos.puede('Finanzas','Ver'));
  cuentaBanco:number|null=null;
  haciaBanco=true;
  montoTraslado:number|null=null;
  refTraslado='';

  readonly caja=signal<CajaVista|null>(null);
  readonly galeriaCajaId=signal<number|null>(null);
  readonly galeriaCaja=viewChild(RegistroGaleriaComponent);
  readonly empresaGaleria=computed(()=>this.tenant.contextoVerificado()?.empresaId??null);
  abrirGaleria(c:CajaVista):void {
    if(c!==this.caja()||!this.ver()||this.busy()||this.confirmando()||this.modoFisico||this.galeriaCajaId())return;
    this.galeriaCajaId.set(c.id);
  }
  async cerrarGaleria():Promise<void>{
    const id=this.galeriaCajaId(),g=this.galeriaCaja(),ctx=this.tenant.contextoVerificado();
    if(!id||!g||g.ocupada()||this.confirmando())return;
    if(!g.modificada()){this.galeriaCajaId.set(null);return;}
    this.confirmando.set(true);
    let aceptar=false;
    try{aceptar=await this.alerts.confirmar({titulo:'Descartar fotografías sin guardar',mensaje:'Se perderán los cambios de fotos que aún no guardaste.',detalle:'Los datos y saldos de caja no cambiarán.',confirmarTexto:'Descartar',cancelarTexto:'Volver'});}
    catch{aceptar=false;}
    finally{this.confirmando.set(false);}
    if(aceptar&&ctx===this.tenant.contextoVerificado()&&this.galeriaCajaId()===id&&this.galeriaCaja()===g&&!g.ocupada())this.galeriaCajaId.set(null);
  }
  readonly sesion=signal<CajaSesionVista|null>(null);
  readonly error=signal('');
  readonly aviso=signal('');
  readonly busy=signal(false);
  readonly confirmando=signal(false);
  readonly movimientoPendiente=signal<SolicitudMovimientoCaja|null>(null);
  readonly movimientoSeguro=signal(true);
  readonly ver=computed(()=>this.permisos.puede('Caja','Ver') && this.tenant.contextoVerificado()!==null);
  readonly crear=computed(()=>this.permisos.puede('Caja','Crear'));
  readonly actualizar=computed(()=>this.permisos.puede('Caja','Actualizar'));
  readonly cerrar=computed(()=>this.permisos.puede('Caja','Cerrar'));
  nombre='';
  modoFisico:'crear'|'editar'|null=null;
  codigoFisico='';
  sucursalFisica:number|null=null;
  ubicacionFisica:number|null=null;
  responsableFisico:number|null=null;
  readonly opcionesFisicas=signal<CajaOpcionesFisicas|null>(null);
  readonly opcionesCargando=signal(false);
  readonly opcionesError=signal('');
  private opcionesRevision=0;
  private turno=0;
  constructor() {
    effect(()=>{
      const contexto=this.tenant.contextoVerificado();
      const autorizado=this.ver();
      const configura=this.crear()||this.actualizar();
      this.turno++; this.busy.set(false);
      this.galeriaCajaId.set(null); this.cajas.set([]); this.caja.set(null); this.sesion.set(null);
      this.error.set('');this.aviso.set('');this.nombre='';
      this.limpiarIdentidad();this.opcionesRevision++;this.opcionesFisicas.set(null);this.opcionesCargando.set(false);this.opcionesError.set('');
      this.historial.set([]);this.hayMas.set(false);this.cuentasBanco.set([]);this.trasladoPendiente.set(null);this.movimientoPendiente.set(null);this.movimientoSeguro.set(true);
      this.cuentaBanco=null;this.montoTraslado=null;this.refTraslado='';
      if(contexto && autorizado) untracked(()=>{this.cargar();if(configura)this.cargarOpciones();});
    });
  }
  cargar(): void {
    if(this.galeriaCajaId())return;
    this.ejecutar(this.http.get<Api<CajaVista[]>>(this.api), (datos)=>{
      this.cajas.set(datos);
      const seleccionada=datos.find(x=>x.id===this.caja()?.id);
      if(seleccionada) this.seleccionar(seleccionada.id);
      else { this.caja.set(null);this.sesion.set(null); }
    });
  }
  seleccionar(id: number|null): void {
    if(this.busy()||!this.ver()||this.modoFisico||this.galeriaCajaId()) return;
    const caja=this.cajas().find(c=>c.id===id)??null;
    this.caja.set(caja);this.mostrarTurno(null);this.historial.set([]);this.hayMas.set(false);
    if(caja) this.ejecutar(this.http.get<Api<CajaSesionVista|null>>(`${this.api}/${caja.id}/sesiones/activa`),s=>this.mostrarTurno(s,true));
  }
  private async confirmarCaja(titulo:string,mensaje:string,detalle:string,validar:()=>boolean,ejecutar:()=>void):Promise<void>{
    const ctx=this.tenant.contextoVerificado(),caja=this.caja(),sesion=this.sesion(),turno=this.turno;
    if(!ctx||!this.ver()||this.busy()||this.confirmando()||!validar())return;
    this.confirmando.set(true);
    let aceptado=false;
    try{aceptado=await this.alerts.confirmar({titulo,mensaje,detalle,confirmarTexto:'Confirmar',cancelarTexto:'Volver'});}
    catch{aceptado=false;}
    finally{this.confirmando.set(false);}
    if(aceptado!==true||this.destroy.destroyed||ctx!==this.tenant.contextoVerificado()||
      caja!==this.caja()||sesion!==this.sesion()||turno!==this.turno||!this.ver()||this.busy()||!validar())return;
    ejecutar();
  }
  private dinero(valor:number,positivo:boolean):boolean{
    return Number.isFinite(valor)&&(positivo?valor>0:valor>=0)&&Math.abs(valor*10000-Math.round(valor*10000))<0.000001;
  }
  turnoActivo(c:CajaVista):boolean{
    const s=this.sesion();return !!c.sesionActivaId || !!(s && s.cajaId===c.id && s.estado!==4);
  }
  puedeCambiarEstado(c:CajaVista):boolean{
    return this.actualizar()&&this.permisos.puede('Caja',c.estado===2?'Desactivar':'Activar');
  }
  sinPendientes():boolean{
    return this.movimientoSeguro()&&!this.movimientoPendiente()&&!this.trasladoPendiente();
  }
  cargarOpciones():void {
    const ctx=this.tenant.contextoVerificado();
    if(!ctx||!this.ver()||(!this.crear()&&!this.actualizar()))return;
    const revision=++this.opcionesRevision;
    this.opcionesFisicas.set(null);this.opcionesCargando.set(true);this.opcionesError.set('');
    const actual=()=>!this.destroy.destroyed&&ctx===this.tenant.contextoVerificado()&&revision===this.opcionesRevision&&this.ver()&&(this.crear()||this.actualizar());
    this.http.get<Api<CajaOpcionesFisicas>>(`${this.api}/opciones-fisicas`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:r=>{if(!actual())return;this.opcionesCargando.set(false);
        if(r.success)this.opcionesFisicas.set(r.data);
        else this.opcionesError.set('No se pudieron consultar las opciones autorizadas de Caja.');},
      error:()=>{if(!actual())return;this.opcionesCargando.set(false);this.opcionesError.set('No se pudieron consultar las opciones autorizadas de Caja.');}
    });
  }
  ubicacionesSucursal():CajaUbicacion[]{return (this.opcionesFisicas()?.ubicaciones??[]).filter(u=>u.sucursalId===this.sucursalFisica);}
  seleccionarSucursalFisica(id:number|null):void{this.sucursalFisica=id;if(!this.ubicacionesSucursal().some(u=>u.id===this.ubicacionFisica))this.ubicacionFisica=null;}
  nombreSucursal(id:number|null|undefined):string{return this.opcionesFisicas()?.sucursales.find(s=>s.id===id)?.nombre??'Sucursal #'+(id??'sin vínculo');}
  nombreUbicacion(id:number|null|undefined):string{return this.opcionesFisicas()?.ubicaciones.find(u=>u.id===id)?.nombre??'Ubicación #'+(id??'sin vínculo');}
  nombreResponsable(id:number|null|undefined):string{return this.opcionesFisicas()?.responsables.find(u=>u.id===id)?.nombre??'Responsable #'+(id??'sin vínculo');}
  identidadValida():boolean{
    const o=this.opcionesFisicas();
    return !!o&&!!this.codigoFisico.trim()&&this.codigoFisico.trim().length<=40&&
      o.sucursales.some(s=>s.id===this.sucursalFisica)&&
      this.ubicacionesSucursal().some(u=>u.id===this.ubicacionFisica)&&
      o.responsables.some(r=>r.id===this.responsableFisico);
  }
  private identidadActual():CajaIdentidadFisica|null {
    if(!this.identidadValida()||!this.sucursalFisica||!this.ubicacionFisica||!this.responsableFisico)return null;
    return {codigo:this.codigoFisico.trim(),sucursalId:this.sucursalFisica,ubicacionAlmacenId:this.ubicacionFisica,responsableUsuarioId:this.responsableFisico};
  }
  private limpiarIdentidad():void{this.modoFisico=null;this.nombre='';this.codigoFisico='';this.sucursalFisica=null;this.ubicacionFisica=null;this.responsableFisico=null;}
  nuevaCaja():void{
    if(!this.ver()||!this.crear()||this.busy()||this.confirmando()||!this.sinPendientes()||this.modoFisico)return;
    this.limpiarIdentidad();this.modoFisico='crear';
    if(!this.opcionesFisicas()&&!this.opcionesCargando())this.cargarOpciones();
  }
  editarIdentidad(c:CajaVista):void{
    if(!this.ver()||!this.actualizar()||this.busy()||this.confirmando()||!this.sinPendientes()||c!==this.caja()||this.turnoActivo(c)||this.modoFisico)return;
    this.limpiarIdentidad();this.modoFisico='editar';
    this.codigoFisico=c.codigo??'';this.sucursalFisica=c.sucursalId??null;this.ubicacionFisica=c.ubicacionAlmacenId??null;this.responsableFisico=c.responsableUsuarioId??null;
    if(!this.opcionesFisicas()&&!this.opcionesCargando())this.cargarOpciones();
  }
  async cancelarIdentidad():Promise<void>{
    const modo=this.modoFisico,c=this.caja();
    if(!modo||this.busy()||this.confirmando())return;
    const sucio=modo==='crear'?!!(this.nombre.trim()||this.codigoFisico.trim()||this.sucursalFisica||this.ubicacionFisica||this.responsableFisico):
      this.codigoFisico!==(c?.codigo??'')||this.sucursalFisica!==(c?.sucursalId??null)||this.ubicacionFisica!==(c?.ubicacionAlmacenId??null)||this.responsableFisico!==(c?.responsableUsuarioId??null);
    if(!sucio){this.limpiarIdentidad();return;}
    await this.confirmarCaja('Descartar cambios de identidad física','Los cambios no guardados se perderán.','No se modificarán turnos ni saldos.',()=>this.modoFisico===modo,()=>this.limpiarIdentidad());
  }
  guardarIdentidad():void{if(this.modoFisico==='crear')void this.crearCaja();else if(this.modoFisico==='editar')void this.actualizarIdentidadFisica();}
  async crearCaja():Promise<void>{
    const nombre=this.nombre.trim(),identidad=this.identidadActual();if(!identidad)return;
    const valido=()=>this.crear()&&this.sinPendientes()&&this.modoFisico==='crear'&&nombre.length>0&&nombre.length<=150&&this.nombre.trim()===nombre&&JSON.stringify(this.identidadActual())===JSON.stringify(identidad);
    await this.confirmarCaja('Confirmar creación de caja',nombre,'Se creará una caja de la empresa.',valido,()=>{
      this.ejecutar(this.http.post<Api<CajaVista>>(this.api,{nombre,...identidad}),c=>{
        this.cajas.set([...this.cajas(),c]);this.limpiarIdentidad();this.seleccionar(c.id);
      },'Caja creada.');
    });
  }
  async actualizarIdentidadFisica():Promise<void>{
    const caja=this.caja(),dto=this.identidadActual();if(!caja||!dto)return;
    const valido=()=>this.actualizar()&&this.sinPendientes()&&this.modoFisico==='editar'&&this.caja()===caja&&!this.turnoActivo(caja)&&JSON.stringify(this.identidadActual())===JSON.stringify(dto);
    await this.confirmarCaja('Confirmar identidad física',caja.nombre,'Se actualizará la asignación actual sin modificar registros históricos.',valido,()=>{
      this.ejecutar(this.http.put<Api<CajaVista>>(`${this.api}/${caja.id}/identidad-fisica`,dto),r=>{
        this.cajas.set(this.cajas().map(x=>x.id===r.id?r:x));this.limpiarIdentidad();this.seleccionar(r.id);
      },'Identidad física de caja actualizada.');
    });
  }
  cambiarEstadoSwitch(c:CajaVista,evento:MatSlideToggleChange):void{evento.source.checked=c.estado===2;void this.cambiarEstado(c);}
  async cambiarEstado(c:CajaVista):Promise<void>{
    const accion=c.estado===2?'desactivar':'activar';
    const valido=()=>this.puedeCambiarEstado(c)&&this.sinPendientes()&&!this.modoFisico&&c===this.caja()&&!this.turnoActivo(c)&&(accion==='desactivar'||c.identidadFisicaCompleta===true);
    await this.confirmarCaja(accion==='activar'?'Confirmar activación de caja':'Confirmar desactivación de caja',c.nombre,
      'Se actualizará el estado de esta caja.',valido,()=>{
        this.ejecutar(this.http.post<Api<CajaVista>>(`${this.api}/${c.id}/${accion}`,{}),r=>{
          this.cajas.set(this.cajas().map(x=>x.id===r.id?r:x));this.seleccionar(r.id);
        },'Estado de la caja actualizado.');
      });
  }
  async abrir(d:AperturaCajaUi):Promise<void>{
    const c=this.caja();if(!c)return;
    const dto={fondoInicial:d.fondoInicial};
    const valido=()=>c===this.caja()&&this.crear()&&this.sinPendientes()&&!this.modoFisico&&c.estado===2&&c.identidadFisicaCompleta===true&&!this.turnoActivo(c)&&!this.sesion()&&this.dinero(dto.fondoInicial,false)&&dto.fondoInicial===d.fondoInicial;
    await this.confirmarCaja('Confirmar apertura de sesión',c.nombre,'Fondo inicial: '+dto.fondoInicial.toString(),valido,()=>{
      this.ejecutar(this.http.post<Api<CajaSesionVista>>(`${this.api}/${c.id}/sesiones`,dto),s=>this.mostrarTurno(s,true),'Sesión abierta.');
    });
  }
  async registrar(d:MovimientoCajaUi):Promise<void>{
    const sesion=this.sesion(),ctx=this.tenant.contextoVerificado();
    if(!sesion||!ctx||sesion.estado!==2||!this.sinPendientes())return;
    const copia={tipo:d.tipo,monto:d.monto,referencia:d.referencia.trim()};
    const valido=()=>this.crear()&&this.sinPendientes()&&this.sesion()===sesion&&sesion.estado===2&&
      [1,2].includes(copia.tipo)&&this.dinero(copia.monto,true)&&!!copia.referencia&&
      copia.tipo===d.tipo&&copia.monto===d.monto&&copia.referencia===d.referencia.trim();
    await this.confirmarCaja('Confirmar movimiento de caja',this.caja()?.nombre??'Caja seleccionada',
      (copia.tipo===1?'Ingreso: ':'Retiro: ')+copia.monto.toString()+'. Referencia ingresada.',valido,()=>{
      this.enviarMovimiento({...copia,cajaSesionId:sesion.id,claveIdempotencia:globalThis.crypto.randomUUID()},null);
    });
  }
  async reintentarMovimiento():Promise<void>{
    const pendiente=this.movimientoPendiente(),s=this.sesion();
    if(!pendiente||!s||pendiente.cajaSesionId!==s.id)return;
    const valido=()=>this.crear()&&this.movimientoSeguro()&&this.movimientoPendiente()===pendiente&&this.sesion()===s;
    await this.confirmarCaja('Confirmar recuperación de movimiento',this.caja()?.nombre??'Caja seleccionada',
      'Se recuperará la misma solicitud por '+pendiente.monto.toString()+' sin duplicar el movimiento.',valido,()=>{
      this.enviarMovimiento(pendiente,pendiente.claveIdempotencia);
    });
  }
  private claveMovimiento(empresa:number,sesion:number):string{
    return `solqaryn.caja-movimiento.v1:${empresa}:${sesion}`;
  }
  private enviarMovimiento(dto:SolicitudMovimientoCaja,claveAnterior:string|null):void{
    const ctx=this.tenant.contextoVerificado(),s=this.sesion();
    if(!ctx||!s||s.id!==dto.cajaSesionId||!this.crear()||!this.movimientoSeguro())return;
    const key=this.claveMovimiento(ctx.empresaId,s.id);
    try{
      const previo=sessionStorage.getItem(key);
      if(claveAnterior===null&&previo!==null)return;
      if(claveAnterior!==null&&(!previo||JSON.parse(previo).claveIdempotencia!==claveAnterior||previo!==JSON.stringify(dto)))return;
      sessionStorage.setItem(key,JSON.stringify(dto));
      this.movimientoPendiente.set(dto);
    }catch{this.movimientoSeguro.set(false);this.error.set('No se pudo conservar la solicitud. No se envió el movimiento.');return;}
    this.ejecutar(this.http.post<Api<CajaSesionVista>>(`${this.api}/sesiones/${s.id}/movimientos`,
      {tipo:dto.tipo,monto:dto.monto,referencia:dto.referencia,claveIdempotencia:dto.claveIdempotencia}),r=>{
      if(r.id!==s.id||r.cajaId!==s.cajaId){this.error.set('No se pudo comprobar el resultado del movimiento.');return;}
      try{if(sessionStorage.getItem(key)===JSON.stringify(dto))sessionStorage.removeItem(key);}
      catch{this.movimientoSeguro.set(false);}
      this.mostrarTurno(r,true);
    },'Movimiento registrado.');
  }
  async cambiarPaso(a:CajaAccionUi):Promise<void>{
    const s=this.sesion();if(!s)return;
    const iniciar=a==='INICIAR_OPERACIONES',arqueo=a==='INICIAR_ARQUEO';
    const valido=()=>this.actualizar()&&this.sinPendientes()&&this.sesion()===s&&
      (iniciar&&s.estado===1||arqueo&&s.estado===2);
    if(!iniciar&&!arqueo)return;
    await this.confirmarCaja(iniciar?'Confirmar inicio de operaciones':'Confirmar inicio de arqueo',
      this.caja()?.nombre??'Caja seleccionada',iniciar?'Se habilitarán los movimientos de esta sesión.':'Se cerrará la etapa de operaciones para realizar el arqueo.',valido,
      ()=>this.accionSesion(iniciar?'operaciones':'arqueo',{},iniciar?'Operaciones iniciadas.':'Arqueo iniciado.'));
  }
  async cerrarSesion(d:ArqueoCajaUi):Promise<void>{
    const s=this.sesion();if(!s||!this.cerrar()||s.estado!==3)return;
    const dto={saldoContado:d.saldoContado,observaciones:d.observacionesArqueo.trim()};
    if(s.saldoEsperado!==dto.saldoContado&&!dto.observaciones){this.error.set('Indica el motivo del faltante o sobrante antes de cerrar.');return;}
    const valido=()=>this.cerrar()&&this.sinPendientes()&&this.sesion()===s&&s.estado===3&&this.dinero(dto.saldoContado,false)&&
      dto.saldoContado===d.saldoContado&&dto.observaciones===d.observacionesArqueo.trim()&&
      (s.saldoEsperado===dto.saldoContado||!!dto.observaciones);
    await this.confirmarCaja('Confirmar cierre de sesión',this.caja()?.nombre??'Caja seleccionada',
      'Saldo contado: '+dto.saldoContado.toString()+'. Se cerrará definitivamente esta sesión de caja.',valido,
      ()=>this.accionSesion('cierre',dto,'Sesión cerrada.'));
  }
  etiquetaSesion(estado:number):string{
    return ['','Apertura','Operaciones','Arqueo','Cerrada'][estado]||'Estado no disponible';
  }
  historialAbierto(e:Event):void{
    if(e.target instanceof HTMLDetailsElement&&e.target.open)this.cargarHistorial(true);
  }
  cargarHistorial(inicial:boolean):void{
    const c=this.caja();if(!c)return;
    const anterior=inicial?null:this.historial().at(-1)?.id;
    const url=`${this.api}/${c.id}/historial${anterior?'?anterior='+anterior:''}`;
    this.ejecutar(this.http.get<Api<CajaSesionVista[]>>(url),r=>{
      this.historial.set(inicial?r:[...this.historial(),...r]);this.hayMas.set(r.length===25);
    });
  }
  leerSesion(id:number):void{
    if(!this.historial().some(s=>s.id===id))return;
    this.ejecutar(this.http.get<Api<CajaSesionVista>>(`${this.api}/sesiones/${id}`),r=>this.mostrarTurno(r));
  }
  cuentasAbiertas(e:Event):void{
    if(!(e.target instanceof HTMLDetailsElement)||!e.target.open||!this.puedeTrasladar())return;
    this.ejecutar(this.http.get<CuentaTraslado[]>(`${environment.apiUrl}/cuentas-bancarias/activas`).pipe(
      map(data=>({success:Array.isArray(data),data}))),r=>this.cuentasBanco.set(r));
  }
  private mostrarTurno(s:CajaSesionVista|null, sincronizarActiva=false):void{
    const c=this.caja();
    if(s&&(!c||s.cajaId!==c.id)){this.error.set('No se pudo comprobar que el turno pertenece a la caja seleccionada.');return;}
    // Sólo respuestas de turno activo o de una mutación acreditada actualizan el puntero.
    // Una consulta de historial cerrado nunca invalida el turno actual de la caja.
    if(c&&sincronizarActiva){
      const sesionActivaId=s&&s.estado!==4?s.id:null;
      if((c.sesionActivaId??null)!==sesionActivaId){
        const actual={...c,sesionActivaId};
        this.caja.set(actual);this.cajas.update(items=>items.map(x=>x.id===c.id?actual:x));
      }
    }
    const anterior=this.sesion()?.id;
    this.sesion.set(s);
    this.trasladoPendiente.set(null);
    this.movimientoPendiente.set(null);this.movimientoSeguro.set(true);
    const contexto=this.tenant.contextoVerificado();
    if(contexto&&s){
      try{
        const raw=sessionStorage.getItem(this.claveMovimiento(contexto.empresaId,s.id));
        if(raw){
          const dto=JSON.parse(raw) as SolicitudMovimientoCaja;
          if(dto.cajaSesionId!==s.id||![1,2].includes(dto.tipo)||!this.dinero(dto.monto,true)||
             typeof dto.referencia!=='string'||!dto.referencia.trim()||
             typeof dto.claveIdempotencia!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.claveIdempotencia)){
            this.movimientoSeguro.set(false);this.error.set('La solicitud pendiente no coincide con esta sesión.');return;
          }
          this.movimientoPendiente.set(dto);
        }
      }catch{this.movimientoSeguro.set(false);this.error.set('No se pudo recuperar la solicitud de movimiento.');}
    }
    if(anterior!==s?.id){
      this.cuentaBanco=null;this.montoTraslado=null;this.refTraslado='';
    }
    const ctx=this.tenant.contextoVerificado();
    if(!ctx||!s||s.estado!==2)return;
    try{
      const bruto=sessionStorage.getItem(`qa-tesoreria-traslado:${ctx.empresaId}:${s.id}`);
      if(!bruto)return;
      const dto=JSON.parse(bruto) as SolicitudTraslado;
      if(dto.cajaSesionId!==s.id||!Number.isSafeInteger(dto.cuentaId)||dto.cuentaId<1||
        typeof dto.haciaBanco!=='boolean'||!Number.isFinite(dto.monto)||dto.monto<=0||
        typeof dto.referencia!=='string'||!dto.referencia.trim()||
        typeof dto.clave!=='string'||!dto.clave)return;
      this.trasladoPendiente.set(dto);this.cuentaBanco=dto.cuentaId;
      this.haciaBanco=dto.haciaBanco;this.montoTraslado=dto.monto;this.refTraslado=dto.referencia;
    }catch{this.error.set('No se pudo recuperar la misma solicitud de traslado.');}
  }
  async trasladar():Promise<void>{
    const sesion=this.sesion(),ctx=this.tenant.contextoVerificado();
    if(!sesion||sesion.estado!==2||!ctx||!this.puedeTrasladar()||this.busy()||this.confirmando()||this.movimientoPendiente()||!this.movimientoSeguro())return;
    const key=`qa-tesoreria-traslado:${ctx.empresaId}:${sesion.id}`;
    let anterior:string|null,dto:SolicitudTraslado|null=this.trasladoPendiente();
    try{
      anterior=sessionStorage.getItem(key);
      if(!dto&&anterior)dto=JSON.parse(anterior) as SolicitudTraslado;
    }catch{this.error.set('No se pudo recuperar la misma solicitud de traslado.');return;}
    const pendiente=dto;
    const datos=pendiente??{cajaSesionId:sesion.id,cuentaId:this.cuentaBanco??0,haciaBanco:this.haciaBanco,
      monto:this.montoTraslado??0,referencia:this.refTraslado.trim(),clave:''};
    if(datos.cajaSesionId!==sesion.id||!Number.isSafeInteger(datos.cuentaId)||datos.cuentaId<1||
      !this.dinero(datos.monto,true)||typeof datos.haciaBanco!=='boolean'||typeof datos.referencia!=='string'||!datos.referencia.trim()||
      (!pendiente&&!this.cuentasBanco().some(x=>x.id===datos.cuentaId))||
      (pendiente!==null&&(typeof pendiente.clave!=='string'||!pendiente.clave)))return;
    const valido=()=>this.puedeTrasladar()&&this.sesion()===sesion&&sesion.estado===2&&!this.movimientoPendiente()&&this.movimientoSeguro()&&
      (pendiente?this.trasladoPendiente()===pendiente||this.trasladoPendiente()===null:
      this.cuentaBanco===datos.cuentaId&&this.haciaBanco===datos.haciaBanco&&this.montoTraslado===datos.monto&&this.refTraslado.trim()===datos.referencia&&this.cuentasBanco().some(x=>x.id===datos.cuentaId));
    await this.confirmarCaja(pendiente?'Confirmar recuperación de traslado':'Confirmar traslado entre caja y banco',
      this.caja()?.nombre??'Caja seleccionada',
      (datos.haciaBanco?'De caja a banco: ':'De banco a caja: ')+datos.monto.toString()+'. Cuenta '+(this.cuentasBanco().find(x=>x.id===datos.cuentaId)?.nombre??'seleccionada')+'.',valido,()=>{
      const solicitud={...datos,clave:pendiente?.clave??globalThis.crypto.randomUUID()};
      try{
        if(sessionStorage.getItem(key)!==anterior)return;
        sessionStorage.setItem(key,JSON.stringify(solicitud));
      }catch{this.error.set('No se conservó la solicitud. No se envió el traslado.');return;}
      this.trasladoPendiente.set(solicitud);
      this.ejecutar(this.http.post<{movimientoBancarioId:number}>(`${environment.apiUrl}/operaciones-bancarias/traslados-caja`,solicitud)
        .pipe(map(data=>({success:Number.isSafeInteger(data.movimientoBancarioId)&&data.movimientoBancarioId>0,data}))),()=>{
          try{sessionStorage.removeItem(key);}catch{/* El reintento exacto es seguro en el servidor. */}
          this.trasladoPendiente.set(null);this.montoTraslado=null;this.refTraslado='';
          this.ejecutar(this.http.get<Api<CajaSesionVista>>(`${this.api}/sesiones/${sesion.id}`),x=>this.sesion.set(x));
        },'Traslado confirmado.');
    });
  }

  private accionSesion(ruta:string,datos:object,aviso:string):void {
    const s=this.sesion();if(!s)return;
    this.ejecutar(this.http.post<Api<CajaSesionVista>>(`${this.api}/sesiones/${s.id}/${ruta}`,datos),x=>this.mostrarTurno(x,true),aviso);
  }
  private ejecutar<T>(operacion:Observable<Api<T>>,aplicar:(data:T)=>void,aviso=''):void {
    const contexto=this.tenant.contextoVerificado();
    if(!contexto||!this.ver()||this.busy())return;
    const seq=++this.turno;this.busy.set(true);this.error.set('');this.aviso.set('');
    const actual=()=>seq===this.turno&&this.tenant.contextoVerificado()===contexto&&this.ver();
    operacion.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:r=>{
        if(!actual())return;this.busy.set(false);
        if(!r.success){this.error.set('No se completó la operación de caja.');return;}
        aplicar(r.data);
        if(aviso)this.aviso.set(aviso);
      },
      error:()=>{
        if(!actual())return;this.busy.set(false);
        this.error.set(aviso?'No se confirmó el resultado. Actualiza la caja antes de volver a intentarlo.':'No se pudo consultar la caja.');
      }
    });
  }
}
