import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { configurarModal } from '../../shared/modal-institucional/modal-institucional';
import { debounceTime, Subject, forkJoin, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FinanzasService } from '../../services/finanzas.service';
import { FinanzasResumen, MovimientoFinanciero, RevisionFinanciera } from '../../core/models/finanzas.model';
import { AnularDialogComponent } from '../../shared/anular-dialog.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { MetodoPagoSelectComponent } from '../../shared/metodo-pago-select/metodo-pago-select.component';

type FiltroTipoMovimiento = 'todos' | 'Ingreso' | 'Egreso' | 'Ajuste';
type OrdenMovimientoFinanciero = 'fecha' | 'concepto' | 'tipo' | 'monto';

@Component({
  selector: 'app-finanzas',
  standalone: true,
  imports: [ConsultaRegistroDirective,
    CommonModule, FormsModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatDialogModule, MetodoPagoSelectComponent
  ],
  templateUrl: './finanzas.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './finanzas.component.scss'
})
export class FinanzasComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private carga = 0;
  readonly operacionPendiente = signal(false);
  readonly error = signal<string | null>(null);
  private readonly permisosRuntime = inject(PermisosRuntimeService);

  readonly resumen = signal<FinanzasResumen | null>(null);
  readonly movimientos = signal<MovimientoFinanciero[]>([]);
  readonly revisiones = signal<RevisionFinanciera[]>([]);
  readonly loading = signal(true);
  readonly mostrarFormMovimiento = signal(false);
  readonly mostrarFormRevision = signal(false);
  readonly esAdministrador = this.permisosRuntime.esAdministrador;
  readonly puedeCrearMovimiento = signal(false);
  readonly puedeAnularMovimiento = signal(false);

  search = '';
  filtroTipo: FiltroTipoMovimiento = 'todos';
  sortBy: OrdenMovimientoFinanciero = 'fecha';
  sortDirection: 'asc' | 'desc' = 'desc';

  private movimientosOrigen: MovimientoFinanciero[] = [];
  private readonly navigationDefaults = { search: '', filtroTipo: 'todos', sortBy: 'fecha', sortDirection: 'desc' };
  private readonly searchSubject = new Subject<string>();

  readonly movimientoForm = this.fb.group({
    tipo: ['Egreso', Validators.required],
    categoria: ['GastoOperativo', Validators.required],
    concepto: ['', Validators.required],
    descripcion: [''],
    monto: [0, [Validators.required, Validators.min(0.01)]],
    metodoPago: ['Efectivo', Validators.required]
  });

  readonly revisionForm = this.fb.group({
    fechaDesde: ['', Validators.required],
    fechaHasta: ['', Validators.required],
    estadoRevision: ['Revisado', Validators.required],
    observaciones: ['']
  });

  constructor(
    private finanzasService: FinanzasService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private navigationState: ListNavigationStateService
  ) {
    this.searchSubject.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.aplicarFiltrosMovimientos());
  }

  ngOnInit(): void {
    const state = this.navigationState.restore('finanzas', this.route, this.navigationDefaults);
    this.search = state.search;
    this.filtroTipo = ['todos', 'Ingreso', 'Egreso', 'Ajuste'].includes(state.filtroTipo)
      ? state.filtroTipo as FiltroTipoMovimiento
      : 'todos';
    this.sortBy = ['fecha', 'concepto', 'tipo', 'monto'].includes(state.sortBy)
      ? state.sortBy as OrdenMovimientoFinanciero
      : 'fecha';
    this.sortDirection = state.sortDirection === 'asc' ? 'asc' : 'desc';

    this.puedeCrearMovimiento.set(this.permisosRuntime.puede('Finanzas', 'Crear'));
    this.puedeAnularMovimiento.set(this.permisosRuntime.puede('Finanzas', 'Anular'));
    this.persistirEstado();
    this.cargarTodo();
  }

  cargarTodo(): void {
    const carga = ++this.carga;
    this.loading.set(true);
    this.error.set(null);
    this.resumen.set(null);
    this.movimientosOrigen = [];
    this.movimientos.set([]);
    this.revisiones.set([]);
    if (!this.esAdministrador()) this.mostrarFormRevision.set(false);

    forkJoin({
      resumen: this.finanzasService.getResumen(),
      movimientos: this.finanzasService.getMovimientos(),
      revisiones: this.esAdministrador() ? this.finanzasService.getRevisiones() : of(null)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({resumen, movimientos, revisiones}) => {
        if (carga !== this.carga) return;
        if (!resumen.success || !resumen.data || !movimientos.success || !Array.isArray(movimientos.data) ||
            (revisiones !== null && (!revisiones.success || !Array.isArray(revisiones.data)))) {
          this.error.set('No se confirmó la información financiera. Reintenta la consulta.');
          this.loading.set(false);
          return;
        }
        this.resumen.set(resumen.data);
        this.movimientosOrigen = movimientos.data;
        this.revisiones.set(revisiones?.data ?? []);
        this.aplicarFiltrosMovimientos();
        this.loading.set(false);
      },
      error: () => {
        if (carga !== this.carga) return;
        this.error.set('No se pudo cargar la información financiera. Reintenta la consulta.');
        this.loading.set(false);
      }
    });
  }

  onSearchChange(value: string): void {
    this.search = value;
    this.searchSubject.next(value);
  }

  aplicarFiltrosMovimientos(): void {
    const term = this.search.trim().toLowerCase();
    let data = this.movimientosOrigen.filter((m) => {
      const coincideTipo = this.filtroTipo === 'todos' || m.tipo === this.filtroTipo;
      if (!coincideTipo) return false;
      if (!term) return true;
      return [m.concepto, m.categoria, m.descripcion, m.metodoPago, m.moduloOrigen, m.creadoPorNombreUsuario]
        .some((value) => value?.toLowerCase().includes(term));
    });

    const direction = this.sortDirection === 'asc' ? 1 : -1;
    data = data.sort((a, b) => {
      if (this.sortBy === 'concepto') return a.concepto.localeCompare(b.concepto, 'es', { sensitivity: 'base' }) * direction;
      if (this.sortBy === 'tipo') return a.tipo.localeCompare(b.tipo, 'es', { sensitivity: 'base' }) * direction;
      if (this.sortBy === 'monto') return (a.monto - b.monto) * direction;
      return (Date.parse(a.fecha) - Date.parse(b.fecha)) * direction;
    });

    this.movimientos.set(data);
    this.persistirEstado();
  }

  limpiarFiltrosMovimientos(): void {
    this.navigationState.clear('finanzas');
    this.search = '';
    this.filtroTipo = 'todos';
    this.sortBy = 'fecha';
    this.sortDirection = 'desc';
    this.aplicarFiltrosMovimientos();
  }

  ordenarMovimientos(campo: OrdenMovimientoFinanciero): void {
    if (this.sortBy === campo) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = campo; this.sortDirection = campo === 'fecha' ? 'desc' : 'asc'; }
    this.aplicarFiltrosMovimientos();
  }

  onTipoMovimientoChange(tipo: string): void {
    if (tipo !== 'Egreso' && this.movimientoForm.controls.categoria.value === 'GastoOperativo') {
      this.movimientoForm.controls.categoria.setValue('Otro');
    }
  }

  onCategoriaMovimientoChange(categoria: string): void {
    if (categoria === 'GastoOperativo' && this.movimientoForm.controls.tipo.value !== 'Egreso') {
      this.movimientoForm.controls.tipo.setValue('Egreso');
    }
  }

  registrarMovimiento(): void {
    if (this.loading() || this.operacionPendiente() || !this.puedeCrearMovimiento() || this.movimientoForm.invalid) return;
    const value = this.movimientoForm.getRawValue();
    if (!value.tipo || !value.categoria || !value.concepto?.trim() || value.monto === null || !Number.isFinite(value.monto)) return;
    this.operacionPendiente.set(true);
    this.error.set(null);
    this.finanzasService.registrarManual({
      tipo: value.tipo, categoria: value.categoria, concepto: value.concepto.trim(),
      descripcion: value.descripcion?.trim() || undefined, monto: value.monto, metodoPago: value.metodoPago || undefined
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.operacionPendiente.set(false);
        if (!res.success || !res.data?.id) {
          this.error.set('No se confirmó el movimiento. Consulta los registros antes de reintentar.');
          return;
        }
        this.movimientoForm.reset({ tipo: 'Egreso', categoria: 'GastoOperativo', metodoPago: 'Efectivo' });
        this.mostrarFormMovimiento.set(false);
        this.cargarTodo();
      },
      error: () => this.falloOperacion()
    });
  }

  anularMovimiento(m: MovimientoFinanciero): void {
    if (this.loading() || this.operacionPendiente() || !this.puedeAnularMovimiento() || m.esAutomatico || m.estado === 'Anulado') return;
    this.operacionPendiente.set(true);
    this.error.set(null);
    const ref = this.dialog.open(AnularDialogComponent, configurarModal({
      data: { title: 'Anular movimiento', message: `¿Anular "${m.concepto}"?` }
    }));
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((motivo: string | undefined) => {
      if (!motivo?.trim() || !this.puedeAnularMovimiento()) {
        this.operacionPendiente.set(false);
        return;
      }
      this.finanzasService.anularMovimiento(m.id, motivo.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: res => {
          this.operacionPendiente.set(false);
          if (!res.success || res.data?.id !== m.id || res.data.estado !== 'Anulado') {
            this.error.set('No se confirmó la anulación. Consulta los registros antes de reintentar.');
            return;
          }
          this.cargarTodo();
        },
        error: () => this.falloOperacion()
      });
    });
  }

  registrarRevision(): void {
    if (this.loading() || this.operacionPendiente() || !this.esAdministrador() || !this.puedeCrearMovimiento() || this.revisionForm.invalid) return;
    const value = this.revisionForm.getRawValue();
    if (!value.fechaDesde || !value.fechaHasta || !value.estadoRevision) return;
    if (value.fechaHasta < value.fechaDesde) {
      this.error.set('La fecha final no puede ser anterior a la inicial.');
      return;
    }
    this.operacionPendiente.set(true);
    this.error.set(null);
    this.finanzasService.registrarRevision({
      fechaDesde: value.fechaDesde, fechaHasta: value.fechaHasta, estadoRevision: value.estadoRevision,
      observaciones: value.observaciones?.trim() || undefined
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.operacionPendiente.set(false);
        if (!res.success || !res.data?.id) {
          this.error.set('No se confirmó la revisión. Consulta los registros antes de reintentar.');
          return;
        }
        this.revisionForm.reset({ estadoRevision: 'Revisado' });
        this.mostrarFormRevision.set(false);
        this.cargarTodo();
      },
      error: () => this.falloOperacion()
    });
  }

  private falloOperacion(): void {
    this.operacionPendiente.set(false);
    this.error.set('No se confirmó la operación. Consulta los registros antes de reintentar.');
  }

  private persistirEstado(): void {
    this.navigationState.persist('finanzas', this.route, {
      search: this.search,
      filtroTipo: this.filtroTipo,
      sortBy: this.sortBy,
      sortDirection: this.sortDirection
    }, this.navigationDefaults);
  }
}
