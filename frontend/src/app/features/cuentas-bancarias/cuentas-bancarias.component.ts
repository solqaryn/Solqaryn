import {FormatoRegionalService} from "../../shared/localizacion/formato-regional.service";
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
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
import { Subject, firstValueFrom, debounceTime, defaultIfEmpty, finalize, map, of, switchMap, Subscription } from 'rxjs';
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

type PeriodoConciliacionVista = {id:number; cuentaBancariaId:number; estado:string; fechaInicio:string;
  saldoInicialBanco:number; saldoFinalBanco:number; saldoConciliado:number; diferencia:number};

@Component({
  selector: 'app-cuentas-bancarias',
  standalone: true,
  imports: [MatSlideToggleModule, MatTooltipModule, ConsultaRegistroDirective, MatIconModule,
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
  private readonly formatoRegional=inject(FormatoRegionalService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly cuentaService = inject(CuentaBancariaService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly alerts = inject(AppAlertService);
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
  readonly puedeCerrarPeriodo = () => this.contextoVigente() && this.permisos.puede('Finanzas','Cerrar');
  readonly puedeReabrirPeriodo = () => this.contextoVigente() && this.permisos.puede('Finanzas','Reabrir');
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
  readonly reconPeriodos = signal<PeriodoConciliacionVista[]>([]);
  readonly reconHistorialConsultado = signal(false);
  readonly puedeVerConciliacion = () => this.contextoVigente() && this.permisos.puede('Finanzas','Ver');
  readonly reconSelectedAccount = signal<CuentaBancaria | null>(null);
  readonly reconMovementRows = signal<ImportacionMovimientoDto[]>([]);
  readonly reconMatchRows = signal<MatchDto[]>([]);

  private readonly confirmandoOperacion = signal(false);
  readonly ocupado = () => this.submitting() || this.reconSubmitting() || this.reconLoading() || this.confirmandoOperacion();

  private async confirmarOperacion(titulo: string, mensaje: string, confirmarTexto: string, vigente: () => boolean): Promise<boolean> {
    if (this.ocupado() || !this.contextoVigente() || !vigente()) return false;
    this.confirmandoOperacion.set(true);
    try {
      const aceptado = await this.alerts.confirmar({ titulo, mensaje, confirmarTexto, cancelarTexto: 'Volver' });
      return aceptado === true && this.contextoVigente() && vigente();
    } catch { return false; }
    finally { this.confirmandoOperacion.set(false); }
  }

  contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial && this.tenant.contextoVerificado() === this.contextoInicial && this.permisos.puede('Finanzas', 'Ver');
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
    moneda: [this.formatoRegional.estado().moneda??'', Validators.required],
    saldoInicial: [0, [Validators.required, Validators.min(0)]]
  });

  constructor() {
    this.searchSubject.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.aplicarFiltros());
    effect(() => {
      if (!this.mostrarFormulario()) {
        this.cuentaEnEdicion.set(null);
        this.formulario.reset({ moneda: this.formatoRegional.estado().moneda??'', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
      }
    });
    effect(() => {
      if (this.contextoVigente()) return;
      ++this.secuenciaCarga;
      this.carga?.unsubscribe();
      this.mutacion?.unsubscribe();
      this.conciliacion?.unsubscribe();
      this.datosCuentas.set([]);
      this.unidadBase.set(null);
      this.total.set(0);
      this.loading.set(false);
      this.mostrarFormulario.set(false);
      this.cuentaEnEdicion.set(null);
      this.formulario.reset({ moneda: this.formatoRegional.estado().moneda??'', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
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

  async guardarCuenta(): Promise<void> {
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
    const datos = JSON.stringify(formValue);
    const aceptado = await this.alerts.confirmar({
      titulo: cuentaEditada ? 'Confirmar cambios' : 'Confirmar creación',
      mensaje: cuentaEditada ? '¿Actualizar el nombre de esta cuenta bancaria?' : '¿Registrar una cuenta bancaria?',
      detalle: cuentaEditada ? 'Se conservarán su número, moneda y saldo.' : 'Se registrará la cuenta y el saldo inicial indicado; no se realizará un cobro externo.',
      confirmarTexto: cuentaEditada ? 'Guardar cambios' : 'Crear'
    }).catch(() => false);
    if (aceptado !== true || !this.contextoVigente() || !this.mostrarFormulario() ||
        cuentaEditada !== this.cuentaEnEdicion() || (cuentaEditada ? !this.puedeEditar() : !this.puedeCrear()) ||
        this.formulario.invalid || datos !== JSON.stringify(this.formulario.getRawValue())) {
      this.submitting.set(false); return;
    }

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
            this.formulario.reset({ moneda: this.formatoRegional.estado().moneda??'', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
            this.cargarCuentas();
          },
          error: (err) => { if (this.contextoVigente()) this.errorMessage.set(this.extractErrorMessage(err, 'Ocurrió un error al actualizar la cuenta.')); }
        });
      return;
    }

    const unidad=this.unidadBase();
    if(!unidad||formValue.moneda!==unidad.codigo) {
      this.submitting.set(false);this.errorMessage.set('Consulta nuevamente la moneda base autorizada.');return;
    }
    const dto: CreateCuentaBancariaDto = { ...formValue, moneda:unidad.codigo };
    this.mutacion = this.cuentaService.create(dto)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          if (!this.contextoVigente()) return;
          this.mostrarFormulario.set(false);
          this.formulario.reset({ moneda: this.formatoRegional.estado().moneda??'', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
          this.cargarCuentas();
        },
        error: (err) => { if (this.contextoVigente()) this.errorMessage.set(this.extractErrorMessage(err, 'Ocurrió un error al crear la cuenta.')); }
      });
  }

  readonly unidadBase = signal<{codigo:string;decimales:number;simbolo:string;legado:boolean}|null>(null);
  private cuentaInicial = '';
  async alternarFormulario(): Promise<void> {
    const editada = this.cuentaEnEdicion(), abierta = this.mostrarFormulario();
    const permitido = () => editada ? this.puedeEditar() : this.puedeCrear();
    if (!permitido() || this.ocupado()) return;
    const datos = JSON.stringify(this.formulario.getRawValue());
    this.submitting.set(true);
    const aceptado = !abierta || datos === this.cuentaInicial || await this.alerts.confirmar({
      titulo: 'Descartar cambios', mensaje: '¿Cerrar el formulario de la cuenta bancaria?',
      detalle: 'Solo se descartarán los cambios sin guardar.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando'
    }).catch(() => false);
    this.submitting.set(false);
    if (aceptado !== true || !permitido() || editada !== this.cuentaEnEdicion() ||
        abierta !== this.mostrarFormulario() || datos !== JSON.stringify(this.formulario.getRawValue())) return;
    if (abierta) {
      this.cuentaEnEdicion.set(null);
      this.formulario.reset({ moneda: this.formatoRegional.estado().moneda??'', saldoInicial: 0, bancoId: 0, nombre: '', numeroCuenta: '' });
    } else {
      this.unidadBase.set(null);
      this.submitting.set(true);
      try {
        const unidad=await firstValueFrom(this.cuentaService.getMonedaBase().pipe(takeUntilDestroyed(this.destroyRef)));
        if(!permitido()||this.mostrarFormulario()||!this.contextoVigente())return;
        if(!/^[A-Z]{3}$/.test(unidad.codigo)||!Number.isInteger(unidad.decimales)||unidad.decimales<0||unidad.decimales>2)
          throw new Error('Unidad monetaria no disponible.');
        this.unidadBase.set(unidad);
        this.formulario.patchValue({moneda:unidad.codigo});
        this.cuentaInicial=JSON.stringify(this.formulario.getRawValue());
      } catch {
        if(this.contextoVigente())this.errorMessage.set('No se pudo consultar la moneda base. Intenta de nuevo.');
        return;
      } finally {this.submitting.set(false);}
    }
    this.mostrarFormulario.set(!abierta);
  }

  async editar(cuenta: CuentaBancaria): Promise<void> {
    const actual = this.cuentas().find(c => c.id === cuenta.id);
    if (!this.puedeEditar() || this.ocupado() || !actual) return;
    const anterior = this.cuentaEnEdicion(), datos = JSON.stringify(this.formulario.getRawValue());
    this.submitting.set(true);
    const aceptado = !this.mostrarFormulario() || datos === this.cuentaInicial || await this.alerts.confirmar({
      titulo: 'Descartar cambios', mensaje: '¿Editar otra cuenta bancaria?',
      detalle: 'Solo se descartarán los cambios sin guardar.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando'
    }).catch(() => false);
    this.submitting.set(false);
    if (aceptado !== true || !this.puedeEditar() || !this.cuentas().includes(actual) ||
        anterior !== this.cuentaEnEdicion() || datos !== JSON.stringify(this.formulario.getRawValue())) return;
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
    this.cuentaInicial = JSON.stringify(this.formulario.getRawValue());
    this.mostrarFormulario.set(true);
  }

  cambiarEstadoSwitch(cuenta:CuentaBancaria, evento:MatSlideToggleChange):void {
    evento.source.checked=cuenta.estado===EstadoCuentaBancaria.Activa;
    if(cuenta.estado===EstadoCuentaBancaria.Activa)void this.desactivar(cuenta);
    else if(cuenta.estado===EstadoCuentaBancaria.Inactiva)void this.activar(cuenta);
  }
  activar(cuenta: CuentaBancaria): Promise<void> {
    return this.cambiarEstado(cuenta, true);
  }

  desactivar(cuenta: CuentaBancaria): Promise<void> {
    return this.cambiarEstado(cuenta, false);
  }

  private async cambiarEstado(cuenta: CuentaBancaria, activar: boolean): Promise<void> {
    const actual = this.cuentas().find(c => c.id === cuenta.id);
    if (!actual || this.ocupado() || this.mostrarFormulario() ||
        (activar ? !this.puedeActivar() || actual.estado !== EstadoCuentaBancaria.Inactiva
                 : !this.puedeDesactivar() || actual.estado !== EstadoCuentaBancaria.Activa)) return;
    const mismaCuenta = () => this.cuentas().find(c => c.id === actual.id) === actual && !this.mostrarFormulario() &&
      (activar ? this.puedeActivar() && actual.estado === EstadoCuentaBancaria.Inactiva : this.puedeDesactivar() && actual.estado === EstadoCuentaBancaria.Activa);
    if (!await this.confirmarOperacion(activar ? 'Confirmar activación' : 'Confirmar desactivación',
      activar ? '¿Activar la cuenta bancaria seleccionada?' : '¿Desactivar la cuenta bancaria seleccionada?',
      activar ? 'Activar' : 'Desactivar', mismaCuenta) || !mismaCuenta() || this.ocupado()) return;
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
    if (this.ocupado() || this.mostrarFormulario() || !this.puedeVerConciliacion()) return;
    const actual = this.cuentas().find(c => c.id === cuenta.id);
    if (!actual) return;
    this.limpiarConciliacion();
    this.reconSelectedAccount.set(actual);
  }

  cerrarConciliacion(): void {
    if (!this.ocupado()) this.limpiarConciliacion();
  }

  private limpiarConciliacion(): void {
    this.reconPeriodos.set([]);
    this.reconHistorialConsultado.set(false);
    this.reconSelectedAccount.set(null);
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconEmpty.set(false);
    this.reconMovementRows.set([]);
    this.reconMatchRows.set([]);
  }

  cargarPeriodos(): void {
    const cuenta=this.reconSelectedAccount();
    if (!cuenta || !this.http || !this.puedeVerConciliacion() || this.ocupado() || this.reconLoading()) return;
    this.reconLoading.set(true);
    this.reconError.set(null);
    this.conciliacion = this.http.get<{items:PeriodoConciliacionVista[]}>(
      `${environment.apiUrl}/conciliaciones-bancarias`,
      {params:{cuentaBancariaId:cuenta.id,pageNumber:1,pageSize:25}})
      .pipe(takeUntilDestroyed(this.destroyRef),finalize(()=>this.reconLoading.set(false)))
      .subscribe({
        next:x=>{
          if (!this.contextoVigente() || this.reconSelectedAccount()?.id!==cuenta.id) return;
          if (!Array.isArray(x?.items) || x.items.some(v=>v.cuentaBancariaId!==cuenta.id)) {
            this.reconError.set('No se pudo verificar el historial de esta cuenta.');
            return;
          }
          this.reconPeriodos.set(x.items);
          this.reconHistorialConsultado.set(true);
        },
        error:err=>{if(this.contextoVigente()&&this.reconSelectedAccount()?.id===cuenta.id)
          this.reconError.set(this.extractErrorMessage(err,'No se pudo consultar el historial.'));}
      });
  }

  async abrirPeriodoConciliacion(periodo:string,inicial:number,final:number):Promise<void> {
    const cuenta=this.reconSelectedAccount();
    if (!cuenta || !this.http || !this.puedeCrear() || this.ocupado() || this.reconLoading()) return;
    const m=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodo);
    if (!m || ![inicial,final].every(v=>Number.isFinite(v)&&v>=0&&v<=99999999999999.99&&Math.abs(Math.round(v*100)-v*100)<1e-8)) {
      this.reconError.set('Indicá el período y ambos saldos del extracto con dos decimales como máximo.');
      return;
    }
    const vigente = () => this.puedeCrear() && this.reconSelectedAccount() === cuenta && this.cuentas().includes(cuenta);
    if (!await this.confirmarOperacion('Confirmar apertura', `¿Abrir el período ${periodo}? Saldo inicial: ${inicial} ${cuenta.moneda}; saldo final: ${final} ${cuenta.moneda}.`, 'Abrir período', vigente) || !vigente() || this.ocupado()) return;
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconSubmitting.set(true);
    this.conciliacion=this.http.post<PeriodoConciliacionVista>(`${environment.apiUrl}/conciliaciones-bancarias/apertura-periodo`,
      {cuentaBancariaId:cuenta.id,anio:Number(m[1]),mes:Number(m[2]),saldoInicialBanco:inicial,saldoFinalBanco:final})
      .pipe(takeUntilDestroyed(this.destroyRef),finalize(()=>this.reconSubmitting.set(false)))
      .subscribe({
        next:x=>{
          if(!this.contextoVigente()||this.reconSelectedAccount()?.id!==cuenta.id)return;
          if(x?.cuentaBancariaId!==cuenta.id||!Number.isSafeInteger(x?.id)){
            this.reconError.set('No se pudo confirmar la apertura del período.');
            return;
          }
          this.reconPeriodos.update(v=>[x,...v.filter(c=>c.id!==x.id)]);
          this.reconSuccess.set(true);
        },
        error:err=>{if(this.contextoVigente()&&this.reconSelectedAccount()?.id===cuenta.id)
          this.reconError.set(this.extractErrorMessage(err,'No se pudo abrir el período.'));}
      });
  }

  async cambiarPeriodoConciliacion(periodo:PeriodoConciliacionVista,reabrir:boolean,motivo=''):Promise<void> {
    const cuenta=this.reconSelectedAccount();
    const motivoLimpio=motivo.trim();
    if(!cuenta||!this.http||this.ocupado()||periodo.cuentaBancariaId!==cuenta.id||
      !this.reconPeriodos().some(x=>x.id===periodo.id))return;
    if(reabrir ? !this.puedeReabrirPeriodo()||periodo.estado!=='Completada'||!motivoLimpio||motivoLimpio.length>240
               : !this.puedeCerrarPeriodo()||periodo.estado!=='EnProceso')return;
    const p=/^(\d{4})-(0[1-9]|1[0-2])-/.exec(periodo.fechaInicio);
    if(!p)return;
    const accion=reabrir?'reapertura-periodo':'cierre-periodo';
    const base={cuentaBancariaId:cuenta.id,anio:Number(p[1]),mes:Number(p[2]),
      idempotencyKey:`${accion}-${periodo.id}`};
    const dto=reabrir?{...base,motivoReapertura:motivoLimpio}:{...base,saldoFinalEstadoCuenta:periodo.saldoFinalBanco};
    const vigente = () => this.reconSelectedAccount() === cuenta && this.cuentas().includes(cuenta) && this.reconPeriodos().includes(periodo) &&
      (reabrir ? this.puedeReabrirPeriodo() && periodo.estado === 'Completada' : this.puedeCerrarPeriodo() && periodo.estado === 'EnProceso');
    if (!await this.confirmarOperacion(reabrir ? 'Confirmar reapertura' : 'Confirmar cierre', reabrir ? '¿Reabrir el período de conciliación seleccionado con el motivo indicado?' : '¿Cerrar el período de conciliación seleccionado?', reabrir ? 'Reabrir' : 'Cerrar período', vigente) || !vigente() || this.ocupado()) return;
    this.reconError.set(null);this.reconSuccess.set(false);this.reconSubmitting.set(true);
    this.conciliacion=this.http.post<{exitoso:boolean;mensaje:string;diferenciasPendientes?:string[]}>(
      `${environment.apiUrl}/conciliaciones-bancarias/${accion}`,dto)
      .pipe(takeUntilDestroyed(this.destroyRef),finalize(()=>this.reconSubmitting.set(false)))
      .subscribe({
        next:x=>{
          if(!this.contextoVigente()||this.reconSelectedAccount()?.id!==cuenta.id)return;
          if(x?.exitoso!==true){this.reconError.set(x?.mensaje||'No se confirmó la operación del período.');return;}
          this.reconSuccess.set(true);
          this.reconSubmitting.set(false);
          this.cargarPeriodos();
        },
        error:err=>{if(this.contextoVigente()&&this.reconSelectedAccount()?.id===cuenta.id)
          this.reconError.set(this.extractErrorMessage(err,'No se pudo actualizar el período.'));}
      });
  }

  async importarEstadoCuenta(idempotencyKey: string, movimientos: ImportacionMovimientoDto[]): Promise<void> {
    if (!this.puedeImportar() || !this.permisos.puede('Finanzas', 'Importar') || !this.http || this.ocupado()) return;
    const cuenta = this.reconSelectedAccount();
    if (!cuenta || !this.cuentas().some(c => c.id === cuenta.id)) return;

    const movimientosConfirmados = movimientos.map(row => ({...row}));
    const vigente = () => this.reconSelectedAccount() === cuenta && this.cuentas().includes(cuenta) && this.permisos.puede('Finanzas', 'Importar') && this.contextoVigente() && JSON.stringify(movimientos) === JSON.stringify(movimientosConfirmados);
    if (!await this.confirmarOperacion('Confirmar importación', `¿Importar ${movimientosConfirmados.length} registro(s) de la cuenta seleccionada?`, 'Importar', vigente) || !vigente() || this.ocupado()) return;

    this.reconSubmitting.set(true);
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconEmpty.set(false);
    this.reconMovementRows.set([]);
    this.reconMatchRows.set([]);

    const dto: ImportacionEstadoCuentaDto = {
      cuentaBancariaId: cuenta.id,
      idempotencyKey,
      movimientos: movimientosConfirmados
    };

    this.conciliacion = this.http.post<{errores:string[];movimientosImportados:number;movimientosDuplicadosIgnorados:number}>(`${environment.apiUrl}/conciliaciones-bancarias/importaciones-estado-cuenta`, dto)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.reconSubmitting.set(false)))
      .subscribe({
        next: resultado => {
          if (!this.contextoVigente() || this.reconSelectedAccount()?.id !== cuenta.id) return;
          if (!Array.isArray(resultado?.errores) || !Number.isSafeInteger(resultado?.movimientosImportados)) {
            this.reconError.set('No se pudo confirmar la importación.');
            return;
          }
          if (resultado.errores.length) {
            this.reconError.set(resultado.errores[0]);
            return;
          }
          if (!resultado.movimientosImportados) {
            if (resultado.movimientosDuplicadosIgnorados > 0) this.reconError.set('El movimiento ya estaba importado; no se duplicó.');
            else this.reconEmpty.set(true);
            return;
          }
          this.reconSuccess.set(true);
          if(resultado.movimientosImportados===movimientosConfirmados.length)this.reconMovementRows.set(movimientosConfirmados);
          this.reconEmpty.set(movimientosConfirmados.length === 0);
        },
        error: (err) => { if (this.contextoVigente() && this.reconSelectedAccount()?.id === cuenta.id) this.reconError.set(this.extractErrorMessage(err, 'Error al importar estado de cuenta.')); }
      });
  }

  async registrarMatches(idempotencyKey: string, matches: MatchDto[]): Promise<void> {
    if (!this.puedeCrear() || !this.permisos.puede('Finanzas', 'Crear') || !this.http || this.ocupado()) return;
    const cuenta = this.reconSelectedAccount();
    if (!cuenta || !this.cuentas().some(c => c.id === cuenta.id)) return;

    const matchesConfirmados = matches.map(row => ({...row}));
    const vigente = () => this.reconSelectedAccount() === cuenta && this.cuentas().includes(cuenta) && this.permisos.puede('Finanzas', 'Crear') && this.contextoVigente() && JSON.stringify(matches) === JSON.stringify(matchesConfirmados);
    if (!await this.confirmarOperacion('Confirmar coincidencias', `¿Registrar ${matchesConfirmados.length} registro(s) de la cuenta seleccionada?`, 'Registrar', vigente) || !vigente() || this.ocupado()) return;

    this.reconSubmitting.set(true);
    this.reconError.set(null);
    this.reconSuccess.set(false);
    this.reconEmpty.set(false);
    this.reconMovementRows.set([]);
    this.reconMatchRows.set([]);

    const dto: RegistrarMatchesDto = {
      cuentaBancariaId: cuenta.id,
      idempotencyKey,
      matches: matchesConfirmados
    };

    this.conciliacion = this.http.post<{errores:string[];matchesExitosos:number}>(`${environment.apiUrl}/conciliaciones-bancarias/matches`, dto)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.reconSubmitting.set(false)))
      .subscribe({
        next: resultado => {
          if (!this.contextoVigente() || this.reconSelectedAccount()?.id !== cuenta.id) return;
          if (!Array.isArray(resultado?.errores) || !Number.isSafeInteger(resultado?.matchesExitosos)) {
            this.reconError.set('No se pudo confirmar la coincidencia.');
            return;
          }
          if (resultado.errores.length) { this.reconError.set(resultado.errores[0]); return; }
          if (!resultado.matchesExitosos) { this.reconEmpty.set(true); return; }
          this.reconSuccess.set(true);
          if (resultado.matchesExitosos===matchesConfirmados.length) this.reconMatchRows.set(matchesConfirmados);
          this.reconEmpty.set(matchesConfirmados.length === 0);
        },
        error: (err) => { if (this.contextoVigente() && this.reconSelectedAccount()?.id === cuenta.id) this.reconError.set(this.extractErrorMessage(err, 'Error al registrar coincidencias.')); }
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
