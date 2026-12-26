import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { MatSnackBar } from '@angular/material/snack-bar';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnDestroy, OnInit, signal, computed, effect, untracked, ChangeDetectionStrategy, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { debounceTime, Subject, Subscription, take, throwIfEmpty, firstValueFrom } from 'rxjs';
import { idComercial, paginaComercial } from '../../shared/detalle-documental/pagina-comercial';
import { eliminacionRegistroConfirmada } from '../../shared/modal-institucional/mutacion-listado';
import type { TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { CompraService } from '../../services/compra.service';
import { Compra } from '../../core/models/compra.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-compras-list',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, MatTooltipModule, CommonModule, FormsModule, MatIconModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatPaginatorModule, FeedbackStateComponent, ProductoImagenComponent],
  templateUrl: './compras-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './compras-list.component.scss'
})
export class ComprasListComponent implements OnInit, OnDestroy {
  private readonly acciones = crearAccionesInstitucionales('Compras');
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextoVista = signal<TenantContextoVerificado | null>(null);
  readonly puedeVer = computed(() => !!this.acciones.contexto() && this.permisosRuntime.puede('Compras', 'Ver'));
  readonly puedeEditar = computed(() => this.puedeVer() && this.permisosRuntime.puede('Compras', 'Editar'));
  readonly puedeEliminar = computed(() => this.puedeVer() && this.permisosRuntime.puede('Compras', 'EliminarLogico'));
  readonly eliminandoId = signal<number | null>(null);

  async abrir(modo: 'Ver' | 'Crear' | 'Editar', id?: number): Promise<void> {
    if (!this.puedeVer() || this.ocupado() || this.loading() || !this.permisosRuntime.puede('Compras', modo)) return;
    const item = this.compras().find(x => x.id === id);
    if (modo !== 'Crear' && (!idComercial(id) || !item)) return;
    if (modo === 'Editar' && item?.estado !== 'Borrador') return;
    const actualizado = await this.acciones.abrir(
      modo === 'Ver'
        ? () => import('./compra-detail.component').then(m => m.CompraDetailComponent)
        : () => import('./compra-form.component').then(m => m.CompraFormComponent),
      'xl', modo, id
    );
    if (actualizado) this.cargar();
  }

  async eliminarBorrador(item: Compra): Promise<void> {
    const inicial = this.acciones.contexto();
    const vigente = () => this.acciones.vigente(inicial, 'Ver') && this.acciones.vigente(inicial, 'EliminarLogico');
    if (!vigente() || this.ocupado() || this.loading() || !idComercial(item.id) ||
        this.compras().find(x => x.id === item.id)?.estado !== 'Borrador') return;
    this.eliminandoId.set(item.id);
    let reconciliar = false;
    let confirmado = false;
    try {
      const autorizado = await this.acciones.confirmar('EliminarLogico', {
        titulo: 'Eliminar borrador', mensaje: '¿Deseas eliminar el borrador ' + item.numeroCompra + '?',
        tipo: 'peligro', confirmarTexto: 'Eliminar'
      });
      if (!autorizado || !vigente() || this.compras().find(x => x.id === item.id)?.estado !== 'Borrador') return;
      reconciliar = true;
      const respuesta = await firstValueFrom(this.compraService.deleteBorrador(item.id).pipe(takeUntilDestroyed(this.destroyRef)));
      confirmado = respuesta?.success === true && eliminacionRegistroConfirmada(respuesta.data);
    } catch {
      // Una respuesta perdida no prueba si el servidor completó la operación.
      // No reenviar la escritura: reconciliar mediante una consulta independiente.
    } finally {
      this.eliminandoId.set(null);
      if (reconciliar && this.acciones.vigente(inicial, 'Ver')) {
        this.cargar();
        if (!confirmado && vigente()) this.snackBar.open('No se pudo confirmar la eliminación. Verifica el listado antes de reintentar.', 'Cerrar', { duration: 5000 });
      }
    }
  }

  ocupado(): boolean { return this.eliminandoId() !== null || this.acciones.pendiente(); }

  private readonly registros = signal<Compra[]>([]);
  readonly compras = computed(() => this.puedeVer() && this.contextoVista() === this.acciones.contexto() ? this.registros() : []);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly totalCount = signal(0);
  readonly puedeCrear = computed(() => this.puedeVer() && this.permisosRuntime.puede('Compras', 'Crear'));

  page = 1;
  pageSize = 10;
  search = '';
  sortBy = 'Fecha';
  sortDirection: 'asc' | 'desc' = 'desc';

  private readonly navigationDefaults = { page: 1, pageSize: 10, search: '', sortBy: 'Fecha', sortDirection: 'desc' };
  private readonly searchSubject = new Subject<number>();
  private readonly searchSubscription: Subscription;
  private consultaActual?: Subscription;
  private secuenciaConsulta = 0;

  constructor(
    private compraService: CompraService,
    private permisosRuntime: PermisosRuntimeService,
    private route: ActivatedRoute,
    private navigationState: ListNavigationStateService
  ) {
    this.searchSubscription = this.searchSubject.pipe(debounceTime(350)).subscribe(version => {
      if (version === this.secuenciaConsulta) this.cargar();
    });
    effect(() => {
      const contexto = this.acciones.contexto();
      const lectura = this.contextoVista();
      if (lectura && (contexto !== lectura || !this.puedeVer())) {
        untracked(() => {
          ++this.secuenciaConsulta;
          this.consultaActual?.unsubscribe();
          this.contextoVista.set(null);
          this.falloConsulta();
        });
      }
    });
  }

  ngOnInit(): void {
    const state = this.navigationState.restore('compras', this.route, this.navigationDefaults);
    this.page = idComercial(state.page) ? state.page : 1;
    this.pageSize = [10, 25, 50].includes(state.pageSize) ? state.pageSize : 10;
    this.search = state.search;
    this.sortBy = ['Fecha', 'ProveedorNombre', 'Total'].includes(state.sortBy) ? state.sortBy : 'Fecha';
    this.sortDirection = state.sortDirection === 'asc' ? 'asc' : 'desc';
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consultaActual?.unsubscribe();
    this.searchSubscription.unsubscribe();
    this.searchSubject.complete();
  }

  onSearchChange(value: string): void {
    if (this.ocupado() || !this.puedeVer()) return;
    this.search = value;
    this.page = 1;
    const version = ++this.secuenciaConsulta;
    this.consultaActual?.unsubscribe();
    this.registros.set([]);
    this.totalCount.set(0);
    this.errorMessage.set(null);
    this.loading.set(true);
    this.searchSubject.next(version);
  }

  limpiarFiltros(): void {
    if (this.ocupado() || !this.puedeVer()) return;
    this.navigationState.clear('compras');
    this.page = 1;
    this.pageSize = 10;
    this.search = '';
    this.sortBy = 'Fecha';
    this.sortDirection = 'desc';
    this.cargar();
  }

  ordenarPor(campo: 'Fecha' | 'ProveedorNombre' | 'Total'): void {
    if (this.ocupado() || !this.puedeVer()) return;
    if (this.sortBy === campo) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = campo; this.sortDirection = campo === 'Fecha' ? 'desc' : 'asc'; }
    this.page = 1;
    this.cargar();
  }

  cargar(): void {
    if (this.destroyRef.destroyed || this.ocupado()) return;
    const secuencia = ++this.secuenciaConsulta;
    this.consultaActual?.unsubscribe();
    const inicial = this.acciones.contexto();
    this.contextoVista.set(inicial);
    this.loading.set(true);
    this.errorMessage.set(null);
    this.registros.set([]);
    this.totalCount.set(0);
    const vigente = () => secuencia === this.secuenciaConsulta && this.acciones.vigente(inicial, 'Ver');
    const filtro = { page: this.page, pageSize: this.pageSize, search: this.search, sortBy: this.sortBy, sortDirection: this.sortDirection };
    if (!vigente() || !idComercial(filtro.page) || ![10,25,50].includes(filtro.pageSize)) {
      this.falloConsulta();
      return;
    }
    this.navigationState.persist('compras', this.route, filtro, this.navigationDefaults);
    const request = new Subscription();
    this.consultaActual = request;
    request.add(this.compraService.getPaged(filtro).pipe(take(1), throwIfEmpty(), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (secuencia !== this.secuenciaConsulta) return;
        if (!vigente()) { this.falloConsulta(); return; }
        const pagina = paginaComercial(res, filtro.page, filtro.pageSize, item =>
          typeof item.numeroCompra === 'string' && !!item.numeroCompra.trim() &&
          typeof item.proveedorNombre === 'string' && typeof item.fecha === 'string' && Number.isFinite(Date.parse(item.fecha)) &&
          typeof item.total === 'number' && Number.isFinite(item.total) && item.total >= 0 &&
          ['Borrador','Confirmada','Anulada'].includes(item.estado) &&
          Array.isArray(item.detalles) && item.detalles.every(d => !!d && idComercial(d.id) && idComercial(d.productoId) &&
            typeof d.productoNombre === 'string' && (d.productoVarianteId == null || idComercial(d.productoVarianteId))) &&
          new Set(item.detalles.map(d => d.id)).size === item.detalles.length);
        if (!pagina) { this.falloConsulta(); return; }
        if (filtro.page > 1 && filtro.page > pagina.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.registros.set(pagina.items);
        this.totalCount.set(pagina.totalCount);
        this.loading.set(false);
      },
      error: () => { if (secuencia === this.secuenciaConsulta) this.falloConsulta(); }
    }));
  }

  private falloConsulta(): void {
    this.registros.set([]);
    this.totalCount.set(0);
    this.errorMessage.set('No se pudieron cargar las compras.');
    this.loading.set(false);
  }

  onPageChange(event: PageEvent): void {
    if (this.loading() || this.errorMessage() || this.ocupado() || !this.puedeVer() ||
        ![10,25,50].includes(event.pageSize) || !Number.isSafeInteger(event.pageIndex) || event.pageIndex < 0 ||
        event.pageIndex >= Math.max(1, Math.ceil(this.totalCount() / event.pageSize))) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }
}
