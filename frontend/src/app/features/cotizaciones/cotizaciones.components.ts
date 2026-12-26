import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { AperturaRutaInstitucionalDirective } from '../../shared/modal-institucional/apertura-ruta-institucional.directive';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { CommonModule } from '@angular/common';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { idComercial, paginaComercial, puedeCambiarPagina } from '../../shared/detalle-documental/pagina-comercial';
import { DetalleDocumentalConsulta } from '../../shared/detalle-documental/detalle-documental-consulta';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import { Component, DestroyRef, OnDestroy, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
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
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Cliente } from '../../core/models/cliente.model';
import { Producto } from '../../core/models/producto.model';
import { ClienteService } from '../../services/cliente.service';
import { ProductoService } from '../../services/producto.service';
import { Cotizacion, CotizacionDetalleInput, EstadoCotizacion } from './cotizacion.model';
import { CotizacionService } from './cotizacion.service';
import { EMPTY, Subscription, expand, forkJoin, map, reduce } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
const UI_FORM=[CommonModule,MatButtonModule,MatCardModule,MatFormFieldModule,MatIconModule,MatInputModule,MatSelectModule,MatSnackBarModule,MatProgressSpinnerModule];
const UI=[...UI_FORM,RouterLink];
const estado=(e:EstadoCotizacion)=>EstadoCotizacion[e]??String(e);
@Component({selector:'app-cotizaciones-list',standalone:true,imports:[FechaRegionalPipe, NumeroRegionalPipe, ...UI,AperturaRutaInstitucionalDirective],template:`<section class="page"><header><div><h1>Cotizaciones</h1><p>Gestión comercial de cotizaciones.</p></div>@if(puede('Crear')&&puede('Ver')){<button type="button" mat-flat-button color="primary" appAperturaRutaInstitucional="/cotizaciones/nueva" moduloApertura="Ventas" accionApertura="Crear"><mat-icon>add</mat-icon>Nueva</button>}</header><mat-card><mat-card-content><div class="filters"><mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select [value]="filtroEstado" (selectionChange)="filtrar($event.value)"><mat-option [value]="null">Todos</mat-option>@for(e of estados;track e){<mat-option [value]="e">{{nombre(e)}}</mat-option>}</mat-select></mat-form-field></div>@if(loading()){<div class="center" role="status" aria-busy="true"><mat-spinner diameter="40" aria-hidden="true"/><span>Cargando cotizaciones…</span></div>}@else if(error()){<div class="center" role="alert">No fue posible cargar las cotizaciones. <button mat-button type="button" (click)="cargar()">Reintentar</button></div>}@else{@if(!items().length){<div class="center" role="status">Sin resultados.</div>}@else{<div class="table" role="region" aria-label="Tabla de cotizaciones" tabindex="0"><table><thead><tr><th>ID</th><th>Cliente</th><th>Creada</th><th>Estado</th><th>Total</th><th></th></tr></thead><tbody>@for(c of items();track c.id){<tr><td>COT-{{c.id}}</td><td>{{c.clienteNombreSnapshot}}</td><td>{{c.createdAt| fechaRegional:'dd/MM/yyyy'}}</td><td>{{nombre(c.estado)}}</td><td>{{c.total| numeroRegional:'1.2-2'}}</td><td><a mat-icon-button [routerLink]="['/cotizaciones',c.id]" aria-label="Ver cotización"><mat-icon>visibility</mat-icon></a>@if(nombre(c.estado)===nombre(EstadoCotizacion.Borrador)&&puede('Editar')&&puede('Ver')){<button type="button" mat-icon-button [appAperturaRutaInstitucional]="['/cotizaciones',c.id,'editar']" moduloApertura="Ventas" accionApertura="Editar" aria-label="Editar cotización"><mat-icon>edit</mat-icon></button>}</td></tr>}</tbody></table></div>}@if(total()>0){<footer><span>{{total()}} registro(s)</span><div><button mat-button [disabled]="page<=1" (click)="pagina(page-1)">Anterior</button><span>Página {{page}}</span><button mat-button [disabled]="page*pageSize>=total()" (click)="pagina(page+1)">Siguiente</button></div></footer>}}</mat-card-content></mat-card></section>`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`:host{display:block;min-width:0;max-width:100%}.page{max-width:1200px;min-width:0;margin:auto;padding:16px}header,footer{display:flex;justify-content:space-between;gap:16px;align-items:center}header{margin-bottom:16px}h1{margin:0}.filters{max-width:280px}.center{text-align:center;padding:36px}.table{overflow:auto;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--color-border)}footer{padding-top:12px}footer div{display:flex;gap:8px;align-items:center;min-width:0;max-width:100%;flex-wrap:wrap}@media(max-width:700px){header,footer{align-items:flex-start;flex-direction:column}}`]})
export class CotizacionesListComponent implements OnInit, OnDestroy{private carga?:Subscription;private svc=inject(CotizacionService);private permisos=inject(PermisosRuntimeService);readonly items=signal<Cotizacion[]>([]);readonly total=signal(0);readonly loading=signal(false);readonly error=signal(false);readonly EstadoCotizacion=EstadoCotizacion;readonly estados=[1,2,3,4,5] as EstadoCotizacion[];page=1;pageSize=10;filtroEstado:EstadoCotizacion|null=null;ngOnInit(){this.cargar()}puede(a:string){return this.permisos.puede('Ventas',a)}nombre(e:EstadoCotizacion|string):string{return typeof e==='string'?e:estado(e)}filtrar(e:EstadoCotizacion|null){this.filtroEstado=e??null;this.page=1;this.cargar()}pagina(p:number){if(this.loading()||this.error()||!puedeCambiarPagina(p,this.pageSize,this.total()))return;this.page=p;this.cargar()}
  ngOnDestroy(): void { this.carga?.unsubscribe(); }
  cargar(): void {
    this.carga?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.items.set([]);
    this.total.set(0);
    const filtro = {page:this.page,pageSize:this.pageSize,estado:this.filtroEstado,sortBy:'CreatedAt',sortDirection:'desc' as const};
    if (!this.puede('Ver') || !idComercial(filtro.page) || filtro.pageSize !== 10 || (filtro.estado !== null && !this.estados.includes(filtro.estado))) {
      this.error.set(true);
      this.loading.set(false);
      return;
    }
    const request = new Subscription();
    this.carga = request;
    request.add(this.svc.getPaged(filtro).subscribe({
      next: r => {
        if (!this.puede('Ver')) { this.error.set(true); this.loading.set(false); return; }
        const value = paginaComercial(r,filtro.page,filtro.pageSize,row =>
          idComercial(row.clienteId) && typeof row.clienteNombreSnapshot === 'string' && Number.isFinite(row.total) && row.total >= 0 &&
          typeof row.createdAt === 'string' && Number.isFinite(Date.parse(row.createdAt)) && this.estados.some(e => row.estado === e || String(row.estado) === estado(e)) &&
          (filtro.estado === null || row.estado === filtro.estado || String(row.estado) === estado(filtro.estado)));
        if (!value) {
          this.error.set(true);
        } else {
          if (filtro.page > 1 && filtro.page > value.totalPages) { this.page = 1; this.cargar(); return; }
          this.items.set(value.items);
          this.total.set(value.totalCount);
        }
        this.loading.set(false);
      },
      error: () => { this.error.set(true); this.loading.set(false); },
      complete: () => { if (!request.closed && this.carga === request && this.loading()) { this.error.set(true); this.loading.set(false); } }
    }));
  }
}
@Component({selector:'app-cotizacion-form',standalone:true,imports:[...UI_FORM,ReactiveFormsModule,FeedbackStateComponent],template:`@if (!contextoVigente()) { <p role="alert">La empresa o los permisos cambiaron. Vuelve a abrir el formulario.</p> } @else {<section class="page"><header><h1>{{editando?'Editar':'Nueva'}} cotización</h1><button mat-stroked-button type="button" [disabled]="saving()" (click)="cancelar()">Cancelar</button></header>@if(loading()){<app-feedback-state type="loading" title="Cargando formulario de cotización"></app-feedback-state>}@else if(cargaError()){<app-feedback-state type="error" [title]="cargaError()">@if(reintentable()){<button mat-button type="button" (click)="reintentar()">Reintentar</button>}</app-feedback-state>}@else if(!clientes().length || !productos().length){<p role="status">Se requiere al menos un cliente y un producto activos.</p>}@else{<form [formGroup]="form" (ngSubmit)="guardar()"><mat-card><mat-card-content class="grid"><mat-form-field appearance="outline"><mat-label>Cliente</mat-label><mat-select formControlName="clienteId">@for(c of clientes();track c.id){<mat-option [value]="c.id">{{c.nombre}}</mat-option>}</mat-select></mat-form-field><mat-form-field appearance="outline"><mat-label>Observaciones</mat-label><textarea matInput formControlName="observaciones"></textarea></mat-form-field></mat-card-content></mat-card><mat-card><mat-card-content><div class="row"><h2>Detalles</h2><button mat-stroked-button type="button" (click)="agregar()">Agregar</button></div><div formArrayName="detalles">@for(g of detalles.controls;track $index;let i=$index){<div class="detail" [formGroupName]="i"><mat-form-field appearance="outline"><mat-label>Producto</mat-label><mat-select formControlName="productoId" (selectionChange)="producto(i,$event.value)">@for(p of productos();track p.id){<mat-option [value]="p.id">{{p.nombre}}</mat-option>}</mat-select></mat-form-field><mat-form-field appearance="outline"><mat-label>Cantidad</mat-label><input matInput type="number" min="0.0001" step="0.0001" formControlName="cantidad"></mat-form-field><mat-form-field appearance="outline"><mat-label>Precio (catálogo)</mat-label><input matInput type="number" formControlName="precioUnitario" readonly aria-readonly="true"></mat-form-field><button mat-icon-button type="button" (click)="quitar(i)" aria-label="Quitar detalle"><mat-icon>delete</mat-icon></button></div>}</div>@if(!detalles.length){<p>Agregue al menos un producto.</p>}</mat-card-content></mat-card>@if(guardadoError()){<p class="save-error" role="alert" data-testid="cotizacion-guardado-error">{{guardadoError()}}</p>}<div class="actions"><button mat-flat-button color="primary" type="submit" [disabled]="saving() || incierto()">{{saving()?"Guardando…":"Guardar"}}</button></div></form>}</section>}`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.page{max-width:1100px;margin:auto;padding:16px}header,.row,.actions{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.detail{display:grid;grid-template-columns:2fr 1fr 1fr 48px;gap:8px}mat-card{margin-bottom:16px}.save-error{color:var(--color-text);overflow-wrap:anywhere}.center{text-align:center;padding:36px}@media(max-width:760px){.grid,.detail{grid-template-columns:1fr}}`]})
export class CotizacionFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly svc = inject(CotizacionService);
  private readonly cs = inject(ClienteService);
  private readonly ps = inject(ProductoService);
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

  editando = false;
  readonly clientes = signal<Cliente[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly cargaError = signal('');
  readonly guardadoError = signal('');
  readonly reintentable = signal(false);
  readonly incierto = signal(false);
  readonly form = this.fb.group({
    clienteId:[null as number|null,Validators.required],
    observaciones:[''],
    detalles:this.fb.array([])
  });

  get detalles(): FormArray { return this.form.controls.detalles as FormArray; }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => this.cargar(p.get('id')));
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.saving,()=>this.contextoVigente()&&this.editando&&this.id!=null,()=>JSON.stringify([this.id,this.revision,this.incierto(),this.form.getRawValue()]),this.alerts);
  }

  async cancelar(): Promise<void> {
    await descartarRutaInstitucional(this.saving, () => this.contextoVigente(),
      () => JSON.stringify([this.id,this.revision,this.incierto(),this.form.getRawValue()]), this.alerts,
      () => this.router.navigate(['/cotizaciones']));
  }

  reintentar(): void {
    if (this.reintentable() && !this.loading()) this.cargar(this.route.snapshot.paramMap.get('id'));
  }

  private cargar(raw: string|null): void {
    const revision = ++this.revision;
    this.carga?.unsubscribe();
    this.editando = raw !== null || this.route.routeConfig?.path?.includes(':id') === true;
    const id = raw !== null && /^[1-9][0-9]*$/.test(raw) ? Number(raw) : undefined;
    this.id = idComercial(id) ? id : undefined;
    this.form.enable({emitEvent:false});
    this.form.reset({clienteId:null,observaciones:''});
    this.detalles.clear();
    this.clientes.set([]);
    this.productos.set([]);
    this.saving.set(false);
    this.incierto.set(false);
    this.guardadoError.set('');
    this.cargaError.set('');
    this.reintentable.set(false);
    this.loading.set(true);
    if (this.editando && !this.id) {
      this.errorCarga('Identificador de cotización inválido.',false);
      return;
    }

    const idSolicitado = this.id;
    const clientes$ = this.cs.getActivos().pipe(map(r => {
      if (r?.success !== true || !Array.isArray(r.data) || !r.data.every(c => c && idComercial(c.id))) {
        throw new Error('Catálogo de clientes inválido');
      }
      return r.data;
    }));
    const pagina = (p: number) => this.ps.getPaged({page:p,pageSize:100,activo:true}).pipe(map(r => {
      const resultado = paginaComercial(r,p,100,item => typeof item.nombre === 'string');
      if (!resultado) throw new Error('Catálogo de productos inválido');
      return resultado;
    }));
    const productos$ = pagina(1).pipe(
      expand(p => p.page < p.totalPages ? pagina(p.page + 1) : EMPTY,1),
      reduce((items, p) => items.concat(p.items), [] as Producto[]),
      map(items => {
        if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Productos duplicados');
        return items;
      })
    );
    const cotizacion$ = idSolicitado === undefined ? null : this.svc.getById(idSolicitado);
    const catalogos$ = forkJoin({clientes:clientes$,productos:productos$});
    const contexto$: Observable<{catalogos:{clientes:Cliente[];productos:Producto[]};detalle:ApiResponse<Cotizacion>|null}> = cotizacion$ ? forkJoin({catalogos:catalogos$,detalle:cotizacion$})
      : catalogos$.pipe(map(catalogos => ({catalogos,detalle:null})));

    this.carga = contexto$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({catalogos,detalle}) => {
        if (!this.contextoVigente() || revision !== this.revision) return;
        if (idSolicitado !== undefined) {
          const c = detalle?.data;
          if (detalle?.success !== true || !c || c.id !== idSolicitado || !idComercial(c.clienteId) ||
              !Array.isArray(c.detalles) || !c.detalles.every(d => d && idComercial(d.id) && idComercial(d.productoId) &&
                (d.productoVarianteId == null || idComercial(d.productoVarianteId)) &&
                Number.isFinite(d.cantidad) && d.cantidad >= .0001 && Number.isFinite(d.precioUnitario) && d.precioUnitario >= 0)) {
            this.errorCarga('No se encontró la cotización o no está disponible.',true);
            return;
          }
          if (!this.borrador(c)) {
            this.errorCarga('Solo se pueden editar cotizaciones en borrador.',false);
            return;
          }
          this.form.patchValue({clienteId:c.clienteId,observaciones:c.observaciones ?? ''});
          c.detalles.forEach(d => this.detalles.push(this.grupo(d)));
        } else {
          this.agregar();
        }
        this.clientes.set(catalogos.clientes);
        this.productos.set(catalogos.productos);
        this.loading.set(false);
      },
      error: e => {
        if (!this.contextoVigente() || revision !== this.revision) return;
        const noDisponible = idSolicitado !== undefined && [403,404].includes(e?.status);
        this.errorCarga(noDisponible ? 'No se encontró la cotización o no está disponible.' : 'No fue posible cargar el formulario de cotización.',!noDisponible);
      },
      complete: () => {
        if (!this.destroyRef.destroyed && revision === this.revision && this.loading()) {
          this.errorCarga('No fue posible cargar el formulario de cotización.',true);
        }
      }
    });
  }

  private borrador(c: Cotizacion): boolean {
    return c.estado === EstadoCotizacion.Borrador || String(c.estado) === 'Borrador';
  }
  private errorCarga(texto: string, reintentar: boolean): void {
    this.cargaError.set(texto);
    this.reintentable.set(reintentar);
    this.loading.set(false);
  }
  private grupo(d?: Partial<CotizacionDetalleInput>) {
    return this.fb.group({
      id:[d?.id ?? null],
      productoId:[d?.productoId ?? null as number|null,Validators.required],
      productoVarianteId:[d?.productoVarianteId ?? null],
      cantidad:[d?.cantidad ?? 1,[Validators.required,Validators.min(.0001)]],
      precioUnitario:[d?.precioUnitario ?? 0,[Validators.required,Validators.min(0)]]
    });
  }
  agregar(): void { if (!this.saving()) this.detalles.push(this.grupo()); }
  quitar(i: number): void { if (!this.saving()) this.detalles.removeAt(i); }
  producto(i: number,id: number): void {
    const p = this.productos().find(x => x.id === id);
    if (p && !this.saving()) this.detalles.at(i).patchValue({precioUnitario:p.precio ?? 0,productoVarianteId:null});
  }

  async guardar():Promise<void> {
    if(!this.contextoVigente())return;
    if (this.loading() || this.cargaError() || this.saving() || this.incierto() || (this.editando && !this.id)) return;
    this.guardadoError.set('');
    const v = this.form.getRawValue();
    const id = this.id;
    if (this.form.invalid || !idComercial(v.clienteId) || !this.clientes().some(c => c.id === v.clienteId) ||
        !v.detalles.length || !(v.detalles as CotizacionDetalleInput[]).every(d => idComercial(d.productoId) &&
          this.productos().some(p => p.id === d.productoId) && Number.isFinite(d.cantidad) && d.cantidad >= .0001 &&
          Number.isFinite(d.precioUnitario) && d.precioUnitario >= 0)) {
      this.form.markAllAsTouched();
      this.guardadoError.set('Seleccioná un cliente y productos válidos y revisá las cantidades.');
      return;
    }
    const detalles = (v.detalles as CotizacionDetalleInput[]).map(d => ({
      id:d.id ?? undefined,productoId:d.productoId,productoVarianteId:d.productoVarianteId ?? null,
      cantidad:d.cantidad,precioUnitario:d.precioUnitario
    }));
    const payload = {clienteId:v.clienteId,observaciones:v.observaciones?.trim() || null,detalles};
    const revision=this.revision, previo=JSON.stringify(v);
    this.saving.set(true);
    const confirmado=await this.alerts.confirmar({titulo:id===undefined?'Confirmar creación':'Confirmar actualización',
      mensaje:'¿Deseas guardar el borrador de la cotización?',detalle:'No se enviará ni se aceptará la cotización al guardar.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||!this.contextoVigente()||revision!==this.revision||id!==this.id||
       this.loading()||this.cargaError()||this.incierto()||this.form.invalid||previo!==JSON.stringify(this.form.getRawValue())){
      if(revision===this.revision&&!this.destroyRef.destroyed)this.saving.set(false);return;
    }
    this.form.disable({emitEvent:false});
    const desbloquear = () => { this.saving.set(false); this.form.enable({emitEvent:false}); };
    const incierto = () => {
      desbloquear();
      this.incierto.set(true);
      this.guardadoError.set('No se pudo confirmar el guardado. Revisá el listado antes de repetir el envío.');
    };
    let recibida = false;
    (id === undefined ? this.svc.create(payload) : this.svc.update(id,{id,...payload}))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          recibida = true;
          if (!this.contextoVigente() || revision !== this.revision) return;
          const c = r?.data;
          if (r?.success === false) {
            desbloquear();
            this.guardadoError.set(r.message || 'No fue posible guardar la cotización.');
          } else if (r?.success === true && c && idComercial(c.id) && (id === undefined || c.id === id) &&
              c.clienteId === payload.clienteId && this.borrador(c)) {
            this.incierto.set(true);
            const noAbierta = () => {
              if (!this.contextoVigente() || revision !== this.revision) return;
              desbloquear();
              this.guardadoError.set('Cotización guardada. Consultala desde el listado.');
            };
            void this.router.navigate(['/cotizaciones',c.id]).then(ok => { if (!ok) noAbierta(); }).catch(noAbierta);
          } else {
            incierto();
          }
        },
        error: e => {
          if (!this.contextoVigente() || revision !== this.revision) return;
          if ([400,401,403,404,409,422].includes(e?.status)) {
            desbloquear();
            const mensaje = e?.error?.detail || e?.error?.message;
            this.guardadoError.set(typeof mensaje === 'string' && mensaje ? mensaje : 'No fue posible guardar la cotización.');
          } else incierto();
        },
        complete: () => {
          if (!recibida && this.contextoVigente() && revision === this.revision) incierto();
        }
      });
  }
}
@Component({selector:'app-cotizacion-detail',standalone:true,imports:[NumeroRegionalPipe, ...UI,MatTooltipModule,FeedbackStateComponent,AperturaRutaInstitucionalDirective],template:`@if (!contextoVigente()) {<p role="alert">La empresa activa cambió. Vuelve a abrir la sección.</p>} @else {<section class="page">@if(loading()){<app-feedback-state type="loading" title="Cargando cotización"></app-feedback-state>}@else if(error()){<app-feedback-state type="error" [title]="error()">@if(reintentable()){<button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>}<a mat-icon-button routerLink="/cotizaciones" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></a></app-feedback-state>}@else if(cotizacion();as c){<header><div><h1>Cotización COT-{{c.id}}</h1><p>{{c.clienteNombreSnapshot}} · {{nombre(c.estado)}}</p></div><a mat-icon-button routerLink="/cotizaciones" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></a></header><div class="actions">@if(esEstado(c.estado,EstadoCotizacion.Borrador)&&puede('Editar')){<button type="button" mat-icon-button [appAperturaRutaInstitucional]="['/cotizaciones',c.id,'editar']" moduloApertura="Ventas" accionApertura="Editar" aria-label="Editar" title="Editar" matTooltip="Editar"><mat-icon aria-hidden="true">edit</mat-icon></button>}@if(esEstado(c.estado,EstadoCotizacion.Borrador)&&puede('Confirmar')){<button type="button" mat-icon-button color="primary" [disabled]="ocupado()" (click)="accion('enviar')" aria-label="Enviar" title="Enviar" matTooltip="Enviar"><mat-icon aria-hidden="true">send</mat-icon></button>}@if(esEstado(c.estado,EstadoCotizacion.Enviada)&&puede('Aprobar')){<button type="button" mat-icon-button color="primary" [disabled]="ocupado()" (click)="accion('aceptar')" aria-label="Aceptar" title="Aceptar" matTooltip="Aceptar"><mat-icon aria-hidden="true">check</mat-icon></button>}@if(esEstado(c.estado,EstadoCotizacion.Enviada)&&puede('Rechazar')){<button type="button" mat-icon-button color="warn" [disabled]="ocupado()" (click)="rechazar()" aria-label="Rechazar" title="Rechazar" matTooltip="Rechazar"><mat-icon aria-hidden="true">close</mat-icon></button>}@if(esEstado(c.estado,EstadoCotizacion.Aceptada)&&puede('Confirmar')&&puede('Crear')){<button type="button" mat-icon-button color="primary" [disabled]="ocupado()" (click)="accion('convertir')" aria-label="Convertir" title="Convertir" matTooltip="Convertir"><mat-icon aria-hidden="true">swap_horiz</mat-icon></button>}@if(puede('Duplicar')){<button type="button" mat-icon-button [disabled]="ocupado()" (click)="accion('duplicar')" aria-label="Duplicar" title="Duplicar" matTooltip="Duplicar"><mat-icon aria-hidden="true">content_copy</mat-icon></button>}</div><mat-card><mat-card-content><p><strong>Cliente:</strong> {{c.clienteNombreSnapshot}}</p><p><strong>Documento:</strong> {{c.clienteDocumentoSnapshot||'—'}}</p><p><strong>Total:</strong> {{c.total| numeroRegional:'1.2-2'}}</p>@if(c.observaciones){<p><strong>Observaciones:</strong> {{c.observaciones}}</p>}@if(c.motivoRechazo){<p><strong>Motivo de rechazo:</strong> {{c.motivoRechazo}}</p>}<div class="table"><table><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead><tbody>@for(d of c.detalles;track d.id){<tr><td>{{d.productoNombreSnapshot||('Producto #'+d.productoId)}}</td><td>{{d.cantidad| numeroRegional:'1.0-4'}}</td><td>{{d.precioUnitario| numeroRegional:'1.2-4'}}</td><td>{{d.total| numeroRegional:'1.2-4'}}</td></tr>}</tbody></table></div></mat-card-content></mat-card>}</section>}`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.page{max-width:1100px;margin:auto;padding:16px}header,.actions{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}.actions{justify-content:flex-start;flex-wrap:wrap}.center{text-align:center;padding:36px}.table{overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:10px;text-align:left;border-bottom:1px solid var(--color-border)}@media(max-width:700px){header{align-items:flex-start;flex-direction:column}}`]})
export class CotizacionDetailComponent implements OnInit {
  private readonly svc = inject(CotizacionService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  contextoVigente(): boolean { return !this.destroyRef.destroyed && !!this.contextoInicial && this.contextoInicial === this.tenant.contextoVerificado(); }
  private readonly consulta = new DetalleDocumentalConsulta<Cotizacion>(
    this.destroyRef, id => this.svc.getById(id),
    c => typeof c.clienteNombreSnapshot === 'string' && Number.isSafeInteger(c.clienteId) &&
      Number.isFinite(c.total) && [1,2,3,4,5,'Borrador','Enviada','Aceptada','Rechazada','Convertida'].includes(c.estado) &&
      Array.isArray(c.detalles) && c.detalles.every(d => !!d && Number.isSafeInteger(d.id) && Number.isFinite(d.cantidad) && Number.isFinite(d.precioUnitario) && Number.isFinite(d.total)),
    { invalido: 'Identificador de cotización inválido.',
      noDisponible: 'No se encontró la cotización o no está disponible.',
      error: 'No fue posible cargar la cotización.' }
  );
  readonly cotizacion = this.consulta.registro;
  readonly loading = this.consulta.cargando;
  readonly error = this.consulta.error;
  readonly reintentable = this.consulta.reintentable;
  readonly ocupado = this.consulta.ocupado;
  readonly EstadoCotizacion = EstadoCotizacion;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => { if (this.contextoVigente()) this.consulta.cargar(p.get('id')); });
  }
  cargar(): void { if (this.contextoVigente()) this.consulta.cargar(this.route.snapshot.paramMap.get('id')); }
  puede(a: string): boolean { return this.contextoVigente() && this.permisos.puede('Ventas', a); }
  nombre(e: EstadoCotizacion): string { return typeof e === 'number' ? (EstadoCotizacion[e] ?? String(e)) : String(e); }
  esEstado(actual: EstadoCotizacion, esperado: EstadoCotizacion): boolean {
    return actual === esperado || String(actual) === EstadoCotizacion[esperado];
  }
  private autorizada(c: Cotizacion, a: 'enviar'|'aceptar'|'convertir'|'duplicar'|'rechazar'): boolean {
    switch (a) {
      case 'enviar': return this.esEstado(c.estado, EstadoCotizacion.Borrador) && this.puede('Confirmar');
      case 'aceptar': return this.esEstado(c.estado, EstadoCotizacion.Enviada) && this.puede('Aprobar');
      case 'rechazar': return this.esEstado(c.estado, EstadoCotizacion.Enviada) && this.puede('Rechazar');
      case 'convertir': return this.esEstado(c.estado, EstadoCotizacion.Aceptada) && this.puede('Confirmar') && this.puede('Crear');
      case 'duplicar': return this.puede('Duplicar');
    }
  }

  async accion(a: 'enviar'|'aceptar'|'convertir'|'duplicar'): Promise<void> {
    const c = this.cotizacion();
    if (!c || !this.autorizada(c,a)) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    let enviada = false;
    const opciones = {enviar:['Enviar cotización','La cotización pasará a enviada.'],aceptar:['Aceptar cotización','La cotización quedará aceptada.'],convertir:['Convertir cotización','Se iniciará la conversión de la cotización aceptada.'],duplicar:['Duplicar cotización','Se creará un nuevo documento a partir de la cotización.']};
    try {
      const [titulo,mensaje] = opciones[a];
      const aceptada = await this.alerts.confirmar({titulo,mensaje,confirmarTexto:titulo,cancelarTexto:'Cancelar'});
      if (!aceptada || !this.consulta.vigente(version) || this.cotizacion() !== c || !this.autorizada(c,a)) return;
      enviada = true;
      const peticion = a==='enviar' ? this.svc.enviar(c.id) : a==='aceptar' ? this.svc.aceptar(c.id) :
        a==='convertir' ? this.svc.convertir(c.id) : this.svc.duplicar(c.id);
      this.ejecutar(version, c.id, peticion, a === 'duplicar');
    } catch {
      if (this.consulta.vigente(version) && this.contextoVigente()) {
        if (enviada) this.consulta.resultadoIncierto(version);
        else this.snack.open('No fue posible abrir la confirmación de la acción.','Cerrar',{duration:4000});
      }
      this.consulta.terminarAccion(version);
    } finally {
      if (!enviada) this.consulta.terminarAccion(version);
    }
  }

  async rechazar(): Promise<void> {
    const c = this.cotizacion();
    if (!c || !this.autorizada(c,'rechazar')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    let enviada = false;
    try {
      const motivo = await this.alerts.solicitarTexto({titulo:'Rechazar cotización',mensaje:'Indica el motivo del rechazo.',entrada:{etiqueta:'Motivo',requerida:true},tipo:'peligro',confirmarTexto:'Rechazar',cancelarTexto:'Cancelar'});
      if (!motivo?.trim() || !this.consulta.vigente(version) || this.cotizacion() !== c || !this.autorizada(c,'rechazar')) return;
      enviada = true;
      this.ejecutar(version, c.id, this.svc.rechazar(c.id,motivo));
    } catch {
      if (this.consulta.vigente(version)) {
        if (enviada) this.consulta.resultadoIncierto(version);
        else this.snack.open('No fue posible abrir la confirmación del rechazo.','Cerrar',{duration:4000});
      }
      this.consulta.terminarAccion(version);
    } finally {
      if (!enviada) this.consulta.terminarAccion(version);
    }
  }

  private ejecutar(version: number, id: number, peticion: Observable<ApiResponse<Cotizacion>>, duplicar = false): void {
    let recibida = false;
    peticion.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        recibida = true;
        if (!this.consulta.vigente(version) || !this.contextoVigente()) return;
        if (duplicar) {
          const nuevo = r?.data?.id;
          if (r?.success === true && typeof nuevo === 'number' && Number.isSafeInteger(nuevo) && nuevo > 0 && nuevo !== id) {
            const noAbierta = () => {
              if (!this.consulta.vigente(version) || !this.contextoVigente()) return;
              this.snack.open('Cotización duplicada COT-' + nuevo + '. Consulta el nuevo documento desde el listado.','Cerrar',{duration:5000});
            };
            void this.router.navigate(['/cotizaciones',nuevo])
              .then(navegada => { if (!navegada) noAbierta(); })
              .catch(noAbierta)
              .finally(() => this.consulta.terminarAccion(version));
            return;
          }
          this.consulta.resultadoIncierto(version);
        } else if (this.consulta.aplicarAccion(version,r)) {
          this.cargar();
          return;
        }
        this.consulta.terminarAccion(version);
      },
      error: e => {
        if (!this.consulta.vigente(version) || !this.contextoVigente()) return;
        this.snack.open(e?.error?.detail || e?.error?.message || 'No fue posible completar la acción.','Cerrar',{duration:5000});
        this.consulta.resultadoIncierto(version);
        this.consulta.terminarAccion(version);
      },
      complete: () => {
        if (!recibida && this.consulta.vigente(version)) {
          this.consulta.resultadoIncierto(version);
          this.consulta.terminarAccion(version);
        }
      }
    });
  }
}
