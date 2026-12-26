import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { eliminacionRegistroConfirmada } from '../../shared/modal-institucional/mutacion-listado';
import { DetalleDocumentalConsulta, idDetalleDocumental } from '../../shared/detalle-documental/detalle-documental-consulta';
import { ventaDetalleValido, transicionOperacionConfirmada } from '../../shared/detalle-documental/detalle-operacion';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, take } from 'rxjs';
import { Component, OnInit, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { VentaService } from '../../services/venta.service';
import { Venta } from '../../core/models/venta.model';
import { AnularDialogComponent } from '../../shared/anular-dialog.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';

@Component({
  selector: 'app-venta-detail',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, MatTooltipModule, CommonModule, RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatDialogModule, ProductoImagenComponent],
  templateUrl: './venta-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './venta-detail.component.scss'
})
export class VentaDetailComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Ventas');
  private readonly service = inject(VentaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly permisosRuntime = inject(PermisosRuntimeService);

  private readonly consulta = new DetalleDocumentalConsulta<Venta>(this.editor.destroyRef,
    id => this.service.getById(id).pipe(take(1)), ventaDetalleValido, {
      invalido: 'El identificador de la venta no es válido.',
      noDisponible: 'El documento no está disponible o no tienes permiso para consultarlo.',
      error: 'No se pudo consultar el documento. Inténtalo de nuevo.'
    });
  private rawId: string | null = null;
  private ventaId: number | null = null;
  private modificado = false;
  readonly venta = computed(() => this.editor.valido('Ver') ? this.consulta.registro() : null);
  readonly loading = computed(() => this.editor.valido('Ver') && this.consulta.cargando());
  readonly errorConsulta = computed(() => this.editor.valido('Ver') ? this.consulta.error() : 'El contexto empresarial o el permiso de consulta cambió. Vuelve a abrir el documento.');
  readonly reintentable = computed(() => this.editor.valido('Ver') && this.consulta.reintentable());
  readonly errorOperacion = signal<string | null>(null);
  readonly procesando = this.consulta.ocupado.asReadonly();
  readonly puedeEditar = computed(() => this.editor.valido('Ver') && this.editor.valido('Editar'));
  readonly puedeConfirmar = computed(() => this.editor.valido('Ver') && this.editor.valido('Confirmar'));
  readonly puedeAnular = computed(() => this.editor.valido('Ver') && this.editor.valido('Anular'));
  readonly puedeEliminar = computed(() => this.editor.valido('Ver') && this.editor.valido('EliminarLogico'));
  readonly puedeVerFactura = computed(() => this.editor.valido('Ver') && this.permisosRuntime.puede('Facturacion', 'Ver'));
  readonly puedeVerUtilidad = computed(() => this.editor.valido('Ver') &&
    (this.permisosRuntime.esAdministrador() || this.permisosRuntime.puede('Finanzas', 'Administrar')));


  ngOnInit(): void {
    if (this.editor.ref) this.cargarIdentidad(String(this.editor.id ?? ''));
    else this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params => this.cargarIdentidad(params.get('id')));
  }

  private cargarIdentidad(raw: string | null): void {
    this.rawId = raw;
    this.ventaId = idDetalleDocumental(raw);
    this.errorOperacion.set(null);
    this.consulta.cargar(this.editor.valido('Ver') ? raw : null);
  }

  cargar(): void {
    if (!this.procesando()) this.cargarIdentidad(this.rawId);
  }

  cerrarModal(): void { if (!this.procesando()) this.editor.cerrar(this.modificado); }

  private vigente(version: number, accion: string): boolean {
    return this.consulta.vigente(version) && this.editor.valido('Ver') && this.editor.valido(accion);
  }

  private iniciar(accion: string, estado?: Venta['estado']): { version: number; id: number } | null {
    const documento = this.venta(), id = this.ventaId;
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
      actualizado = await this.editor.abrir(() => import('./venta-form.component').then(m => m.VentaFormComponent), 'xl', 'Editar', op.id);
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
          titulo: 'Confirmar venta', mensaje: '¿Deseas confirmar esta venta? Se aplicarán las reglas de inventario y facturación vigentes.',
          tipo: 'advertencia', confirmarTexto: 'Confirmar'
        });
      } else {
        motivo = await firstValueFrom(this.dialog.open(AnularDialogComponent, modalInstitucional('s', {
          data: { title: 'Anular venta', message: 'Esta acción revertirá el stock y anulará la factura. Escribe el motivo:' }
        })).afterClosed().pipe(takeUntilDestroyed(this.editor.destroyRef)));
        confirmado = typeof motivo === 'string' && !!motivo.trim();
      }
      if (!confirmado || !this.vigente(op.version, accion) || this.venta()?.estado !== inicial) return;
      enviada = true;
      this.modificado = true;
      const respuesta = await firstValueFrom((accion === 'Confirmar' ? this.service.confirmar(op.id) :
        this.service.anular(op.id, motivo!.trim())).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, accion)) return;
      if (!transicionOperacionConfirmada(respuesta, op.id, esperado, ventaDetalleValido)) {
        this.consulta.resultadoIncierto(op.version); return;
      }
      const persistida = await firstValueFrom(this.service.getById(op.id).pipe(takeUntilDestroyed(this.editor.destroyRef)));
      if (!this.vigente(op.version, accion)) return;
      if (!transicionOperacionConfirmada(persistida, op.id, esperado, ventaDetalleValido) || !this.consulta.aplicarAccion(op.version, persistida)) {
        this.consulta.resultadoIncierto(op.version); return;
      }
      if (accion === 'Confirmar' && !this.editor.ref && persistida.data.facturaId && this.puedeVerFactura())
        void this.router.navigate(['/facturas', persistida.data.facturaId]);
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
        titulo: 'Eliminar borrador', mensaje: '¿Deseas eliminar este borrador de venta?', tipo: 'peligro', confirmarTexto: 'Eliminar'
      });
      if (!confirmado || !this.vigente(op.version, 'EliminarLogico') || this.venta()?.estado !== 'Borrador') return;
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
      else void this.router.navigate(['/ventas']);
    } catch {
      if (enviada && this.consulta.vigente(op.version)) this.consulta.resultadoIncierto(op.version);
    } finally {
      if (enviada && !this.vigente(op.version, 'EliminarLogico') && this.consulta.vigente(op.version)) this.consulta.resultadoIncierto(op.version);
      this.consulta.terminarAccion(op.version);
    }
  }
}
