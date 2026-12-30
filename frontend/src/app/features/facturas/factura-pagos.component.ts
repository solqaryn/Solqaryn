import {FechaRegionalPipe, MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { DestinoTesoreriaComponent, SeleccionTesoreria } from '../../shared/tesoreria/destino-tesoreria.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, distinctUntilChanged, forkJoin, map, takeUntil } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { Factura, FacturaPago, RegistrarFacturaPago } from '../../core/models/factura.model';
import { BancoLookup, MetodoPago } from '../../core/models/metodo-pago.model';
import { CuentaBancariaService } from '../../core/services/cuenta-bancaria.service';
import { ConfirmacionFxTesoreria, VistaLiquidacionFx, importeFxExacto, validarVistaFx, confirmarVistaFx, validarReciboFx, coincideReciboFx } from '../../core/models/liquidacion-fx';
import { FacturaService } from '../../services/factura.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import {
  EstadoPagoOnline,
  PagoOnline,
  PagoOnlineService
} from '../../services/pago-online.service';

@Component({
  selector: 'app-factura-pagos',
  standalone: true,
  imports: [FechaRegionalPipe, MonedaRegionalPipe, MatTooltipModule, ConsultaRegistroDirective, DestinoTesoreriaComponent,
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule
  ],
  templateUrl: './factura-pagos.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './factura-pagos.component.scss'
})
export class FacturaPagosComponent implements OnInit {
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cambioFactura = new Subject<void>();
  private secuenciaOnline = 0;
  private readonly cuentaFxService=inject(CuentaBancariaService);
  private secuenciaFx=0;
  monedaCuentaFx?:string;
  readonly cotizacionFx=signal<VistaLiquidacionFx|null>(null);
  readonly cotizandoFx=signal(false);
  readonly errorFx=signal('');
  readonly solicitudFxPendiente=signal<{clave:string;actor:number;huella:string;conversion:ConfirmacionFxTesoreria}|null>(null);
  private invalidarFx():void { this.secuenciaFx++;this.cotizacionFx.set(null);this.cotizandoFx.set(false);this.errorFx.set('');delete this.pago.conversion; }
  montoFxCambio():void {this.invalidarFx();}
  requiereFx():boolean {return !!this.monedaCuentaFx && !!this.pago.cuentaBancariaDestinoId && this.monedaCuentaFx!==this.factura()?.moneda;}
  cotizarFx():void{
    const factura=this.factura(),ctx=this.tenantContext.contextoVerificado(),cuenta=this.pago.cuentaBancariaDestinoId;
    const monto=importeFxExacto(this.pago.monto),destino=this.monedaCuentaFx;
    if(!factura||!ctx||!cuenta||!destino||!monto||!this.requiereFx()||this.pago.monto>factura.saldoPendiente||
       this.guardando()||this.confirmandoPago()||this.pagoPendiente())return;
    this.invalidarFx();const seq=this.secuenciaFx;this.cotizandoFx.set(true);
    const actual=()=>seq===this.secuenciaFx&&this.factura()===factura&&this.tenantContext.contextoVerificado()===ctx&&
      this.pago.cuentaBancariaDestinoId===cuenta&&this.monedaCuentaFx===destino&&importeFxExacto(this.pago.monto)===monto;
    this.cuentaFxService.cotizarDocumentoFx(cuenta,monto).pipe(takeUntil(this.cambioFactura),takeUntilDestroyed(this.destroyRef)).subscribe({
      next:v=>{if(actual()){this.cotizandoFx.set(false);if(validarVistaFx(v,factura.moneda,destino,monto))this.cotizacionFx.set(v);else this.errorFx.set('Cotización incompleta o vencida.');}},
      error:e=>{if(actual()){this.cotizandoFx.set(false);this.errorFx.set(e.error?.message||'No se pudo cotizar.');}}
    });
  }
  vistaFxVigente():boolean{
    const f=this.factura(),monto=importeFxExacto(this.pago.monto),destino=this.monedaCuentaFx;
    return !!f&&!!monto&&!!destino&&this.pago.monto<=f.saldoPendiente&&validarVistaFx(this.cotizacionFx(),f.moneda,destino,monto);
  }
  private async huellaFx(datos:RegistrarFacturaPago):Promise<string>{
    const raw=JSON.stringify([datos.cuentaBancariaDestinoId,datos.saldoEsperado,datos.monto,datos.metodoPago,datos.bancoId,datos.referencia??null,datos.observaciones??null,datos.conversion?.tasaId,datos.conversion?.revision,datos.conversion?.importeDestinoEsperado]);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  }
  readonly factura = signal<Factura | null>(null);
  readonly cargando = signal(true);
  readonly cargandoCatalogos = signal(true);
  readonly errorCarga = signal<string | null>(null);
  readonly errorCatalogos = signal(false);
  readonly guardando = signal(false);
  readonly confirmandoPago = signal(false);
  readonly pagoPendiente = signal(false);
  readonly almacenamientoSeguro = signal(true);
  readonly anulandoId = signal<number | null>(null);
  readonly metodosPago = signal<MetodoPago[]>([]);
  readonly bancos = signal<BancoLookup[]>([]);

  readonly pagosOnline = signal<PagoOnline[]>([]);
  readonly cargandoOnline = signal(false);
  readonly iniciandoOnline = signal(false);
  readonly errorOnline = signal<string | null>(null);
  readonly errorListadoOnline = signal<string | null>(null);
  readonly paginaOnline = signal(1);
  readonly totalOnline = signal(0);
  readonly tamanoPaginaOnline = 25;
  private readonly solicitudesOnline = new Map<string, string>();
  readonly estadoOnlineFiltro = signal<EstadoPagoOnline | undefined>(undefined);
  readonly estadosOnline = [
    { value: EstadoPagoOnline.Pendiente, label: 'Pendiente' },
    { value: EstadoPagoOnline.Confirmado, label: 'Confirmado' },
    { value: EstadoPagoOnline.Fallido, label: 'Fallido' }
  ];

  pago: RegistrarFacturaPago = this.nuevoPago();
  pagoOnline = { monto: 0, moneda: '', proveedor: 'demo' };

  constructor(
    private readonly route: ActivatedRoute,
    private readonly facturaService: FacturaService,
    private readonly metodoPagoService: MetodoPagoService,
    private readonly pagoOnlineService: PagoOnlineService,
    private readonly tenantContext: TenantContextService,
    private readonly snackBar: MatSnackBar,
    private readonly alerts: AppAlertService
  ) {}

  ngOnInit(): void {
    this.cargarCatalogos();
    this.route.paramMap.pipe(
      map(params => Number(params.get('id'))), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)
    ).subscribe(id => this.cargar(id));
  }

  cargar(id = Number(this.route.snapshot.paramMap.get('id'))): void {
    this.cambioFactura.next();
    this.secuenciaOnline++;
    this.factura.set(null);
    this.errorCarga.set(null);
    this.pagosOnline.set([]);
    this.errorOnline.set(null);
    this.errorListadoOnline.set(null);
    this.cargandoOnline.set(false);
    this.iniciandoOnline.set(false);
    this.guardando.set(false);
    this.pagoPendiente.set(false);
    this.almacenamientoSeguro.set(true);
    this.anulandoId.set(null);
    this.estadoOnlineFiltro.set(undefined);
    this.paginaOnline.set(1);
    this.totalOnline.set(0);
    this.pago = this.nuevoPago();
    this.monedaCuentaFx=undefined;this.solicitudFxPendiente.set(null);this.invalidarFx();
    this.pagoOnline = { monto: 0, moneda: '', proveedor: 'demo' };
    this.cargando.set(true);
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.errorCarga.set('La factura no está disponible o no tienes acceso a ella.');
      this.cargando.set(false);
      return;
    }
    const empresa = this.tenantContext.empresaIdVerificada();
    this.facturaService.getById(id).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (respuesta) => {
        const f = respuesta?.data;
        if (respuesta?.success !== true || !f || f.id !== id || !empresa ||
            empresa !== this.tenantContext.empresaIdVerificada() || typeof f.moneda !== 'string' || !/^[A-Z]{3}$/.test(f.moneda) ||
            ![f.total, f.totalPagado, f.saldoPendiente].every(Number.isFinite) || !Array.isArray(f.pagos) ||
            !f.pagos.every(item => item && Number.isSafeInteger(item.id) && Number.isFinite(item.monto) &&
              Number.isFinite(item.montoRecibido) && Number.isFinite(item.cambio) && typeof item.anulado === 'boolean'&&
              (item.liquidacionFx==null||validarReciboFx(item.liquidacionFx,item.id,f.moneda)))) {
          this.errorCarga.set('No se recibieron datos válidos para los pagos de esta factura.');
          this.cargando.set(false);
          return;
        }
        this.factura.set(respuesta.data);
        this.pagoOnline.moneda = respuesta.data.moneda;
        const saldo = Math.max(0, respuesta.data.saldoPendiente);
        this.pago.monto = saldo;
        this.pagoOnline.monto = saldo;
        this.normalizarMetodoPago();
        this.cargando.set(false);
        this.cargarPagosOnline();
        this.comprobarCobroPendiente(respuesta.data);
      },
      error: (error) => {
        this.cargando.set(false);
        this.errorCarga.set(error.status === 403 || error.status === 404
          ? 'La factura no está disponible o no tienes acceso a ella.'
          : 'No se pudieron consultar los pagos. Comprueba la conexión y reintenta.');
      }
    });
  }

  cargarCatalogos(): void {
    this.cargandoCatalogos.set(true);
    this.errorCatalogos.set(false);
    this.metodosPago.set([]);
    this.bancos.set([]);
    forkJoin({
      metodos: this.metodoPagoService.getActivos(),
      bancos: this.metodoPagoService.getBancosActivos()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ metodos, bancos }) => {
        if (!metodos.success || !Array.isArray(metodos.data) || !bancos.success || !Array.isArray(bancos.data)) {
          this.metodosPago.set([]);
          this.bancos.set([]);
          this.cargandoCatalogos.set(false);
          this.errorCatalogos.set(true);
          return;
        }
        const activos = [...metodos.data]
          .filter((metodo) => metodo.activo)
          .sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo));
        this.metodosPago.set(activos);
        this.bancos.set([...bancos.data].sort((a, b) => a.nombre.localeCompare(b.nombre)));
        this.normalizarMetodoPago();
        this.cargandoCatalogos.set(false);
      },
      error: () => {
        this.metodosPago.set([]);
        this.bancos.set([]);
        this.cargandoCatalogos.set(false);
        this.errorCatalogos.set(true);
      }
    });
  }

  destinoTesoreriaIncompleto=false;
  permiteCuentaTesoreria(): boolean {
    return this.permisos.puede('Finanzas','Crear') && this.permisos.puede('Finanzas','Ver')
      && !!this.metodoSeleccionado()?.requiereBanco && !!this.pago.bancoId;
  }
  permiteCajaTesoreria(): boolean {
    return this.permisos.puede('Caja','Crear') && this.permisos.puede('Caja','Ver')
      && (this.metodoSeleccionado()?.tipo ?? '').toLowerCase() === 'efectivo';
  }
  seleccionarDestinoTesoreria(d: SeleccionTesoreria): void {
    this.invalidarFx();this.monedaCuentaFx=d.monedaCuenta;
    this.destinoTesoreriaIncompleto=!!d.pendiente;
    this.pago.cuentaBancariaDestinoId = this.permiteCuentaTesoreria() ? d.cuenta : undefined;
    this.pago.cajaSesionDestinoId = this.permiteCajaTesoreria() ? d.sesion : undefined;
  }
  limpiarDestinoTesoreria(): void {
    this.invalidarFx();this.monedaCuentaFx=undefined;
    this.destinoTesoreriaIncompleto=false;
    this.pago.cuentaBancariaDestinoId=undefined;
    this.pago.cajaSesionDestinoId=undefined;
  }

  metodoSeleccionado(): MetodoPago | undefined {
    const valor = this.pago.metodoPago?.trim().toLocaleLowerCase('es');
    return this.metodosPago().find((metodo) =>
      metodo.codigo.toLocaleLowerCase('es') === valor
      || metodo.nombre.toLocaleLowerCase('es') === valor
    );
  }

  onMetodoPagoChange(): void {
    this.limpiarDestinoTesoreria();
    const metodo = this.metodoSeleccionado();
    if (!metodo?.requiereBanco) this.pago.bancoId = undefined;
  }

  cambioEstimado(): number {
    const factura = this.factura();
    const metodo = this.metodoSeleccionado();
    if (this.requiereFx() || !factura || !metodo?.permiteCambio || this.pago.monto <= factura.saldoPendiente) return 0;
    return Math.round((this.pago.monto - factura.saldoPendiente) * 100) / 100;
  }

  private claveSesion(empresa: number, factura: number): string {
    return `solqaryn.cobro-pendiente.v1:${empresa}:${factura}`;
  }

  private comprobarCobroPendiente(factura: Factura): void {
    this.pagoPendiente.set(false);
    const empresa = this.tenantContext.empresaIdVerificada();
    if (!empresa || factura.cobroIdempotente !== true) return;
    try {
      const pendiente = sessionStorage.getItem(this.claveSesion(empresa, factura.id));
      this.almacenamientoSeguro.set(true);
      if (pendiente) {
        const raw=sessionStorage.getItem(this.claveSesion(empresa,factura.id)+':fx');
        if(raw){
          const fx=JSON.parse(raw),ctx=this.tenantContext.contextoVerificado();
          if(!ctx||fx.clave!==pendiente||fx.actor!==ctx.usuarioId||!/^[0-9a-f]{64}$/.test(fx.huella)||!Number.isSafeInteger(fx.conversion?.tasaId)||!Number.isSafeInteger(fx.conversion?.revision)||typeof fx.conversion?.importeDestinoEsperado!=='string')throw new Error('Metadatos FX inválidos');
          this.solicitudFxPendiente.set(fx);
        }
        this.pagoPendiente.set(true);
        this.pago.monto = 0;
        this.recuperarPago();
      }
    } catch {
      this.almacenamientoSeguro.set(false);
    }
  }

  recuperarPago(): void {
    const factura = this.factura();
    const empresa = this.tenantContext.empresaIdVerificada();
    if (!factura || !empresa || this.guardando() || this.confirmandoPago() || factura.cobroIdempotente !== true ||
        !this.permisos.puede('Facturacion', 'Aplicar')) return;
    const storageKey = this.claveSesion(empresa, factura.id);
    let clave: string | null;
    try { clave = sessionStorage.getItem(storageKey); }
    catch { this.almacenamientoSeguro.set(false); return; }
    if (!clave) return;
    this.guardando.set(true);
    this.facturaService.recuperarPago(factura.id, clave).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        if (respuesta.success && respuesta.data?.id === factura.id && respuesta.data.cobroIdempotente === true &&
            this.factura()?.id === factura.id && this.tenantContext.empresaIdVerificada() === empresa)
          this.confirmarCobro(respuesta.data, storageKey, clave!);
      },
      error: (error) => {
        this.guardando.set(false);
        this.snackBar.open(error.status === 404
          ? 'No hay un cobro confirmado con esa clave. Reintenta con los datos originales.'
          : 'No se pudo verificar el cobro. Conserva la solicitud pendiente.', 'Cerrar', { duration: 7000 });
      }
    });
  }

  private confirmarCobro(factura: Factura, storageKey: string, clave: string): void {
    const fx=this.solicitudFxPendiente();
    if(fx&&(!Number.isSafeInteger(factura.pagoConfirmadoId)||!factura.pagos.some(p=>p.id===factura.pagoConfirmadoId&&
      coincideReciboFx(p.liquidacionFx,p.id,factura.moneda,fx.conversion,this.monedaCuentaFx)))){
      this.guardando.set(false);this.snackBar.open('Falta verificar la liquidación histórica del cobro. Conserva la solicitud pendiente.','Cerrar',{duration:6000});return;
    }
    try {
      if (sessionStorage.getItem(storageKey) === clave) {sessionStorage.removeItem(storageKey);sessionStorage.removeItem(storageKey+':fx');}
      this.solicitudFxPendiente.set(null);this.monedaCuentaFx=undefined;this.invalidarFx();
      this.pagoPendiente.set(false);
    } catch { this.almacenamientoSeguro.set(false); }
    this.factura.set(factura);
    const saldo = Math.max(0, factura.saldoPendiente);
    this.pago = this.nuevoPago(saldo);
    this.pagoOnline.monto = saldo;
    this.normalizarMetodoPago();
    this.guardando.set(false);
    this.snackBar.open('Solicitud de cobro confirmada. Consulta el historial actualizado.', 'Cerrar', { duration: 3500 });
  }

  private datosCobro(factura: Factura): RegistrarFacturaPago {
    return {
      ...this.pago,
      saldoEsperado: factura.saldoPendiente,
      bancoId: this.pago.bancoId || undefined,
      cuentaBancariaDestinoId: this.permiteCuentaTesoreria() ? this.pago.cuentaBancariaDestinoId : undefined,
      cajaSesionDestinoId: this.permiteCajaTesoreria() ? this.pago.cajaSesionDestinoId : undefined,
      referencia: this.pago.referencia?.trim() || undefined,
      observaciones: this.pago.observaciones?.trim() || undefined,
      conversion: this.requiereFx() ? (this.solicitudFxPendiente()?.conversion ?? (this.vistaFxVigente()?confirmarVistaFx(this.cotizacionFx()!):undefined)):undefined
    };
  }

  async registrarPago(): Promise<void> {
    const factura = this.factura();
    const contexto = this.tenantContext.contextoVerificado();
    const empresa = this.tenantContext.empresaIdVerificada();
    const metodo = this.metodoSeleccionado();
    if (!factura || !contexto || !empresa || contexto.empresaId !== empresa || !metodo ||
        !this.puedeRegistrar() || this.destinoTesoreriaIncompleto) return;
    const datos = this.datosCobro(factura);
    const estado = JSON.stringify(datos);
    const destino = datos.conversion?('Cuenta bancaria: importe nativo confirmado '+datos.conversion.importeDestinoEsperado+' '+this.monedaCuentaFx+'. Tasa #'+datos.conversion.tasaId+', revisión '+datos.conversion.revision):datos.cuentaBancariaDestinoId ? 'Cuenta bancaria seleccionada'
      : datos.cajaSesionDestinoId ? 'Sesión de caja seleccionada' : 'Sin destino de tesorería adicional';
    this.confirmandoPago.set(true);
    let aceptado = false;
    try {
      aceptado = await this.alerts.confirmar({
        titulo: 'Confirmar cobro',
        mensaje: `Factura ${factura.numeroFactura || 'seleccionada'}: ${datos.monto.toFixed(2)} ${factura.moneda}, ${metodo.nombre}.`,
        detalle: `${destino}. Se registrará el cobro y se actualizará el saldo. Verifica los datos antes de continuar.`,
        confirmarTexto: 'Registrar cobro',
        cancelarTexto: 'Volver'
      });
    } catch { aceptado = false; }
    finally { this.confirmandoPago.set(false); }

    if (aceptado !== true || this.destroyRef.destroyed || this.factura() !== factura ||
        this.tenantContext.contextoVerificado() !== contexto ||
        this.tenantContext.empresaIdVerificada() !== empresa || this.metodoSeleccionado() !== metodo ||
        !this.puedeRegistrar() || this.destinoTesoreriaIncompleto ||
        JSON.stringify(this.datosCobro(factura)) !== estado) return;

    const storageKey = this.claveSesion(empresa, factura.id);
    let clave: string;
    this.guardando.set(true);
    try {
      clave = sessionStorage.getItem(storageKey) ?? globalThis.crypto.randomUUID();
      if(datos.conversion){
        const huella=await this.huellaFx(datos);
        if(this.factura()!==factura||this.tenantContext.contextoVerificado()!==contexto||JSON.stringify(this.datosCobro(factura))!==estado){this.guardando.set(false);return;}
        const previo=this.solicitudFxPendiente();
        if(previo&&(previo.clave!==clave||previo.actor!==contexto.usuarioId||previo.huella!==huella)){
          this.guardando.set(false);this.snackBar.open('La solicitud no coincide con el cobro FX pendiente. Recupera primero su resultado.', 'Cerrar',{duration:6000});return;
        }
        if(!previo&&this.pagoPendiente())throw new Error('Otra solicitud ya está pendiente');
        const fx=previo??{clave,actor:contexto.usuarioId,huella,conversion:datos.conversion};
        sessionStorage.setItem(storageKey+':fx',JSON.stringify(fx));this.solicitudFxPendiente.set(fx);
      }else if(this.solicitudFxPendiente())throw new Error('Solicitud FX pendiente');
      sessionStorage.setItem(storageKey, clave);
      this.pagoPendiente.set(true);
    } catch {
      this.guardando.set(false);this.almacenamientoSeguro.set(false);
      this.snackBar.open('No se pudo conservar la clave del cobro. No se envió la solicitud.', 'Cerrar', { duration: 6000 });
      return;
    }
    this.guardando.set(true);
    this.facturaService.registrarPago(factura.id, {
      ...datos, claveIdempotencia: clave
    }).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        if (!respuesta.success || !respuesta.data || respuesta.data.id !== factura.id || respuesta.data.cobroIdempotente !== true) {
          this.snackBar.open(respuesta.message || 'No se pudo confirmar el cobro. Reintenta la misma solicitud.', 'Cerrar', { duration: 5000 });
          return;
        }
        if (this.factura()?.id !== factura.id || this.tenantContext.empresaIdVerificada() !== empresa) return;
        this.confirmarCobro(respuesta.data, storageKey, clave);
      },
      error: (error) => {
        this.guardando.set(false);
        this.snackBar.open(error.error?.message ?? 'No se pudo confirmar el cobro. Reintenta la misma solicitud.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  async anularPago(pago: FacturaPago): Promise<void> {
    const factura = this.factura();
    if (!factura || !this.puedeAnular(pago)) return;
    const empresaId = this.tenantContext.empresaIdVerificada();
    const contexto = this.tenantContext.contextoVerificado();
    if (!contexto || contexto.empresaId !== empresaId) return;
    this.anulandoId.set(pago.id);
    let motivo: string | null;
    try {
      motivo = await this.alerts.solicitarTexto({
      titulo: 'Anular pago',
      mensaje: `El pago aplicado a ${factura.numeroFactura || `FAC-${factura.id}`} se revertirá.`,
      detalle: 'El saldo de la factura y el movimiento financiero se recalcularán; indica el motivo para la auditoría.',
      tipo: 'peligro',
      entrada: { etiqueta: 'Motivo de anulación', requerida: true },
      confirmarTexto: 'Anular pago'
      });
    } catch {
      if (this.factura() === factura) this.anulandoId.set(null);
      return;
    }
    if (this.destroyRef.destroyed || this.factura() !== factura || empresaId !== this.tenantContext.empresaIdVerificada() || this.tenantContext.contextoVerificado() !== contexto) {
      if (!this.destroyRef.destroyed && this.factura() === factura && this.anulandoId() === pago.id) this.anulandoId.set(null);
      return;
    }
    if (!motivo?.trim() ||
        !this.permisos.puede('Facturacion', 'Anular') || !factura.pagos.some(item => item.id === pago.id && !item.anulado)) {
      this.anulandoId.set(null);
      return;
    }
    this.facturaService.anularPago(factura.id, pago.id, motivo).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (respuesta) => {
        if (this.factura() !== factura || this.tenantContext.contextoVerificado()!==contexto || empresaId !== this.tenantContext.empresaIdVerificada()) return;
        if (!respuesta.success || !respuesta.data || respuesta.data.id !== factura.id) {
          this.anulandoId.set(null);
          this.snackBar.open(respuesta.message || 'No se pudo anular el pago.', 'Cerrar', { duration: 5000 });
          return;
        }
        this.factura.set(respuesta.data);
        const saldo = Math.max(0, respuesta.data.saldoPendiente);
        this.pago.monto = saldo;
        this.pagoOnline.monto = saldo;
        this.anulandoId.set(null);
        this.snackBar.open('Pago anulado y saldo recalculado.', 'Cerrar', { duration: 3500 });
      },
      error: (error) => {
        this.anulandoId.set(null);
        this.snackBar.open(error.error?.message ?? 'No se pudo anular el pago.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  puedeAnular(pago: FacturaPago): boolean {
    const factura = this.factura();
    return !!factura && this.permisos.puede('Facturacion', 'Anular') && !!this.tenantContext.empresaIdVerificada() &&
      !this.guardando() && !this.confirmandoPago() && !this.iniciandoOnline() && this.anulandoId() === null &&
      factura.pagos.some(item => item.id === pago.id && !item.anulado);
  }

  cambiarPaginaOnline(pagina: number): void {
    if (this.cargandoOnline() || !Number.isSafeInteger(pagina) || pagina < 1 ||
        pagina > Math.max(1, Math.ceil(this.totalOnline() / this.tamanoPaginaOnline))) return;
    this.paginaOnline.set(pagina);
    this.cargarPagosOnline();
  }

  cargarPagosOnline(): void {
    const secuencia = ++this.secuenciaOnline;
    const factura = this.factura();
    const empresaId = this.tenantContext.empresaIdVerificada();
    if (!factura || !empresaId) {
      this.pagosOnline.set([]);
      this.cargandoOnline.set(false);
      this.errorListadoOnline.set('Selecciona y verifica una empresa para consultar pagos online.');
      return;
    }

    this.cargandoOnline.set(true);
    this.pagosOnline.set([]);
    this.errorListadoOnline.set(null);
    this.totalOnline.set(0);
    const pagina = this.paginaOnline();
    const filtro = this.estadoOnlineFiltro();
    this.pagoOnlineService.listar(empresaId, factura.id, filtro, pagina, this.tamanoPaginaOnline)
      .pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (respuesta) => {
        if (secuencia !== this.secuenciaOnline) return;
        this.cargandoOnline.set(false);
        if (empresaId !== this.tenantContext.empresaIdVerificada() || factura !== this.factura()) {
          this.pagosOnline.set([]);
          return;
        }
        const items = respuesta?.data?.items;
        const total = respuesta?.data?.total;
        const ids = new Set<number>();
        if (!respuesta?.success || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 ||
            respuesta.data.pagina !== pagina || respuesta.data.tamanoPagina !== this.tamanoPaginaOnline ||
            !Array.isArray(items) || items.length > this.tamanoPaginaOnline ||
            items.length !== Math.min(this.tamanoPaginaOnline, Math.max(0, total - (pagina - 1) * this.tamanoPaginaOnline)) ||
            !items.every(item => {
          if (!item || !Number.isSafeInteger(item.id) || item.id <= 0 || ids.has(item.id)
              || item.empresaId !== empresaId || item.facturaId !== factura.id
              || !this.estadosOnline.some(estado => estado.value === item.estado)
              || (filtro !== undefined && item.estado !== filtro)
              || typeof item.proveedor !== 'string' || !item.proveedor.trim()
              || !Number.isFinite(item.monto) || item.monto <= 0 || item.moneda !== factura.moneda
              || typeof item.creadoUtc !== 'string' || !Number.isFinite(Date.parse(item.creadoUtc))
              || [item.referenciaProveedor, item.urlPago, item.ultimoError].some(valor => valor != null && typeof valor !== 'string')) {
            return false;
          }
          ids.add(item.id);
          return true;
        })) {
          this.pagosOnline.set([]);
          this.errorListadoOnline.set('No se recibieron datos válidos del historial de pagos online.');
          return;
        }
        if (pagina > Math.max(1, Math.ceil(total / this.tamanoPaginaOnline))) {
          this.paginaOnline.set(Math.max(1, Math.ceil(total / this.tamanoPaginaOnline)));
          this.cargarPagosOnline();
          return;
        }
        this.totalOnline.set(total);
        this.pagosOnline.set(items);
      },
      error: (error) => {
        if (secuencia !== this.secuenciaOnline) return;
        this.pagosOnline.set([]);
        this.cargandoOnline.set(false);
        this.errorListadoOnline.set('No se pudieron cargar los pagos online. Reintenta la consulta.');
      }
    });
  }

  async iniciarPagoOnline(): Promise<void> {
    const factura = this.factura();
    const empresaId = this.tenantContext.empresaIdVerificada(),contexto=this.tenantContext.contextoVerificado();
    if (!factura || !empresaId || !contexto || !this.puedeIniciarPagoOnline()) return;

    const solicitud = {
      empresaId,
      facturaId: factura.id,
      proveedor: this.pagoOnline.proveedor.trim(),
      monto: this.pagoOnline.monto,
      moneda: this.pagoOnline.moneda.trim().toUpperCase()
    };
    const formulario=JSON.stringify(this.pagoOnline);
    this.confirmandoPago.set(true);
    const aceptado=await this.alerts.confirmar({titulo:'Confirmar inicio de pago en línea',mensaje:'Se iniciará una solicitud de pago con el proveedor seleccionado. No equivale a registrar un cobro confirmado.',tipo:'advertencia',confirmarTexto:'Iniciar pago',cancelarTexto:'Volver'}).catch(()=>false);
    if(this.destroyRef.destroyed)return;
    this.confirmandoPago.set(false);
    if(aceptado!==true||this.tenantContext.contextoVerificado()!==contexto||this.factura()!==factura||formulario!==JSON.stringify(this.pagoOnline)||!this.puedeIniciarPagoOnline())return;
    const alcance = JSON.stringify([empresaId, contexto.usuarioId, factura.id, solicitud.proveedor.toLowerCase(), solicitud.monto, solicitud.moneda]);
    const clave = this.solicitudesOnline.get(alcance) ?? this.crearIdempotencyKey();
    this.solicitudesOnline.set(alcance, clave);
    this.iniciandoOnline.set(true);
    this.errorOnline.set(null);
    this.pagoOnlineService.iniciar(solicitud, clave).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (respuesta) => {
        this.iniciandoOnline.set(false);
        if (this.factura() !== factura || empresaId !== this.tenantContext.empresaIdVerificada()) return;
        if (!respuesta.success || !respuesta.data?.pago || respuesta.data.pago.empresaId !== empresaId ||
            respuesta.data.pago.facturaId !== factura.id || respuesta.data.pago.moneda !== factura.moneda) {
          this.errorOnline.set(respuesta.message || 'No se pudo iniciar el pago online.');
          return;
        }
        const pagoCreado = respuesta.data.pago;
        if (!Number.isSafeInteger(pagoCreado.id) || pagoCreado.id <= 0 ||
            pagoCreado.monto !== solicitud.monto || typeof pagoCreado.proveedor !== 'string' || pagoCreado.proveedor.toLowerCase() !== solicitud.proveedor.toLowerCase() ||
            !this.estadosOnline.some(x => x.value === pagoCreado.estado)) {
          this.errorOnline.set('No se pudo confirmar la identidad del pago online. Reintenta la misma solicitud.');
          return;
        }
        if (pagoCreado.estado === EstadoPagoOnline.Fallido) {
          this.solicitudesOnline.delete(alcance);
          this.errorOnline.set('El proveedor registró un intento fallido. Revisa el historial antes de iniciar otro.');
          this.paginaOnline.set(1);
          this.cargarPagosOnline();
          return;
        }
        this.solicitudesOnline.delete(alcance);
        this.snackBar.open(
          respuesta.data.reutilizado ? 'Solicitud de pago recuperada de forma idempotente.' : 'Pago online iniciado.',
          'Cerrar',
          { duration: 4000 }
        );
        this.paginaOnline.set(1);
        this.cargarPagosOnline();
        if (!this.urlPagoSegura(pagoCreado)) {
          this.errorOnline.set('El proveedor aún no devolvió un enlace HTTPS para continuar con el pago.');
        }
      },
      error: (error) => {
        this.iniciandoOnline.set(false);
        this.errorOnline.set(error.error?.message ?? error.error?.detail ?? 'No se pudo iniciar el pago online.');
      }
    });
  }

  puedeRegistrar(): boolean {
    const factura = this.factura();
    const metodo = this.metodoSeleccionado();
    if (!factura || factura.cobroIdempotente !== true || !this.almacenamientoSeguro() || !metodo || !this.permisos.puede('Facturacion', 'Aplicar') || !this.tenantContext.empresaIdVerificada() ||
        this.cargando() || this.cargandoCatalogos() || this.guardando() || this.confirmandoPago() || this.anulandoId() !== null || this.iniciandoOnline() ||
        !Number.isFinite(this.pago.monto) ||
        Math.abs(this.pago.monto * 100 - Math.round(this.pago.monto * 100)) >= 0.000001) return false;
    if (['Anulada', 'Cancelada'].includes(factura.estado) || factura.saldoPendiente <= 0 || this.pago.monto <= 0) return false;
    if (this.pago.monto > factura.saldoPendiente && (!metodo.permiteCambio||this.requiereFx())) return false;
    if(this.solicitudFxPendiente()&&!this.requiereFx())return false;
    if(this.requiereFx()&&!this.solicitudFxPendiente()&&(!this.vistaFxVigente()||this.pagoPendiente()))return false;
    if (metodo.requiereReferencia && !this.pago.referencia?.trim()) return false;
    if (metodo.requiereBanco && !this.bancos().some(banco => banco.id === this.pago.bancoId)) return false;
    return true;
  }

  puedeIniciarPagoOnline(): boolean {
    const factura = this.factura();
    const empresaId = this.tenantContext.empresaIdVerificada();
    return !!factura
      && !!empresaId
      && this.permisos.puede('Facturacion', 'Aplicar')
      && !this.cargando() && !this.guardando() && !this.confirmandoPago() && !this.pagoPendiente() && this.anulandoId() === null
      && Number.isFinite(this.pagoOnline.monto)
      && Math.abs(this.pagoOnline.monto * 100 - Math.round(this.pagoOnline.monto * 100)) < 0.000001
      && this.pagoOnline.moneda.trim().toUpperCase() === factura.moneda.trim().toUpperCase()
      && !['Anulada', 'Cancelada'].includes(factura.estado)
      && factura.saldoPendiente > 0
      && this.pagoOnline.monto > 0
      && this.pagoOnline.monto <= factura.saldoPendiente
      && this.pagoOnline.proveedor.trim().length > 0
      && /^[A-Z]{3}$/.test(this.pagoOnline.moneda.trim().toUpperCase())
      && !this.iniciandoOnline();
  }

  etiquetaEstadoOnline(estado: EstadoPagoOnline): string {
    return this.estadosOnline.find((item) => item.value === estado)?.label ?? `Estado ${estado}`;
  }

  urlPagoSegura(pago: PagoOnline): string | null {
    if (!pago.urlPago) return null;
    try {
      const url = new URL(pago.urlPago);
      return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
    } catch {
      return null;
    }
  }

  private crearIdempotencyKey(): string {
    const uuid = globalThis.crypto?.randomUUID?.();
    return uuid ? `n78e-${uuid}` : `n78e-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }

  private normalizarMetodoPago(): void {
    // Ordenar el catálogo no equivale a elegir el método del operador.
    // Si no hay selección vigente, el registro se mantiene bloqueado.
    if (!this.metodoSeleccionado()) this.pago.metodoPago = '';
    this.onMetodoPagoChange();
  }

  private nuevoPago(monto = 0): RegistrarFacturaPago {
    return {
      monto,
      metodoPago: '',
      bancoId: undefined,
      referencia: '',
      observaciones: ''
    };
  }
}
