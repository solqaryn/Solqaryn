import { MatTooltipModule } from '@angular/material/tooltip';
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
import { firstValueFrom, Subscription } from 'rxjs';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { rolValido, idRolValido } from './rol-validacion';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RolService } from '../../services/rol.service';
import { Rol } from '../../core/models/rol.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-roles-list',
  standalone: true,
  imports: [MatTooltipModule, MatFormFieldModule, MatInputModule, MatSelectModule, ConsultaRegistroDirective, MatIconModule, MatButtonModule, FeedbackStateComponent, MatSlideToggleModule],
  templateUrl: './roles-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './roles-list.component.scss'
})
export class RolesListComponent implements OnInit, OnDestroy {
  private readonly acciones = crearAccionesInstitucionales('Roles');
  private readonly contextoInicial = this.acciones.contexto();
  private contextoVigente(): boolean { return this.acciones.vigente(this.contextoInicial, 'Ver'); }
  private disponible(): boolean { return this.contextoVigente() && !this.loading() && !this.errorMessage() && !this.cambiandoEstado() && !this.acciones.pendiente(); }
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly visibles = computed(() => { if (!this.contextoVigente()) return []; const termino = this.buscar().trim().toLocaleLowerCase('es-HN'); return this.roles().filter(item => (!termino || item.nombre.toLocaleLowerCase('es-HN').includes(termino)) && (this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos'))); });
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); }

  private readonly destroyRef = inject(DestroyRef);
  readonly cambiandoEstado = signal(false);
  readonly roles = signal<Rol[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly puedeCrear = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Roles', 'Crear'));
  readonly puedeEditar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Roles', 'Editar'));
  readonly puedeActivar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Roles', 'Activar'));
  readonly puedeDesactivar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Roles', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Roles', 'EliminarLogico'));
  readonly puedeDuplicar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Roles', 'Duplicar'));

  constructor(
    private rolService: RolService,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar
  ) {}

  async abrirRol(id?: number): Promise<void> {
    if (!this.disponible()) return;
    if (id !== undefined && (!idRolValido(id) || !this.roles().some(r => r.id === id && !r.esSistema))) return;
    if (await this.acciones.abrir(() => import('./rol-form.component').then(m => m.RolFormComponent), 'm', id === undefined ? 'Crear' : 'Editar', id)) this.cargar();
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
    if (!this.contextoVigente()) { this.falloConsulta(); return; }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.roles.set([]);
    this.consulta = this.rolService.getAll().subscribe({
      next: res => {
        if (!this.contextoVigente() || res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(rolValido) || new Set(res.data.map(item => item.id)).size !== res.data.length) {
          this.falloConsulta();
          return;
        }
        this.roles.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.roles.set([]);
    this.errorMessage.set('No se pudieron cargar los roles.');
    this.loading.set(false);
  }

  puedeCambiarEstado(rol: Rol): boolean {
    return !rol.esSistema && this.contextoVigente() && (rol.activo ? this.puedeDesactivar() : this.puedeActivar());
  }

  private falloMutacion(error: unknown, mensaje: string): void {
    if (!this.contextoVigente()) return;
    this.snackBar.open(mensajeErrorMutacionListado(error, mensaje), 'Cerrar', { duration: 5000 });
    this.cargar();
  }

  async toggleActivo(rol: Rol, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = rol.activo;
    if (!this.disponible() || !this.puedeCambiarEstado(rol)) return;
    const accion = rol.activo ? 'Desactivar' : 'Activar';
    await ejecutarMutacionListado({
      acciones: this.acciones, ocupado: this.cambiandoEstado, accion,
      confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + rol.nombre + '»?', confirmarTexto: accion },
      solicitud: () => rol.activo ? this.rolService.desactivar(rol.id) : this.rolService.activar(rol.id),
      validar: datos => estadoRegistroConfirmado(datos, rol.id, 'activo', !rol.activo),
      alConfirmar: () => this.cargar(),
      alFallar: error => this.falloMutacion(error, 'No se pudo confirmar el cambio de estado del rol.')
    });
  }

  async eliminar(rol: Rol): Promise<void> {
    if (!this.disponible() || !this.puedeEliminar() || rol.esSistema || rol.cantidadUsuarios > 0) return;
    await ejecutarMutacionListado({
      acciones: this.acciones, ocupado: this.cambiandoEstado, accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar rol', mensaje: 'Se eliminará el rol «' + rol.nombre + '».',
        detalle: 'El rol quedará inactivo y la operación se registrará en auditoría.', tipo: 'peligro', confirmarTexto: 'Eliminar rol'
      },
      solicitud: () => this.rolService.eliminarLogico(rol.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => this.cargar(),
      alFallar: error => this.falloMutacion(error, 'No se pudo confirmar la eliminación del rol.')
    });
  }

  async duplicar(rol: Rol): Promise<void> {
    if (!this.disponible() || !this.puedeDuplicar()) return;
    const vigente = () => this.contextoVigente() && this.acciones.vigente(this.contextoInicial, 'Duplicar');
    this.cambiandoEstado.set(true);
    try {
      const nombre = await this.acciones.solicitarTexto('Duplicar', {
        titulo: 'Duplicar rol', mensaje: 'Define el nombre de la copia de «' + rol.nombre + '».',
        detalle: 'La copia se creará sin usuarios ni permisos asignados. Los grants se autorizan explícitamente.',
        confirmarTexto: 'Crear copia',
        entrada: { etiqueta: 'Nombre del nuevo rol', valor: rol.nombre + ' (copia)', requerida: true }
      });
      if (!nombre || !vigente()) return;
      if (nombre.length > 80) { this.snackBar.open('El nombre admite hasta 80 caracteres.', 'Cerrar', { duration: 5000 }); return; }
      const res = await firstValueFrom(this.rolService.duplicar(rol.id, nombre));
      if (!vigente()) return;
      if (res?.success !== true || !rolValido(res.data) || res.data.id === rol.id ||
          res.data.nombre !== nombre || res.data.esSistema || res.data.esAdministrador !== rol.esAdministrador ||
          !res.data.activo || res.data.cantidadUsuarios !== 0 || res.data.cantidadPermisos !== 0) {
        this.falloMutacion(null, 'No se pudo confirmar la copia del rol. Verifica el listado antes de reintentar.');
        return;
      }
      this.cargar();
    } catch (error) {
      if (vigente()) this.falloMutacion(error, 'No se pudo duplicar el rol.');
    } finally { this.cambiandoEstado.set(false); }
  }
}
