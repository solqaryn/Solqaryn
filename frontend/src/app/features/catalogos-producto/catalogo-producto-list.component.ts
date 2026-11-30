import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';

import { Component, OnInit, OnDestroy, DestroyRef, inject, signal, ChangeDetectionStrategy, TemplateRef, ViewChild, computed, effect } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { firstValueFrom, Subscription } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { CatalogoProducto, TipoCatalogoProducto } from '../../core/models/catalogo-producto.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { TenantContextoVerificado } from '../../core/auth/tenant-context.service';

@Component({
  selector: 'app-catalogo-producto-list',
  standalone: true,
  imports: [ConsultaRegistroDirective,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule, FeedbackStateComponent,
    MatSelectModule,
    MatSlideToggleModule, MatDialogModule
],
  templateUrl: './catalogo-producto-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './catalogo-producto-list.component.scss'
})
export class CatalogoProductoListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(CatalogoProductoService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog, { optional: true });
  @ViewChild('formularioModal') private formularioModal?: TemplateRef<unknown>;
  private editorRef?: MatDialogRef<unknown>;
  private contextoEditor: TenantContextoVerificado | null = null;
  readonly cambiandoEstado = signal(false);

  private abrirFormulario(): void {
    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, this.editandoId() ? 'Editar' : 'Crear')) return;
    this.contextoEditor = contexto;
    this.mostrandoFormulario.set(true);
    if (!this.formularioModal || !this.dialog) return;
    const ref = this.dialog.open(this.formularioModal, modalInstitucional('m', { ariaLabel: this.editandoId() ? 'Editar registro' : 'Crear registro' }));
    this.editorRef = ref;
    ref.afterClosed().subscribe(() => {
      if (this.editorRef !== ref) return;
      this.editorRef = undefined;
      this.mostrandoFormulario.set(false);
      this.editandoId.set(null);
    });
  }

  readonly tipo = this.route.snapshot.data['tipo'] as TipoCatalogoProducto;
  readonly modulo = this.route.snapshot.data['modulo'] as string;
  private readonly acciones = crearAccionesInstitucionales(this.modulo);
  readonly titulo = this.route.snapshot.data['titulo'] as string;
  readonly singular = this.route.snapshot.data['singular'] as string;
  readonly icono = this.route.snapshot.data['icono'] as string;

  readonly elementos = signal<CatalogoProducto[]>([]);
  readonly marcas = signal<CatalogoProducto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  private consultaMarcas?: Subscription;
  readonly marcasLoading = signal(false);
  readonly marcasError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly mostrandoFormulario = signal(false);
  readonly editandoId = signal<number | null>(null);
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly elementosVisibles = computed(() => this.elementos().filter(item => this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos')));

  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); this.cargar(); }

  readonly puedeCrear = signal(false);
  readonly puedeEditar = signal(false);
  readonly puedeActivar = signal(false);
  readonly puedeDesactivar = signal(false);
  readonly puedeEliminar = signal(false);

  readonly nombreMinLength = this.tipo === 'Talla' ? 1 : 2;

  readonly form = this.fb.group({
    nombre: ['', [
      Validators.required,
      Validators.minLength(this.nombreMinLength),
      Validators.maxLength(120),
      ...(this.tipo === 'Talla' ? [Validators.pattern(/\S/)] : [])
    ]],
    descripcion: ['', Validators.maxLength(500)],
    codigoVisual: ['#1D4ED8', Validators.pattern(/^#[0-9A-Fa-f]{6}$/)],
    orden: [0, [Validators.required, Validators.min(0)]],
    catalogoPadreId: [null as number | null]
  });

  constructor() {
    effect(() => {
      if (this.mostrandoFormulario() && this.contextoEditor !== this.acciones.contexto()) {
        this.editorRef?.close(); this.mostrandoFormulario.set(false); this.editandoId.set(null);
      }
    });
  }

  get esColor(): boolean { return this.tipo === 'Color'; }
  get esModelo(): boolean { return this.tipo === 'Modelo'; }

  ngOnInit(): void {
    this.puedeCrear.set(this.permisos.puede(this.modulo, 'Crear'));
    this.puedeEditar.set(this.permisos.puede(this.modulo, 'Editar'));
    this.puedeActivar.set(this.permisos.puede(this.modulo, 'Activar'));
    this.puedeDesactivar.set(this.permisos.puede(this.modulo, 'Desactivar'));
    this.puedeEliminar.set(this.permisos.puede(this.modulo, 'EliminarLogico'));

    if (this.esModelo) {
      this.form.controls.catalogoPadreId.addValidators(Validators.required);
      this.cargarMarcas();
    }

    if (!this.esColor) this.form.controls.codigoVisual.disable();
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.consultaMarcas?.unsubscribe();
  }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.elementos.set([]);
    this.consulta = this.service.getAll(this.tipo, this.buscar()).subscribe({
      next: res => {
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && typeof item.activo === 'boolean' && item.tipo === this.tipo)) {
          this.falloConsulta();
          return;
        }
        this.elementos.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.elementos.set([]);
    this.errorMessage.set('No se pudo consultar el catálogo de ' + this.titulo.toLowerCase() + '.');
    this.loading.set(false);
  }

  cargarMarcas(): void {
    if (!this.esModelo || this.destroyRef.destroyed) return;
    this.consultaMarcas?.unsubscribe();
    this.marcasLoading.set(true);
    this.marcasError.set(null);
    this.marcas.set([]);
    this.consultaMarcas = this.service.getActivos('Marca').subscribe({
      next: res => {
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && item.tipo === 'Marca')) {
          this.falloMarcas();
          return;
        }
        this.marcas.set(res.data);
        this.marcasLoading.set(false);
      },
      error: () => this.falloMarcas()
    });
  }

  private falloMarcas(): void {
    this.marcas.set([]);
    this.marcasError.set('No se pudo consultar el catálogo de marcas para los modelos.');
    this.marcasLoading.set(false);
  }

  buscarAhora(event: Event): void {
    this.buscar.set((event.target as HTMLInputElement).value);
    this.cargar();
  }

  nuevo(): void {
    if (this.mostrandoFormulario()) return;
    this.editandoId.set(null);
    this.form.reset({
      nombre: '',
      descripcion: '',
      codigoVisual: '#1D4ED8',
      orden: 0,
      catalogoPadreId: null
    });
    if (!this.esColor) this.form.controls.codigoVisual.disable();
    this.abrirFormulario();
  }

  editar(elemento: CatalogoProducto): void {
    if (this.mostrandoFormulario()) return;
    this.editandoId.set(elemento.id);
    this.form.patchValue({
      nombre: elemento.nombre,
      descripcion: elemento.descripcion ?? '',
      codigoVisual: elemento.codigoVisual ?? '#1D4ED8',
      orden: elemento.orden,
      catalogoPadreId: elemento.catalogoPadreId ?? null
    });
    this.abrirFormulario();
  }

  cancelar(): void {
    if (this.saving()) return;
    const ref = this.editorRef;
    this.editorRef = undefined;
    ref?.close();
    this.mostrandoFormulario.set(false);
    this.editandoId.set(null);
  }

  async guardar(): Promise<void> {
    if (this.form.invalid || this.saving() || (this.esModelo && (this.marcasLoading() || this.marcasError()))) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    const confirmado = await this.acciones.confirmar(this.editandoId() ? 'Editar' : 'Crear', { titulo: this.editandoId() ? 'Confirmar actualización' : 'Confirmar creación', mensaje: '¿Deseas guardar los datos de este registro?', confirmarTexto: 'Guardar' }).catch(() => false);
    if (!confirmado || !this.mostrandoFormulario() || !this.acciones.vigente(this.contextoEditor, this.editandoId() ? 'Editar' : 'Crear')) { this.saving.set(false); return; }
    const raw = this.form.getRawValue();
    const value = {
      nombre: raw.nombre!.trim(),
      descripcion: raw.descripcion?.trim() || undefined,
      codigoVisual: this.esColor ? raw.codigoVisual?.toUpperCase() : undefined,
      orden: Number(raw.orden ?? 0),
      catalogoPadreId: this.esModelo ? raw.catalogoPadreId : null
    };

    const id = this.editandoId();
    const request$ = id
      ? this.service.update(this.tipo, id, value)
      : this.service.create(this.tipo, value);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelar();
        this.snackBar.open(`${this.singular} guardado correctamente.`, 'Cerrar', { duration: 3500 });
        this.cargar();
      },
      error: (err) => {
        this.saving.set(false);
        this.mostrarError(err.error?.message ?? `No se pudo guardar ${this.singular.toLowerCase()}.`);
      }
    });
  }

  puedeCambiarEstado(elemento: CatalogoProducto): boolean {
    return elemento.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async cambiarEstado(elemento: CatalogoProducto, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = elemento.activo;
    if (!this.puedeCambiarEstado(elemento) || this.cambiandoEstado()) return;
    this.cambiandoEstado.set(true);
    try {
      const accion = elemento.activo ? 'Desactivar' : 'Activar';
      const confirmado = await this.acciones.confirmar(accion, { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + elemento.nombre + '»?', confirmarTexto: accion });
      if (!confirmado || !this.permisos.puede(this.modulo, accion)) return;
      const request$ = elemento.activo
      ? this.service.desactivar(this.tipo, elemento.id)
      : this.service.activar(this.tipo, elemento.id);

      const res = await firstValueFrom(request$);
      this.elementos.update(items => items.map(item => item.id === elemento.id ? res.data : item));
    } catch { this.mostrarError('No se pudo cambiar el estado.'); }
    finally { this.cambiandoEstado.set(false); }
  }

  async eliminar(elemento: CatalogoProducto): Promise<void> {
    const confirmado = await this.acciones.confirmar('EliminarLogico', {
      titulo: `Eliminar ${this.singular.toLowerCase()}`,
      mensaje: `Se ocultará “${elemento.nombre}” sin borrar el historial relacionado.`,
      tipo: 'peligro',
      confirmarTexto: 'Eliminar',
      cancelarTexto: 'Cancelar'
    });
    if (!confirmado) return;

    this.service.delete(this.tipo, elemento.id).subscribe({
      next: () => {
        this.elementos.update(items => items.filter(item => item.id !== elemento.id));
        this.snackBar.open(`${this.singular} eliminado correctamente.`, 'Cerrar', { duration: 3500 });
      },
      error: (err) => this.mostrarError(err.error?.message ?? `No se pudo eliminar ${this.singular.toLowerCase()}.`)
    });
  }

  private mostrarError(mensaje: string): void {
    this.snackBar.open(mensaje, 'Cerrar', { duration: 5000 });
  }
}
