import {LocalizacionSelectorComponent} from "../../shared/localizacion/localizacion-selector.component";
import type {LocalizacionEntrada,LocalizacionResumen} from "../../shared/localizacion/localizacion.model";
import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { MonedaSelectorComponent, MonedaBaseResumen } from '../../shared/monedas/moneda-selector.component';
import { DocumentoSelectorComponent } from '../../shared/documentos/documento-selector.component';
import { DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
import { ViewChild } from '@angular/core';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Component, ElementRef, OnInit, DestroyRef, Injector, WritableSignal, effect, untracked, inject, signal, computed, viewChild, ChangeDetectionStrategy, afterNextRender } from '@angular/core';

import { ReactiveFormsModule, FormsModule, FormBuilder, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HttpErrorResponse } from '@angular/common/http';
import { clasificarResultadoError, RechazoOperacion } from '../../shared/alerts/resultado-institucional';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EmpresaConfiguracionService, CapacidadesConfiguracionPlataforma } from '../../services/empresa-configuracion.service';
import { TemaVisualService } from '../../services/tema-visual.service';
import { ColorContrastService } from '../../services/color-contrast.service';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';
import { GRUPOS_VISUALES, IdentidadVisualEditorComponent, colorHexVisual, temaContrasteSeguro } from './identidad-visual-editor.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { EmpresaConfiguracion } from '../../core/models/empresa-configuracion.model';
import { AuthService } from '../../core/auth/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defer, firstValueFrom, defaultIfEmpty, Observable } from 'rxjs';
import { ApiResponse } from '../../core/models/api-response.model';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AutomatizacionConfiguracionCardComponent } from './automatizacion-configuracion-card.component';
import { EmailEmpresarialCardComponent } from './email-empresarial-card.component';
import { EmpresaConfiguracionTenantCardComponent } from './empresa-configuracion-tenant-card.component';
import { TiendaPublicacionCardComponent } from './tienda-publicacion-card.component';
import { EmpresaConfiguracionPlantillasTenantCardComponent } from './empresa-configuracion-plantillas-tenant-card.component';
import { SecuenciaDocumentoCardComponent } from './secuencia-documento-card.component';
import { SuscripcionSaaSCardComponent } from './suscripcion-saas-card.component';
import { RespaldoEmpresaCardComponent } from './respaldo-empresa-card.component';
import { PoliticaIntentosCardComponent } from './politica-intentos-card.component';
import { WhatsappBusinessCardComponent } from './whatsapp-business-card.component';

import { buscarConfiguracion, gruposPermitidos, PanelConfiguracion, trazoIconoConfiguracion } from './configuracion-navegacion';

const SECCIONES_PLATAFORMA = {"general":["nombreComercial","razonSocial","eslogan","nombreVisibleSistema","descripcionSistema"],"contacto":["rtn","telefono","correo","direccion","direccionEntrada","sitioWeb"],"redes":["facebook","instagram","whatsApp","tikTok"],"textos":["copyright","mostrarCopyright","usarAnioAutomaticoCopyright","encabezadoActivo","encabezadoTexto","piePaginaActivo","piePaginaTexto"],"facturacion":["mensajeLogin","moneda","zonaHoraria","localizacionEntrada","formatoFecha","informacionFiscal","textoLegal","textoFactura","textoReportes"]} as const;
type SeccionPlataforma = keyof typeof SECCIONES_PLATAFORMA;

@Component({
  selector: 'app-configuracion',
  standalone: true,
  imports: [IdentidadVisualEditorComponent, LocalizacionSelectorComponent, DireccionSelectorComponent, MonedaSelectorComponent, DocumentoSelectorComponent, TelefonoReglaSelectorComponent, MatTooltipModule,
    ReactiveFormsModule,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    AutomatizacionConfiguracionCardComponent,
    EmailEmpresarialCardComponent,
    EmpresaConfiguracionTenantCardComponent,
    TiendaPublicacionCardComponent,
    EmpresaConfiguracionPlantillasTenantCardComponent,
    SecuenciaDocumentoCardComponent,
    SuscripcionSaaSCardComponent,
    WhatsappBusinessCardComponent,
    RespaldoEmpresaCardComponent, PoliticaIntentosCardComponent
],
  templateUrl: './configuracion.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './configuracion.component.scss'
})
export class ConfiguracionComponent implements OnInit {
  localizacionActual:LocalizacionResumen|null=null;
  direccionActual:DireccionGeograficaEntrada|null=null;
  @ViewChild("selectorMoneda") selectorMoneda?:MonedaSelectorComponent;
  monedaResumen:MonedaBaseResumen|null=null;
  @ViewChild("selectorDocumento") selectorDocumento?:DocumentoSelectorComponent;
  documentoExistente=false;
  documentoResumen?:DocumentoIdentidadResumen;
  @ViewChild("selectorTel") selectorTel?: TelefonoReglaSelectorComponent;
  @ViewChild("selectorWa") selectorWa?: TelefonoReglaSelectorComponent;
  telefonoBase(){return this.baseFormulario?.telefono??"";}
  whatsappBase(){return this.baseFormulario?.whatsApp??"";}
  private readonly fb = inject(FormBuilder);
  private readonly tenantContext = inject(TenantContextService);
  private readonly injectorGeo = inject(Injector);
  readonly abriendoCatalogoGeo = signal(false);
  private readonly muestraTema = viewChild<ElementRef<HTMLElement>>('muestraTema');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  readonly requiereRecarga = signal(false);
  readonly recargando = signal(false);
  readonly trazoIconoConfiguracion=trazoIconoConfiguracion;
  readonly buscarTarjeta = signal('');
  readonly tarjetaSeleccionada = signal<PanelConfiguracion | null>(null);
  private readonly tarjetasVisitadas = signal<ReadonlySet<PanelConfiguracion>>(new Set());
  private readonly tituloDetalle = viewChild<ElementRef<HTMLElement>>('tituloDetalle');
  private readonly directorio = viewChild<ElementRef<HTMLElement>>('directorio');
  readonly gruposConfiguracion = computed(() => {
    const plataforma=this.esSesionPlataforma();
    const contexto=plataforma?null:this.tenantContext.contextoVerificado?.();
    const permisos=contexto?this.injectorGeo.get(PermisosRuntimeService):null;
    return gruposPermitidos({plataforma,autenticada:this.auth.isAuthenticated(),verGlobal:this.capacidadesPlataforma().ver,
      empresaVerificada:!!contexto,verEmpresa:!!permisos?.puede('Configuracion','Ver'),editarEmpresa:!!permisos?.puede('Configuracion','Editar'),
      revisionPlataforma:!!contexto?.esRevisionPlataforma,verRespaldos:!!permisos?.puede('Configuracion','VerRespaldos')});
  });
  readonly gruposFiltrados = computed(()=>buscarConfiguracion(this.gruposConfiguracion(),this.buscarTarjeta()));
  readonly cantidadTarjetas = computed(()=>this.gruposConfiguracion().reduce((n,g)=>n+g.tarjetas.length,0));
  readonly panelVisible = computed(()=>this.gruposConfiguracion().flatMap(g=>g.tarjetas).find(t=>t.id===this.tarjetaSeleccionada())??null);
  readonly panelActivo = computed(()=>this.panelVisible()?.id??null);
  esPanelFormularioGlobal(): boolean {
    const id=this.panelActivo();return id==='general'||id==='contacto'||id==='redes'||id==='textos'||id==='facturacion';
  }
  nombreAmbitoConfiguracion(): string {
    const plataforma=this.esSesionPlataforma();
    const id=plataforma?null:this.tenantContext.empresaIdVerificada();
    return (plataforma||id!==null)&&this.identidadService.identidadVigente(id)
      ?this.identidadService.nombreSistema():(plataforma?'Plataforma':'Empresa activa');
  }
  panelMontado(id:PanelConfiguracion): boolean {
    return this.tarjetasVisitadas().has(id) && this.gruposConfiguracion().some(g=>g.tarjetas.some(t=>t.id===id));
  }
  abrirTarjeta(id:PanelConfiguracion):void {
    if(!this.gruposConfiguracion().some(g=>g.tarjetas.some(t=>t.id===id)))return;
    this.tarjetasVisitadas.update(visitadas=>new Set([...visitadas,id]));
    this.tarjetaSeleccionada.set(id);
    afterNextRender({write:()=>this.tituloDetalle()?.nativeElement.focus()},{injector:this.injectorGeo});
  }
  volverConfiguracion():void {
    const anterior=this.panelActivo();
    this.tarjetaSeleccionada.set(null);
    this.buscarTarjeta.set('');
    afterNextRender({write:()=>{const raiz=this.directorio()?.nativeElement;const boton=anterior?raiz?.querySelector<HTMLButtonElement>('[data-config-card="'+anterior+'"]'):null;(boton??raiz)?.focus();}},{injector:this.injectorGeo});
  }

  private tarjetaRecuperacion?: SeccionPlataforma | 'logo' | 'tema';
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private sesionCargada: number | null = null;
  private datosCargados = false;
  private temaCargado = false;
  readonly uploadingLogo = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly puedeEditar = signal(false);
  readonly capacidadesPlataforma = signal<CapacidadesConfiguracionPlataforma>({ ver: false, editar: false, crear: false, activar: false, desactivar: false });
  readonly logoUrl = signal<string | undefined>(undefined);
  readonly logoPreview = signal<string | undefined>(undefined);
  private logoSeleccionado?: File;

  form = this.fb.group({
    nombreComercial: ['', Validators.required],
    razonSocial: [''],
    eslogan: [''],
    rtn: [''],
    telefono: [''],
    correo: ['', Validators.email],
    direccionEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    direccion: [''],
    sitioWeb: ['', Validators.maxLength(250)],
    facebook: [''],
    instagram: [''],
    whatsApp: [''],
    tikTok: ['', Validators.maxLength(500)],
    nombreVisibleSistema: ['', Validators.required],
    descripcionSistema: [''],
    mensajeLogin: [''],
    copyright: ['', Validators.required],
    mostrarCopyright: [true],
    usarAnioAutomaticoCopyright: [true],
    encabezadoActivo: [true],
    encabezadoTexto: [''],
    piePaginaActivo: [true],
    piePaginaTexto: [''],
    moneda: ['', Validators.required],
    localizacionEntrada:new DireccionFormControl<LocalizacionEntrada|null>(null),
    zonaHoraria: ['', Validators.required],
    formatoFecha: ['dd/MM/yyyy', Validators.required],
    informacionFiscal: [''],
    textoLegal: [''],
    textoFactura: [''],
    textoReportes: ['']
  });

  private baseFormulario?: ReturnType<ConfiguracionComponent['form']['getRawValue']>;
  private revision?: string;
  readonly campos = CAMPOS_TEMA;
  readonly gruposVisuales = GRUPOS_VISUALES;
  temaDisponible(): boolean { return this.temaCargado; }
  temaModificado(): boolean { return this.campos.some(c=>this.tema[c.clave]!==this.temaOriginal[c.clave]); }
  private readonly contrasteTema=inject(ColorContrastService);
  temaValido(): boolean { return this.campos.every(c=>!!colorHexVisual(this.tema[c.clave]))&&temaContrasteSeguro(this.tema,null,this.contrasteTema); }
  valorSelectorColor(campo: keyof TemaVisual): string { return colorHexVisual(this.tema[campo]) ?? '#0369a1'; }
  cambiarColorBorrador(campo:keyof TemaVisual, valor:string): void {
    if (!this.permisoPlataforma() || !this.temaCargado || this.guardandoTema() || this.restaurandoTema() || this.confirmando() || campo==='fechaActualizacion') return;
    this.tema={...this.tema,[campo]:valor}; this.previsualizar();
  }
  aplicarPaletaBorrador(tema:TemaVisual): void {
    if (!this.permisoPlataforma() || !this.temaCargado || this.guardandoTema() || this.restaurandoTema() || this.confirmando()) return;
    this.tema={...this.tema,...tema}; this.previsualizar();
  }
  seccionModificada(seccion: SeccionPlataforma): boolean {
    return !!this.baseFormulario && ((seccion==="facturacion"&&!!this.selectorMoneda?.modificado())||(seccion==="contacto" && !!this.selectorDocumento?.modificado()) || SECCIONES_PLATAFORMA[seccion].some(k => this.form.controls[k].value !== this.baseFormulario![k]));
  }
  seccionValida(seccion: SeccionPlataforma): boolean {
    return (seccion!=="facturacion"||this.selectorMoneda?.resultado().valido!==false)&&SECCIONES_PLATAFORMA[seccion].every(k => this.form.controls[k].valid);
  }
  async cancelarSeccion(seccion: SeccionPlataforma): Promise<void> {
    if (!this.permisoPlataforma() || !this.seccionModificada(seccion) || !this.baseFormulario || this.confirmando()) return;
    const base = this.baseFormulario, sesion = this.sesionCargada;
    const borrador = JSON.stringify(this.form.getRawValue());
    const docFirma=JSON.stringify(seccion==="contacto"?this.selectorDocumento?.resultado():undefined);
    const monedaFirma=JSON.stringify(seccion==="facturacion"?this.selectorMoneda?.resultado():undefined);
    await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.sesionVigente(sesion) ? sesion : null,
      permisoVigente: () => this.permisoPlataforma(),
      datosVigentes: () => base === this.baseFormulario && borrador === JSON.stringify(this.form.getRawValue()) && docFirma===JSON.stringify(seccion==="contacto"?this.selectorDocumento?.resultado():undefined)&&monedaFirma===JSON.stringify(seccion==="facturacion"?this.selectorMoneda?.resultado():undefined),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('cancelar', 'Descartar cambios de esta tarjeta', 'Las demás tarjetas conservarán sus cambios.')),
      aceptar: valor => valor === true,
      ejecutar: async () => {this.form.patchValue(Object.fromEntries(SECCIONES_PLATAFORMA[seccion].map(k => [k,base[k]])));if(seccion==="contacto")this.selectorDocumento?.reset();if(seccion==="facturacion")this.selectorMoneda?.reset();}
    });
  }
  readonly loadingTema = signal(true);
  readonly guardandoTema = signal(false);
  readonly restaurandoTema = signal(false);
  readonly errorTema = signal<string | null>(null);
  tema: TemaVisual = this.temaVacio();
  private temaOriginal: TemaVisual = this.temaVacio();
  readonly revisionBorradorVisual=signal(0);
  temaGuardadoVisual():TemaVisual { return this.temaOriginal; }

  constructor(
    private empresaService: EmpresaConfiguracionService,
    private temaVisualService: TemaVisualService,
    private themeApplier: ThemeApplierService,
    private identidadService: EmpresaIdentidadService,
    private alerts: AppAlertService,
    private snackBar: MatSnackBar
  ) {
    // La selección es sólo presentación, nunca un selector de identidad o permiso.
    effect(() => {
      this.auth.generacionSesion();
      this.auth.isAuthenticated();
      if(!this.esSesionPlataforma())this.tenantContext.contextoVerificado?.();
      untracked(()=>{this.tarjetaSeleccionada.set(null);this.tarjetasVisitadas.set(new Set());this.buscarTarjeta.set('');});
    });
    effect(()=>{
      const id=this.tarjetaSeleccionada();
      const permitidas=new Set(this.gruposConfiguracion().flatMap(g=>g.tarjetas.map(t=>t.id)));
      const visitadas=this.tarjetasVisitadas();
      untracked(()=>{
        if(id&&!permitidas.has(id))this.tarjetaSeleccionada.set(null);
        if([...visitadas].some(t=>!permitidas.has(t)))this.tarjetasVisitadas.set(new Set([...visitadas].filter(t=>permitidas.has(t))));
      });
    });
    effect(() => {
      const sesion = this.auth.generacionSesion();
      const autenticada = this.auth.isAuthenticated();
      const plataforma = this.esSesionPlataforma();
      untracked(() => {
        if (this.sesionCargada === null || autenticada && plataforma && sesion === this.sesionCargada) return;
        this.sesionCargada = null;
        this.datosCargados = false;
        this.baseFormulario = undefined;
        this.revision = undefined;
        this.tarjetaRecuperacion=undefined;
        this.requiereRecarga.set(false);this.recargando.set(false);
        this.temaCargado = false;
        this.puedeEditar.set(false);
        this.capacidadesPlataforma.set({ ver: false, editar: false, crear: false, activar: false, desactivar: false });
        this.form.reset();
        this.form.disable();
        this.limpiarLogoSeleccionado();
        this.logoUrl.set(undefined);
        this.tema = this.temaVacio();
        this.temaOriginal = this.temaVacio();
        this.successMessage.set(null);
        this.errorMessage.set(null);
        this.errorTema.set(null);
      });
    });
  }

  esSesionPlataforma(): boolean { return this.auth.sesionPlataforma?.() === true; }
  puedeConsultarCatalogoGeo(): boolean {
    if (this.esSesionPlataforma()) return this.capacidadesPlataforma().ver;
    const contexto = this.tenantContext.contextoVerificado();
    return !!contexto && !contexto.esRevisionPlataforma && this.injectorGeo.get(PermisosRuntimeService).puede('Configuracion', 'Ver');
  }
  async abrirCatalogoGeo(territorial: boolean | "telefonia" | "documentos" | "monedas" | "fx" | "fiscal" = false, evento?: Event): Promise<void> {
    if (this.abriendoCatalogoGeo() || !this.puedeConsultarCatalogoGeo() || ((territorial==="telefonia"||territorial==="documentos"||territorial==="monedas")&&!this.esSesionPlataforma())) return;
    const sesion = this.auth.generacionSesion(), plataforma = this.esSesionPlataforma();
    const contexto = this.tenantContext.contextoVerificado();
    // The originating button is disabled during loading and while the modal is open.
    // Capture it before that change so Material's automatic restoration cannot lose it.
    const origen = evento?.currentTarget instanceof HTMLButtonElement ? evento.currentTarget : null;
    this.abriendoCatalogoGeo.set(true);
    try {
      const componente = territorial==="fiscal" ? (await import("./catalogo-fiscal-regional-dialog.component")).CatalogoFiscalRegionalDialogComponent : territorial==="fx" ? (await import("./catalogo-tipo-cambio-dialog.component")).CatalogoTipoCambioDialogComponent : territorial==="monedas" ? (await import("./catalogo-monedas-dialog.component")).CatalogoMonedasDialogComponent : territorial==="documentos" ? (await import("./catalogo-documentos-dialog.component")).CatalogoDocumentosDialogComponent : territorial==="telefonia" ? (await import("./catalogo-telefonia-dialog.component")).CatalogoTelefoniaDialogComponent : territorial ? (await import('./catalogo-territorial-dialog.component')).CatalogoTerritorialDialogComponent : (await import('./catalogo-geografico-dialog.component')).CatalogoGeograficoDialogComponent;
      if (this.destroyRef.destroyed || this.auth.generacionSesion() !== sesion || this.esSesionPlataforma() !== plataforma ||
          this.tenantContext.contextoVerificado() !== contexto || !this.puedeConsultarCatalogoGeo()) { this.abriendoCatalogoGeo.set(false); return; }
      const dialog = this.injectorGeo.get(MatDialog);
      const ref = dialog.open<unknown>(componente,
        modalInstitucional('xl', { data: { plataforma }, ariaLabel: territorial==='fiscal'?'Perfiles fiscales regionales':territorial==='fx'?'Tipos de cambio':territorial==='monedas'?'Catálogo monetario':territorial==='documentos'?'Catálogo documental':territorial==='telefonia'?'Reglas telefónicas':territorial ? 'Catálogo territorial' : 'Catálogo geográfico' }));
      ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.abriendoCatalogoGeo.set(false);
        if (!origen) return;
        afterNextRender({write: () => {
          if (this.destroyRef.destroyed || this.auth.generacionSesion() !== sesion || this.esSesionPlataforma() !== plataforma ||
              this.tenantContext.contextoVerificado() !== contexto || !this.puedeConsultarCatalogoGeo() ||
              !origen.isConnected || origen.disabled || dialog.openDialogs.length !== 0) return;
          origen.focus();
        }}, {injector: this.injectorGeo});
      });
      return;
    } catch {
      if (!this.destroyRef.destroyed && this.auth.generacionSesion() === sesion)
        void this.alerts.notificar({ titulo: 'Catálogo no abierto', mensaje: 'No se realizaron cambios.', tipo: 'error' });
    }
    this.abriendoCatalogoGeo.set(false);
  }


  private temaVacio(): TemaVisual {
    return Object.fromEntries(this.campos?.map((c) => [c.clave, '']) ?? []) as unknown as TemaVisual;
  }

  ngOnInit(): void {
    this.form.disable();
    this.destroyRef.onDestroy(() => {this.limpiarLogoSeleccionado();});
    // Un contexto empresarial jamás solicita siquiera capacidades ni datos de configuración global.
    if (!this.esSesionPlataforma()) { this.loading.set(false); this.loadingTema.set(false); return; }
    const sesion = this.auth.generacionSesion();
    this.empresaService.capacidadesPlataforma().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.sesionVigente(sesion)) return;
        const capacidades = res.success === true ? res.data : null;
        if (!capacidades?.ver) {
          this.loading.set(false);
          this.loadingTema.set(false);
          return;
        }
        this.sesionCargada = sesion;
        this.capacidadesPlataforma.set(capacidades);
        this.puedeEditar.set(capacidades.editar === true);
        this.cargarPlataforma(sesion);
      },
      error: () => {
        this.loading.set(false);
        this.loadingTema.set(false);
      }
    });
  }

  private sesionVigente(sesion: number | null): boolean {
    return sesion !== null && !this.destroyRef.destroyed && this.auth.isAuthenticated() && this.esSesionPlataforma() &&
      sesion === this.auth.generacionSesion();
  }

  private cargarPlataforma(sesion: number): void {
    this.empresaService.get().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!this.sesionVigente(sesion)) return;
        if (res.success === true && res.data) {
          this.cargarEmpresa(res.data);
          this.datosCargados = true;
          if (this.puedeEditar()) this.form.enable();
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });

    this.temaVisualService.getBase().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!this.sesionVigente(sesion)) return;
        if (res.success === true && res.data) {
          this.tema = { ...res.data };
          this.temaOriginal = { ...res.data };
          this.temaCargado = true;
        }
        this.loadingTema.set(false);
      },
      error: () => this.loadingTema.set(false)
    });
  }

  private limpiarLogoSeleccionado(): void {
    const preview = this.logoPreview();
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    this.logoPreview.set(undefined);
    this.logoSeleccionado = undefined;
  }

  private cargarEmpresa(config: EmpresaConfiguracion, preservar?: SeccionPlataforma | 'logo'): void {
    const anterior = this.form.getRawValue();
    const base = this.baseFormulario;
    this.revision = config.revision;
    this.monedaResumen=config.monedaBase??null;if(!preservar||preservar==="facturacion")this.selectorMoneda?.reset();
    this.documentoExistente=!!(config.documentoRegistrado||config.rtn);this.documentoResumen=config.documentoResumen;
    if(!preservar||preservar==="contacto")this.selectorDocumento?.reset();
    this.logoUrl.set(config.logoUrl);
    if (!preservar || preservar === 'logo') this.limpiarLogoSeleccionado();
    this.localizacionActual=config.localizacion??null;this.direccionActual=config.direccionGeografica??null;
    this.form.patchValue({
      nombreComercial: config.nombreComercial,
      razonSocial: config.razonSocial ?? '',
      eslogan: config.eslogan ?? '',
      rtn: config.rtn ?? '',
      telefono: config.telefono ?? '',
      correo: config.correo ?? '',
      direccion: config.direccion ?? '',direccionEntrada:null,
      sitioWeb: config.sitioWeb ?? '',
      facebook: config.facebook ?? '',
      instagram: config.instagram ?? '',
      whatsApp: config.whatsApp ?? '',
      tikTok: config.tikTok ?? '',
      nombreVisibleSistema: config.nombreVisibleSistema,
      descripcionSistema: config.descripcionSistema ?? '',
      mensajeLogin: config.mensajeLogin ?? '',
      copyright: config.copyright,
      mostrarCopyright: config.mostrarCopyright,
      usarAnioAutomaticoCopyright: config.usarAnioAutomaticoCopyright,
      encabezadoActivo: config.encabezadoActivo,
      encabezadoTexto: config.encabezadoTexto ?? '',
      piePaginaActivo: config.piePaginaActivo,
      piePaginaTexto: config.piePaginaTexto ?? '',
      moneda: config.moneda,
      zonaHoraria: config.zonaHoraria,localizacionEntrada:null,
      formatoFecha: config.formatoFecha,
      informacionFiscal: config.informacionFiscal ?? '',
      textoLegal: config.textoLegal ?? '',
      textoFactura: config.textoFactura ?? '',
      textoReportes: config.textoReportes ?? ''
    });
    this.baseFormulario = this.form.getRawValue();
    if (preservar && base) {
      const claves = (Object.keys(anterior) as (keyof typeof anterior)[]).filter(k =>
        (preservar === 'logo' || !(SECCIONES_PLATAFORMA[preservar] as readonly string[]).includes(k)) && anterior[k] !== base[k]);
      this.form.patchValue(Object.fromEntries(claves.map(k => [k, anterior[k]])));
    }
  }

  private permisoPlataforma(): boolean {
    return this.sesionVigente(this.sesionCargada) && this.puedeEditar() &&
      this.capacidadesPlataforma().editar === true && !this.requiereRecarga();
  }

  private async confirmarCambio<T>(accion: AccionConfirmacion, detalle: string,
    datosVigentes: () => boolean, ocupado: WritableSignal<boolean>,
    peticion: () => Observable<ApiResponse<T>>, aplicar: (data: T) => void,
    error: WritableSignal<string | null>, tarjeta: SeccionPlataforma | 'logo' | 'tema'): Promise<void> {
    const sesion = this.sesionCargada;
    let aviso: {titulo:string;mensaje:string;tipo:'error'|'warning'}|undefined;
    const resultado = await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.sesionVigente(sesion) ? sesion : null,
      permisoVigente: () => this.permisoPlataforma(),
      datosVigentes,
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional(accion, 'Configuración global de la plataforma', detalle)),
      aceptar: valor => valor === true,
      ejecutar: async () => {
        ocupado.set(true);
        error.set(null);
        try {
          const res = await firstValueFrom(defer(peticion).pipe(takeUntilDestroyed(this.destroyRef), defaultIfEmpty(null)));
          if (!this.permisoPlataforma()) return;
          if (res?.success === false) throw new RechazoOperacion(res.message || 'La operación no pudo ejecutarse.');
          if (!res || res.success !== true || !res.data || !datosVigentes()) throw new Error('Resultado no confirmado');
          aplicar(res.data);
        } catch (fallo) {
          if (this.permisoPlataforma()) {
            const clasificacion=clasificarResultadoError(fallo);
            const revisar=!clasificacion.rechazado || fallo instanceof HttpErrorResponse && [401,403,409].includes(fallo.status);
            if(revisar){this.tarjetaRecuperacion=tarjeta;this.requiereRecarga.set(true);this.form.disable();}
            error.set(null);
            aviso={titulo:clasificacion.rechazado?'Operación no ejecutada':'Resultado no confirmado',mensaje:revisar?`${clasificacion.mensaje} Se consultará la configuración vigente.`:clasificacion.mensaje,tipo:clasificacion.rechazado?'error':'warning'};
          }
        } finally { ocupado.set(false); }
      }
    });
    if (resultado.estado === 'error-confirmacion' && this.permisoPlataforma())
      void this.alerts.notificar({titulo:'No se enviaron cambios',mensaje:'No se pudo abrir la confirmación.',tipo:'error'});
    if(aviso&&this.sesionVigente(sesion)){
      await this.alerts.notificar(aviso).catch(()=>undefined);
      if(this.requiereRecarga()&&this.sesionVigente(sesion))await this.recargarVerificado();
    }
  }

  async recargarVerificado():Promise<void>{
    const sesion=this.sesionCargada,tarjeta=this.tarjetaRecuperacion;
    if(!tarjeta||!this.sesionVigente(sesion)||this.recargando()||this.confirmando()||!this.requiereRecarga())return;
    this.recargando.set(true);
    try{
      const caps=await firstValueFrom(this.empresaService.capacidadesPlataforma().pipe(takeUntilDestroyed(this.destroyRef),defaultIfEmpty(null)));
      if(!this.sesionVigente(sesion))return;
      if(caps?.success===true&&caps.data&&!caps.data.ver){
        this.capacidadesPlataforma.set(caps.data);this.puedeEditar.set(false);this.datosCargados=false;this.temaCargado=false;
        this.baseFormulario=undefined;this.revision=undefined;this.tarjetaRecuperacion=undefined;this.form.reset();this.form.disable();
        this.limpiarLogoSeleccionado();this.logoUrl.set(undefined);this.requiereRecarga.set(false);return;
      }
      if(caps?.success!==true||!caps.data?.ver)throw new Error('Autoridad no confirmada');
      this.capacidadesPlataforma.set(caps.data);this.puedeEditar.set(caps.data.editar===true);
      if(tarjeta==='tema'){
        const res=await firstValueFrom(this.temaVisualService.getBase().pipe(takeUntilDestroyed(this.destroyRef),defaultIfEmpty(null)));
        if(!this.sesionVigente(sesion))return;
        if(res?.success!==true||!res.data)throw new Error('Tema no confirmado');
        this.tema={...res.data};this.temaOriginal={...res.data};this.refrescarTemaEfectivo();
      }else{
        const res=await firstValueFrom(this.empresaService.get().pipe(takeUntilDestroyed(this.destroyRef),defaultIfEmpty(null)));
        if(!this.sesionVigente(sesion))return;
        if(res?.success!==true||!res.data?.revision)throw new Error('Configuración no confirmada');
        this.cargarEmpresa(res.data,tarjeta);this.identidadService.refrescarDespuesDeGuardar(res.data);
      }
      this.tarjetaRecuperacion=undefined;this.requiereRecarga.set(false);if(this.puedeEditar())this.form.enable();
    }catch{
      if(this.sesionVigente(sesion))void this.alerts.notificar({titulo:'Consulta pendiente',mensaje:'No se pudo verificar la configuración. Usa Recargar configuración para volver a consultar, sin repetir escrituras.',tipo:'warning'});
    }finally{if(this.sesionVigente(sesion))this.recargando.set(false);}
  }

  guardar(seccion?: SeccionPlataforma): Promise<void> | void {
    if (!seccion || !this.permisoPlataforma() || !this.datosCargados || !this.seccionValida(seccion) || !this.seccionModificada(seccion) || !this.baseFormulario || !this.revision) return;
    const actual = this.form.getRawValue();
    const v = {...this.baseFormulario, ...Object.fromEntries(SECCIONES_PLATAFORMA[seccion].map(k=>[k,actual[k]]))};
    const revision = this.revision;
    const contacto=()=>seccion==='contacto'?(this.selectorTel?.resultado(v.telefono,this.telefonoBase())??resolverEdicionTelefono(v.telefono,this.telefonoBase(),undefined)):{valido:true,entrada:undefined};
    const whatsapp=()=>seccion==='redes'?(this.selectorWa?.resultado(v.whatsApp,this.whatsappBase())??resolverEdicionTelefono(v.whatsApp,this.whatsappBase(),undefined)):{valido:true,entrada:undefined};
    const tel=contacto(),wa=whatsapp();
    const doc=seccion==='contacto'?this.selectorDocumento?.resultado():undefined;
    const mon=seccion==='facturacion'?this.selectorMoneda?.resultado():undefined;
    if(mon&&!mon.valido){void this.alerts.notificar({titulo:'Moneda no válida',mensaje:mon.motivo,tipo:'error'});return;}
    if(doc&&!doc.valido){void this.alerts.notificar({titulo:'Documento no válido',mensaje:doc.motivo,tipo:'error'});return;}
    if(!tel.valido||!wa.valido){void this.alerts.notificar({titulo:'Teléfono no válido',mensaje:'Selecciona un país y un prefijo válidos.',tipo:'error'});return;}
    const borrador = JSON.stringify(actual);
    return this.confirmarCambio('guardar', 'Solo se guardarán los cambios de esta tarjeta.',
      () => this.datosCargados && this.seccionValida(seccion) && revision === this.revision && borrador === JSON.stringify(this.form.getRawValue()) && JSON.stringify(tel)===JSON.stringify(contacto()) && JSON.stringify(wa)===JSON.stringify(whatsapp()) && JSON.stringify(doc)===JSON.stringify(seccion==="contacto"?this.selectorDocumento?.resultado():undefined)&&JSON.stringify(mon)===JSON.stringify(seccion==="facturacion"?this.selectorMoneda?.resultado():undefined),
      this.saving, () => this.empresaService.update({
      seccion, revision, ...(mon?.entrada?{monedaBaseEntrada:mon.entrada}:{}),
      ...(tel.entrada?{telefonoEntrada:tel.entrada}:{}), ...(wa.entrada?{whatsAppEntrada:wa.entrada}:{}),
      nombreComercial: v.nombreComercial!, razonSocial: v.razonSocial || undefined, eslogan: v.eslogan || '',
      ...(doc?.entrada?{documentoEntrada:doc.entrada}:{}), rtn: doc?.entrada?undefined:v.rtn || undefined, telefono: v.telefono || undefined, correo: v.correo || undefined,
      direccion: v.direccion || undefined,...(seccion==="contacto"&&v.direccionEntrada?{direccionEntrada:v.direccionEntrada}:{}), sitioWeb: v.sitioWeb || undefined, facebook: v.facebook || undefined,
      instagram: v.instagram || undefined, whatsApp: v.whatsApp || undefined, tikTok: v.tikTok || undefined, nombreVisibleSistema: v.nombreVisibleSistema!,
      descripcionSistema: v.descripcionSistema || '', mensajeLogin: v.mensajeLogin || '', copyright: v.copyright!,
      mostrarCopyright: !!v.mostrarCopyright, usarAnioAutomaticoCopyright: !!v.usarAnioAutomaticoCopyright,
      encabezadoActivo: !!v.encabezadoActivo, encabezadoTexto: v.encabezadoTexto || undefined,
      piePaginaActivo: !!v.piePaginaActivo, piePaginaTexto: v.piePaginaTexto || undefined,
      moneda: v.moneda || '', ...(seccion==="facturacion"&&v.localizacionEntrada?{localizacionEntrada:v.localizacionEntrada}:{}),zonaHoraria: v.zonaHoraria || '', formatoFecha: v.formatoFecha || '',
      informacionFiscal: v.informacionFiscal || undefined, textoLegal: v.textoLegal || undefined,
      textoFactura: v.textoFactura || undefined, textoReportes: v.textoReportes || undefined
    }), data => {
        if(seccion==="contacto")this.selectorTel?.reset();if(seccion==="redes")this.selectorWa?.reset();this.cargarEmpresa(data,seccion); this.identidadService.refrescarDespuesDeGuardar(data);
        void this.alerts.notificar({titulo:'Configuración guardada',mensaje:'Se guardó únicamente esta tarjeta.',tipo:'success'});
      }, this.errorMessage,seccion);
  }

  seleccionarLogo(event: Event): void {
    if (!this.permisoPlataforma() || this.confirmando() || !this.datosCargados) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const permitidos = ['image/png', 'image/jpeg', 'image/webp'];
    if (!permitidos.includes(file.type)) { void this.alerts.notificar({titulo:'Archivo no válido',mensaje:'El logo debe ser PNG, JPG o WEBP.',tipo:'error'}); input.value = ''; return; }
    if (file.size === 0 || file.size > 5 * 1024 * 1024) { void this.alerts.notificar({titulo:'Archivo no válido',mensaje:'El logo debe contener una imagen de hasta 5 MB.',tipo:'error'}); input.value = ''; return; }
    this.limpiarLogoSeleccionado(); this.logoSeleccionado = file; this.logoPreview.set(URL.createObjectURL(file)); this.errorMessage.set(null);
  }

  subirLogo(): Promise<void> | void {
    const file = this.logoSeleccionado;
    const logo = this.logoUrl();
    const borrador = JSON.stringify(this.form.getRawValue());
    if (!this.datosCargados || !file) return;
    return this.confirmarCambio('guardar', 'Se cargará el logo seleccionado de la plataforma sin afectar cambios pendientes de las demás tarjetas.',
      () => this.datosCargados && this.logoSeleccionado === file && this.logoUrl() === logo &&
        borrador === JSON.stringify(this.form.getRawValue()), this.uploadingLogo,
      () => this.empresaService.updateLogo(file), data => {
        this.cargarEmpresa(data,'logo'); this.identidadService.refrescarDespuesDeGuardar(data);
        void this.alerts.notificar({titulo:'Logo actualizado',mensaje:'El logo se guardó correctamente.',tipo:'success'});
      }, this.errorMessage,'logo');
  }

  restaurarLogo(): Promise<void> {
    const logo = this.logoUrl();
    const borrador = JSON.stringify(this.form.getRawValue());
    return this.confirmarCambio('restaurar', 'Se quitará el logo actual sin descartar cambios de las demás tarjetas.',
      () => this.datosCargados && logo === this.logoUrl() && borrador === JSON.stringify(this.form.getRawValue()), this.uploadingLogo,
      () => this.empresaService.restaurarLogo(), data => {
        this.cargarEmpresa(data,'logo'); this.identidadService.refrescarDespuesDeGuardar(data);
        void this.alerts.notificar({titulo:'Logo restaurado',mensaje:'El logo se restauró correctamente.',tipo:'success'});
      }, this.errorMessage,'logo');
  }

  previsualizar(): void {
    const muestra = this.muestraTema();
    if (this.puedeEditar() && muestra) this.themeApplier.previsualizarEn(muestra.nativeElement, this.tema);
  }

  private refrescarTemaEfectivo(): void {
    this.previsualizar();
    this.themeApplier.aplicarTemaGuardado(this.tenantContext.empresaIdVerificada() ?? undefined);
  }

  guardarTema(): Promise<void> {
    if(!this.temaModificado() || !this.temaValido()) return Promise.resolve();
    const borrador = JSON.stringify(this.tema);
    const tema = { ...this.tema };
    for(const campo of this.campos){if(campo.clave!=='fechaActualizacion')tema[campo.clave]=tema[campo.clave].trim();}
    return this.confirmarCambio('guardar', 'Cambiarán los colores predeterminados de la plataforma. Los colores propios de cada empresa se conservarán; la herencia puede requerir revisar contraste.',
      () => this.temaCargado && borrador === JSON.stringify(this.tema), this.guardandoTema,
      () => this.temaVisualService.update(tema), data => {
        this.tema = { ...data }; this.temaOriginal = { ...data }; this.refrescarTemaEfectivo();
        void this.alerts.notificar({titulo:'Colores actualizados',mensaje:'Se guardaron los colores de plataforma.',tipo:'success'});
      }, this.errorTema,'tema');
  }

  async cancelarTema(): Promise<void> {
    const borrador = JSON.stringify(this.tema);
    if(borrador===JSON.stringify(this.temaOriginal))return;
    await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.sesionVigente(this.sesionCargada) ? this.sesionCargada : null,
      permisoVigente: () => this.permisoPlataforma(),
      datosVigentes: () => this.temaCargado && borrador === JSON.stringify(this.tema),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('cancelar', 'Colores de la plataforma', 'Solo se descartarán los cambios de la vista previa; no se escribirá en el servidor.')),
      aceptar: valor => valor === true,
      ejecutar: async () => { this.tema = { ...this.temaOriginal }; this.revisionBorradorVisual.update(n=>n+1); this.previsualizar(); }
    });
  }

  restaurarTema(): Promise<void> {
    const borrador = JSON.stringify(this.tema);
    return this.confirmarCambio('restaurar', 'Se restaurarán los colores predeterminados de la plataforma sin borrar los colores de las empresas.',
      () => this.temaCargado && borrador === JSON.stringify(this.tema), this.restaurandoTema,
      () => this.temaVisualService.restaurar(), data => {
        this.tema = { ...data }; this.temaOriginal = { ...data }; this.refrescarTemaEfectivo();
        void this.alerts.notificar({titulo:'Colores restaurados',mensaje:'Se restauraron los colores predeterminados de la plataforma.',tipo:'success'});
      }, this.errorTema,'tema');
  }
}
