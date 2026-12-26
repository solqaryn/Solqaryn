import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, ViewChild, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  CargaMasiva,
  CargaMasivaConfiguracion,
  CargaMasivaDetalle,
  CargaMasivaProgreso,
  CargaMasivaTipo,
  TipoCargaMasiva
} from '../../core/models/carga-masiva.model';
import { CargaMasivaService } from '../../services/carga-masiva.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';

@Component({
  selector: 'app-cargas-masivas',
  standalone: true,
  imports: [FechaRegionalPipe,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    FeedbackStateComponent
  ],
  templateUrl: './cargas-masivas.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cargas-masivas.component.scss'
})
export class CargasMasivasComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly contextoActivo = signal<TenantContextoVerificado | null>(null);
  @ViewChild('archivoInput') private archivoInput?: ElementRef<HTMLInputElement>;
  private generacion = 0;
  private historialRequest = 0;
  private progresoRequest = 0;
  readonly configuracion = signal<CargaMasivaConfiguracion | null>(null);
  readonly historial = signal<CargaMasiva[]>([]);
  readonly detalle = signal<CargaMasivaDetalle | null>(null);
  readonly progreso = signal<CargaMasivaProgreso | null>(null);
  readonly archivo = signal<File | null>(null);
  readonly loading = signal(true);
  readonly validando = signal(false);
  readonly confirmando = signal(false);
  readonly confirmacionIncierta = signal(false);
  private readonly pendienteReconciliar = signal<CargaMasiva | null>(null);
  readonly descargando = signal(false);
  readonly abriendo = signal(false);
  readonly ocupado = computed(() => this.validando() || this.confirmando() || this.descargando() || this.abriendo());
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);

  tipoSeleccionado: TipoCargaMasiva = 'Clientes';
  busqueda = '';
  readonly columnasHistorial = ['archivo', 'tipo', 'estado', 'filas', 'resultado', 'fecha', 'acciones'];

  constructor(
    private readonly service: CargaMasivaService,
    private readonly alerts: AppAlertService
  ) {
    effect(() => {
      const contexto = this.tenant.contextoVerificado();
      const ver = this.permisos.puede('CargasMasivas','Ver');
      const historial = this.permisos.puede('CargasMasivas','ConsultarHistorial');
      // Observar cada capacidad sin depender de la generación anterior.
      this.permisos.puede('CargasMasivas','Importar');
      this.permisos.puede('CargasMasivas','Confirmar');
      this.permisos.puede('CargasMasivas','Exportar');
      untracked(() => {
        ++this.generacion; ++this.historialRequest; ++this.progresoRequest;
        this.contextoActivo.set(contexto && ver ? contexto : null);
        this.configuracion.set(null); this.historial.set([]); this.detalle.set(null); this.progreso.set(null);
        this.limpiarArchivo(); this.error.set(null); this.mensaje.set(null);
        this.validando.set(false); this.confirmando.set(false); this.limpiarReconciliacion(); this.descargando.set(false); this.abriendo.set(false);
        this.loading.set(false); this.busqueda = ''; this.tipoSeleccionado = 'Clientes';
        if (contexto && ver) {
          this.cargarConfiguracion();
          if (historial) this.cargarHistorial();
        }
      });
    });
  }

  permitido(accion: string): boolean {
    const contexto = this.tenant.contextoVerificado();
    return contexto !== null && contexto === this.contextoActivo()
      && this.permisos.puede('CargasMasivas','Ver') && this.permisos.puede('CargasMasivas',accion);
  }
  private vigente(contexto: TenantContextoVerificado, generacion: number, accion: string): boolean {
    return !this.destroyRef.destroyed && this.generacion === generacion && this.tenant.contextoVerificado() === contexto && this.permitido(accion);
  }
  private detalleValido(value: unknown, id?: number, tipo?: TipoCargaMasiva): value is CargaMasivaDetalle {
    if (!value || typeof value !== 'object') return false;
    const data = value as Partial<CargaMasivaDetalle>;
    return typeof data.id === 'number' && Number.isSafeInteger(data.id) && data.id > 0
      && (id === undefined || data.id === id) && (tipo === undefined || data.tipo === tipo)
      && ['Clientes','Proveedores','Colores','Productos','VariantesInventario'].includes(data.tipo ?? '')
      && ['PendienteValidacion','Validada','ConErrores','Confirmada','Fallida','Cancelada'].includes(data.estado ?? '')
      && typeof data.nombreArchivo === 'string' && typeof data.puedeConfirmarse === 'boolean'
      && typeof data.archivoReutilizado === 'boolean' && Array.isArray(data.filas) && Array.isArray(data.errores)
      && (!data.puedeConfirmarse || data.estado === 'Validada')
      && data.filas.every(x => x && Number.isSafeInteger(x.numeroFila) && x.numeroFila > 0
        && typeof x.accion === 'string' && typeof x.esValida === 'boolean' && x.datos !== null
        && typeof x.datos === 'object' && !Array.isArray(x.datos)
        && Object.values(x.datos).every(v => v === null || typeof v === 'string')
        && Array.isArray(x.mensajes) && x.mensajes.every(v => typeof v === 'string'))
      && new Set(data.filas.map(x => x.numeroFila)).size === data.filas.length
      && data.errores.every(x => x && Number.isSafeInteger(x.numeroFila) && x.numeroFila >= 0
        && typeof x.codigo === 'string' && typeof x.mensaje === 'string' && typeof x.esAdvertencia === 'boolean')
      && [data.tamanoBytes,data.totalFilas,data.filasValidas,data.filasConError,data.filasConAdvertencia,data.filasProcesadas,data.registrosCreados,data.registrosActualizados]
        .every(x => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0);
  }
  private mensajeRespuesta(value: unknown, alternativa: string): string {
    return typeof value === 'string' && value.trim() ? value : alternativa;
  }
  cargarConfiguracion(): void {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !this.permitido('Ver') || this.loading() || this.ocupado()) return;
    const generacion = this.generacion;
    this.loading.set(true); this.error.set(null);
    this.service.getConfiguracion().pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(contexto,generacion,'Ver')) return;
        this.loading.set(false);
        const data = res?.data;
        if (res?.success !== true || !data || !Array.isArray(data.tipos) || !data.tipos.length
          || !Array.isArray(data.extensionesPermitidas) || !Number.isSafeInteger(data.maximoBytes) || data.maximoBytes <= 0
          || !Number.isSafeInteger(data.maximoFilas) || data.maximoFilas <= 0
          || !data.extensionesPermitidas.every(x => x === '.csv' || x === '.xlsx') || !data.extensionesPermitidas.length
          || typeof data.versionPlantillaActual !== 'string' || !data.versionPlantillaActual.trim()
          || !Number.isSafeInteger(data.tamanoLoteProcesamiento) || data.tamanoLoteProcesamiento <= 0
          || !Number.isSafeInteger(data.maximoFilasVistaPrevia) || data.maximoFilasVistaPrevia <= 0
          || !data.tipos.every(x => x && ['Clientes','Proveedores','Colores','Productos','VariantesInventario'].includes(x.tipo)
            && typeof x.nombre === 'string' && typeof x.descripcion === 'string' && Array.isArray(x.columnas)
            && x.columnas.every(col => typeof col === 'string' && col.length > 0)
            && x.versionPlantilla === data.versionPlantillaActual)
          || new Set(data.tipos.map(x => x.tipo)).size !== data.tipos.length) {
          this.configuracion.set(null);
          this.error.set(this.mensajeRespuesta(res?.success === false ? res.message : null,'La configuración de importación no es válida.')); return;
        }
        this.configuracion.set(data); this.tipoSeleccionado = data.tipos[0].tipo;
      },
      error: err => {
        if (!this.vigente(contexto,generacion,'Ver')) return;
        this.configuracion.set(null); this.loading.set(false);
        this.error.set(err.error?.message ?? 'No se pudo cargar la configuración de importación.');
      }
    });
  }

  get tipoActual(): CargaMasivaTipo | undefined {
    return this.configuracion()?.tipos.find((item) => item.tipo === this.tipoSeleccionado);
  }

  get columnasVistaPrevia(): string[] {
    return this.tipoActual?.columnas ?? [];
  }

  get limiteVistaPrevia(): number {
    return Math.max(25, Math.min(this.configuracion()?.maximoFilasVistaPrevia ?? 100, 500));
  }

  seleccionarArchivo(event: Event): void {
    if (this.ocupado() || !this.permitido('Importar') || !this.configuracion()) return;
    ++this.progresoRequest;
    this.limpiarReconciliacion();
    this.error.set(null);
    this.mensaje.set(null);
    this.detalle.set(null);
    this.progreso.set(null);
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.archivo.set(null);
      return;
    }

    const config = this.configuracion();
    const extension = file.name.includes('.') ? `.${file.name.split('.').pop()?.toLowerCase() ?? ''}` : '';
    if (config && !config.extensionesPermitidas.includes(extension)) {
      this.error.set('Selecciona un archivo CSV o XLSX sin macros.');
      input.value = '';
      this.archivo.set(null);
      return;
    }
    if (file.size === 0) {
      this.error.set('El archivo está vacío.'); input.value = ''; this.archivo.set(null); return;
    }
    if (config && file.size > config.maximoBytes) {
      this.error.set(`El archivo supera el máximo de ${this.formatearBytes(config.maximoBytes)}.`);
      input.value = '';
      this.archivo.set(null);
      return;
    }
    this.archivo.set(file);
  }

  async validar(): Promise<void> {
    const file = this.archivo();
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !file || this.ocupado() || !this.configuracion() || !this.tipoActual || !this.permitido('Importar')) return;
    const generacion = this.generacion;
    const tipo = this.tipoSeleccionado;
    const configuracion=this.configuracion(),detalle=this.detalle();
    this.validando.set(true);
    const aceptar=await this.alerts.confirmar({
      titulo:'Confirmar validación de archivo',mensaje:'Se cargará el archivo seleccionado y se registrará un expediente de validación.',
      detalle:'La validación no confirma las filas ni modifica el inventario comercial.',
      tipo:'advertencia',confirmarTexto:'Validar archivo',cancelarTexto:'Volver'
    }).catch(()=>false);
    if(!this.vigente(contexto,generacion,'Importar'))return;
    if(aceptar!==true||this.archivo()!==file||this.tipoSeleccionado!==tipo||this.configuracion()!==configuracion||this.detalle()!==detalle){this.validando.set(false);return;}
    ++this.progresoRequest; this.detalle.set(null); this.progreso.set(null); this.limpiarReconciliacion();
    this.error.set(null); this.mensaje.set(null);
    this.service.validar(tipo, file).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(contexto,generacion,'Importar')) return;
        this.validando.set(false);
        if (this.archivo() !== file || this.tipoSeleccionado !== tipo) return;
        if (res?.success !== true || !this.detalleValido(res.data,undefined,tipo)) {
          this.error.set(this.mensajeRespuesta(res?.success === false ? res.message : null,'No se pudo verificar el resultado de la validación.')); this.cargarHistorial(); return;
        }
        this.detalle.set(res.data); this.mensaje.set(this.mensajeRespuesta(res.message,'Archivo validado.'));
        this.cargarProgreso(res.data.id); this.cargarHistorial();
      },
      error: err => {
        if (!this.vigente(contexto,generacion,'Importar')) return;
        this.error.set(err.error?.message ?? 'No se pudo validar el archivo.'); this.validando.set(false);
      }
    });
  }

  async confirmar(): Promise<void> {
    const carga = this.detalle();
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !carga?.puedeConfirmarse || carga.estado !== 'Validada' || this.ocupado() || this.confirmacionIncierta() || !this.permitido('Confirmar')) return;
    const generacion = this.generacion;
    // El bloqueo precede al diálogo: una segunda acción no puede abrir otra confirmación.
    this.confirmando.set(true);
    const confirmado = await this.alerts.confirmar({
      titulo: 'Confirmar carga masiva',
      mensaje: `Se confirmarán ${carga.filasValidas} filas válidas.`,
      detalle: 'La operación conservará atomicidad transaccional y no aplicará cambios parciales.',
      tipo: 'advertencia',
      confirmarTexto: 'Confirmar carga',
      cancelarTexto: 'Cancelar'
    }).catch(() => false);
    if (!this.vigente(contexto,generacion,'Confirmar')) return;
    if (!confirmado || this.detalle() !== carga) { this.confirmando.set(false); return; }
    this.error.set(null); this.mensaje.set(null);
    this.service.confirmar(carga.id).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(contexto,generacion,'Confirmar')) return;
        this.confirmando.set(false);
        if (res?.success !== true || !this.detalleValido(res.data,carga.id,carga.tipo) || res.data.estado !== 'Confirmada' || res.data.puedeConfirmarse) {
          this.reconciliar(carga,this.mensajeRespuesta(res?.success === false ? res.message : null,'No se pudo verificar la confirmación. Se consultará el estado registrado.')); return;
        }
        this.detalle.set(res.data); this.mensaje.set(this.mensajeRespuesta(res.message,'Carga confirmada correctamente.'));
        this.cargarProgreso(res.data.id); this.cargarHistorial();
      },
      error: err => {
        if (!this.vigente(contexto,generacion,'Confirmar')) return;
        this.confirmando.set(false);
        this.reconciliar(carga,err.error?.message ?? 'No se pudo verificar la confirmación. Se consultará el estado registrado.');
      }
    });
  }

  cargarHistorial(): void {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !this.permitido('ConsultarHistorial')) return;
    const generacion = this.generacion; const request = ++this.historialRequest; const busqueda = this.busqueda.trim();
    this.service.getPaged(1,20,busqueda).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(contexto,generacion,'ConsultarHistorial') || request !== this.historialRequest || this.busqueda.trim() !== busqueda) return;
        const data = res?.data;
        if (res?.success !== true || !data || data.page !== 1 || !Array.isArray(data.items)
          || !data.items.every(x => x && Number.isSafeInteger(x.id) && x.id > 0 && typeof x.estado === 'string' && typeof x.nombreArchivo === 'string')
          || new Set(data.items.map(x => x.id)).size !== data.items.length) {
          this.historial.set([]); this.error.set(this.mensajeRespuesta(res?.success === false ? res.message : null,'La respuesta del historial no es válida.')); return;
        }
        this.historial.set(data.items);
      },
      error: err => {
        if (!this.vigente(contexto,generacion,'ConsultarHistorial') || request !== this.historialRequest || this.busqueda.trim() !== busqueda) return;
        this.historial.set([]); this.error.set(err.error?.message ?? 'No se pudo cargar el historial.');
      }
    });
  }

  verCarga(item: CargaMasiva): void {
    if (this.ocupado() || !this.permitido('ConsultarHistorial')) return;
    this.leerCarga(item,false);
  }
  consultarEstado(): void {
    const carga = this.pendienteReconciliar();
    if (carga && this.confirmacionIncierta() && !this.ocupado() && this.permitido('Ver')) this.leerCarga(carga,false);
  }
  private limpiarReconciliacion(): void {
    this.confirmacionIncierta.set(false); this.pendienteReconciliar.set(null);
  }
  private reconciliar(item: CargaMasiva, mensaje: string): void {
    this.pendienteReconciliar.set(item); this.confirmacionIncierta.set(true);
    this.error.set(mensaje); this.leerCarga(item,true); this.cargarHistorial();
  }
  private leerCarga(item: CargaMasiva, conservarError: boolean): void {
    const contexto = this.tenant.contextoVerificado();
    ++this.progresoRequest; this.detalle.set(null); this.progreso.set(null); this.limpiarArchivo();
    if (!conservarError) { this.error.set(null); this.mensaje.set(null); }
    if (!contexto || !this.permitido('Ver') || !Number.isSafeInteger(item.id) || item.id <= 0) return;
    const generacion = this.generacion;
    this.abriendo.set(true);
    this.service.getById(item.id).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(contexto,generacion,'Ver')) return;
        this.abriendo.set(false);
        if (res?.success !== true || !this.detalleValido(res.data,item.id,item.tipo)) {
          this.error.set('No se pudo verificar la carga seleccionada. Consulta el historial antes de reintentar.'); return;
        }
        this.detalle.set(res.data); this.tipoSeleccionado = res.data.tipo;
        if (!conservarError || res.data.estado === 'Confirmada') this.limpiarReconciliacion();
        this.cargarProgreso(res.data.id);
      },
      error: err => {
        if (!this.vigente(contexto,generacion,'Ver')) return;
        this.abriendo.set(false); this.error.set(err.error?.message ?? 'No se pudo abrir la carga seleccionada.');
      }
    });
  }

  cargarProgreso(id: number): void {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !this.permitido('Ver') || this.detalle()?.id !== id) return;
    const generacion = this.generacion; const request = ++this.progresoRequest;
    this.progreso.set(null);
    this.service.getProgreso(id).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(contexto,generacion,'Ver') || request !== this.progresoRequest || this.detalle()?.id !== id) return;
        const data = res?.data;
        this.progreso.set(res?.success === true && data?.id === id && Array.isArray(data.etapas)
          && Number.isFinite(data.porcentaje) && data.porcentaje >= 0 && data.porcentaje <= 100
          && data.etapas.every(x => x && typeof x.codigo === 'string' && typeof x.nombre === 'string'
            && typeof x.estado === 'string' && Number.isFinite(x.porcentaje) && x.porcentaje >= 0 && x.porcentaje <= 100)
          && new Set(data.etapas.map(x => x.codigo)).size === data.etapas.length ? data : null);
      },
      error: () => { if (this.vigente(contexto,generacion,'Ver') && request === this.progresoRequest && this.detalle()?.id === id) this.progreso.set(null); }
    });
  }

  descargarPlantilla(formato: 'csv' | 'xlsx'): void {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || this.ocupado() || !this.permitido('Exportar') || !this.configuracion()) return;
    const generacion = this.generacion; const tipo = this.tipoSeleccionado;
    this.descargando.set(true);
    const version = this.configuracion()?.versionPlantillaActual;
    this.service.descargarPlantilla(tipo,formato,version).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        if (!this.vigente(contexto,generacion,'Exportar')) return;
        this.descargando.set(false);
        if (!(blob instanceof Blob) || !blob.size) { this.error.set('No se pudo descargar la plantilla vigente.'); return; }
        const sufijo = version ? `-${version.toLowerCase().replace('.', '-')}` : '';
        this.guardarBlob(blob,`plantilla-${tipo.toLowerCase()}${sufijo}.${formato}`);
      },
      error: () => { if (this.vigente(contexto,generacion,'Exportar')) { this.error.set('No se pudo descargar la plantilla vigente.'); this.descargando.set(false); } }
    });
  }

  descargarErrores(formato: 'csv' | 'xlsx'): void {
    const carga = this.detalle(); const contexto = this.tenant.contextoVerificado();
    if (!contexto || !carga || this.ocupado() || !this.permitido('Exportar')) return;
    const generacion = this.generacion;
    this.descargando.set(true);
    this.service.descargarErrores(carga.id,formato).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        if (!this.vigente(contexto,generacion,'Exportar')) return;
        this.descargando.set(false);
        if (!(blob instanceof Blob) || !blob.size) { this.error.set('No se pudo descargar el informe de errores.'); return; }
        this.guardarBlob(blob,`carga-${carga.id}-errores.${formato}`);
      },
      error: () => { if (this.vigente(contexto,generacion,'Exportar')) { this.error.set('No se pudo descargar el informe de errores.'); this.descargando.set(false); } }
    });
  }

  reiniciar(): void {
    if (this.ocupado()) return;
    ++this.progresoRequest;
    this.detalle.set(null);
    this.progreso.set(null);
    this.limpiarArchivo(); this.limpiarReconciliacion();
    this.error.set(null);
    this.mensaje.set(null);
  }

  private limpiarArchivo(): void {
    this.archivo.set(null);
    if (this.archivoInput) this.archivoInput.nativeElement.value = '';
  }

  valorFila(datos: Record<string, string | null>, columna: string): string {
    return datos[columna] ?? '—';
  }

  etiquetaEstado(estado: string): string {
    return ({
      PendienteValidacion: 'Pendiente',
      Validada: 'Validada',
      ConErrores: 'Con errores',
      Confirmada: 'Confirmada',
      Fallida: 'Fallida',
      Cancelada: 'Cancelada'
    } as Record<string, string>)[estado] ?? estado;
  }

  formatearBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  private guardarBlob(blob: Blob, nombre: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nombre;
    link.click();
    URL.revokeObjectURL(url);
  }
}
