import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { catalogoInventarioValido, documentoInventarioValido, catalogoPaginadoInventario } from './contexto-listado-inventario';

import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defaultIfEmpty, finalize, throwIfEmpty } from 'rxjs';
import { ExistenciaVariante } from '../../core/models/existencia-variante.model';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { ReservaInventarioService } from '../../services/reserva-inventario.service';
import type { ReservaInventarioDetalleInput } from '../../core/models/reserva-inventario.model';

@Component({
  selector: 'app-reserva-inventario-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule],
  template: `
    <div [class.app-dialog-layout]="!!editor.ref">
      @if (editor.ref) { <h2 mat-dialog-title id="reserva-form-title">{{ editando ? 'Editar reserva' : 'Nueva reserva' }}</h2> }
      <div [class.app-dialog-layout__body]="!!editor.ref">
    <section class="page" [class.modal-page]="!!editor.ref" aria-labelledby="reserva-form-title">
      <header>@if (!editor.ref) { <button mat-button type="button" (click)="volver()"><mat-icon>arrow_back</mat-icon>Reservas</button> }<p class="eyebrow">Inventario empresarial</p>@if (!editor.ref) { <h1 id="reserva-form-title">{{ editando ? 'Editar reserva' : 'Nueva reserva' }}</h1> }<p>Selecciona existencias físicas reales y cantidades que quedarán reservadas al activar el documento.</p></header>
      @if (loading) {
        <div class="state"><mat-spinner diameter="36"></mat-spinner><span>Cargando…</span></div>
      }
      @if (error) {
        <div class="error" role="alert">{{ error }}</div>
        @if (!loading && !guardando && !guardadoFinalizado && (!catalogosValidos || !registroListo || faltanExistencias)) {
          <button mat-icon-button type="button" (click)="recargar()" aria-label="Recargar datos de reserva" title="Recargar datos de reserva" matTooltip="Recargar datos de reserva"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        }
      }
      @if (!loading) {
        <form id="reserva-form-title-form" [formGroup]="form" (ngSubmit)="guardar()">
          <section class="card general">
            <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Venta (opcional)</mat-label><input matInput type="number" min="1" max="2147483647" [readonly]="editando" formControlName="ventaId" /></mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Fecha de expiración</mat-label><input matInput type="datetime-local" [min]="fechaExpiracionMinima" formControlName="fechaExpiracion" /><mat-hint>Debe ser futura.</mat-hint></mat-form-field>
          </section>
          <section class="card" formArrayName="detalles">
            <div class="section-title"><div><h2>Detalle físico</h2><p>La existencia seleccionada define variante, almacén y ubicación sin pedir IDs manuales.</p></div><button mat-icon-button type="button" (click)="agregarDetalle()" aria-label="Agregar línea" title="Agregar línea" matTooltip="Agregar línea"><mat-icon aria-hidden="true">add</mat-icon></button></div>
            @for (grupo of detalles.controls; track grupo; let i = $index) {
              <div class="line" [formGroupName]="i">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="physical-select">
                  <mat-label>Existencia física</mat-label>
                  <mat-select formControlName="existenciaVarianteId" required (selectionChange)="onExistenciaChange(i)">
                    @for (existencia of existencias; track existencia) {
                      <mat-option [value]="existencia.id" [disabled]="existencia.stockDisponible <= 0">
                        {{ etiquetaExistencia(existencia) }}
                      </mat-option>
                    }
                  </mat-select>
                  @if (!existencias.length) {
                    <mat-hint>No hay existencias físicas disponibles.</mat-hint>
                  }
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Cantidad</mat-label><input matInput type="number" min="1" max="2147483647" step="1" formControlName="cantidad" required />@if (existenciaSeleccionada(i); as existencia) {
                <mat-hint>Disponible: {{ existencia.stockDisponible }}</mat-hint>
              }</mat-form-field>
              <button mat-icon-button color="warn" type="button" aria-label="Quitar línea" [disabled]="detalles.length === 1" (click)="quitarDetalle(i)"><mat-icon>delete_outline</mat-icon></button>
            </div>
          }
        </section>
        @if (!editor.ref) { <footer><button mat-icon-button type="button" (click)="volver()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button><button mat-icon-button color="primary" type="submit" [disabled]="form.invalid || guardando || !registroListo || !catalogosValidos || !hayExistenciasReservables" aria-label="Guardar reserva" title="Guardar reserva" matTooltip="Guardar reserva">@if (guardando) { <mat-spinner diameter="20"></mat-spinner> } @else { <mat-icon aria-hidden="true">save</mat-icon> }</button></footer> }
    </form>
    }
    </section>
    
      </div>
      @if (editor.ref) { <mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="volver()" [disabled]="guardando || editor.pendiente()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button><button mat-icon-button color="primary" type="submit" form="reserva-form-title-form" [disabled]="guardando || loading || !registroListo || !catalogosValidos || form.invalid || !hayExistenciasReservables" aria-label="Guardar reserva" title="Guardar reserva" matTooltip="Guardar reserva"><mat-icon aria-hidden="true">save</mat-icon></button></mat-dialog-actions> }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.modal-page{padding:0;min-width:0}.page{padding:24px;display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:18px;max-width:1120px;margin:0 auto}.eyebrow{margin:12px 0 0;text-transform:uppercase;letter-spacing:.08em;font-size:.72rem;font-weight:700;color:var(--primary,#3f51b5)}h1{margin:4px 0}header p{color:#667085}.state{min-height:160px;display:flex;align-items:center;justify-content:center;gap:12px}.error{padding:12px;border-radius:10px;background:#fef3f2;color:#b42318}.card{border:1px solid #e4e7ec;border-radius:12px;padding:18px;background:#fff;display:grid;gap:14px}.general{grid-template-columns:repeat(2,minmax(0,1fr))}.card,.line,.section-title>div,.card mat-form-field{min-width:0}.section-title{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.section-title h2{margin:0;font-size:1.1rem}.section-title p{margin:4px 0 0;color:#667085}.line{display:grid;grid-template-columns:minmax(0,3fr) minmax(150px,1fr) auto;gap:10px;align-items:start;border-top:1px solid #eaecf0;padding-top:14px}.physical-select{min-width:0}footer{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:16px}footer button mat-spinner{display:inline-block}@media(max-width:850px){.page{padding:16px}.general,.line{grid-template-columns:repeat(2,minmax(0,1fr))}.line>button{justify-self:start}}@media(max-width:520px){.general,.line{grid-template-columns:1fr}.section-title{flex-direction:column}}`]
})
export class ReservaInventarioFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('MovimientosInventario');
  registroListo = false;
  catalogosValidos = false;
  form: FormGroup;
  existencias: ExistenciaVariante[] = [];
  editando = false;
  loading = true;
  guardando = false;
  guardadoFinalizado = false;
  private ventaOriginal: number | null = null;
  error = '';
  readonly fechaExpiracionMinima = this.toLocalInput(new Date().toISOString()) ?? '';
  private id = 0;
  private borradorInicial = '';
  hayCambios(): boolean { return this.borradorInicial !== JSON.stringify(this.form.getRawValue()); }

  constructor(
    private readonly fb: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly service: ReservaInventarioService,
    private readonly existenciaService: ExistenciaVarianteService
  ) {
    this.form = this.fb.group({ ventaId: [null as number | null, [Validators.min(1)]], fechaExpiracion: [null as string | null], detalles: this.fb.array<FormGroup>([]) });
    this.agregarDetalle();
    this.borradorInicial = JSON.stringify(this.form.getRawValue());
  }

  get detalles(): FormArray<FormGroup> { return this.form.controls['detalles'] as FormArray<FormGroup>; }
  get hayExistenciasReservables(): boolean { return this.existencias.some(x => x.stockDisponible > 0); }
  get faltanExistencias(): boolean {
    return this.editando && this.detalles.controls.some(x => !x.get('existenciaVarianteId')?.value);
  }

  ngOnInit(): void {
    const raw = (this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id'));
    if (raw != null) {
      this.id = Number(raw);
      if (!Number.isSafeInteger(this.id) || this.id <= 0) { this.error = 'Identificador de reserva inválido.'; this.loading = false; return; }
      this.editando = true;
    }
    if (!this.editor.valido(this.editando ? 'Editar' : 'Crear')) { this.loading = false; this.error = 'No tiene permiso para este registro.'; return; }
    this.registroListo = !this.editando;
    this.cargarExistencias();
  }

  agregarDetalle(): void {
    this.detalles.push(this.fb.group({
      existenciaVarianteId: [null as number | null, [Validators.required]],
      productoVarianteId: [null as number | null, [Validators.required, Validators.min(1)]],
      almacenId: [null as number | null, [Validators.required, Validators.min(1)]],
      ubicacionAlmacenId: [null as number | null],
      cantidad: [1, [Validators.required, Validators.min(1)]]
    }));
  }

  quitarDetalle(index: number): void { if (this.detalles.length > 1) this.detalles.removeAt(index); }

  onExistenciaChange(index: number): void {
    const grupo = this.detalles.at(index);
    const existencia = this.existencias.find(x => x.id === Number(grupo.get('existenciaVarianteId')?.value));
    if (!existencia) {
      grupo.patchValue({ productoVarianteId: null, almacenId: null, ubicacionAlmacenId: null });
      return;
    }
    grupo.patchValue({ productoVarianteId: existencia.productoVarianteId, almacenId: existencia.almacenId, ubicacionAlmacenId: existencia.ubicacionAlmacenId ?? null });
  }

  existenciaSeleccionada(index: number): ExistenciaVariante | undefined {
    const id = Number(this.detalles.at(index).get('existenciaVarianteId')?.value ?? 0);
    return this.existencias.find(x => x.id === id);
  }

  etiquetaExistencia(existencia: ExistenciaVariante): string {
    const ubicacion = existencia.ubicacionCodigo ? ` / ${existencia.ubicacionCodigo}` : ' / raíz';
    const disponibilidad = existencia.stockDisponible > 0 ? `disponible ${existencia.stockDisponible}` : 'sin stock disponible';
    return `${existencia.productoNombre} · ${existencia.varianteSku} · ${existencia.almacenCodigo}${ubicacion} · ${disponibilidad}`;
  }

  cargar(): void {
    if (this.guardando || this.guardadoFinalizado || !this.editando || !this.editor.valido('Editar')) return;
    this.registroListo = false;
    this.loading = true;
    this.error = '';
    this.service.getById(this.id).pipe(takeUntilDestroyed(this.editor.destroyRef), finalize(() => {
      this.loading = false;
      if (this.editor.valido('Editar') && !this.registroListo && !this.error) this.error = 'No se pudo verificar el borrador de reserva solicitado.';
    })).subscribe({
      next: r => {
        if (!this.editor.valido('Editar')) return;
        if (r?.success !== true || !documentoInventarioValido(r.data, this.id, ['Borrador'])) { this.error = 'No se pudo verificar el borrador de reserva solicitado.'; return; }
        if (r.data.ventaId != null && (!Number.isSafeInteger(r.data.ventaId) || r.data.ventaId <= 0)) {
          this.error = 'No se pudo verificar la venta vinculada a la reserva.'; return;
        }
        if (r.data.fechaExpiracion != null && !Number.isFinite(this.instantePersistido(r.data.fechaExpiracion))) {
          this.error = 'No se pudo verificar la expiración de la reserva.'; return;
        }
        this.ventaOriginal = r.data.ventaId ?? null;
        this.registroListo = true;
        this.detalles.clear();
        r.data.detalles.forEach(d => {
          const existencia = this.existencias.find(x => x.productoVarianteId === d.productoVarianteId && x.almacenId === d.almacenId && (x.ubicacionAlmacenId ?? null) === (d.ubicacionAlmacenId ?? null));
          this.detalles.push(this.fb.group({
            existenciaVarianteId: [existencia?.id ?? null, [Validators.required]],
            productoVarianteId: [d.productoVarianteId, [Validators.required, Validators.min(1)]],
            almacenId: [d.almacenId, [Validators.required, Validators.min(1)]],
            ubicacionAlmacenId: [d.ubicacionAlmacenId ?? null],
            cantidad: [d.cantidadReservada, [Validators.required, Validators.min(1)]]
          }));
        });
        if (!this.detalles.length) this.agregarDetalle();
        if (this.detalles.controls.some(x => !x.get('existenciaVarianteId')?.value)) this.error = 'Una o más existencias de la reserva ya no están disponibles en el catálogo operativo.';
        this.form.patchValue({ ventaId: r.data.ventaId ?? null, fechaExpiracion: this.toLocalInput(r.data.fechaExpiracion) });
        this.borradorInicial = JSON.stringify(this.form.getRawValue());
      },
      error: () => this.error = 'No se pudo cargar la reserva.'
    });
  }

  async guardar(): Promise<void> {
    if(this.editando&&!this.hayCambios())return;
    const accion = this.editando ? 'Editar' : 'Crear';
    if (this.guardando || this.guardadoFinalizado || this.loading || !this.catalogosValidos || !this.registroListo || !this.editor.valido(accion)) return;
    if (this.form.invalid || this.detalles.length === 0) { this.form.markAllAsTouched(); return; }
    const raw = this.form.getRawValue();
    const detalles: ReservaInventarioDetalleInput[] = raw['detalles'].map((d: Record<string, unknown>) => ({ productoVarianteId: Number(d['productoVarianteId']), almacenId: Number(d['almacenId']), ubicacionAlmacenId: d['ubicacionAlmacenId'] ? Number(d['ubicacionAlmacenId']) : null, cantidad: Number(d['cantidad']) }));
    const claves = detalles.map(d => `${d.productoVarianteId}:${d.almacenId}:${d.ubicacionAlmacenId ?? 'root'}`);
    if (new Set(claves).size !== claves.length) { this.error = 'No puedes reservar dos veces la misma existencia física dentro del documento.'; return; }
    const sobreReserva = raw['detalles'].find((d: Record<string, unknown>) => {
      const existencia = this.existencias.find(x => x.id === Number(d['existenciaVarianteId']));
      const cantidad = Number(d['cantidad']);
      return !existencia || !Number.isSafeInteger(cantidad) || cantidad <= 0 || cantidad > 2147483647 ||
        Number(d['productoVarianteId']) !== existencia.productoVarianteId ||
        Number(d['almacenId']) !== existencia.almacenId ||
        (d['ubicacionAlmacenId'] == null ? null : Number(d['ubicacionAlmacenId'])) !== (existencia.ubicacionAlmacenId ?? null) ||
        cantidad > existencia.stockDisponible;
    });
    if (sobreReserva) { this.error = 'Verifica la existencia física seleccionada y su cantidad entera dentro del stock disponible.'; return; }

    const fechaExpiracionRaw = raw['fechaExpiracion'] as string | null;
    if (fechaExpiracionRaw) {
      const fechaExpiracionDate = new Date(fechaExpiracionRaw);
      if (Number.isNaN(fechaExpiracionDate.getTime()) || fechaExpiracionDate.getTime() <= Date.now()) {
        this.error = 'La fecha de expiración debe ser futura.';
        return;
      }
    }
    const ventaIdRaw = raw['ventaId'] as number | null;
    if (ventaIdRaw != null && (!Number.isSafeInteger(Number(ventaIdRaw)) || Number(ventaIdRaw) <= 0 || Number(ventaIdRaw) > 2147483647)) { this.error = 'El identificador de venta debe ser un entero positivo.'; return; }
    const ventaId = ventaIdRaw == null ? null : Number(ventaIdRaw);
    if (this.editando && ventaId !== this.ventaOriginal) {
      this.error = 'La venta vinculada no puede cambiarse al editar la reserva.'; return;
    }
    const fechaExpiracion = fechaExpiracionRaw ? new Date(fechaExpiracionRaw).toISOString() : null;
    this.guardando = true;
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar guardado', mensaje: '¿Guardar el borrador de reserva?', confirmarTexto: 'Guardar' })) { this.guardando = false; return; }
    if (!this.editor.valido(accion) || !this.registroListo || !this.catalogosValidos ||
        JSON.stringify(raw) !== JSON.stringify(this.form.getRawValue())) {
      this.guardando = false;
      this.error = 'El borrador cambió durante la confirmación. Revisa los datos y vuelve a confirmar.';
      return;
    }
    if (fechaExpiracion && Date.parse(fechaExpiracion) <= Date.now()) {
      this.guardando = false;
      this.error = 'La fecha de expiración debe ser futura.';
      return;
    }
    const request = this.editando ? this.service.update(this.id, { fechaExpiracion, detalles }) : this.service.create({ ventaId, fechaExpiracion, detalles });
    this.error = '';
    request.pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.guardando = false)).subscribe({
      next: r => {
        if (!this.editor.valido(accion)) { this.invalidarGuardado(); return; }
        if (r?.success === false) { this.error = r.message || 'No se pudo guardar la reserva.'; return; }
        if (r?.success !== true || !documentoInventarioValido(r.data, this.editando ? this.id : (r.data?.id ?? 0), ['Borrador'])) { this.invalidarGuardado(); return; }
        const item = r.data;
        if ((item.ventaId ?? null) !== ventaId ||
            (item.fechaExpiracion == null ? null : this.instantePersistido(item.fechaExpiracion)) !==
              (fechaExpiracion == null ? null : Date.parse(fechaExpiracion)) ||
            item.detalles.length !== detalles.length ||
            !detalles.every(d => item.detalles.some(linea => linea.productoVarianteId === d.productoVarianteId &&
              linea.almacenId === d.almacenId && (linea.ubicacionAlmacenId ?? null) === (d.ubicacionAlmacenId ?? null) &&
              linea.cantidadReservada === d.cantidad && linea.cantidadConsumida === 0))) {
          this.invalidarGuardado(); return;
        }
        this.guardadoFinalizado = true;
        this.registroListo = false;
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/inventario/reservas', item.id]);
      },
      error: () => this.invalidarGuardado()
    });
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.guardando&&!this.guardadoFinalizado&&this.editando,()=>JSON.stringify([this.id,this.form.getRawValue()]),()=>this.hayCambios());
  }

  async volver(): Promise<void> {
    if (!(!this.guardando) || this.editor.pendiente()) return;
    const borrador = JSON.stringify(this.form.getRawValue()), id = this.id;
    await this.editor.descartar(this.editando ? 'Editar' : 'Crear',
      () => !this.guardando && id === this.id && borrador === JSON.stringify(this.form.getRawValue()),
      () => this.router.navigate(['/inventario/reservas']),()=>this.hayCambios());
  }

  private invalidarGuardado(): void {
    this.guardadoFinalizado = true;
    this.registroListo = false;
    this.error = 'No se pudo verificar el guardado. Cierra este formulario y consulta las reservas antes de volver a guardar.';
  }

  recargar(): void {
    if (this.loading || this.guardando || this.guardadoFinalizado || this.editor.pendiente() || !this.editor.valido(this.editando ? 'Editar' : 'Crear')) return;
    this.cargarExistencias();
  }

  private cargarExistencias(): void {
    this.catalogosValidos = false;
    this.registroListo = false;
    this.existencias = [];
    this.error = '';
    this.loading = true;
    // Never keep a stale physical selection after a failed catalog read.
    this.detalles.clear();
    this.form.reset({ ventaId: null, fechaExpiracion: null });
    this.agregarDetalle();
    this.borradorInicial = JSON.stringify(this.form.getRawValue());
    catalogoPaginadoInventario(page => this.existenciaService.getPaged({ page, pageSize: 200, sortBy: 'productoNombre', sortDirection: 'asc' }).pipe(throwIfEmpty(() => new Error('Catálogo sin respuesta.'))), 200, () => this.editor.valido(this.editando ? 'Editar' : 'Crear'))
      .pipe(takeUntilDestroyed(this.editor.destroyRef), finalize(() => {
        if (!this.catalogosValidos) {
          this.loading = false;
          if (this.editor.valido(this.editando ? 'Editar' : 'Crear') && !this.error) this.error = 'No se pudieron verificar las existencias físicas.';
        }
      })).subscribe({
        next: items => {
          if (!this.editor.valido(this.editando ? 'Editar' : 'Crear')) { this.loading = false; return; }
          if (!catalogoInventarioValido(items, x => Number.isSafeInteger(x.productoVarianteId) && x.productoVarianteId > 0 &&
              Number.isSafeInteger(x.almacenId) && x.almacenId > 0 &&
              (x.ubicacionAlmacenId == null || (Number.isSafeInteger(x.ubicacionAlmacenId) && x.ubicacionAlmacenId > 0)) &&
              Number.isSafeInteger(x.stockDisponible) && x.stockDisponible >= 0) ||
              new Set(items.map(x => [x.productoVarianteId, x.almacenId, x.ubicacionAlmacenId ?? 0].join(':'))).size !== items.length) {
            this.error = 'No se pudieron verificar las existencias físicas.'; this.loading = false; return;
          }
          this.existencias = items;
          this.catalogosValidos = true;
          if (this.editando) this.cargar();
          else { this.registroListo = true; this.loading = false; }
        },
        error: () => { this.error = 'No se pudieron cargar las existencias físicas.'; this.loading = false; }
      });
  }

  private instantePersistido(value: string): number {
    return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + 'Z');
  }

  private toLocalInput(value?: string | null): string | null {
    if (!value) return null;
    const date = new Date(this.instantePersistido(value));
    if (!Number.isFinite(date.getTime())) return null;
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0,16);
  }
}
