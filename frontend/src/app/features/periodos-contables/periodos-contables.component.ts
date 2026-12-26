import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, DestroyRef, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, of, map, switchMap, finalize, Subscription } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EstadoPeriodoContable, PeriodoContable } from '../../core/models/periodo-contable.model';
import { PeriodoContableService } from '../../core/services/periodo-contable.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { eliminacionRegistroConfirmada } from '../../shared/modal-institucional/mutacion-listado';

function periodoValido(p: PeriodoContable | null | undefined): p is PeriodoContable {
  return !!p && Number.isSafeInteger(p.id) && p.id > 0 && typeof p.fechaInicio === 'string' && typeof p.fechaFin === 'string' &&
    Number.isFinite(Date.parse(p.fechaInicio)) && Number.isFinite(Date.parse(p.fechaFin)) && Date.parse(p.fechaInicio) <= Date.parse(p.fechaFin) &&
    (p.estado === EstadoPeriodoContable.Abierto ? p.cerradoEnUtc === null :
      p.estado === EstadoPeriodoContable.Cerrado && typeof p.cerradoEnUtc === 'string' && Number.isFinite(Date.parse(p.cerradoEnUtc)));
}

@Component({
  selector: 'app-periodos-contables',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, ConsultaRegistroDirective,
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTableModule,
    FeedbackStateComponent
  ],
  template: `
    <section class="page" aria-labelledby="periodos-title">
      <header class="page__header">
        <div>
          <h1 id="periodos-title">Períodos contables</h1>
          <p>Consulta, crea y cierra períodos contables según tus permisos.</p>
        </div>
        @if (puedeCrear()) {
          <button mat-icon-button color="primary" type="button" (click)="alternarAlta()" [disabled]="guardando() || cerrandoId() !== null" aria-label="Nuevo período" title="Nuevo período" matTooltip="Nuevo período"><mat-icon aria-hidden="true">add</mat-icon></button>
        }
      </header>
      <div class="card app-list-surface">
    
      <form class="filters app-table-filters" [formGroup]="filtros" (ngSubmit)="aplicarFiltros()" aria-label="Filtros de períodos contables">
        <mat-form-field appearance="outline">
          <mat-label>Desde</mat-label>
          <input matInput type="date" formControlName="fechaDesde">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Hasta</mat-label>
          <input matInput type="date" formControlName="fechaHasta">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Estado</mat-label>
          <mat-select formControlName="estado">
            <mat-option [value]="null">Todos</mat-option>
            <mat-option [value]="EstadoPeriodoContable.Abierto">Abierto</mat-option>
            <mat-option [value]="EstadoPeriodoContable.Cerrado">Cerrado</mat-option>
          </mat-select>
        </mat-form-field>
        <button mat-icon-button type="submit" aria-label="Aplicar" title="Aplicar" matTooltip="Aplicar"><mat-icon aria-hidden="true">check</mat-icon></button>
        <button mat-icon-button type="button" (click)="limpiarFiltros()" aria-label="Limpiar filtros" title="Limpiar filtros" matTooltip="Limpiar filtros"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
      </form>
    
      @if (mostrarAlta() && puedeCrear()) {
        <form class="create" [formGroup]="alta" (ngSubmit)="crear()" aria-label="Crear período contable">
          <mat-form-field appearance="outline">
            <mat-label>Fecha inicial</mat-label>
            <input matInput type="date" formControlName="fechaInicio">
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Fecha final</mat-label>
            <input matInput type="date" formControlName="fechaFin">
          </mat-form-field>
          <button mat-icon-button color="primary" type="submit" [disabled]="alta.invalid || guardando() || cerrandoId() !== null" aria-label="Guardar" title="Guardar" matTooltip="Guardar">@if (guardando()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">save</mat-icon> }</button>
        </form>
      }
    
      @if (loading()) {
        <app-feedback-state type="loading" title="Cargando períodos contables"></app-feedback-state>
      } @else if (errorConsulta()) {
        <app-feedback-state type="error" title="No fue posible cargar los períodos contables" [message]="errorConsulta() || ''">
          <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </app-feedback-state>
      } @else {
        @if (periodos().length) {
          <div class="table-wrap app-table-shell" role="region" aria-label="Tabla de períodos contables" tabindex="0">
            <table mat-table [dataSource]="periodos()">
              <ng-container matColumnDef="rango">
                <th mat-header-cell *matHeaderCellDef>Rango</th>
                <td mat-cell *matCellDef="let p">{{ p.fechaInicio.slice(0, 10) | fechaRegional:'shortDate' }} — {{ p.fechaFin.slice(0, 10) | fechaRegional:'shortDate' }}</td>
              </ng-container>
              <ng-container matColumnDef="estado">
                <th mat-header-cell *matHeaderCellDef>Estado</th>
                <td mat-cell *matCellDef="let p">{{ estadoTexto(p.estado) }}</td>
              </ng-container>
              <ng-container matColumnDef="cierre">
                <th mat-header-cell *matHeaderCellDef>Cierre UTC</th>
                <td mat-cell *matCellDef="let p">{{ p.cerradoEnUtc ? (p.cerradoEnUtc | fechaRegional:'short':'UTC') : '—' }}</td>
              </ng-container>
              <ng-container matColumnDef="acciones">
                <th mat-header-cell *matHeaderCellDef>Acciones</th>
                <td mat-cell *matCellDef="let p">
                  <button class="action-view" mat-icon-button type="button" title="Ver detalle" [attr.aria-label]="'Ver período ' + p.id" [appConsultaRegistro]="{ titulo: 'Período contable #' + p.id, campos: { 'Fecha inicial': p.fechaInicio, 'Fecha final': p.fechaFin, 'Estado': estadoTexto(p.estado), 'Cierre UTC': p.cerradoEnUtc } }"><mat-icon>visibility</mat-icon></button>
                  @if (puedeCerrar()) {
                    <button mat-icon-button color="warn" type="button" (click)="cerrar(p)"
                      [disabled]="p.estado === EstadoPeriodoContable.Cerrado || cerrandoId() !== null || guardando()"
                     aria-label="Cerrar" title="Cerrar" matTooltip="Cerrar"><mat-icon aria-hidden="true">close</mat-icon></button>
                  }
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columnas"></tr>
              <tr mat-row *matRowDef="let row; columns: columnas"></tr>
            </table>
          </div>
        } @else {
          <div class="empty app-list-empty" role="status"><mat-icon aria-hidden="true">date_range</mat-icon><strong>No se encontraron períodos</strong><p>Cambia los filtros para ampliar la búsqueda.</p></div>
        }
        @if (totalPages() > 1) {
          <nav class="pager" aria-label="Paginación">
            <button mat-icon-button type="button" (click)="cambiarPagina(-1)" [disabled]="page() <= 1" aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button>
            <span>Página {{ page() }} de {{ totalPages() }}</span>
            <button mat-button type="button" (click)="cambiarPagina(1)" [disabled]="page() >= totalPages()">Siguiente</button>
          </nav>
        }
      }
      </div>
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page { padding: 24px; max-width: 1200px; margin: 0 auto; }
    .page__header, .create, .pager, .loading { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
    .page__header { justify-content: space-between; margin-bottom: 20px; }
    .page__header h1 { margin: 0; }
    .page__header p { margin: 4px 0 0; }
    .create { margin-bottom: 16px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; }
    .loading, .empty { justify-content: center; padding: 32px; text-align: center; }
    .pager { justify-content: flex-end; padding-top: 12px; }
    @media (max-width: 640px) { .page { padding: 16px; } mat-form-field { width: 100%; } .filters button, .create button { width: 100%; } }
  `]
})
export class PeriodosContablesComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private consulta?: Subscription;
  private escritura?: Subscription;
  private readonly alerts = inject(AppAlertService);
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PeriodoContableService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly snack = inject(MatSnackBar);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial && this.tenant.contextoVerificado() === this.contextoInicial && this.permisos.puede('Configuracion', 'Ver');
  }

  readonly EstadoPeriodoContable = EstadoPeriodoContable;
  private readonly _periodos = signal<PeriodoContable[]>([]);
  readonly periodos = computed(() => this.contextoVigente() ? this._periodos() : []);
  private readonly _loading = signal(false);
  readonly loading = computed(() => this.contextoVigente() && this._loading());
  private readonly _errorConsulta = signal<string | null>(null);
  readonly errorConsulta = computed(() => this.contextoVigente() ? this._errorConsulta() : 'El contexto contable cambió. Vuelve a abrir la sección.');
  readonly guardando = signal(false);
  readonly cerrandoId = signal<number | null>(null);
  readonly mostrarAlta = signal(false);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly pageSize = 20;
  readonly columnas = ['rango', 'estado', 'cierre', 'acciones'];

  readonly puedeCrear = computed(() => this.contextoVigente() && this.permisos.puede('Configuracion', 'Crear'));
  readonly puedeCerrar = computed(() => this.contextoVigente() && this.permisos.puede('Configuracion', 'Cerrar'));

  readonly filtros = this.fb.group({
    fechaDesde: [''],
    fechaHasta: [''],
    estado: [null as EstadoPeriodoContable | null]
  });

  readonly alta = this.fb.group({
    fechaInicio: ['', Validators.required],
    fechaFin: ['', Validators.required]
  });

  ngOnInit(): void {
    this.cargar();
  }

  aplicarFiltros(): void {
    this.page.set(1);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.filtros.reset({ fechaDesde: '', fechaHasta: '', estado: null });
    this.aplicarFiltros();
  }

  cambiarPagina(delta: number): void {
    if (this.loading() || this.errorConsulta()) return;
    const siguiente = this.page() + delta;
    if (siguiente < 1 || siguiente > this.totalPages()) return;
    this.page.set(siguiente);
    this.cargar();
  }

  ngOnDestroy(): void { this.consulta?.unsubscribe(); this.escritura?.unsubscribe(); }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.consulta?.unsubscribe();
    if (!this.contextoVigente()) { this._periodos.set([]); this._loading.set(false); return; }
    const value = this.filtros.getRawValue();
    this._loading.set(true);
    this._errorConsulta.set(null);
    this._periodos.set([]);
    this.totalPages.set(1);
    if (value.fechaDesde && value.fechaHasta && value.fechaDesde > value.fechaHasta) {
      this.falloConsulta('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }
    const pagina = this.page();
    const consulta = (page: number) => this.service.getPaged({
      page,
      pageSize: this.pageSize,
      fechaDesde: value.fechaDesde || undefined,
      fechaHasta: value.fechaHasta ? value.fechaHasta + 'T23:59:59.999999Z' : undefined,
      estado: value.estado ?? undefined
    });
    this.consulta = consulta(pagina).pipe(
      switchMap(response => {
        if (!this.contextoVigente()) return EMPTY;
        if (response?.success === true && paginaCoherente(response.data, pagina, this.pageSize)) {
          const ultima = Math.max(response.data.totalPages, 1);
          if (pagina > ultima) return consulta(ultima).pipe(map(resultado => ({ response: resultado, solicitada: ultima })));
        }
        return of({ response, solicitada: pagina });
      })
    ).subscribe({
      next: ({ response, solicitada }) => {
        if (!this.contextoVigente()) { this._periodos.set([]); this._loading.set(false); return; }
        if (response?.success !== true || !paginaCoherente(response.data, solicitada, this.pageSize) ||
            solicitada > Math.max(response.data.totalPages, 1) ||
            !response.data.items.every(periodoValido)) {
          this.falloConsulta(response?.message);
          return;
        }
        this.page.set(solicitada);
        this._periodos.set(response.data.items);
        this.totalPages.set(Math.max(response.data.totalPages, 1));
        this._loading.set(false);
      },
      error: () => { if (this.contextoVigente()) this.falloConsulta(); }
    });
  }

  private falloConsulta(mensaje?: string): void {
    const detalle = mensaje || 'No se pudieron cargar los períodos contables.';
    this._periodos.set([]);
    this.totalPages.set(1);
    this._errorConsulta.set(detalle);
    this._loading.set(false);
    this.snack.open(detalle, 'Cerrar', { duration: 4000 });
  }

  private altaInicial = '';
  async alternarAlta(): Promise<void> {
    if (!this.puedeCrear() || this.guardando() || this.cerrandoId() !== null) return;
    const abierta = this.mostrarAlta(), datos = JSON.stringify(this.alta.getRawValue());
    this.guardando.set(true);
    const aceptado = !abierta || datos === this.altaInicial || await this.alerts.confirmar({
      titulo: 'Descartar cambios', mensaje: '¿Cerrar el formulario del período?',
      detalle: 'Solo se descartarán las fechas no guardadas.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando'
    }).catch(() => false);
    this.guardando.set(false);
    if (aceptado !== true || !this.puedeCrear() || this.cerrandoId() !== null ||
        abierta !== this.mostrarAlta() || datos !== JSON.stringify(this.alta.getRawValue())) return;
    if (abierta) this.alta.reset();
    else this.altaInicial = JSON.stringify(this.alta.getRawValue());
    this.mostrarAlta.set(!abierta);
  }

  async crear(): Promise<void> {
    if (this.destroyRef.destroyed || !this.mostrarAlta() || this.alta.invalid || this.guardando() || this.cerrandoId() !== null || !this.puedeCrear() || !this.permisos.puede('Configuracion', 'Crear')) return;
    const value = this.alta.getRawValue();
    if (!value.fechaInicio || !value.fechaFin) return;
    if (value.fechaInicio > value.fechaFin) {
      this.snack.open('La fecha inicial no puede ser posterior a la fecha final.', 'Cerrar', { duration: 4000 });
      return;
    }
    this.guardando.set(true);
    const datos = JSON.stringify(value);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar creación', mensaje: '¿Crear el período contable con el rango indicado?',
      detalle: 'Se registrará un período abierto para la empresa activa.', confirmarTexto: 'Crear'
    }).catch(() => false);
    if (aceptado !== true || !this.puedeCrear() || !this.mostrarAlta() || this.cerrandoId() !== null || this.alta.invalid ||
        datos !== JSON.stringify(this.alta.getRawValue())) { this.guardando.set(false); return; }
    this.alta.disable();
    this.escritura = this.service.create({ fechaInicio: value.fechaInicio + 'T00:00:00Z', fechaFin: value.fechaFin + 'T23:59:59.999999Z' }).subscribe({
      next: response => {
        this.guardando.set(false);
        this.alta.enable();
        if (!this.puedeCrear()) return;
        if (response?.success !== true || !periodoValido(response.data) ||
            response.data.fechaInicio.slice(0, 10) !== value.fechaInicio ||
            response.data.fechaFin.slice(0, 10) !== value.fechaFin || response.data.estado !== EstadoPeriodoContable.Abierto) {
          this.snack.open(response?.message || 'No se pudo verificar el período contable creado.', 'Cerrar', { duration: 5000 });
          return;
        }
        this.mostrarAlta.set(false);
        this.alta.reset();
        this.page.set(1);
        this.snack.open('Período contable creado.', 'Cerrar', { duration: 3000 });
        this.cargar();
      },
      error: error => {
        this.guardando.set(false);
        this.alta.enable();
        if (this.puedeCrear()) this.snack.open(error?.error?.message || 'No se pudo crear el período contable.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  async cerrar(periodo: PeriodoContable): Promise<void> {
    if (this.destroyRef.destroyed || !this.puedeCerrar() || !this.permisos.puede('Configuracion', 'Cerrar') ||
        this.guardando() || this.cerrandoId() !== null || periodo.estado !== EstadoPeriodoContable.Abierto ||
        !this.periodos().some(p => p.id === periodo.id && p.estado === EstadoPeriodoContable.Abierto)) return;
    this.cerrandoId.set(periodo.id);
    try {
      const confirmado = await this.alerts.confirmar({
        titulo: 'Cerrar período contable',
        mensaje: '¿Cerrar este período contable?',
        detalle: 'Las operaciones posteriores sobre fechas cerradas requieren la autorización prevista en el sistema.',
        confirmarTexto: 'Cerrar período',
        tipo: 'peligro'
      });
      if (this.destroyRef.destroyed) return;
      if (!confirmado || !this.puedeCerrar() ||
          !this.periodos().some(p => p.id === periodo.id && p.estado === EstadoPeriodoContable.Abierto)) {
        this.cerrandoId.set(null);
        return;
      }
    } catch {
      if (!this.destroyRef.destroyed) {
        this.cerrandoId.set(null);
        this.snack.open('No se pudo confirmar el cierre del período.', 'Cerrar', { duration: 5000 });
      }
      return;
    }
    this.escritura = this.service.cerrar(periodo.id).pipe(
      switchMap(response => {
        if (!this.puedeCerrar()) return EMPTY;
        if (response?.success !== true || !eliminacionRegistroConfirmada(response.data)) {
          return of({ response, detalle: null });
        }
        return this.service.getById(periodo.id).pipe(map(detalle => ({ response, detalle })));
      }),
      finalize(() => this.cerrandoId.set(null))
    ).subscribe({
      next: ({ response, detalle }) => {
        if (!this.puedeCerrar()) return;
        if (response?.success !== true) {
          this.snack.open(response?.message || 'No se pudo cerrar el período contable.', 'Cerrar', { duration: 5000 });
          return;
        }
        if (!detalle || detalle.success !== true || !periodoValido(detalle.data) ||
            detalle.data.id !== periodo.id || detalle.data.estado !== EstadoPeriodoContable.Cerrado ||
            detalle.data.fechaInicio !== periodo.fechaInicio || detalle.data.fechaFin !== periodo.fechaFin) {
          this.snack.open('No se pudo verificar el cierre. Consulta el período antes de reintentar.', 'Cerrar', { duration: 5000 });
          return;
        }
        this.page.set(1);
        this.snack.open('Período contable cerrado.', 'Cerrar', { duration: 3000 });
        this.cargar();
      },
      error: error => {
        if (this.puedeCerrar()) this.snack.open(error?.error?.message || 'No se pudo verificar el cierre. Consulta el período antes de reintentar.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  estadoTexto(estado: EstadoPeriodoContable): string {
    return estado === EstadoPeriodoContable.Cerrado ? 'Cerrado' : 'Abierto';
  }
}
