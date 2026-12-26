import {FormatoRegionalService} from "../../../shared/localizacion/formato-regional.service";
import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { AperturaRutaInstitucionalDirective } from '../../../shared/modal-institucional/apertura-ruta-institucional.directive';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../../shared/modal-institucional/descarte-ruta-institucional';
import { CommonModule } from '@angular/common';
import { FeedbackStateComponent } from '../../../shared/feedback-state/feedback-state.component';
import { DetalleProveedorConsulta, idDetalleProveedor, importeProveedor, fechaProveedor, lineasProveedor, aplicarTransicionProveedor, finalizarSinRespuestaProveedor } from '../detalle-proveedor-consulta';
import { Component, DestroyRef, OnInit, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subscription, forkJoin, map, switchMap } from 'rxjs';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { idComercial, paginaComercial, puedeCambiarPagina } from '../../../shared/detalle-documental/pagina-comercial';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { debounceTime, Subject, take, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { EstadoFacturaProveedor, EstadoFacturaProveedorNombre, FacturaProveedor, FacturaProveedorFormValue } from '../../../core/models/factura-proveedor.model';
import { OrdenCompra, OrdenCompraDetalle } from '../../../core/models/orden-compra.model';
import { Proveedor } from '../../../core/models/proveedor.model';
import { FacturaProveedorService } from '../../../services/factura-proveedor.service';
import { OrdenCompraService } from '../../../services/orden-compra.service';
import { ProveedorService } from '../../../services/proveedor.service';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';

const UI_FORM=[CommonModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, MatSnackBarModule, MatProgressSpinnerModule];
const UI=[...UI_FORM,RouterLink];

@Component({
  selector: 'app-facturas-proveedor-list', standalone: true, imports: [FechaRegionalPipe, NumeroRegionalPipe, ...UI,AperturaRutaInstitucionalDirective],
  template: `<section class="page"><header><div><h1>Facturas de proveedor</h1><p>Registro y seguimiento de facturas recibidas.</p></div>@if(puedeCrear()){<button type="button" mat-flat-button color="primary" appAperturaRutaInstitucional="/facturas-proveedor/nueva" moduloApertura="Compras" accionApertura="Crear"><mat-icon>add</mat-icon>Nueva factura</button>}</header><mat-card><mat-card-content><div class="filters"><mat-form-field appearance="outline"><mat-label>Buscar</mat-label><input matInput [value]="search" (input)="buscar($any($event.target).value)"></mat-form-field><mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select [value]="estado" (selectionChange)="filtrar($event.value)"><mat-option value="">Todos</mat-option><mat-option value="Borrador">Borrador</mat-option><mat-option value="Registrada">Registrada</mat-option><mat-option value="Anulada">Anulada</mat-option></mat-select></mat-form-field></div>@if(loading()){<div class="center" role="status" aria-busy="true"><mat-spinner diameter="40"></mat-spinner><span>Cargando facturas de proveedor…</span></div>}@else if(error()){<div class="center" role="alert">No fue posible cargar las facturas. <button mat-button (click)="cargar()">Reintentar</button></div>}@else{<div class="table"><table><thead><tr><th>Número</th><th>Proveedor</th><th>Emisión</th><th>Total</th><th>Estado</th><th></th></tr></thead><tbody>@for(f of facturas();track f.id){<tr><td>{{f.numeroFactura}}</td><td>{{f.proveedorNombreSnapshot}}</td><td>{{f.fechaEmisionUtc| fechaRegional:'dd/MM/yyyy'}}</td><td>{{f.moneda}} {{f.total| numeroRegional:'1.2-2'}}</td><td>{{estadoNombre(f.estado)}}</td><td><a mat-icon-button [routerLink]="['/facturas-proveedor',f.id]" aria-label="Ver factura"><mat-icon>visibility</mat-icon></a></td></tr>}@empty{<tr><td colspan="6">Sin resultados.</td></tr>}</tbody></table></div><footer><span>{{totalCount()}} registro(s)</span><div><button mat-button [disabled]="page<=1" (click)="pagina(page-1)">Anterior</button><span>Página {{page}}</span><button mat-button [disabled]="page*pageSize>=totalCount()" (click)="pagina(page+1)">Siguiente</button></div></footer>}</mat-card-content></mat-card></section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`:host{display:block;min-width:0;max-width:100%}.page{max-width:1200px;min-width:0;margin:auto;padding:16px}header,footer{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap}header{margin-bottom:16px}h1{margin:0}p{color:var(--color-text-muted)}.filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,220px);gap:12px}.center{text-align:center;padding:36px}.table{overflow:auto;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--color-border)}footer{padding-top:12px}footer div{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-width:0}@media(max-width:700px){header,footer{align-items:flex-start;flex-direction:column}.filters{grid-template-columns:1fr}}`]
})
export class FacturasProveedorListComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private listRequest?: Subscription;
  private readonly service = inject(FacturaProveedorService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly q = new Subject<string>();
  private busquedaPendiente = false;
  readonly facturas = signal<FacturaProveedor[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly totalCount = signal(0);
  readonly puedeCrear = computed(() => this.permisos.puede('Compras', 'Crear'));
  page = 1;
  pageSize = 10;
  estado: EstadoFacturaProveedorNombre | '' = '';
  search = '';

  ngOnInit(): void {
    this.q.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.busquedaPendiente) this.cargar();
    });
    this.cargar();
  }

  buscar(v: string): void {
    this.search = v;
    this.page = 1;
    this.busquedaPendiente = true;
    this.listRequest?.unsubscribe();
    this.facturas.set([]);
    this.totalCount.set(0);
    this.error.set(false);
    this.loading.set(true);
    this.q.next(v);
  }

  filtrar(v: EstadoFacturaProveedorNombre | ''): void { this.estado = v; this.page = 1; this.cargar(); }
  pagina(v: number): void {
    if (this.loading() || this.error() || !puedeCambiarPagina(v, this.pageSize, this.totalCount())) return;
    this.page = v;
    this.cargar();
  }

  cargar(): void {
    this.busquedaPendiente = false;
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.facturas.set([]);
    this.totalCount.set(0);
    const fail = () => {
      this.error.set(true);
      this.loading.set(false);
    };
    if (!this.permisos.puede('Compras', 'Ver') || !Number.isSafeInteger(this.page) ||
        this.page < 1 || this.pageSize !== 10 ||
        !['', 'Borrador', 'Registrada', 'Anulada'].includes(this.estado)) { fail(); return; }
    const filtro = {
      page: this.page, pageSize: this.pageSize, search: this.search.trim() || null,
      estado: this.estado || null, sortBy: 'FechaEmisionUtc', sortDirection: 'desc' as const
    };
    // Register the owner before subscribing: synchronous recovery must not overwrite the next request.
    const request = new Subscription();
    this.listRequest = request;
    request.add(this.service.getPaged(filtro).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!this.permisos.puede('Compras', 'Ver')) { fail(); return; }
        const page = paginaComercial(response, filtro.page, filtro.pageSize, row =>
          typeof row.numeroFactura === 'string' && row.numeroFactura.trim().length > 0 &&
          typeof row.proveedorNombreSnapshot === 'string' && typeof row.moneda === 'string' &&
          Number.isFinite(row.total) && row.total >= 0 && idComercial(row.proveedorId) &&
          idComercial(row.ordenCompraId) &&
          typeof row.fechaEmisionUtc === 'string' && Number.isFinite(Date.parse(row.fechaEmisionUtc)) &&
          [1, 2, 3, 'Borrador', 'Registrada', 'Anulada'].includes(row.estado) &&
          (!filtro.estado || this.estadoNombre(row.estado) === filtro.estado));
        if (!page) { fail(); return; }
        if (filtro.page > 1 && filtro.page > page.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.facturas.set(page.items);
        this.totalCount.set(page.totalCount);
        this.loading.set(false);
      },
      error: () => fail()
    }));
  }

  estadoNombre(e: EstadoFacturaProveedor): string {
    return e === 1 || e === 'Borrador' ? 'Borrador' : e === 2 || e === 'Registrada' ? 'Registrada' : e === 3 || e === 'Anulada' ? 'Anulada' : String(e);
  }
}

@Component({
  selector:'app-factura-proveedor-form',standalone:true,imports:[NumeroRegionalPipe, ...UI_FORM,ReactiveFormsModule],
  template:`<section class="page"><header><h1>{{esEdicion?'Editar':'Nueva'}} factura de proveedor</h1><button mat-stroked-button type="button" [disabled]="guardando()" (click)="cancelar()">Cancelar</button></header>@if(!contextoVigente()){<p role="alert">El contexto de empresa cambió. Vuelva al listado.</p>}@else if(cargando()){<div class="center"><mat-spinner diameter="40"></mat-spinner></div>}@else{@if(errorEditor();as error){<p role="alert">{{error}}</p><button mat-button type="button" (click)="reintentar()">Reintentar</button>}@if(cargandoDependencia()){<p role="status" aria-busy="true">Cargando datos de la orden…</p>}<form [formGroup]="form" (ngSubmit)="guardar()"  [attr.aria-busy]="guardando()"><mat-card [attr.inert]="guardando() ? '' : null"><mat-card-content class="grid"><mat-form-field appearance="outline"><mat-label>Proveedor</mat-label><mat-select formControlName="proveedorId" (selectionChange)="proveedor($event.value)">@for(p of proveedores();track p.id){<mat-option [value]="p.id">{{p.nombre}}</mat-option>}</mat-select></mat-form-field><mat-form-field appearance="outline"><mat-label>Orden de compra</mat-label><mat-select formControlName="ordenCompraId" (selectionChange)="orden($event.value)">@for(o of ordenes();track o.id){<mat-option [value]="o.id">{{o.numeroOrden}}</mat-option>}</mat-select></mat-form-field><mat-form-field appearance="outline"><mat-label>Número</mat-label><input matInput formControlName="numeroFactura"></mat-form-field><mat-form-field appearance="outline"><mat-label>Moneda</mat-label><input matInput formControlName="moneda" readonly></mat-form-field><mat-form-field appearance="outline"><mat-label>Emisión</mat-label><input matInput type="date" formControlName="fechaEmisionUtc"></mat-form-field><mat-form-field appearance="outline"><mat-label>Vencimiento</mat-label><input matInput type="date" formControlName="fechaVencimientoUtc"></mat-form-field><mat-form-field appearance="outline"><mat-label>Referencia fiscal</mat-label><input matInput formControlName="referenciaFiscal"></mat-form-field><mat-form-field appearance="outline"><mat-label>Observaciones</mat-label><textarea matInput formControlName="observaciones"></textarea></mat-form-field></mat-card-content></mat-card><mat-card [attr.inert]="guardando() ? '' : null"><mat-card-content><div class="row"><h2>Detalles</h2><button mat-stroked-button type="button" (click)="agregar()">Agregar línea</button></div><div formArrayName="detalles">@for(c of detalles.controls;track $index;let i=$index){<div class="detail" [formGroupName]="i"><mat-form-field appearance="outline"><mat-label>Producto</mat-label><mat-select formControlName="ordenCompraDetalleId" (selectionChange)="detalle(i)">@for(d of detallesOrden();track d.id){<mat-option [value]="d.id">{{d.productoNombreSnapshot||('Producto #'+d.productoId)}}</mat-option>}</mat-select></mat-form-field><mat-form-field appearance="outline"><mat-label>Cantidad</mat-label><input matInput type="number" formControlName="cantidadFacturada"></mat-form-field><mat-form-field appearance="outline"><mat-label>Precio</mat-label><input matInput type="number" formControlName="precioUnitario"></mat-form-field><mat-form-field appearance="outline"><mat-label>Descuento</mat-label><input matInput type="number" formControlName="descuento"></mat-form-field><mat-form-field appearance="outline"><mat-label>Impuesto</mat-label><input matInput type="number" formControlName="impuesto"></mat-form-field><button mat-icon-button type="button" [attr.aria-label]="'Quitar línea ' + (i + 1)" (click)="quitar(i)"><mat-icon aria-hidden="true">delete</mat-icon></button></div>}</div><p class="total">Total estimado: {{total()| numeroRegional:'1.2-2'}}</p></mat-card-content></mat-card>@if(errorGuardado();as mensaje){<p class="form-save-error" role="alert" data-testid="factura-proveedor-error-guardado">{{mensaje}}</p>}<div class="actions"><button mat-flat-button color="primary" type="submit" [disabled]="guardando()||cargandoDependencia()||!!errorEditor()">Guardar</button></div></form>}</section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles:[`.page{max-width:1200px;margin:auto;padding:16px}header,.row,.actions{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}mat-card{margin-bottom:16px}.detail{display:grid;grid-template-columns:minmax(0,2fr) repeat(4,minmax(0,1fr)) 48px;gap:8px}.total{text-align:right;font-weight:700}.form-save-error{color:var(--mat-sys-error,#b3261e);overflow-wrap:anywhere}.center{text-align:center;padding:36px}header,.row,.actions{flex-wrap:wrap}mat-form-field{min-width:0;max-width:100%}h1{overflow-wrap:anywhere;min-width:0}@media(max-width:1050px){.grid,.detail{grid-template-columns:minmax(0,1fr)}}`]
})
export class FacturaProveedorFormComponent implements OnInit {
  private readonly formatoRegional=inject(FormatoRegionalService);
  private readonly alerts=inject(AppAlertService);
  private readonly fb=inject(FormBuilder);
  private readonly route=inject(ActivatedRoute);
  private readonly router=inject(Router);
  private readonly service=inject(FacturaProveedorService);
  private readonly proveedoresService=inject(ProveedorService);
  private readonly ordenesService=inject(OrdenCompraService);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly tenant=inject(TenantContextService);
  private readonly destroyRef=inject(DestroyRef);
  private readonly snack=inject(MatSnackBar);

  readonly proveedores=signal<Proveedor[]>([]);
  readonly ordenes=signal<OrdenCompra[]>([]);
  readonly detallesOrden=signal<OrdenCompraDetalle[]>([]);
  readonly cargando=signal(false);
  readonly cargandoDependencia=signal(false);
  readonly guardando=signal(false);
  readonly total=signal(0);
  readonly errorEditor=signal<string|null>(null);
  readonly errorGuardado=signal<string|null>(null);
  esEdicion=false;
  facturaId?:number;
  private revision=0;
  private contexto: ReturnType<TenantContextService['contextoVerificado']>=null;
  private recuperar?:()=>void;

  readonly form=this.fb.group({proveedorId:[null as number|null,Validators.required],ordenCompraId:[null as number|null,Validators.required],numeroFactura:['',[Validators.required,Validators.maxLength(80)]],fechaEmisionUtc:[new Date().toISOString().slice(0,10),Validators.required],fechaVencimientoUtc:[''],moneda:[this.formatoRegional.estado().moneda??'',Validators.required],referenciaFiscal:[''],observaciones:[''],detalles:this.fb.array([])});
  get detalles(){return this.form.controls.detalles as FormArray;}
  contextoVigente(){return this.contexto!==null&&this.contexto===this.tenant.contextoVerificado();}
  private vigente(revision:number){return revision===this.revision&&this.contextoVigente();}
  private puedeGuardar(){return this.contextoVigente()&&this.permisos.puede('Compras',this.esEdicion?'Editar':'Crear');}

  ngOnInit(){
    this.contexto=this.tenant.contextoVerificado();
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(()=>this.recalcular());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params=>{
      const raw=params.get('id');
      const id=idDetalleProveedor(raw);
      if(raw!==null&&id===null){
        ++this.revision;this.cargando.set(true);
        this.snack.open('Identificador de factura de proveedor inválido.','Cerrar',{duration:4000});
        void this.router.navigate(['/facturas-proveedor']);return;
      }
      this.esEdicion=id!==null;this.facturaId=id??undefined;
      this.iniciar();
    });
  }

  private iniciar(){
    const rev=++this.revision, id=this.facturaId;
    this.guardando.set(false);this.cargando.set(true);this.cargandoDependencia.set(false);
    this.errorEditor.set(null);this.errorGuardado.set(null);this.recuperar=undefined;this.ordenes.set([]);this.detallesOrden.set([]);this.proveedores.set([]);
    this.detalles.clear();
    this.form.reset({fechaEmisionUtc:new Date().toISOString().slice(0,10),moneda:this.formatoRegional.estado().moneda??''});
    if(!this.vigente(rev))return;
    const proveedores=this.proveedoresService.getActivos().pipe(map(r=>{
      if(!r.success||!Array.isArray(r.data))throw Error('Proveedores no disponibles');
      return r.data;
    }));
    if(id===undefined){
      proveedores.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next:lista=>{if(!this.vigente(rev))return;this.proveedores.set(lista);this.cargando.set(false);},
        error:()=>this.fallo(rev,'No fue posible cargar los proveedores.',()=>this.iniciar())
      });
      return;
    }
    forkJoin({proveedores,factura:this.service.getById(id)}).pipe(
      switchMap(({proveedores,factura:r})=>{
        if(!this.vigente(rev))return EMPTY;
        const f=r.data;
        if(!r.success||!f||f.id!==id||!Array.isArray(f.detalles))throw Error('Factura inválida');
        if(!f.esEditable){void this.router.navigate(['/facturas-proveedor',id]);return EMPTY;}
        return forkJoin({ordenes:this.ordenesService.getPaged({page:1,pageSize:100,proveedorId:f.proveedorId}),orden:this.ordenesService.getById(f.ordenCompraId)}).pipe(map(dep=>({...dep,f,proveedores})));
      }),takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next:({ordenes,orden,f,proveedores})=>{
        if(!this.vigente(rev))return;
        const oc=orden.data;
        if(!ordenes.success||!Array.isArray(ordenes.data?.items)||!orden.success||oc?.id!==f.ordenCompraId||oc.proveedorId!==f.proveedorId||!Array.isArray(oc.detalles)){
          this.fallo(rev,'No fue posible verificar la orden de esta factura.',()=>this.iniciar());return;
        }
        this.proveedores.set(proveedores);
        this.ordenes.set([...ordenes.data.items.filter(o=>o.proveedorId===f.proveedorId&&o.id!==oc.id),oc]);
        this.detallesOrden.set(oc.detalles);
        this.form.patchValue({proveedorId:f.proveedorId,ordenCompraId:f.ordenCompraId,numeroFactura:f.numeroFactura,fechaEmisionUtc:f.fechaEmisionUtc?.slice(0,10)||'',fechaVencimientoUtc:f.fechaVencimientoUtc?.slice(0,10)||'',moneda:f.moneda,referenciaFiscal:f.referenciaFiscal||'',observaciones:f.observaciones||''});
        f.detalles.forEach(d=>this.detalles.push(this.grupo(d)));
        this.cargando.set(false);
      },
      error:e=>{
        if(!this.vigente(rev))return;
        if(e?.status===404){this.snack.open('No fue posible cargar la factura.','Cerrar',{duration:3500});void this.router.navigate(['/facturas-proveedor']);return;}
        this.fallo(rev,'No fue posible cargar la factura o sus catálogos.',()=>this.iniciar());
      }
    });
  }

  proveedor(id:number){
    if(this.guardando()||!this.contextoVigente())return;
    const rev=++this.revision;
    this.form.controls.ordenCompraId.setValue(null);
    this.detalles.clear();this.detallesOrden.set([]);this.ordenes.set([]);this.errorEditor.set(null);this.recuperar=undefined;
    this.cargandoDependencia.set(Boolean(id));
    if(!id)return;
    this.ordenesService.getPaged({page:1,pageSize:100,proveedorId:id}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{
        if(!this.vigente(rev)||this.form.controls.proveedorId.value!==id)return;
        if(!r.success||!Array.isArray(r.data?.items)){this.fallo(rev,'No fue posible cargar las órdenes del proveedor.',()=>this.proveedor(id));return;}
        this.ordenes.set(r.data.items.filter(o=>o.proveedorId===id));this.cargandoDependencia.set(false);
      },
      error:()=>this.fallo(rev,'No fue posible cargar las órdenes del proveedor.',()=>this.proveedor(id))
    });
  }

  orden(id:number){
    if(this.guardando()||!this.contextoVigente())return;
    const rev=++this.revision, proveedorId=this.form.controls.proveedorId.value;
    this.detalles.clear();this.detallesOrden.set([]);this.errorEditor.set(null);this.recuperar=undefined;
    this.cargandoDependencia.set(Boolean(id));
    if(!id)return;
    this.ordenesService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{
        if(!this.vigente(rev)||this.form.controls.ordenCompraId.value!==id||this.form.controls.proveedorId.value!==proveedorId)return;
        const oc=r.data;
        if(!r.success||oc?.id!==id||oc.proveedorId!==proveedorId||!Array.isArray(oc.detalles)){
          this.fallo(rev,'No fue posible verificar la orden seleccionada.',()=>this.orden(id));return;
        }
        this.detallesOrden.set(oc.detalles);this.form.controls.moneda.setValue(oc.moneda);
        if(!this.esEdicion)oc.detalles.forEach(d=>this.detalles.push(this.grupo(d)));
        this.cargandoDependencia.set(false);
      },
      error:()=>this.fallo(rev,'No fue posible cargar las líneas de la orden.',()=>this.orden(id))
    });
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.guardando,()=>this.puedeGuardar()&&this.esEdicion&&this.facturaId!=null,()=>JSON.stringify([this.facturaId,this.revision,this.form.getRawValue()]),this.alerts);
  }

  async cancelar(): Promise<void> {
    await descartarRutaInstitucional(this.guardando, () => this.puedeGuardar(),
      () => JSON.stringify([this.facturaId,this.revision,this.form.getRawValue()]), this.alerts,
      () => this.router.navigate(['/facturas-proveedor']));
  }
  reintentar(){if(this.contextoVigente()&&!this.guardando())this.recuperar?.();}
  private fallo(rev:number,mensaje:string,recuperar:()=>void){
    if(!this.vigente(rev))return;
    this.cargando.set(false);this.cargandoDependencia.set(false);this.errorEditor.set(mensaje);this.recuperar=recuperar;
  }
  agregar(){if(!this.guardando()&&!this.cargandoDependencia())this.detalles.push(this.grupo());}
  quitar(i:number){if(!this.guardando())this.detalles.removeAt(i);}
  detalle(i:number){
    if(this.guardando())return;
    const group=this.detalles.at(i),d=this.detallesOrden().find(x=>x.id===Number(group?.get('ordenCompraDetalleId')?.value));
    if(d)group.patchValue({cantidadFacturada:d.cantidadOrdenada,precioUnitario:d.precioUnitario,descuento:d.descuento,impuesto:d.impuesto});
  }
  async guardar():Promise<void>{
    if(this.guardando()||this.cargando()||this.cargandoDependencia()||this.errorEditor())return;
    if(!this.puedeGuardar()){this.snack.open('No tiene permiso para esta acción.','Cerrar',{duration:3500});return;}
    if(this.form.invalid||!this.detalles.length){this.form.markAllAsTouched();this.snack.open('Complete los datos requeridos.','Cerrar',{duration:3500});return;}
    const r=this.form.getRawValue(),fecha=this.iso(r.fechaEmisionUtc||''),vencimiento=r.fechaVencimientoUtc?this.iso(r.fechaVencimientoUtc):null;
    const comprobados=new Set(this.detallesOrden().map(x=>x.id));
    if(!fecha||(r.fechaVencimientoUtc&&!vencimiento)||(vencimiento&&vencimiento<fecha)||!r.numeroFactura?.trim()||!r.moneda?.trim()
      ||!r.detalles.every((d:any)=>comprobados.has(Number(d.ordenCompraDetalleId))&&[d.cantidadFacturada,d.precioUnitario,d.descuento||0,d.impuesto||0].every(x=>Number.isFinite(Number(x))))){
      this.snack.open('Revise el número, las fechas y las líneas de la factura.','Cerrar',{duration:5000});return;
    }
    const payload:FacturaProveedorFormValue={proveedorId:Number(r.proveedorId),ordenCompraId:Number(r.ordenCompraId),numeroFactura:r.numeroFactura.trim(),fechaEmisionUtc:fecha,fechaVencimientoUtc:vencimiento,moneda:r.moneda.trim().toUpperCase(),referenciaFiscal:r.referenciaFiscal?.trim()||null,observaciones:r.observaciones?.trim()||null,detalles:r.detalles.map((d:any)=>({ordenCompraDetalleId:Number(d.ordenCompraDetalleId),cantidadFacturada:Number(d.cantidadFacturada),precioUnitario:Number(d.precioUnitario),descuento:Number(d.descuento||0),impuesto:Number(d.impuesto||0),observacion:d.observacion?.trim()||null}))};
    const rev=this.revision,id=this.facturaId, previo=JSON.stringify(r);
    this.guardando.set(true);
    const confirmado=await this.alerts.confirmar({titulo:id===undefined?'Confirmar creación':'Confirmar actualización',
      mensaje:'¿Deseas guardar el borrador de la factura de proveedor?',detalle:'No se registrará ni pagará la factura en esta acción.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||this.destroyRef.destroyed||!this.vigente(rev)||id!==this.facturaId||!this.puedeGuardar()||
       this.form.invalid||this.cargando()||this.cargandoDependencia()||this.errorEditor()||JSON.stringify(this.form.getRawValue())!==previo){
      if(!this.destroyRef.destroyed && this.vigente(rev))this.guardando.set(false);
      return;
    }
    this.errorGuardado.set(null);
    const q=id===undefined?this.service.create(payload):this.service.update(id,payload);
    q.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:x=>{
        if(!this.vigente(rev))return;
        this.guardando.set(false);
        if(!this.puedeGuardar())return;
        const saved=x.data?.id;
        if(!x.success||typeof saved!=='number'||!Number.isSafeInteger(saved)||saved<=0||(id!==undefined&&id!==saved)){
          this.errorGuardado.set(x.success?'No se pudo comprobar el guardado.':x.message||'No fue posible guardar.');return;
        }
        void this.router.navigate(['/facturas-proveedor',saved]);
      },
      error:e=>{
        if(!this.vigente(rev))return;
        this.guardando.set(false);this.errorGuardado.set(e.error?.detail||e.error?.message||'No fue posible guardar.');
      }
    });
  }
  private grupo(d?:any){return this.fb.group({ordenCompraDetalleId:[d?.ordenCompraDetalleId??d?.id??null,Validators.required],cantidadFacturada:[d?.cantidadFacturada??d?.cantidadOrdenada??0,[Validators.required,Validators.min(.0001)]],precioUnitario:[d?.precioUnitario??0,[Validators.required,Validators.min(0)]],descuento:[d?.descuento??0,Validators.min(0)],impuesto:[d?.impuesto??0,Validators.min(0)],observacion:[d?.observacion??null]});}
  private recalcular(){let t=0;this.detalles.controls.forEach(c=>t+=Number(c.get('cantidadFacturada')?.value||0)*Number(c.get('precioUnitario')?.value||0)-Number(c.get('descuento')?.value||0)+Number(c.get('impuesto')?.value||0));this.total.set(t);}
  private iso(value:string):string|null{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const date=new Date(value+'T00:00:00.000Z');
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date.toISOString():null;
  }
}

@Component({
 selector:'app-factura-proveedor-detail',standalone:true,imports:[FechaRegionalPipe, NumeroRegionalPipe, ...UI,FeedbackStateComponent, AperturaRutaInstitucionalDirective],
 template:`<section class="page">@if(cargando()){<app-feedback-state type="loading" title="Cargando factura de proveedor"></app-feedback-state>}@else if(errorCarga()){<app-feedback-state type="error" [title]="errorCarga()">@if(reintentable()){<button mat-button type="button" (click)="cargar()">Reintentar</button>}<a mat-stroked-button routerLink="/facturas-proveedor">Volver</a></app-feedback-state>}@else if(factura();as f){<header><div><a mat-icon-button routerLink="/facturas-proveedor" aria-label="Volver a facturas de proveedor"><mat-icon>arrow_back</mat-icon></a><h1>Factura {{f.numeroFactura}}</h1></div><div>@if(f.esEditable&&!procesando()&&permisos.puede('Compras','Ver')&&permisos.puede('Compras','Editar')){<button type="button" mat-stroked-button [appAperturaRutaInstitucional]="['/facturas-proveedor',f.id,'editar']" moduloApertura="Compras" accionApertura="Editar">Editar</button>} @if(esBorrador(f.estado)&&permisos.puede('Compras','Ver')&&permisos.puede('Compras','Confirmar')){<button mat-flat-button color="primary" [disabled]="procesando()" (click)="registrar()">Registrar</button>} @if(esRegistrada(f.estado)&&permisos.puede('Compras','Ver')&&permisos.puede('Compras','Anular')){<button mat-stroked-button color="warn" [disabled]="procesando()" (click)="anular()">Anular</button>}</div></header><mat-card><mat-card-content><p><strong>Proveedor:</strong> {{f.proveedorNombreSnapshot}}</p><p><strong>Estado:</strong> {{estadoNombre(f.estado)}}</p><p><strong>Emisión:</strong> {{f.fechaEmisionUtc| fechaRegional:'dd/MM/yyyy'}} · <strong>Total:</strong> {{f.moneda}} {{f.total| numeroRegional:'1.2-2'}}</p>@if(f.observaciones){<p>{{f.observaciones}}</p>}@if(esAnulada(f.estado)){<p><strong>Motivo de anulación:</strong> {{f.motivoAnulacion||'—'}}</p>}</mat-card-content></mat-card><mat-card><mat-card-content><div class="table"><table><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead><tbody>@for(d of f.detalles;track d.id){<tr><td>{{d.productoNombreSnapshot}}</td><td>{{d.cantidadFacturada}}</td><td>{{d.precioUnitario| numeroRegional:'1.2-2'}}</td><td>{{d.total| numeroRegional:'1.2-2'}}</td></tr>}</tbody></table></div></mat-card-content></mat-card>}</section>`,
 changeDetection: ChangeDetectionStrategy.Eager,
 styles:[`.page{max-width:1200px;margin:auto;padding:16px}header{display:flex;justify-content:space-between;gap:16px;align-items:center;margin-bottom:16px}header>div{display:flex;gap:8px;align-items:center;min-width:0;flex-wrap:wrap}h1{margin:0;overflow-wrap:anywhere;min-width:0}mat-card{margin-bottom:16px}.table{overflow:auto;max-width:100%;min-width:0;contain:inline-size}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--color-border)}.center{text-align:center;padding:36px}@media(max-width:700px){header{align-items:flex-start;flex-direction:column}}`]
})
export class FacturaProveedorDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(FacturaProveedorService);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permisos = inject(PermisosRuntimeService);
  private readonly consulta = new DetalleProveedorConsulta<FacturaProveedor>(
    this.destroyRef, id => this.permisos.puede('Compras', 'Ver') ? this.service.getById(id) : throwError(() => ({ status: 403 })),
    d => this.permisos.puede('Compras', 'Ver') &&
      typeof d.numeroFactura === 'string' && d.numeroFactura.trim().length > 0 &&
      typeof d.proveedorNombreSnapshot === 'string' && typeof d.moneda === 'string' && importeProveedor(d.total) &&
      [1, 2, 3, 'Borrador', 'Registrada', 'Anulada'].includes(d.estado) &&
      idComercial(d.proveedorId) && idComercial(d.ordenCompraId) &&
      fechaProveedor(d.fechaEmisionUtc) && typeof d.esEditable === 'boolean' &&
      lineasProveedor(d.detalles, l => idComercial(l.productoId) && idComercial(l.ordenCompraDetalleId) &&
        typeof l.productoNombreSnapshot === 'string' && Number.isFinite(l.cantidadFacturada) && l.cantidadFacturada > 0 &&
        importeProveedor(l.precioUnitario) && importeProveedor(l.total)),
    { invalido: 'Identificador de factura de proveedor inválido.',
      noDisponible: 'No se encontró la factura de proveedor o no está disponible.',
      error: 'No fue posible cargar la factura de proveedor.' }
  );
  readonly factura = this.consulta.registro;
  readonly cargando = this.consulta.cargando;
  readonly errorCarga = this.consulta.error;
  readonly reintentable = this.consulta.reintentable;
  readonly procesando = this.consulta.ocupado;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => this.consulta.cargar(params.get('id')));
  }

  cargar(): void { this.consulta.cargar(this.route.snapshot.paramMap.get('id')); }

  async registrar(): Promise<void> {
    const f = this.factura();
    if (!f || !this.esBorrador(f.estado) || !this.permisos.puede('Compras', 'Ver') || !this.permisos.puede('Compras', 'Confirmar')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    let enviada = false;
    try {
      const confirmado = await this.alerts.confirmar({titulo:'Registrar factura de proveedor',mensaje:'La factura pasará a estado Registrada.',detalle:'Verifica que los importes y el documento del proveedor sean correctos antes de continuar.',tipo:'advertencia',confirmarTexto:'Registrar',cancelarTexto:'Cancelar'});
      if (!confirmado || !this.consulta.vigente(version) || !this.permisos.puede('Compras', 'Ver') || !this.permisos.puede('Compras', 'Confirmar')) return;
      enviada = true;
      this.service.registrar(f.id).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => { aplicarTransicionProveedor(this.consulta, version, r, 'Registrada', this.permisos.puede('Compras', 'Ver')); this.consulta.terminarAccion(version); },
        error: () => { this.consulta.resultadoIncierto(version); this.consulta.terminarAccion(version); },
        complete: () => finalizarSinRespuestaProveedor(this.consulta, version)
      });
    } finally {
      if (!enviada) this.consulta.terminarAccion(version);
    }
  }

  async anular(): Promise<void> {
    const f = this.factura();
    if (!f || !this.esRegistrada(f.estado) || !this.permisos.puede('Compras', 'Ver') || !this.permisos.puede('Compras', 'Anular')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    let enviada = false;
    try {
      const motivo = await this.alerts.solicitarTexto({titulo:'Anular factura de proveedor',mensaje:'Indica el motivo de anulación.',entrada:{etiqueta:'Motivo',requerida:true},tipo:'peligro',confirmarTexto:'Anular factura',cancelarTexto:'Cancelar'});
      if (!motivo?.trim() || motivo.trim().length > 500 || !this.consulta.vigente(version) || !this.permisos.puede('Compras', 'Ver') || !this.permisos.puede('Compras', 'Anular')) return;
      enviada = true;
      this.service.anular(f.id, motivo.trim()).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => { aplicarTransicionProveedor(this.consulta, version, r, 'Anulada', this.permisos.puede('Compras', 'Ver')); this.consulta.terminarAccion(version); },
        error: () => { this.consulta.resultadoIncierto(version); this.consulta.terminarAccion(version); },
        complete: () => finalizarSinRespuestaProveedor(this.consulta, version)
      });
    } finally {
      if (!enviada) this.consulta.terminarAccion(version);
    }
  }

  estadoNombre(e: EstadoFacturaProveedor) { if(e===1||e==='Borrador')return'Borrador';if(e===2||e==='Registrada')return'Registrada';if(e===3||e==='Anulada')return'Anulada';return String(e); }
  esBorrador(e: EstadoFacturaProveedor) { return e===1||e==='Borrador'; }
  esRegistrada(e: EstadoFacturaProveedor) { return e===2||e==='Registrada'; }
  esAnulada(e: EstadoFacturaProveedor) { return e===3||e==='Anulada'; }
}
