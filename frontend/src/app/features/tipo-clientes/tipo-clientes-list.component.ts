import { MatTooltipModule } from '@angular/material/tooltip';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { Subscription } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, OnDestroy, DestroyRef, signal, computed, ChangeDetectionStrategy, inject } from '@angular/core';

import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FormsModule } from '@angular/forms';
import { TipoClienteService } from '../../services/tipo-cliente.service';
import { TipoCliente } from '../../core/models/tipo-cliente.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-tipo-clientes-list',
  standalone: true,
  imports: [MatTooltipModule, MatFormFieldModule, MatInputModule, MatSelectModule, ConsultaRegistroDirective, MatIconModule, MatButtonModule, FeedbackStateComponent, MatSlideToggleModule, FormsModule],
  templateUrl: './tipo-clientes-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tipo-clientes-list.component.scss'
})
export class TipoClientesListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly acciones = crearAccionesInstitucionales('TiposClientes');
  readonly cambiandoEstado = signal(false);
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly visibles = computed(() => {
    const termino = this.buscar().trim().toLocaleLowerCase('es-HN');
    return this.tipos().filter(item => (!termino || item.nombre.toLocaleLowerCase('es-HN').includes(termino) || item.codigo.toLocaleLowerCase('es-HN').includes(termino)) &&
      (this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos')));
  });
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); }

  async abrirEditor(id?: number): Promise<void> {
    if (this.cambiandoEstado()) return;
    if (await this.acciones.abrir(() => import('./tipo-cliente-form.component').then(m => m.TipoClienteFormComponent), 'm', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly tipos = signal<TipoCliente[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly puedeCrear = computed(() => this.permisosRuntime.puede('TiposClientes', 'Crear'));
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('TiposClientes', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('TiposClientes', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('TiposClientes', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('TiposClientes', 'EliminarLogico'));

  constructor(
    private tipoClienteService: TipoClienteService,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar
  ) {}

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
    this.tipos.set([]);
    this.consulta = this.tipoClienteService.getAll().subscribe({
      next: res => {
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && typeof item.activo === 'boolean' && typeof item.codigo === 'string')) {
          this.falloConsulta();
          return;
        }
        this.tipos.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.tipos.set([]);
    this.errorMessage.set('No se pudieron cargar las clasificaciones.');
    this.loading.set(false);
  }

  puedeCambiarEstado(tipo: TipoCliente): boolean {
    if (tipo.codigo === 'SIN_CLASIFICAR' || tipo.esPredeterminado) return false;
    return tipo.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async toggleActivo(tipo: TipoCliente, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = tipo.activo;
    if (this.loading() || this.errorMessage() || !this.puedeCambiarEstado(tipo)) return;
    const accion = tipo.activo ? 'Desactivar' : 'Activar';
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion,
      confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + tipo.nombre + '»?', confirmarTexto: accion },
      solicitud: () => tipo.activo ? this.tipoClienteService.desactivar(tipo.id) : this.tipoClienteService.activar(tipo.id),
      validar: datos => estadoRegistroConfirmado(datos, tipo.id, 'activo', !tipo.activo),
      alConfirmar: () => {
        this.cargar();
      },
      alFallar: () => {
        this.snackBar.open('No se pudo cambiar el estado.', 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }

  async eliminar(tipo: TipoCliente): Promise<void> {
    if (this.loading() || this.errorMessage() || this.cambiandoEstado()) return;
    if (tipo.esSistema) {
      this.snackBar.open('Los tipos de cliente del sistema no pueden eliminarse.', 'Cerrar', { duration: 3000 });
      return;
    }
    if (tipo.esPredeterminado) {
      this.snackBar.open('El tipo de cliente predeterminado no puede eliminarse.', 'Cerrar', { duration: 3000 });
      return;
    }
    if (tipo.totalClientesAsignados > 0) {
      this.snackBar.open('No se puede eliminar porque tiene clientes asignados.', 'Cerrar', { duration: 4000 });
      return;
    }
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar clasificación',
        mensaje: `¿Desea eliminar la clasificación de cliente “${tipo.nombre}”? Esta acción no se puede deshacer.`,
        tipo: 'peligro',
        confirmarTexto: 'Eliminar',
        cancelarTexto: 'Cancelar'
      },
      solicitud: () => this.tipoClienteService.delete(tipo.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => {
        this.snackBar.open('Clasificación eliminada correctamente.', 'Cerrar', { duration: 3500 });
        this.cargar();
      },
      alFallar: error => {
        this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo eliminar la clasificación.'), 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }
}

// Compatibility export for the historical route symbol; keeps the canonical class name unchanged.
export { TipoClientesListComponent as TiposClientesListComponent };
