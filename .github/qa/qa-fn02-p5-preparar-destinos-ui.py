from pathlib import Path

def reemplazar(ruta, viejo, nuevo):
    q=Path(ruta)
    s=q.read_text()
    assert s.count(viejo)==1, ruta
    q.write_text(s.replace(viejo,nuevo))

raiz='frontend/src/app'
p=raiz+'/core/models/factura.model.ts'
h='export interface RegistrarFacturaPago {'
reemplazar(p,h,h+'\n  cuentaBancariaDestinoId?: number;\n  cajaSesionDestinoId?: number;')
p=raiz+'/core/models/cuenta-por-pagar.model.ts'
h='export interface AplicarCuentaPorPagarDto {'
reemplazar(p,h,h+'\n  cuentaBancariaOrigenId?: number;\n  cajaSesionOrigenId?: number;')
p=raiz+'/features/facturas/factura-pagos.component.ts'
h="import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';"
reemplazar(p,h,h+"\nimport { DestinoTesoreriaComponent, SeleccionTesoreria } from '../../shared/tesoreria/destino-tesoreria.component';")
reemplazar(p,'imports: [ConsultaRegistroDirective,','imports: [ConsultaRegistroDirective, DestinoTesoreriaComponent,')
h='  metodoSeleccionado(): MetodoPago | undefined {'
reemplazar(p,h,r'''  destinoTesoreriaIncompleto=false;
  permiteCuentaTesoreria(): boolean {
    return this.permisos.puede('Finanzas','Crear') && this.permisos.puede('Finanzas','Ver')
      && !!this.metodoSeleccionado()?.requiereBanco && !!this.pago.bancoId;
  }
  permiteCajaTesoreria(): boolean {
    return this.permisos.puede('Caja','Crear') && this.permisos.puede('Caja','Ver')
      && (this.metodoSeleccionado()?.tipo ?? '').toLowerCase() === 'efectivo';
  }
  seleccionarDestinoTesoreria(d: SeleccionTesoreria): void {
    this.destinoTesoreriaIncompleto=!!d.pendiente;
    this.pago.cuentaBancariaDestinoId = this.permiteCuentaTesoreria() ? d.cuenta : undefined;
    this.pago.cajaSesionDestinoId = this.permiteCajaTesoreria() ? d.sesion : undefined;
  }
  limpiarDestinoTesoreria(): void {
    this.destinoTesoreriaIncompleto=false;
    this.pago.cuentaBancariaDestinoId=undefined;
    this.pago.cajaSesionDestinoId=undefined;
  }

'''+h)
h='    if (!factura || !empresa || !this.puedeRegistrar()) return;'
reemplazar(p,h,'    if (!factura || !empresa || !this.puedeRegistrar() || this.destinoTesoreriaIncompleto) return;')
h='  onMetodoPagoChange(): void {'
reemplazar(p,h,h+'\n    this.limpiarDestinoTesoreria();')
h='      bancoId: this.pago.bancoId || undefined,'
reemplazar(p,h,h+r'''
      cuentaBancariaDestinoId: this.permiteCuentaTesoreria() ? this.pago.cuentaBancariaDestinoId : undefined,
      cajaSesionDestinoId: this.permiteCajaTesoreria() ? this.pago.cajaSesionDestinoId : undefined,''')
p=raiz+'/features/facturas/factura-pagos.component.html'
h='[(ngModel)]="pago.bancoId" required'
reemplazar(p,h,'[(ngModel)]="pago.bancoId" (selectionChange)="limpiarDestinoTesoreria()" required')
reemplazar(p,'[disabled]="!puedeRegistrar()" (click)="registrarPago()"','[disabled]="!puedeRegistrar() || destinoTesoreriaIncompleto" (click)="registrarPago()"')
h='          <mat-form-field appearance="outline" class="observaciones">'
reemplazar(p,h,r'''          @if (permiteCuentaTesoreria() || permiteCajaTesoreria()) {
            <app-destino-tesoreria [permiteBanco]="permiteCuentaTesoreria()" [permiteCaja]="permiteCajaTesoreria()"
              [identidad]="item.id" [moneda]="item.moneda" [banco]="pago.bancoId" [inactivo]="guardando() || pagoPendiente()"
              [cuentaElegida]="pago.cuentaBancariaDestinoId" [sesionElegida]="pago.cajaSesionDestinoId"
              (seleccion)="seleccionarDestinoTesoreria($event)" />
          }
'''+h)
p=raiz+'/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts'
h="import { AppAlertService } from '../../../shared/alerts/app-alert.service';"
reemplazar(p,h,h+"\nimport { DestinoTesoreriaComponent, SeleccionTesoreria } from '../../../shared/tesoreria/destino-tesoreria.component';")
reemplazar(p,'    MatTableModule\n','    MatTableModule, DestinoTesoreriaComponent\n')
h='                <button mat-flat-button color="primary" type="button" (click)="registrarAplicacion()"'
reemplazar(p,h,r'''                @if (aplicacion.tipo === 1 && (permiteBancoTesoreria() || permiteCajaTesoreria())) {
                  <app-destino-tesoreria [permiteBanco]="permiteBancoTesoreria()" [permiteCaja]="permiteCajaTesoreria()"
                    [moneda]="cuenta.moneda" [identidad]="cuenta.id" [salida]="true" [inactivo]="operando() || aplicacionPendiente(cuenta.id)"
                    [cuentaElegida]="destinoTesoreria.cuenta" [sesionElegida]="destinoTesoreria.sesion" (seleccion)="destinoTesoreria=$event" />
                }
'''+h)
h='  registrarAplicacion(): void {'
reemplazar(p,h,r'''  destinoTesoreria: SeleccionTesoreria = {};
  permiteBancoTesoreria(): boolean {
    return this.permisos.puede('Finanzas','Crear') && this.permisos.puede('Finanzas','Ver');
  }
  permiteCajaTesoreria(): boolean {
    return this.permisos.puede('Caja','Crear') && this.permisos.puede('Caja','Ver');
  }

'''+h)
h="    this.aplicacion = { tipo: 1, monto: null, referenciaExterna: '' };"
reemplazar(p,h,h+'\n    this.destinoTesoreria={};')
h='[(ngModel)]="aplicacion.tipo"'
reemplazar(p,h,h+' (selectionChange)="destinoTesoreria={}"')
h='    const {tipo,monto,referenciaExterna} = this.aplicacion;'
reemplazar(p,h,h+"\n    if(tipo===1 && this.destinoTesoreria.pendiente){this.notificar('Selecciona la cuenta o el turno antes de aplicar.');return;}")
h='fechaAplicacionUtc:new Date().toISOString() };'
reemplazar(p,h,r'''fechaAplicacionUtc:new Date().toISOString(),
      cuentaBancariaOrigenId: tipo === 1 && this.permiteBancoTesoreria() ? this.destinoTesoreria.cuenta : undefined,
      cajaSesionOrigenId: tipo === 1 && this.permiteCajaTesoreria() ? this.destinoTesoreria.sesion : undefined };''')

p=Path(raiz+'/shared/tesoreria/destino-tesoreria.component.ts')
assert not p.exists()
p.parent.mkdir(parents=True,exist_ok=True)
p.write_text(r"""import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, Input, Output, EventEmitter, inject, OnChanges, SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { TenantContextService } from '../../core/auth/tenant-context.service';
type Cuenta = {id:number;nombre:string;bancoId:number;moneda:string};
type Caja = {id:number;nombre:string;sesionActivaId:number|null};
export type SeleccionTesoreria = {cuenta?:number;sesion?:number;pendiente?:boolean};
type ModoTesoreria = 'ninguno'|'banco'|'caja';

@Component({
  selector:'app-destino-tesoreria',
  standalone:true,
  imports:[FormsModule],
  changeDetection:ChangeDetectionStrategy.OnPush,
  styles:[`:host{display:block;min-width:0}.destino{display:flex;gap:.7rem;flex-wrap:wrap;align-items:end}
    label{display:grid;gap:.2rem;max-width:100%}select{max-width:100%;min-height:2.5rem}`],
  template:`
  <fieldset>
    <legend>Tesorería (opcional)</legend>
    <div class="destino">
      <label>{{salida ? 'Origen del pago' : 'Destino del cobro'}}
        <select [ngModel]="modo()" [disabled]="inactivo" (ngModelChange)="activar($event)" [ngModelOptions]="{standalone:true}">
          <option value="ninguno">{{salida ? 'Solo CxP, sin salida de fondos' : 'Solo CxC, sin ingreso en tesorería'}}</option>
          @if(permiteBanco){<option value="banco">Cuenta bancaria</option>}
          @if(permiteCaja){<option value="caja">Sesión de caja</option>}
        </select>
      </label>
      @if(modo()==='banco'){
        <label>Cuenta
          <select [disabled]="inactivo || cargando()" [ngModel]="cuentaElegida||null" (ngModelChange)="elegir($event)" [ngModelOptions]="{standalone:true}">
            <option [ngValue]="null">Seleccionar cuenta</option>
            @for(c of cuentas();track c.id){<option [ngValue]="c.id">{{c.nombre}} ({{c.moneda}})</option>}
          </select>
        </label>
      }
      @if(modo()==='caja'){
        <label>Turno de caja
          <select [disabled]="inactivo || cargando()" [ngModel]="sesionElegida||null" (ngModelChange)="elegir($event)" [ngModelOptions]="{standalone:true}">
            <option [ngValue]="null">Seleccionar turno</option>
            @for(c of cajas();track c.id){<option [ngValue]="c.sesionActivaId">{{c.nombre}} · turno {{c.sesionActivaId}}</option>}
          </select>
        </label>
      }
    </div>
    @if(cargando()){<small role="status">Consultando destinos de la empresa…</small>}
    @if(estado()){<small role="status">{{estado()}}</small>}
  </fieldset>`
})
export class DestinoTesoreriaComponent implements OnChanges{
  private readonly http=inject(HttpClient);
  private readonly destroy=inject(DestroyRef);
  private readonly tenant=inject(TenantContextService);
  private sec=0;
  @Input() moneda='';
  @Input() banco?:number;
  @Input() identidad?:number;
  @Input() permiteBanco=false;
  @Input() permiteCaja=false;
  @Input() salida=false;
  @Input() inactivo=false;
  @Input() cuentaElegida?:number;
  @Input() sesionElegida?:number;
  @Output() readonly seleccion=new EventEmitter<SeleccionTesoreria>();
  readonly modo=signal<ModoTesoreria>('ninguno');
  readonly cuentas=signal<Cuenta[]>([]);
  readonly cajas=signal<Caja[]>([]);
  readonly cargando=signal(false);
  readonly estado=signal('');
  ngOnChanges(c:SimpleChanges):void{
    if(c['identidad']||c['moneda']||c['banco']||c['permiteBanco']||c['permiteCaja']){
      this.sec++;this.modo.set('ninguno');this.cuentas.set([]);this.cajas.set([]);this.cargando.set(false);this.estado.set('');
    }
  }
  activar(m:ModoTesoreria):void{
    if(this.inactivo||m==='banco'&&!this.permiteBanco||m==='caja'&&!this.permiteCaja)return;
    const contexto=this.tenant.contextoVerificado();
    if(!contexto)return;
    const seq=++this.sec;
    this.modo.set(m);this.cuentas.set([]);this.cajas.set([]);this.estado.set('');this.seleccion.emit({pendiente:m!=='ninguno'});
    this.cargando.set(m!=='ninguno');
    const actual=()=>seq===this.sec&&this.tenant.contextoVerificado()===contexto;
    const fallo=()=>{if(actual()){this.estado.set('No se pudo consultar Tesorería.');this.cargando.set(false);}};
    if(m==='banco'){
      this.http.get<Cuenta[]>(`${environment.apiUrl}/cuentas-bancarias/activas`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:rows=>{
          if(!actual())return;
          if(!Array.isArray(rows)){fallo();return;}
          this.cuentas.set(rows.filter(x=>x.moneda===this.moneda&&(!this.banco||x.bancoId===this.banco)));
          this.cargando.set(false); if(!this.cuentas().length)this.estado.set('No hay cuentas activas en esta moneda.');
        },error:fallo
      });
    }
    if(m==='caja'){
      this.http.get<{success:boolean;data:Caja[]}>(`${environment.apiUrl}/cajas`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:r=>{
          if(!actual())return;
          if(!r.success||!Array.isArray(r.data)){fallo();return;}
          this.cajas.set(r.data.filter(x=>x.sesionActivaId));
          this.cargando.set(false);if(!this.cajas().length)this.estado.set('No hay turnos activos.');
        },error:fallo
      });
    }
  }
  elegir(id:number|null):void{
    if(this.inactivo||this.cargando())return;
    if(this.modo()==='banco'&&id&&this.cuentas().some(c=>c.id===id))this.seleccion.emit({cuenta:id});
    else if(this.modo()==='caja'&&id&&this.cajas().some(c=>c.sesionActivaId===id))this.seleccion.emit({sesion:id});
    else this.seleccion.emit({pendiente:this.modo()!=='ninguno'});
  }
}
""")
