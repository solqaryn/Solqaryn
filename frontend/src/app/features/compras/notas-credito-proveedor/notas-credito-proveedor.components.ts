import {FormatoRegionalService} from "../../../shared/localizacion/formato-regional.service";
import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { AperturaRutaInstitucionalDirective } from '../../../shared/modal-institucional/apertura-ruta-institucional.directive';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../../shared/modal-institucional/descarte-ruta-institucional';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { CommonModule } from '@angular/common';
import { FeedbackStateComponent } from '../../../shared/feedback-state/feedback-state.component';
import { DetalleProveedorConsulta, idDetalleProveedor, importeProveedor, fechaProveedor, aplicarTransicionProveedor, finalizarSinRespuestaProveedor } from '../detalle-proveedor-consulta';
import { Component, DestroyRef, OnInit, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { idComercial, paginaComercial, puedeCambiarPagina } from '../../../shared/detalle-documental/pagina-comercial';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { combineLatest, debounceTime, distinctUntilChanged, finalize, map, Subject, take, throwError } from 'rxjs';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import type { TenantContextoVerificado } from '../../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import {
  CreateNotaCreditoProveedor,
  EstadoNotaCreditoProveedor,
  EstadoNotaCreditoProveedorNombre,
  NotaCreditoProveedor,
  UpdateNotaCreditoProveedor
} from '../../../core/models/nota-credito-proveedor.model';
import { NotaCreditoProveedorService } from '../../../services/nota-credito-proveedor.service';

const UI_FORM = [
  CommonModule,
  MatButtonModule,
  MatCardModule,
  MatFormFieldModule,
  MatIconModule,
  MatInputModule,
  MatSelectModule,
  MatSnackBarModule,
  MatProgressSpinnerModule
];
const UI = [...UI_FORM, RouterLink];

export function estadoNombre(e: EstadoNotaCreditoProveedor): string {
  if (e === 1 || e === 'Borrador') return 'Borrador';
  if (e === 2 || e === 'Registrada') return 'Registrada';
  if (e === 3 || e === 'Anulada') return 'Anulada';
  return String(e);
}

export function esEstadoRegistrada(e: EstadoNotaCreditoProveedor): boolean {
  return estadoNombre(e) === 'Registrada';
}

@Component({
  selector: 'app-notas-credito-proveedor-list',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, ...UI,AperturaRutaInstitucionalDirective],
  template: `<section class="page"><header><div><h1>Notas de crédito de proveedor</h1><p>Gestión de créditos documentales asociados a facturas de proveedor.</p></div>@if(puedeCrear()){<button type="button" mat-flat-button color="primary" appAperturaRutaInstitucional="/notas-credito-proveedor/nueva" moduloApertura="Compras" accionApertura="Crear"><mat-icon>add</mat-icon>Nueva nota</button>}</header><mat-card><mat-card-content><div class="filters"><mat-form-field appearance="outline"><mat-label>Buscar</mat-label><input matInput [value]="search" (input)="buscar($any($event.target).value)"></mat-form-field><mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select [value]="estado" (selectionChange)="filtrar($event.value)"><mat-option value="">Todos</mat-option><mat-option value="Borrador">Borrador</mat-option><mat-option value="Registrada">Registrada</mat-option><mat-option value="Anulada">Anulada</mat-option></mat-select></mat-form-field></div>@if(loading()){<div class="center" role="status" aria-busy="true"><mat-spinner diameter="40"></mat-spinner><span>Cargando notas de crédito de proveedor…</span></div>}@else if(error()){<div class="center" role="alert">No fue posible cargar las notas. <button mat-button (click)="cargar()">Reintentar</button></div>}@else{<div class="table"><table><thead><tr><th>Número</th><th>Proveedor</th><th>Factura</th><th>Emisión</th><th>Total</th><th>Estado</th><th></th></tr></thead><tbody>@for(n of notas();track n.id){<tr><td>{{n.numeroNotaCredito}}</td><td>{{n.proveedorNombreSnapshot}}</td><td>#{{n.facturaProveedorId}}</td><td>{{n.fechaEmisionUtc| fechaRegional:'dd/MM/yyyy'}}</td><td>{{n.moneda}} {{n.totalCredito| numeroRegional:'1.2-2'}}</td><td>{{nombreEstado(n.estado)}}</td><td><a mat-icon-button [routerLink]="['/notas-credito-proveedor',n.id]" aria-label="Ver nota de crédito"><mat-icon>visibility</mat-icon></a></td></tr>}@empty{<tr><td colspan="7">Sin resultados.</td></tr>}</tbody></table></div><footer><span>{{totalCount()}} registro(s)</span><div><button mat-button [disabled]="page<=1" (click)="pagina(page-1)">Anterior</button><span>Página {{page}}</span><button mat-button [disabled]="page*pageSize>=totalCount()" (click)="pagina(page+1)">Siguiente</button></div></footer>}</mat-card-content></mat-card></section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`:host{display:block;min-width:0;max-width:100%}.page{max-width:1200px;min-width:0;margin:auto;padding:16px}header,footer{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap}header{margin-bottom:16px}h1{margin:0}.filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,220px);gap:12px}.center{text-align:center;padding:36px}.table{overflow:auto;min-width:0;max-width:100%;contain:inline-size}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--color-border)}footer{padding-top:12px}footer div{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-width:0}@media(max-width:700px){header,footer{align-items:flex-start;flex-direction:column}.filters{grid-template-columns:1fr}}`]
})
export class NotasCreditoProveedorListComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private listRequest?: Subscription;
  private readonly service = inject(NotaCreditoProveedorService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly q = new Subject<string>();
  private busquedaPendiente = false;
  readonly notas = signal<NotaCreditoProveedor[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly totalCount = signal(0);
  readonly puedeCrear = computed(() => this.permisos.puede('Compras', 'Crear'));
  page = 1;
  pageSize = 10;
  estado: EstadoNotaCreditoProveedorNombre | '' = '';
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
    this.notas.set([]);
    this.totalCount.set(0);
    this.error.set(false);
    this.loading.set(true);
    this.q.next(v);
  }

  filtrar(v: EstadoNotaCreditoProveedorNombre | ''): void { this.estado = v; this.page = 1; this.cargar(); }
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
    this.notas.set([]);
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
          typeof row.numeroNotaCredito === 'string' && row.numeroNotaCredito.trim().length > 0 &&
          typeof row.proveedorNombreSnapshot === 'string' && typeof row.moneda === 'string' &&
          Number.isFinite(row.totalCredito) && row.totalCredito >= 0 && idComercial(row.proveedorId) &&
          idComercial(row.facturaProveedorId) &&
          typeof row.fechaEmisionUtc === 'string' && Number.isFinite(Date.parse(row.fechaEmisionUtc)) &&
          [1, 2, 3, 'Borrador', 'Registrada', 'Anulada'].includes(row.estado) &&
          (!filtro.estado || this.nombreEstado(row.estado) === filtro.estado));
        if (!page) { fail(); return; }
        if (filtro.page > 1 && filtro.page > page.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.notas.set(page.items);
        this.totalCount.set(page.totalCount);
        this.loading.set(false);
      },
      error: () => fail()
    }));
  }

  nombreEstado = estadoNombre;
}

@Component({
  selector: 'app-nota-credito-proveedor-form',
  standalone: true,
  imports: [...UI_FORM, ReactiveFormsModule],
  template: `<section class="page"><header><h1>{{esEdicion?'Editar':'Nueva'}} nota de crédito</h1><button mat-stroked-button type="button" (click)="cancelar()">Cancelar</button></header>@if(cargando()){<div class="center"><mat-spinner diameter="40"></mat-spinner></div>}@else{<form [formGroup]="form" (ngSubmit)="guardar()"><mat-card><mat-card-content class="grid"><mat-form-field appearance="outline"><mat-label>Número</mat-label><input matInput formControlName="numeroNotaCredito"></mat-form-field>@if(!esEdicion){<mat-form-field appearance="outline"><mat-label>Factura proveedor ID</mat-label><input matInput type="number" formControlName="facturaProveedorId"></mat-form-field><mat-form-field appearance="outline"><mat-label>Devolución proveedor ID (opcional)</mat-label><input matInput type="number" formControlName="devolucionProveedorId"></mat-form-field>}<mat-form-field appearance="outline"><mat-label>Emisión</mat-label><input matInput type="date" formControlName="fechaEmisionUtc"></mat-form-field><mat-form-field appearance="outline"><mat-label>Moneda</mat-label><input matInput maxlength="3" formControlName="moneda" readonly></mat-form-field><mat-form-field appearance="outline"><mat-label>Referencia fiscal</mat-label><input matInput maxlength="120" formControlName="referenciaFiscal"></mat-form-field><mat-form-field appearance="outline"><mat-label>Motivo</mat-label><textarea matInput maxlength="500" formControlName="motivo"></textarea></mat-form-field><mat-form-field appearance="outline"><mat-label>Observaciones</mat-label><textarea matInput maxlength="1000" formControlName="observaciones"></textarea></mat-form-field><mat-form-field appearance="outline"><mat-label>Subtotal crédito</mat-label><input matInput type="number" min="0" step="0.01" formControlName="subtotalCredito"></mat-form-field><mat-form-field appearance="outline"><mat-label>Impuesto crédito</mat-label><input matInput type="number" min="0" step="0.01" formControlName="impuestoCredito"></mat-form-field></mat-card-content></mat-card>@if(aviso()){<p role="alert" data-testid="nota-proveedor-error-guardado">{{aviso()}}</p>}@if(requiereRelectura() || (esEdicion && aviso() && !actual())){<button mat-stroked-button type="button" (click)="recargar()">Volver a leer la nota</button>}<div class="actions"><button mat-flat-button color="primary" type="submit" [disabled]="guardando() || requiereRelectura() || (esEdicion && !actual())">Guardar</button></div></form>}</section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.page{max-width:980px;margin:auto;padding:16px}header,.actions{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.center{text-align:center;padding:36px}header,.actions{flex-wrap:wrap}mat-form-field{min-width:0;max-width:100%}h1{min-width:0;overflow-wrap:anywhere}@media(max-width:850px){.grid{grid-template-columns:minmax(0,1fr)}}`]
})
export class NotaCreditoProveedorFormComponent implements OnInit {
  private readonly formatoRegional=inject(FormatoRegionalService);
  private readonly alerts=inject(AppAlertService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(NotaCreditoProveedorService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant = inject(TenantContextService);
  private readonly empresa$ = toObservable(this.tenant.contextoVerificado);
  private contexto: TenantContextoVerificado | null = null;
  private epoch = 0;
  private altaIncierta: string | null = null;
  private facturaMonedaId:number|null=null;
  private consultaMoneda?:Subscription;
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly requiereRelectura = signal(false);
  readonly aviso = signal('');
  readonly actual = signal<NotaCreditoProveedor | null>(null);
  esEdicion = false;
  notaId: number | null = null;
  readonly form = this.fb.group({
    numeroNotaCredito: ['', [Validators.required, Validators.maxLength(80)]],
    facturaProveedorId: [null as number | null, Validators.required],
    devolucionProveedorId: [null as number | null],
    fechaEmisionUtc: [new Date().toISOString().slice(0, 10), Validators.required],
    moneda: [this.formatoRegional.estado().moneda??'', [Validators.required, Validators.minLength(3), Validators.maxLength(3)]],
    referenciaFiscal: ['', Validators.maxLength(120)],
    motivo: ['', [Validators.required, Validators.maxLength(500)]],
    observaciones: ['', Validators.maxLength(1000)],
    subtotalCredito: [0, [Validators.required, Validators.min(0)]],
    impuestoCredito: [0, [Validators.required, Validators.min(0)]]
  });

  ngOnInit(): void {
    this.form.controls.facturaProveedorId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id=>{if(!this.esEdicion)this.consultarMoneda(id);});
    combineLatest([this.route.paramMap.pipe(map(p => p.get('id')), distinctUntilChanged()), this.empresa$])
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([raw, ctx]) => this.iniciar(raw, ctx));
  }

  private iniciar(raw: string | null, ctx: TenantContextoVerificado | null): void {
    const version = ++this.epoch;
    this.contexto = ctx;
    this.altaIncierta = null;
    this.consultaMoneda?.unsubscribe();this.facturaMonedaId=null;
    this.actual.set(null);
    this.aviso.set('');
    this.cargando.set(false);
    this.guardando.set(false);
    this.requiereRelectura.set(false);
    this.form.enable({emitEvent:false});
    this.form.reset({
      fechaEmisionUtc: new Date().toISOString().slice(0, 10), moneda: '', subtotalCredito: 0, impuestoCredito: 0
    });
    this.esEdicion = raw !== null;
    this.notaId = idDetalleProveedor(raw);
    this.form.controls.facturaProveedorId.setValidators(this.esEdicion ? null : Validators.required);
    this.form.controls.facturaProveedorId.updateValueAndValidity({emitEvent:false});
    if (this.esEdicion && this.notaId === null) {
      void this.router.navigate(['/notas-credito-proveedor']); return;
    }
    if (!ctx || !this.permisos.puede('Compras', this.esEdicion ? 'Editar' : 'Crear')) {
      this.aviso.set('No tiene permiso para esta acción.'); return;
    }
    if (this.notaId !== null) this.cargar(this.notaId, version);
  }

  private consultarMoneda(id:number|null):void {
    this.consultaMoneda?.unsubscribe();
    this.facturaMonedaId=null;
    this.form.controls.moneda.setValue('',{emitEvent:false});
    if(!idComercial(id)||!this.vigente(this.epoch))return;
    const version=this.epoch;
    this.consultaMoneda=this.service.consultarFacturaMoneda(Number(id)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:res=>{
        if(!this.vigente(version)||this.form.controls.facturaProveedorId.value!==id)return;
        if(!res?.success||res.data?.id!==id||!/^[A-Z]{3}$/.test(res.data.moneda)){this.aviso.set('No se verificó la moneda de la factura.');return;}
        this.facturaMonedaId=id;
        this.form.controls.moneda.setValue(res.data.moneda,{emitEvent:false});
      },
      error:()=>{if(this.vigente(version))this.aviso.set('No se verificó la moneda de la factura.');}
    });
  }

  private vigente(v: number): boolean {
    return v === this.epoch && this.contexto !== null && this.contexto === this.tenant.contextoVerificado();
  }

  async guardar(): Promise<void> {
    if (this.guardando() || this.cargando() || this.requiereRelectura() || !this.vigente(this.epoch)) return;
    const id = this.notaId, actual = this.actual();
    if (!this.permisos.puede('Compras', this.esEdicion ? 'Editar' : 'Crear') ||
        (this.esEdicion && (!actual || actual.id !== id || estadoNombre(actual.estado) !== 'Borrador'))) {
      this.aviso.set('No tiene permiso para esta acción.'); return;
    }
    const r = this.form.getRawValue();
    const numero = (r.numeroNotaCredito ?? '').trim(), motivo = (r.motivo ?? '').trim();
    const moneda = (r.moneda ?? '').trim().toUpperCase(), fecha = this.iso(r.fechaEmisionUtc ?? '');
    const subtotal = r.subtotalCredito, impuesto = r.impuestoCredito;
    if (this.form.invalid || !numero || !motivo || moneda.length !== 3 || !fecha ||
      typeof subtotal !== 'number' || typeof impuesto !== 'number' || !Number.isFinite(subtotal) ||
      !Number.isFinite(impuesto) || subtotal < 0 || impuesto < 0 || subtotal + impuesto < 0.00005 ||
      (!this.esEdicion && (!idComercial(r.facturaProveedorId) || this.facturaMonedaId!==r.facturaProveedorId ||
        (r.devolucionProveedorId !== null && !idComercial(r.devolucionProveedorId))))) {
      this.form.markAllAsTouched();
      this.aviso.set('Complete los datos requeridos.'); return;
    }
    const common: UpdateNotaCreditoProveedor = {
      numeroNotaCredito: numero, motivo, moneda, fechaEmisionUtc: fecha,
      referenciaFiscal: r.referenciaFiscal?.trim() || null, observaciones: r.observaciones?.trim() || null,
      subtotalCredito: subtotal, impuestoCredito: impuesto
    };
    const payload: CreateNotaCreditoProveedor = {
      ...common, facturaProveedorId: Number(r.facturaProveedorId), devolucionProveedorId: r.devolucionProveedorId
    };
    const firma = JSON.stringify({...payload,numeroNotaCredito: payload.numeroNotaCredito.toUpperCase()});
    if (id === null && this.altaIncierta && this.altaIncierta !== firma) {
      this.aviso.set('Hay un envío pendiente. Restablezca los datos originales antes de reintentar.'); return;
    }
    const version = this.epoch, previo=JSON.stringify(r);
    this.guardando.set(true);
    const confirmado=await this.alerts.confirmar({titulo:id===null?'Confirmar creación':'Confirmar actualización',
      mensaje:'¿Deseas guardar el borrador de la nota de crédito de proveedor?',detalle:'No se registrará ni se aplicará crédito a una cuenta en esta acción.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||this.destroyRef.destroyed||!this.vigente(version)||id!==this.notaId||
       !this.permisos.puede('Compras',id===null?'Crear':'Editar')||this.cargando()||this.requiereRelectura()||
       JSON.stringify(this.form.getRawValue())!==previo||this.form.invalid||
       (id!==null&&(!this.actual()||this.actual()?.id!==id||estadoNombre(this.actual()!.estado)!=='Borrador'))){
      if(!this.destroyRef.destroyed&&this.vigente(version))this.guardando.set(false);
      return;
    }
    this.form.disable({emitEvent:false});
    this.aviso.set('');
    let recibida = false;
    const incierto = () => {
      if (id === null) this.altaIncierta = firma;
      else this.requiereRelectura.set(true);
      this.aviso.set(id === null ? 'No se confirmó el alta. Reintente con los mismos datos para evitar duplicados.' :
        'No se confirmó la edición. Vuelva a leer la nota antes de reintentar.');
    };
    const q = id === null ? this.service.create(payload) : this.service.update(id, common);
    q.pipe(take(1), takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.vigente(version)) {
        this.guardando.set(false);
        this.form.enable({emitEvent:false});
      }
    })).subscribe({
      next: x => {
        if (!this.vigente(version)) return;
        recibida = true;
        if (x?.success === false) { this.aviso.set('El servidor rechazó el guardado de la nota.'); return; }
        const n = x?.data;
        if (x?.success !== true || !n || !idComercial(n.id) || estadoNombre(n.estado) !== 'Borrador' ||
            (id === null ? n.facturaProveedorId !== payload.facturaProveedorId ||
              (n.devolucionProveedorId ?? null) !== payload.devolucionProveedorId :
              n.id !== id || n.facturaProveedorId !== actual?.facturaProveedorId ||
              (n.devolucionProveedorId ?? null) !== (actual?.devolucionProveedorId ?? null))) {
          incierto(); return;
        }
        this.altaIncierta = null;
        void this.router.navigate(['/notas-credito-proveedor', n.id]);
      },
      error: (e: {status?: number}) => {
        if (!this.vigente(version)) return;
        if ([400, 401, 403, 404, 409, 422].includes(e?.status ?? 0)) {
          this.aviso.set('El servidor rechazó el guardado de la nota.');
        } else incierto();
      },
      complete: () => { if (!recibida && this.vigente(version)) incierto(); }
    });
  }

  recargar(): void {
    if (this.guardando() || this.altaIncierta) return;
    this.iniciar(this.route.snapshot.paramMap.get('id'), this.tenant.contextoVerificado());
  }
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.guardando,()=>this.vigente(this.epoch)&&this.permisos.puede('Compras','Editar')&&this.esEdicion&&!this.altaIncierta,()=>JSON.stringify([this.notaId,this.epoch,this.form.getRawValue()]),this.alerts);
  }

  async cancelar(): Promise<void> {
    if (this.guardando()) return;
    if (this.altaIncierta) {
      this.aviso.set('Confirme el envío pendiente con los mismos datos antes de salir.'); return;
    }
    const epoch=this.epoch;
    await descartarRutaInstitucional(this.guardando, () => this.vigente(epoch) &&
      this.permisos.puede('Compras',this.esEdicion?'Editar':'Crear'),
      () => JSON.stringify([this.notaId,this.epoch,this.form.getRawValue()]),this.alerts,
      () => this.router.navigate(['/notas-credito-proveedor']));
  }

  private cargar(id: number, v: number): void {
    this.cargando.set(true);
    this.service.getById(id).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (!this.vigente(v)) return;
        this.cargando.set(false);
        const n = r?.data;
        if (r?.success !== true || !n || id !== n.id || !idComercial(n.facturaProveedorId) ||
          (n.devolucionProveedorId != null && !idComercial(n.devolucionProveedorId)) ||
          typeof n.numeroNotaCredito !== 'string' || typeof n.motivo !== 'string' ||
          typeof n.moneda !== 'string' || !fechaProveedor(n.fechaEmisionUtc) ||
          !importeProveedor(n.subtotalCredito) || !importeProveedor(n.impuestoCredito)) {
          this.aviso.set('No fue posible verificar la nota solicitada.'); return;
        }
        if (estadoNombre(n.estado) !== 'Borrador') {
          if (['Registrada','Anulada'].includes(estadoNombre(n.estado))) {
            void this.router.navigate(['/notas-credito-proveedor',id]);
          } else this.aviso.set('La nota no está disponible para edición.');
          return;
        }
        this.actual.set(n);
        this.form.patchValue({
          numeroNotaCredito:n.numeroNotaCredito, fechaEmisionUtc:n.fechaEmisionUtc.slice(0,10),
          moneda:n.moneda, referenciaFiscal:n.referenciaFiscal ?? '', motivo:n.motivo,
          observaciones:n.observaciones ?? '', subtotalCredito:n.subtotalCredito, impuestoCredito:n.impuestoCredito
        });
      },
      error: () => {
        if (!this.vigente(v)) return;
        this.cargando.set(false);
        this.aviso.set('No fue posible cargar la nota.');
      }
    });
  }

  private iso(text: string): string | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const date = new Date(text+'T00:00:00.000Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === text ? date.toISOString() : null;
  }
}


@Component({
  selector: 'app-nota-credito-proveedor-detail',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, ...UI, ReactiveFormsModule, FeedbackStateComponent, AperturaRutaInstitucionalDirective],
  template: `<section class="page"><header><div><h1>Nota de crédito {{nota()?.numeroNotaCredito||''}}</h1><p>Detalle y ciclo de vida documental.</p></div><a mat-stroked-button routerLink="/notas-credito-proveedor">Volver</a></header>@if(loading()){<app-feedback-state type="loading" title="Cargando nota de crédito de proveedor"></app-feedback-state>}@else if(error()){<app-feedback-state type="error" [title]="error()">@if(reintentable()){<button mat-button type="button" (click)="cargar()">Reintentar</button>}</app-feedback-state>}@else if(nota();as n){<mat-card><mat-card-content><dl><div><dt>Proveedor</dt><dd>{{n.proveedorNombreSnapshot}}</dd></div><div><dt>Factura</dt><dd>#{{n.facturaProveedorId}}</dd></div><div><dt>Emisión</dt><dd>{{n.fechaEmisionUtc| fechaRegional:'dd/MM/yyyy'}}</dd></div><div><dt>Total</dt><dd>{{n.moneda}} {{n.totalCredito| numeroRegional:'1.2-2'}}</dd></div><div><dt>Estado</dt><dd>{{nombreEstado(n.estado)}}</dd></div><div><dt>Motivo</dt><dd>{{n.motivo}}</dd></div></dl><div class="actions">@if(esBorrador(n)&&puedeEditar()&&!actionBusy()){<button type="button" mat-stroked-button [appAperturaRutaInstitucional]="['/notas-credito-proveedor',n.id,'editar']" moduloApertura="Compras" accionApertura="Editar">Editar</button>}@if(esBorrador(n)&&puedeRegistrar()){<button mat-flat-button color="primary" [disabled]="actionBusy()" (click)="registrar(n.id)">Registrar</button>}@if(esRegistrada(n)&&puedeAnular()){<mat-form-field appearance="outline"><mat-label>Motivo de anulación</mat-label><input matInput [formControl]="motivoAnulacion"></mat-form-field><button mat-stroked-button color="warn" [disabled]="actionBusy() || motivoAnulacion.invalid || !motivoAnulacion.value?.trim()" (click)="anular(n.id)">Anular</button>}</div></mat-card-content></mat-card>}</section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.page{max-width:980px;margin:auto;padding:16px}header{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}dl{display:grid;grid-template-columns:1fr 1fr;gap:16px}dt{font-size:.8rem;color:var(--color-text-muted)}dd{margin:4px 0 0;overflow-wrap:anywhere}h1{overflow-wrap:anywhere}.actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:20px}.center{text-align:center;padding:36px}@media(max-width:700px){dl{grid-template-columns:1fr}header{align-items:flex-start;flex-direction:column}}`]
})
export class NotaCreditoProveedorDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(NotaCreditoProveedorService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private contextoVigente(): boolean {
    return !this.destroyRef.destroyed && this.contextoInicial !== null && this.contextoInicial === this.tenant.contextoVerificado();
  }
  private async autorizarAccion(version: number, titulo: string, mensaje: string, accion: string, vigente: () => boolean): Promise<boolean> {
    let aceptada = false;
    try { aceptada = await this.alerts.confirmar({titulo, mensaje, tipo:'advertencia', confirmarTexto:accion, cancelarTexto:'Volver'}) === true; }
    catch { aceptada = false; }
    if (!aceptada || !this.contextoVigente() || !this.consulta.vigente(version) || !vigente()) {
      this.consulta.terminarAccion(version); return false;
    }
    return true;
  }
  private readonly consulta = new DetalleProveedorConsulta<NotaCreditoProveedor>(
    this.destroyRef, id => this.permisos.puede('Compras', 'Ver') ? this.service.getById(id) : throwError(() => ({ status: 403 })),
    d => this.permisos.puede('Compras', 'Ver') &&
      typeof d.numeroNotaCredito === 'string' && d.numeroNotaCredito.trim().length > 0 &&
      typeof d.proveedorNombreSnapshot === 'string' && typeof d.moneda === 'string' && importeProveedor(d.totalCredito) &&
      [1, 2, 3, 'Borrador', 'Registrada', 'Anulada'].includes(d.estado) &&
      idComercial(d.proveedorId) && idComercial(d.facturaProveedorId) &&
      fechaProveedor(d.fechaEmisionUtc) && typeof d.motivo === 'string' &&
      importeProveedor(d.subtotalCredito) && importeProveedor(d.impuestoCredito),
    { invalido: 'Identificador de nota de crédito de proveedor inválido.',
      noDisponible: 'No se encontró la nota de crédito de proveedor o no está disponible.',
      error: 'No fue posible cargar la nota de crédito de proveedor.' }
  );
  readonly nota = this.consulta.registro;
  readonly loading = this.consulta.cargando;
  readonly error = this.consulta.error;
  readonly reintentable = this.consulta.reintentable;
  readonly actionBusy = this.consulta.ocupado;
  readonly puedeEditar = computed(() => this.permisos.puede('Compras', 'Ver') && this.permisos.puede('Compras', 'Editar'));
  readonly puedeRegistrar = computed(() => this.permisos.puede('Compras', 'Ver') && this.permisos.puede('Compras', 'Confirmar'));
  readonly puedeAnular = computed(() => this.permisos.puede('Compras', 'Ver') && this.permisos.puede('Compras', 'Anular'));
  readonly motivoAnulacion = this.fb.control('', [Validators.required, Validators.maxLength(500)]);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.motivoAnulacion.reset('');
      this.consulta.cargar(params.get('id'));
    });
  }

  cargar(): void { this.consulta.cargar(this.route.snapshot.paramMap.get('id')); }

  async registrar(id: number): Promise<void> {
    const n = this.nota();
    if (!this.contextoVigente() || !n || n.id !== id || !this.esBorrador(n) || !this.permisos.puede('Compras', 'Ver') || !this.permisos.puede('Compras', 'Confirmar')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    if (!await this.autorizarAccion(version,'Registrar nota de crédito de proveedor','Se registrará la nota de crédito indicada.','Registrar',()=>this.nota()===n && this.esBorrador(n) && this.puedeRegistrar())) return;
    this.service.registrar(id).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (aplicarTransicionProveedor(this.consulta, version, r, 'Registrada', this.permisos.puede('Compras', 'Ver'))) this.snack.open('Nota registrada.', 'Cerrar', { duration: 3000 });
        this.consulta.terminarAccion(version);
      },
      error: () => { this.consulta.resultadoIncierto(version); this.consulta.terminarAccion(version); },
      complete: () => finalizarSinRespuestaProveedor(this.consulta, version)
    });
  }

  async anular(id: number): Promise<void> {
    const n = this.nota(), motivo = this.motivoAnulacion.value?.trim();
    if (!this.contextoVigente() || !n || n.id !== id || !motivo || this.motivoAnulacion.invalid || !this.esRegistrada(n) || !this.permisos.puede('Compras', 'Ver') || !this.permisos.puede('Compras', 'Anular')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    if (!await this.autorizarAccion(version,'Anular nota de crédito de proveedor','Se solicitará la anulación con el motivo indicado.','Anular',()=>this.nota()===n && this.esRegistrada(n) && this.puedeAnular() && !this.motivoAnulacion.invalid && this.motivoAnulacion.value?.trim()===motivo)) return;
    this.service.anular(id, motivo).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (aplicarTransicionProveedor(this.consulta, version, r, 'Anulada', this.permisos.puede('Compras', 'Ver'))) {
          this.motivoAnulacion.reset('');
          this.snack.open('Nota anulada.', 'Cerrar', { duration: 3000 });
        }
        this.consulta.terminarAccion(version);
      },
      error: () => { this.consulta.resultadoIncierto(version); this.consulta.terminarAccion(version); },
      complete: () => finalizarSinRespuestaProveedor(this.consulta, version)
    });
  }

  nombreEstado = estadoNombre;
  esBorrador(n: NotaCreditoProveedor) { return estadoNombre(n.estado) === 'Borrador'; }
  esRegistrada(n: NotaCreditoProveedor) { return esEstadoRegistrada(n.estado); }
  esAnulada(n: NotaCreditoProveedor) { return estadoNombre(n.estado) === 'Anulada'; }
}
