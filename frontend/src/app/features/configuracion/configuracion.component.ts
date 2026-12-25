import { MatTooltipModule } from '@angular/material/tooltip';
import { Component, ElementRef, OnInit, DestroyRef, WritableSignal, effect, untracked, inject, signal, viewChild, TemplateRef, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormsModule, FormBuilder, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { EmpresaConfiguracionService, CapacidadesConfiguracionPlataforma } from '../../services/empresa-configuracion.service';
import { TemaVisualService } from '../../services/tema-visual.service';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';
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
import { EmpresaAdministracionCardComponent } from './empresa-administracion-card.component';
import { EmpresaConfiguracionTenantCardComponent } from './empresa-configuracion-tenant-card.component';
import { TiendaPublicacionCardComponent } from './tienda-publicacion-card.component';
import { EmpresaConfiguracionPlantillasTenantCardComponent } from './empresa-configuracion-plantillas-tenant-card.component';
import { SecuenciaDocumentoCardComponent } from './secuencia-documento-card.component';
import { SuscripcionSaaSCardComponent } from './suscripcion-saas-card.component';
import { WhatsappBusinessCardComponent } from './whatsapp-business-card.component';

@Component({
  selector: 'app-configuracion',
  standalone: true,
  imports: [MatTooltipModule,
    ReactiveFormsModule,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    AutomatizacionConfiguracionCardComponent,
    EmailEmpresarialCardComponent,
    EmpresaAdministracionCardComponent,
    EmpresaConfiguracionTenantCardComponent,
    TiendaPublicacionCardComponent,
    EmpresaConfiguracionPlantillasTenantCardComponent,
    SecuenciaDocumentoCardComponent,
    SuscripcionSaaSCardComponent,
    WhatsappBusinessCardComponent
],
  templateUrl: './configuracion.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './configuracion.component.scss'
})
export class ConfiguracionComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly tenantContext = inject(TenantContextService);
  private readonly muestraTema = viewChild<ElementRef<HTMLElement>>('muestraTema');
  private readonly empresasConfiguracionModal = viewChild<TemplateRef<unknown>>('empresasConfiguracionModal');
  private readonly dialog = inject(MatDialog);
  private empresasRef?:MatDialogRef<unknown>;
  abrirEmpresas():void{
    const template=this.empresasConfiguracionModal();
    if(!template||this.empresasRef||!this.esSesionPlataforma()||!this.capacidadesPlataforma().ver||this.confirmando()||this.loading())return;
    const ref=this.dialog.open(template,modalInstitucional('xl',{ariaLabel:'Gestionar empresas'}));this.empresasRef=ref;
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(()=>{if(this.empresasRef===ref)this.empresasRef=undefined;});
  }
  cerrarEmpresas():void{this.empresasRef?.close(false);}
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  readonly requiereRecarga = signal(false);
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
    direccion: [''],
    sitioWeb: [''],
    facebook: [''],
    instagram: [''],
    whatsApp: [''],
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
    moneda: ['HNL', Validators.required],
    zonaHoraria: ['America/Tegucigalpa', Validators.required],
    formatoFecha: ['dd/MM/yyyy', Validators.required],
    informacionFiscal: [''],
    textoLegal: [''],
    textoFactura: [''],
    textoReportes: ['']
  });

  readonly campos = CAMPOS_TEMA;
  readonly loadingTema = signal(true);
  readonly guardandoTema = signal(false);
  readonly restaurandoTema = signal(false);
  readonly errorTema = signal<string | null>(null);
  tema: TemaVisual = this.temaVacio();
  private temaOriginal: TemaVisual = this.temaVacio();

  constructor(
    private empresaService: EmpresaConfiguracionService,
    private temaVisualService: TemaVisualService,
    private themeApplier: ThemeApplierService,
    private identidadService: EmpresaIdentidadService,
    private alerts: AppAlertService,
    private snackBar: MatSnackBar
  ) {
    effect(() => {
      const sesion = this.auth.generacionSesion();
      const autenticada = this.auth.isAuthenticated();
      untracked(() => {
        if (this.sesionCargada === null || autenticada && sesion === this.sesionCargada) return;
        this.sesionCargada = null;
        this.datosCargados = false;
        this.temaCargado = false;
        this.puedeEditar.set(false);
        this.capacidadesPlataforma.set({ ver: false, editar: false, crear: false, activar: false, desactivar: false });
        this.form.reset();
        this.form.disable();
        this.limpiarLogoSeleccionado();
        this.empresasRef?.close(false);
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

  private temaVacio(): TemaVisual {
    return Object.fromEntries(this.campos?.map((c) => [c.clave, '']) ?? []) as unknown as TemaVisual;
  }

  ngOnInit(): void {
    this.form.disable();
    this.destroyRef.onDestroy(() => {this.limpiarLogoSeleccionado();this.empresasRef?.close(false);});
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
    return sesion !== null && !this.destroyRef.destroyed && this.auth.isAuthenticated() &&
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

    this.temaVisualService.get().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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

  private cargarEmpresa(config: EmpresaConfiguracion): void {
    this.logoUrl.set(config.logoUrl);
    this.limpiarLogoSeleccionado();
    this.form.patchValue({
      nombreComercial: config.nombreComercial,
      razonSocial: config.razonSocial ?? '',
      eslogan: config.eslogan ?? '',
      rtn: config.rtn ?? '',
      telefono: config.telefono ?? '',
      correo: config.correo ?? '',
      direccion: config.direccion ?? '',
      sitioWeb: config.sitioWeb ?? '',
      facebook: config.facebook ?? '',
      instagram: config.instagram ?? '',
      whatsApp: config.whatsApp ?? '',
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
      zonaHoraria: config.zonaHoraria,
      formatoFecha: config.formatoFecha,
      informacionFiscal: config.informacionFiscal ?? '',
      textoLegal: config.textoLegal ?? '',
      textoFactura: config.textoFactura ?? '',
      textoReportes: config.textoReportes ?? ''
    });
  }

  private permisoPlataforma(): boolean {
    return this.sesionVigente(this.sesionCargada) && this.puedeEditar() &&
      this.capacidadesPlataforma().editar === true && !this.requiereRecarga();
  }

  private async confirmarCambio<T>(accion: AccionConfirmacion, detalle: string,
    datosVigentes: () => boolean, ocupado: WritableSignal<boolean>,
    peticion: () => Observable<ApiResponse<T>>, aplicar: (data: T) => void,
    error: WritableSignal<string | null>): Promise<void> {
    const sesion = this.sesionCargada;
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
          if (!res || res.success !== true || !res.data || !datosVigentes()) throw new Error('Resultado no confirmado');
          aplicar(res.data);
        } catch {
          if (this.permisoPlataforma()) {
            this.requiereRecarga.set(true);
            this.form.disable();
            error.set('No se pudo confirmar el resultado. Recarga la configuración antes de volver a intentar.');
          }
        } finally { ocupado.set(false); }
      }
    });
    if (resultado.estado === 'error-confirmacion' && this.permisoPlataforma())
      error.set('No se pudo abrir la confirmación. No se enviaron cambios.');
  }

  guardar(): Promise<void> | void {
    if (!this.permisoPlataforma() || !this.datosCargados || this.form.invalid) return;
    const v = this.form.getRawValue();
    const borrador = JSON.stringify(v);
    return this.confirmarCambio('guardar', 'Se guardará la configuración global de la plataforma.',
      () => this.datosCargados && this.form.valid && borrador === JSON.stringify(this.form.getRawValue()),
      this.saving, () => this.empresaService.update({
      nombreComercial: v.nombreComercial!, razonSocial: v.razonSocial || undefined, eslogan: v.eslogan || '',
      rtn: v.rtn || undefined, telefono: v.telefono || undefined, correo: v.correo || undefined,
      direccion: v.direccion || undefined, sitioWeb: v.sitioWeb || undefined, facebook: v.facebook || undefined,
      instagram: v.instagram || undefined, whatsApp: v.whatsApp || undefined, nombreVisibleSistema: v.nombreVisibleSistema!,
      descripcionSistema: v.descripcionSistema || '', mensajeLogin: v.mensajeLogin || '', copyright: v.copyright!,
      mostrarCopyright: !!v.mostrarCopyright, usarAnioAutomaticoCopyright: !!v.usarAnioAutomaticoCopyright,
      encabezadoActivo: !!v.encabezadoActivo, encabezadoTexto: v.encabezadoTexto || undefined,
      piePaginaActivo: !!v.piePaginaActivo, piePaginaTexto: v.piePaginaTexto || undefined,
      moneda: v.moneda || 'HNL', zonaHoraria: v.zonaHoraria || 'America/Tegucigalpa', formatoFecha: v.formatoFecha || 'dd/MM/yyyy',
      informacionFiscal: v.informacionFiscal || undefined, textoLegal: v.textoLegal || undefined,
      textoFactura: v.textoFactura || undefined, textoReportes: v.textoReportes || undefined
    }), data => {
        this.cargarEmpresa(data); this.identidadService.refrescarDespuesDeGuardar(data);
        this.successMessage.set('Configuración guardada correctamente.');
        this.snackBar.open('Configuración de plataforma actualizada.', 'Cerrar', { duration: 4000 });
      }, this.errorMessage);
  }

  seleccionarLogo(event: Event): void {
    if (!this.permisoPlataforma() || this.confirmando() || !this.datosCargados) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const permitidos = ['image/png', 'image/jpeg', 'image/webp'];
    if (!permitidos.includes(file.type)) { this.errorMessage.set('El logo debe ser PNG, JPG o WEBP.'); input.value = ''; return; }
    if (file.size === 0 || file.size > 5 * 1024 * 1024) { this.errorMessage.set('El logo debe contener una imagen de hasta 5 MB.'); input.value = ''; return; }
    this.limpiarLogoSeleccionado(); this.logoSeleccionado = file; this.logoPreview.set(URL.createObjectURL(file)); this.errorMessage.set(null);
  }

  subirLogo(): Promise<void> | void {
    const file = this.logoSeleccionado;
    const logo = this.logoUrl();
    const borrador = JSON.stringify(this.form.getRawValue());
    if (!this.datosCargados || !file) return;
    return this.confirmarCambio('guardar', 'Se cargará el logo seleccionado de la plataforma y se recargarán sus datos. Guarda antes los demás cambios.',
      () => this.datosCargados && this.logoSeleccionado === file && this.logoUrl() === logo &&
        borrador === JSON.stringify(this.form.getRawValue()), this.uploadingLogo,
      () => this.empresaService.updateLogo(file), data => {
        this.cargarEmpresa(data); this.identidadService.refrescarDespuesDeGuardar(data);
        this.snackBar.open('Logo actualizado correctamente.', 'Cerrar', { duration: 4000 });
      }, this.errorMessage);
  }

  restaurarLogo(): Promise<void> {
    const logo = this.logoUrl();
    const borrador = JSON.stringify(this.form.getRawValue());
    return this.confirmarCambio('restaurar', 'Se quitará el logo actual de la plataforma y se recargarán sus datos. Guarda antes los demás cambios.',
      () => this.datosCargados && logo === this.logoUrl() && borrador === JSON.stringify(this.form.getRawValue()), this.uploadingLogo,
      () => this.empresaService.restaurarLogo(), data => {
        this.cargarEmpresa(data); this.identidadService.refrescarDespuesDeGuardar(data);
        this.snackBar.open('Logo restaurado correctamente.', 'Cerrar', { duration: 4000 });
      }, this.errorMessage);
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
    const tema = { ...this.tema };
    const borrador = JSON.stringify(tema);
    return this.confirmarCambio('guardar', 'Cambiarán los colores predeterminados de la plataforma. Se conservarán los colores propios de cada empresa.',
      () => this.temaCargado && borrador === JSON.stringify(this.tema), this.guardandoTema,
      () => this.temaVisualService.update(tema), data => {
        this.tema = { ...data }; this.temaOriginal = { ...data }; this.refrescarTemaEfectivo();
        this.snackBar.open('Colores predeterminados de la plataforma actualizados.', 'Cerrar', { duration: 4000 });
      }, this.errorTema);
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
      ejecutar: async () => { this.tema = { ...this.temaOriginal }; this.previsualizar(); }
    });
  }

  restaurarTema(): Promise<void> {
    const borrador = JSON.stringify(this.tema);
    return this.confirmarCambio('restaurar', 'Se restaurarán los colores predeterminados de la plataforma sin borrar los colores de las empresas.',
      () => this.temaCargado && borrador === JSON.stringify(this.tema), this.restaurandoTema,
      () => this.temaVisualService.restaurar(), data => {
        this.tema = { ...data }; this.temaOriginal = { ...data }; this.refrescarTemaEfectivo();
        this.snackBar.open('Tema visual restaurado a los valores predeterminados.', 'Cerrar', { duration: 4000 });
      }, this.errorTema);
  }
}
