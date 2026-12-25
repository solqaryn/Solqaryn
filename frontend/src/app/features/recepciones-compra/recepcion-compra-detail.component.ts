import { MatTooltipModule } from '@angular/material/tooltip';

import { Component, DestroyRef, Inject, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { configurarModal } from '../../shared/modal-institucional/modal-institucional';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DetalleDocumentalConsulta } from '../../shared/detalle-documental/detalle-documental-consulta';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { Observable } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ConfirmarRecepcionTrazable, EstadoRecepcionCompra, RecepcionCompra } from '../../core/models/recepcion-compra.model';
import { RecepcionCompraService } from '../../services/recepcion-compra.service';
import { AnularDialogComponent } from '../../shared/anular-dialog.component';
import { RecepcionTrazableDialogComponent, requiereTraza } from './recepcion-trazable-dialog.component';

@Component({
  selector: 'app-confirmar-recepcion-dialog',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.message }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-icon-button type="button" [mat-dialog-close]="false" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
      <button mat-icon-button type="button" [mat-dialog-close]="true" aria-label="Confirmar" title="Confirmar" matTooltip="Confirmar"><mat-icon aria-hidden="true">check</mat-icon></button>
    </mat-dialog-actions>
  `
})
export class ConfirmarRecepcionDialogComponent {
  constructor(@Inject(MAT_DIALOG_DATA) public data: { title: string; message: string }) {}
}

@Component({
  selector: 'app-recepcion-compra-detail',
  standalone: true,
  imports: [MatButtonModule, MatDialogModule, MatIconModule, MatProgressSpinnerModule, MatTooltipModule],
  template: `
    <section class="page-shell" aria-labelledby="recepcion-detail-title">
      <header class="page-header">
        <div>
          <p class="eyebrow">Compras empresariales</p>
          <h1 id="recepcion-detail-title">Detalle de recepción</h1>
          @if (recepcion()) { <p><strong>{{ recepcion()!.numeroRecepcion }}</strong> · Orden {{ recepcion()!.numeroOrdenCompra || ('#' + recepcion()!.ordenCompraId) }}</p> }
        </div>
        <button mat-icon-button type="button" (click)="volver()" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></button>
      </header>

      @if (!puedeVer()) {
        <div class="state-panel error" role="alert"><mat-icon>lock</mat-icon><span>No tienes permiso para consultar esta recepción de compra.</span></div>
      } @else if (loading()) {
        <div class="state-panel" role="status" aria-busy="true"><mat-spinner diameter="36"></mat-spinner><span>Cargando recepción…</span></div>
      } @else if (error()) {
        <div class="state-panel error" role="alert"><mat-icon>error_outline</mat-icon><span>{{ error() }}</span>@if (reintentable()) { <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button> }</div>
      } @else if (recepcion(); as item) {
        <div class="summary-grid">
          <div><small>Estado</small><strong class="status" [attr.data-status]="item.estado">{{ estadoNombre(item.estado) }}</strong></div>
          <div><small>Recibida</small><strong>{{ item.cantidadRecibidaTotal }}</strong></div>
          <div><small>Aceptada</small><strong>{{ item.cantidadAceptadaTotal }}</strong></div>
          <div><small>Dañada</small><strong>{{ item.cantidadDanadaTotal }}</strong></div>
          <div><small>Faltante</small><strong>{{ item.cantidadFaltanteTotal }}</strong></div>
          <div><small>Sobrante</small><strong>{{ item.cantidadSobranteTotal }}</strong></div>
        </div>

        @if (item.observaciones) { <div class="note"><strong>Observaciones</strong><p>{{ item.observaciones }}</p></div> }

        <div class="table-wrap">
          <table>
            <thead><tr><th>Producto</th><th>Almacén</th><th class="numeric">Recibida</th><th class="numeric">Aceptada</th><th class="numeric">Dañada</th><th class="numeric">Faltante</th><th class="numeric">Sobrante</th></tr></thead>
            <tbody>
              @for (detalle of item.detalles; track detalle.id) {
                <tr>
                  <td><strong>{{ detalle.productoSkuSnapshot || ('#' + detalle.productoId) }}</strong><span>{{ detalle.productoNombreSnapshot || '' }}</span>
                    @if (detalle.identificadores?.length) {
                      <ul class="identificadores" aria-label="Lotes y series de la recepción">
                        @for (p of detalle.identificadores; track $index) {
                          <li>@if (p.loteId) { Lote {{ p.loteCodigo || ('#' + p.loteId) }} }
                            @if (p.serieId) { Serie {{ p.numeroSerie || ('#' + p.serieId) }} } · {{ p.cantidad }}</li>
                        }
                      </ul>
                    }
                  </td>
                  <td>#{{ detalle.almacenId }}@if (detalle.ubicacionAlmacenId) { · Ubicación #{{ detalle.ubicacionAlmacenId }} }</td>
                  <td class="numeric">{{ detalle.cantidadRecibida }}</td>
                  <td class="numeric">{{ detalle.cantidadAceptada }}</td>
                  <td class="numeric">{{ detalle.cantidadDanada }}</td>
                  <td class="numeric">{{ detalle.cantidadFaltante }}</td>
                  <td class="numeric">{{ detalle.cantidadSobrante }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (avisoTraza()) { <p role="alert" class="error">{{ avisoTraza() }}</p> }
        <div class="actions">
          @if (esBorrador(item.estado) && puedeConfirmar()) {
            <button mat-icon-button type="button" [disabled]="procesando()" (click)="confirmar()" data-testid="confirmar-recepcion" aria-label="Confirmar recepción" title="Confirmar recepción" matTooltip="Confirmar recepción"><mat-icon aria-hidden="true">check_circle</mat-icon></button>
          }
          @if (esRecibida(item.estado) && puedeAnular()) {
            <button mat-icon-button type="button" [disabled]="procesando()" (click)="anular()" data-testid="anular-recepcion" aria-label="Anular recepción" title="Anular recepción" matTooltip="Anular recepción"><mat-icon aria-hidden="true">undo</mat-icon></button>
          }
          @if (procesando()) { <mat-spinner diameter="24" aria-label="Procesando acción de recepción"></mat-spinner> }
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-shell{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1.25rem;max-width:1400px;margin:0 auto}.page-header{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem}.eyebrow{margin:0 0 .25rem;text-transform:uppercase;letter-spacing:.08em;font-size:.75rem;font-weight:700;opacity:.7}h1{margin:.1rem 0}.state-panel{min-height:120px;display:flex;align-items:center;justify-content:center;gap:.75rem;border:1px solid rgba(127,127,127,.18);border-radius:14px}.error{color:var(--mat-sys-error,#b3261e)}.summary-grid{display:grid;grid-template-columns:repeat(6,minmax(120px,1fr));gap:.75rem}.summary-grid>div{display:grid;gap:.3rem;padding:1rem;border:1px solid rgba(127,127,127,.18);border-radius:12px}.summary-grid small{opacity:.7}.summary-grid strong{font-size:1.1rem}.note{padding:1rem;border-radius:12px;background:rgba(127,127,127,.08)}.note p{margin:.4rem 0 0}.table-wrap{overflow:auto;border:1px solid rgba(127,127,127,.18);border-radius:12px}table{width:100%;border-collapse:collapse;min-width:900px}th,td{padding:.75rem;border-bottom:1px solid rgba(127,127,127,.15);text-align:left}td:first-child{display:grid;gap:.2rem}td:first-child span{opacity:.72}.numeric{text-align:right}.actions{display:flex;justify-content:flex-end;align-items:center;gap:.75rem}@media(max-width:1200px){.summary-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.summary-grid>div{min-width:0}}@media(max-width:620px){.page-header{flex-direction:column}.summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}.page-header>div,.summary-grid>div,.note{min-width:0;overflow-wrap:anywhere}.page-header,.actions,.state-panel{flex-wrap:wrap}
  `]
})
export class RecepcionCompraDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(RecepcionCompraService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly dialog = inject(MatDialog);

  private readonly destroyRef = inject(DestroyRef);
  private cerrarModal?: () => void;
  private readonly consulta = new DetalleDocumentalConsulta<RecepcionCompra>(
    this.destroyRef, id => this.service.getById(id),
    item => typeof item.numeroRecepcion === 'string' && item.numeroRecepcion.length > 0 &&
      Number.isSafeInteger(item.ordenCompraId) && item.ordenCompraId > 0 &&
      [1, 2, 3, 'Borrador', 'Recibida', 'Anulada'].includes(item.estado) &&
      [item.cantidadRecibidaTotal, item.cantidadAceptadaTotal, item.cantidadDanadaTotal,
        item.cantidadFaltanteTotal, item.cantidadSobranteTotal].every(Number.isFinite) &&
      Array.isArray(item.detalles) && item.detalles.every(linea => !!linea && Number.isSafeInteger(linea.id)),
    { invalido: 'El identificador de la recepción no es válido.',
      noDisponible: 'No se encontró la recepción de compra o no está disponible.',
      error: 'No fue posible cargar la recepción de compra.' }
  );

  readonly recepcion = this.consulta.registro;
  readonly loading = this.consulta.cargando;
  readonly procesando = this.consulta.ocupado;
  readonly error = this.consulta.error;
  readonly reintentable = this.consulta.reintentable;
  readonly puedeVer = signal(false);
  readonly puedeConfirmar = signal(false);
  readonly puedeAnular = signal(false);
  readonly avisoTraza = signal('');

  ngOnInit(): void {
    this.puedeVer.set(this.permisos.puede('Compras', 'Ver'));
    this.puedeConfirmar.set(this.permisos.puede('Compras', 'Confirmar'));
    this.puedeAnular.set(this.permisos.puede('Compras', 'Anular'));
    if (!this.puedeVer()) return;
    this.destroyRef.onDestroy(() => this.cerrarModal?.());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      // Invalidate the document before closing any dialog from the prior route.
      this.consulta.cargar(params.get('id'));
      this.avisoTraza.set('');
      this.cerrarModal?.();
      this.cerrarModal = undefined;
    });
  }

  cargar(): void {
    if (!this.puedeVer() || !this.permisos.puede('Compras', 'Ver')) return;
    this.consulta.cargar(this.route.snapshot.paramMap.get('id'));
  }

  confirmar(): void {
    const actual = this.recepcion();
    if (!actual || !this.esBorrador(actual.estado) || !this.puedeConfirmar() ||
        !this.permisos.puede('Compras', 'Confirmar')) return;
    const trazables = actual.detalles.filter(requiereTraza);
    this.avisoTraza.set('');
    if (trazables.length) {
      if (!actual.trazabilidadHabilitada) {
        this.avisoTraza.set('La selección de lotes o series no está habilitada para esta recepción.');
        return;
      }
      this.confirmarConTraza(actual, trazables);
      return;
    }
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    const ref = this.dialog.open(ConfirmarRecepcionDialogComponent, configurarModal({
      disableClose: true,
      data: {
        title: 'Confirmar recepción',
        message: 'Al confirmar, la cantidad aceptada se agregará al inventario. Esta acción quedará registrada.'
      }
    }));
    const cerrar = () => ref.close();
    this.cerrarModal = cerrar;
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((confirmado: boolean | undefined) => {
      if (this.cerrarModal === cerrar) this.cerrarModal = undefined;
      if (!confirmado || !this.consulta.vigente(version) || !this.permisos.puede('Compras', 'Confirmar')) {
        this.consulta.terminarAccion(version);
        return;
      }
      this.ejecutar(version, this.service.confirmar(actual.id), item => this.esRecibida(item.estado));
    });
  }

  private confirmarConTraza(actual: RecepcionCompra, lineas: RecepcionCompra['detalles']): void {
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    const ref = this.dialog.open<RecepcionTrazableDialogComponent, { id: number; lineas: RecepcionCompra['detalles'] },
      ConfirmarRecepcionTrazable>(RecepcionTrazableDialogComponent, configurarModal({
      disableClose: true, data: { id: actual.id, lineas }
    }));
    const cerrar = () => ref.close();
    this.cerrarModal = cerrar;
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(seleccion => {
      if (this.cerrarModal === cerrar) this.cerrarModal = undefined;
      if (!seleccion || !this.consulta.vigente(version) || !this.permisos.puede('Compras', 'Confirmar')) {
        this.consulta.terminarAccion(version);
        return;
      }
      this.ejecutar(version, this.service.confirmar(actual.id, seleccion),
        item => this.esRecibida(item.estado), true);
    });
  }

  anular(): void {
    const actual = this.recepcion();
    if (!actual || !this.esRecibida(actual.estado) || !this.puedeAnular() ||
        !this.permisos.puede('Compras', 'Anular')) return;
    const version = this.consulta.iniciarAccion();
    if (version === null) return;
    const ref = this.dialog.open(AnularDialogComponent, configurarModal({
      disableClose: true,
      data: {
        title: 'Anular recepción de compra',
        message: 'Al anular, se revertirá el ingreso al inventario. Indica el motivo obligatorio:'
      }
    }));
    const cerrar = () => ref.close();
    this.cerrarModal = cerrar;
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((motivo: string | undefined) => {
      if (this.cerrarModal === cerrar) this.cerrarModal = undefined;
      const normalizado = motivo?.trim();
      if (!normalizado || !this.consulta.vigente(version) || !this.permisos.puede('Compras', 'Anular')) {
        this.consulta.terminarAccion(version);
        return;
      }
      this.ejecutar(version, this.service.anular(actual.id, normalizado),
        item => item.estado === 3 || item.estado === 'Anulada');
    });
  }

  private ejecutar(version: number, operacion: Observable<ApiResponse<RecepcionCompra>>,
    estadoEsperado: (item: RecepcionCompra) => boolean, recargar = false): void {
    let emitida = false;
    operacion.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (!emitida) this.consulta.resultadoIncierto(version);
      this.consulta.terminarAccion(version);
    })).subscribe({
      next: respuesta => {
        emitida = true;
        if (!respuesta?.data || !estadoEsperado(respuesta.data)) this.consulta.resultadoIncierto(version);
        else if (this.consulta.vigente(version)) {
          this.consulta.aplicarAccion(version, respuesta);
          if (recargar) this.cargar();
        }
      },
      error: () => this.consulta.resultadoIncierto(version)
    });
  }

  volver(): void { void this.router.navigate(['/recepciones-compra']); }

  estadoNombre(estado: EstadoRecepcionCompra): string {
    return ({ '1': 'Borrador', '2': 'Recibida', '3': 'Anulada', Borrador: 'Borrador', Recibida: 'Recibida', Anulada: 'Anulada' } as Record<string,string>)[String(estado)] ?? String(estado);
  }
  esBorrador(estado: EstadoRecepcionCompra): boolean { return estado === 1 || estado === 'Borrador'; }
  esRecibida(estado: EstadoRecepcionCompra): boolean { return estado === 2 || estado === 'Recibida'; }
}
