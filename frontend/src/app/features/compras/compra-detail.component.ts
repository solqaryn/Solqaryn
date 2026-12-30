import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { eliminacionRegistroConfirmada } from '../../shared/modal-institucional/mutacion-listado';
import { DetalleDocumentalConsulta, idDetalleDocumental } from '../../shared/detalle-documental/detalle-documental-consulta';
import { compraDetalleValido, transicionOperacionConfirmada, documentosCompraValidos, documentoCompraValido, TIPOS_COMPROBANTE } from '../../shared/detalle-documental/detalle-operacion';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, take, defaultIfEmpty, Subscription } from 'rxjs';
import { Component, OnInit, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CompraService } from '../../services/compra.service';
import { Compra, CompraDocumento } from '../../core/models/compra.model';
import { ImpuestoAplicado } from '../../core/models/venta.model';
import { AnularDialogComponent } from '../../shared/anular-dialog.component';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';
import { descargarBlobSeguro } from '../../shared/descarga-segura';

@Component({
  selector: 'app-compra-detail',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, MatTooltipModule, CommonModule, RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatDialogModule, ProductoImagenComponent],
  templateUrl: './compra-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './compra-detail.component.scss'
})
export class CompraDetailComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Compras');
  private readonly service = inject(CompraService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly consulta = new DetalleDocumentalConsulta<Compra>(this.editor.destroyRef,
    id => this.service.getById(id).pipe(take(1)), compraDetalleValido, {
      invalido: 'El identificador de la compra no es válido.',
      noDisponible: 'El documento no está disponible o no tienes permiso para consultarlo.',
      error: 'No se pudo consultar el documento. Inténtalo de nuevo.'
    });
  private rawId: string | null = null;
  private compraId: number | null = null;
  private modificado = false;
  readonly compra = computed(() => this.editor.valido('Ver') ? this.consulta.registro() : null);
  readonly loading = computed(() => this.editor.valido('Ver') && this.consulta.cargando());
  readonly errorConsulta = computed(() => this.editor.valido('Ver') ? this.consulta.error() : 'El contexto empresarial o el permiso de consulta cambió. Vuelve a abrir el documento.');
  readonly reintentable = computed(() => this.editor.valido('Ver') && this.consulta.reintentable());
  readonly errorOperacion = signal<string | null>(null);
  readonly procesando = this.consulta.ocupado.asReadonly();
  readonly puedeEditar = computed(() => this.editor.valido('Ver') && this.editor.valido('Editar'));
  readonly puedeConfirmar = computed(() => this.editor.valido('Ver') && this.editor.valido('Confirmar'));
  readonly puedeAnular = computed(() => this.editor.valido('Ver') && this.editor.valido('Anular'));
  readonly puedeEliminar = computed(() => this.editor.valido('Ver') && this.editor.valido('EliminarLogico'));
  readonly puedeExportar = computed(() => this.editor.valido('Ver') && this.editor.valido('Exportar'));

  private readonly registrosDocumentos = signal<CompraDocumento[]>([]);
  readonly documentos = computed(() => this.compra() ? this.registrosDocumentos() : []);
  readonly loadingDocumentos = signal(false);
  readonly documentosError = signal<string | null>(null);
  readonly subiendoDocumento = signal(false);
  readonly descargandoDocumentoId = signal<number | null>(null);
  readonly eliminandoDocumentoId = signal<number | null>(null);
  private readonly retiroPendiente = signal<{ compraId: number; documentoId: number; operacionCarga?: string | null } | null>(null);
  private readonly cargaPorConfirmar = signal<{ compraId: number; nombre: string; tipo: string; bytes: number; operacion: string } | null>(null);
  readonly retiroPorConfirmar = computed(() => this.puedeEditar() && this.compra()?.id === this.retiroPendiente()?.compraId ? this.retiroPendiente() : null);
  private consultaDocumentos?: Subscription;
  private versionDocumentos = 0;

  mantenerVisibleVolver(event: FocusEvent): void {
    const enlace = event.currentTarget as HTMLAnchorElement | null;
    const vista = enlace?.ownerDocument.defaultView;
    if (!enlace || !vista || !enlace.matches(':focus-visible')) return;
    vista.requestAnimationFrame(() => {
      if (enlace.ownerDocument.activeElement !== enlace) return;
      const barra = enlace.ownerDocument.querySelector('header.topbar');
      const limite = Math.max(0, barra?.getBoundingClientRect().bottom ?? 0);
      const rect = enlace.getBoundingClientRect();
      if (rect.top < limite || rect.bottom > vista.innerHeight) {
        enlace.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      }
    });
  }

  ngOnInit(): void {
    this.editor.destroyRef.onDestroy(() => { this.versionDocumentos++; this.consultaDocumentos?.unsubscribe(); });
    if (this.editor.ref) this.cargarIdentidad(String(this.editor.id ?? ''));
    else this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params => this.cargarIdentidad(params.get('id')));
  }

  private cargarIdentidad(raw: string | null): void {
    this.rawId = raw;
    this.compraId = idDetalleDocumental(raw);
    this.errorOperacion.set(null);
    this.versionDocumentos++;
    this.consultaDocumentos?.unsubscribe();
    this.registrosDocumentos.set([]);
    this.documentosError.set(null);
    this.loadingDocumentos.set(false);
    this.cargaPorConfirmar.set(null);
    this.subiendoDocumento.set(false);
    this.descargandoDocumentoId.set(null);
    this.eliminandoDocumentoId.set(null);
    this.retiroPendiente.set(null);
    this.consulta.cargar(this.editor.valido('Ver') ? raw : null);
    if (this.compraId !== null && this.editor.valido('Ver')) this.cargarDocumentos();
  }

  cargar(): void {
    if (!this.procesando()) this.cargarIdentidad(this.rawId);
  }

  cerrarModal(): void { if (!this.procesando()) this.editor.cerrar(this.modificado); }

  private vigente(version: number, accion: string): boolean {
    return this.consulta.vigente(version) && this.editor.valido('Ver') && this.editor.valido(accion);
  }

  private iniciar(accion: string, estado?: Compra['estado']): { version: number; id: number } | null {
    const documento = this.compra(), id = this.compraId;
    if (!documento || id === null || documento.id !== id || !this.editor.valido(accion) ||
        (estado !== undefined && documento.estado !== estado)) return null;
    const version = this.consulta.iniciarAccion();
    if (version === null) return null;
    this.errorOperacion.set(null);
    return { version, id };
  }

  async editarBorrador(): Promise<void> {
    const op = this.iniciar('Editar', 'Borrador');
    if (!op) return;
    let actualizado = false;
    try {
      actualizado = await this.editor.abrir(() => import('./compra-form.component').then(m => m.CompraFormComponent), 'xl', 'Editar', op.id);
      if (actualizado && this.vigente(op.version, 'Editar')) this.modificado = true;
    } finally {
      this.consulta.terminarAccion(op.version);
      if (actualizado && this.vigente(op.version, 'Editar')) this.cargar();
    }
  }

  private async transicion(accion: 'Confirmar' | 'Anular', motivo?: string): Promise<void> {
    const inicial = accion === 'Confirmar' ? 'Borrador' : 'Confirmada';
    const esperado = accion === 'Confirmar' ? 'Confirmada' : 'Anulada';
    const op = this.iniciar(accion, inicial);
    if (!op) return;
    let enviada = false;
    try {
      let confirmado: boolean;
      if (accion === 'Confirmar') {
        confirmado = await this.editor.confirmar(accion, {
          titulo: 'Confirmar compra', mensaje: '¿Deseas confirmar esta compra? Se aplicarán las reglas de inventario y facturación vigentes.',
          tipo: 'advertencia', confirmarTexto: 'Confirmar'
        });
      } else {
        motivo = await firstValueFrom(this.dialog.open(AnularDialogComponent, modalInstitucional('s', {
          data: { title: 'Anular compra', message: 'Esta acción revertirá el stock de los productos. Escribe el motivo:' }
        })).afterClosed().pipe(takeUntilDestroyed(this.editor.destroyRef)));
        confirmado = typeof motivo === 'string' && !!motivo.trim();
      }
      if (!confirmado || !this.vigente(op.version, accion) || this.compra()?.estado !== inicial) return;
      enviada = true;
      this.modificado = true;
      const respuesta = await firstValueFrom((accion === 'Confirmar' ? this.service.confirmar(op.id) :
        this.service.anular(op.id, motivo!.trim())).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, accion)) return;
      if (!transicionOperacionConfirmada(respuesta, op.id, esperado, compraDetalleValido)) {
        this.consulta.resultadoIncierto(op.version); return;
      }
      const persistida = await firstValueFrom(this.service.getById(op.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, accion)) return;
      if (!transicionOperacionConfirmada(persistida, op.id, esperado, compraDetalleValido) || !this.consulta.aplicarAccion(op.version, persistida)) {
        this.consulta.resultadoIncierto(op.version); return;
      }
    } catch {
      if (enviada && this.consulta.vigente(op.version)) this.consulta.resultadoIncierto(op.version);
    } finally {
      if (enviada && !this.vigente(op.version, accion) && this.consulta.vigente(op.version)) this.consulta.resultadoIncierto(op.version);
      this.consulta.terminarAccion(op.version);
    }
  }

  confirmar(): Promise<void> { return this.transicion('Confirmar'); }
  anular(): Promise<void> { return this.transicion('Anular'); }

  async eliminarBorrador(): Promise<void> {
    const op = this.iniciar('EliminarLogico', 'Borrador');
    if (!op) return;
    let enviada = false;
    try {
      const confirmado = await this.editor.confirmar('EliminarLogico', {
        titulo: 'Eliminar borrador', mensaje: '¿Deseas eliminar este borrador de compra?', tipo: 'peligro', confirmarTexto: 'Eliminar'
      });
      if (!confirmado || !this.vigente(op.version, 'EliminarLogico') || this.compra()?.estado !== 'Borrador') return;
      enviada = true;
      this.modificado = true;
      const respuesta = await firstValueFrom(this.service.deleteBorrador(op.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, 'EliminarLogico')) return;
      if (respuesta?.success !== true || !eliminacionRegistroConfirmada(respuesta.data)) {
        this.consulta.resultadoIncierto(op.version); return;
      }
      let eliminado = false;
      try {
        await firstValueFrom(this.service.getById(op.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      } catch (error) {
        eliminado = (error as { status?: number } | null)?.status === 404;
      }
      if (!this.vigente(op.version, 'EliminarLogico')) return;
      if (!eliminado) { this.consulta.resultadoIncierto(op.version); return; }
      if (this.editor.ref) this.editor.cerrar(true);
      else void this.router.navigate(['/compras']);
    } catch {
      if (enviada && this.consulta.vigente(op.version)) this.consulta.resultadoIncierto(op.version);
    } finally {
      if (enviada && !this.vigente(op.version, 'EliminarLogico') && this.consulta.vigente(op.version)) this.consulta.resultadoIncierto(op.version);
      this.consulta.terminarAccion(op.version);
    }
  }

  cargarDocumentos(): void {
    if (!this.editor.valido('Ver') || this.compraId === null || this.procesando()) return;
    const id = this.compraId, version = ++this.versionDocumentos;
    this.consultaDocumentos?.unsubscribe();
    this.registrosDocumentos.set([]);
    this.documentosError.set(null);
    this.loadingDocumentos.set(true);
    this.consultaDocumentos = this.service.getDocumentos(id).pipe(
      take(1), defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef)
    ).subscribe({
      next: respuesta => {
        if (version !== this.versionDocumentos || id !== this.compraId || !this.editor.valido('Ver')) return;
        if (respuesta?.success !== true || !documentosCompraValidos(respuesta.data, id)) this.falloDocumentos();
        else { this.registrosDocumentos.set(respuesta.data); this.loadingDocumentos.set(false); }
      },
      error: () => {
        if (version === this.versionDocumentos && this.editor.valido('Ver')) this.falloDocumentos();
      }
    });
  }

  private falloDocumentos(): void {
    this.registrosDocumentos.set([]);
    this.loadingDocumentos.set(false);
    this.documentosError.set('No se pudieron verificar los comprobantes. Consulta de nuevo antes de repetir una operación.');
  }

  private documentoVigente(documento: CompraDocumento): CompraDocumento | undefined {
    return !this.loadingDocumentos() && !this.documentosError()
      ? this.documentos().find(d => d.id === documento.id && d.compraId === this.compraId) : undefined;
  }

  private async reconciliarDocumentos(op: {version: number; id: number}, accion: 'Editar', idDocumento: number, presente: boolean): Promise<boolean> {
    const respuesta = await firstValueFrom(this.service.getDocumentos(op.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
    if (!this.vigente(op.version, accion)) return false;
    if (respuesta?.success !== true || !documentosCompraValidos(respuesta.data, op.id) ||
        respuesta.data.some(d => d.id === idDocumento && (!presente || (!d.cargaPendiente && !d.retiroPendiente))) !== presente) { this.falloDocumentos(); return false; }
    this.versionDocumentos++;
    this.consultaDocumentos?.unsubscribe();
    this.registrosDocumentos.set(respuesta.data);
    this.loadingDocumentos.set(false);
    this.documentosError.set(null);
    return true;
  }

  async seleccionarDocumento(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement, archivo = input.files?.[0];
    input.value = '';
    if (!archivo || this.loadingDocumentos() || this.documentosError() || this.retiroPorConfirmar()) return;
    if (archivo.size === 0 || archivo.size > 10 * 1024 * 1024 || !TIPOS_COMPROBANTE.some(tipo => tipo === archivo.type)) {
      this.snackBar.open('Selecciona un comprobante JPG, PNG, WebP o PDF de hasta 10 MB que no esté vacío.', 'Cerrar', { duration: 5000 });
      return;
    }
    const op = this.iniciar('Editar');
    if (!op) return;
    this.subiendoDocumento.set(true);
    let enviada = false;
    try {
      if (!await this.editor.confirmar('Editar', { titulo: 'Adjuntar comprobante', mensaje: '¿Deseas adjuntar «' + archivo.name + '» a esta compra?', confirmarTexto: 'Adjuntar' }) ||
          !this.vigente(op.version, 'Editar')) return;
      const coincide=(d:{nombreOriginal:string;contentType:string;sizeBytes:number})=>
          d.nombreOriginal===archivo.name&&d.contentType===archivo.type&&d.sizeBytes===archivo.size;
      const pendiente = this.cargaPorConfirmar();
      if (pendiente && pendiente.compraId === op.id &&
          (pendiente.nombre !== archivo.name || pendiente.tipo !== archivo.type || pendiente.bytes !== archivo.size)) {
        this.snackBar.open('Selecciona el mismo comprobante para confirmar la carga anterior.', 'Cerrar', {duration:5000});
        return;
      }
      const reservas=this.documentos().filter(d=>d.cargaPendiente&&coincide(d));
      if(reservas.length>1&&!pendiente) {
        this.snackBar.open('Hay varias cargas pendientes con el mismo archivo. Retira las reservas que no correspondan.', 'Cerrar', {duration:5000});
        return;
      }
      const operacion=pendiente?.operacion ?? reservas[0]?.operacionCarga ?? crypto.randomUUID().replace(/-/g,'');
      const reanudada=!!pendiente||reservas.length===1;
      this.cargaPorConfirmar.set({compraId:op.id,nombre:archivo.name,tipo:archivo.type,bytes:archivo.size,operacion});
      enviada = true; this.modificado = true;
      const respuesta = await firstValueFrom(this.service.subirDocumento(op.id, archivo, operacion).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, 'Editar')) return;
      if (respuesta?.success !== true || !documentoCompraValido(respuesta.data, op.id) ||
          respuesta.data.cargaPendiente || respuesta.data.retiroPendiente ||
          (!reanudada && this.documentos().some(d => d.id === respuesta.data.id))) { this.falloDocumentos(); return; }
      if (await this.reconciliarDocumentos(op, 'Editar', respuesta.data.id, true)) {
        this.cargaPorConfirmar.set(null);
        this.snackBar.open('Comprobante adjuntado correctamente.', 'Cerrar', { duration: 3500 });
      }
    } catch {
      if (enviada && this.consulta.vigente(op.version)) this.falloDocumentos();
    } finally {
      if (enviada && !this.vigente(op.version, 'Editar') && this.consulta.vigente(op.version)) this.falloDocumentos();
      if (this.consulta.vigente(op.version)) this.subiendoDocumento.set(false);
      this.consulta.terminarAccion(op.version);
    }
  }

  async descargarDocumento(documento: CompraDocumento): Promise<void> {
    const actual = this.documentoVigente(documento);
    if (!actual || actual.cargaPendiente || actual.retiroPendiente) return;
    if (!actual) return;
    const op = this.iniciar('Exportar');
    if (!op) return;
    this.descargandoDocumentoId.set(actual.id);
    try {
      const blob = await firstValueFrom(this.service.descargarDocumento(op.id, actual.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, 'Exportar')) return;
      if (!(blob instanceof Blob) || blob.type.toLowerCase() !== actual.contentType.toLowerCase() || blob.size !== actual.sizeBytes ||
          !descargarBlobSeguro(blob, actual.nombreOriginal, 'comprobante-' + actual.id))
        this.snackBar.open('No se pudo verificar el archivo descargado.', 'Cerrar', { duration: 5000 });
    } catch {
      if (this.vigente(op.version, 'Exportar')) this.snackBar.open('No se pudo descargar el comprobante.', 'Cerrar', { duration: 5000 });
    } finally {
      if (this.consulta.vigente(op.version)) this.descargandoDocumentoId.set(null);
      this.consulta.terminarAccion(op.version);
    }
  }

  async eliminarDocumento(documento: CompraDocumento): Promise<void> {
    const actual = this.documentoVigente(documento);
    if (!actual || (this.retiroPorConfirmar() && this.retiroPorConfirmar()?.documentoId !== actual.id)) return;
    const op = this.iniciar('Editar');
    if (!op) return;
    this.eliminandoDocumentoId.set(actual.id);
    let enviada = false;
    try {
      if (!await this.editor.confirmar('Editar', { titulo: 'Retirar comprobante', mensaje: '¿Deseas retirar «' + actual.nombreOriginal + '»? La acción quedará registrada en auditoría.', tipo: 'peligro', confirmarTexto: 'Retirar' }) ||
          !this.vigente(op.version, 'Editar') || !this.documentoVigente(actual)) return;
      enviada = true; this.modificado = true;
      this.retiroPendiente.set({ compraId: op.id, documentoId: actual.id, operacionCarga: actual.operacionCarga });
      const respuesta = await firstValueFrom(this.service.eliminarDocumento(op.id, actual.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, 'Editar')) return;
      if (respuesta?.success !== true || !eliminacionRegistroConfirmada(respuesta.data)) { this.falloDocumentos(); return; }
      if (await this.reconciliarDocumentos(op, 'Editar', actual.id, false)) {
        if (actual.operacionCarga && this.cargaPorConfirmar()?.operacion === actual.operacionCarga)
          this.cargaPorConfirmar.set(null);
        this.retiroPendiente.set(null);
        this.snackBar.open('Comprobante retirado correctamente.', 'Cerrar', { duration: 3500 });
      }
    } catch {
      if (enviada && this.consulta.vigente(op.version)) this.falloDocumentos();
    } finally {
      if (enviada && !this.vigente(op.version, 'Editar') && this.consulta.vigente(op.version)) this.falloDocumentos();
      if (this.consulta.vigente(op.version)) this.eliminandoDocumentoId.set(null);
      this.consulta.terminarAccion(op.version);
    }
  }

  async reintentarRetiroDocumento(): Promise<void> {
    const pendiente = this.retiroPorConfirmar();
    if (!pendiente || this.loadingDocumentos()) return;
    const op = this.iniciar('Editar');
    if (!op) return;
    if (op.id !== pendiente.compraId) { this.consulta.terminarAccion(op.version); return; }
    this.eliminandoDocumentoId.set(pendiente.documentoId);
    try {
      const respuesta = await firstValueFrom(this.service.eliminarDocumento(op.id, pendiente.documentoId).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, 'Editar')) return;
      if (respuesta?.success !== true || !eliminacionRegistroConfirmada(respuesta.data)) { this.falloDocumentos(); return; }
      if (await this.reconciliarDocumentos(op, 'Editar', pendiente.documentoId, false)) {
        if(pendiente.operacionCarga && this.cargaPorConfirmar()?.operacion === pendiente.operacionCarga)
          this.cargaPorConfirmar.set(null);
        this.retiroPendiente.set(null);
        this.snackBar.open('Retiro del comprobante confirmado.', 'Cerrar', { duration: 3500 });
      }
    } catch {
      if (this.vigente(op.version, 'Editar')) this.falloDocumentos();
    } finally {
      if (this.consulta.vigente(op.version)) this.eliminandoDocumentoId.set(null);
      this.consulta.terminarAccion(op.version);
    }
  }

  importeBruto(compra: Compra): number {
    return compra.detalles.reduce((total, detalle) => total + detalle.subtotal, 0);
  }

  impuestoEsIncluido(compra: Compra, impuesto: ImpuestoAplicado): boolean {
    if (impuesto.incluidoEnPrecio) return true;
    const despuesDescuento = Math.max(0, this.importeBruto(compra) - compra.descuento);
    return Math.abs(compra.total - despuesDescuento) <= 0.01;
  }

  impuestoIncluido(compra: Compra): number {
    return compra.impuestosAplicados
      .filter((impuesto) => this.impuestoEsIncluido(compra, impuesto))
      .reduce((total, impuesto) => total + impuesto.monto, 0);
  }

  impuestoAdicional(compra: Compra): number {
    return compra.impuestosAplicados
      .filter((impuesto) => !this.impuestoEsIncluido(compra, impuesto))
      .reduce((total, impuesto) => total + impuesto.monto, 0);
  }

  subtotalSinImpuesto(compra: Compra): number {
    const calculado = compra.total - this.impuestoIncluido(compra) - this.impuestoAdicional(compra);
    return Math.max(0, calculado);
  }

  iconoDocumento(documento: CompraDocumento): string {
    return documento.esImagen ? 'image' : 'picture_as_pdf';
  }

  tamanoLegible(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

}
