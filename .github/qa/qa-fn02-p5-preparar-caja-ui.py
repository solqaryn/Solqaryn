from pathlib import Path

def reemplazar(ruta, viejo, nuevo):
    p=Path(ruta)
    txt=p.read_text()
    assert txt.count(viejo)==1, ruta
    p.write_text(txt.replace(viejo,nuevo))

raiz='frontend/src/app/features'
p=raiz+'/finanzas/finanzas.component.ts'
h="import { FinanzasService } from '../../services/finanzas.service';"
reemplazar(p,h,h+"\nimport { TesoreriaCajaComponent } from '../caja/tesoreria-caja.component';")
h='MatDialogModule, MetodoPagoSelectComponent\n'
reemplazar(p,h,'MatDialogModule, MetodoPagoSelectComponent, TesoreriaCajaComponent\n')
h="  readonly esAdministrador = this.permisosRuntime.esAdministrador;"
reemplazar(p,h,h+"""
  readonly verCaja = computed(() => this.tenant.contextoVerificado() !== null && this.permisosRuntime.puede('Caja', 'Ver'));
  readonly abrirPanelCaja = signal(false);
""")
p=raiz+'/finanzas/finanzas.component.html'
h="<h1 class=\"page-title\">{{ esAdministrador() ? 'Finanzas' : 'Mis finanzas' }}</h1>"
reemplazar(p,h,h+"""
@if (verCaja()) {
  <button mat-stroked-button type="button" (click)="abrirPanelCaja.set(!abrirPanelCaja())"
    [attr.aria-expanded]="abrirPanelCaja()">Caja y turnos</button>
  @if (abrirPanelCaja()) { <app-tesoreria-caja /> }
}
""")
p=raiz+'/caja/caja-flujo-shell.component.ts'
h='  @Input() puedeOperar = false;'
reemplazar(p,h,h+"""
  @Input() permisoCrear: boolean | null = null;
  @Input() permisoActualizar: boolean | null = null;
  @Input() permisoCerrar: boolean | null = null;
  get crearHabilitado(): boolean { return this.puedeOperar && (this.permisoCrear ?? true); }
  get actualizarHabilitado(): boolean { return this.puedeOperar && (this.permisoActualizar ?? true); }
  get cerrarHabilitado(): boolean { return this.puedeOperar && (this.permisoCerrar ?? true); }
""")
for a,b in [
    ('!puedeOperar || aperturaForm.invalid','!crearHabilitado || aperturaForm.invalid'),
    ('!puedeOperar || movimientoForm.invalid','!crearHabilitado || movimientoForm.invalid'),
    ("!puedeOperar\" (click)=\"accion.emit('INICIAR_OPERACIONES')","!actualizarHabilitado\" (click)=\"accion.emit('INICIAR_OPERACIONES')"),
    ("!puedeOperar\" (click)=\"accion.emit('INICIAR_ARQUEO')","!actualizarHabilitado\" (click)=\"accion.emit('INICIAR_ARQUEO')"),
    ('!puedeOperar || arqueoForm.invalid','!cerrarHabilitado || arqueoForm.invalid'),
    ('!this.puedeOperar || !this.montoNoNegativo(this.fondoInicial)','!this.crearHabilitado || !this.montoNoNegativo(this.fondoInicial)'),
    ('!this.puedeOperar || this.tipoMovimientoSeleccionado','!this.crearHabilitado || this.tipoMovimientoSeleccionado'),
    ('!this.puedeOperar || !this.montoNoNegativo(this.saldoContado)','!this.cerrarHabilitado || !this.montoNoNegativo(this.saldoContado)'),
    ('El cierre permanece separado del registro de arqueo.','Al cerrar se guarda el saldo contado y no se admiten nuevos movimientos.'),
    ('>Registrar arqueo</button>','>Confirmar cierre de sesión</button>'),
]:
    reemplazar(p,a,b)
h="""              <button mat-flat-button type="button" [disabled]="!puedeOperar || !montoNoNegativo(saldoContado)" (click)="accion.emit('CERRAR')">Cerrar sesión</button>"""
reemplazar(p,h,'')
reemplazar(p,"@for (tipo of tiposMovimiento; track tipo)","@for (tipo of tiposMovimiento.slice(0, 2); track tipo)")

p=Path(raiz+'/caja/tesoreria-caja.component.ts')
assert not p.exists()
p.write_text(r"""import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ChangeDetectionStrategy, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { CajaAccionUi, CajaFlujoShellComponent, CajaSesionVista, CajaVista, MovimientoCajaUi,
  ArqueoCajaUi, AperturaCajaUi } from './caja-flujo-shell.component';

type Api<T> = { success: boolean; data: T };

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
    this.caja.set(caja);this.sesion.set(null);
    if(caja) this.ejecutar(this.http.get<Api<CajaSesionVista|null>>(`${this.api}/${caja.id}/sesiones/activa`),s=>this.sesion.set(s));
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
  private accionSesion(ruta:string,datos:object,aviso:string):void {
    const s=this.sesion();if(!s)return;
    this.ejecutar(this.http.post<Api<CajaSesionVista>>(`${this.api}/sesiones/${s.id}/${ruta}`,datos),x=>this.sesion.set(x),aviso);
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
""")
