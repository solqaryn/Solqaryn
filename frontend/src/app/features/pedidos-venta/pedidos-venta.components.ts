import {NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { AperturaRutaInstitucionalDirective } from '../../shared/modal-institucional/apertura-ruta-institucional.directive';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';
import { CommonModule } from '@angular/common';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { idComercial, paginaComercial, puedeCambiarPagina } from '../../shared/detalle-documental/pagina-comercial';
import { DetalleDocumentalConsulta } from '../../shared/detalle-documental/detalle-documental-consulta';
import { Component, DestroyRef, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AsignacionReservaPedido, EstadoPedidoVenta, PedidoVenta } from './pedido-venta.model';
import { PedidoVentaService } from './pedido-venta.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { MetodoPagoSelectComponent } from '../../shared/metodo-pago-select/metodo-pago-select.component';

const UI_FORM=[CommonModule,MatButtonModule,MatCardModule,MatFormFieldModule,MatIconModule,MatInputModule,MatSelectModule,MatSnackBarModule,MatProgressSpinnerModule];
const UI=[...UI_FORM,RouterLink];
const estado=(e:EstadoPedidoVenta)=>EstadoPedidoVenta[e]??String(e);

@Component({selector:'app-pedidos-venta-list',standalone:true,imports:[NumeroRegionalPipe, ...UI,AperturaRutaInstitucionalDirective],template:`<section class="page"><header><div><h1>Pedidos de venta</h1><p>Seguimiento de pedidos originados desde cotizaciones aceptadas.</p></div>@if(puede('Crear')&&puede('Ver')){<button type="button" mat-flat-button color="primary" appAperturaRutaInstitucional="/pedidos-venta/nuevo" moduloApertura="Ventas" accionApertura="Crear"><mat-icon>add</mat-icon>Nuevo pedido</button>}</header><mat-card><mat-card-content><mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select [value]="filtroEstado" (selectionChange)="filtrar($event.value)"><mat-option [value]="null">Todos</mat-option>@for(e of estados;track e){<mat-option [value]="e">{{nombre(e)}}</mat-option>}</mat-select></mat-form-field>@if(loading()){<div class="center" role="status" aria-busy="true"><mat-spinner diameter="40"></mat-spinner><span>Cargando pedidos de venta…</span></div>}@else if(error()){<div class="center" role="alert">No fue posible cargar los pedidos. <button mat-button (click)="cargar()">Reintentar</button></div>}@else{<div class="table" role="region" aria-label="Tabla de pedidos de venta" tabindex="0"><table><thead><tr><th>ID</th><th>Cotización</th><th>Cliente</th><th>Estado</th><th>Total</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>@for(p of items();track p.id){<tr><td>PED-{{p.id}}</td><td>{{p.cotizacionId?('COT-'+p.cotizacionId):'—'}}</td><td>{{p.clienteNombreSnapshot}}</td><td>{{nombre(p.estado)}}</td><td>{{p.total| numeroRegional:'1.2-2'}}</td><td><a mat-icon-button [routerLink]="['/pedidos-venta',p.id]" aria-label="Ver pedido"><mat-icon>visibility</mat-icon></a>@if(nombre(p.estado)===nombre(EstadoPedidoVenta.Borrador)&&puede('Editar')&&puede('Ver')){<button type="button" mat-icon-button [appAperturaRutaInstitucional]="['/pedidos-venta',p.id,'editar']" moduloApertura="Ventas" accionApertura="Editar" aria-label="Editar pedido"><mat-icon>edit</mat-icon></button>}</td></tr>}@empty{<tr><td colspan="6">Sin resultados.</td></tr>}</tbody></table></div><footer><span>{{total()}} registro(s)</span><div><button mat-button [disabled]="page<=1" (click)="pagina(page-1)">Anterior</button><span>Página {{page}}</span><button mat-button [disabled]="page*pageSize>=total()" (click)="pagina(page+1)">Siguiente</button></div></footer>}</mat-card-content></mat-card></section>`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`:host{display:block;min-width:0;max-width:100%}.page{width:100%;max-width:1200px;min-width:0;margin:auto;padding:16px}header,footer{display:flex;justify-content:space-between;gap:16px;align-items:center}header{margin-bottom:16px}h1{margin:0}.center{text-align:center;padding:36px}.table{position:relative;overflow:auto;width:100%;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--color-border)}footer{padding-top:12px;flex-wrap:wrap}footer div{display:flex;gap:8px;align-items:center;min-width:0;max-width:100%;flex-wrap:wrap}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}@media(max-width:700px){header,footer{align-items:flex-start;flex-direction:column}}`]})
export class PedidosVentaListComponent implements OnInit{
  private readonly destroyRef = inject(DestroyRef);
  private listRequest?: Subscription;
private svc=inject(PedidoVentaService);private permisos=inject(PermisosRuntimeService);readonly items=signal<PedidoVenta[]>([]);readonly total=signal(0);readonly loading=signal(false);readonly error=signal(false);readonly EstadoPedidoVenta=EstadoPedidoVenta;readonly estados=[1,2,3] as EstadoPedidoVenta[];page=1;pageSize=10;filtroEstado:EstadoPedidoVenta|null=null;ngOnInit(){this.cargar()}puede(a:string){return this.permisos.puede('Ventas',a)}nombre(e:EstadoPedidoVenta|string):string{return typeof e==='string'?e:estado(e)}filtrar(e:EstadoPedidoVenta|null){this.filtroEstado=e??null;this.page=1;this.cargar()}pagina(p:number){if(this.loading()||this.error()||!puedeCambiarPagina(p,this.pageSize,this.total()))return;this.page=p;this.cargar()}
  cargar(): void {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.items.set([]);
    this.total.set(0);
    const fail = () => {
      this.error.set(true);
      this.loading.set(false);
    };
    const filtro = {page:this.page,pageSize:this.pageSize,estado:this.filtroEstado,sortBy:'Id',sortDirection:'desc' as const};
    if (!this.puede('Ver') || !idComercial(filtro.page) || filtro.pageSize !== 10 || (filtro.estado !== null && !this.estados.includes(filtro.estado))) {
      fail();
      return;
    }
    const request = new Subscription();
    this.listRequest = request;
    request.add(this.svc.getPaged(filtro).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!this.puede('Ver')) { fail(); return; }
        const page = paginaComercial(response,filtro.page,filtro.pageSize,row =>
          idComercial(row.clienteId) && (row.cotizacionId == null || idComercial(row.cotizacionId)) &&
          typeof row.clienteNombreSnapshot === 'string' && Number.isFinite(row.total) && row.total >= 0 && this.estados.some(e => row.estado === e || String(row.estado) === estado(e)) &&
          (filtro.estado === null || row.estado === filtro.estado || String(row.estado) === estado(filtro.estado)));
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
}

@Component({selector:'app-pedido-venta-form',standalone:true,imports:[...UI_FORM,ReactiveFormsModule,FeedbackStateComponent],template:`@if (!contextoVigente()) { <p role="alert">La empresa o los permisos cambiaron. Vuelve a abrir el formulario.</p> } @else {<section class="page"><header><h1>{{editando?'Editar':'Nuevo'}} pedido de venta</h1><button mat-stroked-button type="button" [disabled]="saving()" (click)="cancelar()">Cancelar</button></header>@if(loading()){<app-feedback-state type="loading" title="Cargando pedido de venta"></app-feedback-state>}@else if(cargaError()){<app-feedback-state type="error" [title]="cargaError()">@if(reintentable()){<button mat-button type="button" (click)="reintentar()">Reintentar</button>}</app-feedback-state>}@else{<form [formGroup]="form" (ngSubmit)="guardar()"><mat-card><mat-card-content class="grid"><mat-form-field appearance="outline"><mat-label>ID de cotización aceptada</mat-label><input matInput type="number" min="1" formControlName="cotizacionId" [readonly]="editando || incierto()"><mat-hint>El pedido se crea exclusivamente desde una cotización aceptada.</mat-hint></mat-form-field><mat-form-field appearance="outline"><mat-label>Observaciones</mat-label><textarea matInput formControlName="observaciones" rows="5" [readonly]="incierto()"></textarea></mat-form-field></mat-card-content></mat-card>@if(guardadoError()){<p role="alert" data-testid="pedido-guardado-error">{{guardadoError()}}</p>}<div class="actions"><button mat-flat-button color="primary" type="submit" [disabled]="saving() || (incierto() && editando)">{{saving()?"Guardando…":(incierto()?"Reintentar el mismo envío":"Guardar")}}</button></div></form>}</section>}`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.page{max-width:900px;margin:auto;padding:16px}header,.actions{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.center{text-align:center;padding:36px}@media(max-width:700px){header,.grid{grid-template-columns:1fr;align-items:flex-start;flex-direction:column}}`]})
export class PedidoVentaFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly svc = inject(PedidoVentaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant=inject(TenantContextService);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly alerts=inject(AppAlertService);
  private readonly contextoInicial=this.tenant.contextoVerificado();
  contextoVigente():boolean {
    return !this.destroyRef.destroyed&&!!this.contextoInicial&&this.contextoInicial===this.tenant.contextoVerificado()&&
      this.permisos.puede('Ventas',this.editando?'Editar':'Crear');
  }
  private carga?: Subscription;
  private revision = 0;
  private id?: number;
  private intento?: { key:string; payload:{cotizacionId:number;observaciones:string|null} };

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly cargaError = signal('');
  readonly guardadoError = signal('');
  readonly reintentable = signal(false);
  readonly incierto = signal(false);
  editando = false;
  readonly form = this.fb.group({cotizacionId:[null as number|null],observaciones:['']});

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => this.cargar(p.get('id')));
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.saving,()=>this.contextoVigente()&&this.editando&&this.id!=null,()=>JSON.stringify([this.id,this.revision,this.incierto(),this.form.getRawValue()]),this.alerts);
  }

  async cancelar(): Promise<void> {
    await descartarRutaInstitucional(this.saving, () => this.contextoVigente(),
      () => JSON.stringify([this.id,this.revision,this.incierto(),this.form.getRawValue()]), this.alerts,
      () => this.router.navigate(['/pedidos-venta']));
  }

  reintentar(): void {
    if (this.reintentable() && !this.loading()) this.cargar(this.route.snapshot.paramMap.get('id'));
  }

  private numero(raw: string|null): number|undefined {
    const id = raw !== null && /^[1-9][0-9]*$/.test(raw) ? Number(raw) : undefined;
    return idComercial(id) ? id : undefined;
  }

  private borrador(p: PedidoVenta): boolean {
    return p.estado === EstadoPedidoVenta.Borrador || String(p.estado) === 'Borrador';
  }

  private cargar(raw: string|null): void {
    const revision = ++this.revision;
    this.carga?.unsubscribe();
    this.editando = raw !== null || this.route.routeConfig?.path?.includes(':id') === true;
    const id = this.numero(raw);
    this.id = id;
    this.intento = undefined;
    this.incierto.set(false);
    this.saving.set(false);
    this.cargaError.set('');
    this.guardadoError.set('');
    this.reintentable.set(false);
    this.form.enable({emitEvent:false});
    this.form.reset({cotizacionId:null,observaciones:''});
    this.loading.set(this.editando);
    if (!this.editando) {
      const cotizacionId = this.numero(this.route.snapshot.queryParamMap.get('cotizacionId'));
      if (cotizacionId !== undefined) this.form.controls.cotizacionId.setValue(cotizacionId);
      return;
    }
    if (id === undefined) {
      this.falloCarga('Identificador de pedido inválido.',false);
      return;
    }
    this.carga = this.svc.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (!this.contextoVigente() || revision !== this.revision) return;
        const p = r?.data;
        if (r?.success !== true || !p || p.id !== id || (p.cotizacionId != null && !idComercial(p.cotizacionId))) {
          this.falloCarga('No se encontró el pedido o no está disponible.',true);
          return;
        }
        if (!this.borrador(p)) {
          this.falloCarga('Solo se pueden editar pedidos en borrador.',false);
          return;
        }
        this.form.patchValue({cotizacionId:p.cotizacionId ?? null,observaciones:p.observaciones ?? ''});
        this.loading.set(false);
      },
      error: e => {
        if (!this.contextoVigente() || revision !== this.revision) return;
        const noDisponible = [403,404].includes(e?.status);
        this.falloCarga(noDisponible ? 'No se encontró el pedido o no está disponible.' : 'No fue posible cargar el pedido.',!noDisponible);
      },
      complete: () => {
        if (!this.destroyRef.destroyed && revision === this.revision && this.loading()) this.falloCarga('No fue posible cargar el pedido.',true);
      }
    });
  }

  private falloCarga(mensaje: string,reintentar: boolean): void {
    this.cargaError.set(mensaje);
    this.reintentable.set(reintentar);
    this.loading.set(false);
  }

  async guardar():Promise<void> {
    if(!this.contextoVigente())return;
    const id = this.id;
    if (this.loading() || this.cargaError() || this.saving() || (this.editando && (id === undefined || this.incierto()))) return;
    const revision = this.revision;
    const v = this.form.getRawValue(), observaciones = v.observaciones?.trim() || null;
    const recuperando = this.incierto();
    const anterior=this.intento, previo=JSON.stringify(v);
    let intento=anterior;
    if(id===undefined&&!recuperando&&!idComercial(v.cotizacionId)){
      this.form.markAllAsTouched();this.guardadoError.set('Ingresá el ID válido de una cotización aceptada.');return;
    }
    if(id===undefined&&recuperando&&!intento)return;
    this.saving.set(true);
    const confirmado=await this.alerts.confirmar({titulo:id===undefined?'Confirmar creación':'Confirmar actualización',
      mensaje:recuperando?'¿Deseas reintentar el envío original del pedido?':'¿Deseas guardar el borrador del pedido de venta?',
      detalle:'No se reservarán existencias ni se emitirá una factura al guardar el borrador.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||!this.contextoVigente()||revision!==this.revision||id!==this.id||anterior!==this.intento||
       this.loading()||this.cargaError()||recuperando!==this.incierto()||previo!==JSON.stringify(this.form.getRawValue())){
      if(!this.destroyRef.destroyed&&revision===this.revision)this.saving.set(false);return;
    }
    if(id===undefined&&!recuperando){
      if(!idComercial(v.cotizacionId)){this.saving.set(false);return;}
      if(!intento||intento.payload.cotizacionId!==v.cotizacionId||intento.payload.observaciones!==observaciones){
        const key=globalThis.crypto?.randomUUID?.()??('pedido-'+Date.now()+'-'+Math.random().toString(16).slice(2));
        intento={key,payload:{cotizacionId:v.cotizacionId,observaciones}};this.intento=intento;
      }
    }
    if(id===undefined&&!intento){this.saving.set(false);return;}
    this.guardadoError.set('');
    this.form.disable({emitEvent:false});
    const desbloquear = () => { this.saving.set(false); this.form.enable({emitEvent:false}); };
    const incierto = () => {
      desbloquear();
      this.incierto.set(true);
      this.guardadoError.set(id === undefined
        ? 'No se pudo confirmar el guardado. Podés reintentar el mismo envío sin cambiar sus datos.'
        : 'No se pudo confirmar el guardado. Consulta el pedido antes de volver a editarlo.');
    };
    let recibida = false;
    const guardar = id === undefined ? this.svc.create(intento!.payload,intento!.key) : this.svc.update(id,{id,observaciones});
    guardar.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        recibida = true;
        if (!this.contextoVigente() || revision !== this.revision) return;
        const p = r?.data;
        if (r?.success === false && !recuperando) {
          desbloquear();
          this.guardadoError.set(r.message || 'No fue posible guardar el pedido.');
        } else if (r?.success === true && p && idComercial(p.id) &&
            (id === undefined ? p.cotizacionId === intento?.payload.cotizacionId : p.id === id)) {
          this.incierto.set(true);
          const noAbierto = () => {
            if (!this.contextoVigente() || revision !== this.revision) return;
            desbloquear();
            this.guardadoError.set('Pedido guardado. Consultalo desde el listado.');
          };
          void this.router.navigate(['/pedidos-venta',p.id]).then(ok=>{if(!ok)noAbierto();}).catch(noAbierto);
        } else incierto();
      },
      error: e => {
        if (!this.contextoVigente() || revision !== this.revision) return;
        if (!recuperando && [400,401,403,404,409,422].includes(e?.status)) {
          desbloquear();
          const mensaje = e?.error?.detail || e?.error?.message;
          this.guardadoError.set(typeof mensaje === 'string' && mensaje ? mensaje : 'No fue posible guardar el pedido.');
        } else incierto();
      },
      complete: () => {
        if (!recibida && this.contextoVigente() && revision === this.revision) incierto();
      }
    });
  }
}

@Component({selector:'app-pedido-venta-detail',standalone:true,imports:[NumeroRegionalPipe, ...UI,ReactiveFormsModule,MetodoPagoSelectComponent,FeedbackStateComponent, AperturaRutaInstitucionalDirective],template:`<section class="page">@if(loading()){<app-feedback-state type="loading" title="Cargando pedido de venta"></app-feedback-state>}@else if(error()){<app-feedback-state type="error" [title]="error()">@if(reintentable()){<button mat-button type="button" (click)="cargar()">Reintentar</button>}<a mat-stroked-button routerLink="/pedidos-venta">Volver</a></app-feedback-state>}@else if(pedido();as p){<header><div><h1>Pedido PED-{{p.id}}</h1><p>{{p.clienteNombreSnapshot}} · {{nombre(p.estado)}}</p></div><a mat-stroked-button routerLink="/pedidos-venta">Volver</a></header><div class="actions">@if(esEstado(p.estado,EstadoPedidoVenta.Borrador)&&puede('Editar')){<button type="button" mat-stroked-button [appAperturaRutaInstitucional]="['/pedidos-venta',p.id,'editar']" moduloApertura="Ventas" accionApertura="Editar">Editar</button>}@if(esEstado(p.estado,EstadoPedidoVenta.Borrador)&&puede('Confirmar')){<button mat-flat-button color="primary" (click)="confirmar()" [disabled]="ocupado()">Confirmar y reservar</button>}@if(esEstado(p.estado,EstadoPedidoVenta.Confirmado)&&!p.facturado&&puede('Anular')){<button mat-stroked-button color="warn" (click)="anular()" [disabled]="ocupado()">Anular</button>}</div>@if(p.facturado){<mat-card class="reserva"><mat-card-content><h2>Pedido facturado</h2><p>La conversión ya está registrada. Consulta la factura vinculada.</p>@if(p.facturaId&&puedeVerFactura()){<a mat-stroked-button [routerLink]="['/facturas',p.facturaId]"><mat-icon>receipt_long</mat-icon>Ver factura</a>}</mat-card-content></mat-card>}@else if(esEstado(p.estado,EstadoPedidoVenta.Confirmado)&&puedeFacturar()){<mat-card class="reserva"><mat-card-content><h2>Facturar pedido</h2><p>Se conservará el total del pedido y se consumirá su reserva de inventario. La factura quedará pendiente de pago.</p><div class="facturacion"><app-metodo-pago-select label="Método de pago previsto" [formControl]="metodoFactura"/><button mat-flat-button color="primary" (click)="facturar()" [disabled]="ocupado()||metodoFactura.invalid"><mat-icon>receipt_long</mat-icon>{{facturando()?'Facturando…':'Facturar pedido'}}</button></div></mat-card-content></mat-card>}@if(esEstado(p.estado,EstadoPedidoVenta.Borrador)&&puede('Confirmar')){<mat-card class="reserva"><mat-card-content><h2>Asignación física de reserva</h2><p>Indica almacén, ubicación y cantidad para cada variante. No se selecciona almacén automáticamente.</p>@for(d of p.detalles;track d.id){<div class="asignacion"><strong>{{d.productoNombreSnapshot||('Producto #'+d.productoId)}}</strong><span>Variante {{d.productoVarianteId??'sin variante'}} · requerida {{d.cantidad| numeroRegional:'1.0-4'}}</span><mat-form-field appearance="outline"><mat-label>Almacén ID</mat-label><input matInput type="number" min="1" [disabled]="ocupado()" [value]="valor(d.id,'almacenId')" (input)="cambiar(d.id,'almacenId',$any($event.target).value)"></mat-form-field><mat-form-field appearance="outline"><mat-label>Ubicación ID (opcional)</mat-label><input matInput type="number" min="1" [disabled]="ocupado()" [value]="valor(d.id,'ubicacionAlmacenId')" (input)="cambiar(d.id,'ubicacionAlmacenId',$any($event.target).value)"></mat-form-field><mat-form-field appearance="outline"><mat-label>Cantidad</mat-label><input matInput type="number" min="1" step="1" [disabled]="ocupado()" [value]="valor(d.id,'cantidad')" (input)="cambiar(d.id,'cantidad',$any($event.target).value)"></mat-form-field></div>}</mat-card-content></mat-card>}<mat-card><mat-card-content><p><strong>Cotización:</strong> {{p.cotizacionId?('COT-'+p.cotizacionId):'—'}}</p><p><strong>Cliente:</strong> {{p.clienteNombreSnapshot}}</p><p><strong>Documento:</strong> {{p.clienteDocumentoSnapshot||'—'}}</p>@if(p.fiscalCheckout;as fiscal){<p><strong>Productos:</strong> {{fiscal.importeProductos| numeroRegional:'1.2-2'}}</p><p><strong>Descuentos:</strong> −{{fiscal.totalDescuento| numeroRegional:'1.2-2'}}</p><p><strong>Subtotal:</strong> {{fiscal.subtotal| numeroRegional:'1.2-2'}}</p><p><strong>Impuestos incluidos (informativo):</strong> {{fiscal.impuestoIncluido| numeroRegional:'1.2-2'}}</p><p><strong>Impuestos adicionales:</strong> {{fiscal.impuestoAdicional| numeroRegional:'1.2-2'}}</p><p><strong>Envío:</strong> {{p.costoEnvio| numeroRegional:'1.2-2'}}</p>}<p><strong>Total:</strong> {{p.total| numeroRegional:'1.2-2'}}</p>@if(p.observaciones){<p><strong>Observaciones:</strong> {{p.observaciones}}</p>}@if(p.motivoAnulacion){<p><strong>Motivo de anulación:</strong> {{p.motivoAnulacion}}</p>}<div class="table"><table><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead><tbody>@for(d of p.detalles;track d.id){<tr><td>{{d.productoNombreSnapshot||('Producto #'+d.productoId)}}</td><td>{{d.cantidad| numeroRegional:'1.0-4'}}</td><td>{{d.precioUnitario| numeroRegional:'1.2-4'}}</td><td>{{d.total| numeroRegional:'1.2-4'}}</td></tr>}@empty{<tr><td colspan="4">Sin detalles.</td></tr>}</tbody></table></div></mat-card-content></mat-card>}</section>`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.page{max-width:1100px;margin:auto;padding:16px}header,.actions{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}.actions{justify-content:flex-start;flex-wrap:wrap}.center{text-align:center;padding:36px}.table{overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:10px;text-align:left;border-bottom:1px solid var(--color-border)}.reserva{margin-bottom:16px}.reserva h2{margin-top:0}.facturacion{display:flex;flex-wrap:wrap;align-items:center;gap:12px}.facturacion app-metodo-pago-select{flex:1 1 260px;max-width:360px;min-width:0}.asignacion{display:grid;grid-template-columns:minmax(180px,1.5fr) minmax(180px,1.2fr) repeat(3,minmax(130px,1fr));gap:10px;align-items:center;margin-top:12px}.asignacion span{opacity:.72}@media(max-width:1200px){.asignacion{grid-template-columns:repeat(2,minmax(0,1fr))}.asignacion>*{min-width:0;max-width:100%}}@media(max-width:700px){header{align-items:flex-start;flex-direction:column}.asignacion{grid-template-columns:1fr}}`]})
export class PedidoVentaDetailComponent implements OnInit {
  private readonly svc = inject(PedidoVentaService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly route = inject(ActivatedRoute);
  private readonly snack = inject(MatSnackBar);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly consulta = new DetalleDocumentalConsulta<PedidoVenta>(
    this.destroyRef, id => this.svc.getById(id),
    p => typeof p.clienteNombreSnapshot === 'string' && Number.isSafeInteger(p.clienteId) &&
      Number.isFinite(p.total) && [1,2,3,'Borrador','Confirmado','Anulado'].includes(p.estado) &&
      Array.isArray(p.detalles) && p.detalles.every(d => !!d && Number.isSafeInteger(d.id) && Number.isFinite(d.cantidad) && Number.isFinite(d.precioUnitario) && Number.isFinite(d.total)),
    { invalido: 'Identificador de pedido de venta inválido.',
      noDisponible: 'No se encontró el pedido de venta o no está disponible.',
      error: 'No fue posible cargar el pedido de venta.' }
  );
  readonly pedido = this.consulta.registro;
  readonly loading = this.consulta.cargando;
  readonly error = this.consulta.error;
  readonly reintentable = this.consulta.reintentable;
  readonly ocupado = this.consulta.ocupado;
  readonly facturando = signal(false);
  readonly metodoFactura = new FormControl<string|null>(null, Validators.required);
  readonly EstadoPedidoVenta = EstadoPedidoVenta;
  private readonly asignaciones = new Map<number,{almacenId:number|null;ubicacionAlmacenId:number|null;cantidad:number|null}>();

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => this.cargarId(p.get('id')));
  }
  cargar(): void { this.cargarId(this.route.snapshot.paramMap.get('id')); }
  private cargarId(id: string | null): void {
    this.asignaciones.clear();
    this.metodoFactura.reset(null);
    this.facturando.set(false);
    this.consulta.cargar(id);
  }
  puede(a: string): boolean { return this.permisos.puede('Ventas',a); }
  nombre(e: EstadoPedidoVenta): string { return typeof e === 'number' ? (EstadoPedidoVenta[e] ?? String(e)) : String(e); }
  esEstado(actual: EstadoPedidoVenta, esperado: EstadoPedidoVenta): boolean {
    return actual === esperado || String(actual) === EstadoPedidoVenta[esperado];
  }
  private asignacion(id: number): {almacenId:number|null;ubicacionAlmacenId:number|null;cantidad:number|null} {
    const existente = this.asignaciones.get(id);
    if (existente) return existente;
    const cantidad = this.pedido()?.detalles.find(d => d.id === id)?.cantidad;
    return {almacenId:null,ubicacionAlmacenId:null,cantidad:typeof cantidad === 'number' && Number.isInteger(cantidad) ? cantidad : null};
  }
  valor(id: number,campo: 'almacenId'|'ubicacionAlmacenId'|'cantidad') { return this.asignacion(id)[campo] ?? ''; }
  cambiar(id: number,campo: 'almacenId'|'ubicacionAlmacenId'|'cantidad',raw: string): void {
    if (this.ocupado() || !this.pedido()?.detalles.some(d => d.id === id)) return;
    const actual = this.asignacion(id);
    const n = raw.trim() === '' ? null : Number(raw);
    actual[campo] = Number.isInteger(n) && Number(n)>0 ? Number(n) : null;
    this.asignaciones.set(id,actual);
  }
  private construirAsignaciones(p: PedidoVenta): AsignacionReservaPedido[] | null {
    const salida: AsignacionReservaPedido[] = [];
    for (const d of p.detalles) {
      if (!d.productoVarianteId) {
        this.snack.open('Todos los detalles deben tener una variante para reservar inventario.','Cerrar',{duration:5000});
        return null;
      }
      const a = this.asignacion(d.id);
      if (!a.almacenId || !a.cantidad) {
        this.snack.open('Completa almacén y cantidad para cada detalle antes de confirmar.','Cerrar',{duration:5000});
        return null;
      }
      if (!Number.isInteger(d.cantidad) || a.cantidad !== d.cantidad) {
        this.snack.open('La cantidad asignada debe cubrir exactamente la cantidad requerida del detalle.','Cerrar',{duration:5000});
        return null;
      }
      salida.push({productoVarianteId:d.productoVarianteId,almacenId:a.almacenId,ubicacionAlmacenId:a.ubicacionAlmacenId,cantidad:a.cantidad});
    }
    return salida;
  }
  puedeVerFactura(): boolean { return this.permisos.puede('Facturacion','Ver'); }
  puedeFacturar(): boolean {
    return this.puede('Ver') && this.puede('Crear') && this.puede('Confirmar') && this.puedeVerFactura() &&
      this.permisos.puede('Facturacion','Crear') && this.permisos.puede('MovimientosInventario','Confirmar');
  }
  private terminar(version: number): void {
    if (this.consulta.vigente(version)) this.facturando.set(false);
    this.consulta.terminarAccion(version);
  }
  private fallo(version: number, mensaje: string): void {
    if (!this.consulta.vigente(version)) return;
    this.snack.open(mensaje,'Cerrar',{duration:5000});
    this.consulta.resultadoIncierto(version);
    this.terminar(version);
  }

  async confirmar(): Promise<void> {
    const p = this.pedido();
    if (!p || !this.esEstado(p.estado,EstadoPedidoVenta.Borrador) || !this.puede('Confirmar') || this.ocupado()) return;
    const asignaciones = this.construirAsignaciones(p);
    if (!asignaciones) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    let enviada = false;
    try {
      const confirmado = await this.alerts.confirmar({titulo:'Confirmar pedido y reservar inventario',mensaje:'Se reservarán las existencias asignadas al pedido.',detalle:'Verifica que almacén, ubicación y cantidad sean correctos antes de continuar.',tipo:'advertencia',confirmarTexto:'Confirmar y reservar',cancelarTexto:'Cancelar'});
      if (!confirmado || !this.consulta.vigente(version) || !this.puede('Confirmar')) return;
      enviada = true;
      this.svc.confirmar(p.id,{asignaciones}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          if (this.consulta.aplicarAccion(version,r)) this.snack.open('Pedido confirmado e inventario reservado.','Cerrar',{duration:3500});
          this.terminar(version);
        },
        error: e => this.fallo(version,e?.error?.detail || e?.error?.message || 'No fue posible confirmar y reservar.'),
        complete: () => {
          if (this.consulta.vigente(version) && this.ocupado()) this.fallo(version,'No se recibió el resultado de la operación.');
        }
      });
    } catch {
      if (enviada) this.fallo(version,'No fue posible verificar la confirmación del pedido.');
      else if (this.consulta.vigente(version)) this.snack.open('No fue posible abrir la confirmación.','Cerrar',{duration:4000});
    } finally {
      if (!enviada) this.terminar(version);
    }
  }

  async facturar(): Promise<void> {
    const p = this.pedido(), metodo = this.metodoFactura.value;
    if (!p || p.facturado || !this.esEstado(p.estado,EstadoPedidoVenta.Confirmado) || !metodo || this.metodoFactura.invalid || !this.puedeFacturar()) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    this.facturando.set(true);
    let enviada = false;
    try {
      const confirmado = await this.alerts.confirmar({titulo:'Facturar pedido',mensaje:'Se emitirá la factura vinculada y se consumirá la reserva de inventario.',detalle:'El importe se conserva y quedará pendiente de pago. No se efectuará ningún cobro.',tipo:'advertencia',confirmarTexto:'Emitir factura',cancelarTexto:'Cancelar'});
      if (!confirmado || !this.consulta.vigente(version) || !this.puedeFacturar()) return;
      enviada = true;
      this.svc.facturar(p.id,{metodoPago:metodo,totalEsperado:p.total}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          if (!this.consulta.vigente(version)) return;
          const venta = r?.data;
          if (r?.success !== true || !venta || !Number.isSafeInteger(venta.id) || venta.id <= 0 ||
              typeof venta.facturaId !== 'number' || !Number.isSafeInteger(venta.facturaId) || venta.facturaId <= 0 ||
              venta.total !== p.total) {
            this.fallo(version,'No fue posible verificar la factura vinculada.');
            return;
          }
          if (this.consulta.aplicarAccion(version,{...r,data:{...p,facturado:true,ventaId:venta.id,facturaId:venta.facturaId}})) {
            this.snack.open('Pedido facturado. Saldo pendiente de pago.','Cerrar',{duration:5000});
          }
          this.terminar(version);
        },
        error: e => this.fallo(version,mensajeVisible('facturacionPedido', e?.error?.detail || e?.error?.message || 'No fue posible facturar el pedido.')),
        complete: () => {
          if (this.consulta.vigente(version) && this.ocupado()) this.fallo(version,'No se recibió el resultado de la operación.');
        }
      });
    } catch {
      if (enviada) this.fallo(version,'No fue posible verificar el resultado de la facturación.');
      else if (this.consulta.vigente(version)) this.snack.open('No fue posible confirmar la facturación.','Cerrar',{duration:5000});
    } finally {
      if (!enviada) this.terminar(version);
    }
  }

  async anular(): Promise<void> {
    const p = this.pedido();
    if (!p || p.facturado || !this.esEstado(p.estado,EstadoPedidoVenta.Confirmado) || !this.puede('Anular')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    let enviada = false;
    try {
      const motivo = await this.alerts.solicitarTexto({titulo:'Anular pedido de venta',mensaje:'Indica el motivo de anulación.',entrada:{etiqueta:'Motivo',requerida:true},tipo:'peligro',confirmarTexto:'Anular pedido',cancelarTexto:'Cancelar'});
      if (!motivo?.trim() || !this.consulta.vigente(version) || !this.puede('Anular')) return;
      enviada = true;
      this.svc.anular(p.id,motivo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => { this.consulta.aplicarAccion(version,r); this.terminar(version); },
        error: e => this.fallo(version,e?.error?.detail || e?.error?.message || 'No fue posible anular.'),
        complete: () => {
          if (this.consulta.vigente(version) && this.ocupado()) this.fallo(version,'No se recibió el resultado de la operación.');
        }
      });
    } catch {
      if (enviada) this.fallo(version,'No fue posible verificar la anulación.');
      else if (this.consulta.vigente(version)) this.snack.open('No fue posible abrir la confirmación de anulación.','Cerrar',{duration:4000});
    } finally {
      if (!enviada) this.terminar(version);
    }
  }
}
