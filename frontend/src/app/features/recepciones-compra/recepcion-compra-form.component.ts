import { MatTooltipModule } from '@angular/material/tooltip';
import { descartarRutaInstitucional } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

import { Component, DestroyRef, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defer, EMPTY, expand, finalize, forkJoin, map, Observable, reduce, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Almacen } from '../../core/models/almacen.model';
import { OrdenCompra } from '../../core/models/orden-compra.model';
import { RecepcionCompraFormValue, RecepcionCompraSaldoLinea, RecepcionCompraSaldoOrden } from '../../core/models/recepcion-compra.model';
import { AlmacenService } from '../../services/almacen.service';
import { OrdenCompraService } from '../../services/orden-compra.service';
import { RecepcionCompraService } from '../../services/recepcion-compra.service';

@Component({
  selector: 'app-recepcion-compra-form',
  standalone: true,
  imports: [MatTooltipModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule
],
  template: `
    @if (!contextoVigente()) { <p role="alert">La empresa activa cambió. Vuelve a abrir el formulario.</p> } @else {
    <section class="page-shell" aria-labelledby="recepcion-form-title">
      <header class="page-header">
        <div>
          <p class="eyebrow">Compras empresariales</p>
          <h1 id="recepcion-form-title">Nueva recepción de mercancía</h1>
          <p>Registra una recepción total o parcial contra una orden aprobada. Las diferencias permanecen trazables y el stock cambia únicamente al confirmar.</p>
        </div>
        <button mat-icon-button type="button" (click)="volver()" [disabled]="guardando()" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></button>
      </header>

      @if (!puedeCrear()) {
        <div class="state-panel error" role="alert"><mat-icon>lock</mat-icon><span>No tienes permiso para crear recepciones de compra.</span></div>
      } @else if (cargandoCatalogos()) {
        <div class="state-panel" role="status" aria-busy="true"><mat-spinner diameter="36"></mat-spinner><span>Cargando órdenes y almacenes…</span></div>
      } @else if (catalogosFallidos()) {
        <div class="state-panel error" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon><span>{{ error() }}</span><button mat-icon-button type="button" (click)="cargarCatalogos()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="guardar()" class="form-grid" novalidate>
          @if (!ordenes().length || !almacenes().length) {
            <div class="state-panel span-2" role="status">
              @if (!ordenes().length) { <span>No hay órdenes de compra aprobadas.</span> }
              @if (!almacenes().length) { <span>No hay almacenes activos disponibles.</span> }
            </div>
          }
          <mat-form-field appearance="outline" class="span-2">
            <mat-label>Orden de compra aprobada</mat-label>
            <mat-select formControlName="ordenCompraId" data-testid="orden-compra-select" (selectionChange)="seleccionarOrden($event.value)">
              @for (orden of ordenes(); track orden.id) {
                <mat-option [value]="orden.id">{{ orden.numeroOrden }} — {{ orden.proveedorNombre }}</mat-option>
              }
            </mat-select>
            @if (form.controls.ordenCompraId.touched && form.controls.ordenCompraId.invalid) { <mat-error>Selecciona una orden aprobada.</mat-error> }
          </mat-form-field>

          <mat-form-field appearance="outline" class="span-2">
            <mat-label>Observaciones</mat-label>
            <textarea matInput rows="2" formControlName="observaciones" maxlength="1000"></textarea>
            <mat-hint>Opcional. Máximo 1000 caracteres.</mat-hint>
          </mat-form-field>

          @if (cargandoSaldo()) {
            <div class="state-panel span-2" role="status" aria-busy="true"><mat-spinner diameter="32"></mat-spinner><span>Cargando saldo pendiente de la orden…</span></div>
          }

          @if (error()) {
            <div class="state-panel error span-2" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon><span>{{ error() }}</span>@if (saldoFallido()) { <button mat-icon-button type="button" (click)="reintentarSaldo()" aria-label="Reintentar saldo" title="Reintentar saldo" matTooltip="Reintentar saldo"><mat-icon aria-hidden="true">refresh</mat-icon></button> }</div>
          }

          @if (!cargandoSaldo() && saldo()) {
            <div class="summary span-2" aria-live="polite">
              <strong>{{ saldo()!.numeroOrden }}</strong>
              <span>{{ saldo()!.lineas.length }} línea(s) · {{ saldo()!.completa ? 'Orden completamente recibida' : 'Con saldo pendiente' }}</span>
            </div>

            <div class="lines span-2" formArrayName="detalles">
              @for (linea of saldo()!.lineas; track linea.ordenCompraDetalleId; let i = $index) {
                <article class="line-card" [formGroupName]="i">
                  <header>
                    <div>
                      <strong>{{ linea.productoSkuSnapshot || ('Producto #' + linea.productoId) }}</strong>
                      <span>{{ linea.productoNombreSnapshot || 'Producto de la orden' }}</span>
                    </div>
                    <div class="pending"><small>Pendiente</small><strong>{{ linea.cantidadPendiente }}</strong></div>
                  </header>

                  <div class="line-grid">
                    <mat-form-field appearance="outline" class="warehouse">
                      <mat-label>Almacén destino</mat-label>
                      <mat-select formControlName="almacenId" [attr.data-testid]="'almacen-' + i">
                        @for (almacen of almacenes(); track almacen.id) {
                          <mat-option [value]="almacen.id">{{ almacen.codigo }} — {{ almacen.nombre }}</mat-option>
                        }
                      </mat-select>
                      @if (detalle(i).controls['almacenId'].touched && detalle(i).controls['almacenId'].invalid) { <mat-error>Selecciona un almacén activo.</mat-error> }
                    </mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Recibida</mat-label><input matInput type="number" min="0" step="0.01" formControlName="cantidadRecibida" [attr.data-testid]="'recibida-' + i"></mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Dañada</mat-label><input matInput type="number" min="0" step="0.01" formControlName="cantidadDanada" [attr.data-testid]="'danada-' + i"></mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Faltante</mat-label><input matInput type="number" min="0" step="0.01" formControlName="cantidadFaltante" [attr.data-testid]="'faltante-' + i"></mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Sobrante</mat-label><input matInput type="number" min="0" step="0.01" formControlName="cantidadSobrante" [attr.data-testid]="'sobrante-' + i"></mat-form-field>
                  </div>

                  @if (errorLinea(i, linea)) { <p class="line-error" role="alert">{{ errorLinea(i, linea) }}</p> }
                </article>
              }
            </div>
          }

          <div class="actions span-2">
            <button mat-icon-button type="button" (click)="volver()" [disabled]="guardando()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
            <button mat-icon-button type="submit" [disabled]="!puedeGuardar()" data-testid="guardar-recepcion" aria-label="Guardar borrador" title="Guardar borrador" matTooltip="Guardar borrador">@if (guardando()) { <mat-spinner diameter="20" aria-label="Guardando recepción"></mat-spinner> } @else { <mat-icon aria-hidden="true">save</mat-icon> }</button>
          </div>
        </form>
      }
    </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-shell{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1.25rem;max-width:1280px;margin:0 auto}.page-header{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem}.eyebrow{margin:0 0 .25rem;text-transform:uppercase;letter-spacing:.08em;font-size:.75rem;font-weight:700;opacity:.7}h1{margin:.1rem 0}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.span-2{grid-column:1/-1}.state-panel{min-height:96px;display:flex;align-items:center;justify-content:center;gap:.75rem;border:1px solid rgba(127,127,127,.18);border-radius:14px;padding:1rem}.error,.line-error{color:var(--mat-sys-error,#b3261e)}.summary{display:flex;justify-content:space-between;gap:1rem;padding:1rem;border-radius:12px;background:rgba(127,127,127,.08)}.summary span{opacity:.78}.lines{display:grid;gap:1rem}.line-card{padding:1rem;border:1px solid rgba(127,127,127,.2);border-radius:14px}.line-card header{display:flex;justify-content:space-between;gap:1rem;margin-bottom:1rem}.line-card header div:first-child{display:grid;gap:.2rem}.line-card header span{opacity:.72}.pending{display:grid;text-align:right}.line-grid{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(4,minmax(0,1fr));gap:.75rem}.line-error{margin:.1rem 0 0;font-size:.9rem}.actions{display:flex;justify-content:flex-end;gap:.75rem;align-items:center}.page-header,.actions,.state-panel{flex-wrap:wrap}mat-form-field,.line-card,.lines,.line-card header>div{min-width:0;max-width:100%;overflow-wrap:anywhere}@media(max-width:1100px){.line-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.warehouse{grid-column:1/-1}}@media(max-width:680px){.page-header{flex-direction:column}.form-grid,.line-grid{grid-template-columns:minmax(0,1fr)}.span-2,.warehouse{grid-column:1}.summary{flex-direction:column}.line-card header{flex-direction:column}.pending{text-align:left}}
  `]
})
export class RecepcionCompraFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly recepciones = inject(RecepcionCompraService);
  private readonly ordenesService = inject(OrdenCompraService);
  private readonly almacenesService = inject(AlmacenService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant = inject(TenantContextService);
  private readonly alerts = inject(AppAlertService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial && this.contextoInicial === this.tenant.contextoVerificado();
  }
  private saldoSubscription?: Subscription;
  private secuenciaSaldo = 0;
  private readonly clavesGuardado = new Map<string, string>();

  readonly ordenes = signal<OrdenCompra[]>([]);
  readonly almacenes = signal<Almacen[]>([]);
  readonly saldo = signal<RecepcionCompraSaldoOrden | null>(null);
  readonly cargandoCatalogos = signal(false);
  readonly cargandoSaldo = signal(false);
  readonly catalogosFallidos = signal(false);
  readonly saldoFallido = signal(false);
  readonly guardando = signal(false);
  readonly error = signal('');
  readonly puedeCrear = signal(false);

  readonly form = this.fb.group({
    ordenCompraId: [null as number | null, Validators.required],
    observaciones: ['', Validators.maxLength(1000)],
    detalles: this.fb.array([])
  });

  private borradorInicial=JSON.stringify(this.form.getRawValue());
  hayCambios():boolean{return this.borradorInicial!==JSON.stringify(this.form.getRawValue());}
  get detalles(): FormArray { return this.form.controls.detalles; }

  ngOnInit(): void {
    this.puedeCrear.set(this.contextoVigente() && this.permisos.puede('Compras', 'Crear'));
    if (!this.puedeCrear()) return;

    this.cargarCatalogos();
  }

  cargarCatalogos(): void {
    if (!this.contextoVigente() || !this.puedeCrear() || !this.permisos.puede('Compras', 'Crear') || this.cargandoCatalogos() || this.guardando()) return;
    this.catalogosFallidos.set(false);
    this.error.set('');
    this.ordenes.set([]);
    this.almacenes.set([]);
    this.form.controls.ordenCompraId.setValue(null);
    this.seleccionarOrden(null);
    this.cargandoCatalogos.set(true);
    forkJoin({
      ordenes: this.cargarOrdenesAprobadas(),
      almacenes: this.almacenesService.getActivos()
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cargandoCatalogos.set(false))).subscribe({
      next: ({ ordenes, almacenes }) => {
        const listaOrdenes = ordenes;
        const listaAlmacenes = almacenes?.data;
        if (almacenes?.success !== true || !Array.isArray(listaAlmacenes) ||
          !listaAlmacenes.every(x => !!x && this.idValido(x.id) && x.activo === true &&
            typeof x.codigo === 'string' && typeof x.nombre === 'string') ||
          new Set(listaAlmacenes.map(x => x.id)).size !== listaAlmacenes.length) {
          this.falloCatalogos();
          return;
        }
        this.ordenes.set(listaOrdenes);
        this.almacenes.set(listaAlmacenes);
        const preseleccionada = Number(this.route.snapshot.queryParamMap.get('ordenCompraId'));
        if (this.idValido(preseleccionada) && listaOrdenes.some(x => x.id === preseleccionada)) {
          const limpio=!this.hayCambios();
          this.form.controls.ordenCompraId.setValue(preseleccionada);
          if(limpio)this.borradorInicial=JSON.stringify(this.form.getRawValue());
          this.seleccionarOrden(preseleccionada);
        }
      },
      error: () => this.falloCatalogos()
    });
  }

  private cargarOrdenesAprobadas(): Observable<OrdenCompra[]> {
    // The API caps individual pages at 100. Publish only a complete, consistent catalog.
    // Order number is unique within the tenant, so the requested ordering is deterministic.
    return defer(() => {
      const pageSize = 100;
      const ids = new Set<number>();
      let total: number | undefined;
      const cargarPagina = (page: number) => this.ordenesService.getPaged({
        page, pageSize, estado: 'Aprobada', sortBy: 'numero', sortDirection: 'desc'
      }).pipe(map(response => {
        const data = response?.data;
        if (response?.success !== true || !data || !Array.isArray(data.items) ||
          data.page !== page || data.pageSize !== pageSize ||
          !Number.isSafeInteger(data.totalCount) || data.totalCount < 0 || data.totalCount > 2147483647 ||
          data.totalPages !== Math.ceil(data.totalCount / pageSize) ||
          data.items.length !== Math.max(0, Math.min(pageSize, data.totalCount - (page - 1) * pageSize)) ||
          (total !== undefined && data.totalCount !== total)) {
          throw new Error('Catálogo de órdenes inconsistente.');
        }
        total = data.totalCount;
        for (const item of data.items) {
          if (!item || !this.idValido(item.id) || ids.has(item.id) || ![3, 'Aprobada'].includes(item.estado) ||
            typeof item.numeroOrden !== 'string' || !item.numeroOrden.length || typeof item.proveedorNombre !== 'string') {
            throw new Error('Orden aprobada inválida o duplicada.');
          }
          ids.add(item.id);
        }
        return data;
      }));
      return cargarPagina(1).pipe(
        expand(pagina => pagina.page < pagina.totalPages ? cargarPagina(pagina.page + 1) : EMPTY, 1),
        reduce((items, pagina) => {
          for (const item of pagina.items) items.push(item);
          return items;
        }, [] as OrdenCompra[]),
        map(items => {
          if (items.length !== total || ids.size !== total) throw new Error('Catálogo incompleto.');
          return items;
        })
      );
    });
  }

  private falloCatalogos(): void {
    this.ordenes.set([]);
    this.almacenes.set([]);
    this.catalogosFallidos.set(true);
    this.error.set('No fue posible cargar las órdenes aprobadas y los almacenes activos.');
  }

  reintentarSaldo(): void {
    if (!this.saldoFallido() || this.cargandoSaldo()) return;
    this.seleccionarOrden(this.form.controls.ordenCompraId.value);
  }

  private idValido(id: unknown): id is number {
    return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
  }

  private saldoValido(saldo: RecepcionCompraSaldoOrden | null | undefined, id: number): saldo is RecepcionCompraSaldoOrden {
    return !!saldo && saldo.ordenCompraId === id && typeof saldo.numeroOrden === 'string' && saldo.numeroOrden.length > 0 &&
      [3, 'Aprobada'].includes(saldo.estadoOrden) && typeof saldo.completa === 'boolean' && Array.isArray(saldo.lineas) &&
      saldo.lineas.every(x => !!x && this.idValido(x.ordenCompraDetalleId) && this.idValido(x.productoId) &&
        [x.cantidadOrdenada, x.cantidadAceptadaAcumulada, x.cantidadPendiente].every(n => Number.isFinite(n) && n >= 0) &&
        x.cantidadPendiente <= x.cantidadOrdenada) &&
      new Set(saldo.lineas.map(x => x.ordenCompraDetalleId)).size === saldo.lineas.length &&
      saldo.completa === (saldo.lineas.length > 0 && saldo.lineas.every(x => x.cantidadPendiente === 0));
  }

  private falloSaldo(): void {
    this.saldo.set(null);
    this.detalles.clear();
    this.saldoFallido.set(true);
    this.error.set('No fue posible consultar el saldo de la orden seleccionada.');
  }

  seleccionarOrden(ordenCompraId: number | null): void {
    if (!this.puedeCrear() || !this.permisos.puede('Compras', 'Crear') || this.guardando()) return;
    const secuencia = ++this.secuenciaSaldo;
    this.saldoSubscription?.unsubscribe();
    this.detalles.clear();
    this.saldo.set(null);
    this.saldoFallido.set(false);
    this.error.set('');
    this.cargandoSaldo.set(false);
    if (!this.idValido(ordenCompraId) || this.form.controls.ordenCompraId.value !== ordenCompraId || this.catalogosFallidos()) return;

    this.cargandoSaldo.set(true);
    this.saldoSubscription = this.recepciones.getSaldoOrden(ordenCompraId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (secuencia === this.secuenciaSaldo) this.cargandoSaldo.set(false); })
    ).subscribe({
      next: response => {
        if (secuencia !== this.secuenciaSaldo || this.form.controls.ordenCompraId.value !== ordenCompraId) return;
        const saldo = response?.data;
        if (response?.success !== true || !this.saldoValido(saldo, ordenCompraId)) {
          this.falloSaldo();
          return;
        }
        const limpio=!this.hayCambios();
        this.saldo.set(saldo);
        for (const linea of saldo.lineas) this.detalles.push(this.crearDetalle(linea));
        if(limpio)this.borradorInicial=JSON.stringify(this.form.getRawValue());
        if (!saldo.lineas.length || saldo.completa) this.error.set('La orden seleccionada no tiene cantidades pendientes por recibir.');
      },
      error: () => {
        if (secuencia === this.secuenciaSaldo && this.form.controls.ordenCompraId.value === ordenCompraId) this.falloSaldo();
      }
    });
  }

  detalle(index: number): FormGroup { return this.detalles.at(index) as FormGroup; }

  errorLinea(index: number, linea: RecepcionCompraSaldoLinea): string {
    const value = this.detalle(index).getRawValue();
    const recibida = this.numero(value.cantidadRecibida);
    const danada = this.numero(value.cantidadDanada);
    const faltante = this.numero(value.cantidadFaltante);
    const sobrante = this.numero(value.cantidadSobrante);
    if ([recibida, danada, faltante, sobrante].some(x => x < 0)) return 'Las cantidades no pueden ser negativas.';
    if (danada + sobrante > recibida) return 'La suma de las cantidades dañada y sobrante no puede superar la cantidad recibida.';
    if (recibida === 0 && faltante === 0) return 'Registra recepción física o una cantidad faltante.';
    const aceptada = recibida - danada - sobrante;
    if (aceptada > linea.cantidadPendiente) return `La cantidad aceptada (${aceptada}) supera el saldo pendiente (${linea.cantidadPendiente}).`;
    return '';
  }

  puedeGuardar(): boolean { return !this.guardando() && this.datosGuardables(); }

  private datosGuardables(): boolean {
    const saldo = this.saldo();
    return this.contextoVigente() && this.puedeCrear() && this.permisos.puede('Compras', 'Crear') && !this.cargandoCatalogos() && !this.catalogosFallidos() && !this.cargandoSaldo() && !this.saldoFallido() && this.form.valid && !!saldo && saldo.ordenCompraId === this.form.controls.ordenCompraId.value && !saldo.completa && saldo.lineas.length > 0 && this.detalles.length === saldo.lineas.length
      && saldo.lineas.every((linea, index) => !this.errorLinea(index, linea));
  }

  async guardar(): Promise<void> {
    if (!this.puedeCrear() || !this.puedeGuardar()) {
      this.form.markAllAsTouched();
      return;
    }

    const ordenCompraId = Number(this.form.controls.ordenCompraId.value);
    const observaciones = this.form.controls.observaciones.value?.trim() || null;
    const payload: RecepcionCompraFormValue = {
      ordenCompraId,
      observaciones,
      detalles: this.detalles.controls.map(control => {
        const value = (control as FormGroup).getRawValue();
        return {
          ordenCompraDetalleId: Number(value.ordenCompraDetalleId),
          almacenId: Number(value.almacenId),
          ubicacionAlmacenId: null,
          cantidadRecibida: this.numero(value.cantidadRecibida),
          cantidadDanada: this.numero(value.cantidadDanada),
          cantidadFaltante: this.numero(value.cantidadFaltante),
          cantidadSobrante: this.numero(value.cantidadSobrante)
        };
      })
    };

    // Preserve the key for the same payload across transport failures. A
    // committed request with a lost response must recover the original draft.
    const huella = JSON.stringify(payload), previo=JSON.stringify(this.form.getRawValue()), saldo=this.saldo();
    const revision=this.secuenciaSaldo;
    this.guardando.set(true);
    const confirmado=await this.alerts.confirmar({titulo:'Confirmar creación',
      mensaje:'¿Deseas guardar el borrador de recepción de compra?',detalle:'El inventario solo cambiará al confirmar la recepción posteriormente.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||!this.datosGuardables()||revision!==this.secuenciaSaldo||saldo!==this.saldo()||
       previo!==JSON.stringify(this.form.getRawValue())){this.guardando.set(false);return;}
    let clave = this.clavesGuardado.get(huella);
    if (!clave) {
      clave = 'recepcion-compra:' + (globalThis.crypto?.randomUUID?.() ?? (Date.now() + ':' + Math.random().toString(36).slice(2)));
      this.clavesGuardado.set(huella, clave);
    }
    this.form.disable({ emitEvent: false });
    this.error.set('');
    this.recepciones.create(payload, clave).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.form.enable({ emitEvent: false });
      this.guardando.set(false);
    })).subscribe({
      next: response => {
        if (!this.contextoVigente() || revision!==this.secuenciaSaldo) return;
        if (!response.success || !response.data || !Number.isSafeInteger(response.data.id) || response.data.id <= 0 || response.data.ordenCompraId !== ordenCompraId) {
          this.error.set(response.message || 'No fue posible guardar la recepción de compra.');
          return;
        }
        this.clavesGuardado.delete(huella);
        void this.router.navigate(['/recepciones-compra', response.data.id]);
      },
      error: () => this.error.set('No fue posible guardar la recepción de compra.')
    });
  }

  async volver(): Promise<void> {
    await descartarRutaInstitucional(this.guardando, () => this.contextoVigente() && this.permisos.puede('Compras','Crear'),
      () => JSON.stringify([this.secuenciaSaldo,this.form.getRawValue()]), this.alerts, () => this.router.navigate(['/recepciones-compra']),()=>this.hayCambios());
  }

  private crearDetalle(linea: RecepcionCompraSaldoLinea): FormGroup {
    return this.fb.group({
      ordenCompraDetalleId: [linea.ordenCompraDetalleId, [Validators.required, Validators.min(1)]],
      almacenId: [null as number | null, [Validators.required, Validators.min(1)]],
      cantidadRecibida: [0, [Validators.required, Validators.min(0)]],
      cantidadDanada: [0, [Validators.required, Validators.min(0)]],
      cantidadFaltante: [0, [Validators.required, Validators.min(0)]],
      cantidadSobrante: [0, [Validators.required, Validators.min(0)]]
    });
  }

  private numero(value: unknown): number {
    const numero = Number(value);
    return Number.isFinite(numero) ? numero : 0;
  }
}
