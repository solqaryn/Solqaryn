import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { Subscription } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FormsModule } from '@angular/forms';
import { ProveedorService } from '../../services/proveedor.service';
import { Proveedor } from '../../core/models/proveedor.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-proveedores-list',
  standalone: true,
  imports: [MonedaRegionalPipe, MatTooltipModule, RegistroGaleriaComponent, MatFormFieldModule, MatInputModule, MatSelectModule, ConsultaRegistroDirective, CommonModule, MatIconModule, MatButtonModule, FeedbackStateComponent, MatSlideToggleModule, FormsModule],
  templateUrl: './proveedores-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './proveedores-list.component.scss'
})
export class ProveedoresListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly galeriaTenant = inject(TenantContextService);
  readonly galeriaEmpresa = computed(() => this.galeriaTenant.contextoVerificado()?.empresaId ?? null);
  private readonly acciones = crearAccionesInstitucionales('Proveedores');
  readonly cambiandoEstado = signal(false);
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly visibles = computed(() => {
    const termino = this.buscar().trim().toLowerCase();
    return this.proveedores().filter(item => (!termino || item.nombre.toLowerCase().includes(termino)) &&
      (this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos')));
  });
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); }

  async abrirEditor(id?: number): Promise<void> {
    if (this.cambiandoEstado()) return;
    if (await this.acciones.abrir(() => import('./proveedor-form.component').then(m => m.ProveedorFormComponent), 'm', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly proveedores = signal<Proveedor[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly puedeCrear = computed(() => this.permisosRuntime.puede('Proveedores', 'Crear'));
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('Proveedores', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('Proveedores', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('Proveedores', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('Proveedores', 'EliminarLogico'));

  constructor(
    private proveedorService: ProveedorService,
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
    this.proveedores.set([]);
    this.consulta = this.proveedorService.getAll().subscribe({
      next: (res) => {
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && typeof item.activo === 'boolean')) {
          this.falloConsulta();
          return;
        }
        this.proveedores.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.proveedores.set([]);
    this.errorMessage.set('No se pudieron cargar los proveedores.');
    this.loading.set(false);
  }

  puedeCambiarEstado(proveedor: Proveedor): boolean {
    return proveedor.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async toggleActivo(p: Proveedor, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = p.activo;
    if (this.loading() || this.errorMessage() || !this.puedeCambiarEstado(p)) return;
    const accion = p.activo ? 'Desactivar' : 'Activar';
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion,
      confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + p.nombre + '»?', confirmarTexto: accion },
      solicitud: () => p.activo ? this.proveedorService.desactivar(p.id) : this.proveedorService.activar(p.id),
      validar: datos => estadoRegistroConfirmado(datos, p.id, 'activo', !p.activo),
      alConfirmar: () => {
        this.cargar();
      },
      alFallar: () => {
        this.snackBar.open('No se pudo cambiar el estado.', 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }

  async eliminar(p: Proveedor): Promise<void> {
    if (this.loading() || this.errorMessage() || this.cambiandoEstado()) return;
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar proveedor',
        mensaje: `“${p.nombre}” quedará inactivo y no estará disponible para nuevas compras. Se conservarán sus datos y su historial.`,
        tipo: 'peligro',
        confirmarTexto: 'Eliminar',
        cancelarTexto: 'Cancelar'
      },
      solicitud: () => this.proveedorService.delete(p.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => {
        this.snackBar.open('Proveedor inactivado. Se conservó su historial de compras.', 'Cerrar', { duration: 3500 });
        this.cargar();
      },
      alFallar: error => {
        this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo eliminar el proveedor.'), 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }
}
