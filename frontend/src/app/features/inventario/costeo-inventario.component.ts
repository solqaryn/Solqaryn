import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { describirMetodoCosteo, presentarMotivoCosteo } from './costeo-presentacion';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { crearContextoListadoInventario, catalogoInventarioValido } from './contexto-listado-inventario';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defaultIfEmpty, finalize, forkJoin, map, switchMap, type Subscription } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CosteoInventarioService } from '../../services/costeo-inventario.service';
import {
  MetodoCosteoInventario,
  MetodoCosteoInventarioOption,
  PoliticaCosteoInventario,
  PoliticaCosteoInventarioQuery
} from './costeo-inventario.model';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-costeo-inventario',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, ConsultaRegistroDirective,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule
  ],
  template: `
    <section class="page" aria-labelledby="costeo-title">
      <header class="header">
        <div>
          
          <h1 id="costeo-title" class="page-title">Política de costeo</h1>
          <p class="page-subtitle">Consulta el método utilizado para valorar las existencias, revisa su vigencia y registra cambios autorizados en la política de costeo.</p>
        </div>
        <button mat-icon-button type="button" (click)="recargar()" [disabled]="loading || saving || !contextoVigente" aria-label="Actualizar" title="Actualizar" matTooltip="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </header>
    
      @if (!contextoVigente) {
        <div class="state error" role="alert">El contexto empresarial cambió. Vuelve a abrir la política de costeo desde el menú autorizado.</div>
      } @else {
      @if (loading && !vigente) {
        <div class="state" aria-live="polite">
          <mat-spinner diameter="36"></mat-spinner><span>Cargando política de costeo…</span>
        </div>
      }
    
      @if (error) {
        <div class="state error" role="alert">
          <mat-icon>error_outline</mat-icon><span>{{ error }}</span>
          <button mat-icon-button type="button" (click)="recargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      }
    
      @if (politicaCargada) {
        <div class="summary-grid">
          @if (vigente) {
          <mat-card>
            <mat-card-header><mat-card-title>Política vigente</mat-card-title></mat-card-header>
            <mat-card-content>
              <div class="current-method"><mat-icon aria-hidden="true">calculate</mat-icon><strong>{{ vigente.metodoNombre }}</strong></div>
              @if (descripcionMetodo(vigente.metodo); as descripcion) {
                <p class="method-description">{{ descripcion }}</p>
              }
              <dl>
                <div><dt>Vigente desde</dt><dd>{{ vigente.vigenteDesdeUtc | fechaRegional:'dd/MM/yyyy HH:mm' }}</dd></div>
                <div><dt>Motivo</dt><dd>{{ motivoVisible(vigente.motivo, vigente.metodo) }}</dd></div>
                <div><dt>Última actualización</dt><dd>{{ vigente.fechaActualizacion | fechaRegional:'dd/MM/yyyy HH:mm' }}</dd></div>
              </dl>
            </mat-card-content>
          </mat-card>
          } @else {
            <mat-card><mat-card-header><mat-card-title>Sin política propia</mat-card-title></mat-card-header>
              <mat-card-content><p>Esta empresa aún no tiene una política de costeo. Un usuario autorizado debe establecerla; no se adoptan políticas históricas globales.</p></mat-card-content>
            </mat-card>
          }
          @if (puedeEditar) {
            <mat-card>
              <mat-card-header><mat-card-title>{{ vigente ? 'Cambiar política' : 'Establecer política inicial' }}</mat-card-title></mat-card-header>
              <mat-card-content>
                <form class="change-form" (ngSubmit)="cambiarPolitica()">
                  <mat-form-field appearance="outline">
                    <mat-label>Método</mat-label>
                    <mat-select name="metodo" [(ngModel)]="metodoSeleccionado" required>
                      @for (metodo of metodos; track metodo.id) {
                        <mat-option [value]="metodo.id">{{ metodo.nombre }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  @if (metodoSeleccionado !== vigente?.metodo) {
                    @if (descripcionMetodo(metodoSeleccionado); as descripcionSeleccionada) {
                      <p class="method-description" aria-live="polite">{{ descripcionSeleccionada }}</p>
                    }
                  }
                  <p class="policy-note">El cambio crea una nueva versión de la política; no modifica las políticas anteriores ni recalcula costos ya registrados.</p>
                  <mat-form-field appearance="outline">
                    <mat-label>Motivo del cambio</mat-label>
                    <textarea matInput name="motivo" [(ngModel)]="motivo" minlength="3" maxlength="500" rows="3" required></textarea>
                    <mat-hint align="end">{{ motivo.length }}/500</mat-hint>
                  </mat-form-field>
                  @if (changeError) {
                    <p class="inline-error" role="alert">{{ changeError }}</p>
                  }
                  @if (changeSuccess) {
                    <p class="inline-success" role="status">{{ changeSuccess }}</p>
                  }
                  <button mat-icon-button color="primary" type="submit" [disabled]="saving || !cambioValido" [attr.aria-label]="saving ? 'Guardando…' : 'Aplicar política'" [title]="saving ? 'Guardando…' : 'Aplicar política'" [matTooltip]="saving ? 'Guardando…' : 'Aplicar política'">@if (saving) {
                      <mat-spinner diameter="18"></mat-spinner>
                    }
                    @if (!saving) {
                      <mat-icon>published_with_changes</mat-icon>
                    }</button>
                </form>
              </mat-card-content>
            </mat-card>
          }
        </div>
      }
    
      @if (vigente) {
      <mat-card>
        <mat-card-header><mat-card-title>Historial de políticas</mat-card-title></mat-card-header>
        <mat-card-content>
          <form class="filters app-table-filters" (ngSubmit)="aplicarFiltros()" aria-label="Filtros del historial de costeo">
            <mat-form-field appearance="outline">
              <mat-label>Método</mat-label>
              <mat-select name="filtroMetodo" [(ngModel)]="filtroMetodo">
                <mat-option [value]="null">Todos</mat-option>
                @for (metodo of metodos; track metodo.id) {
                  <mat-option [value]="metodo.id">{{ metodo.nombre }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Vigencia</mat-label>
              <mat-select name="filtroVigente" [(ngModel)]="filtroVigente">
                <mat-option [value]="null">Todas</mat-option>
                <mat-option [value]="true">Vigente</mat-option>
                <mat-option [value]="false">Históricas</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Desde</mat-label>
              <input matInput type="datetime-local" name="desdeUtc" [(ngModel)]="desdeUtc" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Hasta</mat-label>
              <input matInput type="datetime-local" name="hastaUtc" [(ngModel)]="hastaUtc" />
            </mat-form-field>
            <div class="filter-actions">
              <button mat-icon-button color="primary" type="submit" aria-label="Filtrar" title="Filtrar" matTooltip="Filtrar"><mat-icon aria-hidden="true">filter_list</mat-icon></button>
              <button mat-icon-button type="button" (click)="limpiarFiltros()" aria-label="Limpiar" title="Limpiar" matTooltip="Limpiar"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
            </div>
          </form>
    
          @if (filterError) {
            <p class="inline-error" role="alert">{{ filterError }}</p>
          }
          @if (historyLoading) {
            <div class="state compact" aria-live="polite"><mat-spinner diameter="28"></mat-spinner><span>Cargando historial…</span></div>
          }
          @if (!historyLoading && historyError) {
            <div class="state compact error" role="alert"><mat-icon>error_outline</mat-icon><span>{{ historyError }}</span><button mat-icon-button type="button" (click)="cargarHistorial()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
          }
          @if (!historyLoading && !historyError && historial.length === 0) {
            <div class="state compact empty"><mat-icon>history</mat-icon><span>No hay políticas para los filtros seleccionados.</span></div>
          }
    
          @if (!historyLoading && !historyError && historial.length) {
            <div class="table-wrap app-table-shell" role="region" aria-label="Historial de políticas de costeo" tabindex="0">
              <table class="app-data-table">
                <thead><tr><th>Método</th><th>Desde</th><th>Hasta</th><th>Estado</th><th>Motivo</th><th class="actions">Acciones</th></tr></thead>
                <tbody>
                  @for (politica of historial; track politica.id) {
                    <tr>
                      <td><strong>{{ politica.metodoNombre }}</strong></td>
                      <td>{{ politica.vigenteDesdeUtc | fechaRegional:'dd/MM/yyyy HH:mm' }}</td>
                      <td>{{ politica.vigenteHastaUtc ? (politica.vigenteHastaUtc | fechaRegional:'dd/MM/yyyy HH:mm') : '—' }}</td>
                      <td><span class="badge" [class.active]="politica.estaVigente">{{ politica.estaVigente ? 'Vigente' : 'Histórica' }}</span></td>
                      <td>{{ motivoVisible(politica.motivo, politica.metodo) }}</td><td class="actions"><button class="action-view" mat-icon-button type="button" title="Ver detalle" [attr.aria-label]="'Ver política de costeo ' + politica.id" [appConsultaRegistro]="{ titulo: 'Política de costeo: ' + politica.metodoNombre, campos: { 'Método': politica.metodoNombre, 'Vigente desde': politica.vigenteDesdeUtc, 'Vigente hasta': politica.vigenteHastaUtc, 'Estado': politica.estaVigente ? 'Vigente' : 'Histórica', 'Motivo': motivoVisible(politica.motivo, politica.metodo), 'Fecha de creación': politica.fechaCreacion, 'Fecha de actualización': politica.fechaActualizacion } }"><mat-icon>visibility</mat-icon></button></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @if (totalCount > 0) {
            <mat-paginator aria-label="Paginación del historial de costeo" [length]="totalCount" [pageIndex]="page - 1" [pageSize]="pageSize" [pageSizeOptions]="[10,20,50,100]" (page)="cambiarPagina($event)"></mat-paginator>
          }
        </mat-card-content>
      </mat-card>
      }
      }
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display:block; min-width:0; }
    .page { display:grid; grid-template-columns:minmax(0,1fr); gap:20px; min-width:0; }
    .header { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; }
    .header > div { min-width:0; }
    .header h1 { margin:0; }
    .header p { margin:6px 0 0; max-width:70ch; color:var(--color-text-muted); }
    .summary-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr)); gap:20px; min-width:0; }
    mat-card { min-width:0; background:var(--color-surface); color:var(--color-text); border:1px solid var(--color-border); border-radius:var(--radius); box-shadow:var(--shadow-card); }
    mat-card-title { color:var(--color-heading); }
    mat-card-content { min-width:0; }
    .current-method { display:flex; align-items:center; gap:10px; font-size:1.2rem; margin:16px 0 8px; overflow-wrap:anywhere; }
    .current-method mat-icon { flex:none; color:var(--color-primary); }
    .method-description { margin:0 0 16px; color:var(--color-text-muted); line-height:1.5; max-width:65ch; }
    dl { display:grid; gap:10px; margin:0; }
    dl div { display:grid; grid-template-columns:minmax(100px,145px) minmax(0,1fr); gap:12px; }
    dt { font-weight:600; color:var(--color-text-muted); }
    dd { margin:0; min-width:0; overflow-wrap:anywhere; white-space:pre-wrap; }
    .policy-note { margin:0; color:var(--color-text-muted); line-height:1.5; overflow-wrap:anywhere; }
    .change-form { display:grid; grid-template-columns:minmax(0,1fr); gap:10px; margin-top:16px; }
    .change-form button { justify-self:start; }
    .change-form mat-spinner { display:inline-block; margin-right:8px; }
    .filters { margin-top:16px; }
    .state { min-height:120px; display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:12px; border:1px dashed var(--color-border); border-radius:var(--radius); padding:16px; text-align:center; overflow-wrap:anywhere; }
    .state.compact { min-height:100px; margin-top:10px; }
    .state.error,.inline-error { color:var(--color-danger); }
    .state.empty { color:var(--color-text-muted); }
    .inline-success { color:var(--color-success); }
    .table-wrap { min-width:0; max-width:100%; overflow-x:auto; border:1px solid var(--color-border); border-radius:var(--radius); margin-top:8px; }
    table { min-width:820px; }
    th,td { vertical-align:middle; }
    td:nth-child(5) { min-width:180px; max-width:360px; overflow-wrap:anywhere; white-space:pre-wrap; }
    .badge { display:inline-flex; border-radius:999px; padding:4px 9px; background:var(--color-bg); color:var(--color-text); font-size:.78rem; font-weight:600; }
    .badge.active { background:color-mix(in srgb,var(--color-success) 12%,var(--color-surface)); color:var(--color-text); }
    mat-paginator { background:var(--color-surface); color:var(--color-text); }
    @media(max-width:600px) { .header { flex-direction:column; } dl div { grid-template-columns:minmax(0,1fr); gap:2px; } .change-form button { width:100%; } }
  `]
})
export class CosteoInventarioComponent implements OnInit {
  private readonly contexto = crearContextoListadoInventario('MovimientosInventario');
  private readonly tenant = inject(TenantContextService);
  politicaCargada = false;
  private readonly destroyRef = inject(DestroyRef);
  private carga: Subscription | null = null;
  private consultaHistorial: Subscription | null = null;
  private readonly alertas=inject(AppAlertService);
  readonly motivoVisible = presentarMotivoCosteo;
  readonly descripcionMetodo = describirMetodoCosteo;
  vigente: PoliticaCosteoInventario | null = null;
  metodos: MetodoCosteoInventarioOption[] = [];
  historial: PoliticaCosteoInventario[] = [];
  loading = false;
  historyLoading = false;
  saving = false;
  error = '';
  historyError = '';
  filterError = '';
  changeError = '';
  changeSuccess = '';
  metodoSeleccionado: MetodoCosteoInventario | null = null;
  motivo = '';
  filtroMetodo: MetodoCosteoInventario | null = null;
  filtroVigente: boolean | null = null;
  desdeUtc: string | null = null;
  hastaUtc: string | null = null;
  page = 1;
  pageSize = 20;
  totalCount = 0;

  constructor(
    private readonly service: CosteoInventarioService,
    private readonly permisos: PermisosRuntimeService
  ) {}

  ngOnInit(): void { this.recargar(); }

  get contextoVigente(): boolean { return this.contexto.vigente(); }
  get puedeEditar(): boolean {
    return this.contexto.vigente('Editar') && this.permisos.puede('MovimientosInventario', 'Editar');
  }
  get cambioValido(): boolean {
    return this.puedeEditar && !this.loading && !this.saving && this.politicaCargada
      && this.metodos.some(m => m.id === this.metodoSeleccionado)
      && this.metodoSeleccionado !== this.vigente?.metodo
      && this.motivo.trim().length >= 3
      && this.motivo.trim().length <= 500;
  }

  recargar(): void {
    if (this.saving) return;
    this.carga?.unsubscribe();
    this.cancelarHistorial();
    this.invalidarVista();
    this.error = '';
    this.changeError = '';
    this.changeSuccess = '';
    this.motivo = '';
    if (!this.contextoVigente) return;
    this.loading = true;
    this.carga = forkJoin({
      vigente: this.service.getPoliticaVigente().pipe(defaultIfEmpty(null)),
      metodos: this.service.getMetodos().pipe(defaultIfEmpty(null))
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading = false))
      .subscribe({
        next: ({ vigente, metodos }) => {
          if (!this.contextoVigente || vigente?.success !== true || metodos?.success !== true ||
              !this.metodosValidos(metodos.data) ||
              (vigente.data !== null && (!this.politicaValida(vigente.data) || !vigente.data.estaVigente ||
                !metodos.data.some(m => m.id === vigente.data!.metodo && m.nombre === vigente.data!.metodoNombre)))) {
            this.error = 'No se pudo verificar la política de costeo y sus métodos.';
            return;
          }
          this.vigente = vigente.data;
          this.metodos = metodos.data;
          this.politicaCargada = true;
          this.metodoSeleccionado = vigente.data?.metodo ?? null;
          if (this.vigente) this.cargarHistorial();
        },
        error: () => this.error = 'No se pudo cargar la política de costeo.'
      });
  }

  async cambiarPolitica(): Promise<void> {
    if (!this.puedeEditar || this.saving || !this.politicaCargada || this.loading) return;
    this.changeError = '';
    this.changeSuccess = '';
    const motivo = this.motivo.trim();
    const metodo = this.metodoSeleccionado;
    if (!this.cambioValido || metodo === null) {
      this.changeError = 'Selecciona un método diferente y registra un motivo de 3 a 500 caracteres.';
      return;
    }
    const anterior = this.vigente;
    const empresa = this.tenant.contextoVerificado()?.empresaId;
    if (empresa == null) return;
    const identidad=this.tenant.contextoVerificado(),metodos=this.metodos,formulario=this.motivo;
    this.saving = true;
    let aceptada=false;
    try{aceptada=await this.alertas.confirmar({titulo:'Confirmar política de costeo',mensaje:'Se cerrará la política vigente y se registrará la nueva. Los movimientos históricos se conservarán.',tipo:'advertencia',confirmarTexto:'Aplicar política',cancelarTexto:'Volver'})===true;}
    catch{aceptada=false;}
    if(this.destroyRef.destroyed)return;
    if(!aceptada||!this.puedeEditar||!identidad||this.tenant.contextoVerificado()!==identidad||this.vigente!==anterior||this.metodos!==metodos||this.metodoSeleccionado!==metodo||this.motivo!==formulario||!this.politicaCargada||this.loading){this.saving=false;return;}
    this.cancelarHistorial();
    this.service.cambiarPolitica({ metodo, motivo }).pipe(
      defaultIfEmpty(null),
      switchMap(respuesta => {
        if (!this.contexto.vigente('Editar') || respuesta?.success !== true ||
            !this.politicaValida(respuesta.data, empresa) || !respuesta.data.estaVigente ||
            respuesta.data.id === anterior?.id || respuesta.data.metodo !== metodo ||
            respuesta.data.motivo !== motivo ||
            (anterior !== null && this.instante(respuesta.data.vigenteDesdeUtc) <= this.instante(anterior.vigenteDesdeUtc)) ||
            !this.metodos.some(m => m.id === metodo && m.nombre === respuesta.data.metodoNombre))
          throw new Error('El cambio de política no pudo verificarse.');
        const nueva = respuesta.data;
        return forkJoin({
          actual: this.service.getPoliticaVigente().pipe(defaultIfEmpty(null)),
          historia: this.service.getHistorial({page: 1, pageSize: 2}).pipe(defaultIfEmpty(null))
        }).pipe(map(({actual, historia}) => {
          if (!this.contexto.vigente('Editar') || actual?.success !== true ||
              !this.politicaValida(actual.data, empresa) || !this.coincide(actual.data, nueva) ||
              historia?.success !== true || !paginaCoherente(historia.data, 1, 2) ||
              !historia.data.items.every(p => this.politicaValida(p, empresa)) ||
              !historia.data.items.some(p => this.coincide(p, nueva)))
            throw new Error('La relectura no confirmó la política vigente.');
          if (anterior === null) {
            if (historia.data.totalCount !== 1) throw new Error('La primera política no pudo verificarse.');
            return actual.data;
          }
          const cerrada = historia.data.items.find(p => p.id === anterior.id);
          if (!cerrada || cerrada.estaVigente || cerrada.metodo !== anterior.metodo ||
              cerrada.motivo !== anterior.motivo ||
              this.instante(cerrada.vigenteDesdeUtc) !== this.instante(anterior.vigenteDesdeUtc) ||
              this.instante(cerrada.vigenteHastaUtc) !== this.instante(nueva.vigenteDesdeUtc))
            throw new Error('No se confirmó el cierre de la versión anterior.');
          return actual.data;
        }));
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving = false)
    ).subscribe({
      next: actual => {
        this.vigente = actual;
        this.politicaCargada = true;
        this.metodoSeleccionado = actual.metodo;
        this.motivo = '';
        this.changeSuccess = 'Política actualizada y vigencia verificada.';
        this.page = 1;
        this.cargarHistorial();
      },
      error: () => {
        // A failed readback does not prove the mutation failed. Do not repeat it.
        this.invalidarVista();
        this.changeError = 'No se pudo verificar el guardado. Actualiza antes de intentar otro cambio.';
        this.error = this.changeError;
      }
    });
  }

  aplicarFiltros(): void {
    this.filterError = '';
    if (this.saving || !this.contextoVigente || !this.vigente) return;
    if (!this.filtrosValidos()) {
      this.cancelarHistorial();
      return;
    }
    this.page = 1;
    this.cargarHistorial();
  }

  limpiarFiltros(): void {
    if (this.saving || !this.contextoVigente) return;
    this.filtroMetodo = null;
    this.filtroVigente = null;
    this.desdeUtc = null;
    this.hastaUtc = null;
    this.filterError = '';
    this.page = 1;
    this.cargarHistorial();
  }

  cambiarPagina(event: PageEvent): void {
    if (this.saving || !this.contextoVigente || !Number.isSafeInteger(event.pageIndex) ||
        event.pageIndex < 0 || ![10,20,50,100].includes(event.pageSize)) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargarHistorial();
  }

  cargarHistorial(): void {
    this.cancelarHistorial();
    if (!this.contextoVigente || !this.vigente || !this.filtrosValidos()) return;
    const actual = this.vigente;
    const query: PoliticaCosteoInventarioQuery = {
      page: this.page,
      pageSize: this.pageSize,
      metodo: this.filtroMetodo ?? undefined,
      vigente: this.filtroVigente ?? undefined,
      desdeUtc: this.toIso(this.desdeUtc),
      hastaUtc: this.toIso(this.hastaUtc)
    };
    this.historyLoading = true;
    this.historyError = '';
    this.consultaHistorial = this.service.getHistorial(query).pipe(
      defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => this.historyLoading = false)
    ).subscribe({
      next: respuesta => {
        if (!this.contextoVigente || this.vigente !== actual ||
            !this.historialValido(respuesta, query, actual)) {
          this.historyError = 'No se pudo verificar el historial solicitado. Actualiza o reintenta.';
          return;
        }
        this.historial = respuesta.data.items;
        this.totalCount = respuesta.data.totalCount;
      },
      error: () => this.historyError = 'No se pudo cargar el historial de costeo.'
    });
  }

  private historialValido(respuesta: ApiResponse<PagedResult<PoliticaCosteoInventario>> | null,
    query: PoliticaCosteoInventarioQuery, actual: PoliticaCosteoInventario):
    respuesta is ApiResponse<PagedResult<PoliticaCosteoInventario>> {
    if (respuesta?.success !== true || !paginaCoherente(respuesta.data, query.page!, query.pageSize!)) return false;
    const coincideFiltro = (p: PoliticaCosteoInventario) =>
      (query.metodo === undefined || p.metodo === query.metodo) &&
      (query.vigente === undefined || p.estaVigente === query.vigente) &&
      (!query.desdeUtc || this.instante(p.vigenteDesdeUtc) >= this.instante(query.desdeUtc)) &&
      (!query.hastaUtc || this.instante(p.vigenteDesdeUtc) <= this.instante(query.hastaUtc));
    const items = respuesta.data.items;
    return items.every(p => this.politicaValida(p, actual.empresaId) &&
      coincideFiltro(p) && (!p.estaVigente || this.coincide(p, actual))) &&
      (query.page !== 1 || !coincideFiltro(actual) || items.some(p => this.coincide(p, actual)));
  }

  private filtrosValidos(): boolean {
    this.filterError = '';
    const desde = this.parseFecha(this.desdeUtc);
    const hasta = this.parseFecha(this.hastaUtc);
    if (this.filtroMetodo !== null && !this.metodos.some(m => m.id === this.filtroMetodo)) {
      this.filterError = 'Selecciona un método de costeo válido.';
    } else if (this.filtroVigente !== null && typeof this.filtroVigente !== 'boolean') {
      this.filterError = 'Selecciona una vigencia válida.';
    } else if ((this.desdeUtc && !desde) || (this.hastaUtc && !hasta)) {
      this.filterError = 'El rango contiene una fecha inválida.';
    } else if (desde && hasta && desde.getTime() > hasta.getTime()) {
      this.filterError = 'La fecha “Desde” no puede ser posterior a “Hasta”.';
    }
    return !this.filterError;
  }

  private cancelarHistorial(): void {
    this.consultaHistorial?.unsubscribe();
    this.consultaHistorial = null;
    this.historial = [];
    this.totalCount = 0;
    this.historyError = '';
    this.historyLoading = false;
  }

  private invalidarVista(): void {
    this.politicaCargada = false;
    this.vigente = null;
    this.metodos = [];
    this.metodoSeleccionado = null;
    this.historial = [];
    this.totalCount = 0;
  }

  private metodosValidos(items: MetodoCosteoInventarioOption[] | null | undefined): items is MetodoCosteoInventarioOption[] {
    return catalogoInventarioValido(items, m => this.metodoValido(m.id) &&
      typeof m.nombre === 'string' && m.nombre.trim().length > 0) && items.length === 3;
  }

  private metodoValido(metodo: MetodoCosteoInventario): boolean {
    return [MetodoCosteoInventario.PromedioPonderado, MetodoCosteoInventario.FIFO, MetodoCosteoInventario.Estandar].includes(metodo);
  }

  private politicaValida(p: PoliticaCosteoInventario | null | undefined, empresa?: number): p is PoliticaCosteoInventario {
    const idValido = (id: number) => Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
    return !!p && idValido(p.id) && idValido(p.empresaId) &&
      p.empresaId === this.tenant.contextoVerificado()?.empresaId &&
      (empresa === undefined || p.empresaId === empresa) &&
      this.metodoValido(p.metodo) && typeof p.metodoNombre === 'string' && !!p.metodoNombre.trim() &&
      typeof p.motivo === 'string' && p.motivo.length <= 500 &&
      Number.isFinite(this.instante(p.vigenteDesdeUtc)) &&
      Number.isFinite(this.instante(p.fechaCreacion)) && Number.isFinite(this.instante(p.fechaActualizacion)) &&
      typeof p.estaVigente === 'boolean' && p.estaVigente === (p.vigenteHastaUtc == null) &&
      (p.estaVigente || this.instante(p.vigenteHastaUtc) > this.instante(p.vigenteDesdeUtc));
  }

  private coincide(a: PoliticaCosteoInventario, b: PoliticaCosteoInventario): boolean {
    return a.id === b.id && a.empresaId === b.empresaId &&
      a.metodo === b.metodo && a.metodoNombre === b.metodoNombre && a.motivo === b.motivo &&
      a.estaVigente === b.estaVigente && this.instante(a.vigenteDesdeUtc) === this.instante(b.vigenteDesdeUtc) &&
      (a.vigenteHastaUtc == null && b.vigenteHastaUtc == null ||
        this.instante(a.vigenteHastaUtc) === this.instante(b.vigenteHastaUtc));
  }

  private instante(value: string | null | undefined): number {
    if (typeof value !== 'string' || !value.trim()) return NaN;
    // The API contract declares these timestamps UTC, even if a provider omits Z.
    return Date.parse(/^\d{4}-\d{2}-\d{2}T/.test(value) && !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value + 'Z' : value);
  }

  private parseFecha(value: string | null): Date | null {
    if (!value) return null;
    const fecha = new Date(value);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }

  private toIso(value: string | null): string | undefined {
    return this.parseFecha(value)?.toISOString();
  }
}
