import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { defaultIfEmpty, finalize, type Subscription } from 'rxjs';
import { documentoInventarioValido } from './contexto-listado-inventario';
import { TransferenciaInventario, OpcionSerieTransferencia } from '../../core/models/transferencia-inventario.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TransferenciaInventarioService } from '../../services/transferencia-inventario.service';

type RecepcionLinea = {
  recibida: number;
  faltante: number;
  danada: number;
  sobrante: number;
};

@Component({
  selector: 'app-transferencia-detail',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, MatDialogModule, CommonModule, FormsModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <div [class.app-dialog-layout]="!!editor.ref">
      @if (editor.ref) { <h2 mat-dialog-title id="transferencia-title">{{ item?.numero || 'Transferencia' }}</h2> }
      <div [class.app-dialog-layout__body]="!!editor.ref">
    <section class="page" [class.modal-page]="!!editor.ref" aria-labelledby="transferencia-title">
      <header class="header">
        <div>
          <p class="eyebrow">Inventario empresarial</p>
          @if (!editor.ref) { <h1 id="transferencia-title">{{ item?.numero || 'Transferencia' }}</h1> }
          @if (item) {
            <p>{{ item.almacenOrigenNombre || ('Almacén #' + item.almacenOrigenId) }} → {{ item.almacenDestinoNombre || ('Almacén #' + item.almacenDestinoId) }}</p>
          }
        </div>
        <div class="header-actions">
          @if (!editor.ref) { <button mat-icon-button type="button" (click)="volver()" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></button> }
          @if (item?.estado === 'Borrador' && puedeEditar) {
            <button mat-icon-button type="button" (click)="editar()" aria-label="Editar" title="Editar" matTooltip="Editar"><mat-icon aria-hidden="true">edit</mat-icon></button>
          }
        </div>
      </header>
    
      @if (loading) {
        <div class="state"><mat-spinner diameter="36"></mat-spinner><span>Cargando transferencia…</span></div>
      }
      @if (!loading && error) {
        <div class="state error" role="alert">{{ error }}<button mat-icon-button type="button" (click)="cargar()" [disabled]="busy || editor.pendiente()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
      }
    
      @if (!loading && item; as transferencia) {
        <section class="summary">
          <div><span>Estado</span><strong>{{ transferencia.estado }}</strong></div>
          <div><span>Origen</span><strong>{{ transferencia.almacenOrigenNombre || ('#' + transferencia.almacenOrigenId) }}</strong></div>
          <div><span>Destino</span><strong>{{ transferencia.almacenDestinoNombre || ('#' + transferencia.almacenDestinoId) }}</strong></div>
          <div><span>Líneas</span><strong>{{ transferencia.detalles.length }}</strong></div>
        </section>
        <section class="timeline">
          <h2>Trazabilidad</h2>
          <div class="dates">
            @if (transferencia.fechaSolicitud) {
              <span>Solicitada: {{ transferencia.fechaSolicitud | fechaRegional:'short' }}</span>
            }
            @if (transferencia.fechaAprobacion) {
              <span>Aprobada: {{ transferencia.fechaAprobacion | fechaRegional:'short' }}</span>
            }
            @if (transferencia.fechaDespacho) {
              <span>Despachada: {{ transferencia.fechaDespacho | fechaRegional:'short' }}</span>
            }
            @if (transferencia.fechaRecepcion) {
              <span>Recibida: {{ transferencia.fechaRecepcion | fechaRegional:'short' }}</span>
            }
            @if (transferencia.fechaCancelacion) {
              <span>Cancelada: {{ transferencia.fechaCancelacion | fechaRegional:'short' }}</span>
            }
          </div>
          @if (transferencia.observaciones) {
            <p><strong>Observaciones:</strong> {{ transferencia.observaciones }}</p>
          }
          @if (transferencia.motivoCancelacion) {
            <p class="error"><strong>Motivo de cancelación:</strong> {{ transferencia.motivoCancelacion }}</p>
          }
        </section>
        <section class="details">
          <h2>Detalle físico</h2>
          <div class="table-wrap app-table-shell" role="region" tabindex="0" aria-label="Detalle de transferencias">
            <table class="app-data-table">
              <thead><tr><th>Variante</th><th>SKU</th><th>Solicitada</th><th>Aprobada</th><th>Despachada</th><th>Recibida</th><th>Faltante</th><th>Dañada</th><th>Sobrante</th></tr></thead>
              <tbody>
                @for (detalle of transferencia.detalles; track detalle) {
                  <tr>
                    <td>#{{ detalle.productoVarianteId }}</td>
                    <td>{{ detalle.productoSkuSnapshot || '—' }}</td>
                    <td>{{ detalle.cantidadSolicitada }}</td>
                    <td>{{ detalle.cantidadAprobada }}</td>
                    <td>{{ detalle.cantidadDespachada }}</td>
                    <td>{{ detalle.cantidadRecibida }}</td>
                    <td>{{ detalle.cantidadFaltante }}</td>
                    <td>{{ detalle.cantidadDanada }}</td>
                    <td>{{ detalle.cantidadSobrante }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
        @if (transferencia.estado === 'EnTransito' && puedeConfirmar) {
          <section class="recepcion">
            <div class="section-heading">
              <div>
                <h2>Recepción y discrepancias</h2>
                <p>La suma de las unidades recibidas, faltantes y dañadas debe coincidir con lo despachado. Registra los sobrantes por separado.</p>
              </div>
            </div>
            <div class="table-wrap app-table-shell" role="region" tabindex="0" aria-label="Detalle de transferencias">
              <table class="app-data-table">
                <thead><tr><th>Variante</th><th>Despachada</th><th>Recibida</th><th>Faltante</th><th>Dañada</th><th>Sobrante</th><th>Control</th></tr></thead>
                <tbody>
                  @for (detalle of transferencia.detalles; track detalle) {
                    <tr>
                      <td>#{{ detalle.productoVarianteId }}</td>
                      <td>{{ detalle.cantidadDespachada }}</td>
                      <td><input class="quantity" type="number" min="0" max="2147483647" step="1" [name]="'recibida-' + detalle.id" [attr.name]="'recibida-' + detalle.id" [attr.aria-label]="'Cantidad recibida, línea ' + detalle.id" [(ngModel)]="recepcion[detalle.id].recibida" [disabled]="busy || editor.pendiente()" /></td>
                      <td><input class="quantity" type="number" min="0" max="2147483647" step="1" [name]="'faltante-' + detalle.id" [attr.name]="'faltante-' + detalle.id" [attr.aria-label]="'Cantidad faltante, línea ' + detalle.id" [(ngModel)]="recepcion[detalle.id].faltante" [disabled]="busy || editor.pendiente()" /></td>
                      <td><input class="quantity" type="number" min="0" max="2147483647" step="1" [name]="'danada-' + detalle.id" [attr.name]="'danada-' + detalle.id" [attr.aria-label]="'Cantidad dañada, línea ' + detalle.id" [(ngModel)]="recepcion[detalle.id].danada" [disabled]="busy || editor.pendiente()" /></td>
                      <td><input class="quantity" type="number" min="0" max="2147483647" step="1" [name]="'sobrante-' + detalle.id" [attr.name]="'sobrante-' + detalle.id" [attr.aria-label]="'Cantidad sobrante, línea ' + detalle.id" [(ngModel)]="recepcion[detalle.id].sobrante" [disabled]="busy || editor.pendiente()" /></td>
                      <td>
                        @if (lineaRecepcionValida(detalle.id, detalle.cantidadDespachada)) {
                          <span class="ok">Cuadra</span>
                        }
                        @if (!lineaRecepcionValida(detalle.id, detalle.cantidadDespachada)) {
                          <span class="error">Debe sumar {{ detalle.cantidadDespachada }} con cantidades enteras no negativas</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
        @if (transferencia.estado === 'Aprobada' || transferencia.estado === 'EnTransito' || transferencia.estado === 'Recibida' || transferencia.estado === 'Cancelada') {
          @for (detalle of transferencia.detalles; track detalle.id) {
            @if (detalle.controlaNumeroSerie) {
              <section class="seriales" aria-label="Unidades serializadas">
                <h3>Unidades serializadas · {{ detalle.productoSkuSnapshot || ('#' + detalle.productoVarianteId) }}</h3>
                @if (transferencia.estado === 'Aprobada' || transferencia.estado === 'EnTransito') {
                  <p>Selecciona físicamente cada unidad. {{ seleccionSeries[detalle.id]?.length || 0 }} / {{ transferencia.estado === 'Aprobada' ? detalle.cantidadAprobada : detalle.cantidadDespachada }}.</p>
                }
                @if (seriesError[detalle.id]) { <p role="alert" class="error">{{ seriesError[detalle.id] }}</p> }
                @for (opcion of opcionesSeries[detalle.id] || []; track opcion.partidaId) {
                  <label class="serie-opcion">
                    @if (transferencia.estado === 'Aprobada' || transferencia.estado === 'EnTransito') {
                      <input type="checkbox" [checked]="serieSeleccionada(detalle.id,opcion.partidaId)" (change)="cambiarSerie(detalle.id,opcion.partidaId,$event)" [disabled]="busy || editor.pendiente() || !puedeConfirmar">
                    }
                    <span>{{ opcion.serieVisible }} · partida #{{ opcion.partidaId }}</span>
                  </label>
                }
                @if (seriesCargando[detalle.id]) { <mat-spinner diameter="24"></mat-spinner> }
                @if (!seriesCargando[detalle.id] && (seriesMas[detalle.id] || seriesError[detalle.id] || !opcionesSeries[detalle.id])) {
                  <button mat-icon-button type="button" (click)="cargarSeries(detalle.id)" [disabled]="busy || editor.pendiente()" aria-label="Cargar unidades serializadas" matTooltip="Cargar unidades serializadas"><mat-icon aria-hidden="true">refresh</mat-icon></button>
                }
              </section>
            }
          }
        }
        <section class="lifecycle">
          <h2>Acciones de la transferencia</h2>
          <div class="actions">
            @if (transferencia.estado === 'Borrador' && puedeCambiarEstado) {
              <button mat-icon-button color="primary" type="button" (click)="solicitar()" [disabled]="busy || editor.pendiente()" aria-label="Solicitar" title="Solicitar" matTooltip="Solicitar"><mat-icon aria-hidden="true">assignment</mat-icon></button>
            }
            @if (transferencia.estado === 'Solicitada' && puedeAprobar) {
              <button mat-icon-button color="primary" type="button" (click)="aprobar()" [disabled]="busy || editor.pendiente()" aria-label="Aprobar" title="Aprobar" matTooltip="Aprobar"><mat-icon aria-hidden="true">check_circle</mat-icon></button>
            }
            @if (transferencia.estado === 'Aprobada' && puedeConfirmar) {
              <button mat-icon-button color="primary" type="button" (click)="despachar()" [disabled]="busy || editor.pendiente() || !despachoSeriesValido" aria-label="Despachar" title="Despachar" matTooltip="Despachar"><mat-icon aria-hidden="true">local_shipping</mat-icon></button>
            }
            @if (transferencia.estado === 'EnTransito' && puedeConfirmar) {
              <button mat-icon-button color="primary" type="button" (click)="recibir()" [disabled]="busy || editor.pendiente() || !recepcionValida" aria-label="Registrar recepción" title="Registrar recepción" matTooltip="Registrar recepción"><mat-icon aria-hidden="true">save</mat-icon></button>
            }
            @if (transferencia.estado !== 'Recibida' && transferencia.estado !== 'Cancelada' && puedeAnular) {
              <button mat-icon-button color="warn" type="button" (click)="cancelar()" [disabled]="busy || editor.pendiente()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">cancel</mat-icon></button>
            }
            @if (busy) {
              <mat-spinner diameter="24"></mat-spinner>
            }
          </div>
          @if (actionError) {
            <p class="error">{{ actionError }}</p>
          }
        </section>
      }
    </section>
    
      </div>
      @if (editor.ref) { <mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="volver()" [disabled]="busy || editor.pendiente()" aria-label="Cerrar detalle" title="Cerrar detalle" matTooltip="Cerrar detalle"><mat-icon aria-hidden="true">close</mat-icon></button></mat-dialog-actions> }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.modal-page{padding:0;min-width:0}
    .page{padding:24px;display:grid;gap:20px}.header{display:flex;justify-content:space-between;gap:16px}.header-actions,.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:12px;font-weight:700;margin:0}.header h1{margin:4px 0}.header p,.section-heading p{margin:0;color:var(--text-secondary,#667085)}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.summary div,.timeline,.details,.recepcion,.lifecycle{padding:18px;border:1px solid rgba(0,0,0,.12);border-radius:12px}.summary span{display:block;color:var(--text-secondary,#667085);font-size:12px}.summary strong{display:block;margin-top:6px}.dates{display:flex;gap:14px;flex-wrap:wrap}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid rgba(0,0,0,.08);white-space:nowrap}.seriales{border:1px solid var(--border-color,rgba(0,0,0,.12));padding:16px;border-radius:12px;min-width:0}.serie-opcion{display:flex;align-items:center;gap:12px;min-height:44px;overflow-wrap:anywhere}.serie-opcion input{width:20px;height:20px;flex:none}.quantity{width:76px;padding:8px;border:1px solid rgba(0,0,0,.2);border-radius:8px}.state{min-height:160px;display:flex;justify-content:center;align-items:center;gap:12px}.error{color:#b42318}.ok{color:#027a48;font-weight:700}@media(max-width:800px){.summary{grid-template-columns:1fr 1fr}.header{flex-direction:column}}@media(max-width:520px){.page{padding:16px}.summary{grid-template-columns:1fr}}
  `]
})
export class TransferenciaDetailComponent implements OnInit {
  readonly editor = crearEditorInstitucional('MovimientosInventario');
  readonly id: number;
  private _item: TransferenciaInventario | null = null;
  get item(): TransferenciaInventario | null { return this.editor.valido('Ver') ? this._item : null; }
  private consulta?: Subscription;
  private readonly estadosValidos = ['Borrador', 'Solicitada', 'Aprobada', 'EnTransito', 'Recibida', 'Cancelada'];
  recepcion: Record<number, RecepcionLinea> = {};
  opcionesSeries: Record<number,OpcionSerieTransferencia[]> = {};
  seleccionSeries: Record<number,number[]> = {};
  seriesError: Record<number,string> = {};
  seriesMas: Record<number,boolean> = {};
  seriesCargando: Record<number,boolean> = {};
  loading = false;
  busy = false;
  error = '';
  actionError = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly service: TransferenciaInventarioService,
    private readonly permisos: PermisosRuntimeService
  ) {
    this.id = Number((this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id'))) || 0;
  }

  ngOnInit(): void { if (!this.editor.valido('Ver') || !Number.isInteger(this.id) || this.id <= 0) { this.error = 'Registro no autorizado o inválido.'; return; } this.cargar(); }

  get puedeEditar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Editar'); }
  get puedeCambiarEstado(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'CambiarEstado'); }
  get puedeAprobar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Aprobar'); }
  get puedeConfirmar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Confirmar'); }
  get puedeAnular(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Anular'); }
  get recepcionValida(): boolean {
    const transferencia = this.item;
    return !!transferencia && transferencia.detalles.length > 0 && transferencia.detalles.every(d => this.lineaRecepcionValida(d.id, d.cantidadDespachada) &&
      (!d.controlaNumeroSerie || ((this.seleccionSeries[d.id]?.length || 0) === d.cantidadDespachada &&
        this.recepcion[d.id].recibida === d.cantidadDespachada && !this.recepcion[d.id].faltante && !this.recepcion[d.id].danada && !this.recepcion[d.id].sobrante)));
  }

  get despachoSeriesValido(): boolean {
    return !!this.item && this.item.detalles.every(d => !d.controlaNumeroSerie || (this.seleccionSeries[d.id]?.length || 0) === d.cantidadAprobada);
  }
  serieSeleccionada(detalleId:number,partidaId:number):boolean {
    return this.seleccionSeries[detalleId]?.includes(partidaId) === true;
  }
  cambiarSerie(detalleId:number,partidaId:number,event:Event):void {
    if (this.busy || !this.puedeConfirmar || !['Aprobada','EnTransito'].includes(this.item?.estado || '')) return;
    const d = this.item?.detalles.find(x => x.id === detalleId && x.controlaNumeroSerie);
    const input = event.target as HTMLInputElement;
    if (!d || !this.opcionesSeries[detalleId]?.some(x=>x.partidaId===partidaId)) return;
    const lista=this.seleccionSeries[detalleId] || [];
    const limite=this.item?.estado==='Aprobada'?d.cantidadAprobada:d.cantidadDespachada;
    if (input.checked && !lista.includes(partidaId) && lista.length >= limite) { input.checked=false; return; }
    this.seleccionSeries[detalleId]=input.checked?[...new Set([...lista,partidaId])]:lista.filter(x=>x!==partidaId);
  }
  cargarSeries(detalleId:number):void {
    const actual=this.item;
    if (!actual || !this.editor.valido('Ver') || this.seriesCargando[detalleId] || !actual.detalles.some(d=>d.id===detalleId && d.controlaNumeroSerie)) return;
    const anteriores=this.opcionesSeries[detalleId] || [];
    const cursor=anteriores.at(-1)?.partidaId || 0;
    this.seriesError[detalleId]='';this.seriesCargando[detalleId]=true;
    this.service.series(this.id,detalleId,cursor).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.editor.destroyRef),
      finalize(()=>{if(this.item===actual)this.seriesCargando[detalleId]=false;})).subscribe({
      next:r=>{
        if(this.item!==actual || !this.editor.valido('Ver'))return;
        const filas=r?.data;
        if(!r?.success || !Array.isArray(filas) || filas.some((o,i)=>!o || !Number.isSafeInteger(o.partidaId) || o.partidaId<=(i===0?cursor:filas[i-1].partidaId) || !Number.isSafeInteger(o.serieId) || typeof o.serieVisible!=='string')){
          this.seriesError[detalleId]='No se pudieron verificar las unidades.';return;
        }
        this.opcionesSeries[detalleId]=[...anteriores,...filas];this.seriesMas[detalleId]=filas.length===100;
      },
      error:()=>{if(this.item===actual)this.seriesError[detalleId]='No se pudieron consultar las unidades.';}
    });
  }
  private prepararSeries(t:TransferenciaInventario):void {
    this.opcionesSeries={};this.seleccionSeries={};this.seriesError={};this.seriesMas={};this.seriesCargando={};
    if(['Aprobada','EnTransito','Recibida','Cancelada'].includes(t.estado))
      for(const d of t.detalles.filter(x=>x.controlaNumeroSerie))this.cargarSeries(d.id);
  }

  cargar(): void {
    if (this.busy || this.editor.pendiente()) return;
    this.consulta?.unsubscribe();
    this._item = null;
    this.recepcion = {};
    this.opcionesSeries={};this.seleccionSeries={};this.seriesError={};this.seriesMas={};this.seriesCargando={};
    this.actionError = '';
    this.error = '';
    if (!this.editor.valido('Ver') || !Number.isSafeInteger(this.id) || this.id <= 0) {
      this.loading = false; this.error = 'Registro no autorizado o inválido.'; return;
    }
    this.loading = true;
    this.consulta = this.service.getById(this.id).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.loading = false)).subscribe({
      next: response => {
        if (!this.editor.valido('Ver')) return;
        if (response?.success !== true || !documentoInventarioValido(response.data, this.id, this.estadosValidos)) {
          this.error = 'No se pudo verificar la transferencia solicitada.'; return;
        }
        this._item = response.data;
        this.prepararRecepcion(response.data);
        this.prepararSeries(response.data);
      },
      error: () => { if (this.editor.valido('Ver')) this.error = 'No se pudo cargar la transferencia.'; }
    });
  }

  lineaRecepcionValida(detalleId: number, despachada: number): boolean {
    const linea = this.recepcion[detalleId];
    if (!linea) return false;
    const cantidades = [linea.recibida, linea.faltante, linea.danada, linea.sobrante];
    if (!Number.isSafeInteger(despachada) || despachada <= 0 ||
        cantidades.some(valor => !Number.isSafeInteger(valor) || valor < 0 || valor > 2147483647)) return false;
    return linea.recibida + linea.faltante + linea.danada === despachada;
  }

  async solicitar(): Promise<void> {
    if (this.busy || this.loading || this.editor.pendiente() || !(this.item?.estado === 'Borrador')) return;
    const transferencia = this.item;
    if (!transferencia) return;
    const confirmado = await this.editor.confirmar('CambiarEstado', {
      titulo: 'Solicitar transferencia',
      mensaje: '¿Solicitar esta transferencia? Después de solicitarla ya no podrá editarse como borrador.',
      tipo: 'advertencia',
      confirmarTexto: 'Solicitar'
    });
    if (!confirmado || this.item !== transferencia || transferencia.estado !== 'Borrador') return;
    this.runAction(() => this.service.solicitar(this.id), 'Solicitada', 'CambiarEstado');
  }

  async aprobar(): Promise<void> {
    if (this.busy || this.loading || this.editor.pendiente() || !(this.item?.estado === 'Solicitada')) return;
    const transferencia = this.item;
    if (!transferencia) return;
    const confirmado = await this.editor.confirmar('Aprobar', {
      titulo: 'Aprobar transferencia',
      mensaje: '¿Aprobar las cantidades solicitadas de esta transferencia?',
      tipo: 'advertencia',
      confirmarTexto: 'Aprobar'
    });
    if (!confirmado || this.item !== transferencia || transferencia.estado !== 'Solicitada') return;
    this.runAction(() => this.service.aprobar(this.id, {
      detalles: transferencia.detalles.map(d => ({ detalleId: d.id, cantidadAprobada: d.cantidadSolicitada }))
    }), 'Aprobada', 'Aprobar');
  }

  async despachar(): Promise<void> {
    if (this.busy || this.loading || this.editor.pendiente() || !(this.item?.estado === 'Aprobada') || !this.despachoSeriesValido) return;
    const transferencia = this.item;
    if (!transferencia) return;
    const confirmado = await this.editor.confirmar('Confirmar', {
      titulo: 'Despachar transferencia',
      mensaje: '¿Despachar las cantidades aprobadas? Esta acción afecta stock físico.',
      tipo: 'advertencia',
      confirmarTexto: 'Despachar'
    });
    if (!confirmado || this.item !== transferencia || transferencia.estado !== 'Aprobada' || !this.despachoSeriesValido) return;
    this.runAction(() => this.service.despachar(this.id, {
      detalles: transferencia.detalles.map(d => ({ detalleId: d.id, cantidadDespachada: d.cantidadAprobada, ...(d.controlaNumeroSerie ? {partidasSerieIds:[...(this.seleccionSeries[d.id] || [])]} : {}) }))
    }), 'EnTransito', 'Confirmar');
  }

  async recibir(): Promise<void> {
    if (this.busy || this.loading || this.editor.pendiente() || !(this.item?.estado === 'EnTransito' && this.recepcionValida)) return;
    const transferencia = this.item;
    if (!transferencia || !this.recepcionValida) return;
    const detalles = transferencia.detalles.map(d => {
      const linea = this.recepcion[d.id];
      return { detalleId: d.id, cantidadRecibida: linea.recibida, cantidadFaltante: linea.faltante,
        cantidadDanada: linea.danada, cantidadSobrante: linea.sobrante, ...(d.controlaNumeroSerie ? {partidasSerieIds:[...(this.seleccionSeries[d.id] || [])]} : {}) };
    });
    const confirmado = await this.editor.confirmar('Confirmar', {
      titulo: 'Registrar recepción',
      mensaje: '¿Registrar la recepción y sus discrepancias?',
      tipo: 'advertencia',
      confirmarTexto: 'Registrar recepción'
    });
    if (!confirmado || this.item !== transferencia || transferencia.estado !== 'EnTransito' || !this.recepcionValida) return;
    if (detalles.some(d => {
      const actual = this.recepcion[d.detalleId];
      return !actual || actual.recibida !== d.cantidadRecibida || actual.faltante !== d.cantidadFaltante ||
        actual.danada !== d.cantidadDanada || actual.sobrante !== d.cantidadSobrante || JSON.stringify(d.partidasSerieIds || [])!==JSON.stringify(this.seleccionSeries[d.detalleId] || []);
    })) {
      this.actionError = 'Las cantidades cambiaron durante la confirmación. Revísalas y confirma nuevamente.';
      return;
    }
    this.runAction(() => this.service.recibir(this.id, { detalles }), 'Recibida', 'Confirmar');
  }

  async cancelar(): Promise<void> {
    if (this.busy || this.loading || this.editor.pendiente() || !(!!this.item && !['Recibida', 'Cancelada'].includes(this.item.estado))) return;
    const transferencia = this.item;
    if (!transferencia) return;
    const motivo = await this.editor.solicitarTexto('Anular', {
      titulo: 'Cancelar transferencia',
      mensaje: 'Indica el motivo obligatorio de cancelación. Esta acción no se puede deshacer.',
      tipo: 'peligro',
      confirmarTexto: 'Cancelar transferencia',
      entrada: { etiqueta: 'Motivo de cancelación', requerida: true }
    });
    if (!motivo || this.item !== transferencia || ['Recibida', 'Cancelada'].includes(transferencia.estado)) return;
    this.runAction(() => this.service.cancelar(this.id, { motivo }), 'Cancelada', 'Anular');
  }

  async editar(): Promise<void> { if (this.busy || this.loading || this.editor.pendiente() || this.item?.estado !== 'Borrador' || !this.editor.valido('Editar')) return; if (this.editor.ref) { if (await this.editor.abrir(() => import('./transferencia-form.component').then(m => m.TransferenciaFormComponent), 'xl', 'Editar', this.id)) this.cargar(); } else {
      const actual = this.item;
      const id = this.id;
      const confirmado = await this.editor.confirmar('Editar', datosConfirmacionInstitucional(
        'editar', 'Registro seleccionado', 'Se abrirá la edición sin registrar cambios.'));
      if (!confirmado || this.busy || this.loading || this.editor.pendiente() ||
        this.id !== id || this.item !== actual || actual?.estado !== 'Borrador' || !this.editor.valido('Editar')) return;
      void this.router.navigate(['/inventario/transferencias', id, 'editar']);
    }
  }
  volver(): void { if (this.busy || this.editor.pendiente()) return; if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/inventario/transferencias']); }

  private prepararRecepcion(transferencia: TransferenciaInventario): void {
    this.recepcion = Object.fromEntries(transferencia.detalles.map(detalle => {
      const tieneRecepcion = detalle.cantidadRecibida > 0 || detalle.cantidadFaltante > 0 || detalle.cantidadDanada > 0 || detalle.cantidadSobrante > 0;
      return [detalle.id, {
        recibida: tieneRecepcion ? detalle.cantidadRecibida : detalle.cantidadDespachada,
        faltante: detalle.cantidadFaltante,
        danada: detalle.cantidadDanada,
        sobrante: detalle.cantidadSobrante
      }];
    }));
  }

  private runAction(operationFactory: () => ReturnType<TransferenciaInventarioService['solicitar']>, estado: string, permiso: string): void {
    if (this.busy || this.loading || this.editor.pendiente() || !this.item || !this.editor.valido(permiso)) return;
    this.busy = true;
    this.actionError = '';
    operationFactory().pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.busy = false)).subscribe({
      next: response => {
        if (!this.editor.valido('Ver') || !this.editor.valido(permiso)) { this.invalidarOperacion(); return; }
        if (response?.success !== true || !documentoInventarioValido(response.data, this.id, [estado])) {
          this.invalidarOperacion(); return;
        }
        this._item = response.data;
        this.prepararRecepcion(response.data);
        this.prepararSeries(response.data);
      },
      error: () => this.invalidarOperacion()
    });
  }

  private invalidarOperacion(): void {
    this._item = null;
    this.recepcion = {};
    this.error = 'No se pudo verificar el resultado de la operación. Consulta nuevamente el registro antes de continuar.';
  }
}
