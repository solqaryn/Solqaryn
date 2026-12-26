import {campoInstanteUtc,instanteCampoUtc} from "../../shared/localizacion/formato-regional";
import { MatTooltipModule } from '@angular/material/tooltip';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

import { Component, OnInit, signal, inject, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { crearContextoListadoInventario, catalogoInventarioValido, catalogoPaginadoInventario, ajusteInventarioValido, existenciaInventarioValida } from './contexto-listado-inventario';
import {
  ReactiveFormsModule,
  UntypedFormArray,
  UntypedFormBuilder,
  UntypedFormGroup,
  type AbstractControl,
  Validators
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { defaultIfEmpty, finalize, map, shareReplay, type Observable } from 'rxjs';
import { AjusteInventarioFormValue } from '../../core/models/ajuste-inventario.model';
import { ExistenciaVariante } from '../../core/models/existencia-variante.model';
import { Producto, ProductoVariante } from '../../core/models/producto.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { ProductoService } from '../../services/producto.service';

@Component({
  selector: 'app-ajuste-form',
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
    <section class="form-page" aria-labelledby="ajuste-form-title">
      <header>
        <button mat-icon-button type="button" aria-label="Volver a ajustes" (click)="volver()">
          <mat-icon>arrow_back</mat-icon>
        </button>
        <div>
          <p class="eyebrow">Inventario empresarial</p>
          <h1 id="ajuste-form-title">{{ ajusteId ? 'Editar borrador' : 'Nuevo ajuste' }}</h1>
          <p>Cada detalle establece la cantidad física objetivo sobre una existencia concreta. El ajuste se aplicará únicamente al confirmar.</p>
        </div>
      </header>
    
      @if (error()) {
        <div class="error" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ error() }}</span>
        </div>
      }
    
      @if (loading() || catalogLoading()) {
        <div class="loading" aria-live="polite">
          <mat-spinner diameter="36"></mat-spinner>
          <span>{{ loading() ? 'Cargando borrador…' : 'Cargando productos…' }}</span>
        </div>
      }
    
      @if (!contextoVigente()) {
        <div class="error" role="alert">El contexto o permiso de inventario cambió. Vuelve a abrir la sección.</div>
      }
      @if (!loading() && !catalogLoading() && contextoVigente()) {
        <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
          <div class="grid two">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Fecha de ajuste (UTC)</mat-label>
              <input matInput type="datetime-local" formControlName="fechaAjuste" />
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Motivo</mat-label>
              <input matInput formControlName="motivo" maxlength="250" required />
              @if (form.get('motivo')?.hasError('required')) {
                <mat-error>El motivo es obligatorio.</mat-error>
              }
            </mat-form-field>
          </div>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full">
            <mat-label>Observaciones</mat-label>
            <textarea matInput rows="3" formControlName="observaciones" maxlength="1000"></textarea>
          </mat-form-field>
          <div class="details-header">
            <div>
              <h2>Conteo físico</h2>
              <p>Selecciona producto, variante y la existencia exacta por almacén/ubicación antes de indicar la cantidad objetivo.</p>
            </div>
            <button mat-icon-button color="primary" type="button" (click)="agregarDetalle()" aria-label="Agregar detalle" title="Agregar detalle" matTooltip="Agregar detalle"><mat-icon aria-hidden="true">add</mat-icon></button>
          </div>
          <div formArrayName="detalles" class="details">
            @for (detail of detalles.controls; track detail; let i = $index) {
              <article class="detail" [formGroupName]="i">
                <span class="detail-number">#{{ i + 1 }}</span>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Producto</mat-label>
                  <mat-select formControlName="productoId" required (selectionChange)="onProductoChange(i, $event.value)">
                    @for (producto of productos(); track producto) {
                      <mat-option [value]="producto.id">
                        {{ etiquetaProducto(producto) }}
                      </mat-option>
                    }
                  </mat-select>
                  <mat-error>Selecciona un producto válido.</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Variante</mat-label>
                  <mat-select
                    formControlName="productoVarianteId"
                    required
                    (selectionChange)="onVarianteChange(i, $event.value)">
                    @for (variante of variantesProducto($safeNavigationMigration(detail.get('productoId')?.value)); track variante) {
                      <mat-option [value]="variante.id">
                        {{ etiquetaVariante(variante) }}
                      </mat-option>
                    }
                  </mat-select>
                  @if (variantesProducto($safeNavigationMigration(detail.get('productoId')?.value)).length > 0) {
                    <mat-hint>Selecciona la variante física concreta.</mat-hint>
                  }
                  @if (detail.get('productoId')?.value && variantesProducto($safeNavigationMigration(detail.get('productoId')?.value)).length === 0) {
                    <mat-hint>El producto no tiene una variante operativa disponible.</mat-hint>
                  }
                  <mat-error>Selecciona una variante válida.</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Existencia física</mat-label>
                  <mat-select
                    formControlName="existenciaId"
                    required
                    [disabled]="!detail.get('productoVarianteId')?.value || cargandoExistenciasVariante($safeNavigationMigration(detail.get('productoVarianteId')?.value))"
                    (selectionChange)="onExistenciaChange(i, $event.value)">
                    @for (existencia of existenciasVariante($safeNavigationMigration(detail.get('productoVarianteId')?.value)); track existencia) {
                      <mat-option
                        [value]="existencia.id">
                        {{ etiquetaExistencia(existencia) }}
                      </mat-option>
                    }
                  </mat-select>
                  @if (cargandoExistenciasVariante($safeNavigationMigration(detail.get('productoVarianteId')?.value))) {
                    <mat-hint>Cargando existencias físicas…</mat-hint>
                  }
                  @if (detail.get('productoVarianteId')?.value && !cargandoExistenciasVariante($safeNavigationMigration(detail.get('productoVarianteId')?.value)) && existenciasVariante($safeNavigationMigration(detail.get('productoVarianteId')?.value)).length === 0) {
                    <mat-hint>La variante no tiene existencias por almacén disponibles.</mat-hint>
                  }
                  <mat-error>Selecciona una existencia física válida.</mat-error>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Cantidad objetivo</mat-label>
                  <input matInput type="number" min="0" step="1" formControlName="cantidadObjetivo" required />
                  <mat-error>La cantidad objetivo debe ser 0 o mayor.</mat-error>
                </mat-form-field>
                <button
                  mat-icon-button
                  color="warn"
                  type="button"
                  aria-label="Eliminar detalle"
                  [disabled]="detalles.length === 1"
                  (click)="eliminarDetalle(i)">
                  <mat-icon>delete</mat-icon>
                </button>
              </article>
            }
          </div>
          <div class="actions">
            <button mat-icon-button type="button" (click)="volver()" [disabled]="saving()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
            <button mat-icon-button color="primary" type="submit" [disabled]="saving() || !registroListo() || !catalogosValidos() || form.invalid || productos().length === 0" [attr.aria-label]="saving() ? 'Guardando…' : 'Guardar borrador'" [title]="saving() ? 'Guardando…' : 'Guardar borrador'" [matTooltip]="saving() ? 'Guardando…' : 'Guardar borrador'">@if (saving()) {
                <mat-spinner diameter="20"></mat-spinner>
              }
              @if (!saving()) {
                <mat-icon>save</mat-icon>
              }</button>
          </div>
        </form>
      }
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .form-page { max-width: 1240px; margin: 0 auto; padding: 24px; }
    header { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 24px; }
    header h1, header p { margin: 0; }
    header p:not(.eyebrow) { margin-top: 6px; opacity: .72; }
    .eyebrow { margin: 0 0 4px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; opacity: .65; }
    .grid.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 16px; }
    .full { width: 100%; }
    .details-header { display: flex; justify-content: space-between; gap: 16px; align-items: center; margin: 16px 0 12px; }
    .details-header h2, .details-header p { margin: 0; }
    .details-header p { margin-top: 4px; opacity: .68; }
    .details { display: grid; gap: 10px; }
    .detail { display: grid; grid-template-columns: auto minmax(190px, 1.2fr) minmax(190px, 1.2fr) minmax(280px, 1.7fr) minmax(150px, .7fr) auto; align-items: start; gap: 10px; padding: 14px; border: 1px solid rgba(127,127,127,.22); border-radius: 12px; }
    .detail-number { padding-top: 18px; font-weight: 700; opacity: .55; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 24px; }
    .actions button mat-spinner { display: inline-block; margin-right: 8px; }
    .loading, .error { display: flex; align-items: center; gap: 10px; padding: 24px; border-radius: 12px; }
    .loading { justify-content: center; }
    .error { margin-bottom: 16px; border: 1px solid rgba(244,67,54,.32); background: rgba(244,67,54,.06); }
    @media (max-width: 1280px) { .detail { grid-template-columns: repeat(2, minmax(0, 1fr)); } .detail-number { grid-column: 1 / -1; padding-top: 0; } }
    @media (max-width: 760px) {
      .form-page { padding: 16px; }
      .grid.two, .detail { grid-template-columns: minmax(0, 1fr); gap: 16px; }
      .actions { flex-direction: column-reverse; }
      .actions button { width: 100%; }
      .detail-number { grid-column: auto; }
      .details-header { align-items: stretch; flex-direction: column; }
    }
  `]
})
export class AjusteFormComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ctx = crearContextoListadoInventario('Inventario', false);
  readonly registroListo = signal(false);
  readonly catalogosValidos = signal(false);
  private readonly identificadorValido: boolean;
  readonly loading = signal(false);
  readonly catalogLoading = signal(true);
  readonly saving = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly error = signal('');
  readonly productos = signal<Producto[]>([]);
  readonly existenciasPorVariante = signal<Record<number, ExistenciaVariante[]>>({});
  readonly cargandoExistencias = signal<Record<number, boolean>>({});
  private readonly consultasExistencia = new Map<number, Observable<ExistenciaVariante[]>>();
  private readonly revisionExistencia = new WeakMap<AbstractControl, object>();

  readonly ajusteId: number | null;
  readonly form: UntypedFormGroup;
  private borradorInicial = '';
  private firmaBorrador(): string {
    const raw=this.form.getRawValue();
    return JSON.stringify({...raw,detalles:raw.detalles.map((d:Record<string,unknown>)=>[d['productoId'],d['productoVarianteId'],d['almacenId'],d['ubicacionAlmacenId'],d['cantidadObjetivo']])});
  }
  hayCambios(): boolean { return this.borradorInicial!==this.firmaBorrador(); }

  constructor(
    private readonly fb: UntypedFormBuilder,
    private readonly ajusteService: AjusteInventarioService,
    private readonly productoService: ProductoService,
    private readonly existenciaService: ExistenciaVarianteService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {
    const raw = this.route.snapshot.paramMap.get('id');
    const rawId = Number(raw);
    this.identificadorValido = raw == null || (Number.isSafeInteger(rawId) && rawId > 0);
    this.ajusteId = raw == null ? null : rawId;
    this.form = this.fb.group({
      fechaAjuste: [''],
      motivo: ['', [Validators.required, Validators.maxLength(250)]],
      observaciones: ['', Validators.maxLength(1000)],
      detalles: this.fb.array([this.crearDetalle()])
    });
    this.borradorInicial=this.firmaBorrador();
  }

  get detalles(): UntypedFormArray {
    return this.form.get('detalles') as UntypedFormArray;
  }

  contextoVigente(): boolean { return this.ctx.vigente(this.ajusteId == null ? 'Crear' : 'Editar'); }

  ngOnInit(): void {
    if (!this.identificadorValido || !this.contextoVigente()) {
      this.error.set('Registro inválido o no autorizado.');
      this.catalogLoading.set(false);
      this.form.disable();
      return;
    }
    this.registroListo.set(this.ajusteId == null);
    this.cargarProductos();
    if (this.ajusteId != null) this.cargar(this.ajusteId);
  }

  agregarDetalle(): void {
    this.detalles.push(this.crearDetalle());
  }

  eliminarDetalle(index: number): void {
    if (this.detalles.length > 1) this.detalles.removeAt(index);
  }

  onProductoChange(index: number, productoId: number): void {
    const detalle = this.detalles.at(index);
    this.revisionExistencia.delete(detalle);
    detalle.patchValue({
      productoVarianteId: null,
      existenciaId: null,
      almacenId: null,
      ubicacionAlmacenId: null
    });

    const variantes = this.variantesProducto(productoId);
    if (variantes.length === 1) {
      detalle.get('productoVarianteId')?.setValue(variantes[0].id);
      this.onVarianteChange(index, variantes[0].id);
    }
  }

  onVarianteChange(index: number, varianteId: number | null): void {
    const detalle = this.detalles.at(index);
    this.revisionExistencia.delete(detalle);
    detalle.patchValue({ existenciaId: null, almacenId: null, ubicacionAlmacenId: null });
    if (varianteId && varianteId > 0) this.cargarExistencias(varianteId, index);
  }

  onExistenciaChange(index: number, existenciaId: number | null): void {
    const detalle = this.detalles.at(index);
    this.revisionExistencia.delete(detalle);
    const varianteId = Number(detalle.get('productoVarianteId')?.value);
    const existencia = this.existenciasVariante(varianteId).find(item => item.id === Number(existenciaId));
    if (!existencia) {
      detalle.patchValue({ almacenId: null, ubicacionAlmacenId: null });
      return;
    }

    detalle.patchValue({
      almacenId: existencia.almacenId,
      ubicacionAlmacenId: existencia.ubicacionAlmacenId ?? null
    });
  }

  variantesProducto(productoId: number | null | undefined): ProductoVariante[] {
    if (!productoId) return [];
    return this.productos().find(producto => producto.id === Number(productoId))?.variantes?.filter(v => v.activo && !v.eliminado) ?? [];
  }

  existenciasVariante(varianteId: number | null | undefined): ExistenciaVariante[] {
    const id = Number(varianteId);
    return Number.isInteger(id) && id > 0 ? this.existenciasPorVariante()[id] ?? [] : [];
  }

  cargandoExistenciasVariante(varianteId: number | null | undefined): boolean {
    const id = Number(varianteId);
    return Number.isInteger(id) && id > 0 ? this.cargandoExistencias()[id] === true : false;
  }

  etiquetaProducto(producto: Producto): string {
    const identidad = [producto.marcaNombre || producto.marca, producto.modeloNombre || producto.modelo]
      .filter(Boolean)
      .join(' · ');
    return identidad ? `${producto.nombre} — ${identidad}` : producto.nombre;
  }

  etiquetaVariante(variante: ProductoVariante): string {
    const identidad = [variante.marcaNombre, variante.modeloNombre, variante.colorNombre, variante.tallaNombre]
      .filter(Boolean)
      .join(' · ');
    const sku = variante.sku ? `SKU ${variante.sku}` : `Variante #${variante.id}`;
    return identidad ? `${identidad} — ${sku}` : sku;
  }

  etiquetaExistencia(existencia: ExistenciaVariante): string {
    const ubicacion = existencia.ubicacionAlmacenId
      ? `${existencia.ubicacionCodigo || `#${existencia.ubicacionAlmacenId}`} · ${existencia.ubicacionNombre || 'Ubicación'}`
      : 'Raíz / sin ubicación';
    return `${existencia.almacenCodigo} · ${existencia.almacenNombre} — ${ubicacion} — Stock ${existencia.stockFisico}`;
  }

  async guardar(): Promise<void> {
    if(this.ajusteId!==null&&!this.hayCambios())return;
    if (this.form.invalid || this.form.disabled || this.saving() || this.loading() || this.catalogLoading() ||
        !this.registroListo() || !this.catalogosValidos() || !this.contextoVigente()) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const detallesResueltos = raw.detalles.map((detalle: any) => {
      const varianteId = Number(detalle.productoVarianteId);
      const productoId = Number(detalle.productoId);
      const varianteValida = this.variantesProducto(productoId).some(v => v.id === varianteId && v.productoId === productoId);
      const existencia = varianteValida && !this.cargandoExistenciasVariante(varianteId)
        ? this.existenciasVariante(varianteId).find(item => item.id === Number(detalle.existenciaId) && item.productoVarianteId === varianteId)
        : undefined;
      return { detalle, existencia };
    });

    if (!detallesResueltos.length || detallesResueltos.some(({ existencia, detalle }: any) => !existencia ||
        !Number.isSafeInteger(Number(detalle.cantidadObjetivo)) || Number(detalle.cantidadObjetivo) < 0 ||
        Number(detalle.cantidadObjetivo) > 2147483647)) {
      this.error.set('Selecciona una existencia física válida para cada detalle antes de guardar el borrador.');
      return;
    }

    const claves = detallesResueltos.map(({ existencia }: any) => existencia.id);
    if (new Set(claves).size !== claves.length) { this.error.set('No repitas la misma existencia física en el ajuste.'); return; }
    if (!String(raw.motivo).trim() || (raw.fechaAjuste && !Number.isFinite(instanteCampoUtc(raw.fechaAjuste).getTime()))) {
      this.error.set('Indica un motivo y una fecha válidos.'); return;
    }
    const value: AjusteInventarioFormValue = {
      fechaAjuste: raw.fechaAjuste ? instanteCampoUtc(raw.fechaAjuste).toISOString() : null,
      motivo: String(raw.motivo).trim(),
      observaciones: String(raw.observaciones || '').trim() || null,
      detalles: detallesResueltos.map(({ detalle, existencia }: any) => ({
        productoId: Number(detalle.productoId),
        productoVarianteId: Number(detalle.productoVarianteId),
        almacenId: existencia.almacenId,
        ubicacionAlmacenId: existencia.ubicacionAlmacenId ?? null,
        cantidadObjetivo: Number(detalle.cantidadObjetivo)
      }))
    };

    const datos = JSON.stringify(raw);
    const seleccionVigente = () => detallesResueltos.every(({detalle, existencia}: any) =>
      this.variantesProducto(Number(detalle.productoId)).some(v => v.id === Number(detalle.productoVarianteId) && v.productoId === Number(detalle.productoId)) &&
      !this.cargandoExistenciasVariante(Number(detalle.productoVarianteId)) &&
      this.existenciasVariante(Number(detalle.productoVarianteId)).some(e => e === existencia));
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: this.ajusteId ? 'Confirmar cambios' : 'Confirmar creación',
      mensaje: '¿Guardar este borrador de ajuste?',
      detalle: 'Guardar el borrador no confirma el ajuste ni modifica las existencias o el Kardex.',
      confirmarTexto: this.ajusteId ? 'Guardar cambios' : 'Crear'
    }).catch(() => false);
    if (aceptado !== true || !this.contextoVigente() || this.form.invalid || this.form.disabled ||
        this.loading() || this.catalogLoading() || !this.registroListo() || !this.catalogosValidos() ||
        datos !== JSON.stringify(this.form.getRawValue()) || !seleccionVigente()) {
      this.saving.set(false);
      return;
    }
    this.error.set('');
    const request = this.ajusteId
      ? this.ajusteService.update(this.ajusteId, value)
      : this.ajusteService.create(value);

    request.pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false))).subscribe({
      next: response => {
        if (!this.contextoVigente()) { this.invalidarGuardado(); return; }
        if (response?.success === false) {
          this.error.set(response.message || response.errors?.join(' ') || 'No fue posible guardar el borrador.');
          return;
        }
        if (response?.success !== true || !ajusteInventarioValido(response.data, this.ajusteId ?? response.data?.id ?? 0, ['Borrador']) ||
            response.data.detalles.length !== value.detalles.length ||
            !value.detalles.every(d => response.data.detalles.some(r => r.productoId === d.productoId &&
              r.productoVarianteId === d.productoVarianteId && r.almacenId === d.almacenId &&
              (r.ubicacionAlmacenId ?? null) === (d.ubicacionAlmacenId ?? null) && r.cantidadObjetivo === d.cantidadObjetivo))) {
          this.invalidarGuardado(); return;
        }
        this.registroListo.set(false);
        void this.router.navigate(['/inventario/ajustes']);
      },
      error: () => this.invalidarGuardado()
    });
  }

  private invalidarGuardado(): void {
    this.registroListo.set(false);
    this.error.set('No se pudo verificar el guardado. Vuelve al listado y consulta el ajuste antes de repetir la operación.');
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.saving,()=>this.contextoVigente()&&this.ajusteId!=null,
      ()=>JSON.stringify([this.ajusteId,this.form.getRawValue()]),this.alerts,()=>this.hayCambios());
  }

  async volver(): Promise<void> {
    await descartarRutaInstitucional(this.saving, () => this.contextoVigente(),
      () => JSON.stringify([this.ajusteId,this.form.getRawValue()]), this.alerts, () => this.router.navigate(['/inventario/ajustes']),()=>this.hayCambios());
  }

  private cargarProductos(): void {
    this.catalogLoading.set(true);
    this.catalogosValidos.set(false);
    this.productos.set([]);
    catalogoPaginadoInventario(page => this.productoService.getPaged({ page, pageSize: 50, activo: true, sortBy: 'Nombre', sortDirection: 'asc' }), 50, () => this.contextoVigente())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.catalogLoading.set(false))).subscribe({
        next: productos => {
          if (!this.contextoVigente()) return;
          if (!catalogoInventarioValido(productos, p => catalogoInventarioValido(p.variantes, v => v.productoId === p.id))) {
            this.error.set('No se pudieron verificar los productos disponibles.'); return;
          }
          this.productos.set(productos);
          this.catalogosValidos.set(true);
          if (this.ajusteId == null) this.aplicarProductoSugerido();
        },
        error: () => this.error.set('No fue posible cargar los productos disponibles.')
      });
  }

  private aplicarProductoSugerido(): void {
    const query = this.route.snapshot.queryParamMap;
    const productoRaw = query?.get('productoId');
    const varianteRaw = query?.get('productoVarianteId');
    if (productoRaw == null && varianteRaw == null) return;
    const parseId = (raw: string | null | undefined) =>
      raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) > 0 && Number(raw) <= 2147483647
        ? Number(raw) : null;
    const productoId = parseId(productoRaw);
    const varianteId = parseId(varianteRaw);
    if (!productoId || !varianteId || !this.contextoVigente() ||
        !this.variantesProducto(productoId).some(v => v.id === varianteId && v.productoId === productoId)) {
      this.error.set('No se pudo verificar el producto y la variante sugeridos. Selecciónalos de nuevo.');
      return;
    }
    const detalle = this.detalles.at(0);
    if (!detalle) return;
    detalle.patchValue({ productoId, productoVarianteId: varianteId, existenciaId: null,
      almacenId: null, ubicacionAlmacenId: null, cantidadObjetivo: null });
    this.onVarianteChange(0, varianteId);
    this.borradorInicial=this.firmaBorrador();
  }

  private cargar(id: number): void {
    this.loading.set(true);
    this.registroListo.set(false);
    this.ajusteService.getById(id)
      .pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (response) => {
          if (!this.contextoVigente()) return;
          const ajuste = response?.data;
          if (response?.success !== true || !ajusteInventarioValido(ajuste, id, ['Borrador'])) {
            this.error.set('No se pudo verificar el borrador solicitado.');
            this.form.disable();
            return;
          }

          this.form.patchValue({
            fechaAjuste: this.toLocalDateTime(ajuste.fechaAjuste),
            motivo: ajuste.motivo,
            observaciones: ajuste.observaciones || ''
          });
          this.detalles.clear();
          ajuste.detalles.forEach((detalle) => {
            const index = this.detalles.length;
            this.detalles.push(this.crearDetalle({
              productoId: detalle.productoId,
              productoVarianteId: detalle.productoVarianteId ?? null,
              almacenId: detalle.almacenId,
              ubicacionAlmacenId: detalle.ubicacionAlmacenId ?? null,
              cantidadObjetivo: detalle.cantidadObjetivo
            }));
            if (detalle.productoVarianteId) {
              this.cargarExistencias(
                detalle.productoVarianteId,
                index,
                detalle.almacenId,
                detalle.ubicacionAlmacenId ?? null
              );
            }
          });
          if (this.detalles.length === 0) this.detalles.push(this.crearDetalle());
          this.borradorInicial=this.firmaBorrador();
          this.registroListo.set(true);
        },
        error: (err) => this.error.set(this.extraerError(err, 'No fue posible cargar el borrador.'))
      });
  }

  private cargarExistencias(
    varianteId: number,
    detalleIndex: number,
    almacenPersistido?: number | null,
    ubicacionPersistida?: number | null
  ): void {
    const control = this.detalles.at(detalleIndex);
    if (!control || !this.contextoVigente()) return;
    const revision = {};
    this.revisionExistencia.set(control, revision);
    const vigente = () => this.contextoVigente() && this.detalles.controls.includes(control) &&
      this.revisionExistencia.get(control) === revision && Number(control.get('productoVarianteId')?.value) === varianteId;
    const seleccionar = (items: ExistenciaVariante[]) => {
      if (vigente()) this.seleccionarExistenciaPersistida(control, varianteId, items, almacenPersistido, ubicacionPersistida);
    };
    const existentes = this.existenciasPorVariante()[varianteId];
    if (existentes) {
      seleccionar(existentes);
      return;
    }

    // Una sola lectura por variante; cada detalle conserva su propia identidad.
    let consulta = this.consultasExistencia.get(varianteId);
    if (!consulta) {
      this.cargandoExistencias.update(actual => ({ ...actual, [varianteId]: true }));
      consulta = catalogoPaginadoInventario(page => this.existenciaService.getPaged({
        page, pageSize: 200, productoVarianteId: varianteId
      }), 200, () => this.contextoVigente()).pipe(
        map(items => {
          if (!this.contextoVigente() ||
              !catalogoInventarioValido(items, e => e.productoVarianteId === varianteId && existenciaInventarioValida(e, e.id))) {
            throw new Error('No se pudieron verificar las existencias físicas de la variante.');
          }
          this.existenciasPorVariante.update(actual => ({ ...actual, [varianteId]: items }));
          return items;
        }),
        finalize(() => {
          this.consultasExistencia.delete(varianteId);
          this.cargandoExistencias.update(actual => ({ ...actual, [varianteId]: false }));
        }),
        shareReplay({ bufferSize: 1, refCount: true })
      );
      this.consultasExistencia.set(varianteId, consulta);
    }
    consulta.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: seleccionar,
      error: err => {
        if (vigente()) this.error.set(this.extraerError(err, 'No fue posible cargar las existencias físicas de la variante.'));
      }
    });
  }

  private seleccionarExistenciaPersistida(
    control: AbstractControl,
    varianteId: number,
    existencias: ExistenciaVariante[],
    almacenPersistido?: number | null,
    ubicacionPersistida?: number | null
  ): void {
    if (!almacenPersistido || !this.detalles.controls.includes(control) ||
        Number(control.get('productoVarianteId')?.value) !== varianteId) return;
    const ubicacion = ubicacionPersistida ?? null;
    const encontrada = existencias.find(item =>
      item.almacenId === almacenPersistido && (item.ubicacionAlmacenId ?? null) === ubicacion
    );
    if (!encontrada) {
      this.error.set('Una existencia física del borrador ya no está disponible. Revisa el detalle antes de guardarlo.');
      return;
    }
    control.patchValue({
      existenciaId: encontrada.id,
      almacenId: encontrada.almacenId,
      ubicacionAlmacenId: encontrada.ubicacionAlmacenId ?? null
    });
  }

  private crearDetalle(value?: {
    productoId?: number | null;
    productoVarianteId?: number | null;
    existenciaId?: number | null;
    almacenId?: number | null;
    ubicacionAlmacenId?: number | null;
    cantidadObjetivo?: number;
  }): UntypedFormGroup {
    return this.fb.group({
      productoId: [value?.productoId ?? null, [Validators.required, Validators.min(1)]],
      productoVarianteId: [value?.productoVarianteId ?? null, [Validators.required, Validators.min(1)]],
      existenciaId: [value?.existenciaId ?? null, [Validators.required, Validators.min(1)]],
      almacenId: [value?.almacenId ?? null, [Validators.required, Validators.min(1)]],
      ubicacionAlmacenId: [value?.ubicacionAlmacenId ?? null],
      cantidadObjetivo: [value?.cantidadObjetivo ?? 0, [Validators.required, Validators.min(0)]]
    });
  }

  private toLocalDateTime(value: string): string {
    return campoInstanteUtc(value)??"";
  }

  private extraerError(error: any, fallback: string): string {
    const api = error?.error;
    if (typeof api?.message === 'string' && api.message.trim()) return api.message;
    if (Array.isArray(api?.errors) && api.errors.length) return api.errors.join(' ');
    return fallback;
  }
}
