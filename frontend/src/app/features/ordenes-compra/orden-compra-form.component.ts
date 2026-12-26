import {campoInstanteUtc,instanteCampoUtc} from "../../shared/localizacion/formato-regional";
import {FormatoRegionalService} from "../../shared/localizacion/formato-regional.service";
import {NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, forkJoin, of, Subscription } from 'rxjs';
import { OrdenCompra, OrdenCompraDetalleInput, OrdenCompraFormValue } from '../../core/models/orden-compra.model';
import { Producto, ProductoVariante } from '../../core/models/producto.model';
import { Proveedor } from '../../core/models/proveedor.model';
import { SolicitudCompra } from '../../core/models/solicitud-compra.model';
import { OrdenCompraService } from '../../services/orden-compra.service';
import { ProductoService } from '../../services/producto.service';
import { ProveedorService } from '../../services/proveedor.service';
import { SolicitudCompraService } from '../../services/solicitud-compra.service';

type LineaForm = FormGroup<{
  productoId: FormControl<number | null>;
  productoVarianteId: FormControl<number | null>;
  cantidadOrdenada: FormControl<number | null>;
  precioUnitario: FormControl<number | null>;
  descuento: FormControl<number | null>;
  impuesto: FormControl<number | null>;
  observacion: FormControl<string>;
}>;

@Component({
  selector: 'app-orden-compra-form',
  standalone: true,
  imports: [NumeroRegionalPipe, MatTooltipModule, CommonModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule],
  template: `
    @if (!contextoVigente()) { <p role="alert">La empresa o los permisos cambiaron. Vuelve al listado y abre la orden nuevamente.</p> } @else {
    <section class="form-shell" aria-labelledby="orden-form-title">
      <header>
        <div>
          <p class="eyebrow">Compras empresariales</p>
          <h1 id="orden-form-title">{{ editando() ? 'Editar orden de compra' : 'Nueva orden de compra' }}</h1>
          <p>Documento comercial sin afectación de inventario hasta la recepción autorizada.</p>
        </div>
        <button mat-icon-button type="button" (click)="volver()" [disabled]="saving()" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></button>
      </header>

      @if (loading()) {
        <div class="state" role="status"><mat-spinner diameter="36"></mat-spinner><span>Cargando editor…</span></div>
      } @else if (editorError()) {
        <div class="error" role="alert">{{ editorError() }}</div>
        @if (!rutaInvalida) {
          <button mat-icon-button type="button" (click)="recargarEditor()" aria-label="Reintentar carga del editor" title="Reintentar carga del editor" matTooltip="Reintentar carga del editor"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        }
      } @else {
        @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
        <form [formGroup]="form" (ngSubmit)="guardar()" [attr.aria-busy]="saving()" novalidate>
          <fieldset [disabled]="saving()" [attr.inert]="saving() ? '' : null">
            <legend>Datos generales</legend>
            <div class="grid">
              <mat-form-field appearance="outline">
                <mat-label>Proveedor</mat-label>
                <mat-select formControlName="proveedorId" required>
                  @for (proveedor of proveedores(); track proveedor.id) { <mat-option [value]="proveedor.id">{{ proveedor.nombre }}</mat-option> }
                </mat-select>
                @if (form.controls.proveedorId.touched && form.controls.proveedorId.invalid) { <mat-error>Seleccione un proveedor.</mat-error> }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Solicitud aprobada</mat-label>
                <mat-select formControlName="solicitudCompraId">
                  <mat-option [value]="null">Sin solicitud origen</mat-option>
                  @for (solicitud of solicitudes(); track solicitud.id) { <mat-option [value]="solicitud.id">{{ solicitud.numeroSolicitud }}</mat-option> }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Moneda</mat-label>
                <input matInput formControlName="moneda" readonly required>
                <mat-hint>Código ISO, por ejemplo HNL o USD.</mat-hint>
                @if (form.controls.moneda.touched && form.controls.moneda.invalid) { <mat-error>Use un código de 3 letras.</mat-error> }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Fecha esperada (UTC)</mat-label>
                <input matInput type="datetime-local" formControlName="fechaEsperadaUtc">
              </mat-form-field>

              <mat-form-field appearance="outline" class="wide">
                <mat-label>Condiciones de compra</mat-label>
                <textarea matInput formControlName="condicionesCompra" rows="2" maxlength="1000"></textarea>
              </mat-form-field>

              <mat-form-field appearance="outline" class="wide">
                <mat-label>Observaciones</mat-label>
                <textarea matInput formControlName="observaciones" rows="2" maxlength="1000"></textarea>
              </mat-form-field>
            </div>
          </fieldset>

          <section class="lines" aria-labelledby="lineas-title" [attr.inert]="saving() ? '' : null">
            <div class="section-heading">
              <div><h2 id="lineas-title">Líneas</h2><p>Producto, variante, cantidad y componentes de precio.</p></div>
              <button mat-icon-button type="button" (click)="agregarLinea()" [disabled]="saving()" aria-label="Agregar línea" title="Agregar línea" matTooltip="Agregar línea"><mat-icon aria-hidden="true">add</mat-icon></button>
            </div>

            <div formArrayName="detalles" class="line-list">
              @for (linea of detalles.controls; track linea; let i = $index) {
                <article [formGroupName]="i" class="line-card">
                  <div class="line-index">{{ i + 1 }}</div>
                  <div class="line-grid">
                    <mat-form-field appearance="outline">
                      <mat-label>Producto</mat-label>
                      <mat-select formControlName="productoId" (selectionChange)="productoCambiado(i)" required>
                        @for (producto of productos(); track producto.id) { <mat-option [value]="producto.id">{{ producto.nombre }}</mat-option> }
                      </mat-select>
                    </mat-form-field>

                    <mat-form-field appearance="outline">
                      <mat-label>Variante</mat-label>
                      <mat-select formControlName="productoVarianteId">
                        <mat-option [value]="null">Sin variante</mat-option>
                        @for (variante of variantesPorLinea()[i] || []; track variante.id) { <mat-option [value]="variante.id">{{ variante.etiqueta || variante.sku }}</mat-option> }
                      </mat-select>
                      @if (cargandoVariantesLinea(linea)) { <mat-hint>Cargando variantes…</mat-hint> }
                      @if (cargaFallidaVariantes(linea)) { <mat-hint>No se pudieron consultar las variantes.</mat-hint> }
                    </mat-form-field>
                    @if (cargaFallidaVariantes(linea)) {
                      <button mat-icon-button type="button" (click)="reintentarVariantes(i)" [attr.aria-label]="'Reintentar variantes de línea ' + (i + 1)" title="Reintentar variantes" matTooltip="Reintentar variantes"><mat-icon aria-hidden="true">refresh</mat-icon></button>
                    }

                    <mat-form-field appearance="outline"><mat-label>Cantidad</mat-label><input matInput type="number" min="0.0001" step="0.0001" formControlName="cantidadOrdenada" required></mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Precio unitario</mat-label><input matInput type="number" min="0" step="0.01" formControlName="precioUnitario" required></mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Descuento</mat-label><input matInput type="number" min="0" step="0.01" formControlName="descuento"></mat-form-field>
                    <mat-form-field appearance="outline"><mat-label>Impuesto</mat-label><input matInput type="number" min="0" step="0.01" formControlName="impuesto"></mat-form-field>
                    <mat-form-field appearance="outline" class="wide"><mat-label>Observación de línea</mat-label><input matInput formControlName="observacion" maxlength="500"></mat-form-field>
                  </div>
                  <div class="line-total" aria-label="Total de la línea">{{ totalLinea(i) | numeroRegional:'1.2-2' }}</div>
                  <button mat-icon-button type="button" (click)="eliminarLinea(i)" [disabled]="saving() || detalles.length === 1" [attr.aria-label]="'Eliminar línea ' + (i + 1)"><mat-icon>delete</mat-icon></button>
                </article>
              }
            </div>
          </section>

          <aside class="totals" aria-label="Totales derivados">
            <div><span>Subtotal</span><strong>{{ subtotal() | numeroRegional:'1.2-2' }}</strong></div>
            <div><span>Descuento</span><strong>{{ descuentoTotal() | numeroRegional:'1.2-2' }}</strong></div>
            <div><span>Impuesto</span><strong>{{ impuestoTotal() | numeroRegional:'1.2-2' }}</strong></div>
            <div class="grand"><span>Total</span><strong>{{ total() | numeroRegional:'1.2-2' }}</strong></div>
          </aside>

          <div class="actions">
            <button mat-icon-button type="button" (click)="volver()" [disabled]="saving()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
            <button mat-icon-button type="submit" [disabled]="saving() || cargandoVariantes() || variantesFallidas()" [attr.aria-label]="editando() ? 'Guardar cambios' : 'Crear orden'" [title]="editando() ? 'Guardar cambios' : 'Crear orden'" [matTooltip]="editando() ? 'Guardar cambios' : 'Crear orden'">@if (saving()) { <mat-spinner diameter="20"></mat-spinner> } @else { <mat-icon>save</mat-icon> }</button>
          </div>
        </form>
      }
    </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display:block; }
    .form-shell { display:grid; gap:1.25rem; max-width:1200px; margin:0 auto; }
    header,.section-heading,.actions { display:flex; justify-content:space-between; gap:1rem; align-items:flex-start; }
    h1,h2 { margin:.15rem 0 .35rem; }
    p { margin:0; color:var(--text-secondary,#5f6368); }
    .eyebrow { font-size:.75rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:var(--primary-color,#3157d5); }
    form { display:grid; gap:1.25rem; }
    fieldset { border:1px solid var(--border-color,#dfe3ea); border-radius:1rem; padding:1rem; }
    legend { padding:0 .4rem; font-weight:700; }
    .grid,.line-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.75rem; }
    .wide { grid-column:span 2; }
    .lines { display:grid; gap:.8rem; }
    .line-list { display:grid; gap:.75rem; }
    .line-card { display:grid; grid-template-columns:auto 1fr auto auto; gap:.75rem; align-items:center; border:1px solid var(--border-color,#dfe3ea); border-radius:1rem; padding:1rem; }
    .line-index { width:2rem; height:2rem; border-radius:50%; display:grid; place-items:center; background:var(--surface-variant,#eef2ff); font-weight:700; }
    .line-total { min-width:7rem; text-align:right; font-weight:700; }
    .totals { justify-self:end; min-width:320px; display:grid; gap:.45rem; padding:1rem; border-radius:1rem; background:var(--surface-variant,#f6f7f9); }
    .totals div { display:flex; justify-content:space-between; gap:2rem; }
    .totals .grand { padding-top:.6rem; border-top:1px solid var(--border-color,#dfe3ea); font-size:1.1rem; }
    .actions { justify-content:flex-end; align-items:center; }
    .actions button { display:inline-flex; align-items:center; gap:.35rem; }
    .state { min-height:10rem; display:flex; align-items:center; justify-content:center; gap:.75rem; }
    .error { padding:.8rem 1rem; border-radius:.75rem; background:#fde8e7; color:#9b1c16; }
    @media(max-width:900px){ .grid,.line-grid{grid-template-columns:repeat(2,minmax(0,1fr));}.line-card{grid-template-columns:auto 1fr auto}.line-total{grid-column:2}.wide{grid-column:span 2;} }
    @media(max-width:600px){ header,.section-heading{flex-direction:column}.grid,.line-grid{grid-template-columns:1fr}.wide{grid-column:span 1}.line-card{grid-template-columns:auto 1fr}.line-total{grid-column:1/-1;text-align:left}.totals{justify-self:stretch;min-width:0}.actions{flex-wrap:wrap;} }
  `]
})
export class OrdenCompraFormComponent implements OnInit, OnDestroy {
  private readonly formatoRegional=inject(FormatoRegionalService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly editorError = signal<string | null>(null);
  rutaInvalida = false;
  private editorSubscription?: Subscription;
  readonly proveedores = signal<Proveedor[]>([]);
  readonly solicitudes = signal<SolicitudCompra[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly variantesPorLinea = signal<ProductoVariante[][]>([]);
  readonly ordenId = signal<number | null>(null);
  readonly editando = computed(() => this.ordenId() !== null);

  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial && this.contextoInicial === this.tenant.contextoVerificado() &&
      this.permisos.puede('Compras', this.editando() ? 'Editar' : 'Crear');
  }

  readonly form = this.fb.group({
    solicitudCompraId: this.fb.control<number | null>(null),
    proveedorId: this.fb.control<number | null>(null, Validators.required),
    moneda: this.fb.nonNullable.control(this.formatoRegional.estado().moneda??'', [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)]),
    condicionesCompra: this.fb.nonNullable.control('', Validators.maxLength(1000)),
    fechaEsperadaUtc: this.fb.control<string | null>(null),
    observaciones: this.fb.nonNullable.control('', Validators.maxLength(1000)),
    detalles: this.fb.array<LineaForm>([])
  });

  private borradorInicial=JSON.stringify(this.form.getRawValue());
  hayCambios():boolean{return this.borradorInicial!==JSON.stringify(this.form.getRawValue());}
  private readonly subscriptions = new Subscription();
  private readonly cargasVariantes = new Map<LineaForm, Subscription>();
  private readonly pendientesVariantes = signal<ReadonlySet<LineaForm>>(new Set());
  private readonly fallosVariantes = signal<ReadonlySet<LineaForm>>(new Set());
  private idempotencyKey = this.nuevaIdempotencyKey();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly ordenService: OrdenCompraService,
    private readonly proveedorService: ProveedorService,
    private readonly solicitudService: SolicitudCompraService,
    private readonly productoService: ProductoService
  ) {}

  get detalles(): FormArray<LineaForm> { return this.form.controls.detalles; }

  ngOnInit(): void {
    const parametro = this.route.snapshot.paramMap.get('id');
    const rawId = parametro === null ? null : Number(parametro);
    if (rawId !== null && (!Number.isSafeInteger(rawId) || rawId <= 0)) {
      this.rutaInvalida = true;
      this.editorError.set('El identificador de la orden de compra no es válido.');
      this.loading.set(false);
      return;
    }
    this.ordenId.set(rawId);
    if (!this.contextoVigente()) { this.loading.set(false); return; }
    this.agregarLinea();
    this.borradorInicial=JSON.stringify(this.form.getRawValue());
    this.recargarEditor();
  }

  recargarEditor(): void {
    if (!this.contextoVigente() || this.rutaInvalida || this.saving()) return;
    this.editorSubscription?.unsubscribe();
    this.loading.set(true);
    this.editorError.set(null);
    this.error.set(null);
    this.proveedores.set([]);
    this.solicitudes.set([]);
    this.productos.set([]);
    const id = this.ordenId();
    this.editorSubscription = forkJoin({
      proveedores: this.proveedorService.getActivos(),
      solicitudes: this.solicitudService.getPaged({ page: 1, pageSize: 100, estado: 'Aprobada' }),
      productos: this.productoService.getPaged({ page: 1, pageSize: 100, activo: true, sortBy: 'Nombre', sortDirection: 'asc' }),
      orden: id === null ? of(null) : this.ordenService.getById(id),
      moneda: id === null ? this.ordenService.getMonedaBase() : of(null)
    }).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: ({ proveedores, solicitudes, productos, orden, moneda }) => {
        if(!this.contextoVigente())return;
        if (!proveedores?.success || !Array.isArray(proveedores.data) ||
            !solicitudes?.success || !Array.isArray(solicitudes.data?.items) ||
            !productos?.success || !Array.isArray(productos.data?.items)) {
          this.editorError.set('No fue posible cargar los catálogos de la orden. Reintenta la consulta.');
          return;
        }
        if (id !== null) {
          if (!orden?.success || !orden.data || orden.data.id !== id || !Array.isArray(orden.data.detalles)) {
            this.editorError.set('No fue posible consultar la orden de compra. Reintenta la consulta.');
            return;
          }
          if (orden.data.estado !== 'Borrador' && orden.data.estado !== 1) {
            this.editorError.set('Solo las órdenes en borrador pueden editarse.');
            return;
          }
          this.hidratar(orden.data);
        } else {
          if(!moneda?.success || !moneda.data || !/^[A-Z]{3}$/.test(moneda.data.codigo)) {
            this.editorError.set('No se pudo verificar la moneda de su empresa. Reintenta la consulta.');return;
          }
          this.form.controls.moneda.setValue(moneda.data.codigo);
          this.borradorInicial=JSON.stringify(this.form.getRawValue());
        }
        this.proveedores.set(proveedores.data);
        this.solicitudes.set(solicitudes.data.items);
        this.productos.set(productos.data.items);
      },
      error: () => this.editorError.set('No fue posible cargar el editor de la orden. Reintenta la consulta.')
    });
  }

  ngOnDestroy(): void {
    this.editorSubscription?.unsubscribe();
    this.cancelarTodasLasVariantes();
    this.subscriptions.unsubscribe();
  }

  agregarLinea(valor?: Partial<OrdenCompraDetalleInput>): void {
    if (this.saving()) return;
    this.detalles.push(this.fb.group({
      productoId: this.fb.control<number | null>(valor?.productoId ?? null, Validators.required),
      productoVarianteId: this.fb.control<number | null>({ value: valor?.productoVarianteId ?? null, disabled: true }),
      cantidadOrdenada: this.fb.control<number | null>(valor?.cantidadOrdenada ?? 1, [Validators.required, Validators.min(0.0001)]),
      precioUnitario: this.fb.control<number | null>(valor?.precioUnitario ?? 0, [Validators.required, Validators.min(0)]),
      descuento: this.fb.control<number | null>(valor?.descuento ?? 0, [Validators.required, Validators.min(0)]),
      impuesto: this.fb.control<number | null>(valor?.impuesto ?? 0, [Validators.required, Validators.min(0)]),
      observacion: this.fb.nonNullable.control(valor?.observacion ?? '', Validators.maxLength(500))
    }));
    this.variantesPorLinea.update(listas => [...listas, []]);
  }

  eliminarLinea(index: number): void {
    if (this.saving() || this.detalles.length <= 1) return;
    const linea = this.detalles.at(index);
    this.cancelarVariantes(linea);
    this.detalles.removeAt(index);
    this.variantesPorLinea.update(listas => listas.filter((_, i) => i !== index));
  }

  productoCambiado(index: number): void {
    if (this.saving()) return;
    const linea = this.detalles.at(index);
    if (!linea) return;
    linea.controls.productoVarianteId.setValue(null);
    this.error.set(null);
    this.cargarVariantesLinea(linea, false);
  }

  cargandoVariantes(): boolean { return this.pendientesVariantes().size > 0; }

  cargandoVariantesLinea(linea: LineaForm): boolean { return this.pendientesVariantes().has(linea); }

  variantesFallidas(): boolean { return this.fallosVariantes().size > 0; }

  cargaFallidaVariantes(linea: LineaForm): boolean { return this.fallosVariantes().has(linea); }

  reintentarVariantes(index: number): void {
    if (this.saving()) return;
    const linea = this.detalles.at(index);
    if (!linea || !this.cargaFallidaVariantes(linea)) return;
    this.error.set(null);
    this.cargarVariantesLinea(linea, this.editando() && linea.controls.productoVarianteId.value != null);
  }

  private cancelarVariantes(linea: LineaForm): void {
    const carga = this.cargasVariantes.get(linea);
    this.cargasVariantes.delete(linea);
    carga?.unsubscribe();
    this.fallosVariantes.update(actual => {
      const siguiente = new Set(actual);
      siguiente.delete(linea);
      return siguiente;
    });
    this.pendientesVariantes.update(actual => {
      const siguiente = new Set(actual);
      siguiente.delete(linea);
      return siguiente;
    });
  }

  private cancelarTodasLasVariantes(): void {
    for (const linea of new Set([...this.cargasVariantes.keys(), ...this.fallosVariantes()])) this.cancelarVariantes(linea);
  }

  private cargarVariantesLinea(linea: LineaForm, incluirInactivas: boolean): void {
    this.cancelarVariantes(linea);
    const productoId = linea.controls.productoId.value;
    const control = linea.controls.productoVarianteId;
    const indice = this.detalles.controls.indexOf(linea);
    if (indice < 0) return;
    this.setVariantes(indice, []);
    control.disable({ emitEvent: false });
    if (!productoId) return;
    const carga = new Subscription();
    this.cargasVariantes.set(linea, carga);
    this.pendientesVariantes.update(actual => new Set([...actual, linea]));
    const vigente = () => this.cargasVariantes.get(linea) === carga &&
      this.detalles.controls.includes(linea) && linea.controls.productoId.value === productoId;
    const fallo = () => {
      if (!vigente()) return;
      this.setVariantes(this.detalles.controls.indexOf(linea), []);
      this.fallosVariantes.update(actual => new Set([...actual, linea]));
      this.error.set('No fue posible cargar las variantes del producto seleccionado. Reintenta la consulta.');
    };
    carga.add(this.productoService.getVariantes(productoId, incluirInactivas).pipe(
      finalize(() => {
        if (this.cargasVariantes.get(linea) !== carga) return;
        const habilitar = vigente();
        this.cargasVariantes.delete(linea);
        this.pendientesVariantes.update(actual => {
          const siguiente = new Set(actual);
          siguiente.delete(linea);
          return siguiente;
        });
        if (habilitar && !this.cargaFallidaVariantes(linea)) control.enable({ emitEvent: false });
      })
    ).subscribe({
      next: response => {
        if (!vigente()) return;
        if (!response.success || !Array.isArray(response.data)) { fallo(); return; }
        this.setVariantes(this.detalles.controls.indexOf(linea), response.data.filter(v =>
          v.productoId === productoId && !v.eliminado && (v.activo || (incluirInactivas && v.id === control.value))));
      },
      error: fallo
    }));
  }

  totalLinea(index: number): number {
    const v = this.detalles.at(index).getRawValue();
    return this.numero(v.cantidadOrdenada) * this.numero(v.precioUnitario) - this.numero(v.descuento) + this.numero(v.impuesto);
  }

  subtotal(): number {
    return this.detalles.controls.reduce((sum, linea) => {
      const v = linea.getRawValue();
      return sum + this.numero(v.cantidadOrdenada) * this.numero(v.precioUnitario);
    }, 0);
  }

  descuentoTotal(): number {
    return this.detalles.controls.reduce((sum, linea) => sum + this.numero(linea.controls.descuento.value), 0);
  }

  impuestoTotal(): number {
    return this.detalles.controls.reduce((sum, linea) => sum + this.numero(linea.controls.impuesto.value), 0);
  }

  total(): number { return this.subtotal() - this.descuentoTotal() + this.impuestoTotal(); }

  async guardar(): Promise<void> {
    if(this.editando()&&!this.hayCambios())return;
    if (!this.contextoVigente() || this.saving() || this.loading() || this.editorError() || this.rutaInvalida) return;
    this.error.set(null);
    if (this.cargandoVariantes()) {
      this.error.set('Espera a que terminen de cargar las variantes.');
      return;
    }
    if (this.variantesFallidas()) {
      this.error.set('No fue posible cargar las variantes de una o más líneas. Reintenta la consulta.');
      return;
    }
    if (this.detalles.controls.some((linea, indice) => {
      const id = linea.controls.productoVarianteId.value;
      return id != null && !(this.variantesPorLinea()[indice] ?? []).some(v => v.id === id &&
        v.productoId === linea.controls.productoId.value && v.activo && !v.eliminado);
    })) {
      this.error.set('Selecciona una variante activa del producto de cada línea.');
      return;
    }
    if (this.form.invalid || this.detalles.length === 0) {
      this.form.markAllAsTouched();
      this.error.set('Revise los campos obligatorios y las líneas de la orden.');
      return;
    }
    const id = this.ordenId(), value = this.toRequest(), previo = JSON.stringify(this.form.getRawValue());
    const variantesVigentes = () => !this.cargandoVariantes() && !this.variantesFallidas() &&
      this.detalles.controls.every((linea, indice) => linea.controls.productoVarianteId.value == null ||
        (this.variantesPorLinea()[indice] ?? []).some(v => v.id === linea.controls.productoVarianteId.value &&
          v.productoId === linea.controls.productoId.value && v.activo && !v.eliminado));
    this.saving.set(true);
    const confirmado = await this.alerts.confirmar({titulo:id===null?'Confirmar creación':'Confirmar actualización',
      mensaje:'¿Deseas guardar el borrador de la orden de compra?',detalle:'No se emitirá la orden ni se modificarán existencias al guardar.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true || !this.contextoVigente() || id!==this.ordenId() || this.rutaInvalida || this.loading() ||
       this.editorError() || this.form.invalid || !variantesVigentes() || previo!==JSON.stringify(this.form.getRawValue())){
      this.saving.set(false);return;
    }
    const request$ = id!==null
      ? this.ordenService.update(id, value)
      : this.ordenService.create(value, this.idempotencyKey);
    this.subscriptions.add(request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: response => {
        if (!this.contextoVigente() || id!==this.ordenId()) return;
        if (!response?.success || !response.data || !Number.isSafeInteger(response.data.id) || response.data.id <= 0 ||
            (this.editando() && response.data.id !== this.ordenId())) {
          this.error.set(response?.message || 'La orden no pudo guardarse.');
          return;
        }
        this.idempotencyKey = this.nuevaIdempotencyKey();
        void this.router.navigate(['/ordenes-compra'], { queryParams: { selected: response.data.id } });
      },
      error: err => { if(this.contextoVigente()&&id===this.ordenId())this.error.set(err?.error?.message || 'Ocurrió un error al guardar la orden de compra.'); }
    }));
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.saving,()=>this.contextoVigente()&&this.ordenId()!=null,
      ()=>JSON.stringify([this.ordenId(),this.form.getRawValue()]),this.alerts,()=>this.hayCambios());
  }

  async volver(): Promise<void> {
    await descartarRutaInstitucional(this.saving, () => this.contextoVigente(),
      () => JSON.stringify([this.ordenId(),this.form.getRawValue()]), this.alerts, () => this.router.navigate(['/ordenes-compra']),()=>this.hayCambios());
  }

  private hidratar(orden: OrdenCompra): void {
    this.form.patchValue({
      solicitudCompraId: orden.solicitudCompraId ?? null,
      proveedorId: orden.proveedorId,
      moneda: orden.moneda,
      condicionesCompra: orden.condicionesCompra ?? '',
      fechaEsperadaUtc: this.toLocalDateTime(orden.fechaEsperadaUtc),
      observaciones: orden.observaciones ?? ''
    });
    this.cancelarTodasLasVariantes();
    this.detalles.clear();
    this.variantesPorLinea.set([]);
    orden.detalles.forEach(detalle => {
      this.agregarLinea(detalle);
      if (detalle.productoId) this.cargarVariantesLinea(this.detalles.at(this.detalles.length - 1), true);
    });
    if (this.detalles.length === 0) this.agregarLinea();
    this.borradorInicial=JSON.stringify(this.form.getRawValue());
  }

  private toRequest(): OrdenCompraFormValue {
    const raw = this.form.getRawValue();
    return {
      solicitudCompraId: raw.solicitudCompraId,
      proveedorId: raw.proveedorId!,
      moneda: raw.moneda.trim().toUpperCase(),
      condicionesCompra: raw.condicionesCompra.trim() || null,
      fechaEsperadaUtc: raw.fechaEsperadaUtc ? instanteCampoUtc(raw.fechaEsperadaUtc).toISOString() : null,
      observaciones: raw.observaciones.trim() || null,
      detalles: raw.detalles.map(linea => ({
        productoId: linea.productoId!,
        productoVarianteId: linea.productoVarianteId,
        cantidadOrdenada: this.numero(linea.cantidadOrdenada),
        precioUnitario: this.numero(linea.precioUnitario),
        descuento: this.numero(linea.descuento),
        impuesto: this.numero(linea.impuesto),
        observacion: linea.observacion.trim() || null
      }))
    };
  }

  private setVariantes(index: number, variantes: ProductoVariante[]): void {
    this.variantesPorLinea.update(listas => listas.map((actual, i) => i === index ? variantes : actual));
  }

  private toLocalDateTime(value?: string | null): string | null {
    return campoInstanteUtc(value);
  }

  private numero(value: number | null | undefined): number { return Number.isFinite(Number(value)) ? Number(value) : 0; }

  private nuevaIdempotencyKey(): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    return uuid ? `orden-compra-form:${uuid}` : `orden-compra-form:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  }
}
