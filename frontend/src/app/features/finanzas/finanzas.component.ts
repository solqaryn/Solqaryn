import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, DestroyRef, inject, signal, computed, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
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
import { debounceTime, Subject, forkJoin, of, switchMap, map, throwError, finalize, defaultIfEmpty } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FinanzasService } from '../../services/finanzas.service';
import { TesoreriaCajaComponent } from '../caja/tesoreria-caja.component';
import { FinanzasResumen, MovimientoFinanciero, RevisionFinanciera } from '../../core/models/finanzas.model';
import { AnularDialogComponent } from '../../shared/anular-dialog.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { MetodoPagoSelectComponent } from '../../shared/metodo-pago-select/metodo-pago-select.component';
import { FinanzasSolicitud, TipoSolicitudFinanciera } from './finanzas-solicitud';

type FiltroTipoMovimiento = 'todos' | 'Ingreso' | 'Egreso' | 'Ajuste';
type OrdenMovimientoFinanciero = 'fecha' | 'concepto' | 'tipo' | 'monto';

@Component({
  selector: 'app-finanzas',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, NumeroRegionalPipe, MatTooltipModule, ConsultaRegistroDirective,
    CommonModule, FormsModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatDialogModule, MetodoPagoSelectComponent, TesoreriaCajaComponent
  ],
  templateUrl: './finanzas.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './finanzas.component.scss'
})
export class FinanzasComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerts = inject(AppAlertService);
  private carga = 0;
  private operacion = 0;
  private inicializado = false;
  private contextoCarga: TenantContextoVerificado | null = null;
  private adminCarga = false;
  private verCarga = false;
  private readonly tenant = inject(TenantContextService);
  private readonly contextoDatos = signal<TenantContextoVerificado | null>(null);
  private readonly adminDatos = signal(false);
  readonly operacionPendiente = signal(false);
  // Un POST ya aceptado nunca se repite sólo porque falló la lectura posterior.
  // Los acuses sólo viven en el contexto actual; el UUID pendiente sobrevive a la recarga.
  private readonly acuseMovimiento = signal<{ contexto: TenantContextoVerificado; dato: MovimientoFinanciero; clave: string } | null>(null);
  private readonly acuseRevision = signal<{ contexto: TenantContextoVerificado; dato: RevisionFinanciera; clave: string } | null>(null);
  readonly confirmacionMovimientoPendiente = computed(() =>
    this.acuseMovimiento()?.contexto === this.tenant.contextoVerificado());
  readonly confirmacionRevisionPendiente = computed(() =>
    this.acuseRevision()?.contexto === this.tenant.contextoVerificado());
  readonly error = signal<string | null>(null);
  private readonly permisosRuntime = inject(PermisosRuntimeService);

  readonly resumen = signal<FinanzasResumen | null>(null);
  readonly movimientos = signal<MovimientoFinanciero[]>([]);
  readonly revisiones = signal<RevisionFinanciera[]>([]);
  readonly loading = signal(true);
  readonly mostrarFormMovimiento = signal(false);
  readonly mostrarFormRevision = signal(false);
  readonly esAdministrador = this.permisosRuntime.esAdministrador;
  readonly verCaja = computed(() => this.tenant.contextoVerificado() !== null && this.permisosRuntime.puede('Caja', 'Ver'));
  readonly abrirPanelCaja = signal(false);

  readonly puedeCrearMovimiento = computed(() => this.permisosRuntime.puede('Finanzas', 'Crear'));
  readonly puedeAnularMovimiento = computed(() => this.permisosRuntime.puede('Finanzas', 'Anular'));
  readonly datosVigentes = computed(() => this.contextoDatos() !== null &&
    this.contextoDatos() === this.tenant.contextoVerificado() &&
    this.permisosRuntime.puede('Finanzas', 'Ver') && this.adminDatos() === this.esAdministrador());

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
    concepto: ['', [Validators.required, Validators.maxLength(300)]],
    descripcion: ['', Validators.maxLength(500)],
    monto: [0, [Validators.required, Validators.min(0.01)]],
    metodoPago: ['Efectivo', Validators.required]
  });

  readonly revisionForm = this.fb.group({
    fechaDesde: ['', Validators.required],
    fechaHasta: ['', Validators.required],
    estadoRevision: ['Revisado', Validators.required],
    observaciones: ['', Validators.maxLength(1000)]
  });

  constructor(
    private finanzasService: FinanzasService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private navigationState: ListNavigationStateService
  ) {
    this.searchSubject.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.aplicarFiltrosMovimientos());
    effect(() => {
      const contexto = this.tenant.contextoVerificado();
      const ver = this.permisosRuntime.puede('Finanzas', 'Ver');
      const admin = this.esAdministrador();
      untracked(() => {
        if (!this.inicializado || (contexto === this.contextoCarga && ver === this.verCarga && admin === this.adminCarga)) return;
        ++this.operacion;
        this.operacionPendiente.set(false);
        this.acuseMovimiento.set(null);
        this.acuseRevision.set(null);
        this.mostrarFormMovimiento.set(false);
        this.mostrarFormRevision.set(false);
        this.movimientoForm.reset({ tipo: 'Egreso', categoria: 'GastoOperativo', metodoPago: 'Efectivo' });
        this.revisionForm.reset({ estadoRevision: 'Revisado' });
        this.cargarTodo();
      });
    });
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

    this.inicializado = true;
    this.persistirEstado();
    this.cargarTodo();
  }

  cargarTodo(): void {
    const carga = ++this.carga;
    const contexto = this.tenant.contextoVerificado();
    const admin = this.esAdministrador();
    this.contextoCarga = contexto;
    this.adminCarga = admin;
    this.verCarga = this.permisosRuntime.puede('Finanzas', 'Ver');
    this.contextoDatos.set(null);
    this.loading.set(true);
    this.error.set(null);
    this.resumen.set(null);
    this.movimientosOrigen = [];
    this.movimientos.set([]);
    this.revisiones.set([]);
    if (!admin) this.mostrarFormRevision.set(false);
    if (!contexto || !this.verCarga) {
      this.loading.set(false);
      this.error.set('No hay un contexto financiero autorizado.');
      return;
    }
    const vigente = () => carga === this.carga && contexto === this.tenant.contextoVerificado() &&
      this.permisosRuntime.puede('Finanzas', 'Ver') && admin === this.esAdministrador();

    forkJoin({
      resumen: this.finanzasService.getResumen(),
      movimientos: this.finanzasService.getMovimientos(),
      revisiones: admin ? this.finanzasService.getRevisiones() : of(null)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({resumen, movimientos, revisiones}) => {
        if (!vigente()) return;
        if (!resumen?.success || !this.resumenValido(resumen.data) ||
            !movimientos?.success || !this.movimientosValidos(movimientos.data) ||
            (admin && (!revisiones?.success || !this.revisionesValidas(revisiones.data)))) {
          this.error.set('No se confirmó la información financiera. Reintenta la consulta.');
          this.loading.set(false);
          return;
        }
        this.resumen.set(resumen.data);
        this.movimientosOrigen = movimientos.data;
        this.revisiones.set(revisiones?.data ?? []);
        this.adminDatos.set(admin);
        this.contextoDatos.set(contexto);
        this.aplicarFiltrosMovimientos();
        this.reconciliarAcuses(contexto, movimientos.data, revisiones?.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        if (!vigente()) return;
        this.error.set('No se pudo cargar la información financiera. Reintenta la consulta.');
        this.loading.set(false);
      },
      complete: () => {
        if (vigente() && this.loading()) {
          this.error.set('No se confirmó la información financiera. Reintenta la consulta.');
          this.loading.set(false);
        }
      }
    });
  }

  onSearchChange(value: string): void {
    this.search = value;
    this.searchSubject.next(value);
  }

  aplicarFiltrosMovimientos(): void {
    if (!this.datosVigentes()) { this.movimientos.set([]); return; }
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

  private readonly formularioInicial: Partial<Record<TipoSolicitudFinanciera, string>> = {};
  async alternarFormulario(tipo: TipoSolicitudFinanciera): Promise<void> {
    const contexto=this.tenant.contextoVerificado();
    if (!contexto || !this.datosVigentes() || this.loading() || this.operacionPendiente() || !this.puedeCrearMovimiento() ||
        (tipo==='revision' && !this.esAdministrador())) return;
    const abierto=tipo==='movimiento'?this.mostrarFormMovimiento:this.mostrarFormRevision;
    const formulario=tipo==='movimiento'?this.movimientoForm:this.revisionForm;
    const anterior=abierto(), datos=JSON.stringify(formulario.getRawValue());
    if(anterior){try{if(FinanzasSolicitud.existe(contexto,tipo)){this.error.set('Consulta primero el resultado de la solicitud pendiente. No descartes sus datos.');return;}}
      catch{this.error.set('No se pudo verificar la solicitud pendiente.');return;}}
    const op=++this.operacion;this.operacionPendiente.set(true);
    try{
      const aceptar=!anterior||datos===this.formularioInicial[tipo]||await this.alerts.confirmar({titulo:'Descartar cambios',
        mensaje:'¿Cerrar y descartar los cambios sin enviar?',
        confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
      if(aceptar!==true || this.destroyRef.destroyed || !this.operacionVigente(contexto,op,'Crear') || abierto()!==anterior ||
        (tipo==='revision'&&!this.esAdministrador()) || JSON.stringify(formulario.getRawValue())!==datos) return;
      if(anterior&&FinanzasSolicitud.existe(contexto,tipo))return;
      if(anterior){
        if(tipo==='movimiento')this.movimientoForm.reset({tipo:'Egreso',categoria:'GastoOperativo',metodoPago:'Efectivo'});
        else this.revisionForm.reset({estadoRevision:'Revisado'});
      }
      if(!anterior)this.formularioInicial[tipo]=JSON.stringify(formulario.getRawValue());
      abierto.set(!anterior);
    } catch { /* No write or discard on dismiss/error. */ }
    finally {this.finalizarOperacion(op);}
  }

  async registrarMovimiento(selector?: MetodoPagoSelectComponent): Promise<void> {
    if (selector && (selector.loading() || selector.esValorHistorico() ||
        (selector.value() ?? '') !== (this.movimientoForm.controls.metodoPago.value ?? ''))) return;
    if (this.loading() || this.operacionPendiente() || !this.datosVigentes() || !this.puedeCrearMovimiento() || this.movimientoForm.invalid) return;
    if (this.confirmacionMovimientoPendiente()) {
      this.error.set('El servidor aceptó un movimiento pendiente de verificar. Consulta nuevamente; no vuelvas a registrarlo.');
      return;
    }
    const value = this.movimientoForm.getRawValue();
    if (!value.tipo || !value.categoria || !value.concepto?.trim() || value.monto === null ||
        !this.montoValido(value.monto)) {
      this.error.set('El concepto y el monto con hasta dos decimales son obligatorios.');
      return;
    }
    const contexto = this.tenant.contextoVerificado()!;
    const operacion = ++this.operacion;
    const vigente = () => this.operacionVigente(contexto, operacion, 'Crear');
    const payload = {
      tipo: value.tipo, categoria: value.categoria, concepto: value.concepto.trim(),
      descripcion: value.descripcion?.trim() || undefined, monto: value.monto, metodoPago: value.metodoPago || undefined
    };
    if (this.resumen()?.solicitudesPersistentes !== true) {
      this.error.set('El servidor todavía no confirma el soporte de solicitudes persistentes. Consulta nuevamente antes de registrar.');
      return;
    }
    const datos = JSON.stringify(value);
    this.operacionPendiente.set(true);
    const aceptado = await this.alerts.confirmar({titulo: 'Confirmar movimiento financiero', mensaje: '¿Registrar el movimiento financiero indicado? Importe: ' + payload.monto.toString() + '. Método: ' + (payload.metodoPago ?? 'no indicado'), confirmarTexto: 'Registrar', cancelarTexto: 'Volver'}).catch(()=>false);
    if (!aceptado || this.destroyRef.destroyed || !vigente() || this.loading() || this.resumen()?.solicitudesPersistentes !== true ||
        this.movimientoForm.invalid || JSON.stringify(this.movimientoForm.getRawValue()) !== datos ||
        (selector && (selector.loading() || selector.esValorHistorico() || (selector.value() ?? '') !== (this.movimientoForm.controls.metodoPago.value ?? '')))) {
      this.finalizarOperacion(operacion); return;
    }
    const clave = this.clavePendiente(contexto, 'movimiento');
    if (!clave) { this.finalizarOperacion(operacion); return; }
    this.error.set(null);
    this.finanzasService.registrarManual(payload, clave).pipe(
      switchMap(res => {
        if (!vigente() || !res?.success || !this.movimientoValido(res.data) || res.data.esAutomatico ||
            !['Pagado', 'Anulado'].includes(res.data.estado) || res.data.moduloOrigen !== 'Manual' ||
            res.data.tipo !== payload.tipo || res.data.categoria !== payload.categoria ||
            res.data.concepto !== payload.concepto || res.data.monto !== payload.monto ||
            (res.data.descripcion ?? '') !== (payload.descripcion ?? '') ||
            !this.metodoPagoConfirmado(res.data, payload.metodoPago)) return throwError(() => new Error('Movimiento no confirmado'));
        const ack = res.data;
        this.acuseMovimiento.set({contexto, dato: ack, clave});
        return this.finanzasService.getMovimientos().pipe(map(read => !!read?.success &&
          this.movimientosValidos(read.data) && read.data.some(m => this.mismoMovimiento(m, ack))));
      }),
      defaultIfEmpty(false), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.finalizarOperacion(operacion))
    ).subscribe({
      next: confirmado => {
        if (!vigente()) { this.falloSiContextoVigente(contexto, operacion); return; }
        if (!confirmado) { this.falloOperacion(); return; }
        if (!this.confirmarClave(contexto, 'movimiento', clave)) return;
        this.acuseMovimiento.set(null);
        this.movimientoForm.reset({ tipo: 'Egreso', categoria: 'GastoOperativo', metodoPago: 'Efectivo' });
        this.mostrarFormMovimiento.set(false);
        this.cargarTodo();
      },
      error: () => this.falloSiContextoVigente(contexto, operacion)
    });
  }

  anularMovimiento(m: MovimientoFinanciero): void {
    if (this.loading() || this.operacionPendiente() || !this.datosVigentes() || !this.puedeAnularMovimiento() ||
        !this.movimientosOrigen.some(row => row === m) || m.esAutomatico || m.estado === 'Anulado') return;
    const contexto = this.tenant.contextoVerificado()!;
    const operacion = ++this.operacion;
    const vigente = () => this.operacionVigente(contexto, operacion, 'Anular');
    this.operacionPendiente.set(true);
    this.error.set(null);
    const ref = this.dialog.open(AnularDialogComponent, configurarModal({
      data: { title: 'Anular movimiento', message: `¿Anular "${m.concepto}"?` }
    }));
    ref.afterClosed().pipe(
      switchMap((motivo: string | undefined) => {
        if (!motivo?.trim() || !vigente() || this.destroyRef.destroyed || !this.movimientosOrigen.includes(m) || m.esAutomatico || m.estado === 'Anulado') return of(null);
        const motivoLimpio = motivo.trim();
        if (motivoLimpio.length > 500) {
          this.error.set('El motivo de anulación excede 500 caracteres.');
          return of(null);
        }
        return this.finanzasService.anularMovimiento(m.id, motivoLimpio).pipe(
          switchMap(res => {
            if (!vigente() || !res?.success || !this.movimientoValido(res.data) ||
                res.data.id !== m.id || res.data.esAutomatico || res.data.estado !== 'Anulado' ||
                res.data.motivoAnulacion !== motivoLimpio || !res.data.fechaAnulacion ||
                res.data.monto !== m.monto || res.data.concepto !== m.concepto ||
                (res.data.metodoPagoCodigo ?? '') !== (m.metodoPagoCodigo ?? '') ||
                (res.data.metodoPago ?? '') !== (m.metodoPago ?? ''))
              return throwError(() => new Error('Anulación no confirmada'));
            const ack = res.data;
            return this.finanzasService.getMovimientos().pipe(map(read => !!read?.success &&
              this.movimientosValidos(read.data) && read.data.some(row => this.mismoMovimiento(row, ack))));
          }),
          defaultIfEmpty(false)
        );
      }),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.finalizarOperacion(operacion))
    ).subscribe({
      next: confirmado => {
        if (confirmado === null) return;
        if (!vigente()) { this.falloSiContextoVigente(contexto, operacion); return; }
        if (!confirmado) { this.falloOperacion(); return; }
        this.cargarTodo();
      },
      error: () => this.falloSiContextoVigente(contexto, operacion)
    });
  }

  async registrarRevision(): Promise<void> {
    if (this.loading() || this.operacionPendiente() || !this.datosVigentes() || !this.esAdministrador() ||
        !this.puedeCrearMovimiento() || this.revisionForm.invalid) return;
    if (this.confirmacionRevisionPendiente()) {
      this.error.set('El servidor aceptó una revisión pendiente de verificar. Consulta nuevamente; no vuelvas a registrarla.');
      return;
    }
    const value = this.revisionForm.getRawValue();
    if (!value.fechaDesde || !value.fechaHasta || !value.estadoRevision) return;
    if (value.fechaHasta < value.fechaDesde) {
      this.error.set('La fecha final no puede ser anterior a la inicial.');
      return;
    }
    const contexto = this.tenant.contextoVerificado()!;
    const operacion = ++this.operacion;
    const vigente = () => this.esAdministrador() && this.operacionVigente(contexto, operacion, 'Crear');
    const payload = {
      fechaDesde: value.fechaDesde, fechaHasta: value.fechaHasta, estadoRevision: value.estadoRevision,
      observaciones: value.observaciones?.trim() || undefined
    };
    if (this.resumen()?.solicitudesPersistentes !== true) {
      this.error.set('El servidor todavía no confirma el soporte de solicitudes persistentes. Consulta nuevamente antes de registrar.');
      return;
    }
    const datos = JSON.stringify(value);
    this.operacionPendiente.set(true);
    const aceptado = await this.alerts.confirmar({titulo: 'Confirmar revisión financiera', mensaje: '¿Registrar la revisión del período ' + payload.fechaDesde + ' a ' + payload.fechaHasta + '?', confirmarTexto: 'Registrar', cancelarTexto: 'Volver'}).catch(()=>false);
    if (!aceptado || this.destroyRef.destroyed || !vigente() || this.loading() || this.resumen()?.solicitudesPersistentes !== true ||
        this.revisionForm.invalid || JSON.stringify(this.revisionForm.getRawValue()) !== datos) {
      this.finalizarOperacion(operacion); return;
    }
    const clave = this.clavePendiente(contexto, 'revision');
    if (!clave) { this.finalizarOperacion(operacion); return; }
    this.error.set(null);
    this.finanzasService.registrarRevision(payload, clave).pipe(
      switchMap(res => {
        if (!vigente() || !res?.success || !this.revisionValida(res.data) ||
            res.data.fechaDesde.slice(0, 10) !== payload.fechaDesde ||
            res.data.fechaHasta.slice(0, 10) !== payload.fechaHasta ||
            res.data.estadoRevision !== payload.estadoRevision ||
            (res.data.observaciones ?? '') !== (payload.observaciones ?? ''))
          return throwError(() => new Error('Revisión no confirmada'));
        const ack = res.data;
        this.acuseRevision.set({contexto, dato: ack, clave});
        return this.finanzasService.getRevisiones().pipe(map(read => !!read?.success &&
          this.revisionesValidas(read.data) && read.data.some(r => this.mismaRevision(r, ack))));
      }),
      defaultIfEmpty(false), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.finalizarOperacion(operacion))
    ).subscribe({
      next: confirmado => {
        if (!vigente()) { this.falloSiContextoVigente(contexto, operacion); return; }
        if (!confirmado) { this.falloOperacion(); return; }
        if (!this.confirmarClave(contexto, 'revision', clave)) return;
        this.acuseRevision.set(null);
        this.revisionForm.reset({ estadoRevision: 'Revisado' });
        this.mostrarFormRevision.set(false);
        this.cargarTodo();
      },
      error: () => this.falloSiContextoVigente(contexto, operacion)
    });
  }

  private reconciliarAcuses(contexto: TenantContextoVerificado, movimientos: MovimientoFinanciero[],
                           revisiones: RevisionFinanciera[]): void {
    const movimiento = this.acuseMovimiento();
    if (movimiento?.contexto === contexto && movimientos.some(m => this.mismoMovimiento(m, movimiento.dato)) &&
        this.confirmarClave(contexto, 'movimiento', movimiento.clave)) {
      this.acuseMovimiento.set(null);
      this.movimientoForm.reset({ tipo: 'Egreso', categoria: 'GastoOperativo', metodoPago: 'Efectivo' });
      this.mostrarFormMovimiento.set(false);
    }
    const revision = this.acuseRevision();
    if (this.esAdministrador() && revision?.contexto === contexto && revisiones.some(r => this.mismaRevision(r, revision.dato)) &&
        this.confirmarClave(contexto, 'revision', revision.clave)) {
      this.acuseRevision.set(null);
      this.revisionForm.reset({ estadoRevision: 'Revisado' });
      this.mostrarFormRevision.set(false);
    }
    if (this.confirmacionMovimientoPendiente() || this.confirmacionRevisionPendiente()) {
      this.error.set('Hay un registro aceptado pendiente de verificar. Consulta nuevamente sin repetir el envío.');
    }
  }

  private clavePendiente(contexto: TenantContextoVerificado, tipo: TipoSolicitudFinanciera): string | null {
    try {
      return FinanzasSolicitud.obtener(contexto, tipo);
    } catch {
      this.error.set('No se pudo conservar la identidad de la solicitud. No se enviaron datos.');
      return null;
    }
  }

  private confirmarClave(contexto: TenantContextoVerificado, tipo: TipoSolicitudFinanciera, clave: string): boolean {
    try {
      FinanzasSolicitud.confirmar(contexto, tipo, clave);
      return true;
    } catch {
      this.error.set('Registro confirmado, pero falta cerrar su solicitud. Consulta nuevamente sin repetir el envío.');
      return false;
    }
  }

  private mismaRevision(a: RevisionFinanciera, b: RevisionFinanciera): boolean {
    return a.id === b.id && this.mismoInstante(a.fechaDesde, b.fechaDesde) &&
      this.mismoInstante(a.fechaHasta, b.fechaHasta) && this.mismoInstante(a.fechaRevision, b.fechaRevision) &&
      a.estadoRevision === b.estadoRevision && a.revisadoPorNombreUsuario === b.revisadoPorNombreUsuario &&
      (a.observaciones ?? '') === (b.observaciones ?? '');
  }

  private operacionVigente(contexto: TenantContextoVerificado, operacion: number, accion: 'Crear' | 'Anular'): boolean {
    return this.operacion === operacion && contexto === this.tenant.contextoVerificado() &&
      this.datosVigentes() && this.permisosRuntime.puede('Finanzas', accion);
  }

  private finalizarOperacion(operacion: number): void {
    if (operacion === this.operacion) this.operacionPendiente.set(false);
  }

  private falloSiContextoVigente(contexto: TenantContextoVerificado, operacion: number): void {
    if (this.operacion === operacion && contexto === this.tenant.contextoVerificado() && this.datosVigentes())
      this.falloOperacion();
  }

  private falloOperacion(): void {
    this.contextoDatos.set(null);
    this.error.set(this.confirmacionMovimientoPendiente() || this.confirmacionRevisionPendiente()
      ? 'El servidor aceptó el registro, pero falta verificarlo. Consulta nuevamente sin repetir el envío.'
      : 'No se confirmó la operación. Consulta los registros y, si reintentas, conserva los datos originales de la solicitud.');
  }

  private montoValido(monto: number): boolean {
    if (!Number.isFinite(monto) || monto <= 0) return false;
    const centavos = Math.round(monto * 100);
    return Number.isSafeInteger(centavos) && monto === centavos / 100;
  }

  private movimientoValido(m: MovimientoFinanciero): boolean {
    return !!m && Number.isSafeInteger(m.id) && m.id > 0 && typeof m.fecha === 'string' && Number.isFinite(Date.parse(m.fecha)) &&
      ['Ingreso', 'Egreso', 'Ajuste'].includes(m.tipo) && ['Pendiente', 'Pagado', 'Anulado'].includes(m.estado) &&
      typeof m.concepto === 'string' && typeof m.categoria === 'string' && typeof m.moduloOrigen === 'string' &&
      typeof m.esAutomatico === 'boolean' && typeof m.monto === 'number' && Number.isFinite(m.monto) &&
      [m.descripcion, m.metodoPago, m.metodoPagoCodigo, m.creadoPorNombreUsuario, m.anuladoPorNombreUsuario, m.motivoAnulacion]
        .every(v => v == null || typeof v === 'string') &&
      (m.fechaAnulacion == null || (typeof m.fechaAnulacion === 'string' && Number.isFinite(Date.parse(m.fechaAnulacion))));
  }

  private metodoPagoConfirmado(m: MovimientoFinanciero, solicitado?: string): boolean {
    const codigo = solicitado?.trim().toUpperCase();
    if (!codigo) return m.metodoPago == null && m.metodoPagoCodigo == null;
    return !!m.metodoPago?.trim() && typeof m.metodoPagoCodigo === 'string' &&
      m.metodoPagoCodigo.trim().toUpperCase() === codigo;
  }

  private movimientosValidos(rows: MovimientoFinanciero[]): boolean {
    return Array.isArray(rows) && rows.every(m => this.movimientoValido(m)) &&
      new Set(rows.map(m => m.id)).size === rows.length;
  }

  private revisionValida(r: RevisionFinanciera): boolean {
    return !!r && Number.isSafeInteger(r.id) && r.id > 0 &&
      [r.fechaDesde, r.fechaHasta, r.fechaRevision].every(v => typeof v === 'string' && Number.isFinite(Date.parse(v))) &&
      Date.parse(r.fechaDesde) <= Date.parse(r.fechaHasta) &&
      ['Revisado', 'ConObservaciones'].includes(r.estadoRevision) && typeof r.revisadoPorNombreUsuario === 'string' &&
      (r.observaciones == null || typeof r.observaciones === 'string');
  }

  private revisionesValidas(rows: RevisionFinanciera[]): boolean {
    return Array.isArray(rows) && rows.every(r => this.revisionValida(r)) &&
      new Set(rows.map(r => r.id)).size === rows.length;
  }

  private resumenValido(r: FinanzasResumen): boolean {
    return !!r && [r.ingresosTotales, r.egresosTotales, r.gastosOperativos, r.utilidadBruta, r.margenUtilidadBruta,
      r.utilidadNeta, r.valorInventarioCosto, r.valorInventarioCostoMercaderia, r.valorInventarioCostoInsumosAdministrativos,
      r.valorPotencialVenta, r.valorPotencialVentaMercaderia, r.utilidadInventarioPotencial, r.margenInventarioPotencial,
      r.cuentasPorCobrar, r.cuentasPorPagar, r.balanceOperativo, r.ingresosDelMes].every(v => typeof v === 'number' && Number.isFinite(v)) &&
      [r.ventasDelMes, r.comprasDelMes].every(v => Number.isSafeInteger(v) && v >= 0) &&
      (r.ultimaRevision == null || this.revisionValida(r.ultimaRevision));
  }

  // The API stores UTC in datetime(6). The persisted projection may omit Z
  // and truncate a fractional tick; compare the instant at millisecond precision.
  private mismoInstante(a: string | null | undefined, b: string | null | undefined): boolean {
    if (a == null || b == null) return a == null && b == null;
    const utc = (value: string) => Date.parse(/(?:Z|[+-][0-9]{2}:[0-9]{2})$/i.test(value) ? value : value + 'Z');
    const first = utc(a);
    const second = utc(b);
    return Number.isFinite(first) && Number.isFinite(second) && Math.abs(first - second) <= 1;
  }

  private mismoMovimiento(a: MovimientoFinanciero, b: MovimientoFinanciero): boolean {
    return a.id === b.id && a.tipo === b.tipo && a.categoria === b.categoria && a.concepto === b.concepto &&
      a.monto === b.monto && a.estado === b.estado && a.esAutomatico === b.esAutomatico &&
      a.moduloOrigen === b.moduloOrigen && (a.descripcion ?? '') === (b.descripcion ?? '') &&
      (a.metodoPago ?? '') === (b.metodoPago ?? '') &&
      (a.metodoPagoCodigo ?? '') === (b.metodoPagoCodigo ?? '') && (a.motivoAnulacion ?? '') === (b.motivoAnulacion ?? '') &&
      this.mismoInstante(a.fecha, b.fecha) && this.mismoInstante(a.fechaAnulacion, b.fechaAnulacion) &&
      (a.creadoPorNombreUsuario ?? '') === (b.creadoPorNombreUsuario ?? '') &&
      (a.anuladoPorNombreUsuario ?? '') === (b.anuladoPorNombreUsuario ?? '');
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
