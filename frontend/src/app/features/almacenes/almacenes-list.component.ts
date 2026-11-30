import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { firstValueFrom } from 'rxjs';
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
  imports: [RegistroGaleriaComponent, ConsultaRegistroDirective,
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
  readonly galeriaEmpresa = computed(() => this.galeriaTenant.contextoVerificado()?.empresaId ?? null);
  private readonly acciones = crearAccionesInstitucionales('Almacenes');
  readonly cambiandoEstado = signal(false);
  async abrirEditor(id?: number): Promise<void> {
    if (await this.acciones.abrir(() => import('./almacen-form.component').then(m => m.AlmacenFormComponent), 'l', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly almacenes = signal<Almacen[]>([]);
  readonly sucursales = signal<Sucursal[]>([]);
  readonly tipos = signal<TipoAlmacenOpcion[]>([]);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);
  readonly loading = signal(true);
  readonly loadingCatalogos = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly operandoIds = signal<Set<number>>(new Set<number>());

  readonly puedeCrear = signal(false);
  readonly puedeEditar = signal(false);
  readonly puedeActivar = signal(false);
  readonly puedeDesactivar = signal(false);
  readonly puedeEliminar = signal(false);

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
    this.puedeCrear.set(this.permisosRuntime.puede('Almacenes', 'Crear'));
    this.puedeEditar.set(this.permisosRuntime.puede('Almacenes', 'Editar'));
    this.puedeActivar.set(this.permisosRuntime.puede('Almacenes', 'Activar'));
    this.puedeDesactivar.set(this.permisosRuntime.puede('Almacenes', 'Desactivar'));
    this.puedeEliminar.set(this.permisosRuntime.puede('Almacenes', 'EliminarLogico'));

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

    this.consulta = this.almacenService.buscar({
      buscar: this.buscar,
      activo: this.estado === 'activos' ? true : this.estado === 'inactivos' ? false : undefined,
      sucursalId: this.sucursalId && this.sucursalId > 0 ? this.sucursalId : undefined,
      tipo: this.tipo || undefined,
      pagina: this.pagina,
      tamanoPagina: this.tamanoPagina
    }).subscribe({
      next: (res) => {
        if (res?.success !== true || !Array.isArray(res.data?.items) ||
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
    this.consultaCatalogos = forkJoin({
      sucursales: this.sucursalService.getActivas(),
      tipos: this.almacenService.getTipos()
    }).subscribe({
      next: ({ sucursales, tipos }) => {
        this.sucursales.set(sucursales.data);
        this.tipos.set(tipos.data);
        this.loadingCatalogos.set(false);
      },
      error: (err) => {
        this.sucursales.set([]);
        this.tipos.set([]);
        this.loadingCatalogos.set(false);
        this.snackBar.open(err.error?.message ?? 'No se pudieron cargar los catálogos de almacenes.', 'Cerrar', { duration: 5000 });
      }
    });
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
    return !this.estaOperando(almacen.id) && (almacen.activo ? this.puedeDesactivar() : this.puedeActivar());
  }

  estaOperando(id: number): boolean {
    return this.operandoIds().has(id);
  }

  async toggleActivo(almacen: Almacen, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = almacen.activo;
    if (!this.puedeCambiarEstado(almacen) || this.cambiandoEstado()) return;
    this.cambiandoEstado.set(true);
    this.marcarOperacion(almacen.id, true);
    try {
      const accion = almacen.activo ? 'Desactivar' : 'Activar';
      if (!await this.acciones.confirmar(accion, { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + almacen.nombre + '»?', confirmarTexto: accion })) return;
      const res = await firstValueFrom(almacen.activo ? this.almacenService.desactivar(almacen.id) : this.almacenService.activar(almacen.id));
      this.almacenes.update(items => items.map(item => item.id === almacen.id ? res.data : item));
      
    } catch { this.snackBar.open('No se pudo cambiar el estado.', 'Cerrar', { duration: 5000 }); }
    finally { this.marcarOperacion(almacen.id, false); this.cambiandoEstado.set(false); }
  }

  async eliminar(almacen: Almacen): Promise<void> {
    if (this.estaOperando(almacen.id)) return;

    const confirmado = await this.acciones.confirmar('EliminarLogico', {
      titulo: 'Eliminar almacén',
      mensaje: `Se ocultará “${almacen.codigo} · ${almacen.nombre}” sin borrar su historial.`,
      tipo: 'peligro',
      confirmarTexto: 'Eliminar',
      cancelarTexto: 'Cancelar'
    });
    if (!confirmado) return;

    this.marcarOperacion(almacen.id, true);
    this.almacenService.delete(almacen.id).subscribe({
      next: () => {
        this.marcarOperacion(almacen.id, false);
        if (this.almacenes().length === 1 && this.pagina > 1) this.pagina -= 1;
        this.snackBar.open('Almacén eliminado correctamente.', 'Cerrar', { duration: 3500 });
        this.cargar();
      },
      error: (err) => {
        this.marcarOperacion(almacen.id, false);
        this.snackBar.open(err.error?.message ?? 'No se pudo eliminar el almacén.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  private marcarOperacion(id: number, activo: boolean): void {
    const ids = new Set(this.operandoIds());
    if (activo) ids.add(id);
    else ids.delete(id);
    this.operandoIds.set(ids);
  }
}
