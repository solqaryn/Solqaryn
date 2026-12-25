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
import { Almacen } from '../../core/models/almacen.model';
import { TipoUbicacionAlmacenOpcion, UbicacionAlmacen } from '../../core/models/ubicacion-almacen.model';
import { AlmacenService } from '../../services/almacen.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';

type EstadoFiltro = 'todos' | 'activas' | 'inactivas';
type PadreFiltro = 'todos' | 'raiz' | number;

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-ubicaciones-almacen-list',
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
  templateUrl: './ubicaciones-almacen-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './ubicaciones-almacen-list.component.scss'
})
export class UbicacionesAlmacenListComponent implements OnInit, OnDestroy {
  private readonly galeriaTenant = inject(TenantContextService);
  private readonly contextoInicial = this.galeriaTenant.contextoVerificado();
  private contextoVigente(): boolean {
    return !!this.contextoInicial && this.contextoInicial === this.galeriaTenant.contextoVerificado() && this.permisosRuntime.puede('UbicacionesAlmacen', 'Ver');
  }
  readonly galeriaEmpresa = computed(() => this.galeriaTenant.contextoVerificado()?.empresaId ?? null);
  private readonly acciones = crearAccionesInstitucionales('UbicacionesAlmacen');
  readonly cambiandoEstado = signal(false);
  async abrirEditor(id?: number): Promise<void> {
    if (!this.contextoVigente() || this.cambiandoEstado() || this.loading() || this.errorMessage()) return;
    if (await this.acciones.abrir(() => import('./ubicacion-almacen-form.component').then(m => m.UbicacionAlmacenFormComponent), 'l', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly ubicaciones = signal<UbicacionAlmacen[]>([]);
  readonly almacenes = signal<Almacen[]>([]);
  readonly padresDisponibles = signal<UbicacionAlmacen[]>([]);
  readonly tipos = signal<TipoUbicacionAlmacenOpcion[]>([]);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);
  readonly loading = signal(true);
  readonly loadingCatalogos = signal(true);
  readonly catalogosError = signal<string | null>(null);
  readonly padresError = signal<string | null>(null);
  readonly loadingPadres = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly operandoIds = signal<Set<number>>(new Set<number>());

  readonly puedeCrear = computed(() => this.permisosRuntime.puede('UbicacionesAlmacen', 'Crear'));
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('UbicacionesAlmacen', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('UbicacionesAlmacen', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('UbicacionesAlmacen', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('UbicacionesAlmacen', 'EliminarLogico'));

  buscar = '';
  estado: EstadoFiltro = 'todos';
  almacenId: number | null = null;
  padreFiltro: PadreFiltro = 'todos';
  tipo = '';
  pagina = 1;
  tamanoPagina = 10;

  private readonly searchSubject = new Subject<string>();
  private readonly destroy$ = new Subject<void>();
  private consulta?: Subscription;
  private consultaCatalogos?: Subscription;
  private consultaPadres?: Subscription;

  constructor(
    private ubicacionService: UbicacionAlmacenService,
    private almacenService: AlmacenService,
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
    this.consultaPadres?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  cargar(): void {
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.ubicaciones.set([]);
    this.total.set(0);
    this.totalPaginas.set(0);

    const padreId = typeof this.padreFiltro === 'number' ? this.padreFiltro : undefined;
    if (!this.contextoVigente()) {
      this.falloConsulta('El contexto de empresa ya no está autorizado.');
      return;
    }
    this.consulta = this.ubicacionService.buscar({
      buscar: this.buscar,
      almacenId: this.almacenId ?? undefined,
      ubicacionPadreId: padreId,
      soloRaiz: this.padreFiltro === 'raiz',
      tipo: this.tipo || undefined,
      activa: this.estado === 'activas' ? true : this.estado === 'inactivas' ? false : undefined,
      pagina: this.pagina,
      tamanoPagina: this.tamanoPagina
    }).subscribe({
      next: (res) => {
        if (!this.contextoVigente() || res?.success !== true || !Array.isArray(res.data?.items) ||
            !res.data.items.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.codigo === 'string' && !!r.codigo.trim() && typeof r.nombre === 'string' &&
              !!r.nombre.trim() && typeof r.tipo === 'string' && !!r.tipo.trim() && typeof r.activa === 'boolean' &&
              Number.isSafeInteger(r.almacenId) && r.almacenId > 0 && (r.ubicacionPadreId == null || (Number.isSafeInteger(r.ubicacionPadreId) && r.ubicacionPadreId > 0 && r.ubicacionPadreId !== r.id))) ||
            new Set(res.data.items.map(r => r.id)).size !== res.data.items.length ||
            res.data.total < res.data.items.length ||
            !Number.isInteger(res.data.total) || res.data.total < 0 ||
            !Number.isInteger(res.data.totalPaginas) || res.data.totalPaginas < 0 ||
            !Number.isInteger(res.data.pagina) || res.data.pagina < 1 ||
            !Number.isInteger(res.data.tamanoPagina) || res.data.tamanoPagina < 1) {
          this.falloConsulta(res?.message?.trim() || 'No se pudieron cargar las ubicaciones internas.');
          return;
        }
        this.ubicaciones.set(res.data.items);
        this.total.set(res.data.total);
        this.totalPaginas.set(res.data.totalPaginas);
        this.pagina = res.data.pagina;
        this.tamanoPagina = res.data.tamanoPagina;
        this.loading.set(false);
      },
      error: () => this.falloConsulta('No se pudieron cargar las ubicaciones internas.')
    });
  }

  private falloConsulta(message: string): void {
    this.ubicaciones.set([]);
    this.total.set(0);
    this.totalPaginas.set(0);
    this.errorMessage.set(message);
    this.loading.set(false);
  }

  cargarCatalogos(): void {
    this.consultaCatalogos?.unsubscribe();
    this.loadingCatalogos.set(true);
    this.catalogosError.set(null);
    this.almacenes.set([]);
    this.tipos.set([]);
    if (!this.contextoVigente()) {
      this.falloCatalogos();
      return;
    }
    this.consultaCatalogos = forkJoin({
      almacenes: this.almacenService.getActivos(),
      tipos: this.ubicacionService.getTipos()
    }).subscribe({
      next: ({ almacenes, tipos }) => {
        if (!this.contextoVigente() || almacenes?.success !== true || !Array.isArray(almacenes.data) ||
            !almacenes.data.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.codigo === 'string' && !!r.codigo.trim() && typeof r.nombre === 'string' &&
              !!r.nombre.trim() && r.activo === true) ||
            new Set(almacenes.data.map(r => r.id)).size !== almacenes.data.length ||
            tipos?.success !== true || !Array.isArray(tipos.data) || !tipos.data.length ||
            !tipos.data.every(t => t && typeof t.codigo === 'string' && !!t.codigo.trim() &&
              typeof t.nombre === 'string' && !!t.nombre.trim()) ||
            new Set(tipos.data.map(t => t.codigo)).size !== tipos.data.length) {
          this.falloCatalogos();
          return;
        }
        this.almacenes.set(almacenes.data);
        this.tipos.set(tipos.data);
        this.loadingCatalogos.set(false);
        if ((this.almacenId !== null && !almacenes.data.some(r => r.id === this.almacenId)) ||
            (this.tipo && !tipos.data.some(t => t.codigo === this.tipo))) {
          if (this.almacenId !== null && !almacenes.data.some(r => r.id === this.almacenId)) this.almacenId = null;
          if (this.tipo && !tipos.data.some(t => t.codigo === this.tipo)) this.tipo = '';
          this.onAlmacenChange();
        }
      },
      error: () => this.falloCatalogos()
    });
  }

  private falloCatalogos(): void {
    this.almacenes.set([]);
    this.tipos.set([]);
    this.loadingCatalogos.set(false);
    this.catalogosError.set('No se pudieron cargar los catálogos de ubicaciones.');
  }

  onSearchChange(value: string): void {
    this.buscar = value;
    this.searchSubject.next(value.trim());
  }

  onAlmacenChange(): void {
    this.cancelarConsultaPadres();
    this.padreFiltro = 'todos';
    this.padresDisponibles.set([]);
    this.pagina = 1;
    if (this.almacenId) this.cargarPadres(this.almacenId);
    this.cargar();
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    this.cancelarConsultaPadres();
    this.buscar = '';
    this.estado = 'todos';
    this.almacenId = null;
    this.padreFiltro = 'todos';
    this.tipo = '';
    this.padresDisponibles.set([]);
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

  puedeCambiarEstado(ubicacion: UbicacionAlmacen): boolean {
    return this.contextoVigente() && (ubicacion.activa ? this.puedeDesactivar() : this.puedeActivar());
  }

  estaOperando(id: number): boolean {
    return this.operandoIds().has(id);
  }

  async toggleActiva(ubicacion: UbicacionAlmacen, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = ubicacion.activa;
    if (this.loading() || this.errorMessage() || this.cambiandoEstado() || !this.puedeCambiarEstado(ubicacion)) return;
    const accion = ubicacion.activa ? 'Desactivar' : 'Activar';
    this.marcarOperacion(ubicacion.id, true);
    try {
      await ejecutarMutacionListado({
        acciones: this.acciones,
        ocupado: this.cambiandoEstado,
        accion,
        confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + ubicacion.nombre + '»?', confirmarTexto: accion },
        solicitud: () => ubicacion.activa ? this.ubicacionService.desactivar(ubicacion.id) : this.ubicacionService.activar(ubicacion.id),
        validar: datos => estadoRegistroConfirmado(datos, ubicacion.id, 'activa', !ubicacion.activa),
        alConfirmar: () => { if (this.almacenId) this.cargarPadres(this.almacenId); this.cargar(); },
        alFallar: error => {
          this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo confirmar el cambio de estado.'), 'Cerrar', { duration: 5000 });
          if (this.almacenId) this.cargarPadres(this.almacenId);
          this.cargar();
        }
      });
    } finally { this.marcarOperacion(ubicacion.id, false); }
  }

  async eliminar(ubicacion: UbicacionAlmacen): Promise<void> {
    if (this.loading() || this.errorMessage() || this.cambiandoEstado() || !this.puedeEliminar()) return;
    this.marcarOperacion(ubicacion.id, true);
    try {
      await ejecutarMutacionListado({
        acciones: this.acciones,
        ocupado: this.cambiandoEstado,
        accion: 'EliminarLogico',
        confirmacion: {
          titulo: 'Eliminar ubicación',
          mensaje: 'Se ocultará «' + ubicacion.codigo + ' · ' + ubicacion.nombre + '» sin borrar su historial. Si tiene ubicaciones hijas no eliminadas, la operación será rechazada.',
          tipo: 'peligro', confirmarTexto: 'Eliminar', cancelarTexto: 'Cancelar'
        },
        solicitud: () => this.ubicacionService.delete(ubicacion.id),
        validar: eliminacionRegistroConfirmada,
        alConfirmar: () => {
          if (this.ubicaciones().length === 1 && this.pagina > 1) this.pagina -= 1;
          this.snackBar.open('Ubicación eliminada correctamente.', 'Cerrar', { duration: 3500 });
          if (this.almacenId) this.cargarPadres(this.almacenId);
          this.cargar();
        },
        alFallar: error => {
          this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo eliminar la ubicación.'), 'Cerrar', { duration: 5000 });
          this.cargar();
        }
      });
    } finally { this.marcarOperacion(ubicacion.id, false); }
  }

  etiquetaPadre(ubicacion: UbicacionAlmacen): string {
    return ubicacion.ubicacionPadreId
      ? `${ubicacion.ubicacionPadreCodigo ?? '—'} · ${ubicacion.ubicacionPadreNombre ?? 'Padre'}`
      : 'Raíz';
  }

  private cancelarConsultaPadres(): void {
    this.consultaPadres?.unsubscribe();
    this.loadingPadres.set(false);
    this.padresError.set(null);
  }

  private cargarPadres(almacenId: number): void {
    this.cancelarConsultaPadres();
    this.loadingPadres.set(true);
    this.padresError.set(null);
    this.padresDisponibles.set([]);
    this.consultaPadres = this.ubicacionService.getActivas(almacenId).subscribe({
      next: (res) => {
        if (this.almacenId !== almacenId) return;
        if (!this.contextoVigente() || res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(p => p && Number.isSafeInteger(p.id) && p.id > 0 && p.almacenId === almacenId &&
              typeof p.codigo === 'string' && !!p.codigo.trim() && typeof p.nombre === 'string' &&
              !!p.nombre.trim() && p.activa === true) || new Set(res.data.map(p => p.id)).size !== res.data.length) {
          this.falloPadres(almacenId);
          return;
        }
        this.padresDisponibles.set(res.data);
        if (typeof this.padreFiltro === 'number' && !res.data.some(padre => padre.id === this.padreFiltro)) {
          this.padreFiltro = 'todos';
          this.pagina = 1;
          this.cargar();
        }
        this.loadingPadres.set(false);
      },
      error: () => this.falloPadres(almacenId)
    });
  }

  reintentarPadres(): void {
    if (this.almacenId && this.contextoVigente() && !this.loadingPadres()) this.cargarPadres(this.almacenId);
  }

  private falloPadres(almacenId: number): void {
    if (this.almacenId !== almacenId) return;
    this.padresDisponibles.set([]);
    this.loadingPadres.set(false);
    this.padresError.set('No se pudieron cargar las ubicaciones padre.');
  }

  private marcarOperacion(id: number, activo: boolean): void {
    const ids = new Set(this.operandoIds());
    if (activo) ids.add(id);
    else ids.delete(id);
    this.operandoIds.set(ids);
  }
}
