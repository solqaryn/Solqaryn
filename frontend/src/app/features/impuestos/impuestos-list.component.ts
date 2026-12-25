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

import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ImpuestoService } from '../../services/impuesto.service';
import { Impuesto } from '../../core/models/impuesto.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

@Component({
  selector: 'app-impuestos-list',
  standalone: true,
  imports: [MatTooltipModule, MatFormFieldModule, MatInputModule, MatSelectModule, ConsultaRegistroDirective, MatIconModule, MatButtonModule, FeedbackStateComponent, MatSlideToggleModule],
  templateUrl: './impuestos-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './impuestos-list.component.scss'
})
export class ImpuestosListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly acciones = crearAccionesInstitucionales('Impuestos');
  private readonly contextoInicial = this.acciones.contexto();
  private contextoVigente(): boolean { return this.acciones.vigente(this.contextoInicial, 'Ver'); }
  private disponible(): boolean { return this.contextoVigente() && !this.loading() && !this.errorMessage() && !this.cambiandoEstado(); }
  readonly cambiandoEstado = signal(false);
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly visibles = computed(() => {
    if (!this.contextoVigente()) return [];
    const termino = this.buscar().trim().toLocaleLowerCase('es-HN');
    return this.impuestos().filter(item => (!termino || item.nombre.toLocaleLowerCase('es-HN').includes(termino)) &&
      (this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos')));
  });
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); }

  async abrirEditor(id?: number): Promise<void> {
    if (!this.disponible()) return;
    if (await this.acciones.abrir(() => import('./impuesto-form.component').then(m => m.ImpuestoFormComponent), 'l', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly impuestos = signal<Impuesto[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly puedeCrear = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Impuestos', 'Crear'));
  readonly puedeEditar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Impuestos', 'Editar'));
  readonly puedeActivar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Impuestos', 'Activar'));
  readonly puedeDesactivar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Impuestos', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Impuestos', 'EliminarLogico'));
  readonly puedeDuplicar = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Impuestos', 'Duplicar'));

  constructor(
    private service: ImpuestoService,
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
    this.impuestos.set([]);
    this.consulta = this.service.getAll().subscribe({
      next: res => {
        if (!this.contextoVigente() || res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => item && esIdAlcance(item.id) &&
              typeof item.nombre === 'string' && !!item.nombre.trim() && typeof item.activo === 'boolean' &&
              idsRespuestaValidos(item.productoIds) && idsRespuestaValidos(item.categoriaIds) && idsRespuestaValidos(item.clienteExentoIds) && idsRespuestaValidos(item.proveedorExentoIds) &&
              typeof item.codigo === 'string' && Array.isArray(item.operaciones) && item.operaciones.every(op => op === 'Venta' || op === 'Compra')) ||
            new Set(res.data.map(item => item.id)).size !== res.data.length) {
          this.falloConsulta();
          return;
        }
        this.impuestos.set(res.data);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.impuestos.set([]);
    this.errorMessage.set('No se pudieron cargar los impuestos.');
    this.loading.set(false);
  }

  puedeCambiarEstado(impuesto: Impuesto): boolean {
    return impuesto.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  private falloMutacion(error: unknown, mensaje: string): void {
    if (!this.contextoVigente()) return;
    this.snackBar.open(mensajeErrorMutacionListado(error, mensaje), 'Cerrar', { duration: 5000 });
    this.cargar();
  }

  async toggleActivo(registro: Impuesto, evento: MatSlideToggleChange): Promise<void> {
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

  async eliminar(registro: Impuesto): Promise<void> {
    if (!this.disponible() || !this.puedeEliminar()) return;
    await ejecutarMutacionListado({
      acciones: this.acciones, ocupado: this.cambiandoEstado, accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar impuesto', mensaje: 'Se eliminará el impuesto «' + registro.nombre + '».',
        detalle: 'No se aplicará a nuevas operaciones.', tipo: 'peligro', confirmarTexto: 'Eliminar impuesto'
      },
      solicitud: () => this.service.eliminarLogico(registro.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => this.cargar(),
      alFallar: error => this.falloMutacion(error, 'No se pudo confirmar la eliminación.')
    });
  }

  async duplicar(registro: Impuesto): Promise<void> {
    if (!this.disponible() || !this.puedeDuplicar()) return;
    const vigente = () => this.contextoVigente() && this.acciones.vigente(this.contextoInicial, 'Duplicar');
    if (!vigente()) return;
    this.cambiandoEstado.set(true);
    try {
      const nuevoNombre = await this.acciones.solicitarTexto('Duplicar', {
        titulo: 'Duplicar impuesto', mensaje: 'Define el nombre de la copia de «' + registro.nombre + '».',
        confirmarTexto: 'Continuar',
        entrada: { etiqueta: 'Nombre del impuesto', valor: registro.nombre + ' (copia)', requerida: true }
      });
      if (!nuevoNombre || !vigente()) return;
      if (nuevoNombre.length > 150) { this.snackBar.open('El nombre admite hasta 150 caracteres.', 'Cerrar', { duration: 5000 }); return; }
      const nuevoCodigo = await this.acciones.solicitarTexto('Duplicar', {
        titulo: 'Código del impuesto', mensaje: 'El código debe ser único en el sistema.',
        confirmarTexto: 'Crear copia', entrada: { etiqueta: 'Código único', valor: registro.codigo + '-COPIA', requerida: true }
      });
      if (!nuevoCodigo || !vigente()) return;
      if (nuevoCodigo.length > 50) { this.snackBar.open('El código admite hasta 50 caracteres.', 'Cerrar', { duration: 5000 }); return; }
      const res = await firstValueFrom(this.service.duplicar(registro.id, nuevoNombre, nuevoCodigo));
      if (!vigente()) return;
      const copia = res?.data;
      if (res?.success !== true || !copia || !esIdAlcance(copia.id) || copia.id === registro.id ||
          copia.nombre !== nuevoNombre || copia.activo !== true || copia.codigo !== nuevoCodigo.toUpperCase()) {
        this.falloMutacion(null, 'No se pudo confirmar la copia. Verifica el listado antes de reintentar.');
        return;
      }
      this.cargar();
    } catch (error) {
      if (vigente()) this.falloMutacion(error, 'No se pudo duplicar.');
    } finally { this.cambiandoEstado.set(false); }
  }
}
