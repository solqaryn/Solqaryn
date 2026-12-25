import { MatTooltipModule } from '@angular/material/tooltip';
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
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { TenantContextoVerificado } from '../../core/auth/tenant-context.service';

@Component({
  selector: 'app-catalogo-producto-list',
  standalone: true,
  imports: [MatTooltipModule, ConsultaRegistroDirective,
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
  readonly eliminando = signal(false);
  readonly mutacionPendiente = computed(() => this.saving() || this.cambiandoEstado() || this.eliminando() || this.acciones.pendiente());

  private borradorInicial: string | null = null;
  hayCambios(): boolean { return this.borradorInicial === null || this.borradorInicial !== JSON.stringify(this.form.getRawValue()); }
  private abrirFormulario(): void {
    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, this.editandoId() ? 'Editar' : 'Crear')) return;
    this.contextoEditor = contexto;
    this.borradorInicial=JSON.stringify(this.form.getRawValue());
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
  private readonly contextoInicial = this.acciones.contexto();
  private contextoVigente(): boolean {
    return !!this.contextoInicial && this.contextoInicial === this.acciones.contexto();
  }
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

  readonly puedeCrear = computed(() => this.permisos.puede(this.modulo, 'Crear'));
  readonly puedeEditar = computed(() => this.permisos.puede(this.modulo, 'Editar'));
  readonly puedeActivar = computed(() => this.permisos.puede(this.modulo, 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisos.puede(this.modulo, 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisos.puede(this.modulo, 'EliminarLogico'));

  readonly nombreMinLength = this.tipo === 'Talla' ? 1 : 2;

  readonly form = this.fb.group({
    nombre: ['', [
      Validators.required,
      Validators.minLength(this.nombreMinLength),
      Validators.maxLength(120),
      Validators.pattern(/\S/),
      (control: import('@angular/forms').AbstractControl) => {
        const nombre = String(control.value ?? '').trim();
        return nombre.length < this.nombreMinLength
          ? { minlength: { requiredLength: this.nombreMinLength, actualLength: nombre.length } }
          : null;
      }
    ]],
    descripcion: ['', Validators.maxLength(500)],
    codigoVisual: ['#1D4ED8', Validators.pattern(/^#[0-9A-Fa-f]{6}$/)],
    orden: [0, [Validators.required, Validators.min(0), Validators.max(2147483647), Validators.pattern(/^\d+$/)]],
    catalogoPadreId: [null as number | null]
  });

  constructor() {
    effect(() => {
      if (!this.contextoVigente()) {
        this.consulta?.unsubscribe(); this.consultaMarcas?.unsubscribe();
        this.elementos.set([]); this.marcas.set([]);
        this.loading.set(false); this.marcasLoading.set(false);
      }
      if (this.mostrandoFormulario() && this.contextoEditor !== this.acciones.contexto()) {
        this.editorRef?.close(); this.mostrandoFormulario.set(false); this.editandoId.set(null);
      }
    });
  }

  get esColor(): boolean { return this.tipo === 'Color'; }
  get esModelo(): boolean { return this.tipo === 'Modelo'; }

  ngOnInit(): void {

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
    if (this.destroyRef.destroyed || !this.contextoVigente()) return;
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.elementos.set([]);
    this.consulta = this.service.getAll(this.tipo, this.buscar()).subscribe({
      next: res => {
        if (!this.contextoVigente()) return;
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
    if (!this.esModelo || this.destroyRef.destroyed || !this.contextoVigente()) return;
    this.consultaMarcas?.unsubscribe();
    this.marcasLoading.set(true);
    this.marcasError.set(null);
    this.marcas.set([]);
    this.consultaMarcas = this.service.getActivos('Marca').subscribe({
      next: res => {
        if (!this.contextoVigente()) return;
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && item.tipo === 'Marca' && item.activo === true)) {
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

  async nuevo(): Promise<void> {
    if (!this.contextoVigente() || this.mostrandoFormulario() || this.mutacionPendiente() || !this.puedeCrear()) return;
    await this.acciones.ejecutarApertura('Crear',
      async () => {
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
      }, () => !this.mostrandoFormulario() && !this.saving());
  }

  async editar(elemento: CatalogoProducto): Promise<void> {
    if (!this.contextoVigente() || this.mostrandoFormulario() || this.mutacionPendiente() || !this.puedeEditar() || !this.elementos().includes(elemento)) return;
    await this.acciones.ejecutarApertura('Editar',
      async () => {
        this.editandoId.set(elemento.id);
        this.form.reset({
          nombre: elemento.nombre,
          descripcion: elemento.descripcion ?? '',
          codigoVisual: elemento.codigoVisual ?? '#1D4ED8',
          orden: elemento.orden,
          catalogoPadreId: elemento.catalogoPadreId ?? null
        });
        this.abrirFormulario();
      }, () => !this.mostrandoFormulario() && !this.saving() && this.elementos().includes(elemento));
  }

  async cancelar(): Promise<void> {
    if (this.saving() || this.acciones.pendiente() || !this.mostrandoFormulario()) return;
    const id = this.editandoId(), contexto = this.contextoEditor, borrador = JSON.stringify(this.form.getRawValue());
    const accion = id ? 'Editar' : 'Crear';
    if (!this.acciones.vigente(contexto, accion)) { this.cerrarFormulario(); return; }
    if(!this.hayCambios()){this.cerrarFormulario();return;}
    await this.acciones.ejecutarConfirmada(accion,
      datosConfirmacionInstitucional('cancelar', this.singular, 'Se descartarán solo los cambios sin guardar. El registro vigente se conserva.'),
      async () => this.cerrarFormulario(),
      () => !this.saving() && this.mostrandoFormulario() && id === this.editandoId() &&
        this.acciones.vigente(contexto, accion) && borrador === JSON.stringify(this.form.getRawValue()));
  }

  private cerrarFormulario(): void {
    const ref = this.editorRef;
    this.editorRef = undefined;
    ref?.close();
    this.mostrandoFormulario.set(false);
    this.editandoId.set(null);
  }

  async guardar(): Promise<void> {
    if(!this.hayCambios())return;
    if (this.form.invalid || this.mutacionPendiente() || (this.esModelo && (this.marcasLoading() || this.marcasError()))) {
      this.form.markAllAsTouched();
      return;
    }
    const id = this.editandoId();
    const accion = id ? 'Editar' : 'Crear';
    const contexto = this.contextoEditor;
    if (!this.mostrandoFormulario() || !this.acciones.vigente(contexto, accion)) return;

    const raw = this.form.getRawValue();
    const value = {
      nombre: raw.nombre!.trim(),
      descripcion: raw.descripcion?.trim() || undefined,
      codigoVisual: this.esColor ? raw.codigoVisual?.toUpperCase() : undefined,
      orden: Number(raw.orden ?? 0),
      catalogoPadreId: this.esModelo ? raw.catalogoPadreId : null
    };
    this.saving.set(true);
    try {
      const confirmado = await this.acciones.confirmar(accion, {
        titulo: id ? 'Confirmar actualización' : 'Confirmar creación',
        mensaje: '¿Deseas guardar los datos de este registro?',
        detalle: 'Nombre: ' + value.nombre,
        confirmarTexto: 'Guardar'
      });
      if (!confirmado || !this.mostrandoFormulario() || this.editandoId() !== id || !this.acciones.vigente(contexto, accion)) return;
      // El cuerpo enviado debe ser exactamente el que se presentó al confirmar.
      if (this.form.invalid || JSON.stringify(this.form.getRawValue()) !== JSON.stringify(raw)) {
        this.mostrarError('Los datos cambiaron durante la confirmación. Revísalos y vuelve a guardar.');
        return;
      }
      if (this.esModelo && (this.marcasLoading() || this.marcasError() || !this.marcas().some(marca => marca.id === value.catalogoPadreId))) {
        this.mostrarError('Selecciona una marca disponible antes de guardar el modelo.');
        return;
      }
      const res = await firstValueFrom(id ? this.service.update(this.tipo, id, value) : this.service.create(this.tipo, value));
      if (!this.acciones.vigente(contexto, accion)) return;
      if (res?.success !== true || !this.registroValido(res.data, id) || res.data.nombre !== value.nombre) {
        this.mostrarError('No fue posible verificar el registro guardado. Consulta el catálogo antes de repetir la operación.');
        return;
      }
      this.saving.set(false);
      this.cerrarFormulario();
      this.snackBar.open(`${this.singular} guardado correctamente.`, 'Cerrar', { duration: 3500 });
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, accion)) {
        this.mostrarError(this.mensajeMutacion(err, 'No se pudo guardar ' + this.singular.toLowerCase() + '.'));
      }
    } finally {
      this.saving.set(false);
    }
  }

  private registroValido(item: CatalogoProducto | null | undefined, id: number | null): item is CatalogoProducto {
    return !!item && Number.isSafeInteger(item.id) && item.id > 0 &&
      (id === null || item.id === id) && item.tipo === this.tipo &&
      typeof item.nombre === 'string' && typeof item.activo === 'boolean';
  }

  private mensajeMutacion(err: unknown, fallback: string): string {
    const error = err as { error?: { detail?: unknown; message?: unknown } } | null;
    const mensaje = error?.error?.detail ?? error?.error?.message;
    return typeof mensaje === 'string' && mensaje.trim() ? mensaje : fallback;
  }

  puedeCambiarEstado(elemento: CatalogoProducto): boolean {
    return elemento.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async cambiarEstado(elemento: CatalogoProducto, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = elemento.activo;
    if (!this.contextoVigente() || !this.puedeCambiarEstado(elemento) || this.mutacionPendiente()) return;
    const contexto = this.acciones.contexto();
    const accion = elemento.activo ? 'Desactivar' : 'Activar';
    if (!this.acciones.vigente(contexto, accion)) return;
    this.cambiandoEstado.set(true);
    try {
      const confirmado = await this.acciones.confirmar(accion, { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + elemento.nombre + '»?', confirmarTexto: accion });
      if (!confirmado || !this.acciones.vigente(contexto, accion)) return;
      const request$ = elemento.activo ? this.service.desactivar(this.tipo, elemento.id) : this.service.activar(this.tipo, elemento.id);
      const res = await firstValueFrom(request$);
      if (!this.acciones.vigente(contexto, accion)) return;
      if (res?.success !== true || !this.registroValido(res.data, elemento.id) || res.data.activo === elemento.activo) {
        this.mostrarError('No fue posible verificar el nuevo estado. Consulta el catálogo antes de repetir la operación.');
        this.cargar();
        return;
      }
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, accion)) {
        this.mostrarError(this.mensajeMutacion(err, 'No se pudo cambiar el estado.'));
        this.cargar();
      }
    } finally {
      this.cambiandoEstado.set(false);
    }
  }

  async eliminar(elemento: CatalogoProducto): Promise<void> {
    const contexto = this.acciones.contexto();
    if (!this.contextoVigente() || this.mutacionPendiente() || !this.acciones.vigente(contexto, 'EliminarLogico')) return;
    this.eliminando.set(true);
    try {
      const confirmado = await this.acciones.confirmar('EliminarLogico', {
        titulo: `Eliminar ${this.singular.toLowerCase()}`,
        mensaje: `Se ocultará “${elemento.nombre}” sin borrar el historial relacionado.`,
        tipo: 'peligro',
        confirmarTexto: 'Eliminar',
        cancelarTexto: 'Cancelar'
      });
      if (!confirmado || !this.acciones.vigente(contexto, 'EliminarLogico')) return;
      const res = await firstValueFrom(this.service.delete(this.tipo, elemento.id));
      if (!this.acciones.vigente(contexto, 'EliminarLogico')) return;
      if (res?.success !== true) {
        this.mostrarError('No fue posible verificar la eliminación. Consulta el catálogo antes de repetir la operación.');
        this.cargar();
        return;
      }
      this.snackBar.open(`${this.singular} eliminado correctamente.`, 'Cerrar', { duration: 3500 });
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, 'EliminarLogico')) {
        this.mostrarError(this.mensajeMutacion(err, 'No se pudo eliminar ' + this.singular.toLowerCase() + '.'));
        this.cargar();
      }
    } finally {
      this.eliminando.set(false);
    }
  }

  private mostrarError(mensaje: string): void {
    this.snackBar.open(mensaje, 'Cerrar', { duration: 5000 });
  }
}
