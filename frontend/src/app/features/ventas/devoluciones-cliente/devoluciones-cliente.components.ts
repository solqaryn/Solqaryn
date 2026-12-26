import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { AperturaRutaInstitucionalDirective } from '../../../shared/modal-institucional/apertura-ruta-institucional.directive';
import { descartarRutaInstitucional } from '../../../shared/modal-institucional/descarte-ruta-institucional';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { CommonModule } from '@angular/common';
import { FeedbackStateComponent } from '../../../shared/feedback-state/feedback-state.component';
import { idComercial, paginaComercial, puedeCambiarPagina } from '../../../shared/detalle-documental/pagina-comercial';
import { DetalleDocumentalConsulta } from '../../../shared/detalle-documental/detalle-documental-consulta';
import { Component, DestroyRef, OnInit, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import {
  CreateDevolucionCliente,
  ConfirmarDevolucionFisica,
  OpcionLineaDevolucionCliente,
  OpcionesDevolucionFisica,
  DevolucionCliente,
  EstadoDevolucionCliente,
  TipoResolucionDevolucionCliente
} from '../../../core/models/devolucion-cliente.model';
import { DevolucionClienteService } from '../../../services/devolucion-cliente.service';

const UI = [CommonModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule];

@Component({
  selector: 'app-devoluciones-cliente-list', standalone: true, imports: [FechaRegionalPipe, NumeroRegionalPipe, ...UI, RouterLink, AperturaRutaInstitucionalDirective],
  template: `
  <section class="page-shell" aria-labelledby="returns-title">
    <header class="page-header"><div><p class="eyebrow">Ventas</p><h1 id="returns-title">Devoluciones de clientes</h1><p>Consulta borradores, confirmaciones y anulaciones sin alterar el contrato de la venta original.</p></div>
      @if (puedeCrear()) {<button type="button" mat-flat-button appAperturaRutaInstitucional="/devoluciones-clientes/nueva" moduloApertura="Ventas" accionApertura="Crear" data-testid="nueva-devolucion-cliente"><mat-icon>assignment_return</mat-icon>Nueva devolución</button>}
    </header>
    <mat-card><mat-card-content>
      <div class="filters">
        <mat-form-field appearance="outline"><mat-label>Venta ID</mat-label><input matInput type="number" min="1" [value]="ventaIdTexto" (input)="actualizarVentaId($any($event.target).value, $any($event.target).validity.badInput)"></mat-form-field>
        <mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select [value]="estado" (selectionChange)="estado=$event.value;aplicar()"><mat-option value="">Todos</mat-option><mat-option value="Borrador">Borrador</mat-option><mat-option value="Confirmada">Confirmada</mat-option><mat-option value="Anulada">Anulada</mat-option></mat-select></mat-form-field>
        <button mat-stroked-button type="button" (click)="aplicar()"><mat-icon>filter_alt</mat-icon>Aplicar</button><button mat-button type="button" (click)="limpiar()">Limpiar</button>
      </div>
      @if (error()) {<div class="state error" role="alert">{{error()}} <button mat-button (click)="cargar()">Reintentar</button></div>}
      @else if (loading()) {<div class="state" role="status" aria-busy="true"><mat-spinner diameter="34"></mat-spinner>Cargando devoluciones…</div>}
      @else {<div class="table-wrap" role="region" aria-label="Tabla de devoluciones de clientes" tabindex="0"><table><thead><tr><th>ID</th><th>Venta</th><th>Factura</th><th>Estado</th><th>Monto ref.</th><th>Fecha</th><th></th></tr></thead><tbody>
        @for (item of items(); track item.id) {<tr><td>#{{item.id}}</td><td>#{{item.ventaId}}</td><td>{{item.facturaId ? '#'+item.facturaId : '—'}}</td><td><span class="status">{{estadoNombre(item.estado)}}</span></td><td>{{item.montoReferencia | numeroRegional:'1.2-2'}}</td><td>{{item.fechaCreacion | fechaRegional:'short'}}</td><td><a mat-icon-button [routerLink]="['/devoluciones-clientes',item.id]" [attr.aria-label]="'Ver devolución '+item.id"><mat-icon>visibility</mat-icon></a></td></tr>}
        @empty {<tr><td colspan="7" class="empty">No hay devoluciones para los filtros seleccionados.</td></tr>}
      </tbody></table></div><footer class="pager"><span>{{total()}} registro(s)</span><div><button mat-button [disabled]="page<=1" (click)="irPagina(page-1)">Anterior</button><span>Página {{page}}</span><button mat-button [disabled]="page*pageSize>=total()" (click)="irPagina(page+1)">Siguiente</button></div></footer>}
    </mat-card-content></mat-card>
  </section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.page-shell{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1rem;max-width:1180px;margin:0 auto}.page-header{display:flex;justify-content:space-between;gap:1rem;align-items:flex-start}.eyebrow{margin:0;text-transform:uppercase;font-size:.75rem;letter-spacing:.08em;font-weight:700;opacity:.7}h1{margin:.2rem 0}.filters{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}.state{min-height:100px;display:flex;gap:.75rem;align-items:center;justify-content:center}.error{color:var(--mat-sys-error,#b3261e)}.table-wrap{overflow:auto;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse}th,td{padding:.8rem;border-bottom:1px solid rgba(127,127,127,.2);text-align:left;white-space:nowrap}.status{padding:.2rem .55rem;border-radius:999px;background:rgba(127,127,127,.15)}.empty{text-align:center;padding:2rem}.pager,.pager div{display:flex;justify-content:space-between;gap:.5rem;align-items:center}.pager{padding-top:1rem;flex-wrap:wrap}.pager div{min-width:0;max-width:100%;flex-wrap:wrap}@media(max-width:680px){.page-header{flex-direction:column}.pager{align-items:flex-start;flex-direction:column}}`]
})
export class DevolucionesClienteListComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private listRequest?: Subscription;

  private readonly service=inject(DevolucionClienteService); private readonly permisos=inject(PermisosRuntimeService);
  readonly items=signal<DevolucionCliente[]>([]); readonly loading=signal(false); readonly error=signal(''); readonly total=signal(0); readonly puedeCrear=computed(()=>this.permisos.puede('Ventas','Ver')&&this.permisos.puede('Ventas','Crear'));
  page=1;pageSize=20;ventaId:number|null=null;ventaIdTexto='';estado:''|'Borrador'|'Confirmada'|'Anulada'='';
  ngOnInit():void{this.cargar();}
  cargar(): void {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.items.set([]);
    this.total.set(0);
    const fail = () => {
      this.error.set('No fue posible cargar las devoluciones de clientes.');
      this.loading.set(false);
    };
    const filtro = { page: this.page, pageSize: this.pageSize, ventaId: this.ventaId, estado: this.estado || null };
    if (!this.permisos.puede('Ventas','Ver') || !idComercial(filtro.page) || filtro.pageSize !== 20) {
      fail();
      return;
    }
    if (filtro.ventaId !== null && !idComercial(filtro.ventaId)) {
      this.error.set('El identificador de venta debe ser un entero positivo válido.');
      this.loading.set(false);
      return;
    }
    if (filtro.estado !== null && !['Borrador','Confirmada','Anulada'].includes(filtro.estado)) {
      fail();
      return;
    }
    const request = new Subscription();
    this.listRequest = request;
    request.add(this.service.getPaged(filtro).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!this.permisos.puede('Ventas','Ver')) { fail(); return; }
        const page = paginaComercial(response,filtro.page,filtro.pageSize,row =>
          idComercial(row.ventaId) && (row.facturaId == null || idComercial(row.facturaId)) &&
          Number.isFinite(row.montoReferencia) && row.montoReferencia >= 0 && typeof row.fechaCreacion === 'string' && Number.isFinite(Date.parse(row.fechaCreacion)) && ['Borrador','Confirmada','Anulada'].includes(this.estadoNombre(row.estado)) &&
          (filtro.ventaId === null || row.ventaId === filtro.ventaId) &&
          (filtro.estado === null || this.estadoNombre(row.estado) === filtro.estado));
        if (!page) {
          fail();
          return;
        }
        if (filtro.page > 1 && filtro.page > page.totalPages) { this.page = 1; this.cargar(); return; }
        this.items.set(page.items);
        this.total.set(page.totalCount);
        this.loading.set(false);
      },
      error: fail,
      complete: () => { if (!request.closed && this.listRequest === request && this.loading()) fail(); }
    }));
  }
  aplicar():void{this.page=1;this.cargar();}
  irPagina(v:number):void{if(this.loading()||this.error()||!puedeCambiarPagina(v,this.pageSize,this.total()))return;this.page=v;this.cargar();}
  actualizarVentaId(v:string, entradaInvalida=false):void{this.ventaIdTexto=v;this.ventaId=entradaInvalida?NaN:v===''?null:/^\d+$/.test(v)?Number(v):NaN;}
  limpiar():void{this.actualizarVentaId('');this.estado='';this.aplicar();} estadoNombre(v:EstadoDevolucionCliente):string{return v===1?'Borrador':v===2?'Confirmada':v===3?'Anulada':String(v);}
}

@Component({
  selector:'app-devolucion-cliente-form',standalone:true,imports:[...UI,ReactiveFormsModule],
  template:`@if (!contextoVigente()) { <p role="alert">La empresa o los permisos cambiaron. Vuelve a abrir el formulario.</p> } @else {<section class="page-shell"><header class="page-header"><div><p class="eyebrow">Ventas</p><h1>Nueva devolución de cliente</h1><p>Registra únicamente líneas reales de la venta. La confirmación se realiza después desde el detalle.</p></div><button mat-stroked-button type="button" (click)="volver()"><mat-icon>arrow_back</mat-icon>Volver</button></header>
  <form [formGroup]="form" (ngSubmit)="guardar()" class="form-grid" novalidate>
    <mat-form-field appearance="outline"><mat-label>Venta ID</mat-label><input matInput type="number" min="1" formControlName="ventaId" data-testid="devolucion-venta-id"><mat-error>Venta requerida.</mat-error></mat-form-field>
    <mat-form-field appearance="outline"><mat-label>Factura ID (opcional)</mat-label><input matInput type="number" min="1" formControlName="facturaId"></mat-form-field>
    <mat-form-field class="span-2" appearance="outline"><mat-label>Observaciones</mat-label><textarea matInput rows="2" maxlength="1000" formControlName="observaciones"></textarea></mat-form-field>
    <div class="span-2 toolbar"><h2>Detalle</h2><button mat-stroked-button type="button" (click)="agregarDetalle()" [disabled]="saving()||incierto()"><mat-icon>add</mat-icon>Agregar línea</button></div>
    <div class="span-2 lines" formArrayName="detalles">@for(g of detalles.controls;track $index;let i=$index){<article class="line" [formGroupName]="i"><mat-form-field appearance="outline"><mat-label>Venta detalle ID</mat-label><input matInput type="number" min="1" formControlName="ventaDetalleId"></mat-form-field><mat-form-field appearance="outline"><mat-label>Cantidad</mat-label><input matInput type="number" min="1" formControlName="cantidad"></mat-form-field><mat-form-field appearance="outline"><mat-label>Resolución</mat-label><mat-select formControlName="resolucion"><mat-option [value]="1">Reintegro</mat-option><mat-option [value]="2">Cambio</mat-option><mat-option [value]="3">Crédito a favor</mat-option></mat-select></mat-form-field><button mat-icon-button type="button" (click)="quitarDetalle(i)" [disabled]="saving()||incierto()" aria-label="Quitar línea"><mat-icon>delete</mat-icon></button></article>}</div>
    @if(error()){<div class="span-2 state error" role="alert" data-testid="devolucion-cliente-error">{{error()}}</div>}
    <div class="span-2 actions"><button mat-button type="button" (click)="volver()">Cancelar</button><button mat-flat-button type="submit" [disabled]="saving()||(!incierto()&&(form.invalid||detalles.length===0))" data-testid="guardar-devolucion-cliente">@if(saving()){<mat-spinner diameter="20"></mat-spinner>}@else{<mat-icon>save</mat-icon>}{{incierto()?'Reintentar el mismo envío':'Guardar borrador'}}</button></div>
  </form></section>}`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles:[`.page-shell{display:grid;gap:1rem;max-width:980px;margin:0 auto}.page-header,.toolbar,.actions,.line{display:flex;gap:1rem;align-items:center;justify-content:space-between}.page-header{align-items:flex-start}.eyebrow{margin:0;text-transform:uppercase;font-size:.75rem;letter-spacing:.08em;font-weight:700;opacity:.7}h1{margin:.2rem 0}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.span-2{grid-column:1/-1}.lines{display:grid;gap:.75rem}.line{padding:1rem;border:1px solid rgba(127,127,127,.2);border-radius:12px}.line mat-form-field{flex:1}.error{color:var(--mat-sys-error,#b3261e)}@media(max-width:760px){.form-grid{grid-template-columns:1fr}.span-2{grid-column:1}.line,.page-header{flex-direction:column;align-items:stretch}}`]
})
export class DevolucionClienteFormComponent implements OnInit {
  private readonly fb=inject(FormBuilder);
  private readonly service=inject(DevolucionClienteService);
  private readonly router=inject(Router);
  private readonly route=inject(ActivatedRoute);
  private readonly destroyRef=inject(DestroyRef);
  private readonly tenant=inject(TenantContextService);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly alerts=inject(AppAlertService);
  private readonly contextoInicial=this.tenant.contextoVerificado();
  contextoVigente():boolean {
    return !this.destroyRef.destroyed&&!!this.contextoInicial&&this.contextoInicial===this.tenant.contextoVerificado()&&
      this.permisos.puede('Ventas','Crear');
  }
  private intento?: { key:string; signature:string; payload:CreateDevolucionCliente };
  readonly saving=signal(false);
  readonly error=signal('');
  readonly incierto=signal(false);
  readonly form=this.fb.group({ventaId:[null as number|null,[Validators.required,Validators.min(1)]],facturaId:[null as number|null,[Validators.min(1)]],observaciones:['',[Validators.maxLength(1000)]],detalles:this.fb.array([])});
  get detalles():FormArray{return this.form.controls.detalles as FormArray;}

  ngOnInit():void {
    const raw=this.route.snapshot.queryParamMap.get('ventaId');
    if(raw && /^[1-9][0-9]{0,9}$/.test(raw)&&idComercial(Number(raw))) this.form.controls.ventaId.setValue(Number(raw));
    this.agregarDetalle();
  }

  agregarDetalle():void {
    if(this.saving()||this.incierto()) return;
    this.detalles.push(this.fb.group({ventaDetalleId:[null,[Validators.required,Validators.min(1)]],cantidad:[1,[Validators.required,Validators.min(1)]],resolucion:[1,[Validators.required]]}));
  }

  quitarDetalle(i:number):void {
    if(!this.saving()&&!this.incierto()&&Number.isInteger(i)&&i>=0&&i<this.detalles.length&&this.detalles.length>1) this.detalles.removeAt(i);
  }

  private generarClave():string {
    const uuid=globalThis.crypto?.randomUUID?.();
    return 'devolucion-cliente:'+(uuid??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));
  }

  private valor():CreateDevolucionCliente|null {
    if(this.form.invalid||!this.detalles.length){this.form.markAllAsTouched();return null;}
    const raw=this.form.getRawValue();
    const ventaId=raw.ventaId,facturaId=raw.facturaId??null;
    const lines=this.detalles.getRawValue() as {ventaDetalleId:unknown;cantidad:unknown;resolucion:unknown}[];
    if(!idComercial(ventaId)||(facturaId!==null&&!idComercial(facturaId))) return null;
    const used=new Set<number>(),detalles:CreateDevolucionCliente['detalles']=[];
    for(const l of lines){
      if(!idComercial(l.ventaDetalleId)||!idComercial(l.cantidad)||used.has(l.ventaDetalleId)||
          (l.resolucion!==1&&l.resolucion!==2&&l.resolucion!==3)) return null;
      used.add(l.ventaDetalleId);
      detalles.push({ventaDetalleId:l.ventaDetalleId,cantidad:l.cantidad,resolucion:l.resolucion});
    }
    detalles.sort((a,b)=>a.ventaDetalleId-b.ventaDetalleId);
    return {ventaId,facturaId,observaciones:raw.observaciones?.trim()||null,detalles};
  }

  async guardar():Promise<void> {
    if(!this.contextoVigente())return;
    if(this.saving()) return;
    const reintento=this.incierto(), anterior=this.intento, previo=JSON.stringify(this.form.getRawValue());
    const payload=reintento?anterior?.payload:this.valor();
    if(!payload){this.error.set('Verifica los identificadores, las cantidades y las líneas sin duplicados.');return;}
    const signature=JSON.stringify(payload);
    this.saving.set(true);
    const confirmado=await this.alerts.confirmar({titulo:'Confirmar creación',
      mensaje:reintento?'¿Deseas reintentar la devolución original?':'¿Deseas guardar el borrador de devolución del cliente?',
      detalle:'No se confirmará la devolución ni se modificará inventario o saldo al guardar.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||!this.contextoVigente()||reintento!==this.incierto()||anterior!==this.intento||
       previo!==JSON.stringify(this.form.getRawValue())){this.saving.set(false);return;}
    if(!reintento&&this.intento?.signature!==signature)this.intento={payload,signature,key:this.generarClave()};
    const intento=this.intento;if(!intento){this.saving.set(false);return;}
    this.error.set('');
    this.form.disable({emitEvent:false});
    const noVerificado=()=>{
      if(!this.contextoVigente()||!this.saving()) return;
      this.incierto.set(true);
      this.saving.set(false);
      this.error.set('No se pudo confirmar el guardado. Reintenta el mismo envío sin cambiar sus datos.');
    };
    this.service.create(intento.payload,intento.key).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{
        if(!this.contextoVigente()||!this.saving()) return;
        const d=r?.data;
        if(r?.success===true&&d&&idComercial(d.id)&&d.ventaId===intento.payload.ventaId&&
            (d.facturaId??null)===(intento.payload.facturaId??null)){
          this.incierto.set(true);
          void this.router.navigate(['/devoluciones-clientes',d.id]).then(ok=>{
            if(!this.destroyRef.destroyed&&!ok) noVerificado();
          },()=>{if(!this.destroyRef.destroyed) noVerificado();});
          return;
        }
        noVerificado();
      },
      error:e=>{
        if(!this.contextoVigente())return;
        const status=e?.status;
        if(!reintento&&[400,401,403,404,422].includes(status)){
          this.saving.set(false);
          this.form.enable({emitEvent:false});
          this.error.set('No fue posible guardar la devolución. Verifica la venta, la factura y las cantidades antes de reenviar.');
        }else noVerificado();
      },
      complete:()=>{if(!this.incierto()) noVerificado();}
    });
  }

  async volver(): Promise<void> {
    await descartarRutaInstitucional(this.saving, () => this.contextoVigente(),
      () => JSON.stringify([this.incierto(),this.form.getRawValue()]),this.alerts,
      () => this.router.navigate(['/devoluciones-clientes']));
  }
}

interface DestinoDevolucionEdicion {
  detalleId: number; disposicion: number; cantidad: number;
  almacen: number; ubicacion: number; partidas: Record<number, number>;
}

@Component({
  selector:'app-devolucion-cliente-detail',standalone:true,imports:[FechaRegionalPipe, NumeroRegionalPipe, ...UI,RouterLink,FeedbackStateComponent],
  template:`<section class="page-shell">@if(loading()){<app-feedback-state type="loading" title="Cargando devolución de cliente"></app-feedback-state>}@else if(error()){<app-feedback-state type="error" [title]="error()">@if(reintentable()){<button mat-button type="button" (click)="cargar()">Reintentar</button>}<a mat-stroked-button routerLink="/devoluciones-clientes">Volver</a></app-feedback-state>}@else if(item();as d){<header class="page-header"><div><p class="eyebrow">Ventas</p><h1>Devolución #{{d.id}}</h1><p>Venta #{{d.ventaId}} · Estado {{estadoNombre(d.estado)}}</p></div><a mat-stroked-button routerLink="/devoluciones-clientes"><mat-icon>arrow_back</mat-icon>Volver</a></header><mat-card><mat-card-content><div class="summary"><div><small>Factura</small><strong>{{d.facturaId?'#'+d.facturaId:'Sin factura asociada'}}</strong></div><div><small>Monto referencia</small><strong>{{d.montoReferencia| numeroRegional:'1.2-2'}}</strong></div><div><small>Creada</small><strong>{{d.fechaCreacion| fechaRegional:'short'}}</strong></div></div><p>{{d.observaciones||'Sin observaciones.'}}</p><div class="table-wrap"><table><thead><tr><th>Detalle venta</th><th>Producto</th><th>Cantidad</th><th>Resolución</th><th>Monto ref.</th></tr></thead><tbody>@for(x of d.detalles;track x.id){<tr><td>#{{x.ventaDetalleId}}</td><td>{{x.productoNombreSnapshot||('Producto #'+x.productoId)}}</td><td>{{x.cantidad}}</td><td>{{resolucionNombre(x.resolucion)}}</td><td>{{x.montoReferencia| numeroRegional:'1.2-2'}}</td></tr>}</tbody></table></div>
  @if(opcionesError()){<p class="error" role="alert">{{opcionesError()}}</p>}
  @if(opciones();as opcionesFisicas){<section class="disposiciones" aria-labelledby="destino-devolucion">
    <h2 id="destino-devolucion">Destino físico de la devolución</h2>
    <p>Lo apto vuelve a la ubicación de salida. En Cuarentena el saldo no se puede vender ni reservar.</p>
    @for(l of opcionesFisicas.lineas;track l.detalleId){
      <fieldset>
        <legend>Detalle #{{l.detalleId}} · {{l.cantidad}} unidades</legend>
        <p>Salida: {{l.almacenOrigen}}{{l.ubicacionOrigen ? ' / '+l.ubicacionOrigen : ''}}</p>
        @for(r of filasDetalle(l.detalleId);track r){
          <div class="destinos-grid">
            <label>Disposición<select [value]="r.disposicion" [disabled]="acting()"
                (change)="cambiarDisposicion(r, $any($event.target).value)">
              <option value="0">Selecciona una disposición</option><option value="1">Apta para venta</option>
              <option value="2">Cuarentena</option></select></label>
            <label>Cantidad<input type="number" min="1" [max]="l.cantidad" [value]="r.cantidad"
                [disabled]="acting()" (input)="r.cantidad=entero($any($event.target).value)"></label>
            @if(r.disposicion===2){
              <label>Almacén de Cuarentena<select [value]="r.almacen" [disabled]="acting()"
                  (change)="r.almacen=entero($any($event.target).value);r.ubicacion=0">
                <option value="0">Selecciona un almacén</option>
                @for(a of opcionesFisicas.cuarentenas;track a.almacenId){<option [value]="a.almacenId">{{a.nombre}}</option>}
              </select></label>
              @if(r.almacen){<label>Ubicación<select [value]="r.ubicacion" [disabled]="acting()"
                  (change)="r.ubicacion=entero($any($event.target).value)">
                <option value="0">Raíz del almacén</option>
                @for(u of ubicaciones(r.almacen);track u.ubicacionId){<option [value]="u.ubicacionId">{{u.nombre}}</option>}
              </select></label>}
            }
          </div>
          @if(l.requiereTraza){<div class="destinos-grid">@for(p of l.partidas;track p.partidaId){
            <label>{{p.serie ? 'Serie '+p.serie : 'Lote '+p.lote}}<input type="number" min="0" [max]="p.cantidadRestante"
              [value]="r.partidas[p.partidaId]||0" [disabled]="acting()"
              (input)="r.partidas[p.partidaId]=entero($any($event.target).value)"></label>
          }</div>}
          @if(filasDetalle(l.detalleId).length>1){<button mat-button type="button" [disabled]="acting()"
            (click)="quitarDestino(r)">Quitar destino</button>}
        }
        @if(l.cantidad>1){<button mat-button type="button" [disabled]="acting()||filasDetalle(l.detalleId).length>=l.cantidad"
          (click)="agregarDestino(l)">Separar unidades en otro destino</button>}
      </fieldset>
    }
    <div class="actions"><button mat-button type="button" [disabled]="acting()" (click)="cancelarOpciones()">Volver</button>
      <button mat-flat-button type="button" data-testid="confirmar-devolucion-fisica" [disabled]="acting()||!payloadFisico()"
        (click)="confirmarFisica()">Confirmar destino y devolución</button></div>
  </section>}
  @if((esBorrador(d.estado)&&puedeConfirmar()&&!opciones())||(esConfirmada(d.estado)&&puedeAnular())){<div class="actions">@if(esBorrador(d.estado)&&puedeConfirmar()&&!opciones()){<button mat-flat-button type="button" (click)="confirmar()" [disabled]="acting()" data-testid="confirmar-devolucion-cliente"><mat-icon>check_circle</mat-icon>Confirmar</button>}@if(esConfirmada(d.estado)&&puedeAnular()){<mat-form-field appearance="outline"><mat-label>Motivo de anulación</mat-label><input matInput [value]="motivo" (input)="motivo=$any($event.target).value"></mat-form-field><button mat-stroked-button type="button" (click)="anular()" [disabled]="acting()||!motivo.trim()"><mat-icon>cancel</mat-icon>Anular</button>}</div>}
  </mat-card-content></mat-card>}</section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles:[`.page-shell{display:grid;gap:1rem;max-width:1080px;margin:0 auto}.page-header,.summary,.actions{display:flex;gap:1rem;justify-content:space-between;align-items:flex-start}.eyebrow{margin:0;text-transform:uppercase;font-size:.75rem;letter-spacing:.08em;font-weight:700;opacity:.7}h1{margin:.2rem 0}.summary{display:grid;grid-template-columns:repeat(3,1fr);margin-bottom:1rem}.summary div{display:grid}.state{min-height:120px;display:flex;gap:.75rem;align-items:center;justify-content:center}.error{color:var(--mat-sys-error,#b3261e)}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:.75rem;border-bottom:1px solid rgba(127,127,127,.2);text-align:left}.actions{align-items:center;justify-content:flex-end;margin-top:1rem}.disposiciones{display:grid;gap:.75rem;margin-top:1rem}.disposiciones fieldset{min-inline-size:0;border:1px solid var(--mat-sys-outline-variant);border-radius:.5rem}.destinos-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));gap:.75rem}.destinos-grid label{display:grid;gap:.25rem;min-width:0}.destinos-grid select,.destinos-grid input{box-sizing:border-box;width:100%;min-height:2.5rem;color:inherit;background:var(--mat-sys-surface);border:1px solid var(--mat-sys-outline);border-radius:.3rem;padding:.3rem}@media(max-width:680px){.page-header,.actions{flex-direction:column}.summary{grid-template-columns:1fr}}`]
})
export class DevolucionClienteDetailComponent implements OnInit {
  private readonly service = inject(DevolucionClienteService);
  private readonly route = inject(ActivatedRoute);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private contextoVigente(): boolean {
    return !this.destroyRef.destroyed && this.contextoInicial !== null && this.contextoInicial === this.tenant.contextoVerificado();
  }
  private async autorizarAccion(version:number,titulo:string,mensaje:string,accion:string,vigente:()=>boolean):Promise<boolean>{
    let aceptada=false;
    try{aceptada=await this.alerts.confirmar({titulo,mensaje,tipo:'advertencia',confirmarTexto:accion,cancelarTexto:'Volver'})===true;}
    catch{aceptada=false;}
    if(!aceptada||!this.contextoVigente()||!this.consulta.vigente(version)||!vigente()){
      this.consulta.terminarAccion(version);return false;
    }
    return true;
  }
  private readonly consulta = new DetalleDocumentalConsulta<DevolucionCliente>(
    this.destroyRef, id => this.service.getById(id),
    d => Number.isSafeInteger(d.ventaId) && Number.isFinite(d.montoReferencia) && typeof d.fechaCreacion === 'string' &&
      [1,2,3,'Borrador','Confirmada','Anulada'].includes(d.estado) && Array.isArray(d.detalles) &&
      d.detalles.every(x => !!x && Number.isSafeInteger(x.id) && Number.isSafeInteger(x.ventaDetalleId) && Number.isFinite(x.cantidad) && Number.isFinite(x.montoReferencia) && [1,2,3,'Reintegro','Cambio','CreditoAFavor'].includes(x.resolucion)),
    { invalido: 'Identificador de devolución de cliente inválido.',
      noDisponible: 'No se encontró la devolución de cliente o no está disponible.',
      error: 'No fue posible cargar la devolución de cliente.' }
  );
  readonly item = this.consulta.registro;
  readonly loading = this.consulta.cargando;
  readonly acting = this.consulta.ocupado;
  readonly error = this.consulta.error;
  readonly reintentable = this.consulta.reintentable;
  motivo = '';
  readonly opciones = signal<OpcionesDevolucionFisica | null>(null);
  readonly opcionesError = signal('');
  private destinos: DestinoDevolucionEdicion[] = [];

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => {
      this.motivo = '';
      this.limpiarOpciones();
      this.consulta.cargar(p.get('id'));
    });
  }
  cargar(): void { this.consulta.cargar(this.route.snapshot.paramMap.get('id')); }
  puedeConfirmar(): boolean { return this.contextoVigente() && this.permisos.puede('Ventas','Ver') && this.permisos.puede('Ventas','Confirmar'); }
  puedeAnular(): boolean { return this.contextoVigente() && this.permisos.puede('Ventas','Ver') && this.permisos.puede('Ventas','Anular'); }

  confirmar(): void {
    const d = this.item();
    if (!d || !this.puedeConfirmar() || !this.esBorrador(d.estado)) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    this.opcionesError.set('');
    let recibida = false;
    this.service.opcionesFisicas(d.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        recibida = true;
        if (!this.consulta.vigente(version)) return;
        if(!this.puedeConfirmar()||this.item()!==d||!this.esBorrador(d.estado)){this.consulta.terminarAccion(version);return;}
        if (r.success && r.data?.habilitada === false) {
          void this.confirmarEnvio(d,version);
          return;
        }
        const opciones = r.data;
        if (!r.success || !opciones || !Array.isArray(opciones.lineas) ||
            !Array.isArray(opciones.cuarentenas) || opciones.lineas.length !== d.detalles.length ||
            opciones.lineas.some(l => !d.detalles.some(det => l.detalleId===det.id && l.cantidad===det.cantidad))) {
          this.opcionesError.set('No fue posible verificar los destinos de esta devolución.');
        } else {
          this.destinos = opciones.lineas.map(l => ({
            detalleId:l.detalleId, disposicion:0, cantidad:l.cantidad, almacen:0, ubicacion:0, partidas:{}
          }));
          this.opciones.set(opciones);
        }
        this.consulta.terminarAccion(version);
      },
      error: () => {
        if (!this.consulta.vigente(version)) return;
        this.opcionesError.set('No fue posible consultar la ubicación y las partidas originales. No se envió la confirmación.');
        this.consulta.terminarAccion(version);
      },
      complete: () => {
        if (recibida || !this.consulta.vigente(version)) return;
        this.opcionesError.set('No llegaron los destinos de esta devolución.');
        this.consulta.terminarAccion(version);
      }
    });
  }
  async confirmarFisica(): Promise<void> {
    const d = this.item(), payload = this.payloadFisico();
    if (!d || !payload || !this.puedeConfirmar() || !this.esBorrador(d.estado)) return;
    const version = this.consulta.iniciarAccion();
    if (version !== null) await this.confirmarEnvio(d,version,payload);
  }
  async cancelarOpciones():Promise<void>{
    const opciones=this.opciones(),payload=JSON.stringify(this.destinos),d=this.item();
    if(!opciones||!d||!this.puedeConfirmar())return;
    const version=this.consulta.iniciarAccion();if(version===null)return;
    if(!await this.autorizarAccion(version,'Descartar destinos de devolución','Se descartarán las selecciones de destino sin registrar la devolución.','Descartar',()=>this.item()===d&&this.opciones()===opciones&&JSON.stringify(this.destinos)===payload&&this.puedeConfirmar()))return;
    this.limpiarOpciones();this.consulta.terminarAccion(version);
  }
  limpiarOpciones(): void { this.opciones.set(null); this.opcionesError.set(''); this.destinos = []; }
  filasDetalle(id: number): DestinoDevolucionEdicion[] { return this.destinos.filter(x => x.detalleId===id); }
  ubicaciones(almacen: number) { return this.opciones()?.cuarentenas.find(x => x.almacenId===almacen)?.ubicaciones ?? []; }
  entero(v: string): number { const n=Number(v); return Number.isSafeInteger(n)&&n>=0?n:0; }
  cambiarDisposicion(r: DestinoDevolucionEdicion, v: string): void {
    r.disposicion=this.entero(v); r.almacen=0; r.ubicacion=0;
  }
  agregarDestino(l: OpcionLineaDevolucionCliente): void {
    if (this.filasDetalle(l.detalleId).length<l.cantidad)
      this.destinos.push({detalleId:l.detalleId,disposicion:0,cantidad:0,almacen:0,ubicacion:0,partidas:{}});
  }
  quitarDestino(r: DestinoDevolucionEdicion): void {
    if (this.filasDetalle(r.detalleId).length>1) this.destinos=this.destinos.filter(x=>x!==r);
  }
  payloadFisico(): ConfirmarDevolucionFisica | null {
    const opciones=this.opciones();
    if (!opciones) return null;
    const lineas: ConfirmarDevolucionFisica['lineas']=[];
    for (const l of opciones.lineas) {
      const filas=this.filasDetalle(l.detalleId);
      const partidas=new Map<number,number>();
      if (!filas.length || filas.reduce((s,r)=>s+r.cantidad,0)!==l.cantidad) return null;
      for (const r of filas) {
        if (r.cantidad<=0 || (r.disposicion!==1&&r.disposicion!==2)) return null;
        if (r.disposicion===2 && (!opciones.cuarentenas.some(a=>a.almacenId===r.almacen) ||
            (r.ubicacion!==0&&!this.ubicaciones(r.almacen).some(u=>u.ubicacionId===r.ubicacion)))) return null;
        const seleccion=l.partidas.flatMap(p=>{
          const n=r.partidas[p.partidaId]??0;
          if (n<=0) return [];
          partidas.set(p.partidaId,(partidas.get(p.partidaId)??0)+n);
          return [{partidaSalidaId:p.partidaId,cantidad:n}];
        });
        if (l.requiereTraza && seleccion.reduce((s,p)=>s+p.cantidad,0)!==r.cantidad) return null;
        lineas.push({devolucionDetalleId:l.detalleId,disposicion:r.disposicion,cantidad:r.cantidad,
          almacenCuarentenaId:r.disposicion===2?r.almacen:null,ubicacionCuarentenaId:r.disposicion===2?r.ubicacion||null:null,
          partidas:seleccion});
      }
      if (l.partidas.some(p=>(partidas.get(p.partidaId)??0)>p.cantidadRestante)) return null;
    }
    return lineas.length ? {lineas} : null;
  }
  private async confirmarEnvio(d:DevolucionCliente,version:number,payload?:ConfirmarDevolucionFisica):Promise<void>{
    const huella=JSON.stringify(payload??null),opciones=this.opciones();
    if(!await this.autorizarAccion(version,'Confirmar devolución de cliente',payload?'Se registrará la devolución con los destinos físicos indicados.':'Se registrará la devolución documental indicada.','Confirmar',()=>this.item()===d&&this.puedeConfirmar()&&this.esBorrador(d.estado)&&this.opciones()===opciones&&(!payload||JSON.stringify(this.payloadFisico())===huella)))return;
    this.enviarConfirmacion(d.id,version,payload);
  }
  private enviarConfirmacion(id: number, version: number, payload?: ConfirmarDevolucionFisica): void {
    this.service.confirmar(id,payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { if (this.consulta.aplicarAccion(version,r)) this.limpiarOpciones(); this.consulta.terminarAccion(version); },
      error: () => { this.consulta.resultadoIncierto(version); this.consulta.terminarAccion(version); },
      complete: () => {
        if (this.consulta.vigente(version) && this.acting()) {
          this.consulta.resultadoIncierto(version);
          this.consulta.terminarAccion(version);
        }
      }
    });
  }
  async anular(): Promise<void> {
    const d = this.item(), motivo = this.motivo.trim();
    if (!d || !this.puedeAnular() || !this.esConfirmada(d.estado) || !motivo || motivo.length>500) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    if(!await this.autorizarAccion(version,'Anular devolución de cliente','Se solicitará la anulación con el motivo indicado.','Anular',()=>this.item()===d&&this.puedeAnular()&&this.esConfirmada(d.estado)&&this.motivo.trim()===motivo))return;
    this.service.anular(d.id,motivo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { if (this.consulta.aplicarAccion(version,r)) this.motivo = ''; this.consulta.terminarAccion(version); },
      error: () => { this.consulta.resultadoIncierto(version); this.consulta.terminarAccion(version); },
      complete: () => {
        if (this.consulta.vigente(version) && this.acting()) {
          this.consulta.resultadoIncierto(version);
          this.consulta.terminarAccion(version);
        }
      }
    });
  }
  esBorrador(v: EstadoDevolucionCliente): boolean { return v===1 || v==='Borrador'; }
  esConfirmada(v: EstadoDevolucionCliente): boolean { return v===2 || v==='Confirmada'; }
  estadoNombre(v: EstadoDevolucionCliente): string { return v===1?'Borrador':v===2?'Confirmada':v===3?'Anulada':String(v); }
  resolucionNombre(v: TipoResolucionDevolucionCliente): string { return v===1||v==='Reintegro'?'Reintegro':v===2||v==='Cambio'?'Cambio':'Crédito a favor'; }
}
