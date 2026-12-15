import { MatIconModule } from '@angular/material/icon';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute } from '@angular/router';
import { Subject, debounceTime, defaultIfEmpty, finalize, map, of, switchMap, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import {
  CreateCuentaBancariaDto,
  CuentaBancaria,
  CuentaBancariaQueryFilter,
  EstadoCuentaBancaria,
  UpdateCuentaBancariaDto
} from '../../core/models/cuenta-bancaria';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { CuentaBancariaService } from '../../core/services/cuenta-bancaria.service';

interface CuentasBancariasNavigationState {
  search: string;
  estadoFilter: EstadoCuentaBancaria | null;
}

interface ImportacionMovimientoDto {
  fechaOperacion: string;
  monto: number;
  referenciaExterna: string;
  descripcion: string;
  identificadorExternoTransaccion: string;
}

interface ImportacionEstadoCuentaDto {
  cuentaBancariaId: number;
  idempotencyKey: string;
  movimientos: ImportacionMovimientoDto[];
}

interface MatchDto {
  movimientoInternoId: number;
  identificadorExternoTransaccion: string;
}

interface RegistrarMatchesDto {
  cuentaBancariaId: number;
  idempotencyKey: string;
  matches: MatchDto[];
}

@Component({
  selector: 'app-cuentas-bancarias',
  standalone: true,
  imports: [ConsultaRegistroDirective, MatIconModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatTableModule,
    MatProgressSpinnerModule,
    MatPaginatorModule
  ],
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  templateUrl: './cuentas-bancarias.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./cuentas-bancarias.component.scss']
})
export class CuentasBancariasComponent implements OnInit {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly cuentaService = inject(CuentaBancariaService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private readonly route = inject(ActivatedRoute);
  private readonly navigationState = inject(ListNavigationStateService);
  private readonly searchSubject = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);
  private carga?: Subscription;
  private mutacion?: Subscription;
  private conciliacion?: Subscription;
  private secuenciaCarga = 0;
  private readonly http = inject(HttpClient, { optional: true });

  private readonly datosCuentas = signal<CuentaBancaria[]>([]);
  readonly cuentas = computed(() => this.contextoVigente() ? this.datosCuentas() : []);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(50);
  readonly mostrarFormulario = signal(false);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly puedeCrear = () => this.contextoVigente() && this.permisos.puede('Finanzas', 'Crear');
  readonly puedeImportar = () => this.contextoVigente() && this.permisos.puede('Finanzas', 'Importar');
  readonly puedeEditar = () => this.contextoVigente() && this.permisos.puede('Finanzas', 'Editar');
  readonly puedeActivar = () => this.contextoVigente() && this.permisos.puede('Finanzas', 'Activar');
  readonly puedeDesactivar = () => this.contextoVigente() && this.permisos.puede('Finanzas', 'Desactivar');
  readonly cuentaEnEdicion = signal<CuentaBancaria | null>(null);
  readonly columnasMostradas = ['nombre', 'numeroCuenta', 'moneda', 'estado', 'acciones'];
  readonly errorMessage = signal<string | null>(null);
  readonly reconLoading = signal(false);
  readonly reconSubmitting = signal(false);
  readonly reconError = signal<string | null>(null);
  readonly reconSuccess = signal(false);
  readonly reconEmpty = signal(false);
  readonly reconSelectedAccount = signal<CuentaBancaria | null>(null);
  readonly reconMovementRows = signal<ImportacionMovimientoDto[]>([]);
  readonly reconMatchRows = signal<MatchDto[]>([]);

  readonly ocupado = () => this.submitting() || this.reconSubmitting();

  contextoVigente(): boolean {
    return !!this.contextoInicial && this.tenant.contextoVerificado() === this.contextoInicial && this.permisos.puede('Finanzas', 'Ver');
  }

  search = '';
  estadoFilter: EstadoCuentaBancaria | null = null;

  private readonly navigationDefaults: CuentasBancariasNavigationState = {
    search: '',
    estadoFilter: null
  };

  readonly formulario = this.fb.group({
    bancoId: [0, [Validators.required, Validators.min(1)]],
    nombre: ['', Validators.required],
    numeroCuenta: ['', Validators.required],
    moneda: ['HNL', Validators.required],
    saldoInicial: [0, [Validators.required, Validators.min(0)]]
  });

  constructor() {
    this.searchSubject.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.aplicarFiltros());
    effect(() => {
      if (!this.mostrarFormulario()) {
        this.cuentaEnEdicion.set(null);
        this.formulario.reset({ moneda: 'HNL', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
      }
    });
    effect(() => {
      if (this.contextoVigente()) return;
      ++this.secuenciaCarga;
      this.carga?.unsubscribe();
      this.mutacion?.unsubscribe();
      this.conciliacion?.unsubscribe();
      this.datosCuentas.set([]);
      this.total.set(0);
      this.loading.set(false);
      this.mostrarFormulario.set(false);
      this.cuentaEnEdicion.set(null);
      this.formulario.reset({ moneda: 'HNL', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
      this.limpiarConciliacion();
      this.errorMessage.set(null);
    });
  }

  ngOnInit(): void {

    const state = this.navigationState.restore<CuentasBancariasNavigationState>(
      'cuentas-bancarias',
      this.route,
      this.navigationDefaults
    );
    this.search = state.search;
    this.estadoFilter = state.estadoFilter;

    this.cargarCuentas();
  }

  cargarCuentas(): void {
    const secuencia = ++this.secuenciaCarga;
    this.carga?.unsubscribe();
    this.datosCuentas.set([]);
    this.total.set(0);
    this.errorMessage.set(null);
    if (!this.contextoVigente()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    const filtros: CuentaBancariaQueryFilter = {
      page: this.page(),
      pageSize: this.pageSize(),
      searchTerm: this.search.trim() || undefined,
      estado: this.estadoFilter ?? undefined
    };
    const vigente = () => secuencia === this.secuenciaCarga && this.contextoVigente();
    const numero = this.page();
    const tamano = this.pageSize();
    this.carga = this.cuentaService.getAll(filtros).pipe(
      defaultIfEmpty(null),
      switchMap(res => {
        if (!vigente() || !paginaCoherente(res, numero, tamano)) {
          return of({ res: null, numero });
        }
        if (numero > Math.max(1, res.totalPages)) {
          return this.cuentaService.getAll({ ...filtros, page: 1 }).pipe(
            defaultIfEmpty(null),
            map(primera => ({ res: primera, numero: 1 }))
          );
        }
        return of({ res, numero });
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (vigente()) this.loading.set(false); })
    ).subscribe({
      next: ({ res, numero: recibida }) => {
        if (!vigente()) return;
        if (!paginaCoherente(res, recibida, tamano)) {
          this.errorMessage.set('La respuesta de cuentas bancarias no corresponde a la página solicitada.');
          return;
        }
        this.page.set(recibida);
        this.total.set(res.totalCount);
        this.datosCuentas.set(res.items);
        this.loading.set(false);
      },
      error: (err) => {
        if (!vigente()) return;
        this.errorMessage.set(this.extractErrorMessage(err, 'Ocurrió un error al cargar las cuentas.'));
      }
    });
    this.persistirEstado();
  }

  cambiarPagina(event: PageEvent): void {
    if (!this.contextoVigente() || this.ocupado() || this.loading() ||
        ![10, 25, 50, 100].includes(event.pageSize) ||
        !Number.isSafeInteger(event.pageIndex) || event.pageIndex < 0 ||
        event.pageIndex >= Math.max(1, Math.ceil(this.total() / event.pageSize))) return;
    this.pageSize.set(event.pageSize);
    this.page.set(event.pageIndex + 1);
    this.limpiarConciliacion();
    this.cargarCuentas();
  }

  onSearchChange(value: string): void {
    if (!this.contextoVigente() || this.ocupado()) return;
    this.limpiarConciliacion();
    this.search = value;
    ++this.secuenciaCarga;
    this.carga?.unsubscribe();
    this.datosCuentas.set([]);
    this.total.set(0);
    this.loading.set(true);
    this.searchSubject.next(value);
  }

  aplicarFiltros(): void {
    if (!this.contextoVigente() || this.ocupado()) return;
    this.page.set(1);
    this.limpiarConciliacion();
    this.cargarCuentas();
  }

  limpiarFiltros(): void {
    if (!this.contextoVigente() || this.ocupado()) return;
    this.search = '';
    this.estadoFilter = null;
    this.navigationState.clear('cuentas-bancarias');
    this.aplicarFiltros();
  }

  guardarCuenta(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    if (!this.contextoVigente() || this.ocupado() || !this.mostrarFormulario()) return;
    if (this.cuentaEnEdicion()
      ? (!this.puedeEditar() || !this.permisos.puede('Finanzas', 'Editar'))
      : (!this.puedeCrear() || !this.permisos.puede('Finanzas', 'Crear'))) return;

    this.errorMessage.set(null);
    this.submitting.set(true);
    const formValue = this.formulario.getRawValue();
    const cuentaEditada = this.cuentaEnEdicion();

    if (cuentaEditada) {
      if (!this.cuentas().some(c => c.id === cuentaEditada.id)) {
        this.submitting.set(false);
        this.errorMessage.set('La cuenta ya no pertenece a la consulta vigente.');
        return;
      }
      const dto: UpdateCuentaBancariaDto = { nombre: formValue.nombre };
      this.mutacion = this.cuentaService.update(cuentaEditada.id, dto)
        .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
        .subscribe({
          next: () => {
            if (!this.contextoVigente()) return;
            this.mostrarFormulario.set(false);
            this.cuentaEnEdicion.set(null);
            this.formulario.reset({ moneda: 'HNL', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
            this.cargarCuentas();
          },
          error: (err) => { if (this.contextoVigente()) this.errorMessage.set(this.extractErrorMessage(err, 'Ocurrió un error al actualizar la cuenta.')); }
        });
      return;
    }

    const dto: CreateCuentaBancariaDto = formValue;
    this.mutacion = this.cuentaService.create(dto)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          if (!this.contextoVigente()) return;
          this.mostrarFormulario.set(false);
          this.formulario.reset({ moneda: 'HNL', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
          this.cargarCuentas();
        },
        error: (err) => { if (this.contextoVigente()) this.errorMessage.set(this.extractErrorMessage(err, 'Ocurrió un error al crear la cuenta.')); }
      });
  }

  editar(cuenta: CuentaBancaria): void {
    const actual = this.cuentas().find(c => c.id === cuenta.id);
    if (!this.puedeEditar() || this.ocupado() || !actual) return;
    cuenta = actual;
    this.limpiarConciliacion();
    this.cuentaEnEdicion.set(cuenta);
    this.formulario.patchValue({
      nombre: cuenta.nombre,
      numeroCuenta: cuenta.numeroCuenta,
      moneda: cuenta.moneda,
      saldoInicial: cuenta.saldoInicial,
      bancoId: cuenta.bancoId
    });
    this.mostrarFormulario.set(true);
  }

  activar(cuenta: CuentaBancaria): void {
    this.cambiarEstado(cuenta, true);
  }

  desactivar(cuenta: CuentaBancaria): void {
    this.cambiarEstado(cuenta, false);
  }

  private cambiarEstado(cuenta: CuentaBancaria, activar: boolean): void {
    const actual = this.cuentas().find(c => c.id === cuenta.id);
    if (!actual || this.ocupado() || this.mostrarFormulario() ||
        (activar ? !this.puedeActivar() || actual.estado !== EstadoCuentaBancaria.Inactiva
                 : !this.puedeDesactivar() || actual.estado !== EstadoCuentaBancaria.Activa)) return;
    this.errorMessage.set(null);
    this.submitting.set(true);
    const solicitud = activar ? this.cuentaService.activar(actual.id) : this.cuentaService.desactivar(actual.id);
    this.mutacion = solicitud.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.submitting.set(false))
    ).subscribe({
      next: () => { if (this.contextoVigente()) { this.limpiarConciliacion(); this.cargarCuentas(); } },
      error: (err) => {
        if (this.contextoVigente()) this.errorMessage.set(this.extractErrorMessage(err, activar
          ? 'Ocurrió un error al activar la cuenta.' : 'Ocurrió un error al desactivar la cuenta.'));
      }
    });
  }

  seleccionarCuentaParaConciliacion(cuenta: CuentaBancaria): void {
    if (this.ocupado() || this.mostrarFormulario() || (!this.puedeImportar() && !this.puedeCrear())) return;
    const actual = this.cuentas().find(c => c.id === cuenta.id);
    if (!actual) return;
    this.limpiarConciliacion();
    this.reconSelectedAccount.set(actual);
  }

  cerrarConciliacion(): void {
    if (!this.ocupado()) this.limpiarConciliacion();
  }

  private limpiarConciliacion(): void {
    this.reconSelectedAccount.set(null);
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconEmpty.set(false);
    this.reconMovementRows.set([]);
    this.reconMatchRows.set([]);
  }

  importarEstadoCuenta(idempotencyKey: string, movimientos: ImportacionMovimientoDto[]): void {
    if (!this.puedeImportar() || !this.permisos.puede('Finanzas', 'Importar') || !this.http || this.ocupado()) return;
    const cuenta = this.reconSelectedAccount();
    if (!cuenta || !this.cuentas().some(c => c.id === cuenta.id)) return;

    this.reconSubmitting.set(true);
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconEmpty.set(false);
    this.reconMovementRows.set([]);
    this.reconMatchRows.set([]);

    const dto: ImportacionEstadoCuentaDto = {
      cuentaBancariaId: cuenta.id,
      idempotencyKey,
      movimientos
    };

    this.conciliacion = this.http.post<void>(`${environment.apiUrl}/conciliaciones-bancarias/importaciones-estado-cuenta`, dto)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.reconSubmitting.set(false)))
      .subscribe({
        next: () => {
          if (!this.contextoVigente() || this.reconSelectedAccount()?.id !== cuenta.id) return;
          this.reconSuccess.set(true);
          this.reconMovementRows.set(movimientos);
          this.reconEmpty.set(movimientos.length === 0);
        },
        error: (err) => { if (this.contextoVigente() && this.reconSelectedAccount()?.id === cuenta.id) this.reconError.set(this.extractErrorMessage(err, 'Error al importar estado de cuenta.')); }
      });
  }

  registrarMatches(idempotencyKey: string, matches: MatchDto[]): void {
    if (!this.puedeCrear() || !this.permisos.puede('Finanzas', 'Crear') || !this.http || this.ocupado()) return;
    const cuenta = this.reconSelectedAccount();
    if (!cuenta || !this.cuentas().some(c => c.id === cuenta.id)) return;

    this.reconSubmitting.set(true);
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconEmpty.set(false);
    this.reconMovementRows.set([]);
    this.reconMatchRows.set([]);

    const dto: RegistrarMatchesDto = {
      cuentaBancariaId: cuenta.id,
      idempotencyKey,
      matches
    };

    this.conciliacion = this.http.post<void>(`${environment.apiUrl}/conciliaciones-bancarias/matches`, dto)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.reconSubmitting.set(false)))
      .subscribe({
        next: () => {
          if (!this.contextoVigente() || this.reconSelectedAccount()?.id !== cuenta.id) return;
          this.reconSuccess.set(true);
          this.reconMatchRows.set(matches);
          this.reconEmpty.set(matches.length === 0);
        },
        error: (err) => { if (this.contextoVigente() && this.reconSelectedAccount()?.id === cuenta.id) this.reconError.set(this.extractErrorMessage(err, 'Error al registrar matches.')); }
      });
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse && typeof err.error?.detail === 'string' && err.error.detail.trim().length > 0) {
      return err.error.detail.trim();
    }
    return fallback;
  }

  private persistirEstado(): void {
    const state: CuentasBancariasNavigationState = {
      search: this.search,
      estadoFilter: this.estadoFilter
    };
    this.navigationState.persist('cuentas-bancarias', this.route, state, this.navigationDefaults);
  }
}
