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
  UpdateCuentaBancariaDto, UnidadCuentaOperativa
} from '../../core/models/cuenta-bancaria';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { ConfirmacionFxTesoreria, VistaLiquidacionFx, importeFxExacto, validarVistaFx, confirmarVistaFx } from '../../core/models/liquidacion-fx';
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
  monedaExtracto: string;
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
  readonly ocupado = () => this.submitting() || this.reconSubmitting() || this.reconLoading() || this.confirmandoOperacion() || this.transferCargando() || this.cotizandoTransfer();
  readonly transferAbierta=signal(false);
  readonly transferCargando=signal(false);
  readonly cotizandoTransfer=signal(false);
  readonly transferError=signal('');
  readonly transferExito=signal(false);
  readonly transferCuentas=signal<CuentaBancaria[]>([]);
  readonly transferBase=signal<string|null>(null);
  readonly transferCotizacion=signal<VistaLiquidacionFx|null>(null);
  readonly transferPendiente=signal<{clave:string;huella:string;conversion?:ConfirmacionFxTesoreria}|null>(null);
  transfer={origen:0,destino:0,monto:0,referencia:''};
  private transferSec=0;
  private claveTransfer():string {
    const ctx=this.contextoInicial;
    if(!ctx||!this.contextoVigente())throw new Error('No hay ámbito autorizado.');
    return 'solqaryn.transferencia.v1:'+ctx.empresaId+':'+ctx.usuarioId;
  }
  private leerTransferPendiente():{clave:string;huella:string;conversion?:ConfirmacionFxTesoreria}|null {
    const raw=sessionStorage.getItem(this.claveTransfer());
    if(!raw)return null;
    const v=JSON.parse(raw);
    if(!v||typeof v.clave!=='string'||!/^[0-9a-f-]{36}$/i.test(v.clave)||typeof v.huella!=='string'||!/^[0-9a-f]{64}$/.test(v.huella)||
      (v.conversion&&(!Number.isSafeInteger(v.conversion.tasaId)||v.conversion.tasaId<=0||!Number.isSafeInteger(v.conversion.revision)||v.conversion.revision<=0||typeof v.conversion.importeDestinoEsperado!=='string')))
      throw new Error('Identidad de transferencia no acreditada.');
    return v;
  }
  cambiarTransfer():void{
    this.transferSec++;this.cotizandoTransfer.set(false);this.transferCotizacion.set(null);this.transferError.set('');this.transferExito.set(false);
  }
  origenTransfer(){return this.transferCuentas().find(c=>c.id===this.transfer.origen);}
  destinoTransfer(){return this.transferCuentas().find(c=>c.id===this.transfer.destino);}
  requiereTransferFx():boolean{return !!this.origenTransfer()&&!!this.destinoTransfer()&&this.origenTransfer()!.moneda!==this.destinoTransfer()!.moneda;}
  transferValida():boolean {
    const o=this.origenTransfer(),d=this.destinoTransfer(),base=this.transferBase();
    return this.puedeCrear()&&!!o&&!!d&&o.id!==d.id&&!!base&&(o.moneda===base||d.moneda===base)&&
      !!importeFxExacto(this.transfer.monto)&&this.transfer.referencia.trim().length<=120&&
      (!this.requiereTransferFx()||(Number.isSafeInteger(o.monedaEspecificacionId)&&!!o.monedaEspecificacionId&&Number.isSafeInteger(d.monedaEspecificacionId)&&!!d.monedaEspecificacionId));
  }
  vistaTransferVigente():boolean {
    const o=this.origenTransfer(),d=this.destinoTransfer(),m=importeFxExacto(this.transfer.monto);
    return !!o&&!!d&&!!m&&validarVistaFx(this.transferCotizacion(),o.moneda,d.moneda,m);
  }
  puedeConfirmarTransfer():boolean {
    const pendiente=this.transferPendiente();
    return this.transferValida()&&(!this.requiereTransferFx()||this.vistaTransferVigente()||!!pendiente?.conversion)&&(!pendiente||!!pendiente.conversion===this.requiereTransferFx());
  }
  async abrirTransfer():Promise<void>{
    if(!this.puedeCrear()||this.ocupado()||this.transferAbierta()||this.mostrarFormulario())return;
    this.cambiarTransfer();this.transferCargando.set(true);
    try{
      const pendiente=this.leerTransferPendiente();
      const [cuentas,base]=await Promise.all([
        firstValueFrom(this.cuentaService.getActivas().pipe(takeUntilDestroyed(this.destroyRef))),
        firstValueFrom(this.cuentaService.getMonedaBase().pipe(takeUntilDestroyed(this.destroyRef)))]);
      if(!this.puedeCrear()||!this.contextoVigente())return;
      if(!Array.isArray(cuentas)||cuentas.some(x=>!x||!Number.isSafeInteger(x.id)||x.id<=0||x.estado!==EstadoCuentaBancaria.Activa||typeof x.nombre!=='string'||!/^[A-Z]{3}$/.test(x.moneda))||
        new Set(cuentas.map(x=>x.id)).size!==cuentas.length||!/^[A-Z]{3}$/.test(base.codigo))throw new Error('Cuentas monetarias no acreditadas.');
      this.transferCuentas.set(cuentas);this.transferBase.set(base.codigo);this.transferPendiente.set(pendiente);this.transfer={origen:0,destino:0,monto:0,referencia:''};this.transferAbierta.set(true);
    }catch{if(this.contextoVigente())this.errorMessage.set('No fue posible abrir la transferencia con cuentas e identidad acreditadas.');}
    finally{this.transferCargando.set(false);}
  }
  cerrarTransfer():void{
    if(this.ocupado())return;
    this.cambiarTransfer();this.transferAbierta.set(false);this.transferCuentas.set([]);this.transferBase.set(null);
  }
  cotizarTransfer():void{
    if(!this.transferValida()||!this.requiereTransferFx()||this.ocupado()||this.transferPendiente())return;
    const o=this.origenTransfer()!,d=this.destinoTransfer()!,monto=importeFxExacto(this.transfer.monto)!;
    this.cambiarTransfer();const seq=this.transferSec;this.cotizandoTransfer.set(true);
    const actual=()=>seq===this.transferSec&&this.puedeCrear()&&this.transferAbierta()&&this.origenTransfer()===o&&this.destinoTransfer()===d&&importeFxExacto(this.transfer.monto)===monto;
    this.cuentaService.cotizarTransferenciaFx(o.id,d.id,monto).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:v=>{if(actual()){this.cotizandoTransfer.set(false);if(validarVistaFx(v,o.moneda,d.moneda,monto))this.transferCotizacion.set(v);else this.transferError.set('Cotización no acreditada.');}},
      error:e=>{if(actual()){this.cotizandoTransfer.set(false);this.transferError.set(this.extractErrorMessage(e,'No se pudo cotizar.'));}}
    });
  }
  async confirmarTransfer():Promise<void>{
    if(this.ocupado()||!this.puedeConfirmarTransfer()||!this.transferAbierta())return;
    const o=this.origenTransfer()!,d=this.destinoTransfer()!,prev=this.transferPendiente();
    const conversion=prev?.conversion??(this.requiereTransferFx()?confirmarVistaFx(this.transferCotizacion()!):undefined);
    const datos={cuentaId:o.id,cuentaDestinoId:d.id,monto:this.transfer.monto,referencia:this.transfer.referencia.trim(),conversion};
    const original=JSON.stringify(this.transfer);
    const vigente=()=>this.transferAbierta()&&this.puedeConfirmarTransfer()&&this.puedeCrear()&&this.transferPendiente()===prev&&JSON.stringify(this.transfer)===original;
    const aceptada=await this.confirmarOperacion('Confirmar transferencia interna',
      datos.monto+' '+o.moneda+' → '+(conversion?conversion.importeDestinoEsperado:datos.monto)+' '+d.moneda+'. No envía dinero a un banco.', 'Registrar transferencia', vigente);
    if(!aceptada||!vigente()||this.ocupado())return;
    this.submitting.set(true);
    try{
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(datos)));
      const huella=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
      if(!vigente())return;
      const actual=this.leerTransferPendiente();
      if(JSON.stringify(actual)!==JSON.stringify(prev)||actual&&actual.huella!==huella)throw new Error('Conserva el mismo importe, cuentas, referencia y cotización de la transferencia pendiente.');
      const pendiente=actual??{clave:crypto.randomUUID(),huella,...(conversion?{conversion}:{})};
      sessionStorage.setItem(this.claveTransfer(),JSON.stringify(pendiente));this.transferPendiente.set(pendiente);
      await firstValueFrom(this.cuentaService.registrarTransferencia({...datos,idempotencyKey:pendiente.clave}).pipe(takeUntilDestroyed(this.destroyRef)));
      if(!this.contextoVigente())return;
      if(this.leerTransferPendiente()?.clave!==pendiente.clave)throw new Error('La identidad de la solicitud cambió.');
      sessionStorage.removeItem(this.claveTransfer());this.transferPendiente.set(null);this.transfer={origen:0,destino:0,monto:0,referencia:''};this.cambiarTransfer();this.transferExito.set(true);
    }catch(e){if(this.contextoVigente())this.transferError.set(this.extractErrorMessage(e as HttpErrorResponse,'No se pudo confirmar. Reintenta únicamente los datos originales.'));}
    finally{this.submitting.set(false);}
  }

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
      this.transferAbierta.set(false);this.transferCuentas.set([]);this.transferBase.set(null);this.transferPendiente.set(null);this.cambiarTransfer();
      this.unidadBase.set(null);
      this.monedasOperativas.set([]);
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
    const secundaria=unidad&&formValue.moneda!==unidad.codigo
      ? this.monedasOperativas().find(x=>x.codigo===formValue.moneda&&!x.esBase):undefined;
    if(!unidad||(formValue.moneda!==unidad.codigo&&(!secundaria||unidad.legado||formValue.saldoInicial!==0))) {
      this.submitting.set(false);this.errorMessage.set('Selecciona una moneda vigente. La cuenta secundaria abre con saldo cero.');return;
    }
    const dto: CreateCuentaBancariaDto = secundaria
      ? {...formValue,moneda:secundaria.codigo,monedaEspecificacionId:secundaria.especificacionId,monedaRevision:secundaria.revision}
      : {...formValue,moneda:unidad.codigo};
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
  readonly monedasOperativas=signal<UnidadCuentaOperativa[]>([]);
  esSecundaria():boolean {
    const base=this.unidadBase();return !!base&&!this.cuentaEnEdicion()&&this.formulario.controls.moneda.value!==base.codigo;
  }
  seleccionarMonedaOperativa(codigo:string):void {
    if(!this.contextoVigente()||this.cuentaEnEdicion()||this.ocupado()||!this.monedasOperativas().some(x=>x.codigo===codigo))return;
    this.formulario.patchValue({moneda:codigo});
    if(this.esSecundaria())this.formulario.patchValue({saldoInicial:0});
  }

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
      this.monedasOperativas.set([]);
      this.submitting.set(true);
      try {
        const unidad=await firstValueFrom(this.cuentaService.getMonedaBase().pipe(takeUntilDestroyed(this.destroyRef)));
        if(!permitido()||this.mostrarFormulario()||!this.contextoVigente())return;
        if(!/^[A-Z]{3}$/.test(unidad.codigo)||!Number.isInteger(unidad.decimales)||unidad.decimales<0||unidad.decimales>2)
          throw new Error('Unidad monetaria no disponible.');
        const operativas=unidad.legado?[]:await firstValueFrom(this.cuentaService.getMonedasOperativas().pipe(takeUntilDestroyed(this.destroyRef)));
        if(!permitido()||this.mostrarFormulario()||!this.contextoVigente())return;
        if(!Array.isArray(operativas)||operativas.some(x=>!x||!Number.isSafeInteger(x.especificacionId)||x.especificacionId<=0||
          !Number.isSafeInteger(x.monedaId)||x.monedaId<=0||!Number.isSafeInteger(x.revision)||x.revision<=0||
          !/^[A-Z]{3}$/.test(x.codigo)||typeof x.nombre!=='string'||!Number.isInteger(x.decimales)||x.decimales<0||x.decimales>2||typeof x.esBase!=='boolean')||
          new Set(operativas.map(x=>x.codigo)).size!==operativas.length||new Set(operativas.map(x=>x.especificacionId)).size!==operativas.length||
          !unidad.legado&&(operativas.filter(x=>x.esBase).length!==1||!operativas.some(x=>x.esBase&&x.codigo===unidad.codigo&&x.decimales===unidad.decimales)))
          throw new Error('Catálogo monetario no acreditado.');
        this.unidadBase.set(unidad);this.monedasOperativas.set(operativas);
        this.formulario.patchValue({moneda:unidad.codigo});
        this.cuentaInicial=JSON.stringify(this.formulario.getRawValue());
      } catch {
        if(this.contextoVigente())this.errorMessage.set('No se pudieron consultar las monedas autorizadas. Intenta de nuevo.');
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
      monedaExtracto:cuenta.moneda,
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
