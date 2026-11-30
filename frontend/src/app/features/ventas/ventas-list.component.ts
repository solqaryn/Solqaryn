import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { MatSnackBar } from '@angular/material/snack-bar';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { VentaService } from '../../services/venta.service';
import { Venta } from '../../core/models/venta.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-ventas-list',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, MatIconModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatPaginatorModule, FeedbackStateComponent, ProductoImagenComponent],
  templateUrl: './ventas-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './ventas-list.component.scss'
})
export class VentasListComponent implements OnInit, OnDestroy {
  private readonly acciones = crearAccionesInstitucionales('Ventas');
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  readonly puedeEditar = signal(false);
  readonly puedeEliminar = signal(false);
  readonly eliminandoId = signal<number | null>(null);

  async abrir(modo: 'Ver' | 'Crear' | 'Editar', id?: number): Promise<void> {
    const item = this.ventas().find(x => x.id === id);
    if (modo === 'Editar' && item?.estado !== 'Borrador') return;
    const actualizado = await this.acciones.abrir(
      modo === 'Ver'
        ? () => import('./venta-detail.component').then(m => m.VentaDetailComponent)
        : () => import('./venta-form.component').then(m => m.VentaFormComponent),
      'xl', modo, id
    );
    if (actualizado) this.cargar();
  }

  async eliminarBorrador(item: Venta): Promise<void> {
    if (item.estado !== 'Borrador' || !this.puedeEliminar() || this.eliminandoId() !== null) return;
    this.eliminandoId.set(item.id);
    const autorizado = await this.acciones.confirmar('EliminarLogico', {
      titulo: 'Eliminar borrador', mensaje: '¿Deseas eliminar el borrador ' + item.numeroVenta + '?',
      tipo: 'peligro', confirmarTexto: 'Eliminar'
    });
    if (!autorizado || this.ventas().find(x => x.id === item.id)?.estado !== 'Borrador') { this.eliminandoId.set(null); return; }
    this.ventaService.deleteBorrador(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.eliminandoId.set(null); this.cargar(); },
      error: err => { this.eliminandoId.set(null); this.snackBar.open(err.error?.message ?? 'No se pudo eliminar el borrador.', 'Cerrar', { duration: 5000 }); }
    });
  }

  readonly ventas = signal<Venta[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly totalCount = signal(0);
  readonly puedeCrear = signal(false);

  page = 1;
  pageSize = 10;
  search = '';
  sortBy = 'Fecha';
  sortDirection: 'asc' | 'desc' = 'desc';

  private readonly navigationDefaults = { page: 1, pageSize: 10, search: '', sortBy: 'Fecha', sortDirection: 'desc' };
  private readonly searchSubject = new Subject<string>();
  private readonly searchSubscription: Subscription;
  private consultaActual?: Subscription;
  private secuenciaConsulta = 0;

  constructor(
    private ventaService: VentaService,
    private permisosRuntime: PermisosRuntimeService,
    private route: ActivatedRoute,
    private navigationState: ListNavigationStateService
  ) {
    this.searchSubscription = this.searchSubject.pipe(debounceTime(350)).subscribe(() => { this.page = 1; this.cargar(); });
  }

  ngOnInit(): void {
    const state = this.navigationState.restore('ventas', this.route, this.navigationDefaults);
    this.page = Math.max(1, Math.trunc(state.page));
    this.pageSize = [10, 25, 50].includes(state.pageSize) ? state.pageSize : 10;
    this.search = state.search;
    this.sortBy = ['Fecha', 'ClienteNombre', 'Total'].includes(state.sortBy) ? state.sortBy : 'Fecha';
    this.sortDirection = state.sortDirection === 'asc' ? 'asc' : 'desc';
    this.puedeCrear.set(this.permisosRuntime.puede('Ventas', 'Crear'));
    this.puedeEditar.set(this.permisosRuntime.puede('Ventas', 'Editar'));
    this.puedeEliminar.set(this.permisosRuntime.puede('Ventas', 'EliminarLogico'));
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consultaActual?.unsubscribe();
    this.searchSubscription.unsubscribe();
    this.searchSubject.complete();
  }

  onSearchChange(value: string): void { this.search = value; this.searchSubject.next(value); }

  limpiarFiltros(): void {
    this.navigationState.clear('ventas');
    this.page = 1;
    this.pageSize = 10;
    this.search = '';
    this.sortBy = 'Fecha';
    this.sortDirection = 'desc';
    this.cargar();
  }

  ordenarPor(campo: 'Fecha' | 'ClienteNombre' | 'Total'): void {
    if (this.sortBy === campo) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = campo; this.sortDirection = campo === 'Fecha' ? 'desc' : 'asc'; }
    this.page = 1;
    this.cargar();
  }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.navigationState.persist('ventas', this.route, {
      page: this.page, pageSize: this.pageSize, search: this.search,
      sortBy: this.sortBy, sortDirection: this.sortDirection
    }, this.navigationDefaults);

    const secuencia = ++this.secuenciaConsulta;
    this.consultaActual?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.ventas.set([]);
    this.totalCount.set(0);
    this.consultaActual = this.ventaService.getPaged({ page: this.page, pageSize: this.pageSize, search: this.search, sortBy: this.sortBy, sortDirection: this.sortDirection })
      .subscribe({
        next: (res) => {
          if (secuencia !== this.secuenciaConsulta) return;
          if (!(res?.success === true && Array.isArray(res.data?.items) &&
            Number.isInteger(res.data.totalCount) && res.data.totalCount >= 0 &&
            Number.isInteger(res.data.page) && res.data.page > 0 &&
            Number.isInteger(res.data.pageSize) && res.data.pageSize > 0 &&
            Number.isInteger(res.data.totalPages) && res.data.totalPages >= 0 &&
            res.data.items.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.numeroVenta === 'string' && Array.isArray(item.detalles)))) {
            this.falloConsulta();
            return;
          }
          this.ventas.set(res.data.items);
          this.totalCount.set(res.data.totalCount);
          this.loading.set(false);
        },
        error: () => {
          if (secuencia === this.secuenciaConsulta) this.falloConsulta();
        }
      });
  }

  private falloConsulta(): void {
    this.ventas.set([]);
    this.totalCount.set(0);
    this.errorMessage.set('No se pudieron cargar las ventas.');
    this.loading.set(false);
  }

  onPageChange(event: PageEvent): void {
    if (this.loading() || this.errorMessage()) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }
}
