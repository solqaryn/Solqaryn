import { MatTooltipModule } from '@angular/material/tooltip';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';

import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { Subscription } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CategoriaService } from '../../services/categoria.service';
import { Categoria } from '../../core/models/categoria.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-categorias-list',
  standalone: true,
  imports: [MatTooltipModule, MatFormFieldModule, MatInputModule, MatSelectModule, ConsultaRegistroDirective, MatIconModule, MatButtonModule, FeedbackStateComponent, MatSlideToggleModule],
  templateUrl: './categorias-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './categorias-list.component.scss'
})
export class CategoriasListComponent implements OnInit, OnDestroy {
  private readonly acciones = crearAccionesInstitucionales('Categorias');
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly visibles = computed(() => { const termino = this.buscar().trim().toLocaleLowerCase('es-HN'); return this.categorias().filter(item => (!termino || item.nombre.toLocaleLowerCase('es-HN').includes(termino)) && (this.estadoFiltro() === 'todos' || item.activa === (this.estadoFiltro() === 'activos'))); });
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); }

  private readonly destroyRef = inject(DestroyRef);
  readonly cambiandoEstado = signal(false);
  readonly categorias = signal<Categoria[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly puedeCrear = computed(() => this.permisosRuntime.puede('Categorias', 'Crear'));
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('Categorias', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('Categorias', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('Categorias', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('Categorias', 'EliminarLogico'));

  constructor(
    private categoriaService: CategoriaService,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar
  ) {}

  async abrirCategoria(id?: number): Promise<void> {
    if (this.cambiandoEstado()) return;
    if (await this.acciones.abrir(() => import('./categoria-form.component').then(m => m.CategoriaFormComponent), 'l', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.categorias.set([]);
    this.consulta = this.categoriaService.getAll().subscribe({
      next: (res) => {
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && typeof item.activa === 'boolean')) {
          this.falloConsulta();
          return;
        }
        this.categorias.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.categorias.set([]);
    this.errorMessage.set('No se pudieron cargar las categorías.');
    this.loading.set(false);
  }

  puedeCambiarEstado(categoria: Categoria): boolean {
    return categoria.activa ? this.puedeDesactivar() : this.puedeActivar();
  }

  async toggleActiva(categoria: Categoria, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = categoria.activa;
    if (this.loading() || this.errorMessage() || !this.puedeCambiarEstado(categoria)) return;
    const accion = categoria.activa ? 'Desactivar' : 'Activar';
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion,
      confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + categoria.nombre + '»?', confirmarTexto: accion },
      solicitud: () => categoria.activa ? this.categoriaService.desactivar(categoria.id) : this.categoriaService.activar(categoria.id),
      validar: datos => estadoRegistroConfirmado(datos, categoria.id, 'activa', !categoria.activa),
      alConfirmar: () => {
        this.cargar();
      },
      alFallar: () => {
        this.snackBar.open('No se pudo cambiar el estado.', 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }

  async eliminar(categoria: Categoria): Promise<void> {
    if (this.loading() || this.errorMessage() || this.cambiandoEstado()) return;
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar categoría',
        mensaje: `Se ocultará “${categoria.nombre}” sin borrar el historial relacionado.`,
        tipo: 'peligro',
        confirmarTexto: 'Eliminar',
        cancelarTexto: 'Cancelar'
      },
      solicitud: () => this.categoriaService.delete(categoria.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => {
        this.snackBar.open('Categoría eliminada correctamente.', 'Cerrar', { duration: 3500 });
        this.cargar();
      },
      alFallar: error => {
        this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo eliminar la categoría.'), 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }
}
