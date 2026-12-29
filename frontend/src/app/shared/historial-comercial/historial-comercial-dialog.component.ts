import {NumeroRegionalPipe} from "../localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { TenantContextoVerificado, TenantContextService } from '../../core/auth/tenant-context.service';
import { FuenteHistorialComercial, HistorialComercialService, HistorialFila, AlcanceUbicacionHistorial, ModoCategoriaHistorial, HistorialFuente,
  RegistroHistorialComercial, RUTAS_DETALLE_HISTORIAL, fuenteHistorialValida } from '../../services/historial-comercial.service';

interface DatosHistorial { registro: RegistroHistorialComercial; titulo: string; contexto: TenantContextoVerificado; abrirEvidencia?: (id:string)=>void; puedeAbrirEvidencia?: (id:string)=>boolean; }

@Component({
  selector: 'app-historial-comercial-dialog',
  standalone: true,
  imports: [NumeroRegionalPipe, MatTooltipModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatDialogModule, RouterLink],
  template: `
    <h2 mat-dialog-title>Historial comercial</h2>
    <mat-dialog-content>
      <p class="registro">{{ data.titulo }}</p>
      <p class="nota">Consulta de solo lectura. Cada fuente conserva su significado y sus permisos; los importes de documentos no se suman entre módulos.</p>
      @if (data.registro.tipo === 'cajas' || data.registro.tipo === 'activos-fijos') {
        <p class="nota">Cada fuente se consulta por separado. No suma etapas, saldos ni valores contables; las evidencias se conservan en su ámbito privado.</p>
      }
      @if (data.registro.tipo === 'categorias') {
        <p class="nota">Elige asociación actual o categoría acreditada al registrar el documento. Los históricos sin evidencia no se reclasifican.</p>
      }
      @if (data.registro.tipo === 'ubicaciones-almacen') {
        <p class="nota">Se consultan las ubicaciones persistidas en los documentos y movimientos. La ampliación a descendientes utiliza la jerarquía vigente, no una jerarquía histórica reconstruida.</p>
      }

      @if (cargandoCatalogo()) {
        <div class="estado" role="status"><mat-spinner diameter="24"></mat-spinner> Consultando fuentes disponibles…</div>
      } @else if (errorCatalogo()) {
        <p role="alert" class="error">{{ errorCatalogo() }}</p>
        <button mat-icon-button type="button" (click)="cargarCatalogo()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      } @else if (!fuentes().length) {
        <p class="estado">No tienes acceso a fuentes de historial para este registro.</p>
      } @else {
        @if (data.registro.tipo === 'ubicaciones-almacen') {
          <label class="modo-categoria">Alcance de ubicación
            <select #alcanceSelect [value]="alcanceUbicacion()" (change)="seleccionarAlcance(alcanceSelect.value)" aria-label="Alcance de ubicación">
              <option value="exacto">Ubicación exacta</option>
              <option value="descendientes" [disabled]="!puedeDescendientes()">Ubicación y descendientes</option>
            </select>
          </label>
          @if (!puedeDescendientes()) { <p class="nota">La ampliación requiere permiso de lectura del almacén.</p> }
          @if (alcanceUbicacion() === 'descendientes') {
            <p class="nota">Jerarquía vigente al consultar, no al registrar el documento. Se requiere permiso para ver el almacén.</p>
            @if (jerarquiaConsultadaUtc(); as consulta) { <p class="nota">Jerarquía consultada: {{ mostrarFecha(consulta) }} UTC.</p> }
          }
        }
        <div class="filtros">
          <label class="fuente">Fuente del historial
            <select #fuenteSelect [value]="fuente()" (change)="seleccionar(fuenteSelect.value)" aria-label="Fuente del historial">
              @for (opcion of fuentes(); track opcion.codigo) { <option [value]="opcion.codigo">{{ opcion.nombre }}</option> }
            </select>
          </label>
          <label>Desde <input #inicio type="date" [value]="desde()" (change)="filtrar(inicio.value, hasta())" aria-label="Desde"></label>
          <label>Hasta <input #fin type="date" [value]="hasta()" (change)="filtrar(desde(), fin.value)" aria-label="Hasta"></label>
          <button mat-icon-button type="button" (click)="filtrar('', '')" [disabled]="!desde() && !hasta()" aria-label="Limpiar fechas" title="Limpiar fechas" matTooltip="Limpiar fechas"><mat-icon aria-hidden="true">clear</mat-icon></button>
        </div>
        @if (data.registro.tipo === 'categorias' && fuente() !== 'existencias') {
          <label class="modo-categoria">Clasificación de categoría
            <select #modoSelect [value]="modoCategoria()" (change)="seleccionarModo(modoSelect.value)" aria-label="Clasificación de categoría">
              <option value="actual">Asociación actual</option>
              <option value="origen">Categoría al documento</option>
              <option value="no-determinable">Históricos no determinables</option>
            </select>
          </label>
          @if (modoCategoria() === 'actual') { <p class="nota">La pertenencia actual no demuestra la categoría al origen.</p> }
          @if (modoCategoria() === 'origen') { <p class="nota">Sólo documentos con evidencia de esta categoría. En conteos, también el criterio explícito persistido.</p> }
          @if (modoCategoria() === 'no-determinable') { <p class="nota">Documentos con líneas sin snapshot de productos vinculados actualmente; la categoría original no es determinable.</p> }
        }
        <p class="nota">Las fechas corresponden al registro de origen. La consulta se ordena de la más reciente a la más antigua.</p>
        @if (fuente() === 'existencias') { <p class="nota">Existencias muestra el estado actual, no un saldo histórico a la fecha del filtro.</p> }
        <section aria-label="Resultados del historial" [attr.aria-busy]="cargando()">
          @if (cargando()) {
            <div class="estado" role="status"><mat-spinner diameter="24"></mat-spinner> Consultando historial…</div>
          } @else if (error()) {
            <p role="alert" class="error">{{ error() }}</p>
            <button mat-icon-button type="button" (click)="cargarPagina(pagina())" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
          } @else if (!filas().length) {
            <p class="estado" role="status">No hay registros para esta fuente y el intervalo seleccionado.</p>
          } @else {
            <div class="encabezado-resultados"><strong>{{ nombreFuente() }}</strong><span>{{ filas().length }} en esta página</span></div>
            <ul class="historial">
              @for (fila of filas(); track fila.claveFila || fila.id) {
                <li>
                  <div class="principal">
                    <strong>{{ fila.referencia || ('#' + (fila.claveFila || fila.id)) }}</strong>
                    <span class="fecha">{{ mostrarFecha(fila.fecha, fila.fechaSoloDia) }}</span>
                    @if (fila.estado) { <span class="estado-fila">{{ mostrarEstado(fila.estado) }}</span> }
                    @if (fila.productoId) { <span class="fecha">Producto #{{ fila.productoId }}</span> }
                    @if (fila.varianteId) { <span class="fecha">Variante #{{ fila.varianteId }}</span> }
                    @if (fila.identidadOrigen) { <span class="fecha">Identidad al abrir: {{ fila.identidadOrigen }}</span> }
                    @if (fila.sucursalId) { <span class="fecha">Sucursal #{{ fila.sucursalId }}</span> }
                    @if (fila.almacenId) { <span class="fecha">Almacén #{{ fila.almacenId }}</span> }
                    @if (fila.ubicacionId) { <span class="fecha">Ubicación #{{ fila.ubicacionId }}</span> }
                    @if (fila.documentoId && fila.documentoId !== fila.id) { <span class="fecha">Documento relacionado #{{ fila.documentoId }}</span> }
                  </div>
                  <dl>
                    @if (fila.cantidad !== null && fila.cantidad !== undefined) {
                      <div><dt>{{ etiquetaCantidad() }}</dt><dd>{{ fila.cantidad | numeroRegional:'1.0-4' }}</dd></div>
                    }
                    @if (fila.reservada !== null && fila.reservada !== undefined) { <div><dt>Reservada</dt><dd>{{ fila.reservada | numeroRegional:'1.0-4' }}</dd></div> }
                    @if (fila.disponible !== null && fila.disponible !== undefined) { <div><dt>Disponible</dt><dd>{{ fila.disponible | numeroRegional:'1.0-4' }}</dd></div> }
                    @if (fila.transito !== null && fila.transito !== undefined) { <div><dt>En tránsito</dt><dd>{{ fila.transito | numeroRegional:'1.0-4' }}</dd></div> }
                    @if (fila.importe !== null && fila.importe !== undefined) {
                      <div><dt>{{ etiquetaImporte() }}</dt><dd>{{ fila.moneda || '' }} {{ fila.importe | numeroRegional:'1.2-4' }}</dd></div>
                    }
                  </dl>
                  @if (data.registro.tipo === 'activos-fijos' && fila.claveDocumento && data.abrirEvidencia && data.puedeAbrirEvidencia?.(fila.claveDocumento)) {
                    <button mat-icon-button type="button" (click)="descargarEvidencia(fila.claveDocumento)" aria-label="Descargar evidencia privada" title="Descargar evidencia privada" matTooltip="Descargar evidencia privada"><mat-icon aria-hidden="true">download</mat-icon></button>
                  }
                  @if (rutaDocumento(fila); as ruta) {
                    <a mat-icon-button [routerLink]="ruta" [attr.aria-label]="'Ver documento de origen ' + (fila.referencia || ('#' + (fila.claveFila || fila.id)))" title="Ver documento" matTooltip="Ver documento"><mat-icon aria-hidden="true">open_in_new</mat-icon></a>
                  }
                </li>
              }
            </ul>
          }
        </section>
        <nav class="paginacion" aria-label="Paginación del historial">
          <button mat-icon-button type="button" [disabled]="pagina() <= 1 || cargando() || !!error()" (click)="cargarPagina(pagina() - 1)" aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button>
          <span aria-live="polite">Página {{ pagina() }}</span>
          <button mat-icon-button type="button" [disabled]="!hayMas() || cargando() || !!error()" (click)="cargarPagina(pagina() + 1)" aria-label="Siguiente" title="Siguiente" matTooltip="Siguiente"><mat-icon aria-hidden="true">chevron_right</mat-icon></button>
        </nav>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-icon-button mat-dialog-close type="button" aria-label="Cerrar historial" title="Cerrar historial" matTooltip="Cerrar historial"><mat-icon aria-hidden="true">close</mat-icon></button></mat-dialog-actions>
  `,
  styles: [`
    :host{display:block;min-width:0}
    .registro{font-size:1.08rem;font-weight:650;overflow-wrap:anywhere;margin:0 0 6px}
    .nota,.fecha{color:var(--color-text-secondary,inherit);font-size:.88rem;line-height:1.5}
    .nota{margin:0 0 14px}
    .modo-categoria{display:flex;flex-direction:column;gap:6px;max-width:100%;margin-top:12px}.modo-categoria select{min-width:0;max-width:100%}
    .filtros{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) auto;gap:12px;align-items:end;margin:18px 0 10px}
    label{display:grid;gap:6px;font-weight:600;font-size:.87rem;min-width:0}
    select,input{font:inherit;color:inherit;background:var(--color-surface,transparent);border:1px solid var(--color-border,rgba(127,127,127,.5));border-radius:8px;padding:8px 10px;min-width:0;width:100%;box-sizing:border-box;min-height:44px}
    select:focus-visible,input:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}
    .estado{display:flex;align-items:center;gap:12px;padding:24px 0;line-height:1.5}
    .error{padding:12px 0;overflow-wrap:anywhere;color:var(--color-danger,inherit)}
    .encabezado-resultados{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:14px 0 10px;border-bottom:1px solid var(--color-border,rgba(127,127,127,.25))}
    .encabezado-resultados span{font-size:.85rem;color:var(--color-text-secondary,inherit)}
    .historial{list-style:none;margin:0;padding:0}
    .historial li{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:16px 0;border-bottom:1px solid var(--color-border,rgba(127,127,127,.25));min-width:0}
    .principal{display:flex;flex-direction:column;gap:4px;flex:1 1 180px;min-width:0;overflow-wrap:anywhere}
    .estado-fila{font-size:.9rem;font-weight:600}
    dl{display:flex;flex-wrap:wrap;gap:8px 18px;margin:0;min-width:0}
    dl div{min-width:0;overflow-wrap:anywhere}
    dt{font-size:.8rem;color:var(--color-text-secondary,inherit)}dd{font-variant-numeric:tabular-nums;font-weight:600;margin:3px 0 0}
    .paginacion{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px;font-size:.88rem}
    @media(max-width:760px){.filtros{grid-template-columns:repeat(2,minmax(0,1fr))}.fuente{grid-column:1/-1}.filtros button{grid-column:1/-1;justify-self:start}.historial li{gap:10px}.principal{flex-basis:100%}.historial a{margin-left:auto}}
    @media(max-width:400px){.filtros{grid-template-columns:minmax(0,1fr)}.paginacion{flex-wrap:wrap}.paginacion button{padding-inline:8px}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HistorialComercialDialogComponent {
  readonly data = inject<DatosHistorial>(MAT_DIALOG_DATA);
  private readonly api = inject(HistorialComercialService);
  private readonly tenant = inject(TenantContextService);
  private readonly ref = inject(MatDialogRef<HistorialComercialDialogComponent>);
  private readonly destroyRef = inject(DestroyRef);
  private solicitud?: Subscription;
  private revision = 0;

  readonly fuentes = signal<HistorialFuente[]>([]);
  readonly fuente = signal<FuenteHistorialComercial | ''>('');
  readonly modoCategoria = signal<ModoCategoriaHistorial>('actual');
  readonly alcanceUbicacion = signal<AlcanceUbicacionHistorial>('exacto');
  readonly puedeDescendientes = signal(false);
  readonly jerarquiaConsultadaUtc = signal<string | null>(null);
  readonly filas = signal<HistorialFila[]>([]);
  readonly pagina = signal(1);
  readonly hayMas = signal(false);
  readonly desde = signal('');
  readonly hasta = signal('');
  readonly cargandoCatalogo = signal(false);
  readonly cargando = signal(false);
  readonly errorCatalogo = signal('');
  readonly error = signal('');
  readonly nombreFuente = computed(() => this.fuentes().find(f => f.codigo === this.fuente())?.nombre ?? '');
  readonly etiquetaCantidad = computed(() => this.fuente() === 'existencias' ? 'Física' :
    this.fuente() === 'evaluaciones-proveedor' ? 'Cantidad aceptada' : 'Cantidad');
  readonly etiquetaImporte = computed(() => {
    switch (this.fuente()) {
      case 'sesiones-caja': return 'Fondo de apertura (moneda no acreditada)';
      case 'movimientos-caja': return 'Monto del movimiento (moneda no acreditada)';
      case 'eventos-activo': case 'mantenimiento-activo': return 'Costo del evento';
      case 'eventos-contables-activo': return 'Importe del evento contable';
      case 'cuentas-por-pagar': return 'Monto original';
      case 'credito-cliente': return 'Límite de crédito';
      case 'aplicaciones-proveedor': case 'pagos-factura': return 'Importe aplicado';
      case 'notas-credito-proveedor': case 'notas-credito-cliente': return 'Importe acreditado';
      default: return 'Total del documento';
    }
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelar());
    effect(() => {
      if (this.tenant.contextoVerificado() !== this.data.contexto) {
        this.cancelar();
        this.filas.set([]); this.fuentes.set([]);
        this.ref.close();
      }
    });
    this.cargarCatalogo();
  }

  private cancelar(): number {
    this.solicitud?.unsubscribe();
    this.solicitud = undefined;
    return ++this.revision;
  }
  private vigente(revision: number): boolean {
    return revision === this.revision && !this.destroyRef.destroyed && this.tenant.contextoVerificado() === this.data.contexto;
  }

  cargarCatalogo(): void {
    const revision = this.cancelar();
    this.fuentes.set([]); this.fuente.set(''); this.filas.set([]); this.hayMas.set(false);
    this.puedeDescendientes.set(false); this.alcanceUbicacion.set('exacto'); this.jerarquiaConsultadaUtc.set(null);
    this.errorCatalogo.set(''); this.error.set(''); this.cargando.set(false);
    if (!this.vigente(revision)) return;
    this.cargandoCatalogo.set(true);
    const fallo = () => {
      if (!this.vigente(revision)) return;
      this.cargandoCatalogo.set(false);
      this.errorCatalogo.set('No se pudieron consultar las fuentes de historial.');
    };
    this.solicitud = this.api.catalogo(this.data.registro, this.data.contexto.empresaId).subscribe({
      next: res => {
        if (!this.vigente(revision)) return;
        if (!res.success || !Array.isArray(res.data?.fuentes)) { fallo(); return; }
        const fuentes = res.data.fuentes.filter(f => fuenteHistorialValida(f.codigo));
        this.fuentes.set(fuentes); this.puedeDescendientes.set(res.data.puedeDescendientes === true); this.cargandoCatalogo.set(false);
        if (fuentes.length) this.seleccionar(fuentes[0].codigo);
      },
      error: fallo
    });
  }

  seleccionar(value: string): void {
    if (!fuenteHistorialValida(value) || !this.fuentes().some(f => f.codigo === value)) return;
    this.fuente.set(value);
    if (value === 'existencias') this.modoCategoria.set('actual');
    this.cargarPagina(1);
  }
  seleccionarAlcance(value: string): void {
    if (this.data.registro.tipo !== 'ubicaciones-almacen' || (value !== 'exacto' && value !== 'descendientes') ||
        (value === 'descendientes' && !this.puedeDescendientes())) return;
    this.alcanceUbicacion.set(value);
    this.cargarPagina(1);
  }
  seleccionarModo(value: string): void {
    if (this.data.registro.tipo !== 'categorias' || this.fuente() === 'existencias' ||
        (value !== 'actual' && value !== 'origen' && value !== 'no-determinable')) return;
    this.modoCategoria.set(value);
    this.cargarPagina(1);
  }
  filtrar(desde: string, hasta: string): void {
    this.desde.set(desde); this.hasta.set(hasta);
    this.cargarPagina(1);
  }
  cargarPagina(pagina: number): void {
    const revision = this.cancelar();
    this.filas.set([]); this.hayMas.set(false); this.error.set(''); this.cargando.set(false); this.jerarquiaConsultadaUtc.set(null);
    const fuente = this.fuente();
    if (!fuente || !this.vigente(revision)) return;
    this.pagina.set(pagina);
    if (this.desde() && this.hasta() && this.desde() > this.hasta()) {
      this.error.set('La fecha inicial no puede ser posterior a la final.');
      return;
    }
    this.cargando.set(true);
    const fallo = () => {
      if (!this.vigente(revision)) return;
      this.cargando.set(false); this.error.set('No se pudo consultar el historial de esta fuente. Verifica tus permisos o vuelve a intentarlo.');
    };
    try {
      this.solicitud = this.api.consultar(this.data.registro, this.data.contexto.empresaId, fuente, pagina, this.desde(), this.hasta(), 20, this.modoCategoria(), this.alcanceUbicacion()).subscribe({
        next: res => {
          if (!this.vigente(revision)) return;
          if (!res.success || !Array.isArray(res.data?.items) || res.data.pagina !== pagina || (this.modoCategoria() !== 'actual' && res.data.modoCategoria !== this.modoCategoria()) ||
              (this.alcanceUbicacion() !== 'exacto' && (res.data.alcanceUbicacion !== 'descendientes' || !res.data.jerarquiaConsultadaUtc))) { fallo(); return; }
          this.filas.set(res.data.items); this.hayMas.set(res.data.hayMas); this.jerarquiaConsultadaUtc.set(res.data.jerarquiaConsultadaUtc ?? null); this.cargando.set(false);
        },
        error: fallo
      });
    } catch { fallo(); }
  }
  mostrarFecha(fecha: string, soloDia = false): string {
    return /^\d{4}-\d{2}-\d{2}/.test(fecha) ? (soloDia ? fecha.slice(0,10) : fecha.slice(0, 16).replace('T', ' ')) : 'Fecha no disponible';
  }
  mostrarEstado(estado: string): string { return estado.replace(/([a-záéíóúñ])([A-Z])/g, '$1 $2'); }
  descargarEvidencia(clave:string):void {
    if(this.data.registro.tipo==='activos-fijos' && /^[a-f0-9]{32}$/.test(clave) && this.tenant.contextoVerificado()===this.data.contexto &&
       this.data.puedeAbrirEvidencia?.(clave)) this.data.abrirEvidencia?.(clave);
  }
  rutaDocumento(fila: HistorialFila): (string | number)[] | null {
    const fuente = this.fuente();
    const ruta = fuente ? RUTAS_DETALLE_HISTORIAL[fuente] : '';
    const id = fila.documentoId ?? fila.id;
    if (!ruta || !Number.isSafeInteger(id) || id <= 0) return null;
    if (fuente === 'preparaciones') return ['/pedidos-venta', id, 'preparacion'];
    return ['/' + ruta, id];
  }
}
