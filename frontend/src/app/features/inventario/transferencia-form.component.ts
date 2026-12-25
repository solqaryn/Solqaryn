import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { catalogoInventarioValido, documentoInventarioValido, catalogoPaginadoInventario } from './contexto-listado-inventario';

import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defaultIfEmpty, finalize, forkJoin } from 'rxjs';
import { Almacen } from '../../core/models/almacen.model';
import { ProductoVariante } from '../../core/models/producto.model';
import { TransferenciaInventarioDetalleInput, TransferenciaInventarioFormValue } from '../../core/models/transferencia-inventario.model';
import { UbicacionAlmacen } from '../../core/models/ubicacion-almacen.model';
import { AlmacenService } from '../../services/almacen.service';
import { ProductoService } from '../../services/producto.service';
import { TransferenciaInventarioService } from '../../services/transferencia-inventario.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';

@Component({
  selector: 'app-transferencia-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule],
  template: `
    <div [class.app-dialog-layout]="!!editor.ref">
      @if (editor.ref) { <h2 mat-dialog-title id="transferencia-form-title">{{ editando ? 'Editar transferencia' : 'Nueva transferencia' }}</h2> }
      <div [class.app-dialog-layout__body]="!!editor.ref">
    <section class="page" [class.modal-page]="!!editor.ref" aria-labelledby="transferencia-form-title">
      <header class="header">
        <div>
          <p class="eyebrow">Inventario empresarial</p>
          @if (!editor.ref) { <h1 id="transferencia-form-title">{{ editando ? 'Editar transferencia' : 'Nueva transferencia' }}</h1> }
          <p>Selecciona almacenes, variantes y ubicaciones físicas. El lifecycle se ejecuta desde el detalle.</p>
        </div>
        @if (!editor.ref) { <button mat-icon-button type="button" (click)="volver()" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></button> }
      </header>
    
      @if (loading || catalogLoading) {
        <div class="state" aria-live="polite">
          <mat-spinner diameter="36"></mat-spinner><span>{{ loading ? 'Cargando transferencia…' : 'Cargando catálogos…' }}</span>
        </div>
      }
      @if (!loading && !catalogLoading) {
        <form id="transferencia-form-title-form" class="card" (ngSubmit)="guardar()">
          <div class="grid two">
            <mat-form-field appearance="outline">
              <mat-label>Almacén origen</mat-label>
              <mat-select name="almacenOrigenId" [(ngModel)]="model.almacenOrigenId" (selectionChange)="onAlmacenOrigenChange()" required>
                @for (almacen of almacenes; track almacen) {
                  <mat-option [value]="almacen.id">{{ etiquetaAlmacen(almacen) }}</mat-option>
                }
              </mat-select>
              <mat-hint>Origen físico del stock.</mat-hint>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Almacén destino</mat-label>
              <mat-select name="almacenDestinoId" [(ngModel)]="model.almacenDestinoId" (selectionChange)="onAlmacenDestinoChange()" required>
                @for (almacen of almacenes; track almacen) {
                  <mat-option [value]="almacen.id" [disabled]="almacen.id === model.almacenOrigenId">{{ etiquetaAlmacen(almacen) }}</mat-option>
                }
              </mat-select>
              <mat-hint>Debe ser diferente del origen.</mat-hint>
            </mat-form-field>
          </div>
          <mat-form-field appearance="outline" class="full">
            <mat-label>Observaciones</mat-label>
            <textarea matInput rows="3" name="observaciones" [(ngModel)]="model.observaciones" maxlength="1000"></textarea>
          </mat-form-field>
          <div class="details-header">
            <div><h2>Detalle solicitado</h2><p>Una línea por variante y contexto físico.</p></div>
            <button mat-icon-button type="button" (click)="agregarDetalle()" aria-label="Agregar línea" title="Agregar línea" matTooltip="Agregar línea"><mat-icon aria-hidden="true">add</mat-icon></button>
          </div>
          @for (detalle of model.detalles; track trackByIndex(i, detalle); let i = $index) {
            <div class="detail">
              <div class="grid detail-grid">
                <mat-form-field appearance="outline">
                  <mat-label>Variante</mat-label>
                  <mat-select [name]="'variante-' + i" [(ngModel)]="detalle.productoVarianteId" required>
                    @for (variante of variantes; track variante) {
                      <mat-option [value]="variante.id">{{ etiquetaVariante(variante) }}</mat-option>
                    }
                  </mat-select>
                  <mat-hint>SKU y atributos de la variante operativa.</mat-hint>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Ubicación origen</mat-label>
                  <mat-select [name]="'ubicacion-origen-' + i" [(ngModel)]="detalle.ubicacionOrigenId" [disabled]="!model.almacenOrigenId">
                    <mat-option [value]="null">Sin ubicación específica</mat-option>
                    @for (ubicacion of ubicacionesOrigen; track ubicacion) {
                      <mat-option [value]="ubicacion.id">{{ etiquetaUbicacion(ubicacion) }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Ubicación destino</mat-label>
                  <mat-select [name]="'ubicacion-destino-' + i" [(ngModel)]="detalle.ubicacionDestinoId" [disabled]="!model.almacenDestinoId">
                    <mat-option [value]="null">Sin ubicación específica</mat-option>
                    @for (ubicacion of ubicacionesDestino; track ubicacion) {
                      <mat-option [value]="ubicacion.id">{{ etiquetaUbicacion(ubicacion) }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline"><mat-label>Cantidad</mat-label><input matInput type="number" min="1" step="1" [name]="'cantidad-' + i" [(ngModel)]="detalle.cantidadSolicitada" required /></mat-form-field>
                <button mat-icon-button type="button" aria-label="Eliminar línea" (click)="quitarDetalle(i)" [disabled]="model.detalles.length === 1"><mat-icon>delete</mat-icon></button>
              </div>
            </div>
          }
          @if (error) {
            <div class="error" role="alert">{{ error }}</div>
          }
          @if (!editor.ref) { <div class="actions">
            <button mat-icon-button type="button" (click)="volver()" [disabled]="saving || editor.pendiente()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
            <button mat-icon-button color="primary" type="submit" [disabled]="!registroListo || saving || !catalogosValidos || almacenes.length < 2 || variantes.length === 0" [attr.aria-label]="editando ? 'Guardar cambios' : 'Crear transferencia'" [title]="editando ? 'Guardar cambios' : 'Crear transferencia'" [matTooltip]="editando ? 'Guardar cambios' : 'Crear transferencia'">@if (saving) {
                <mat-spinner diameter="20"></mat-spinner>
              }
              @if (!saving) { <mat-icon aria-hidden="true">save</mat-icon> }</button>
          </div> }
        </form>
      }
    </section>
    
      </div>
      @if (editor.ref) { <mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="volver()" [disabled]="saving || editor.pendiente()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button><button mat-icon-button color="primary" type="submit" form="transferencia-form-title-form" [disabled]="saving || loading || catalogLoading || !registroListo || !catalogosValidos || almacenes.length < 2 || variantes.length === 0" [attr.aria-label]="editando ? 'Guardar cambios' : 'Crear transferencia'" [title]="editando ? 'Guardar cambios' : 'Crear transferencia'" [matTooltip]="editando ? 'Guardar cambios' : 'Crear transferencia'"><mat-icon aria-hidden="true">save</mat-icon></button></mat-dialog-actions> }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.modal-page{padding:0;min-width:0}
    .page{padding:24px;display:grid;gap:20px}.header{display:flex;justify-content:space-between;gap:16px}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:12px;font-weight:700;margin:0}.header h1{margin:4px 0}.header p,.details-header p{margin:0;color:var(--text-secondary,#667085)}.card{display:grid;gap:18px;padding:20px;border:1px solid rgba(0,0,0,.12);border-radius:14px}.grid{display:grid;gap:12px}.two{grid-template-columns:1fr 1fr}.detail-grid{grid-template-columns:minmax(260px,1.5fr) minmax(190px,1fr) minmax(190px,1fr) minmax(120px,.6fr) auto;align-items:start}.full{width:100%}.details-header{display:flex;justify-content:space-between;align-items:center;gap:16px}.details-header h2{margin:0}.detail{padding:14px;border:1px solid rgba(0,0,0,.08);border-radius:10px}.actions{display:flex;justify-content:flex-end;gap:10px}.error{color:#b42318}.state{min-height:160px;display:flex;justify-content:center;align-items:center;gap:12px}@media(max-width:1050px){.detail-grid{grid-template-columns:1fr 1fr}.two{grid-template-columns:1fr}}@media(max-width:600px){.page{padding:16px}.header,.details-header{flex-direction:column;align-items:stretch}.detail-grid{grid-template-columns:1fr}}
  `]
})
export class TransferenciaFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('MovimientosInventario');
  registroListo = false;
  catalogosValidos = false;
  readonly id: number;
  private readonly identificadorPresente: boolean;
  almacenes: Almacen[] = [];
  ubicaciones: UbicacionAlmacen[] = [];
  variantes: ProductoVariante[] = [];
  loading = false;
  catalogLoading = true;
  saving = false;
  error = '';
  model: TransferenciaInventarioFormValue = this.nuevoModelo();
  private borradorInicial = JSON.stringify(this.model);
  hayCambios(): boolean { return this.borradorInicial !== JSON.stringify(this.model); }

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly service: TransferenciaInventarioService,
    private readonly almacenService: AlmacenService,
    private readonly ubicacionService: UbicacionAlmacenService,
    private readonly productoService: ProductoService
  ) {
    const raw = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    this.identificadorPresente = raw != null;
    this.id = raw == null ? 0 : Number(raw);
  }

  get editando(): boolean { return this.id > 0; }
  get ubicacionesOrigen(): UbicacionAlmacen[] { return this.ubicaciones.filter(item => item.almacenId === this.model.almacenOrigenId); }
  get ubicacionesDestino(): UbicacionAlmacen[] { return this.ubicaciones.filter(item => item.almacenId === this.model.almacenDestinoId); }

  ngOnInit(): void {
    if (this.identificadorPresente && (!Number.isSafeInteger(this.id) || this.id <= 0)) {
      this.error = 'Identificador de transferencia inválido.'; this.catalogLoading = false; return;
    }
    if (!this.editor.valido(this.editando ? 'Editar' : 'Crear')) { this.error = 'No tiene permiso para este registro.'; this.catalogLoading = false; return; }
    this.registroListo = !this.editando;
    this.cargarCatalogos();
    if (this.editando) this.cargarTransferencia();
  }

  async guardar(): Promise<void> {
    if(this.editando&&!this.hayCambios())return;
    const accion = this.editando ? 'Editar' : 'Crear';
    if (this.saving || this.loading || this.catalogLoading || !this.catalogosValidos || !this.registroListo || !this.editor.valido(accion)) return;
    this.error = '';
    if (!this.esValido()) return;
    const value: TransferenciaInventarioFormValue = { ...this.model, detalles: this.model.detalles.map(d => ({ ...d })) };
    this.saving = true;
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar guardado', mensaje: '¿Guardar el borrador de transferencia?', confirmarTexto: 'Guardar' })) { this.saving = false; return; }
    if (!this.editor.valido(accion) || !this.registroListo || !this.catalogosValidos ||
        JSON.stringify(this.model) !== JSON.stringify(value)) {
      this.saving = false;
      this.error = 'El borrador cambió durante la confirmación. Revisa los datos y vuelve a confirmar.';
      return;
    }
    if (!this.esValido()) { this.saving = false; return; }
    const operation = this.editando ? this.service.update(this.id, value) : this.service.create(value);
    operation.pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.saving = false)).subscribe({
      next: response => {
        if (!this.editor.valido(accion)) { this.invalidarGuardado(); return; }
        if (response?.success === false) { this.error = response.message || 'No se pudo guardar la transferencia.'; return; }
        if (response?.success !== true || !documentoInventarioValido(response.data, this.editando ? this.id : (response.data?.id ?? 0), ['Borrador'])) { this.invalidarGuardado(); return; }
        const guardada = response.data;
        if (guardada.almacenOrigenId !== value.almacenOrigenId || guardada.almacenDestinoId !== value.almacenDestinoId ||
            (guardada.observaciones ?? '') !== (value.observaciones ?? '').trim() ||
            guardada.detalles.length !== value.detalles.length ||
            !value.detalles.every(d => guardada.detalles.some(r => r.productoVarianteId === d.productoVarianteId &&
              (r.ubicacionOrigenId ?? null) === (d.ubicacionOrigenId ?? null) &&
              (r.ubicacionDestinoId ?? null) === (d.ubicacionDestinoId ?? null) &&
              r.cantidadSolicitada === d.cantidadSolicitada))) {
          this.invalidarGuardado(); return;
        }
        this.registroListo = false;
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/inventario/transferencias', guardada.id]);
      },
      error: () => this.invalidarGuardado()
    });
  }

  onAlmacenOrigenChange(): void {
    for (const detalle of this.model.detalles) detalle.ubicacionOrigenId = null;
    if (this.model.almacenDestinoId === this.model.almacenOrigenId) {
      this.model.almacenDestinoId = 0;
      for (const detalle of this.model.detalles) detalle.ubicacionDestinoId = null;
    }
  }

  onAlmacenDestinoChange(): void {
    for (const detalle of this.model.detalles) detalle.ubicacionDestinoId = null;
  }

  agregarDetalle(): void { this.model.detalles.push(this.nuevoDetalle()); }
  quitarDetalle(index: number): void { if (this.model.detalles.length > 1) this.model.detalles.splice(index, 1); }
  trackByIndex(index: number, _detalle?: TransferenciaInventarioDetalleInput): number { return index; }
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving&&this.editando,()=>JSON.stringify([this.id,this.model]),()=>this.hayCambios());
  }

  async volver(): Promise<void> {
    if (!(!this.saving) || this.editor.pendiente()) return;
    const borrador = JSON.stringify(this.model), id = this.id;
    await this.editor.descartar(this.editando ? 'Editar' : 'Crear',
      () => !this.saving && id === this.id && borrador === JSON.stringify(this.model),
      () => this.router.navigate(['/inventario/transferencias']),()=>this.hayCambios());
  }
  etiquetaAlmacen(almacen: Almacen): string { return `${almacen.codigo} — ${almacen.nombre} · ${almacen.sucursalNombre}`; }
  etiquetaUbicacion(ubicacion: UbicacionAlmacen): string { return `${ubicacion.codigo} — ${ubicacion.nombre}`; }
  etiquetaVariante(variante: ProductoVariante): string {
    const atributos = [variante.productoNombre, variante.marcaNombre, variante.modeloNombre, variante.colorNombre, variante.tallaNombre].filter(Boolean).join(' · ');
    return `${atributos || variante.productoNombre} — SKU ${variante.sku || variante.id}`;
  }

  private invalidarGuardado(): void {
    this.registroListo = false;
    this.error = 'No se pudo verificar el guardado. Cierra este formulario y consulta las transferencias antes de volver a guardar.';
  }

  private cargarCatalogos(): void {
    this.catalogLoading = true;
    this.catalogosValidos = false;
    this.almacenes = [];
    this.ubicaciones = [];
    this.variantes = [];
    forkJoin({
      almacenes: this.almacenService.getActivos(),
      ubicaciones: this.ubicacionService.getActivas(),
      productos: catalogoPaginadoInventario(page => this.productoService.getPaged({ page, pageSize: 200, activo: true, sortBy: 'Nombre', sortDirection: 'asc' }), 200, () => this.editor.valido(this.editando ? 'Editar' : 'Crear'))
    }).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.catalogLoading = false)).subscribe({
      next: result => {
        if (!this.editor.valido(this.editando ? 'Editar' : 'Crear')) return;
        if (result?.almacenes?.success !== true || !catalogoInventarioValido(result.almacenes.data, a => typeof a.codigo === 'string' && typeof a.nombre === 'string') ||
            result.ubicaciones?.success !== true || !catalogoInventarioValido(result.ubicaciones.data, u => Number.isSafeInteger(u.almacenId) && u.almacenId > 0) ||
            !catalogoInventarioValido(result.productos, p => catalogoInventarioValido(p.variantes, v => v.productoId === p.id && typeof v.activo === 'boolean'))) {
          this.error = 'No se pudieron verificar los catálogos necesarios para la transferencia.'; return;
        }
        const variantes = result.productos.flatMap(p => p.variantes.filter(v => v.activo && !v.eliminado));
        if (!catalogoInventarioValido(variantes, v => Number.isSafeInteger(v.productoId) && v.productoId > 0)) {
          this.error = 'El catálogo de variantes no es coherente.'; return;
        }
        this.almacenes = result.almacenes.data;
        this.ubicaciones = result.ubicaciones.data;
        this.variantes = variantes;
        this.catalogosValidos = true;
        if (this.almacenes.length < 2) this.error = 'Se requieren al menos dos almacenes activos para crear una transferencia.';
        else if (this.variantes.length === 0) this.error = 'No hay variantes activas disponibles para transferir.';
      },
      error: () => this.error = 'No se pudieron cargar los catálogos necesarios para la transferencia.'
    });
  }

  private cargarTransferencia(): void {
    this.loading = true;
    this.service.getById(this.id).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.loading = false)).subscribe({
      next: response => {
        if (!this.editor.valido('Editar')) return;
        if (response?.success !== true || !documentoInventarioValido(response.data, this.id, ['Borrador'])) { this.error = 'No se pudo verificar el borrador de transferencia solicitado.'; return; }
        this.registroListo = true;
        this.model = {
          almacenOrigenId: response.data.almacenOrigenId,
          almacenDestinoId: response.data.almacenDestinoId,
          observaciones: response.data.observaciones,
          detalles: response.data.detalles.map(item => ({
            productoVarianteId: item.productoVarianteId,
            ubicacionOrigenId: item.ubicacionOrigenId ?? null,
            ubicacionDestinoId: item.ubicacionDestinoId ?? null,
            cantidadSolicitada: item.cantidadSolicitada
          }))
        };
        this.borradorInicial = JSON.stringify(this.model);
      },
      error: () => this.error = 'No se pudo cargar la transferencia.'
    });
  }

  private esValido(): boolean {
    if (this.model.almacenOrigenId <= 0 || this.model.almacenDestinoId <= 0) { this.error = 'Debes indicar almacenes válidos.'; return false; }
    if (this.model.almacenOrigenId === this.model.almacenDestinoId) { this.error = 'El almacén de origen y destino deben ser diferentes.'; return false; }
    if (!this.almacenes.some(item => item.id === this.model.almacenOrigenId) || !this.almacenes.some(item => item.id === this.model.almacenDestinoId)) { this.error = 'Los almacenes deben estar activos.'; return false; }
    if (!this.model.detalles.length || this.model.detalles.some(item => !Number.isSafeInteger(item.productoVarianteId) || !this.variantes.some(v => v.id === item.productoVarianteId) || !Number.isSafeInteger(item.cantidadSolicitada) || item.cantidadSolicitada <= 0 || item.cantidadSolicitada > 2147483647)) { this.error = 'Cada línea debe tener variante y cantidad entera positiva válida.'; return false; }
    const claves = this.model.detalles.map(d => JSON.stringify([d.productoVarianteId, d.ubicacionOrigenId ?? null, d.ubicacionDestinoId ?? null]));
    if (new Set(claves).size !== claves.length) { this.error = 'No puede repetirse la misma variante y par de ubicaciones dentro de la transferencia.'; return false; }
    if ((this.model.observaciones ?? '').length > 1000) { this.error = 'Las observaciones no pueden superar 1000 caracteres.'; return false; }
    if (this.model.detalles.some(item => item.ubicacionOrigenId != null && !this.ubicacionesOrigen.some(u => u.id === item.ubicacionOrigenId))) { this.error = 'Una ubicación de origen no pertenece al almacén origen.'; return false; }
    if (this.model.detalles.some(item => item.ubicacionDestinoId != null && !this.ubicacionesDestino.some(u => u.id === item.ubicacionDestinoId))) { this.error = 'Una ubicación de destino no pertenece al almacén destino.'; return false; }
    return true;
  }

  private nuevoModelo(): TransferenciaInventarioFormValue {
    return { almacenOrigenId: 0, almacenDestinoId: 0, observaciones: '', detalles: [this.nuevoDetalle()] };
  }

  private nuevoDetalle(): TransferenciaInventarioDetalleInput {
    return { productoVarianteId: 0, ubicacionOrigenId: null, ubicacionDestinoId: null, cantidadSolicitada: 1 };
  }
}
