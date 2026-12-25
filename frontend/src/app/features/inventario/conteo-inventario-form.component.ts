import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { catalogoInventarioValido, documentoInventarioValido } from './contexto-listado-inventario';

import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defaultIfEmpty, finalize, forkJoin, type Subscription } from 'rxjs';
import { Almacen } from '../../core/models/almacen.model';
import { Categoria } from '../../core/models/categoria.model';
import { ConteoInventarioFormValue, TipoConteoInventario, EstadoConteoInventario } from '../../core/models/conteo-inventario.model';
import { UbicacionAlmacen } from '../../core/models/ubicacion-almacen.model';
import { AlmacenService } from '../../services/almacen.service';
import { CategoriaService } from '../../services/categoria.service';
import { ConteoInventarioService } from '../../services/conteo-inventario.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';

@Component({
  selector: 'app-conteo-inventario-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule, FormsModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule],
  template: `
    <div [class.app-dialog-layout]="!!editor.ref">
      @if (editor.ref) { <h2 mat-dialog-title id="conteo-form-title">{{ id ? 'Editar borrador' : 'Nuevo conteo' }}</h2> }
      <div [class.app-dialog-layout__body]="!!editor.ref">
    <section class="page" [class.modal-page]="!!editor.ref" aria-labelledby="conteo-form-title">
      <header>@if (!editor.ref) { <button mat-icon-button type="button" aria-label="Volver" (click)="volver()"><mat-icon>arrow_back</mat-icon></button> }<div><p class="eyebrow">Conteos físicos</p>@if (!editor.ref) { <h1 id="conteo-form-title">{{ id ? 'Editar borrador' : 'Nuevo conteo' }}</h1> }<p>Define el alcance físico antes de iniciar el conteo.</p></div></header>
      <form id="conteo-form-title-form" #form="ngForm" (ngSubmit)="guardar()" class="card" novalidate>
        <div class="grid">
          <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Tipo</mat-label><mat-select required name="tipo" [(ngModel)]="model.tipo" (selectionChange)="sincronizarTipo()">@for (item of tipos; track item) {
          <mat-option [value]="item.value">{{ item.label }}</mat-option>
        }</mat-select></mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Almacén</mat-label><mat-select required name="almacenId" [(ngModel)]="model.almacenId" (selectionChange)="onAlmacenChange()">@for (almacen of almacenes; track almacen) {
        <mat-option [value]="almacen.id">{{ almacen.codigo }} · {{ almacen.nombre }}</mat-option>
      }</mat-select>@if (!almacenes.length && !cargandoCatalogos) {
      <mat-hint>No hay almacenes activos disponibles.</mat-hint>
    }</mat-form-field>
    @if (requiereUbicacion) {
      <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Ubicación</mat-label><mat-select required name="ubicacionAlmacenId" [(ngModel)]="model.ubicacionAlmacenId" [disabled]="!model.almacenId || cargandoUbicaciones">@for (ubicacion of ubicaciones; track ubicacion) {
      <mat-option [value]="ubicacion.id">{{ ubicacion.codigo }} · {{ ubicacion.nombre }}</mat-option>
    }</mat-select>@if (model.almacenId && !ubicaciones.length && !cargandoUbicaciones) {
    <mat-hint>El almacén no tiene ubicaciones activas.</mat-hint>
    }</mat-form-field>
    }
    @if (requiereCategoria) {
      <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Categoría</mat-label><mat-select required name="categoriaId" [(ngModel)]="model.categoriaId">@for (categoria of categorias; track categoria) {
      <mat-option [value]="categoria.id">{{ categoria.nombre }}</mat-option>
    }</mat-select>@if (!categorias.length && !cargandoCatalogos) {
    <mat-hint>No hay categorías activas disponibles.</mat-hint>
    }</mat-form-field>
    }
    </div>
    <mat-checkbox name="esCiego" [(ngModel)]="model.esCiego">Ocultar stock esperado durante la captura (conteo ciego)</mat-checkbox>
    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full"><mat-label>Variantes específicas</mat-label><input matInput name="variantes" [(ngModel)]="variantesTexto" placeholder="Ej. 101, 102, 103" /><mat-hint>Opcional para alcances automáticos; si se especifican, usa IDs separados por coma.</mat-hint></mat-form-field>
    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full"><mat-label>Observaciones</mat-label><textarea matInput rows="4" name="observaciones" [(ngModel)]="model.observaciones"></textarea></mat-form-field>
    @if (error) {
      <div class="error" role="alert">{{ error }}</div>
    }
    @if (!editor.ref) { <div class="actions"><button mat-icon-button type="button" [disabled]="saving || editor.pendiente()" (click)="volver()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button><button mat-icon-button color="primary" type="submit" [disabled]="!registroListo || saving || cargandoCatalogos || cargandoUbicaciones || !catalogosValidos || form.invalid" [attr.aria-label]="id ? 'Guardar cambios' : 'Crear conteo'" [title]="id ? 'Guardar cambios' : 'Crear conteo'" [matTooltip]="id ? 'Guardar cambios' : 'Crear conteo'">@if (saving) {
    <mat-spinner diameter="20"></mat-spinner>
    }@if (!saving) { <mat-icon aria-hidden="true">save</mat-icon> }</button></div> }
    </form>
    </section>
    
      </div>
      @if (editor.ref) { <mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="volver()" [disabled]="saving || editor.pendiente()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button><button mat-icon-button color="primary" type="submit" form="conteo-form-title-form" [disabled]="saving || cargandoCatalogos || cargandoUbicaciones || !catalogosValidos || !registroListo || form.invalid" [attr.aria-label]="id ? 'Guardar cambios' : 'Crear conteo'" [title]="id ? 'Guardar cambios' : 'Crear conteo'" [matTooltip]="id ? 'Guardar cambios' : 'Crear conteo'"><mat-icon aria-hidden="true">save</mat-icon></button></mat-dialog-actions> }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.modal-page{padding:0;min-width:0}
    .page{max-width:980px;min-width:0;margin:0 auto;padding:24px;display:grid;grid-template-columns:minmax(0,1fr);gap:20px}header{display:flex;align-items:flex-start;gap:12px}header h1{margin:0}header p{margin:5px 0;color:#667085}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:.72rem;font-weight:700;color:var(--primary,#3f51b5)!important}.card{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:18px;padding:24px;border:1px solid #e4e7ec;border-radius:14px;background:var(--surface,#fff)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.full{width:100%;min-width:0}.grid mat-form-field{min-width:0}.actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}.error{padding:12px;border-radius:8px;background:#fef3f2;color:#b42318}@media(max-width:640px){.page{padding:16px}.grid{grid-template-columns:1fr}.card{padding:16px}}
  `]
})
export class ConteoInventarioFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('MovimientosInventario');
  registroListo = false;
  catalogosValidos = false;
  readonly tipos = [
    { value: TipoConteoInventario.General, label: 'General' },
    { value: TipoConteoInventario.Ciclico, label: 'Cíclico' },
    { value: TipoConteoInventario.PorUbicacion, label: 'Por ubicación' },
    { value: TipoConteoInventario.PorCategoria, label: 'Por categoría' },
    { value: TipoConteoInventario.Ciego, label: 'Ciego' }
  ];
  id: number | null = null;
  private consultaUbicaciones?: Subscription;
  private ubicacionesValidas = false;
  saving = false;
  cargandoCatalogos = true;
  cargandoUbicaciones = false;
  error = '';
  variantesTexto = '';
  almacenes: Almacen[] = [];
  ubicaciones: UbicacionAlmacen[] = [];
  categorias: Categoria[] = [];
  model: ConteoInventarioFormValue = { tipo: TipoConteoInventario.General, almacenId: 0, esCiego: false, productoVarianteIds: [], observaciones: '' };

  private borradorInicial = this.firmaBorrador();
  private firmaBorrador(): string { return JSON.stringify([this.model,this.variantesTexto]); }
  hayCambios(): boolean { return this.borradorInicial !== this.firmaBorrador(); }

  constructor(
    private readonly service: ConteoInventarioService,
    private readonly almacenesService: AlmacenService,
    private readonly ubicacionesService: UbicacionAlmacenService,
    private readonly categoriasService: CategoriaService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    const raw = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    const value = Number(raw);
    if (raw != null && (!Number.isSafeInteger(value) || value <= 0)) {
      this.error = 'Identificador de conteo inválido.'; this.cargandoCatalogos = false; return;
    }
    this.id = raw == null ? null : value;
    if (!this.editor.valido(this.id ? 'Editar' : 'Crear')) { this.error = 'No tiene permiso para este registro.'; this.cargandoCatalogos = false; return; }
    this.registroListo = !this.id;
    this.cargarCatalogos();
    if (!this.id) return;
    this.service.getById(this.id).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef)).subscribe({ next: response => {
      if (!this.editor.valido('Editar')) return;
      if (response?.success !== true || !documentoInventarioValido(response.data, value, [EstadoConteoInventario.Borrador]) ||
          response.data.detalles.some(d => d.conteoInventarioId !== value)) { this.error = 'No se pudo verificar el borrador de conteo solicitado.'; return; }
      const item = response.data;
      this.registroListo = true;
      this.model = { tipo: item.tipo, almacenId: item.almacenId, ubicacionAlmacenId: item.ubicacionAlmacenId, categoriaId: item.categoriaId, esCiego: item.esCiego, observaciones: item.observaciones, productoVarianteIds: item.detalles.map(x => x.productoVarianteId) };
      this.variantesTexto = this.model.productoVarianteIds.join(', ');
      this.borradorInicial = this.firmaBorrador();
      this.cargarUbicaciones(false);
    }, error: () => this.error = 'No se pudo cargar el conteo.' });
  }

  get requiereUbicacion(): boolean { return this.model.tipo === TipoConteoInventario.PorUbicacion; }
  get requiereCategoria(): boolean { return this.model.tipo === TipoConteoInventario.PorCategoria; }

  sincronizarTipo(): void {
    this.model.esCiego = this.model.tipo === TipoConteoInventario.Ciego || this.model.esCiego;
    if (!this.requiereUbicacion) this.model.ubicacionAlmacenId = null;
    if (!this.requiereCategoria) this.model.categoriaId = null;
  }

  onAlmacenChange(): void {
    this.model.ubicacionAlmacenId = null;
    this.cargarUbicaciones(true);
  }

  async guardar(): Promise<void> {
    if(this.id&&!this.hayCambios())return;
    const accion = this.id ? 'Editar' : 'Crear';
    if (this.saving || this.cargandoCatalogos || this.cargandoUbicaciones || !this.catalogosValidos || !this.registroListo || !this.editor.valido(accion)) return;
    this.error = '';
    if (!this.tipos.some(t => t.value === this.model.tipo) || !this.almacenes.some(a => a.id === this.model.almacenId)) { this.error = 'Selecciona un tipo y un almacén válidos.'; return; }
    if ((this.requiereUbicacion || this.model.ubicacionAlmacenId != null) &&
        (!this.ubicacionesValidas || !this.ubicaciones.some(u => u.id === this.model.ubicacionAlmacenId && u.almacenId === this.model.almacenId))) { this.error = 'Selecciona una ubicación válida del almacén.'; return; }
    if ((this.requiereCategoria || this.model.categoriaId != null) && !this.categorias.some(c => c.id === this.model.categoriaId)) { this.error = 'Selecciona una categoría válida para el conteo por categoría.'; return; }
    const tokens = this.variantesTexto.split(',').map(x => x.trim()).filter(Boolean);
    const ids = tokens.filter(x => /^[1-9]\d*$/.test(x)).map(x => Number(x)).filter(x => Number.isSafeInteger(x) && x > 0 && x <= 2147483647);
    if (tokens.length !== ids.length) { this.error = 'Las variantes deben ser IDs numéricos positivos separados por coma.'; return; }
    const value: ConteoInventarioFormValue = { ...this.model, productoVarianteIds: [...new Set(ids)] };
    const captura = JSON.stringify([this.model, this.variantesTexto]);
    this.saving = true;
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar guardado', mensaje: '¿Guardar el borrador de conteo?', confirmarTexto: 'Guardar' })) { this.saving = false; return; }
    if (!this.editor.valido(accion) || !this.registroListo || !this.catalogosValidos || this.cargandoUbicaciones ||
        captura !== JSON.stringify([this.model, this.variantesTexto])) {
      this.saving = false;
      this.error = 'El borrador cambió durante la confirmación. Revisa los datos y vuelve a confirmar.';
      return;
    }
    const request = this.id ? this.service.update(this.id, value) : this.service.create(value);
    request.pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.saving = false)).subscribe({
      next: response => {
        if (!this.editor.valido(accion)) { this.invalidarGuardado(); return; }
        if (response?.success === false) { this.error = response.message || 'No se pudo guardar el conteo.'; return; }
        if (response?.success !== true || !documentoInventarioValido(response.data, this.id ?? response.data?.id ?? 0, [EstadoConteoInventario.Borrador]) ||
            response.data.detalles.some(d => d.conteoInventarioId !== response.data.id)) { this.invalidarGuardado(); return; }
        const item = response.data;
        const variantes = new Set(item.detalles.map(d => d.productoVarianteId));
        if (item.tipo !== value.tipo || item.almacenId !== value.almacenId ||
            (item.ubicacionAlmacenId ?? null) !== (value.ubicacionAlmacenId ?? null) ||
            (item.categoriaId ?? null) !== (value.categoriaId ?? null) ||
            item.esCiego !== (value.esCiego || value.tipo === TipoConteoInventario.Ciego) ||
            (item.observaciones ?? '') !== (value.observaciones ?? '').trim() ||
            !item.detalles.length || item.cantidadLineas !== item.detalles.length ||
            item.detalles.some(d => d.almacenId !== value.almacenId ||
              (value.ubicacionAlmacenId != null && d.ubicacionAlmacenId !== value.ubicacionAlmacenId) ||
              !Number.isSafeInteger(d.productoVarianteId) || d.productoVarianteId <= 0) ||
            (value.productoVarianteIds.length > 0 &&
              (variantes.size !== value.productoVarianteIds.length || value.productoVarianteIds.some(id => !variantes.has(id))))) {
          this.invalidarGuardado(); return;
        }
        this.registroListo = false;
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/inventario/conteos', item.id]);
      },
      error: () => this.invalidarGuardado()
    });
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving&&this.id!==null,()=>JSON.stringify([this.id,this.firmaBorrador()]),()=>this.hayCambios());
  }

  async volver(): Promise<void> {
    if (!(!this.saving) || this.editor.pendiente()) return;
    const borrador = this.firmaBorrador(), id = this.id;
    await this.editor.descartar(!!this.id ? 'Editar' : 'Crear',
      () => !this.saving && id === this.id && borrador === this.firmaBorrador(),
      () => this.router.navigate(['/inventario/conteos']),()=>this.hayCambios());
  }

  private invalidarGuardado(): void {
    this.registroListo = false;
    this.error = 'No se pudo verificar el guardado. Cierra este formulario y consulta los conteos antes de volver a guardar.';
  }

  private cargarCatalogos(): void {
    this.cargandoCatalogos = true;
    this.catalogosValidos = false;
    this.almacenes = [];
    this.categorias = [];
    forkJoin({ almacenes: this.almacenesService.getActivos(), categorias: this.categoriasService.getActivas() })
      .pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.cargandoCatalogos = false)).subscribe({
        next: resultado => {
          if (!this.editor.valido(this.id ? 'Editar' : 'Crear')) return;
          const almacenes = resultado?.almacenes;
          const categorias = resultado?.categorias;
          if (almacenes?.success !== true || !catalogoInventarioValido(almacenes.data, a => typeof a.nombre === 'string' && typeof a.codigo === 'string') ||
              categorias?.success !== true || !catalogoInventarioValido(categorias.data, c => typeof c.nombre === 'string')) {
            this.error = 'No se pudieron verificar los catálogos del conteo.'; return;
          }
          this.almacenes = almacenes.data;
          this.categorias = categorias.data;
          this.catalogosValidos = true;
        },
        error: () => this.error = 'No se pudieron cargar los catálogos del conteo.'
      });
  }

  private cargarUbicaciones(limpiarSiFalla: boolean): void {
    this.consultaUbicaciones?.unsubscribe();
    this.ubicaciones = [];
    this.ubicacionesValidas = false;
    const almacenId = this.model.almacenId;
    if (!this.editor.valido(this.id ? 'Editar' : 'Crear') || !Number.isSafeInteger(almacenId) || almacenId <= 0) return;
    this.cargandoUbicaciones = true;
    this.consultaUbicaciones = this.ubicacionesService.getActivas(almacenId).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.cargandoUbicaciones = false)).subscribe({
      next: response => {
        if (!this.editor.valido(this.id ? 'Editar' : 'Crear') || almacenId !== this.model.almacenId) return;
        if (response?.success !== true || !catalogoInventarioValido(response.data, u => u.almacenId === almacenId)) {
          if (limpiarSiFalla) this.model.ubicacionAlmacenId = null;
          this.error = 'No se pudieron verificar las ubicaciones del almacén.'; return;
        }
        this.ubicaciones = response.data;
        this.ubicacionesValidas = true;
        if (this.model.ubicacionAlmacenId && !this.ubicaciones.some(x => x.id === this.model.ubicacionAlmacenId)) this.model.ubicacionAlmacenId = null;
      },
      error: () => {
        if (!this.editor.valido(this.id ? 'Editar' : 'Crear') || almacenId !== this.model.almacenId) return;
        if (limpiarSiFalla) this.model.ubicacionAlmacenId = null;
        this.error = 'No se pudieron cargar las ubicaciones del almacén.';
      }
    });
  }
}
