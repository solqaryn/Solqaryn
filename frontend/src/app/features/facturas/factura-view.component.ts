import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { ViewChild } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, distinctUntilChanged, map, takeUntil } from 'rxjs';
import { CommonModule } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FacturaService } from '../../services/factura.service';
import {
  EnlaceCompartir,
  EstadoConfiguracionSmtp,
  Factura,
  FacturaFormatoCodigo,
  FacturaFormatoPdf,
  HistorialEnvio,
  ResultadoDiagnosticoSmtp
} from '../../core/models/factura.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ejecutarFacturaWhatsAppHandoff, normalizarTelefonoWhatsApp, WhatsAppShareService, WHATSAPP_AUDIT_FAILURE_MESSAGE } from '../../core/services/whatsapp-share.service';
import { descargarBlobSeguro } from '../../shared/descarga-segura';
import { FacturaFiscalEmisionComponent } from './factura-fiscal-emision.component';

const FORMATO_STORAGE_KEY = 'solqaryn_factura_formato_pdf';
const FORMATOS_FALLBACK: FacturaFormatoPdf[] = [
  { codigo: 'a4', nombre: 'A4', descripcion: '210 × 297 mm', anchoMm: 210, altoMm: 297, esContinuo: false, usoRecomendado: 'Impresoras convencionales y archivo digital' },
  { codigo: 'carta', nombre: 'Carta', descripcion: '8.5 × 11 pulgadas', anchoMm: 215.9, altoMm: 279.4, esContinuo: false, usoRecomendado: 'Impresoras de oficina' },
  { codigo: 'legal', nombre: 'Legal', descripcion: '8.5 × 14 pulgadas', anchoMm: 215.9, altoMm: 355.6, esContinuo: false, usoRecomendado: 'Documentos extensos en papel legal' },
  { codigo: 'oficio', nombre: 'Oficio', descripcion: '8.5 × 13 pulgadas', anchoMm: 215.9, altoMm: 330.2, esContinuo: false, usoRecomendado: 'Impresoras configuradas para papel oficio' },
  { codigo: 'a5', nombre: 'A5', descripcion: '148 × 210 mm', anchoMm: 148, altoMm: 210, esContinuo: false, usoRecomendado: 'Comprobantes compactos' },
  { codigo: 'pos58', nombre: 'POS 58 mm', descripcion: 'Rollo continuo de 58 mm', anchoMm: 58, esContinuo: true, usoRecomendado: 'Impresoras térmicas móviles y handheld' },
  { codigo: 'pos80', nombre: 'POS 80 mm', descripcion: 'Rollo continuo de 80 mm', anchoMm: 80, esContinuo: true, usoRecomendado: 'Impresoras térmicas POS e industriales' }
];

interface DimensionesPdf {
  anchoMm: number;
  altoMm: number;
}

@Component({
  selector: 'app-factura-view',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, TelefonoReglaSelectorComponent, MatTooltipModule,
    CommonModule, A11yModule, FormsModule, RouterLink, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule,
    FacturaFiscalEmisionComponent
  ],
  templateUrl: './factura-view.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './factura-view.component.scss'
})
export class FacturaViewComponent implements OnInit {
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly alerts=inject(AppAlertService);
  private readonly confirmandoCompartir=signal(false);
  private revisionCompartir=0;
  private readonly whatsappShare = inject(WhatsAppShareService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenantContext = inject(TenantContextService);
  private readonly cambioFactura = new Subject<void>();
  private ventanaImpresionPendiente: Window | null = null;

  private readonly facturaActual=signal<Factura|null>(null);
  private readonly contextoFactura=signal<TenantContextoVerificado|null>(null);
  readonly factura=computed(()=>this.contextoFactura()!==null&&this.contextoFactura()===this.tenantContext.contextoVerificado()?this.facturaActual():null);
  readonly loading = signal(true);
  readonly errorCarga = signal<'no-disponible' | 'temporal' | 'invalida' | null>(null);
  readonly formatosPdf = signal<FacturaFormatoPdf[]>(FORMATOS_FALLBACK);
  formatoSeleccionado: FacturaFormatoCodigo = 'a4';

  readonly descargandoPdf = signal(false);
  readonly imprimiendoPdf = signal(false);
  readonly revocandoEnlaces = signal(false);
  readonly puedeExportar = signal(false);
  readonly puedeImprimir = signal(false);
  readonly puedeCompartir = signal(false);
  readonly alturaTermicaMm = signal<number | null>(null);
  readonly mostrarPanelImpresion = signal(false);
  private zoomManual=false;
  readonly zoomVista = signal(this.zoomInicial());
  readonly dialogoActivo = computed(() => this.mostrarPanelImpresion() ? 'impresion' : this.mostrarPanelWhatsApp() ? 'whatsapp' : this.mostrarPanelCorreo() ? 'correo' : null);
  private zoomInicial(formato: FacturaFormatoCodigo = 'a4'): number {
    const ancho = typeof window === 'undefined' ? 1440 : window.innerWidth;
    if (formato === 'pos58') return 100;
    if (formato === 'pos80') return ancho <= 340 ? 75 : 100;
    if (formato === 'a5') return ancho <= 340 ? 60 : ancho <= 480 ? 75 : ancho <= 1024 ? 85 : 100;
    return ancho <= 340 ? 38 : ancho <= 480 ? 48 : ancho <= 1024 ? 50 : ancho <= 1360 ? 75 : 100;
  }
  restablecerZoom(): void {
    this.zoomManual=false;
    const canal=this.dialogoActivo();
    this.zoomVista.set(this.zoomInicial(canal==='correo'||canal==='whatsapp'?'a4':this.formatoSeleccionado));
  }
  @HostListener('window:resize')
  adaptarVista(): void { if (!this.zoomManual) this.restablecerZoom(); }
  cambiarZoom(delta: number): void { this.zoomManual=true; this.zoomVista.update(v => Math.min(150, Math.max(25, v + delta))); }
  abrirConfiguracionImpresion(): void {
    if (!this.factura() || !this.puedeImprimir() || !this.permisosRuntime.puede('Facturacion', 'Imprimir') || this.imprimiendoPdf() || this.dialogoActivo()) return;
    this.mostrarPanelImpresion.set(true);
    if (!this.zoomManual) this.restablecerZoom();
  }
  cerrarDialogo(): void {
    if (this.confirmandoCompartir() || this.imprimiendoPdf() || this.enviandoCorreo() || this.preparandoWhatsApp() || this.revocandoEnlaces()) return;
    this.mostrarPanelImpresion.set(false);
    this.mostrarPanelWhatsApp.set(false);
    this.mostrarPanelCorreo.set(false);
    this.enlaceWhatsAppFallback.set('');
    if (!this.zoomManual) this.restablecerZoom();
  }
  tieneEnvio(factura: Factura): boolean {
    return factura.envioExonerado || factura.costoEnvio > 0 || (factura.costoEnvioId ?? 0) > 0 || !!factura.costoEnvioNombre?.trim();
  }
  enlaceWhatsAppListo(): boolean { return this.enlaceValido(this.enlaceCompartir()); }

  readonly mostrarPanelWhatsApp = signal(false);
  readonly preparandoWhatsApp = signal(false);
  readonly enlaceCompartir = signal<EnlaceCompartir | null>(null);
  readonly enlaceWhatsAppFallback = signal('');
  @ViewChild('selectorTelefono') selectorTelefono?:TelefonoReglaSelectorComponent;
  telefonoOriginal='';
  telefonoEditable = '';
  mensajeEditable = '';

  readonly historial = signal<HistorialEnvio[]>([]);
  readonly mostrarHistorial = signal(false);
  readonly cargandoHistorial = signal(false);
  readonly errorHistorial = signal(false);

  readonly mostrarPanelCorreo = signal(false);
  readonly enviandoCorreo = signal(false);
  readonly cargandoEstadoSmtp = signal(false);
  readonly diagnosticandoSmtp = signal(false);
  readonly estadoSmtp = signal<EstadoConfiguracionSmtp | null>(null);
  readonly diagnosticoSmtp = signal<ResultadoDiagnosticoSmtp | null>(null);
  readonly correoUltimoError = signal('');
  correoEditable = '';
  private readonly clavesCorreo = new Map<string, string>();

  constructor(
    private facturaService: FacturaService,
    private route: ActivatedRoute,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.puedeExportar.set(this.permisosRuntime.puede('Facturacion', 'Exportar'));
    this.puedeImprimir.set(this.permisosRuntime.puede('Facturacion', 'Imprimir'));
    this.puedeCompartir.set(this.permisosRuntime.puede('Facturacion', 'Compartir'));
    this.restaurarFormatoPreferido();

    this.facturaService.getFormatosPdf().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (res.data?.length) {
          this.formatosPdf.set(res.data);
          if (!res.data.some((x) => x.codigo === this.formatoSeleccionado)) {
            this.formatoSeleccionado = 'a4';
          }
        }
      },
      error: () => { /* El catálogo local conserva los perfiles disponibles. */ }
    });

    this.destroyRef.onDestroy(() => this.cerrarImpresionPendiente());
    this.route.paramMap.pipe(
      map(params => Number(params.get('id'))), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)
    ).subscribe(id => this.cargarFactura(id));
  }

  reintentarCarga(): void {
    if (this.loading() || !this.errorCarga()) return;
    this.cargarFactura(Number(this.route.snapshot.paramMap.get('id')));
  }

  private cargarFactura(id: number): void {
    this.revisionCompartir++;this.confirmandoCompartir.set(false);
    this.cambioFactura.next();
    this.cerrarImpresionPendiente();
    this.facturaActual.set(null);this.contextoFactura.set(null);
    this.errorCarga.set(null);
    this.loading.set(true);
    this.descargandoPdf.set(false);
    this.imprimiendoPdf.set(false);
    this.alturaTermicaMm.set(null);
    this.mostrarPanelImpresion.set(false);
    this.zoomManual=false; this.zoomVista.set(this.zoomInicial(this.formatoSeleccionado));
    this.preparandoWhatsApp.set(false);
    this.revocandoEnlaces.set(false);
    this.mostrarPanelWhatsApp.set(false);
    this.enlaceCompartir.set(null);
    this.enlaceWhatsAppFallback.set('');
    this.telefonoEditable = '';this.telefonoOriginal='';this.selectorTelefono?.reset();
    this.mensajeEditable = '';
    this.historial.set([]);
    this.mostrarHistorial.set(false);
    this.cargandoHistorial.set(false);
    this.errorHistorial.set(false);
    this.mostrarPanelCorreo.set(false);
    this.enviandoCorreo.set(false);
    this.cargandoEstadoSmtp.set(false);
    this.diagnosticandoSmtp.set(false);
    this.estadoSmtp.set(null);
    this.diagnosticoSmtp.set(null);
    this.correoUltimoError.set('');
    this.correoEditable = '';
    this.puedeExportar.set(this.permisosRuntime.puede('Facturacion', 'Exportar'));
    this.puedeImprimir.set(this.permisosRuntime.puede('Facturacion', 'Imprimir'));
    this.puedeCompartir.set(this.permisosRuntime.puede('Facturacion', 'Compartir'));
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.errorCarga.set('no-disponible');
      this.loading.set(false);
      return;
    }
    const empresa = this.tenantContext.empresaIdVerificada(),contexto=this.tenantContext.contextoVerificado();
    if(!empresa||!contexto){this.loading.set(false);this.errorCarga.set('no-disponible');return;}
    this.facturaService.getById(id).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (empresa && empresa === this.tenantContext.empresaIdVerificada() && contexto===this.tenantContext.contextoVerificado() && res?.success === true && this.esFacturaValida(res.data, id)) {
          this.contextoFactura.set(contexto);this.facturaActual.set(res.data);
        } else {
          this.errorCarga.set('invalida');
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        this.errorCarga.set(status === 403 || status === 404 ? 'no-disponible' : 'temporal');
        this.loading.set(false);
      }
    });
  }

  private esFacturaValida(f: Factura | null | undefined, id: number): f is Factura {
    if (!f || f.id !== id || typeof f.numeroFactura !== 'string' || !f.numeroFactura.trim()
        || typeof f.moneda !== 'string' || !/^[A-Z]{3}$/.test(f.moneda)
        || !['Borrador', 'Emitida', 'Pagada', 'ParcialmentePagada', 'Vencida', 'Anulada', 'Cancelada'].includes(f.estado)
        || typeof f.empresaNombre !== 'string' || typeof f.clienteNombre !== 'string'
        || typeof f.fechaEmision !== 'string' || !Number.isFinite(Date.parse(f.fechaEmision))
        || ![f.importeBruto, f.subtotal, f.descuento, f.impuesto, f.impuestoIncluido,
          f.impuestoAdicional, f.costoEnvio, f.total, f.totalPagado, f.saldoPendiente].every(Number.isFinite)
        || typeof f.envioExonerado !== 'boolean') return false;
    return Array.isArray(f.detalles) && f.detalles.every(d => d && typeof d.productoNombre === 'string'
        && [d.cantidad, d.precioUnitario, d.subtotal].every(Number.isFinite))
      && Array.isArray(f.pagos) && f.pagos.every(p => p && Number.isSafeInteger(p.id) && Number.isFinite(p.monto))
      && Array.isArray(f.descuentosAplicados) && f.descuentosAplicados.every(d => d
        && Number.isSafeInteger(d.descuentoId) && typeof d.nombre === 'string' && Number.isFinite(d.monto))
      && Array.isArray(f.impuestosAplicados) && f.impuestosAplicados.every(i => i
        && Number.isSafeInteger(i.impuestoId) && typeof i.nombre === 'string' && Number.isFinite(i.monto));
  }

  formatoActual(): FacturaFormatoPdf {
    return this.formatosPdf().find((x) => x.codigo === this.formatoSeleccionado)
      ?? FORMATOS_FALLBACK[0];
  }

  esTermico(): boolean {
    return this.formatoActual().esContinuo;
  }

  onFormatoChange(codigo: FacturaFormatoCodigo): void {
    this.formatoSeleccionado = codigo;
    if (!this.zoomManual) this.restablecerZoom();
    this.alturaTermicaMm.set(null);
    try {
      window.localStorage.setItem(FORMATO_STORAGE_KEY, codigo);
    } catch {
      // La selección sigue activa durante la sesión aunque el navegador bloquee almacenamiento.
    }
  }

  prefijoMoneda(moneda: string): string {
    return moneda === 'HNL' ? 'L.' : moneda;
  }

  private vigente(factura: Factura): boolean {
    return !this.destroyRef.destroyed && this.factura() === factura;
  }

  private cerrarImpresionPendiente(): void {
    this.ventanaImpresionPendiente?.close();
    this.ventanaImpresionPendiente = null;
  }

  private async esPdfValido(blob: Blob): Promise<boolean> {
    try {
      return blob instanceof Blob && blob.size > 5 && await blob.slice(0, 5).text() === '%PDF-';
    } catch { return false; }
  }

  imprimir(): void {
    if (!this.mostrarPanelImpresion() || !this.puedeImprimir() || !this.permisosRuntime.puede('Facturacion', 'Imprimir') || this.imprimiendoPdf()) return;
    const factura = this.factura();
    if (!factura) return;
    const formato = this.formatoActual();
    const ventanaPdf = window.open('', '_blank');
    if (!ventanaPdf) {
      this.snackBar.open('El navegador bloqueó la ventana de impresión. Habilita las ventanas emergentes.', 'Cerrar', { duration: 6000 });
      return;
    }
    this.ventanaImpresionPendiente = ventanaPdf;
    ventanaPdf.opener = null;
    ventanaPdf.document.title = `Preparando ${factura.numeroFactura} — ${formato.nombre}`;
    ventanaPdf.document.body.textContent = `Preparando PDF ${formato.nombre} para impresión...`;
    this.imprimiendoPdf.set(true);
    const error = () => {
      if (!this.vigente(factura)) return;
      this.cerrarImpresionPendiente();
      this.imprimiendoPdf.set(false);
      this.snackBar.open(`No se pudo abrir el PDF ${formato.nombre} para imprimir.`, 'Cerrar', { duration: 5000 });
    };
    this.facturaService.descargarPdf(factura.id, formato.codigo)
      .pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: async blob => {
          let url: string | null = null;
          try {
            if (!await this.esPdfValido(blob)) { error(); return; }
            const dimensiones = formato.esContinuo ? await this.leerDimensionesPdf(blob) : null;
            if (!this.vigente(factura)) return;
            if (ventanaPdf.closed) { error(); return; }
            url = window.URL.createObjectURL(blob);
            if (dimensiones) {
              if (this.formatoSeleccionado === formato.codigo) this.alturaTermicaMm.set(dimensiones.altoMm);
              this.mostrarPreparacionTermica(ventanaPdf, url, factura, formato, dimensiones);
            } else {
              ventanaPdf.location.href = url;
              const urlAbierta = url;
              window.setTimeout(() => window.URL.revokeObjectURL(urlAbierta), 120_000);
            }
            this.ventanaImpresionPendiente = null;
            this.imprimiendoPdf.set(false);
            this.mostrarPanelImpresion.set(false);
          } catch {
            if (url) window.URL.revokeObjectURL(url);
            error();
          }
        },
        error
      });
  }

  descargarPdf(): void {
    if (!this.puedeExportar() || !this.permisosRuntime.puede('Facturacion', 'Exportar') || this.descargandoPdf()) return;
    const factura = this.factura();
    if (!factura) return;
    const formato = this.formatoActual();
    this.descargandoPdf.set(true);
    const error = () => {
      if (!this.vigente(factura)) return;
      this.descargandoPdf.set(false);
      this.snackBar.open(`No se pudo generar el PDF ${formato.nombre} de la factura.`, 'Cerrar', { duration: 5000 });
    };
    this.facturaService.descargarPdf(factura.id, formato.codigo)
      .pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: async blob => {
          try {
            if (!await this.esPdfValido(blob)) { error(); return; }
            const dimensiones = formato.esContinuo ? await this.leerDimensionesPdf(blob) : null;
            if (!this.vigente(factura)) return;
            if (dimensiones && this.formatoSeleccionado === formato.codigo) this.alturaTermicaMm.set(dimensiones.altoMm);
            if (!descargarBlobSeguro(blob, `${factura.numeroFactura}-${formato.codigo}.pdf`, 'factura.pdf')) {
              error(); return;
            }
            this.descargandoPdf.set(false);
          } catch { error(); }
        },
        error
      });
  }

  private comparteVigente(factura:Factura,contexto:TenantContextoVerificado):boolean{
    return this.vigente(factura)&&this.contextoFactura()===contexto&&this.tenantContext.contextoVerificado()===contexto&&this.puedeCompartir()&&this.permisosRuntime.puede('Facturacion','Compartir');
  }
  private async confirmarCompartir(factura:Factura,titulo:string,mensaje:string,accion:string,comprobar:()=>boolean):Promise<TenantContextoVerificado|null>{
    const contexto=this.tenantContext.contextoVerificado(),revision=this.revisionCompartir;
    if(!contexto||!this.comparteVigente(factura,contexto)||this.confirmandoCompartir()||!comprobar())return null;
    this.confirmandoCompartir.set(true);
    const aceptado=await this.alerts.confirmar({titulo,mensaje,tipo:'advertencia',confirmarTexto:accion,cancelarTexto:'Volver'}).catch(()=>false);
    if(this.destroyRef.destroyed||revision!==this.revisionCompartir)return null;
    this.confirmandoCompartir.set(false);
    return aceptado===true&&this.comparteVigente(factura,contexto)&&comprobar()?contexto:null;
  }
  toggleWhatsApp(): void {
    if (!this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') || this.preparandoWhatsApp() || this.revocandoEnlaces()) return;
    if (this.mostrarPanelWhatsApp()) { this.cerrarDialogo(); return; }
    if (this.dialogoActivo()) return;
    const factura = this.factura();
    if (!factura || factura.estado === 'Anulada' || factura.estado === 'Cancelada') return;
    const enlace = this.enlaceCompartir();
    this.telefonoOriginal = this.enlaceValido(enlace) ? enlace.telefonoSugerido : (factura.clienteTelefono || '');
    this.telefonoEditable = this.telefonoOriginal;
    this.mensajeEditable = this.enlaceValido(enlace) ? enlace.mensajeWhatsApp : '';
    this.enlaceWhatsAppFallback.set('');
    this.mostrarPanelWhatsApp.set(true);
    if (!this.zoomManual) this.restablecerZoom();
  }

  async prepararEnlaceWhatsApp(): Promise<void> {
    if (!this.mostrarPanelWhatsApp() || !this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') || this.preparandoWhatsApp() || this.revocandoEnlaces()) return;
    const factura = this.factura();
    if (!factura || factura.estado === 'Anulada' || factura.estado === 'Cancelada') return;
    const enlaceActual = this.enlaceCompartir();
    if (this.enlaceValido(enlaceActual)) return;
    const contexto=await this.confirmarCompartir(factura,'Preparar enlace para WhatsApp','Se generará un enlace temporal de la factura y se revocarán los enlaces anteriores. No se enviará ningún mensaje.','Preparar enlace',()=>this.mostrarPanelWhatsApp()&&!this.preparandoWhatsApp()&&!this.revocandoEnlaces()&&this.enlaceCompartir()===enlaceActual);
    if(!contexto)return;
    this.preparandoWhatsApp.set(true);
    this.facturaService.prepararWhatsApp(factura.id).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.preparandoWhatsApp.set(false);
        if(!this.comparteVigente(factura,contexto))return;
        const enlace = res?.data;
        if (res?.success !== true || !this.enlaceValido(enlace)) {
          this.enlaceCompartir.set(null);
          this.enlaceWhatsAppFallback.set('');
          this.snackBar.open('No se recibió un enlace de factura válido. Intenta prepararlo nuevamente.', 'Cerrar', { duration: 5000 });
          return;
        }
        this.enlaceCompartir.set(enlace);
        this.telefonoEditable = enlace.telefonoSugerido;this.telefonoOriginal=enlace.telefonoSugerido;this.selectorTelefono?.reset();
        this.mensajeEditable = enlace.mensajeWhatsApp;
        this.enlaceWhatsAppFallback.set('');
        this.mostrarPanelWhatsApp.set(true);
        this.snackBar.open('Enlace temporal A4 creado. Los enlaces anteriores fueron revocados.', 'Cerrar', { duration: 4500 });
      },
      error: (err) => {
        this.preparandoWhatsApp.set(false);
        this.snackBar.open(err.error?.message ?? 'No se pudo preparar el envío por WhatsApp.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  async revocarEnlaces():Promise<void> {
    if (!this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') || this.revocandoEnlaces() || this.preparandoWhatsApp()) return;

    const factura = this.factura();
    if (!factura) return;

    const enlace=this.enlaceCompartir();
    const contexto=await this.confirmarCompartir(factura,'Revocar enlaces de factura','Los enlaces públicos vigentes de esta factura dejarán de funcionar.','Revocar enlaces',()=>!this.revocandoEnlaces()&&!this.preparandoWhatsApp()&&this.enlaceCompartir()===enlace);
    if(!contexto)return;
    this.revocandoEnlaces.set(true);
    this.enlaceCompartir.set(null);
    this.enlaceWhatsAppFallback.set('');
    this.mostrarPanelWhatsApp.set(false);
    this.facturaService.revocarEnlaces(factura.id).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.revocandoEnlaces.set(false);
        if(!this.comparteVigente(factura,contexto))return;
        this.enlaceCompartir.set(null);
        this.mostrarPanelWhatsApp.set(false);
        if (res?.success !== true || !Number.isSafeInteger(res.data?.enlacesRevocados) || res.data.enlacesRevocados < 0) {
          this.snackBar.open('No se pudo confirmar la revocación. Vuelve a intentarlo.', 'Cerrar', { duration: 5000 });
          return;
        }
        const cantidad = res.data.enlacesRevocados;
        this.snackBar.open(
          cantidad > 0 ? 'Los enlaces públicos fueron revocados.' : 'No había enlaces públicos vigentes.',
          'Cerrar',
          { duration: 4500 }
        );
      },
      error: (err) => {
        this.revocandoEnlaces.set(false);
        this.snackBar.open(err.error?.message ?? 'No se pudieron revocar los enlaces.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  private enlaceValido(enlace: EnlaceCompartir | null | undefined): enlace is EnlaceCompartir {
    if (!enlace || typeof enlace.urlPdfPublica !== 'string' || typeof enlace.fechaExpiracion !== 'string'
        || typeof enlace.telefonoSugerido !== 'string' || typeof enlace.mensajeWhatsApp !== 'string'
        || !(Date.parse(enlace.fechaExpiracion) > Date.now())) return false;
    try {
      const url = new URL(enlace.urlPdfPublica);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch { return false; }
  }

  private telefonoConfirmable():string{
    if(this.telefonoEditable.trim()===this.telefonoOriginal.trim()&&!this.selectorTelefono?.seleccion())return normalizarTelefonoWhatsApp(this.telefonoOriginal);
    return this.selectorTelefono?.resultado(this.telefonoEditable,'',true).e164??'';
  }
  telefonoValido(): boolean { return !!this.telefonoConfirmable(); }

  async abrirWhatsApp():Promise<void> {
    if (!this.mostrarPanelWhatsApp() || !this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') || this.revocandoEnlaces() || this.preparandoWhatsApp()) return;
    const factura = this.factura();
    if (!factura || !this.telefonoValido() || !this.mensajeEditable.trim()) return;
    if (!this.enlaceValido(this.enlaceCompartir())) {
      this.enlaceCompartir.set(null);
      this.enlaceWhatsAppFallback.set('');
      this.mostrarPanelWhatsApp.set(false);
      this.snackBar.open('El enlace ha vencido. Prepara un enlace nuevo antes de compartir la factura.', 'Cerrar', { duration: 5000 });
      return;
    }

    const telefono=this.telefonoEditable,numeroConfirmado=this.telefonoConfirmable(),mensaje=this.mensajeEditable,enlace=this.enlaceCompartir();
    const contexto=await this.confirmarCompartir(factura,'Abrir WhatsApp','Se abrirá WhatsApp con el destinatario y mensaje indicados; la persona decidirá si lo envía.','Abrir WhatsApp',()=>this.telefonoEditable===telefono&&this.mensajeEditable===mensaje&&this.enlaceCompartir()===enlace&&this.enlaceValido(enlace)&&this.telefonoConfirmable()===numeroConfirmado&&!this.revocandoEnlaces()&&!this.preparandoWhatsApp());
    if(!contexto)return;
    const numero = numeroConfirmado;
    const resultado = ejecutarFacturaWhatsAppHandoff({
      numero,
      mensaje,
      construirEnlace: (telefono, mensaje) => this.whatsappShare.construirEnlace(telefono, mensaje),
      abrir: (telefono, mensaje) => this.whatsappShare.abrir(telefono, mensaje),
      registrarAuditoria: (payload) => this.facturaService.registrarIntentoEnvio(
        factura.id, payload.canal, payload.destinatario, payload.resultado
      ),
      onAuditError: () => { if (this.comparteVigente(factura,contexto)) this.snackBar.open(WHATSAPP_AUDIT_FAILURE_MESSAGE, 'Cerrar', { duration: 5000 }); }
    });
    if (!resultado) {
      this.snackBar.open('Ingresa un teléfono válido y un mensaje permitido.', 'Cerrar', { duration: 4500 });
      return;
    }
    const aperturaAceptada = resultado.aperturaAceptada;
    if (!aperturaAceptada) {
      this.enlaceWhatsAppFallback.set(resultado.url);
      this.snackBar.open('Se solicitó abrir WhatsApp. Si no se abrió, usa el enlace seguro.', 'Cerrar', { duration: 5000 });
      return;
    }
    this.enlaceWhatsAppFallback.set('');
    this.mostrarPanelWhatsApp.set(false);
  }

  toggleHistorial(): void {
    if (!this.puedeCompartir()) return;

    if (this.mostrarHistorial()) {
      this.mostrarHistorial.set(false);
      return;
    }

    this.cargarHistorial(true);
  }

  toggleCorreo(): void {
    if (!this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') ||
        this.enviandoCorreo() || this.cargandoEstadoSmtp() || this.diagnosticandoSmtp()) return;

    if (this.mostrarPanelCorreo()) {
      this.mostrarPanelCorreo.set(false);
      this.correoUltimoError.set('');
      return;
    }

    const factura = this.factura();
    if (!factura || this.dialogoActivo() || factura.estado === 'Anulada' || factura.estado === 'Cancelada') return;

    this.correoEditable = factura.clienteCorreo || '';
    this.correoUltimoError.set('');
    this.diagnosticoSmtp.set(null);
    this.mostrarPanelCorreo.set(true);
    if (!this.zoomManual) this.restablecerZoom();
    this.cargarEstadoCorreo();
  }

  onCorreoChange(value: string): void {
    if (this.enviandoCorreo()) return;
    this.correoEditable = value;
    this.correoUltimoError.set('');
  }

  correoValido(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.correoEditable.trim());
  }

  puedeEnviarCorreo(): boolean {
    return this.correoValido() && this.mostrarPanelCorreo() &&
      this.estadoSmtp()?.configurado === true &&
      this.diagnosticoSmtp()?.exito === true &&
      !this.cargandoEstadoSmtp() &&
      !this.diagnosticandoSmtp() &&
      !this.enviandoCorreo();
  }

  probarConexionCorreo(): void {
    if (!this.factura() || !this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') ||
        this.diagnosticandoSmtp() || this.estadoSmtp()?.configurado !== true) return;

    this.diagnosticandoSmtp.set(true);
    this.diagnosticoSmtp.set(null);
    this.correoUltimoError.set('');
    this.facturaService.probarConexionCorreo().pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.diagnosticandoSmtp.set(false);
        if (res?.success !== true || !res.data || typeof res.data.exito !== 'boolean') {
          this.correoUltimoError.set('No se pudo confirmar el diagnóstico SMTP. Reintenta la conexión.');
          return;
        }
        this.diagnosticoSmtp.set(res.data);
        if (!res.data.exito) this.correoUltimoError.set(res.data.mensaje);
      },
      error: (err) => {
        this.diagnosticandoSmtp.set(false);
        const mensaje = err.error?.message ?? 'No se pudo ejecutar el diagnóstico SMTP.';
        this.correoUltimoError.set(mensaje);
        this.diagnosticoSmtp.set({
          exito: false,
          codigo: 'SMTP_DIAGNOSTICO_ERROR',
          mensaje,
          host: this.estadoSmtp()?.host ?? 'No disponible',
          puerto: this.estadoSmtp()?.puerto ?? 0,
          modoSeguridad: this.estadoSmtp()?.modoSeguridad ?? '',
          autenticado: false,
          duracionMilisegundos: 0
        });
      }
    });
  }

  async enviarCorreo():Promise<void> {
    if (!this.mostrarPanelCorreo() || !this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') || !this.puedeEnviarCorreo()) return;

    const factura = this.factura();
    if (!factura) return;

    const destinatario = this.correoEditable.trim();
    const contexto=await this.confirmarCompartir(factura,'Confirmar envío de factura por correo','Se enviará la factura al destinatario indicado. Revisa la dirección antes de continuar.','Enviar correo',()=>this.correoEditable.trim()===destinatario&&this.puedeEnviarCorreo());
    if(!contexto)return;
    const alcance = JSON.stringify([contexto.empresaId, contexto.usuarioId, factura.id, destinatario.toLowerCase()]);
    let clave = this.clavesCorreo.get(alcance);
    if (!clave) {
      clave = this.crearClaveIdempotencia();
      this.clavesCorreo.set(alcance, clave);
    }

    this.correoUltimoError.set('');
    this.enviandoCorreo.set(true);
    this.facturaService
      .enviarPorCorreo(factura.id, destinatario, clave)
      .pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.enviandoCorreo.set(false);
          if(!this.comparteVigente(factura,contexto))return;
          if (res?.success !== true || res.data?.exito !== true) {
            this.correoUltimoError.set(res?.data?.mensaje || res?.message || 'No se pudo confirmar el envío. Reintenta con el mismo destinatario.');
            return;
          }
          this.clavesCorreo.delete(alcance);
          this.mostrarPanelCorreo.set(false);
          this.snackBar.open(res.message || res.data.mensaje || 'Correo enviado correctamente.', 'Cerrar', { duration: 5000 });
          if (this.mostrarHistorial()) this.cargarHistorial(false);
        },
        error: (err) => {
          this.enviandoCorreo.set(false);
          if(!this.comparteVigente(factura,contexto))return;
          const mensaje = err.error?.message ?? 'No se pudo enviar el correo.';
          this.correoUltimoError.set(mensaje);
          this.snackBar.open(mensaje, 'Cerrar', { duration: 7000 });
        }
      });
  }

  cargarEstadoCorreo(): void {
    if (!this.factura() || !this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir') ||
        this.cargandoEstadoSmtp() || this.diagnosticandoSmtp() || this.enviandoCorreo()) return;
    this.correoUltimoError.set('');
    this.cargandoEstadoSmtp.set(true);
    this.estadoSmtp.set(null);
    this.diagnosticoSmtp.set(null);
    this.facturaService.getEstadoCorreo().pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.cargandoEstadoSmtp.set(false);
        if (res?.success !== true || !res.data || typeof res.data.configurado !== 'boolean') {
          this.estadoSmtp.set(null);
          this.correoUltimoError.set('No se pudo verificar la configuración de correo. Reintenta la consulta.');
          return;
        }
        this.estadoSmtp.set(res.data);
        if (res.data.configurado) {
          this.probarConexionCorreo();
        } else {
          this.correoUltimoError.set(res.data.mensaje);
        }
      },
      error: (err) => {
        this.cargandoEstadoSmtp.set(false);
        this.estadoSmtp.set(null);
        this.correoUltimoError.set(err.error?.message ?? 'No se pudo verificar la configuración de correo.');
      }
    });
  }

  cargarHistorial(mostrar: boolean): void {
    const factura = this.factura();
    if (!factura || !this.puedeCompartir() || !this.permisosRuntime.puede('Facturacion', 'Compartir')) return;
    if (mostrar) this.mostrarHistorial.set(true);
    if (this.cargandoHistorial()) return;
    this.historial.set([]);
    this.errorHistorial.set(false);
    this.cargandoHistorial.set(true);
    this.facturaService.getHistorialEnvios(factura.id).pipe(takeUntil(this.cambioFactura), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.cargandoHistorial.set(false);
        if (res?.success !== true || !Array.isArray(res.data) || !res.data.every(h =>
          h && Number.isSafeInteger(h.id) && typeof h.fecha === 'string' && Number.isFinite(Date.parse(h.fecha)) &&
          typeof h.destinatario === 'string' && typeof h.resultado === 'string' &&
          ['WhatsApp', 'Correo'].includes(h.canal))) {
          this.errorHistorial.set(true);
          return;
        }
        this.historial.set(res.data);
      },
      error: () => {
        this.cargandoHistorial.set(false);
        this.errorHistorial.set(true);
      }
    });
  }

  private async leerDimensionesPdf(blob: Blob): Promise<DimensionesPdf | null> {
    try {
      const contenido = new TextDecoder('latin1').decode(await blob.arrayBuffer());
      const match = contenido.match(/\/MediaBox\s*\[\s*0(?:\.0+)?\s+0(?:\.0+)?\s+([0-9]+(?:\.[0-9]+)?)\s+([0-9]+(?:\.[0-9]+)?)\s*\]/);
      if (!match) return null;

      const puntosAMilimetros = 25.4 / 72;
      return {
        anchoMm: Number(match[1]) * puntosAMilimetros,
        altoMm: Number(match[2]) * puntosAMilimetros
      };
    } catch {
      return null;
    }
  }

  private mostrarPreparacionTermica(
    ventana: Window,
    url: string,
    factura: Factura,
    formato: FacturaFormatoPdf,
    dimensiones: DimensionesPdf
  ): void {
    const ancho = dimensiones.anchoMm.toFixed(1);
    const alto = dimensiones.altoMm.toFixed(1);
    const altoDriver = Math.ceil(dimensiones.altoMm + 5);
    const numero = this.escaparHtml(factura.numeroFactura);
    const nombreFormato = this.escaparHtml(formato.nombre);

    ventana.document.open();
    ventana.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${numero} — ${nombreFormato}</title>
  <style>
    body{margin:0;background:#eef1f4;color:#17212b;font:16px/1.5 Arial,sans-serif;display:grid;min-height:100vh;place-items:center;padding:24px;box-sizing:border-box}
    main{width:min(680px,100%);background:white;border:1px solid #cbd5e1;border-radius:14px;padding:24px;box-shadow:0 16px 45px rgba(15,23,42,.16)}
    h1{font-size:22px;margin:0 0 10px} .medida{font-size:20px;font-weight:700;color:#075985}
    .aviso{background:#fff7ed;border-left:4px solid #ea580c;padding:12px 14px;margin:16px 0}
    ol{padding-left:22px} button{border:0;border-radius:9px;background:#075985;color:white;padding:12px 18px;font-weight:700;cursor:pointer;font-size:15px}
    small{display:block;color:#475569;margin-top:14px}
  </style>
</head>
<body>
  <main>
    <h1>Ticket térmico listo</h1>
    <p>Solqaryn generó <strong>${numero}</strong> con tamaño real:</p>
    <p class="medida">${ancho} × ${alto} mm</p>
    <div class="aviso"><strong>Importante:</strong> si el diálogo de impresión muestra ${ancho} × 297 mm, ese largo lo está imponiendo el controlador de la impresora, no el PDF de Solqaryn.</div>
    <ol>
      <li>Abre el PDF con el botón inferior.</li>
      <li>En el diálogo usa papel <strong>Receipt / Rollo / Continuous</strong>, escala 100 % y márgenes desactivados.</li>
      <li>Si el controlador exige un alto fijo, crea un tamaño personalizado de aproximadamente <strong>${ancho} × ${altoDriver} mm</strong>.</li>
      <li>Si Chrome no muestra esas opciones, usa “Imprimir mediante el sistema de diálogo” (Ctrl+Shift+P).</li>
    </ol>
    <button id="abrir-pdf" type="button" aria-label="Abrir PDF e imprimir" title="Abrir PDF e imprimir"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v4H6zM5 9h14a3 3 0 0 1 3 3v5h-4v4H6v-4H2v-5a3 3 0 0 1 3-3zm3 6v4h8v-4H8zm11-3a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg></button>
    <small>La aplicación no puede modificar desde el navegador la configuración del controlador POS instalado en Windows.</small>
  </main>
</body>
</html>`);
    ventana.document.close();
    ventana.document.getElementById('abrir-pdf')?.addEventListener('click', () => {
      ventana.location.href = url;
      window.setTimeout(() => window.URL.revokeObjectURL(url), 120_000);
    });
  }

  private escaparHtml(valor: string): string {
    return valor
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  private crearClaveIdempotencia(): string {
    try {
      return crypto.randomUUID();
    } catch {
      return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    }
  }

  private restaurarFormatoPreferido(): void {
    try {
      const guardado = window.localStorage.getItem(FORMATO_STORAGE_KEY) as FacturaFormatoCodigo | null;
      if (guardado && FORMATOS_FALLBACK.some((x) => x.codigo === guardado)) {
        this.formatoSeleccionado = guardado;
      }
    } catch {
      this.formatoSeleccionado = 'a4';
    }
  }
}
