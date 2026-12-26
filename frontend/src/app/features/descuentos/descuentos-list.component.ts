import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { firstValueFrom, Subscription } from 'rxjs';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { esIdAlcance, idsRespuestaValidos } from '../../shared/validacion/alcance-comercial';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, OnDestroy, DestroyRef, signal, computed, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DescuentoService } from '../../services/descuento.service';
import { Descuento } from '../../core/models/descuento.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-descuentos-list',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, MatFormFieldModule, MatInputModule, MatSelectModule, ConsultaRegistroDirective, CommonModule, MatIconModule, MatButtonModule, FeedbackStateComponent, MatSlideToggleModule],
  templateUrl: './descuentos-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './descuentos-list.component.scss'
})
export class DescuentosListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly acciones = crearAccionesInstitucionales('Descuentos');
  private readonly contextoInicial = this.acciones.contexto();
  private contextoVigente(): boolean { return this.acciones.vigente(this.contextoInicial, 'Ver'); }
  private disponible(): boolean { return this.contextoVigente() && !this.loading() && !this.errorMessage() && !this.cambiandoEstado(); }
  readonly cambiandoEstado = signal(false);
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly visibles = computed(() => {
    if (!this.contextoVigente()) return [];
    const termino = this.buscar().trim().toLowerCase();
    return this.descuentos().filter(item => (!termino || item.nombre.toLowerCase().includes(termino)) &&
      (this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos')));
  });
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); }

  async abrirEditor(id?: number): Promise<void> {
    if (!this.disponible()) return;
    if (await this.acciones.abrir(() => import('./descuento-form.component').then(m => m.DescuentoFormComponent), 'l', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly descuentos = signal<Descuento[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly puedeCrear = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Descuentos', 'Crear'));
  readonly puedeEditar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Descuentos', 'Editar'));
  readonly puedeActivar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Descuentos', 'Activar'));
  readonly puedeDesactivar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Descuentos', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Descuentos', 'EliminarLogico'));
  readonly puedeDuplicar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Descuentos', 'Duplicar'));

  constructor(
    private service: DescuentoService,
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
    if (!this.contextoVigente()) { this.falloConsulta(); return; }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.descuentos.set([]);
    this.consulta = this.service.getAll().subscribe({
      next: res => {
        if (!this.contextoVigente() || res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && esIdAlcance(item.id) &&
              typeof item.nombre === 'string' && !!item.nombre.trim() && typeof item.activo === 'boolean' &&
              idsRespuestaValidos(item.productoIds) && idsRespuestaValidos(item.categoriaIds) && idsRespuestaValidos(item.clienteIds) && idsRespuestaValidos(item.rolIds)) ||
            new Set(res.data.map(item => item.id)).size !== res.data.length) {
          this.falloConsulta();
          return;
        }
        this.descuentos.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.descuentos.set([]);
    this.errorMessage.set('No se pudieron cargar los descuentos.');
    this.loading.set(false);
  }

  puedeCambiarEstado(descuento: Descuento): boolean {
    return descuento.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  private falloMutacion(error: unknown, mensaje: string): void {
    if (!this.contextoVigente()) return;
    this.snackBar.open(mensajeErrorMutacionListado(error, mensaje), 'Cerrar', { duration: 5000 });
    this.cargar();
  }

  async toggleActivo(registro: Descuento, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = registro.activo;
    if (!this.disponible() || !this.puedeCambiarEstado(registro)) return;
    const accion = registro.activo ? 'Desactivar' : 'Activar';
    await ejecutarMutacionListado({
      acciones: this.acciones, ocupado: this.cambiandoEstado, accion,
      confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + registro.nombre + '»?', confirmarTexto: accion },
      solicitud: () => registro.activo ? this.service.desactivar(registro.id) : this.service.activar(registro.id),
      validar: datos => estadoRegistroConfirmado(datos, registro.id, 'activo', !registro.activo),
      alConfirmar: () => this.cargar(),
      alFallar: error => this.falloMutacion(error, 'No se pudo confirmar el cambio de estado.')
    });
  }

  async eliminar(registro: Descuento): Promise<void> {
    if (!this.disponible() || !this.puedeEliminar()) return;
    await ejecutarMutacionListado({
      acciones: this.acciones, ocupado: this.cambiandoEstado, accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar descuento', mensaje: 'Se eliminará el descuento «' + registro.nombre + '».',
        detalle: 'Dejará de estar disponible para nuevas operaciones.', tipo: 'peligro', confirmarTexto: 'Eliminar descuento'
      },
      solicitud: () => this.service.eliminarLogico(registro.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => this.cargar(),
      alFallar: error => this.falloMutacion(error, 'No se pudo confirmar la eliminación.')
    });
  }

  async duplicar(registro: Descuento): Promise<void> {
    if (!this.disponible() || !this.puedeDuplicar()) return;
    const vigente = () => this.contextoVigente() && this.acciones.vigente(this.contextoInicial, 'Duplicar');
    if (!vigente()) return;
    this.cambiandoEstado.set(true);
    try {
      const nuevoNombre = await this.acciones.solicitarTexto('Duplicar', {
        titulo: 'Duplicar descuento', mensaje: 'Define el nombre de la copia de «' + registro.nombre + '».',
        confirmarTexto: 'Crear copia',
        entrada: { etiqueta: 'Nombre del descuento', valor: registro.nombre + ' (copia)', requerida: true }
      });
      if (!nuevoNombre || !vigente()) return;
      if (nuevoNombre.length > 150) { this.snackBar.open('El nombre admite hasta 150 caracteres.', 'Cerrar', { duration: 5000 }); return; }
      const res = await firstValueFrom(this.service.duplicar(registro.id, nuevoNombre));
      if (!vigente()) return;
      const copia = res?.data;
      if (res?.success !== true || !copia || !esIdAlcance(copia.id) || copia.id === registro.id ||
          copia.nombre !== nuevoNombre || copia.activo !== true || !!copia.codigoPromocional) {
        this.falloMutacion(null, 'No se pudo confirmar la copia. Verifica el listado antes de reintentar.');
        return;
      }
      this.cargar();
    } catch (error) {
      if (vigente()) this.falloMutacion(error, 'No se pudo duplicar.');
    } finally { this.cambiandoEstado.set(false); }
  }
}
