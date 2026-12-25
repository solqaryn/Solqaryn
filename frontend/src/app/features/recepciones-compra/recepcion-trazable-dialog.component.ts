import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ConfirmarRecepcionTrazable, RecepcionCompraDetalle, RecepcionIdentificador } from '../../core/models/recepcion-compra.model';
import { RecepcionCompraService } from '../../services/recepcion-compra.service';

type Fila = { key: number; detalleId: number; codigo: string; cantidad: number; seleccion?: RecepcionIdentificador;
  buscando: boolean; error?: string };

export function requiereTraza(linea: RecepcionCompraDetalle): boolean {
  return linea.cantidadAceptada > 0 && !!(linea.controlaLote || linea.controlaNumeroSerie || linea.controlaFechaVencimiento);
}

function idValido(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

export function validarPartidas(lineas: readonly RecepcionCompraDetalle[], filas: readonly Fila[]): ConfirmarRecepcionTrazable | null {
  const series = new Set<number>();
  const detalles: ConfirmarRecepcionTrazable['detalles'] = [];
  for (const linea of lineas) {
    const cantidad = linea.cantidadAceptada;
    if (!idValido(cantidad) || (!linea.controlaLote && !linea.controlaNumeroSerie)) return null;
    const asignadas = filas.filter(f => f.detalleId === linea.id);
    if (asignadas.length === 0 || asignadas.length > 5000) return null;
    const lotes = new Set<number>();
    const partidas: ConfirmarRecepcionTrazable['detalles'][number]['partidas'] = [];
    for (const f of asignadas) {
      if (f.buscando || !f.seleccion || !idValido(f.cantidad)) return null;
      const { loteId, serieId } = f.seleccion;
      if ((linea.controlaLote ? !idValido(loteId) : loteId !== null) ||
          (linea.controlaNumeroSerie ? !idValido(serieId) : serieId !== null)) return null;
      if (serieId !== null) {
        if (series.has(serieId) || f.cantidad !== 1) return null;
        series.add(serieId);
      } else if (loteId !== null) {
        if (lotes.has(loteId)) return null;
        lotes.add(loteId);
      }
      partidas.push({ loteId, serieId, cantidad: f.cantidad });
    }
    if (partidas.reduce((acum, p) => acum + p.cantidad, 0) !== cantidad) return null;
    detalles.push({ recepcionCompraDetalleId: linea.id, partidas });
  }
  return detalles.length > 0 ? { detalles } : null;
}

@Component({
  selector: 'app-recepcion-trazable-dialog',
  standalone: true,
  imports: [MatIconModule, MatTooltipModule, MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Confirmar recepción con trazabilidad</h2>
    <mat-dialog-content>
      <p>Busca el código exacto de cada lote o número de serie. Asigna todas las unidades aceptadas antes de confirmar.</p>
      @for (linea of data.lineas; track linea.id) {
        <fieldset>
          <legend>{{ linea.productoSkuSnapshot || linea.productoNombreSnapshot || ('Producto #' + linea.productoId) }}</legend>
          <p>Almacén #{{ linea.almacenId }}@if (linea.ubicacionAlmacenId) { · Ubicación #{{ linea.ubicacionAlmacenId }} } · Aceptadas: {{ linea.cantidadAceptada }}</p>
          @for (fila of filas(); track fila.key) {
            @if (fila.detalleId === linea.id) {
              <div class="fila">
                <label [for]="'codigo-tra-' + fila.key">{{ linea.controlaNumeroSerie ? 'Número de serie' : 'Código de lote' }}</label>
                <input [id]="'codigo-tra-' + fila.key" type="text" maxlength="120" [value]="fila.codigo"
                  (input)="cambiarCodigo(fila.key, $event)" (keydown.enter)="$event.preventDefault(); buscar(linea, fila)">
                <button mat-icon-button type="button" [disabled]="fila.buscando || !fila.codigo.trim()" (click)="buscar(linea, fila)" aria-label="Buscar" title="Buscar" matTooltip="Buscar"><mat-icon aria-hidden="true">search</mat-icon></button>
                @if (fila.seleccion; as p) {
                  <p role="status" class="identidad">{{ p.numeroSerie || p.loteCodigo }}@if (p.numeroSerie && p.loteCodigo) { · Lote {{ p.loteCodigo }} }</p>
                }
                @if (fila.error) { <p role="alert" class="error">{{ fila.error }}</p> }
                @if (!linea.controlaNumeroSerie) {
                  <label [for]="'cantidad-tra-' + fila.key">Cantidad del lote</label>
                  <input [id]="'cantidad-tra-' + fila.key" type="number" min="1" step="1" [max]="linea.cantidadAceptada"
                    [disabled]="fila.buscando" [value]="fila.cantidad" (input)="cambiarCantidad(fila.key, $event)">
                }
                <button mat-icon-button type="button" (click)="quitar(linea.id, fila.key)" [disabled]="contar(linea.id) < 2" aria-label="Quitar partida" title="Quitar partida" matTooltip="Quitar partida"><mat-icon aria-hidden="true">remove</mat-icon></button>
              </div>
            }
          }
          <button mat-icon-button type="button" (click)="agregar(linea)"
            [disabled]="contar(linea.id) >= linea.cantidadAceptada || contar(linea.id) >= 5000" [attr.aria-label]="linea.controlaNumeroSerie ? 'Agregar serie' : 'Agregar lote'" [title]="linea.controlaNumeroSerie ? 'Agregar serie' : 'Agregar lote'" [matTooltip]="linea.controlaNumeroSerie ? 'Agregar serie' : 'Agregar lote'"><mat-icon aria-hidden="true">add</mat-icon></button>
        </fieldset>
      }
      @if (!solicitud()) { <p role="status">La selección debe cubrir la cantidad aceptada sin duplicar lotes o series.</p> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-icon-button type="button" mat-dialog-close aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
      <button mat-icon-button type="button" [disabled]="!solicitud()" (click)="confirmar()" aria-label="Confirmar" title="Confirmar" matTooltip="Confirmar"><mat-icon aria-hidden="true">check</mat-icon></button>
    </mat-dialog-actions>
  `,
  styles: [`
    fieldset{min-inline-size:0;margin:1rem 0;padding:1rem;border:1px solid var(--mat-sys-outline-variant);border-radius:.75rem}
    .fila{display:grid;grid-template-columns:minmax(0,1fr);gap:.4rem;margin:.65rem 0;border-block-end:1px solid var(--mat-sys-outline-variant);padding-block-end:.65rem}
    input{min-width:0;width:100%;box-sizing:border-box;min-height:44px;border:1px solid var(--mat-sys-outline);border-radius:.4rem;padding:.5rem;color:var(--mat-sys-on-surface);background:var(--mat-sys-surface)}
    button{justify-self:start;min-height:44px}.error{color:var(--mat-sys-error)}legend,.identidad{overflow-wrap:anywhere}
  `]
})
export class RecepcionTrazableDialogComponent {
  readonly data = inject<{ id: number; lineas: RecepcionCompraDetalle[] }>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<RecepcionTrazableDialogComponent, ConfirmarRecepcionTrazable>>(MatDialogRef);
  private readonly service = inject(RecepcionCompraService);
  private readonly destroy = inject(DestroyRef);
  private indice = 0;
  readonly filas = signal<Fila[]>(this.data.lineas.map(l => this.nueva(l)));
  readonly solicitud = computed(() => validarPartidas(this.data.lineas, this.filas()));

  private nueva(l: RecepcionCompraDetalle): Fila {
    return { key: ++this.indice, detalleId: l.id, codigo: '',
      cantidad: l.controlaNumeroSerie ? 1 : l.cantidadAceptada, buscando: false };
  }

  contar(detalle: number): number { return this.filas().filter(f => f.detalleId === detalle).length; }
  agregar(linea: RecepcionCompraDetalle): void {
    if (this.contar(linea.id) < Math.min(5000, linea.cantidadAceptada)) this.filas.update(fs => [...fs, this.nueva(linea)]);
  }
  quitar(detalle: number, key: number): void {
    if (this.contar(detalle) > 1) this.filas.update(fs => fs.filter(f => f.key !== key));
  }
  cambiarCodigo(key: number, e: Event): void {
    const codigo = (e.target as HTMLInputElement).value;
    this.cambiar(key, f => ({ ...f, codigo, seleccion: undefined, error: undefined, buscando: false }));
  }
  cambiarCantidad(key: number, e: Event): void {
    const cantidad = (e.target as HTMLInputElement).valueAsNumber;
    this.cambiar(key, f => ({ ...f, cantidad }));
  }
  private cambiar(key: number, actualiza: (fila: Fila) => Fila): void {
    this.filas.update(fs => fs.map(f => f.key === key ? actualiza(f) : f));
  }
  buscar(l: RecepcionCompraDetalle, fila: Fila): void {
    const actual = this.filas().find(f => f.key === fila.key);
    const codigo = actual?.codigo.trim();
    if (!actual || !codigo || actual.buscando || actual.detalleId !== l.id) return;
    // Object identity distinguishes successive requests even when the same text is entered again.
    const pendiente: Fila = { ...actual, buscando: true, seleccion: undefined, error: undefined };
    this.cambiar(fila.key, () => pendiente);
    const aplicar = (valores: Partial<Fila>): void => {
      if (this.filas().some(f => f === pendiente)) this.cambiar(fila.key, f =>
        f === pendiente ? { ...f, ...valores, buscando: false } : f);
    };
    this.service.buscarIdentificador(this.data.id, l.id, l.controlaNumeroSerie ? 'serie' : 'lote', codigo)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => aplicar({ error: 'No se obtuvo una respuesta para el identificador.' })))
      .subscribe({
        next: r => {
          if (!r?.success || !r.data) aplicar({ error: 'El identificador no está disponible para este detalle.' });
          else aplicar({ seleccion: r.data });
        },
        error: e => aplicar({ error: e?.status === 404 ? 'El identificador no está disponible para este detalle.' :
          'No se pudo verificar el identificador. Intenta de nuevo.' })
      });
  }
  confirmar(): void { const solicitud = this.solicitud(); if (solicitud) this.dialog.close(solicitud); }
}
