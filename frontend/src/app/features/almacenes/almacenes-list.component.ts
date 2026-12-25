import { MatTooltipModule } from '@angular/material/tooltip';
import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';

import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin, Subject, Subscription, debounceTime, takeUntil } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Almacen, TipoAlmacenOpcion } from '../../core/models/almacen.model';
import { Sucursal } from '../../core/models/sucursal.model';
import { AlmacenService } from '../../services/almacen.service';
import { SucursalService } from '../../services/sucursal.service';

type EstadoAlmacenFiltro = 'todos' | 'activos' | 'inactivos';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-almacenes-list',
  standalone: true,
  imports: [MatTooltipModule, RegistroGaleriaComponent, ConsultaRegistroDirective,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule
],
  templateUrl: './almacenes-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './almacenes-list.component.scss'
})
export class AlmacenesListComponent implements OnInit, OnDestroy {
  private readonly galeriaTenant = inject(TenantContextService);
  private readonly contextoInicial = this.galeriaTenant.contextoVerificado();
  private contextoVigente(): boolean {
    return !!this.contextoInicial && this.contextoInicial === this.galeriaTenant.contextoVerificado() && this.permisosRuntime.puede('Almacenes', 'Ver');
  }
  readonly galeriaEmpresa = computed(() => this.galeriaTenant.contextoVerificado()?.empresaId ?? null);
  private readonly acciones = crearAccionesInstitucionales('Almacenes');
  readonly cambiandoEstado = signal(false);
  async abrirEditor(id?: number): Promise<void> {
    if (!this.contextoVigente() || this.cambiandoEstado() || this.loading() || this.errorMessage()) return;
    if (await this.acciones.abrir(() => import('./almacen-form.component').then(m => m.AlmacenFormComponent), 'l', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly almacenes = signal<Almacen[]>([]);
  readonly sucursales = signal<Sucursal[]>([]);
  readonly tipos = signal<TipoAlmacenOpcion[]>([]);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);
  readonly loading = signal(true);
  readonly loadingCatalogos = signal(true);
  readonly catalogosError = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly operandoIds = signal<Set<number>>(new Set<number>());

  readonly puedeCrear = computed(() => this.permisosRuntime.puede('Almacenes', 'Crear'));
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('Almacenes', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('Almacenes', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('Almacenes', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('Almacenes', 'EliminarLogico'));

  buscar = '';
  estado: EstadoAlmacenFiltro = 'todos';
  sucursalId: number | null = null;
  tipo = '';
  pagina = 1;
  tamanoPagina = 10;

  private readonly searchSubject = new Subject<string>();
  private readonly destroy$ = new Subject<void>();
  private consulta?: Subscription;
  private consultaCatalogos?: Subscription;

  constructor(
    private almacenService: AlmacenService,
    private sucursalService: SucursalService,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {

    this.searchSubject
      .pipe(debounceTime(300), takeUntil(this.destroy$))
      .subscribe(() => {
        this.pagina = 1;
        this.cargar();
      });

    this.cargarCatalogos();
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.consultaCatalogos?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  cargar(): void {
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.almacenes.set([]);
    this.total.set(0);
    this.totalPaginas.set(0);

    if (!this.contextoVigente()) {
      this.falloConsulta('El contexto de empresa ya no está autorizado.');
      return;
    }
    this.consulta = this.almacenService.buscar({
      buscar: this.buscar,
      activo: this.estado === 'activos' ? true : this.estado === 'inactivos' ? false : undefined,
      sucursalId: this.sucursalId && this.sucursalId > 0 ? this.sucursalId : undefined,
      tipo: this.tipo || undefined,
      pagina: this.pagina,
      tamanoPagina: this.tamanoPagina
    }).subscribe({
      next: (res) => {
        if (!this.contextoVigente() || res?.success !== true || !Array.isArray(res.data?.items) ||
            !res.data.items.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.codigo === 'string' && !!r.codigo.trim() && typeof r.nombre === 'string' &&
              !!r.nombre.trim() && typeof r.tipo === 'string' && !!r.tipo.trim() && typeof r.activo === 'boolean' &&
              Number.isSafeInteger(r.sucursalId) && r.sucursalId > 0) ||
            new Set(res.data.items.map(r => r.id)).size !== res.data.items.length ||
            res.data.total < res.data.items.length ||
            !Number.isInteger(res.data.total) || res.data.total < 0 ||
            !Number.isInteger(res.data.totalPaginas) || res.data.totalPaginas < 0 ||
            !Number.isInteger(res.data.pagina) || res.data.pagina < 1 ||
            !Number.isInteger(res.data.tamanoPagina) || res.data.tamanoPagina < 1) {
          this.falloConsulta(res?.message?.trim() || 'No se pudieron cargar los almacenes.');
          return;
        }
        this.almacenes.set(res.data.items);
        this.total.set(res.data.total);
        this.totalPaginas.set(res.data.totalPaginas);
        this.pagina = res.data.pagina;
        this.tamanoPagina = res.data.tamanoPagina;
        this.loading.set(false);
      },
      error: () => this.falloConsulta('No se pudieron cargar los almacenes.')
    });
  }

  private falloConsulta(message: string): void {
    this.almacenes.set([]);
    this.total.set(0);
    this.totalPaginas.set(0);
    this.errorMessage.set(message);
    this.loading.set(false);
  }

  cargarCatalogos(): void {
    this.consultaCatalogos?.unsubscribe();
    this.loadingCatalogos.set(true);
    this.catalogosError.set(null);
    this.sucursales.set([]);
    this.tipos.set([]);
    if (!this.contextoVigente()) {
      this.falloCatalogos();
      return;
    }
    this.consultaCatalogos = forkJoin({
      sucursales: this.sucursalService.getActivas(),
      tipos: this.almacenService.getTipos()
    }).subscribe({
      next: ({ sucursales, tipos }) => {
        if (!this.contextoVigente() || sucursales?.success !== true || !Array.isArray(sucursales.data) ||
            !sucursales.data.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.codigo === 'string' && !!r.codigo.trim() && typeof r.nombre === 'string' &&
              !!r.nombre.trim() && r.activa === true) ||
            new Set(sucursales.data.map(r => r.id)).size !== sucursales.data.length ||
            tipos?.success !== true || !Array.isArray(tipos.data) || !tipos.data.length ||
            !tipos.data.every(t => t && typeof t.codigo === 'string' && !!t.codigo.trim() &&
              typeof t.nombre === 'string' && !!t.nombre.trim()) ||
            new Set(tipos.data.map(t => t.codigo)).size !== tipos.data.length) {
          this.falloCatalogos();
          return;
        }
        this.sucursales.set(sucursales.data);
        this.tipos.set(tipos.data);
        this.loadingCatalogos.set(false);
        if ((this.sucursalId !== null && !sucursales.data.some(r => r.id === this.sucursalId)) ||
            (this.tipo && !tipos.data.some(t => t.codigo === this.tipo))) {
          if (this.sucursalId !== null && !sucursales.data.some(r => r.id === this.sucursalId)) this.sucursalId = null;
          if (this.tipo && !tipos.data.some(t => t.codigo === this.tipo)) this.tipo = '';
          this.aplicarFiltros();
        }
      },
      error: () => this.falloCatalogos()
    });
  }

  private falloCatalogos(): void {
    this.sucursales.set([]);
    this.tipos.set([]);
    this.loadingCatalogos.set(false);
    this.catalogosError.set('No se pudieron cargar los catálogos de almacenes.');
  }

  onSearchChange(value: string): void {
    this.buscar = value;
    this.searchSubject.next(value.trim());
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    this.buscar = '';
    this.estado = 'todos';
    this.sucursalId = null;
    this.tipo = '';
    this.pagina = 1;
    this.tamanoPagina = 10;
    this.cargar();
  }

  onPageChange(event: PageEvent): void {
    if (this.loading() || this.errorMessage()) return;
    this.pagina = event.pageIndex + 1;
    this.tamanoPagina = event.pageSize;
    this.cargar();
  }

  puedeCambiarEstado(almacen: Almacen): boolean {
    return this.contextoVigente() && (almacen.activo ? this.puedeDesactivar() : this.puedeActivar());
  }

  estaOperando(id: number): boolean {
    return this.operandoIds().has(id);
  }

  async toggleActivo(almacen: Almacen, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = almacen.activo;
    if (this.loading() || this.errorMessage() || this.cambiandoEstado() || !this.puedeCambiarEstado(almacen)) return;
    const accion = almacen.activo ? 'Desactivar' : 'Activar';
    this.marcarOperacion(almacen.id, true);
    try {
      await ejecutarMutacionListado({
        acciones: this.acciones,
        ocupado: this.cambiandoEstado,
        accion,
        confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + almacen.nombre + '»?', confirmarTexto: accion },
        solicitud: () => almacen.activo ? this.almacenService.desactivar(almacen.id) : this.almacenService.activar(almacen.id),
        validar: datos => estadoRegistroConfirmado(datos, almacen.id, 'activo', !almacen.activo),
        alConfirmar: () => { this.cargar(); },
        alFallar: error => {
          this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo confirmar el cambio de estado.'), 'Cerrar', { duration: 5000 });
          this.cargar();
        }
      });
    } finally { this.marcarOperacion(almacen.id, false); }
  }

  async eliminar(almacen: Almacen): Promise<void> {
    if (this.loading() || this.errorMessage() || this.cambiandoEstado() || !this.puedeEliminar()) return;
    this.marcarOperacion(almacen.id, true);
    try {
      await ejecutarMutacionListado({
        acciones: this.acciones,
        ocupado: this.cambiandoEstado,
        accion: 'EliminarLogico',
        confirmacion: {
          titulo: 'Eliminar almacén',
          mensaje: 'Se ocultará «' + almacen.codigo + ' · ' + almacen.nombre + '» sin borrar su historial.',
          tipo: 'peligro', confirmarTexto: 'Eliminar', cancelarTexto: 'Cancelar'
        },
        solicitud: () => this.almacenService.delete(almacen.id),
        validar: eliminacionRegistroConfirmada,
        alConfirmar: () => {
          if (this.almacenes().length === 1 && this.pagina > 1) this.pagina -= 1;
          this.snackBar.open('Almacén eliminado correctamente.', 'Cerrar', { duration: 3500 });
          this.cargar();
        },
        alFallar: error => {
          this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo eliminar el almacén.'), 'Cerrar', { duration: 5000 });
          this.cargar();
        }
      });
    } finally { this.marcarOperacion(almacen.id, false); }
  }

  private marcarOperacion(id: number, activo: boolean): void {
    const ids = new Set(this.operandoIds());
    if (activo) ids.add(id);
    else ids.delete(id);
    this.operandoIds.set(ids);
  }
}
