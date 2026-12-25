import { MatTooltipModule } from '@angular/material/tooltip';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

import { Component, OnInit, inject, DestroyRef, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { defaultIfEmpty, forkJoin, finalize, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { crearContextoListadoInventario, catalogoInventarioValido, catalogoPaginadoInventario, existenciaInventarioValida } from './contexto-listado-inventario';
import { Almacen } from '../../core/models/almacen.model';
import { Producto, ProductoVariante } from '../../core/models/producto.model';
import { UbicacionAlmacen } from '../../core/models/ubicacion-almacen.model';
import { AlmacenService } from '../../services/almacen.service';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { ProductoService } from '../../services/producto.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';

@Component({
  selector: 'app-existencia-variante-form',
  standalone: true,
  imports: [MatTooltipModule, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule],
  template: `
    <section class="page" aria-labelledby="form-title">
      <header class="header">
        <div>
          <p class="eyebrow">Inventario empresarial</p>
          <h1 id="form-title">{{ editando() ? 'Configurar existencia' : 'Nueva existencia por variante' }}</h1>
          @if (!editando()) {
            <p class="subtitle">Define la clave física variante + almacén + ubicación y sus niveles iniciales.</p>
          }
          @if (editando()) {
            <p class="subtitle">La existencia viva conserva su stock; aquí sólo se modifica ubicación y política mín./máx.</p>
          }
        </div>
        <button mat-icon-button type="button" (click)="volver()" [disabled]="saving()" aria-label="Volver" title="Volver" matTooltip="Volver"><mat-icon aria-hidden="true">arrow_back</mat-icon></button>
      </header>
    
      @if (error()) {
        <div class="feedback error" role="alert"><mat-icon>error_outline</mat-icon><span>{{ error() }}</span></div>
      }
      @if (loading()) {
        <div class="loading" aria-live="polite"><mat-spinner diameter="36"></mat-spinner><span>Cargando datos operativos…</span></div>
      }
    
      @if (!contextoVigente()) {
        <div role="alert" class="feedback error">El contexto o permiso de inventario cambió. Vuelve a abrir la sección.</div>
      }
      @if (!loading() && contextoVigente()) {
        <form class="card" (ngSubmit)="guardar()" #form="ngForm">
          <fieldset [disabled]="saving()">
            <legend>Clave física</legend>
            <div class="grid">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Producto</mat-label>
                <mat-select name="productoId" [(ngModel)]="productoId" required [disabled]="editando()" (selectionChange)="onProductoChange()">
                  @for (producto of productos(); track producto) {
                    <mat-option [value]="producto.id">{{ producto.nombre }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Variante</mat-label>
                <mat-select name="productoVarianteId" [(ngModel)]="productoVarianteId" required [disabled]="editando() || !productoId || cargandoVariantes()">
                  @for (variante of variantes(); track variante) {
                    <mat-option [value]="variante.id">{{ etiquetaVariante(variante) }}</mat-option>
                  }
                </mat-select>
                @if (productoId && !cargandoVariantes() && variantes().length === 0) {
                  <mat-hint>No hay variantes activas.</mat-hint>
                }
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Almacén</mat-label>
                <mat-select name="almacenId" [(ngModel)]="almacenId" required [disabled]="editando()" (selectionChange)="onAlmacenChange()">
                  @for (almacen of almacenes(); track almacen) {
                    <mat-option [value]="almacen.id">{{ almacen.codigo }} · {{ almacen.nombre }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Ubicación (opcional)</mat-label>
                <mat-select name="ubicacionAlmacenId" [(ngModel)]="ubicacionAlmacenId" [disabled]="!almacenId || cargandoUbicaciones()">
                  <mat-option [value]="null">Raíz de almacén</mat-option>
                  @for (ubicacion of ubicaciones(); track ubicacion) {
                    <mat-option [value]="ubicacion.id">{{ ubicacion.codigo }} · {{ ubicacion.nombre }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
          </fieldset>
          <fieldset>
            <legend>{{ editando() ? 'Stock actual (solo lectura)' : 'Stock inicial' }}</legend>
            <div class="grid stock-grid">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Stock físico</mat-label>
                <input matInput type="number" min="0" step="1" name="stockFisico" [(ngModel)]="stockFisico" required [readonly]="editando()" />
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Stock reservado</mat-label>
                <input matInput type="number" min="0" step="1" name="stockReservado" [(ngModel)]="stockReservado" required [readonly]="editando()" />
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Stock disponible</mat-label>
                <input matInput [value]="stockDisponible" readonly aria-label="Stock disponible calculado" />
                <mat-hint>Derivado: físico − reservado.</mat-hint>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Stock en tránsito</mat-label>
                <input matInput type="number" min="0" step="1" name="stockTransito" [(ngModel)]="stockTransito" required [readonly]="editando()" />
              </mat-form-field>
            </div>
          </fieldset>
          <fieldset>
            <legend>Política de inventario</legend>
            <div class="grid policy-grid">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Stock mínimo</mat-label>
                <input matInput type="number" min="0" step="1" name="stockMinimo" [(ngModel)]="stockMinimo" required />
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Stock máximo (opcional)</mat-label>
                <input matInput type="number" min="0" step="1" name="stockMaximo" [(ngModel)]="stockMaximo" />
              </mat-form-field>
            </div>
          </fieldset>
          <div class="actions">
            <button mat-icon-button type="button" (click)="volver()" [disabled]="saving()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
            <button mat-icon-button color="primary" type="submit" [disabled]="form.invalid || saving() || !puedeGuardar()" [attr.aria-label]="saving() ? 'Guardando…' : (editando() ? 'Guardar configuración' : 'Crear existencia')" [title]="saving() ? 'Guardando…' : (editando() ? 'Guardar configuración' : 'Crear existencia')" [matTooltip]="saving() ? 'Guardando…' : (editando() ? 'Guardar configuración' : 'Crear existencia')">@if (saving()) {
                <mat-spinner diameter="20"></mat-spinner>
              }
              @if (!saving()) {
                <mat-icon>save</mat-icon>
              }</button>
          </div>
        </form>
      }
    </section>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host{display:block}.page{padding:24px;max-width:1180px;margin:0 auto}.header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:24px}.eyebrow{margin:0 0 4px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;opacity:.65}h1{margin:0;font-size:clamp(24px,3vw,34px)}.subtitle{margin:6px 0 0;opacity:.72}.card{border:1px solid rgba(127,127,127,.22);border-radius:14px;padding:22px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.stock-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.policy-grid{max-width:600px}fieldset{min-inline-size:0;border:0;padding:0;margin:0 0 24px}legend{font-size:14px;font-weight:700;margin-bottom:14px}.actions{display:flex;justify-content:flex-end;gap:10px;padding-top:4px}.feedback,.loading{display:flex;align-items:center;gap:10px;padding:22px;border-radius:12px}.feedback.error{border:1px solid rgba(244,67,54,.32);background:rgba(244,67,54,.06);margin-bottom:16px}.loading{justify-content:center;min-height:180px}@media(max-width:1200px){.stock-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.page{padding:16px}.header{flex-direction:column}.card{padding:16px}.grid,.stock-grid{grid-template-columns:1fr}.actions{flex-direction:column-reverse}.actions button{width:100%}}
  `]
})
export class ExistenciaVarianteFormComponent implements OnInit {
  private readonly ctx = crearContextoListadoInventario('Inventario', false);
  readonly registroListo = signal(false);
  readonly catalogosValidos = signal(false);
  private ubicacionesValidas = false;
  private readonly destroyRef = inject(DestroyRef);
  private variantesRequest?: Subscription;
  private ubicacionesRequest?: Subscription;
  private revisionVariantes = 0;
  private revisionUbicaciones = 0;
  readonly productos = signal<Producto[]>([]);
  readonly variantes = signal<ProductoVariante[]>([]);
  readonly almacenes = signal<Almacen[]>([]);
  readonly ubicaciones = signal<UbicacionAlmacen[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly cargandoVariantes = signal(false);
  readonly cargandoUbicaciones = signal(false);
  readonly error = signal('');
  readonly editando = signal(false);
  contextoVigente(): boolean { return this.ctx.vigente(this.editando() ? 'Editar' : 'Crear'); }

  id = 0;
  productoId: number | null = null;
  productoVarianteId: number | null = null;
  almacenId: number | null = null;
  ubicacionAlmacenId: number | null = null;
  stockFisico = 0;
  stockReservado = 0;
  stockTransito = 0;
  stockMinimo = 0;
  stockMaximo: number | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly existenciaService: ExistenciaVarianteService,
    private readonly productoService: ProductoService,
    private readonly almacenService: AlmacenService,
    private readonly ubicacionService: UbicacionAlmacenService
  ) {}

  ngOnInit(): void {
    const raw = this.route.snapshot.paramMap.get('id');
    this.id = raw == null ? 0 : Number(raw);
    this.editando.set(raw != null);
    if ((raw != null && (!Number.isSafeInteger(this.id) || this.id <= 0)) || !this.contextoVigente()) {
      this.loading.set(false);
      this.error.set('Registro inválido o no autorizado.');
      return;
    }

    const productoSolicitado = Number(this.route.snapshot.queryParamMap.get('productoId') ?? 0);
    const varianteSolicitada = Number(this.route.snapshot.queryParamMap.get('productoVarianteId') ?? 0);

    forkJoin({
      productos: catalogoPaginadoInventario(page => this.productoService.getPaged({ page, pageSize: 200, activo: true, sortBy: 'nombre', sortDirection: 'asc' }), 200, () => this.contextoVigente()),
      almacenes: this.almacenService.getActivos()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ productos, almacenes }) => {
        if (!this.contextoVigente()) return;
        if (!catalogoInventarioValido(productos, p => typeof p.nombre === 'string') ||
            almacenes?.success !== true || !catalogoInventarioValido(almacenes.data, a => typeof a.activo === 'boolean')) {
          this.loading.set(false);
          this.error.set('No fue posible cargar productos y almacenes.');
          return;
        }
        this.productos.set(productos);
        this.almacenes.set(almacenes.data);
        this.catalogosValidos.set(true);
        if (this.editando()) {
          this.cargarExistencia();
          return;
        }

        if (Number.isInteger(productoSolicitado) && productoSolicitado > 0 && this.productos().some(p => p.id === productoSolicitado)) {
          this.productoId = productoSolicitado;
          this.productoVarianteId = Number.isInteger(varianteSolicitada) && varianteSolicitada > 0 ? varianteSolicitada : null;
          this.cargarVariantes(productoSolicitado);
        }
        this.borradorInicial=this.firmaBorrador();
        this.registroListo.set(true);
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.error.set(this.extraerError(err, 'No fue posible cargar productos y almacenes.'));
      }
    });
  }

  get stockDisponible(): number { return Math.max(0, Number(this.stockFisico || 0) - Number(this.stockReservado || 0)); }

  onProductoChange(): void {
    ++this.revisionVariantes;
    this.variantesRequest?.unsubscribe();
    this.cargandoVariantes.set(false);
    this.productoVarianteId = null;
    this.variantes.set([]);
    if (!this.productoId) return;
    this.cargarVariantes(this.productoId);
  }

  onAlmacenChange(): void {
    ++this.revisionUbicaciones;
    this.ubicacionesValidas = false;
    this.ubicacionesRequest?.unsubscribe();
    this.cargandoUbicaciones.set(false);
    this.ubicacionAlmacenId = null;
    this.ubicaciones.set([]);
    if (!this.almacenId) return;
    this.cargarUbicaciones(this.almacenId);
  }

  async guardar(): Promise<void> {
    if(this.editando()&&!this.hayCambios())return;
    if (this.saving()) return;
    this.error.set('');
    if (!this.puedeGuardar()) {
      this.error.set('Completa una combinación operativa válida antes de guardar.');
      return;
    }
    if (this.stockReservado > this.stockFisico) {
      this.error.set('El stock reservado no puede superar el stock físico.');
      return;
    }
    if (this.stockMaximo != null && this.stockMaximo < this.stockMinimo) {
      this.error.set('El stock máximo no puede ser menor que el stock mínimo.');
      return;
    }

    const esperado = { variante: this.productoVarianteId, almacen: this.almacenId, ubicacion: this.ubicacionAlmacenId,
      minimo: this.stockMinimo, maximo: this.stockMaximo, fisico: this.stockFisico, reservado: this.stockReservado, transito: this.stockTransito };
    const editando = this.editando();
    const huella = () => JSON.stringify([this.id, this.editando(), this.productoId, this.revisionVariantes,
      this.revisionUbicaciones, this.productoVarianteId, this.almacenId, this.ubicacionAlmacenId,
      this.stockMinimo, this.stockMaximo, this.stockFisico, this.stockReservado, this.stockTransito]);
    const datos = huella();
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: editando ? 'Confirmar cambios' : 'Confirmar creación',
      mensaje: editando ? '¿Guardar la configuración de esta existencia?' : '¿Crear esta existencia física?',
      detalle: editando ? 'Se guardarán los niveles y la ubicación indicados.' : 'Se registrará la combinación física y los niveles iniciales indicados.',
      confirmarTexto: editando ? 'Guardar cambios' : 'Crear'
    }).catch(() => false);
    this.saving.set(false);
    if (aceptado !== true || datos !== huella() || !this.puedeGuardar()) return;
    this.saving.set(true);
    const request$ = this.editando()
      ? this.existenciaService.updateConfiguracion(this.id, {
          ubicacionAlmacenId: this.ubicacionAlmacenId,
          stockMinimo: Number(this.stockMinimo),
          stockMaximo: this.stockMaximo == null ? null : Number(this.stockMaximo)
        })
      : this.existenciaService.create({
          productoVarianteId: Number(this.productoVarianteId),
          almacenId: Number(this.almacenId),
          ubicacionAlmacenId: this.ubicacionAlmacenId,
          stockFisico: Number(this.stockFisico),
          stockReservado: Number(this.stockReservado),
          stockTransito: Number(this.stockTransito),
          stockMinimo: Number(this.stockMinimo),
          stockMaximo: this.stockMaximo == null ? null : Number(this.stockMaximo)
        });

    request$.pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false))).subscribe({
      next: response => {
        if (!this.contextoVigente()) { this.invalidarGuardado(); return; }
        if (response?.success === false) {
          this.error.set(response.message || 'No fue posible guardar la existencia.');
          return;
        }
        const e = response?.data;
        if (response?.success !== true || !existenciaInventarioValida(e, this.editando() ? this.id : (e?.id ?? 0)) ||
            e.productoVarianteId !== esperado.variante || e.almacenId !== esperado.almacen ||
            (e.ubicacionAlmacenId ?? null) !== esperado.ubicacion || e.stockMinimo !== esperado.minimo ||
            (e.stockMaximo ?? null) !== esperado.maximo ||
            (!this.editando() && (e.stockFisico !== esperado.fisico || e.stockReservado !== esperado.reservado || e.stockTransito !== esperado.transito))) {
          this.invalidarGuardado(); return;
        }
        this.registroListo.set(false);
        void this.router.navigate(['/inventario/existencias']);
      },
      error: () => this.invalidarGuardado()
    });
  }

  private invalidarGuardado(): void {
    this.registroListo.set(false);
    this.error.set('No se pudo verificar el guardado. Vuelve al listado y consulta la existencia antes de repetir la operación.');
  }

  private firmaBorrador():string{return JSON.stringify([this.productoId,this.productoVarianteId,this.almacenId,this.ubicacionAlmacenId,this.stockMinimo,this.stockMaximo,this.stockFisico,this.stockReservado,this.stockTransito]);}
  private borradorInicial=this.firmaBorrador();
  hayCambios():boolean{return this.borradorInicial!==this.firmaBorrador();}

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadRuta(this.saving,()=>this.contextoVigente()&&this.editando(),
      ()=>JSON.stringify([this.id,this.editando(),this.productoId,this.productoVarianteId,this.almacenId,this.ubicacionAlmacenId,this.stockMinimo,this.stockMaximo,this.stockFisico,this.stockReservado,this.stockTransito,this.revisionVariantes,this.revisionUbicaciones]),this.alerts,()=>this.hayCambios());
  }

  async volver(): Promise<void> {
    await descartarRutaInstitucional(this.saving, () => this.contextoVigente(),
      () => JSON.stringify([this.id,this.editando(),this.productoId,this.productoVarianteId,this.almacenId,this.ubicacionAlmacenId,this.stockMinimo,this.stockMaximo,this.stockFisico,this.stockReservado,this.stockTransito,this.revisionVariantes,this.revisionUbicaciones]), this.alerts, () => this.router.navigate(['/inventario/existencias']),()=>this.hayCambios());
  }

  puedeGuardar(): boolean {
    if (!this.contextoVigente() || !this.registroListo() || !this.catalogosValidos() ||
        this.loading() || this.saving() || this.cargandoVariantes() || this.cargandoUbicaciones()) return false;
    if (!this.almacenId || !Number.isSafeInteger(this.almacenId) || this.almacenId <= 0 ||
        !Number.isSafeInteger(this.stockMinimo) || this.stockMinimo < 0 ||
        (this.stockMaximo != null && (!Number.isSafeInteger(this.stockMaximo) || this.stockMaximo < this.stockMinimo))) return false;
    if (this.ubicacionAlmacenId !== null && (!this.ubicacionesValidas || !this.ubicaciones().some(ubicacion => ubicacion.id === this.ubicacionAlmacenId && ubicacion.almacenId === this.almacenId))) return false;
    if (this.editando()) return Number.isSafeInteger(this.id) && this.id > 0 && !!this.productoVarianteId && this.ubicacionesValidas;
    return this.almacenes().some(almacen => almacen.id === this.almacenId && almacen.activo) &&
      this.variantes().some(variante => variante.id === this.productoVarianteId && variante.productoId === this.productoId && variante.activo) &&
      [this.stockFisico, this.stockReservado, this.stockTransito].every(valor => Number.isSafeInteger(valor) && valor >= 0) &&
      this.stockReservado <= this.stockFisico;
  }

  etiquetaVariante(variante: ProductoVariante): string {
    return variante.etiqueta?.trim() || variante.sku || `Variante #${variante.id}`;
  }

  private cargarExistencia(): void {
    this.registroListo.set(false);
    this.existenciaService.getById(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!this.contextoVigente()) return;
        if (response?.success !== true || !existenciaInventarioValida(response.data, this.id)) {
          this.loading.set(false);
          this.error.set('No se pudo verificar la existencia solicitada.');
          return;
        }
        const e = response.data;
        this.productoVarianteId = e.productoVarianteId;
        this.almacenId = e.almacenId;
        this.ubicacionAlmacenId = e.ubicacionAlmacenId ?? null;
        this.stockFisico = e.stockFisico;
        this.stockReservado = e.stockReservado;
        this.stockTransito = e.stockTransito;
        this.stockMinimo = e.stockMinimo;
        this.stockMaximo = e.stockMaximo ?? null;
        const producto = this.productos().find(p => p.variantes?.some(v => v.id === e.productoVarianteId));
        this.productoId = producto?.id ?? null;
        if (this.productoId) this.cargarVariantes(this.productoId);
        this.borradorInicial=this.firmaBorrador();
        this.registroListo.set(true);
        this.cargarUbicaciones(e.almacenId, () => this.loading.set(false));
      },
      error: err => {
        this.loading.set(false);
        this.error.set(this.extraerError(err, 'No fue posible cargar la existencia.'));
      }
    });
  }

  private cargarVariantes(productoId: number): void {
    const revision = ++this.revisionVariantes;
    this.variantesRequest?.unsubscribe();
    this.cargandoVariantes.set(true);
    this.variantesRequest = this.productoService.getVariantes(productoId, this.editando()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (revision === this.revisionVariantes) this.cargandoVariantes.set(false); })
    ).subscribe({
      next: response => {
        if (!this.contextoVigente() || revision !== this.revisionVariantes || this.productoId !== productoId) return;
        if (response?.success !== true || !catalogoInventarioValido(response.data, v => v.productoId === productoId && typeof v.activo === 'boolean')) {
          this.variantes.set([]);
          this.error.set('No fue posible verificar las variantes.');
          return;
        }
        const activas = response.data.filter(v => v.productoId === productoId && (v.activo || (this.editando() && v.id === this.productoVarianteId)));
        this.variantes.set(activas);
        if (this.productoVarianteId && !this.editando()) {
          const preseleccionada = activas.find(v => v.id === this.productoVarianteId);
          const limpio=!this.hayCambios();
          if (preseleccionada) this.stockMinimo = preseleccionada.umbralStockBajo;
          else this.productoVarianteId = null;
          if(limpio)this.borradorInicial=this.firmaBorrador();
        }
      },
      error: err => { if (revision === this.revisionVariantes) this.error.set(this.extraerError(err, 'No fue posible cargar las variantes activas.')); }
    });
  }

  private cargarUbicaciones(almacenId: number, done?: () => void): void {
    const revision = ++this.revisionUbicaciones;
    this.ubicacionesRequest?.unsubscribe();
    this.cargandoUbicaciones.set(true);
    this.ubicacionesValidas = false;
    this.ubicaciones.set([]);
    this.ubicacionesRequest = this.ubicacionService.getActivas(almacenId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (revision !== this.revisionUbicaciones) return;
        this.cargandoUbicaciones.set(false);
        done?.();
      })
    ).subscribe({
      next: response => {
        if (!this.contextoVigente() || revision !== this.revisionUbicaciones || this.almacenId !== almacenId) return;
        if (response?.success !== true || !catalogoInventarioValido(response.data, u => u.almacenId === almacenId && typeof u.activa === 'boolean')) {
          this.ubicaciones.set([]);
          this.error.set('No fue posible verificar las ubicaciones activas.');
          return;
        }
        this.ubicaciones.set(response.data.filter(ubicacion => ubicacion.activa));
        this.ubicacionesValidas = true;
      },
      error: err => { if (revision === this.revisionUbicaciones) this.error.set(this.extraerError(err, 'No fue posible cargar las ubicaciones activas.')); }
    });
  }

  private extraerError(err: any, fallback: string): string {
    return err?.error?.message || err?.error?.title || err?.message || fallback;
  }
}
