import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ChangeDetectionStrategy, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { CajaAccionUi, CajaFlujoShellComponent, CajaSesionVista, CajaVista, MovimientoCajaUi,
  ArqueoCajaUi, AperturaCajaUi } from './caja-flujo-shell.component';

type Api<T> = { success: boolean; data: T };
type CuentaTraslado = {id:number;nombre:string;moneda:string};
type SolicitudTraslado = {cajaSesionId:number;cuentaId:number;haciaBanco:boolean;monto:number;referencia:string;clave:string};


@Component({
  selector: 'app-tesoreria-caja',
  standalone: true,
  imports: [FormsModule, CajaFlujoShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`:host{display:block;margin-block:1rem}.controls{display:flex;flex-wrap:wrap;gap:.7rem;align-items:end}
  .controls label{display:grid;gap:.25rem;min-width:0}.controls select,.controls input{max-width:100%;min-height:2.5rem}
  .controls button{min-height:2.5rem}`],
  template: `
  <section aria-label="Cajas de la empresa">
    <div class="controls">
      <label>Caja
        <select aria-label="Seleccionar caja" [ngModel]="caja()?.id ?? null" [disabled]="busy()" (ngModelChange)="seleccionar($event)">
          <option [ngValue]="null">Seleccionar caja</option>
          @for (item of cajas(); track item.id) { <option [ngValue]="item.id">{{item.nombre}}</option> }
        </select>
      </label>
      @if (ver() && crear()) {
        <label>Nueva caja <input maxlength="150" [(ngModel)]="nombre" placeholder="Nombre de la caja"></label>
        <button type="button" [disabled]="busy() || !nombre.trim()" (click)="crearCaja()">Crear caja</button>
      }
      @if (caja(); as c) {
        @if (actualizar()) {
          <button type="button" [disabled]="busy() || !!sesion() && sesion()?.estado !== 4"
            (click)="cambiarEstado(c)">{{c.estado === 2 ? 'Desactivar caja' : 'Activar caja'}}</button>
        }
      }
      <button type="button" [disabled]="busy() || !ver()" (click)="cargar()">Actualizar cajas</button>
    </div>
    @if (error()) { <p role="alert">{{error()}}</p> }
    @if (aviso()) { <p role="status">{{aviso()}}</p> }
    @if (caja()) {
      <app-caja-flujo-shell [caja]="caja()" [sesion]="sesion()" [puedeOperar]="ver() && !busy()"
        [permisoCrear]="crear()" [permisoActualizar]="actualizar()" [permisoCerrar]="cerrar()"
        (aperturaSolicitada)="abrir($event)" (movimientoSolicitado)="registrar($event)"
        (arqueoSolicitado)="cerrarSesion($event)" (accion)="cambiarPaso($event)" />
      <details (toggle)="historialAbierto($event)">
        <summary>Historial de la caja</summary>
        @if (historial().length === 0) { <p>No hay sesiones cargadas para esta caja.</p> }
        @for (h of historial(); track h.id) {
          <button type="button" [disabled]="busy()" (click)="leerSesion(h.id)">Turno {{h.id}} · {{etiquetaSesion(h.estado)}}</button>
        }
        @if (hayMas()) {
          <button type="button" [disabled]="busy()" (click)="cargarHistorial(false)">Ver sesiones anteriores</button>
        }
      </details>
      @if (puedeTrasladar() && sesion()?.estado === 2) {
        <details (toggle)="cuentasAbiertas($event)">
          <summary>Traslado entre caja y banco</summary>
          <div class="controls">
            <label>Sentido
              <select [ngModel]="haciaBanco" (ngModelChange)="haciaBanco=$event" [disabled]="busy() || trasladoPendiente() !== null">
                <option [ngValue]="true">De caja a banco</option>
                <option [ngValue]="false">De banco a caja</option>
              </select>
            </label>
            <label>Cuenta
              <select aria-label="Cuenta para traslado" [(ngModel)]="cuentaBanco" [disabled]="busy() || trasladoPendiente() !== null">
                <option [ngValue]="null">Seleccionar cuenta</option>
                @for (c of cuentasBanco(); track c.id) { <option [ngValue]="c.id">{{c.nombre}} ({{c.moneda}})</option> }
              </select>
            </label>
            @if (!busy() && cuentasBanco().length === 0) { <p role="status">No hay cuentas activas para el traslado.</p> }
            <label>Importe <input type="number" min=".01" step=".01" [(ngModel)]="montoTraslado" [disabled]="busy() || trasladoPendiente() !== null"></label>
            <label>Referencia <input maxlength="100" [(ngModel)]="refTraslado" [disabled]="busy() || trasladoPendiente() !== null"></label>
            <button type="button" [disabled]="busy() || !trasladoPendiente() && (!cuentaBanco || !montoTraslado || !refTraslado.trim())"
              (click)="trasladar()">{{trasladoPendiente() ? 'Reintentar el mismo traslado' : 'Registrar traslado'}}</button>
          </div>
        </details>
      }
      @if (sesion()?.estado === 4) {
        <button type="button" [disabled]="busy()" (click)="seleccionar(caja()?.id ?? null)">Volver a sesión activa</button>
      }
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
  readonly sesion=signal<CajaSesionVista|null>(null);
  readonly error=signal('');
  readonly aviso=signal('');
  readonly busy=signal(false);
  readonly ver=computed(()=>this.permisos.puede('Caja','Ver') && this.tenant.contextoVerificado()!==null);
  readonly crear=computed(()=>this.permisos.puede('Caja','Crear'));
  readonly actualizar=computed(()=>this.permisos.puede('Caja','Actualizar'));
  readonly cerrar=computed(()=>this.permisos.puede('Caja','Cerrar'));
  nombre='';
  private turno=0;
  constructor() {
    effect(()=>{
      const contexto=this.tenant.contextoVerificado();
      const autorizado=this.ver();
      this.turno++; this.busy.set(false);
      this.cajas.set([]); this.caja.set(null); this.sesion.set(null);
      this.error.set('');this.aviso.set('');this.nombre='';
      this.historial.set([]);this.hayMas.set(false);this.cuentasBanco.set([]);this.trasladoPendiente.set(null);
      this.cuentaBanco=null;this.montoTraslado=null;this.refTraslado='';
      if(contexto && autorizado) untracked(()=>this.cargar());
    });
  }
  cargar(): void {
    this.ejecutar(this.http.get<Api<CajaVista[]>>(this.api), (datos)=>{
      this.cajas.set(datos);
      const seleccionada=datos.find(x=>x.id===this.caja()?.id);
      if(seleccionada) this.seleccionar(seleccionada.id);
      else { this.caja.set(null);this.sesion.set(null); }
    });
  }
  seleccionar(id: number|null): void {
    if(this.busy()||!this.ver()) return;
    const caja=this.cajas().find(c=>c.id===id)??null;
    this.caja.set(caja);this.mostrarTurno(null);this.historial.set([]);this.hayMas.set(false);
    if(caja) this.ejecutar(this.http.get<Api<CajaSesionVista|null>>(`${this.api}/${caja.id}/sesiones/activa`),s=>this.mostrarTurno(s));
  }
  crearCaja(): void {
    if(!this.crear()||!this.nombre.trim()) return;
    this.ejecutar(this.http.post<Api<CajaVista>>(this.api,{nombre:this.nombre.trim()}),c=>{
      this.cajas.set([...this.cajas(),c]);this.nombre='';this.seleccionar(c.id);
    },'Caja creada.');
  }
  cambiarEstado(c: CajaVista): void {
    if(!this.actualizar()||c.id!==this.caja()?.id) return;
    const accion=c.estado===2?'desactivar':'activar';
    this.ejecutar(this.http.post<Api<CajaVista>>(`${this.api}/${c.id}/${accion}`,{}),r=>{
      this.cajas.set(this.cajas().map(x=>x.id===r.id?r:x)); this.seleccionar(r.id);
    },'Estado de la caja actualizado.');
  }
  abrir(d:AperturaCajaUi): void {
    const c=this.caja(); if(!c||!this.crear()||c.estado!==2||this.sesion()) return;
    this.ejecutar(this.http.post<Api<CajaSesionVista>>(`${this.api}/${c.id}/sesiones`,d),s=>this.sesion.set(s),'Sesión abierta.');
  }
  registrar(d:MovimientoCajaUi): void {
    if(!this.crear()||this.sesion()?.estado!==2||![1,2].includes(d.tipo)||!d.referencia) return;
    this.accionSesion('movimientos',d,'Movimiento registrado.');
  }
  cambiarPaso(a:CajaAccionUi): void {
    if(!this.actualizar()) return;
    if(a==='INICIAR_OPERACIONES'&&this.sesion()?.estado===1) this.accionSesion('operaciones',{},'Operaciones iniciadas.');
    if(a==='INICIAR_ARQUEO'&&this.sesion()?.estado===2) this.accionSesion('arqueo',{},'Arqueo iniciado.');
  }
  cerrarSesion(d:ArqueoCajaUi): void {
    if(!this.cerrar()||this.sesion()?.estado!==3) return;
    if(this.sesion()?.saldoEsperado!==d.saldoContado&&!d.observacionesArqueo.trim()){
      this.error.set('Indica el motivo del faltante o sobrante antes de cerrar.');return;
    }
    this.accionSesion('cierre',{saldoContado:d.saldoContado,observaciones:d.observacionesArqueo},'Sesión cerrada.');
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
  private mostrarTurno(s:CajaSesionVista|null):void{
    const anterior=this.sesion()?.id;
    this.sesion.set(s);
    this.trasladoPendiente.set(null);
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
  trasladar():void{
    const s=this.sesion(),ctx=this.tenant.contextoVerificado();
    if(!s||s.estado!==2||!ctx||!this.puedeTrasladar()||this.busy())return;
    const key=`qa-tesoreria-traslado:${ctx.empresaId}:${s.id}`;
    let dto:SolicitudTraslado|null=this.trasladoPendiente();
    try{
      const anterior=sessionStorage.getItem(key);
      if(!dto&&anterior)dto=JSON.parse(anterior) as SolicitudTraslado;
      if(!dto){
        if(!this.cuentaBanco||!this.cuentasBanco().some(x=>x.id===this.cuentaBanco)||!this.montoTraslado||
          this.montoTraslado<=0||!this.refTraslado.trim())return;
        dto={cajaSesionId:s.id,cuentaId:this.cuentaBanco,haciaBanco:this.haciaBanco,monto:this.montoTraslado,referencia:this.refTraslado.trim(),
          clave:globalThis.crypto.randomUUID()};
        sessionStorage.setItem(key,JSON.stringify(dto));
      }
    }catch{this.error.set('No se pudo recuperar la misma solicitud de traslado.');return;}
    if(dto.cajaSesionId!==s.id)return;
    this.trasladoPendiente.set(dto);
    this.ejecutar(this.http.post<{movimientoBancarioId:number}>(`${environment.apiUrl}/operaciones-bancarias/traslados-caja`,dto)
      .pipe(map(data=>({success:Number.isSafeInteger(data.movimientoBancarioId)&&data.movimientoBancarioId>0,data}))),()=>{
        try{sessionStorage.removeItem(key);}catch{/* El reintento exacto es seguro en el servidor. */}
        this.trasladoPendiente.set(null);this.montoTraslado=null;this.refTraslado='';
        this.ejecutar(this.http.get<Api<CajaSesionVista>>(`${this.api}/sesiones/${s.id}`),x=>this.sesion.set(x));
      },'Traslado confirmado.');
  }

  private accionSesion(ruta:string,datos:object,aviso:string):void {
    const s=this.sesion();if(!s)return;
    this.ejecutar(this.http.post<Api<CajaSesionVista>>(`${this.api}/sesiones/${s.id}/${ruta}`,datos),x=>this.mostrarTurno(x),aviso);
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
