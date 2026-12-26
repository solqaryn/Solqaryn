import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { MatTableModule } from '@angular/material/table';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Subject, Subscription, debounceTime, takeUntil, EMPTY, of, map, switchMap } from 'rxjs';
import { AsientoContableService } from '../../services/asiento-contable.service';
import { CrearAsientoContableDto, AsientoContableDto } from '../../core/models/asiento-contable.model';
import { CuentaContableService } from '../../services/cuenta-contable.service';
import { CuentaContable } from '../../core/models/cuenta-contable.model';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EventoContablePanelComponent } from './evento-contable-panel.component';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';

export function asientoBalanceValidator(control: AbstractControl): ValidationErrors | null {
  const detalles = control.get('detalles') as FormArray | null;
  if (!detalles || detalles.length < 2) return { sinDetalles: true };

  let totalDebe = 0;
  let totalHaber = 0;
  let hasMovement = false;
  for (const detalle of detalles.controls) {
    const debe = Number(detalle.get('debe')?.value || 0);
    const haber = Number(detalle.get('haber')?.value || 0);
    if (!Number.isFinite(debe) || !Number.isFinite(haber) || debe < 0 || haber < 0 || (debe > 0 && haber > 0)) return { montosInvalidos: true };
    if (debe === 0 && haber === 0) return { montosInvalidos: true };
    if (debe > 0 || haber > 0) hasMovement = true;
    totalDebe += debe;
    totalHaber += haber;
  }

  if (!hasMovement || totalDebe <= 0 || totalHaber <= 0 || Math.abs(totalDebe - totalHaber) > 0.005) {
    return { descuadrado: true };
  }
  return null;
}

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-asientos-contables',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, MatTooltipModule,
    CommonModule, FormsModule, ReactiveFormsModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatTableModule, MatPaginatorModule, MatSnackBarModule,
    EventoContablePanelComponent, FeedbackStateComponent
  ],
  templateUrl: './asientos-contables.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './asientos-contables.component.scss'
})
export class AsientosContablesComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly alerts = inject(AppAlertService);
  private readonly asientoService = inject(AsientoContableService);
  private readonly cuentaService = inject(CuentaContableService);
  private readonly snackBar = inject(MatSnackBar);

  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private destruido = false;
  contextoVigente(): boolean { return !this.destruido && !!this.contextoInicial && this.tenant.contextoVerificado() === this.contextoInicial && this.permisosRuntime.puede('Finanzas', 'Ver'); }
  private readonly registros = signal<AsientoContableDto[]>([]);
  readonly asientos = computed(() => this.contextoVigente() ? this.registros() : []);
  readonly pagina = signal(1);
  readonly total = signal(0);
  readonly tamano = signal(50);
  readonly loading = signal(true);
  readonly errorConsulta = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly mostrarFormulario = signal(false);
  readonly asientoSeleccionado = signal<AsientoContableDto | null>(null);
  private readonly cuentas = signal<CuentaContable[]>([]);
  readonly cuentasContables = computed(() => this.contextoVigente() ? this.cuentas() : []);
  readonly puedeCrearAsiento = computed(() => this.contextoVigente() && this.permisosRuntime.puede('Finanzas', 'Crear'));

  search = '';
  fechaDesde = '';
  fechaHasta = '';
  Math = Math;

  private readonly searchSubject = new Subject<void>();
  private readonly destroy$ = new Subject<void>();
  private consultaAsientos?: Subscription;

  readonly asientoForm = this.fb.group({
    fecha: [''],
    concepto: ['', Validators.required],
    numero: [''],
    detalles: this.fb.array([])
  }, { validators: asientoBalanceValidator });

  get detallesFormArray(): FormArray {
    return this.asientoForm.get('detalles') as FormArray;
  }

  get totalDebe(): number {
    return this.detallesFormArray.controls.reduce((total, detalle) => total + Number(detalle.get('debe')?.value || 0), 0);
  }

  get totalHaber(): number {
    return this.detallesFormArray.controls.reduce((total, detalle) => total + Number(detalle.get('haber')?.value || 0), 0);
  }

  ngOnInit(): void {
    this.searchSubject.pipe(debounceTime(300), takeUntil(this.destroy$)).subscribe(() => this.cargarAsientos());
    this.cargarAsientos();
    this.cargarCuentas();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.consultaAsientos?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  cargarAsientos(): void {
    this.consultaAsientos?.unsubscribe();
    this.registros.set([]);
    this.total.set(0);
    if (!this.contextoVigente()) { this.loading.set(false); return; }
    this.loading.set(true);
    this.errorConsulta.set(null);
    this.registros.set([]);
    const params: { desde?: string; hasta?: string; numero?: string; pagina?: number; tamano?: number } = {};
    if (this.search.trim()) params.numero = this.search.trim();
    if (this.fechaDesde) params.desde = this.fechaDesde;
    if (this.fechaHasta) params.hasta = this.fechaHasta + 'T23:59:59.999999Z';
    if (this.fechaDesde && this.fechaHasta && this.fechaDesde > this.fechaHasta) {
      this.falloConsulta('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }

    const pagina = this.pagina(), tamano = this.tamano();
    const consultar = (numero: number) => this.asientoService.getAll({ ...params, pagina: numero, tamano });
    const normalizar = (d: { items: AsientoContableDto[]; total: number; pagina: number; tamano: number } | null | undefined) =>
      d ? { items: d.items, page: d.pagina, pageSize: d.tamano, totalCount: d.total, totalPages: Math.ceil(d.total / tamano) } : null;
    this.consultaAsientos = consultar(pagina).pipe(
      switchMap(response => {
        if (!this.contextoVigente()) return EMPTY;
        const datos = normalizar(response?.data);
        if (response?.success === true && paginaCoherente(datos, pagina, tamano)) {
          const ultima = Math.max(datos.totalPages, 1);
          if (pagina > ultima) return consultar(ultima).pipe(map(res => ({ res, solicitada: ultima })));
        }
        return of({ res: response, solicitada: pagina });
      })
    ).subscribe({
      next: ({ res, solicitada }) => {
        if (!this.contextoVigente()) return;
        const datos = normalizar(res?.data);
        if (res?.success !== true || !paginaCoherente(datos, solicitada, tamano) ||
            solicitada > Math.max(datos.totalPages, 1) ||
            !datos.items.every(item => typeof item.concepto === 'string' && typeof item.fecha === 'string' && Number.isFinite(Date.parse(item.fecha)) &&
              Number.isFinite(item.totalDebe) && item.totalDebe >= 0 && Number.isFinite(item.totalHaber) && item.totalHaber >= 0 && Array.isArray(item.detalles))) {
          this.falloConsulta(res?.message?.trim() || 'No se pudieron cargar los asientos.');
          return;
        }
        this.pagina.set(solicitada);
        this.total.set(datos.totalCount);
        this.registros.set(datos.items);
        this.loading.set(false);
      },
      error: () => { if (this.contextoVigente()) this.falloConsulta('No se pudieron cargar los asientos.'); }
    });
  }

  cambiarPagina(event: PageEvent): void {
    if (!this.contextoVigente() || this.loading() || this.errorConsulta() || this.guardando() ||
        !Number.isSafeInteger(event.pageIndex) || event.pageIndex < 0 || ![10, 25, 50, 100].includes(event.pageSize)) return;
    this.pagina.set(event.pageIndex + 1);
    this.tamano.set(event.pageSize);
    this.cargarAsientos();
  }

  private falloConsulta(message: string): void {
    this.registros.set([]);
    this.total.set(0);
    this.errorConsulta.set(message);
    this.loading.set(false);
  }

  cargarCuentas(): void {
    if (!this.contextoVigente()) return;
    this.cuentaService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        if (!this.contextoVigente()) return;
        const pendientes: unknown[] = res?.success === true && Array.isArray(res.data) ? [...res.data] : [];
        if (res?.success !== true || !Array.isArray(res.data)) { this.falloCatalogo(); return; }
        const vistos = new Set<number>(), cuentas: CuentaContable[] = [];
        while (pendientes.length) {
          const cuenta = pendientes.pop() as CuentaContable | null | undefined;
          if (!cuenta || !Number.isSafeInteger(cuenta.id) || cuenta.id <= 0 || vistos.has(cuenta.id) ||
              typeof cuenta.codigo !== 'string' || typeof cuenta.nombre !== 'string' ||
              typeof cuenta.activa !== 'boolean' || typeof cuenta.aceptaMovimientos !== 'boolean' || !Array.isArray(cuenta.subcuentas)) {
            this.falloCatalogo(); return;
          }
          vistos.add(cuenta.id);
          if (cuenta.activa && cuenta.aceptaMovimientos) cuentas.push(cuenta);
          pendientes.push(...cuenta.subcuentas);
        }
        this.cuentas.set(cuentas.sort((a,b) => a.codigo.localeCompare(b.codigo)));
      },
      error: () => { if (this.contextoVigente()) this.falloCatalogo(); }
    });
  }

  private falloCatalogo(): void {
    this.cuentas.set([]);
    this.snackBar.open('Error al cargar cuentas contables', 'Cerrar', { duration: 3000 });
  }

  private invalidarFiltro(): void {
    this.consultaAsientos?.unsubscribe();
    this.registros.set([]);
    this.total.set(0);
    this.pagina.set(1);
    this.errorConsulta.set(null);
    this.loading.set(true);
    this.searchSubject.next();
  }

  onSearchChange(_value: string): void { this.invalidarFiltro(); }

  onFiltroChange(): void { this.invalidarFiltro(); }

  private asientoInicial = '';
  private hayCambiosAsiento(): boolean {
    return this.mostrarFormulario() && !this.asientoSeleccionado() &&
      JSON.stringify(this.asientoForm.getRawValue()) !== this.asientoInicial;
  }
  async nuevoAsiento(): Promise<void> {
    if (!this.puedeCrearAsiento() || !this.permisosRuntime.puede('Finanzas', 'Crear') || this.guardando()) return;
    const anterior = JSON.stringify(this.asientoForm.getRawValue()), seleccionado = this.asientoSeleccionado();
    this.guardando.set(true);
    const aceptado = !this.hayCambiosAsiento() || await this.alerts.confirmar({ titulo: 'Descartar cambios', mensaje: '¿Crear un nuevo asiento contable?',
      detalle: 'Se descartarán los datos sin registrar, sin afectar los libros.', confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando' }).catch(() => false);
    this.guardando.set(false);
    if (aceptado !== true || !this.puedeCrearAsiento() || seleccionado !== this.asientoSeleccionado() ||
        anterior !== JSON.stringify(this.asientoForm.getRawValue())) return;
    this.asientoForm.reset({ concepto: '' });
    this.detallesFormArray.clear();
    this.agregarDetalle();
    this.agregarDetalle();
    this.asientoSeleccionado.set(null);
    this.asientoInicial = JSON.stringify(this.asientoForm.getRawValue());
    this.mostrarFormulario.set(true);
  }

  async verDetalles(asiento: AsientoContableDto): Promise<void> {
    const vigente = this.asientos().find(item => item.id === asiento.id);
    if (!this.contextoVigente() || this.guardando() || !vigente) return;
    if (this.hayCambiosAsiento()) {
      const datos = JSON.stringify(this.asientoForm.getRawValue());
      this.guardando.set(true);
      const aceptado = await this.alerts.confirmar({ titulo: 'Descartar cambios', mensaje: '¿Abrir el detalle del asiento?',
        detalle: 'Se descartarán los datos sin registrar.', confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando' }).catch(() => false);
      this.guardando.set(false);
      if (!aceptado || !this.contextoVigente() || !this.asientos().includes(vigente) || datos !== JSON.stringify(this.asientoForm.getRawValue())) return;
    }
    this.asientoSeleccionado.set(vigente);
    this.mostrarFormulario.set(true);
  }

  async cancelar(): Promise<void> {
    if (this.guardando()) return;
    if (this.asientoSeleccionado()) {
      this.mostrarFormulario.set(false); this.asientoSeleccionado.set(null); return;
    }
    if (!this.mostrarFormulario() || !this.puedeCrearAsiento()) return;
    const datos = JSON.stringify(this.asientoForm.getRawValue());
    this.guardando.set(true);
    const aceptado = !this.hayCambiosAsiento() || await this.alerts.confirmar({ titulo: 'Descartar cambios', mensaje: '¿Cerrar el formulario del asiento?',
      detalle: 'Se descartarán los datos sin registrar, sin afectar los libros.', confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando' }).catch(() => false);
    this.guardando.set(false);
    if (aceptado === true && this.puedeCrearAsiento() && !this.asientoSeleccionado() && datos === JSON.stringify(this.asientoForm.getRawValue())) {
      this.mostrarFormulario.set(false); this.asientoSeleccionado.set(null);
    }
  }

  agregarDetalle(): void {
    if (this.guardando()) return;
    this.detallesFormArray.push(this.fb.group({
      cuentaContableId: [null, Validators.required],
      debe: [0, [Validators.required, Validators.min(0)]],
      haber: [0, [Validators.required, Validators.min(0)]],
      referencia: ['']
    }));
  }

  removerDetalle(index: number): void {
    if (!this.guardando() && Number.isInteger(index) && index >= 0 && index < this.detallesFormArray.length && this.detallesFormArray.length > 2) this.detallesFormArray.removeAt(index);
  }

  async guardarAsiento(): Promise<void> {
    if (this.asientoForm.invalid || !this.puedeCrearAsiento() || !this.permisosRuntime.puede('Finanzas', 'Crear') ||
        this.guardando() || !this.mostrarFormulario() || this.asientoSeleccionado()) return;
    const val = this.asientoForm.getRawValue();
    const dto: CrearAsientoContableDto = {
      concepto: val.concepto?.trim() ?? '',
      detalles: (val.detalles ?? []).map((detalle: any) => ({
        cuentaContableId: Number(detalle.cuentaContableId),
        debe: Number(detalle.debe || 0),
        haber: Number(detalle.haber || 0),
        referencia: detalle.referencia || undefined
      }))
    };
    if (!dto.concepto || dto.detalles.some(detalle => !Number.isSafeInteger(detalle.cuentaContableId) || detalle.cuentaContableId <= 0)) {
      this.snackBar.open('Verifica el concepto y las cuentas contables.', 'Cerrar', { duration: 5000 });
      return;
    }
    if (val.fecha) dto.fecha = val.fecha;
    if (val.numero) dto.numero = val.numero;

    const datos = JSON.stringify(val), cuentasVigentes = this.cuentasContables();
    this.guardando.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar creación', mensaje: '¿Registrar este asiento contable?',
      detalle: 'La operación registrará los importes en los libros de la empresa activa. Revisa el Debe y el Haber antes de confirmar.',
      confirmarTexto: 'Crear'
    }).catch(() => false);
    if (aceptado !== true || !this.puedeCrearAsiento() || !this.mostrarFormulario() || this.asientoSeleccionado() ||
        this.asientoForm.invalid || cuentasVigentes !== this.cuentasContables() ||
        datos !== JSON.stringify(this.asientoForm.getRawValue())) { this.guardando.set(false); return; }
    this.asientoForm.disable();
    this.asientoService.create(dto).pipe(takeUntil(this.destroy$)).subscribe({
      next: respuesta => {
        this.asientoForm.enable();
        this.guardando.set(false);
        if (!this.puedeCrearAsiento()) return;
        if (respuesta?.success !== true || !respuesta.data || !Number.isSafeInteger(respuesta.data.id) || respuesta.data.id <= 0 ||
            respuesta.data.concepto !== dto.concepto || Math.abs(respuesta.data.totalDebe - this.totalDebe) > 0.005 ||
            Math.abs(respuesta.data.totalHaber - this.totalHaber) > 0.005 || !Number.isFinite(respuesta.data.totalDebe) || !Number.isFinite(respuesta.data.totalHaber)) {
          this.snackBar.open(respuesta?.message || 'No se pudo verificar el asiento creado. Consulta antes de reintentar.', 'Cerrar', { duration: 5000 });
          return;
        }
        this.snackBar.open('Asiento contable creado.', 'Cerrar', { duration: 3000 });
        this.mostrarFormulario.set(false);
        this.pagina.set(1);
        this.cargarAsientos();
      },
      error: (err) => {
        this.asientoForm.enable();
        this.guardando.set(false);
        if (this.puedeCrearAsiento()) this.snackBar.open(err?.error?.detail || 'Error al crear asiento. Consulta el listado antes de reintentar.', 'Cerrar', { duration: 5000 });
      }
    });
  }
}
