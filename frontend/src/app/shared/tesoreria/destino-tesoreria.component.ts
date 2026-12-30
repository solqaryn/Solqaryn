import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, Input, Output, EventEmitter, inject, OnChanges, SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { TenantContextService } from '../../core/auth/tenant-context.service';
type Cuenta = {id:number;nombre:string;bancoId:number;moneda:string;monedaEspecificacionId?:number|null};
type Caja = {id:number;nombre:string;sesionActivaId:number|null};
export type SeleccionTesoreria = {cuenta?:number;sesion?:number;pendiente?:boolean;monedaCuenta?:string};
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
  @Input() permiteFx=false;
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
    if(c['identidad']||c['moneda']||c['banco']||c['permiteBanco']||c['permiteCaja']||c['permiteFx']){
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
          this.cuentas.set(rows.filter(x=>(x.moneda===this.moneda||(this.permiteFx&&/^[A-Z]{3}$/.test(x.moneda)&&Number.isSafeInteger(x.monedaEspecificacionId)&&x.monedaEspecificacionId!>0))&&(!this.banco||x.bancoId===this.banco)));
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
    if(this.modo()==='banco'&&id&&this.cuentas().some(c=>c.id===id)){
      const c=this.cuentas().find(x=>x.id===id)!;
      this.seleccion.emit(c.moneda===this.moneda?{cuenta:id}:{cuenta:id,monedaCuenta:c.moneda});
    }
    else if(this.modo()==='caja'&&id&&this.cajas().some(c=>c.sesionActivaId===id))this.seleccion.emit({sesion:id});
    else this.seleccion.emit({pendiente:this.modo()!=='ninguno'});
  }
}
