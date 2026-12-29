import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CommonModule } from '@angular/common';
import { LoteExpedienteComponent } from '../inventario/lote-expediente.component';
import { SerieExpedienteComponent } from '../inventario/serie-expediente.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Component, DestroyRef, Input, OnChanges, SimpleChanges, inject, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defaultIfEmpty, forkJoin, finalize, type Subscription } from 'rxjs';
import { catalogoInventarioValido, catalogoPaginadoInventario, crearContextoListadoInventario } from '../inventario/contexto-listado-inventario';
import {
  ConfiguracionTrazabilidadVariante,
  CrearLoteInventarioRequest,
  CrearSerieInventarioRequest,
  LoteInventario,
  SerieInventario
} from '../../core/models/trazabilidad-inventario.model';
import { TrazabilidadInventarioService } from '../../services/trazabilidad-inventario.service';

@Component({
  selector: 'app-trazabilidad-variante-panel',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, MatSlideToggleModule,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule, LoteExpedienteComponent, SerieExpedienteComponent
  ],
  template: `
    <section class="trace-card" [attr.aria-busy]="loading()">
      <header class="trace-header">
        <div>
          <p class="eyebrow">ERP · Trazabilidad</p>
          <h3>Política de lote, serie y vencimiento</h3>
          <p class="subtitle">Activa únicamente las dimensiones que esta variante necesita. La operación diaria mostrará sólo los datos aplicables.</p>
        </div>
        <button mat-icon-button type="button" (click)="recargar()" [disabled]="loading() || ocupado() || !contexto.vigente()" aria-label="Actualizar" title="Actualizar" matTooltip="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </header>
    
      @if (error()) {
        <div class="feedback error" role="alert">
          <mat-icon>error_outline</mat-icon><span>{{ error() }}</span>
        </div>
      }
      @if (success()) {
        <div class="feedback success" role="status">
          <mat-icon>check_circle</mat-icon><span>{{ success() }}</span>
        </div>
      }
    
      @if (loading()) {
        <div class="loading">
          <mat-spinner diameter="32"></mat-spinner><span>Cargando trazabilidad de la variante…</span>
        </div>
      }
    
      @if (!contexto.vigente()) {
        <div class="feedback error" role="alert">El contexto de consulta ya no está disponible.</div>
      }
      @if (contexto.vigente() && !loading() && configuracion()) {
        <fieldset class="policy" [disabled]="ocupado() || !puede('Editar')">
          <legend>Política operativa</legend>
          <div class="checks">
            <mat-checkbox [(ngModel)]="controlaLote" name="controlaLote">Controlar lote</mat-checkbox>
            <mat-checkbox [(ngModel)]="controlaNumeroSerie" name="controlaNumeroSerie">Controlar número de serie</mat-checkbox>
            <mat-checkbox [(ngModel)]="controlaFechaVencimiento" name="controlaFechaVencimiento">Controlar fecha de vencimiento</mat-checkbox>
          </div>
          @if (controlaFechaVencimiento) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Días de alerta de vencimiento</mat-label>
              <input matInput type="number" min="0" max="2147483647" step="1" [(ngModel)]="diasAlertaVencimiento" name="diasAlertaVencimiento" />
              <mat-hint>Opcional. Permite anticipar lotes próximos a vencer.</mat-hint>
            </mat-form-field>
          }
          <div class="policy-actions">
            <button mat-icon-button color="primary" type="button" (click)="guardarPolitica()" [disabled]="ocupado() || !puede('Editar') || !politicaValida()" aria-label="Guardar política" title="Guardar política" matTooltip="Guardar política">@if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">save</mat-icon> }</button>
          </div>
        </fieldset>
        @if (configuracion()?.controlaLote || configuracion()?.controlaNumeroSerie) {
          <div class="trace-grid">
            @if (configuracion()?.controlaLote) {
              <section class="subcard">
                <header>
                  <div><h4>Lotes</h4><p>Captura el lote y sus fechas sólo cuando esta variante lo requiera.</p></div>
                  <span class="count">{{ lotes().length }}</span>
                </header>
                <div class="form-grid">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Código de lote</mat-label>
                    <input matInput [(ngModel)]="nuevoLoteCodigo" name="nuevoLoteCodigo" maxlength="100" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Fabricación</mat-label>
                    <input matInput type="date" [(ngModel)]="nuevoLoteFabricacion" name="nuevoLoteFabricacion" />
                  </mat-form-field>
                  @if (configuracion()?.controlaFechaVencimiento) {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Vencimiento</mat-label>
                      <input matInput type="date" [(ngModel)]="nuevoLoteVencimiento" name="nuevoLoteVencimiento" />
                    </mat-form-field>
                  }
                </div>
                <button mat-icon-button type="button" (click)="crearLote()" [disabled]="ocupado() || !puede('Crear') || !loteValido()" [attr.aria-label]="savingLote() ? 'Registrando…' : 'Registrar lote'" [title]="savingLote() ? 'Registrando…' : 'Registrar lote'" [matTooltip]="savingLote() ? 'Registrando…' : 'Registrar lote'">@if (savingLote()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">add</mat-icon> }</button>
                  @if (lotes().length === 0) {
                    <div class="empty">Aún no hay lotes registrados para esta variante.</div>
                  }
                  @if (lotes().length > 0) {
                    <div class="records">
                      @for (lote of lotes(); track lote) {
                        <article class="record">
                          <div>
                            <strong>{{ lote.codigo }}</strong>
                            <p>
                              @if (lote.fechaFabricacion) {
                                <span>Fab. {{ lote.fechaFabricacion | fechaRegional:'yyyy-MM-dd' }}</span>
                              }
                              @if (lote.fechaVencimiento) {
                                <span> · Vence {{ lote.fechaVencimiento | fechaRegional:'yyyy-MM-dd' }}</span>
                              }
                            </p>
                          </div>
                          <div class="record-actions">
                            <mat-slide-toggle class="status-toggle" [checked]="lote.activo" [disabled]="true" [aria-label]="lote.activo ? 'Activo' : 'Inactivo'" title="Estado de solo lectura"></mat-slide-toggle>
                            @if (puedeExpediente()) {
                              <button mat-icon-button type="button" (click)="abrirExpediente(lote.id)" [attr.aria-label]="expedienteId()===lote.id?'Cerrar expediente privado':'Abrir expediente privado de lote'"
                                [matTooltip]="expedienteId()===lote.id?'Cerrar expediente privado':'Abrir expediente privado de lote'" [disabled]="saving()||savingLote()||savingSerie()||descartando()"><mat-icon aria-hidden="true">{{expedienteId()===lote.id?'close':'folder_open'}}</mat-icon></button>
                            }
                          </div>
                        </article>
                        @if (expedienteId()===lote.id && puedeExpediente()) {
                          <app-lote-expediente [varianteId]="productoVarianteId" [loteId]="lote.id"></app-lote-expediente>
                        }
                      }
                    </div>
                  }
                </section>
              }
              @if (configuracion()?.controlaNumeroSerie) {
                <section class="subcard">
                  <header>
                    <div><h4>Series</h4><p>Una serie identifica una unidad individual; puede asociarse a un lote activo.</p></div>
                    <span class="count">{{ series().length }}</span>
                  </header>
                  <div class="form-grid">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Número de serie</mat-label>
                      <input matInput [(ngModel)]="nuevaSerieNumero" name="nuevaSerieNumero" maxlength="120" />
                    </mat-form-field>
                    @if (configuracion()?.controlaLote) {
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Lote</mat-label>
                        <mat-select [(ngModel)]="nuevaSerieLoteId" name="nuevaSerieLoteId">
                          <mat-option [value]="null">Sin lote</mat-option>
                          @for (lote of lotesActivos; track lote) {
                            <mat-option [value]="lote.id">{{ lote.codigo }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                    }
                  </div>
                  <button mat-icon-button type="button" (click)="crearSerie()" [disabled]="ocupado() || !puede('Crear') || !serieValida()" [attr.aria-label]="savingSerie() ? 'Registrando…' : 'Registrar serie'" [title]="savingSerie() ? 'Registrando…' : 'Registrar serie'" [matTooltip]="savingSerie() ? 'Registrando…' : 'Registrar serie'">@if (savingSerie()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">add</mat-icon> }</button>
                    @if (series().length === 0) {
                      <div class="empty">Aún no hay números de serie registrados para esta variante.</div>
                    }
                    @if (series().length > 0) {
                      <div class="records">
                        @for (serie of series(); track serie) {
                          <article class="record">
                            <div>
                              <strong>{{ serie.numeroSerie }}</strong>
                              <p>{{ loteCodigo(serie.loteInventarioId) }}</p>
                            </div>
                            <div class="record-actions">
                              <span class="status">{{ etiquetaEstado(serie.estado) }}</span>
                              @if(puedeExpedienteSerie(serie)) {
                                <button mat-icon-button type="button" (click)="abrirExpedienteSerie(serie.id)" [attr.aria-label]="expedienteSerieId()===serie.id?'Cerrar expediente privado de unidad':'Abrir expediente privado de unidad'"
                                  [matTooltip]="expedienteSerieId()===serie.id?'Cerrar expediente privado de unidad':'Abrir expediente privado de unidad'" [disabled]="saving()||savingLote()||savingSerie()||descartando()"><mat-icon aria-hidden="true">{{expedienteSerieId()===serie.id?'close':'folder_open'}}</mat-icon></button>
                              }
                            </div>
                          </article>
                          @if(expedienteSerieId()===serie.id&&puedeExpedienteSerie(serie)) {
                            <app-serie-expediente [varianteId]="productoVarianteId" [serieId]="serie.id"></app-serie-expediente>
                          }
                        }
                      </div>
                    }
                  </section>
                }
              </div>
            }
            @if (!configuracion()?.controlaLote && !configuracion()?.controlaNumeroSerie) {
              <div class="empty policy-empty">
                La variante no exige captura de lote ni serie. Activa una política sólo si el negocio necesita esa trazabilidad.
              </div>
            }
          }
        </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host{display:block;min-width:0}.trace-card{min-width:0;border:1px solid rgba(127,127,127,.24);border-radius:16px;padding:20px;background:rgba(127,127,127,.025)}.trace-header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:18px}.eyebrow{margin:0 0 4px;font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;opacity:.62}h3,h4{margin:0}.subtitle,.subcard header p,.record p{margin:5px 0 0;opacity:.7}.feedback,.loading{display:flex;align-items:center;gap:9px;padding:12px 14px;border-radius:10px;margin:10px 0}.feedback.error{background:rgba(244,67,54,.08);border:1px solid rgba(244,67,54,.25)}.feedback.success{background:rgba(76,175,80,.08);border:1px solid rgba(76,175,80,.25)}.loading{justify-content:center;min-height:110px}.policy{border:0;padding:0;margin:0}.policy legend{font-weight:700;margin-bottom:10px}.checks{display:flex;flex-wrap:wrap;gap:8px 24px;margin-bottom:14px}.policy mat-form-field{width:min(330px,100%)}.policy-actions{display:flex;justify-content:flex-end}.trace-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:20px}.subcard{min-width:0;border:1px solid rgba(127,127,127,.2);border-radius:12px;padding:16px}.subcard>header{display:flex;justify-content:space-between;gap:12px;margin-bottom:14px}.count{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;border-radius:999px;background:rgba(127,127,127,.12);font-weight:700}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.records{display:grid;gap:8px;margin-top:14px}.record{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;border-radius:9px;background:rgba(127,127,127,.07)}.record-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.record p{font-size:12px}.record>div,.trace-header>div,.subcard>header>div,.form-grid mat-form-field{min-width:0;overflow-wrap:anywhere}.policy{min-width:0}.status{font-size:12px;font-weight:700;white-space:nowrap}.status.off{opacity:.5}.empty{padding:14px;border-radius:9px;background:rgba(127,127,127,.06);opacity:.75;margin-top:14px}.policy-empty{margin-top:20px}@media(max-width:900px){.trace-grid{grid-template-columns:1fr}}@media(max-width:640px){.trace-card{padding:15px}.trace-header{flex-direction:column}.form-grid{grid-template-columns:1fr}.policy-actions button,.subcard>button{width:100%}}
  `]
})
export class TrazabilidadVariantePanelComponent implements OnChanges {
  @Input({ required: true }) productoVarianteId!: number;

  readonly contexto = crearContextoListadoInventario('MovimientosInventario');
  private readonly permisosExpediente=inject(PermisosRuntimeService);
  private readonly expedienteChild=viewChild(LoteExpedienteComponent);
  private readonly expedienteSerieChild=viewChild(SerieExpedienteComponent);
  readonly expedienteSerieId=signal<number|null>(null);
  readonly expedienteId=signal<number|null>(null);
  puedeExpediente():boolean {
    return this.puede('Ver')&&this.permisosExpediente.puede('Compras','Ver');
  }
  async abrirExpediente(id:number):Promise<void> {
    if(!this.puedeExpediente()||this.saving()||this.savingLote()||this.savingSerie()||this.descartando()||
       !this.lotes().some(l=>l.id===id))return;
    const anterior=this.expedienteId(),serieAnterior=this.expedienteSerieId();
    if(!await this.confirmarExpedienteAbierto())return;
    if(!this.puedeExpediente()||this.expedienteId()!==anterior||this.expedienteSerieId()!==serieAnterior)return;
    this.expedienteSerieId.set(null);
    this.expedienteId.set(anterior===id?null:id);
  }

  puedeExpedienteSerie(serie:SerieInventario):boolean {
    return this.puedeExpediente()&&(![4,5,7].includes(serie.estado)||this.permisosExpediente.puede('Ventas','Ver'));
  }
  private async confirmarExpedienteAbierto():Promise<boolean> {
    const lote=this.expedienteChild(),serie=this.expedienteSerieChild();
    if(lote&&!await lote.confirmarDescarte())return false;
    if(serie&&!await serie.confirmarDescarte())return false;
    return true;
  }
  async abrirExpedienteSerie(id:number):Promise<void> {
    const serie=this.series().find(s=>s.id===id);
    if(!serie||!this.puedeExpedienteSerie(serie)||this.saving()||this.savingLote()||this.savingSerie()||this.descartando())return;
    const anterior=this.expedienteSerieId(),loteAnterior=this.expedienteId();
    if(!await this.confirmarExpedienteAbierto())return;
    if(!this.puedeExpedienteSerie(serie)||this.expedienteSerieId()!==anterior||this.expedienteId()!==loteAnterior||!this.series().includes(serie))return;
    this.expedienteId.set(null);this.expedienteSerieId.set(anterior===id?null:id);
  }

  private readonly destroyRef = inject(DestroyRef);
  private consulta?: Subscription;
  private version = 0;
  readonly loading = signal(false);
  readonly saving = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly descartando = signal(false);
  readonly savingLote = signal(false);
  readonly savingSerie = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly configuracion = signal<ConfiguracionTrazabilidadVariante | null>(null);
  readonly lotes = signal<LoteInventario[]>([]);
  readonly series = signal<SerieInventario[]>([]);

  controlaLote = false;
  controlaNumeroSerie = false;
  controlaFechaVencimiento = false;
  diasAlertaVencimiento: number | null = null;
  nuevoLoteCodigo = '';
  nuevoLoteFabricacion = '';
  nuevoLoteVencimiento = '';
  nuevaSerieNumero = '';
  nuevaSerieLoteId: number | null = null;

  constructor(private readonly trazabilidadService: TrazabilidadInventarioService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['productoVarianteId']) this.cargar();
  }

  get lotesActivos(): LoteInventario[] { return this.lotes().filter(l => l.activo); }
  ocupado(): boolean { return this.expedienteId()!==null || this.descartando() || this.saving() || this.savingLote() || this.savingSerie(); }
  puede(accion: string): boolean {
    return this.contexto.vigente(accion) && this.configuracion()?.productoVarianteId === this.productoVarianteId && !this.loading();
  }

  private vigente(id: number, version: number, accion = 'Ver'): boolean {
    return this.contexto.vigente(accion) && this.productoVarianteId === id && this.version === version;
  }

  async confirmarDescarte(): Promise<boolean> {
    if(!await this.confirmarExpedienteAbierto())return false;
    const id=this.productoVarianteId,version=this.version;
    const disponible=()=>!this.saving()&&!this.savingLote()&&!this.savingSerie()&&this.vigente(id,version);
    if(!disponible()||this.descartando())return false;
    if(!this.hayBorrador())return true;
    return confirmarCambioIdentidadRuta(this.descartando,disponible,()=>JSON.stringify([id,version,this.controlaLote,
      this.controlaNumeroSerie,this.controlaFechaVencimiento,this.diasAlertaVencimiento,this.nuevoLoteCodigo,
      this.nuevoLoteFabricacion,this.nuevoLoteVencimiento,this.nuevaSerieNumero,this.nuevaSerieLoteId]),this.alerts);
  }
  private hayBorrador(): boolean {
    const actual=this.configuracion();
    return !!actual&&(this.controlaLote!==actual.controlaLote||
      this.controlaNumeroSerie!==actual.controlaNumeroSerie||this.controlaFechaVencimiento!==actual.controlaFechaVencimiento||
      (this.diasAlertaVencimiento??null)!==(actual.diasAlertaVencimiento??null))||
      !!(this.nuevoLoteCodigo||this.nuevoLoteFabricacion||this.nuevoLoteVencimiento||this.nuevaSerieNumero||this.nuevaSerieLoteId);
  }
  async recargar(): Promise<void> {
    if(this.ocupado())return;
    if(!this.hayBorrador()||await this.confirmarDescarte())this.cargar();
  }

  private fecha(value?: string | null): string | null {
    if (typeof value !== 'string' || !value) return null;
    const date = value.slice(0,10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const parsed = new Date(date + 'T00:00:00Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === date ? date : null;
  }
  private alertaValida(value?: number | null): boolean {
    return value == null || (Number.isSafeInteger(value) && value >= 0 && value <= 2147483647);
  }
  private configValida(c: ConfiguracionTrazabilidadVariante | null | undefined, id: number): c is ConfiguracionTrazabilidadVariante {
    return !!c && c.productoVarianteId === id && typeof c.controlaLote === 'boolean' &&
      typeof c.controlaNumeroSerie === 'boolean' && typeof c.controlaFechaVencimiento === 'boolean' &&
      (!c.controlaFechaVencimiento || c.controlaLote) && this.alertaValida(c.diasAlertaVencimiento) &&
      (c.controlaFechaVencimiento || c.diasAlertaVencimiento == null);
  }
  private lotePersistido(l: LoteInventario, id: number): boolean {
    return l.productoVarianteId === id && typeof l.codigo === 'string' && !!l.codigo.trim() &&
      typeof l.activo === 'boolean' && (!l.fechaFabricacion || !!this.fecha(l.fechaFabricacion)) &&
      (!l.fechaVencimiento || !!this.fecha(l.fechaVencimiento));
  }
  private seriePersistida(s: SerieInventario, id: number): boolean {
    return s.productoVarianteId === id && typeof s.numeroSerie === 'string' && !!s.numeroSerie.trim() &&
      [1,2,3,4,5].includes(s.estado) && (s.loteInventarioId == null ||
        (Number.isSafeInteger(s.loteInventarioId) && s.loteInventarioId > 0));
  }

  private invalidar(mensaje: string): void {
    this.expedienteId.set(null);
    this.expedienteSerieId.set(null);
    this.configuracion.set(null);
    this.lotes.set([]); this.series.set([]);
    this.success.set(''); this.error.set(mensaje);
    this.nuevoLoteCodigo = ''; this.nuevoLoteFabricacion = ''; this.nuevoLoteVencimiento = '';
    this.nuevaSerieNumero = ''; this.nuevaSerieLoteId = null;
  }

  private cargar(verificar?: (c: ConfiguracionTrazabilidadVariante, l: LoteInventario[], s: SerieInventario[]) => boolean, mensaje = ''): void {
    const version = ++this.version;
    this.consulta?.unsubscribe();
    this.invalidar('');
    this.loading.set(false);
    const id = this.productoVarianteId;
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647 || !this.vigente(id,version)) {
      this.error.set('No se pudo verificar la variante o su contexto.'); return;
    }
    this.loading.set(true);
    const vigente = () => this.vigente(id,version);
    this.consulta = forkJoin({
      configuracion: this.trazabilidadService.getConfiguracion(id),
      lotes: catalogoPaginadoInventario(page => this.trazabilidadService.getLotes(id,page),100,vigente),
      series: catalogoPaginadoInventario(page => this.trazabilidadService.getSeries(id,page),100,vigente)
    }).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.version === version) this.loading.set(false);
    })).subscribe({
      next: resultado => {
        if (!vigente()) return;
        if (!resultado || resultado.configuracion?.success !== true ||
            !this.configValida(resultado.configuracion.data,id) ||
            !catalogoInventarioValido(resultado.lotes,l => this.lotePersistido(l,id)) ||
            !catalogoInventarioValido(resultado.series,s => this.seriePersistida(s,id)) ||
            (verificar && !verificar(resultado.configuracion.data,resultado.lotes,resultado.series))) {
          this.invalidar('No se pudo verificar la trazabilidad persistida de la variante.'); return;
        }
        this.aplicarConfiguracion(resultado.configuracion.data);
        this.lotes.set(resultado.lotes); this.series.set(resultado.series);
        this.success.set(mensaje);
      },
      error: () => { if (vigente()) this.invalidar('No se pudo cargar la trazabilidad de la variante.'); }
    });
  }

  private politica() {
    return { controlaLote: this.controlaLote, controlaNumeroSerie: this.controlaNumeroSerie,
      controlaFechaVencimiento: this.controlaFechaVencimiento,
      diasAlertaVencimiento: this.controlaFechaVencimiento ? this.diasAlertaVencimiento : null };
  }
  private coincidePolitica(c: ConfiguracionTrazabilidadVariante, p: ReturnType<TrazabilidadVariantePanelComponent['politica']>): boolean {
    return c.controlaLote === p.controlaLote && c.controlaNumeroSerie === p.controlaNumeroSerie &&
      c.controlaFechaVencimiento === p.controlaFechaVencimiento &&
      (c.diasAlertaVencimiento ?? null) === p.diasAlertaVencimiento;
  }
  politicaValida(): boolean {
    return (!this.controlaFechaVencimiento || this.controlaLote) &&
      (!this.controlaFechaVencimiento || this.alertaValida(this.diasAlertaVencimiento));
  }
  async guardarPolitica(): Promise<void> {
    if (this.ocupado() || !this.puede('Editar') || !this.politicaValida()) return;
    const id = this.productoVarianteId, version = this.version, request = this.politica();
    const anterior = this.configuracion();
    if(anterior&&this.coincidePolitica(anterior,request))return;
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar cambios', mensaje: '¿Guardar la política de trazabilidad de esta variante?',
      detalle: 'Se actualizarán las reglas de lotes, series y vencimiento indicadas.', confirmarTexto: 'Guardar cambios'
    }).catch(() => false);
    if (aceptado !== true || !this.vigente(id,version,'Editar') || anterior !== this.configuracion() ||
        !this.puede('Editar') || !this.politicaValida() || JSON.stringify(request) !== JSON.stringify(this.politica())) {
      this.saving.set(false); return;
    }
    this.error.set(''); this.success.set('');
    this.trazabilidadService.configurar(id,request).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false))).subscribe({
      next: response => {
        if (!this.vigente(id,version,'Editar')) return;
        if (response?.success !== true || !this.configValida(response.data,id) || !this.coincidePolitica(response.data,request)) {
          this.invalidar('No se pudo verificar el guardado de la política. Actualiza antes de reintentar.'); return;
        }
        this.cargar(c => this.coincidePolitica(c,request),'Política de trazabilidad actualizada.');
      },
      error: () => { if (this.vigente(id,version)) this.invalidar('No se pudo verificar el guardado de la política. Actualiza antes de reintentar.'); }
    });
  }
  loteValido(): boolean {
    const c = this.configuracion(), codigo = this.nuevoLoteCodigo.trim();
    const fab = this.fecha(this.nuevoLoteFabricacion), vence = this.fecha(this.nuevoLoteVencimiento);
    return !!c && c.controlaLote && this.coincidePolitica(c,this.politica()) && !!codigo && codigo.length <= 100 &&
      (!this.nuevoLoteFabricacion || fab !== null) &&
      (!c.controlaFechaVencimiento || (vence !== null && (!fab || vence >= fab)));
  }
  async crearLote(): Promise<void> {
    if (this.ocupado() || !this.puede('Crear') || !this.loteValido()) return;
    const id = this.productoVarianteId, version = this.version;
    const request: CrearLoteInventarioRequest = {
      productoVarianteId: id, codigo: this.nuevoLoteCodigo.trim(),
      fechaFabricacion: this.nuevoLoteFabricacion || null,
      fechaVencimiento: this.configuracion()?.controlaFechaVencimiento ? this.nuevoLoteVencimiento : null
    };
    const coincide = (l: LoteInventario) => this.lotePersistido(l,id) && l.activo &&
      l.codigo === request.codigo.toUpperCase() && this.fecha(l.fechaFabricacion) === this.fecha(request.fechaFabricacion) &&
      this.fecha(l.fechaVencimiento) === this.fecha(request.fechaVencimiento);
    const anterior = this.configuracion();
    this.savingLote.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar creación', mensaje: '¿Registrar este lote en la variante?',
      detalle: 'Se registrará su código y las fechas indicadas, sin mover existencias.', confirmarTexto: 'Crear'
    }).catch(() => false);
    if (aceptado !== true || !this.vigente(id,version,'Crear') || anterior !== this.configuracion() ||
        !this.puede('Crear') || !this.loteValido() || request.codigo !== this.nuevoLoteCodigo.trim() ||
        request.fechaFabricacion !== (this.nuevoLoteFabricacion || null) ||
        request.fechaVencimiento !== (this.configuracion()?.controlaFechaVencimiento ? this.nuevoLoteVencimiento : null)) {
      this.savingLote.set(false); return;
    }
    this.error.set(''); this.success.set('');
    this.trazabilidadService.crearLote(request).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.savingLote.set(false))).subscribe({
      next: response => {
        if (!this.vigente(id,version,'Crear')) return;
        if (response?.success !== true || !catalogoInventarioValido([response.data],coincide)) {
          this.invalidar('No se pudo verificar el lote registrado. Actualiza antes de reintentar.'); return;
        }
        const loteId = response.data.id;
        this.cargar((_c,lotes) => lotes.some(l => l.id === loteId && coincide(l)), 'Lote registrado.');
      },
      error: () => { if (this.vigente(id,version)) this.invalidar('No se pudo verificar el lote registrado. Actualiza antes de reintentar.'); }
    });
  }
  serieValida(): boolean {
    const c = this.configuracion(), numero = this.nuevaSerieNumero.trim(), loteId = this.nuevaSerieLoteId;
    return !!c && c.controlaNumeroSerie && this.coincidePolitica(c,this.politica()) && !!numero && numero.length <= 120 &&
      (!c.controlaLote || loteId == null || this.lotesActivos.some(l => l.id === loteId));
  }
  async crearSerie(): Promise<void> {
    if (this.ocupado() || !this.puede('Crear') || !this.serieValida()) return;
    const id = this.productoVarianteId, version = this.version;
    const request: CrearSerieInventarioRequest = { productoVarianteId: id, numeroSerie: this.nuevaSerieNumero.trim(),
      loteInventarioId: this.configuracion()?.controlaLote ? this.nuevaSerieLoteId : null };
    const coincide = (s: SerieInventario) => this.seriePersistida(s,id) &&
      s.numeroSerie === request.numeroSerie.toUpperCase() && (s.loteInventarioId ?? null) === request.loteInventarioId;
    const anterior = this.configuracion();
    this.savingSerie.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar creación', mensaje: '¿Registrar esta unidad serializada?',
      detalle: 'Se registrará su número de serie y su asociación de lote, sin mover existencias.', confirmarTexto: 'Crear'
    }).catch(() => false);
    if (aceptado !== true || !this.vigente(id,version,'Crear') || anterior !== this.configuracion() ||
        !this.puede('Crear') || !this.serieValida() || request.numeroSerie !== this.nuevaSerieNumero.trim() ||
        request.loteInventarioId !== (this.configuracion()?.controlaLote ? this.nuevaSerieLoteId : null)) {
      this.savingSerie.set(false); return;
    }
    this.error.set(''); this.success.set('');
    this.trazabilidadService.crearSerie(request).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.savingSerie.set(false))).subscribe({
      next: response => {
        if (!this.vigente(id,version,'Crear')) return;
        if (response?.success !== true || !catalogoInventarioValido([response.data],coincide)) {
          this.invalidar('No se pudo verificar la serie registrada. Actualiza antes de reintentar.'); return;
        }
        const serieId = response.data.id;
        this.cargar((_c,_l,series) => series.some(s => s.id === serieId && coincide(s)), 'Serie registrada.');
      },
      error: () => { if (this.vigente(id,version)) this.invalidar('No se pudo verificar la serie registrada. Actualiza antes de reintentar.'); }
    });
  }
  etiquetaEstado(estado: number): string {
    return ({1:'Disponible',2:'Reservada',3:'En tránsito',4:'Vendida',5:'Baja'} as Record<number,string>)[estado] ?? 'No verificado';
  }
  loteCodigo(loteInventarioId?: number | null): string {
    if (!loteInventarioId) return 'Sin lote asociado';
    return 'Lote ' + (this.lotes().find(l => l.id === loteInventarioId)?.codigo ?? ('#' + loteInventarioId));
  }
  private aplicarConfiguracion(c: ConfiguracionTrazabilidadVariante): void {
    this.configuracion.set(c);
    this.controlaLote = c.controlaLote;
    this.controlaNumeroSerie = c.controlaNumeroSerie;
    this.controlaFechaVencimiento = c.controlaFechaVencimiento;
    this.diasAlertaVencimiento = c.diasAlertaVencimiento ?? null;
  }
}
