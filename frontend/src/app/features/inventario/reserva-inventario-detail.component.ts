import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { defaultIfEmpty, finalize, map, switchMap, takeWhile, timer, type Subscription } from 'rxjs';
import { documentoInventarioValido } from './contexto-listado-inventario';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ReservaInventario } from '../../core/models/reserva-inventario.model';
import { ReservaInventarioService } from '../../services/reserva-inventario.service';

@Component({
  selector: 'app-reserva-inventario-detail',
  standalone: true,
  imports: [FechaRegionalPipe, MatTooltipModule, MatDialogModule, CommonModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <div [class.app-dialog-layout]="!!editor.ref">
      @if (editor.ref) { <h2 mat-dialog-title id="reserva-title">{{ reserva?.numero || 'Reserva' }}</h2> }
      <div [class.app-dialog-layout__body]="!!editor.ref">
    <section class="page" [class.modal-page]="!!editor.ref" aria-labelledby="reserva-title">
      <header class="header">
        <div>@if (!editor.ref) { <button mat-button type="button" (click)="volver()"><mat-icon>arrow_back</mat-icon>Reservas</button> }<p class="eyebrow">Inventario empresarial</p>@if (!editor.ref) { <h1 id="reserva-title">{{ reserva?.numero || 'Reserva' }}</h1> }</div>
        @if (reserva) {
          <div class="actions">
            @if (puedeEditar && reserva.estado === 'Borrador') {
              <button mat-icon-button type="button" (click)="editar()" aria-label="Editar" title="Editar" matTooltip="Editar"><mat-icon aria-hidden="true">edit</mat-icon></button>
            }
            @if (puedeConfirmar && reserva.estado === 'Borrador') {
              <button mat-icon-button color="primary" type="button" [disabled]="procesando || editor.pendiente()" (click)="activar()" aria-label="Activar" title="Activar" matTooltip="Activar"><mat-icon aria-hidden="true">check_circle</mat-icon></button>
            }
            @if (puedeConfirmar && reserva.estado === 'Activa') {
              <button mat-icon-button color="primary" type="button" [disabled]="procesando || editor.pendiente()" (click)="consumir()" aria-label="Consumir" title="Consumir" matTooltip="Consumir"><mat-icon aria-hidden="true">check_circle</mat-icon></button>
            }
            @if (puedeAnular && reserva.estado === 'Activa') {
              <button mat-icon-button type="button" [disabled]="procesando || editor.pendiente()" (click)="liberar()" aria-label="Liberar" title="Liberar" matTooltip="Liberar"><mat-icon aria-hidden="true">lock_open</mat-icon></button>
            }
            @if (puedeCambiarEstado && reserva.estado === 'Activa') {
              <button mat-icon-button type="button" [disabled]="procesando || editor.pendiente() || !reservaPuedeExpirar" [attr.aria-disabled]="procesando || editor.pendiente() || !reservaPuedeExpirar" [title]="reservaPuedeExpirar ? 'Marcar reserva como expirada' : 'Disponible cuando alcance su fecha de expiración'" (click)="expirar()" aria-label="Expirar" matTooltip="Expirar"><mat-icon aria-hidden="true">schedule</mat-icon></button>
            }
            @if (puedeAnular && (reserva.estado === 'Borrador' || reserva.estado === 'Activa')) {
              <button mat-icon-button color="warn" type="button" [disabled]="procesando || editor.pendiente()" (click)="cancelar()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">cancel</mat-icon></button>
            }
          </div>
        }
      </header>
    
      @if (loading) {
        <div class="state"><mat-spinner diameter="36"></mat-spinner><span>Cargando reserva…</span></div>
      }
      @if (!loading && error) {
        <div class="state error" role="alert"><mat-icon>error_outline</mat-icon><span>{{ error }}</span><button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
      }
    
      @if (!loading && reserva; as item) {
        <section class="summary">
          <div><span>Estado</span><strong>{{ item.estado }}</strong></div><div><span>Venta</span><strong>{{ item.ventaId ? ('#' + item.ventaId) : 'Sin venta' }}</strong></div><div><span>Creada</span><strong>{{ item.fechaCreacion | fechaRegional:'short' }}</strong></div><div><span>Expira</span><strong>{{ item.fechaExpiracion ? (item.fechaExpiracion | fechaRegional:'short') : 'Sin expiración' }}</strong></div>
        </section>
        @if (mensaje) {
          <div class="message" role="status">{{ mensaje }}</div>
        }
        <div class="table-wrap app-table-shell" role="region" tabindex="0" aria-label="Detalle de reservas"><table class="app-data-table"><thead><tr><th>SKU / variante</th><th>Almacén</th><th>Ubicación</th><th>Reservado</th><th>Consumido</th><th>Pendiente</th></tr></thead><tbody>@for (detalle of item.detalles; track detalle) {
        <tr><td><strong>{{ detalle.productoSku || ('Variante #' + detalle.productoVarianteId) }}</strong><small>{{ descripcionProducto(detalle) }}</small></td><td>#{{ detalle.almacenId }}</td><td>{{ detalle.ubicacionAlmacenId ? ('#' + detalle.ubicacionAlmacenId) : 'Sin ubicación' }}</td><td>{{ detalle.cantidadReservada }}</td><td>{{ detalle.cantidadConsumida }}</td><td>{{ detalle.cantidadReservada - detalle.cantidadConsumida }}</td></tr>
      }</tbody></table></div>
      @if (item.motivoLiberacion || item.motivoCancelacion) {
        <section class="audit"><strong>Trazabilidad</strong>@if (item.motivoLiberacion) {
        <p>Liberación: {{ item.motivoLiberacion }}</p>
        }@if (item.motivoCancelacion) {
        <p>Cancelación: {{ item.motivoCancelacion }}</p>
      }</section>
    }
    }
    </section>
    
      </div>
      @if (editor.ref) { <mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="volver()" [disabled]="procesando || editor.pendiente()" aria-label="Cerrar detalle" title="Cerrar detalle" matTooltip="Cerrar detalle"><mat-icon aria-hidden="true">close</mat-icon></button></mat-dialog-actions> }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.modal-page{padding:0;min-width:0}.page{padding:24px;display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:20px}.header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.header h1{margin:4px 0}.eyebrow{margin:12px 0 0;text-transform:uppercase;letter-spacing:.08em;font-size:.72rem;font-weight:700;color:var(--primary,#3f51b5)}.actions{display:flex;flex-wrap:wrap;gap:8px}.actions mat-icon{margin-right:5px}.state{min-height:180px;display:flex;align-items:center;justify-content:center;gap:12px;border:1px dashed #d0d5dd;border-radius:12px}.state.error{color:#b42318}.summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.summary div,.audit{min-width:0;overflow-wrap:anywhere;padding:14px;border:1px solid #e4e7ec;border-radius:12px;background:#fff}.summary span{display:block;color:#667085;font-size:.78rem;margin-bottom:4px}.message{padding:12px;border-radius:10px;background:#ecfdf3;color:#027a48}.table-wrap{overflow:auto;border:1px solid #e4e7ec;border-radius:12px}table{width:100%;border-collapse:collapse;min-width:780px}th,td{padding:14px 16px;text-align:left;border-bottom:1px solid #eaecf0}th{font-size:.78rem;text-transform:uppercase;color:#667085;background:#f9fafb}td small{display:block;color:#667085;margin-top:3px}.audit p{margin:6px 0 0;color:#475467}@media(max-width:800px){.page{padding:16px}.header{flex-direction:column}.summary{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.summary{grid-template-columns:1fr}}`]
})
export class ReservaInventarioDetailComponent implements OnInit {
  readonly editor = crearEditorInstitucional('MovimientosInventario');
  private _reserva: ReservaInventario | null = null;
  get reserva(): ReservaInventario | null { return this.editor.valido('Ver') ? this._reserva : null; }
  private consulta?: Subscription;
  private expiracion?: Subscription;
  private readonly ahora = signal(Date.now());
  private readonly estadosValidos = ['Borrador', 'Activa', 'Consumida', 'Liberada', 'Expirada', 'Cancelada'];
  loading = false;
  procesando = false;
  error = '';
  mensaje = '';
  private id = 0;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly service: ReservaInventarioService,
    private readonly permisos: PermisosRuntimeService
  ) {}
  ngOnInit(): void { if (!this.editor.valido('Ver')) { this.loading = false; this.error = 'Registro no autorizado.'; return; } this.id = Number((this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id'))); if (!Number.isInteger(this.id) || this.id <= 0) { this.error = 'Identificador de reserva inválido.'; return; } this.cargar(); }
  get puedeEditar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Editar'); }
  get puedeConfirmar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Confirmar'); }
  get puedeAnular(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Anular'); }
  get puedeCambiarEstado(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'CambiarEstado'); }
  get reservaPuedeExpirar(): boolean {
    if (this.reserva?.estado !== 'Activa' || !this.reserva.fechaExpiracion) return false;
    const expiracion = this.instantePersistido(this.reserva.fechaExpiracion);
    return Number.isFinite(expiracion) && expiracion <= Math.max(this.ahora(), Date.now());
  }

  cargar(): void {
    if (this.procesando || this.editor.pendiente()) return;
    this.consulta?.unsubscribe();
    this.mostrarReserva(null);
    this.error = '';
    this.mensaje = '';
    if (!this.editor.valido('Ver') || !Number.isSafeInteger(this.id) || this.id <= 0) {
      this.loading = false; this.error = 'Registro no autorizado o inválido.'; return;
    }
    this.loading = true;
    this.consulta = this.service.getById(this.id).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.loading = false)).subscribe({
      next: r => {
        if (!this.editor.valido('Ver')) return;
        if (r?.success !== true || !documentoInventarioValido(r.data, this.id, this.estadosValidos)) {
          this.error = 'No se pudo verificar la reserva solicitada.'; return;
        }
        this.mostrarReserva(r.data);
      },
      error: () => { if (this.editor.valido('Ver')) this.error = 'No se pudo cargar la reserva.'; }
    });
  }
  async activar(): Promise<void> {
    if (this.procesando || this.loading || this.editor.pendiente() || !(this.reserva?.estado === 'Borrador')) return;
    const confirmado = await this.editor.confirmar('Confirmar', {
      titulo: 'Activar reserva',
      mensaje: '¿Activar esta reserva y bloquear stock disponible?',
      tipo: 'advertencia',
      confirmarTexto: 'Activar'
    });
    if (confirmado && (this.reserva?.estado === 'Borrador')) this.ejecutar(() => this.service.activar(this.id), 'Reserva activada.', 'Activa', 'Confirmar');
  }

  async consumir(): Promise<void> {
    if (this.procesando || this.loading || this.editor.pendiente() || !(this.reserva?.estado === 'Activa')) return;
    const confirmado = await this.editor.confirmar('Confirmar', {
      titulo: 'Consumir reserva',
      mensaje: '¿Consumir definitivamente esta reserva?',
      tipo: 'advertencia',
      confirmarTexto: 'Consumir'
    });
    if (confirmado && (this.reserva?.estado === 'Activa')) this.ejecutar(() => this.service.consumir(this.id), 'Reserva consumida.', 'Consumida', 'Confirmar');
  }

  async expirar(): Promise<void> {
    if (this.procesando || this.loading || this.editor.pendiente() || this.reserva?.estado !== 'Activa') return;
    if (!this.reservaPuedeExpirar) {
      this.error = 'La reserva todavía no alcanzó su fecha de expiración.';
      return;
    }
    const confirmado = await this.editor.confirmar('CambiarEstado', {
      titulo: 'Expirar reserva',
      mensaje: '¿Marcar esta reserva como expirada y liberar el stock?',
      tipo: 'advertencia',
      confirmarTexto: 'Expirar'
    });
    if (confirmado && (this.reserva?.estado === 'Activa' && this.reservaPuedeExpirar)) this.ejecutar(() => this.service.expirar(this.id), 'Reserva expirada.', 'Expirada', 'CambiarEstado');
  }

  async liberar(): Promise<void> {
    if (this.procesando || this.loading || this.editor.pendiente() || !(this.reserva?.estado === 'Activa')) return;
    const motivo = await this.editor.solicitarTexto('Anular', {
      titulo: 'Liberar reserva',
      mensaje: 'Indica el motivo para liberar la reserva y devolver el stock disponible.',
      tipo: 'advertencia',
      confirmarTexto: 'Liberar',
      entrada: { etiqueta: 'Motivo de liberación', requerida: true }
    });
    if (motivo && (this.reserva?.estado === 'Activa')) this.ejecutar(() => this.service.liberar(this.id, motivo), 'Reserva liberada.', 'Liberada', 'Anular');
  }

  async cancelar(): Promise<void> {
    if (this.procesando || this.loading || this.editor.pendiente() || !(!!this.reserva && ['Borrador', 'Activa'].includes(this.reserva.estado))) return;
    const motivo = await this.editor.solicitarTexto('Anular', {
      titulo: 'Cancelar reserva',
      mensaje: 'Indica el motivo de cancelación. Esta acción no se puede deshacer.',
      tipo: 'peligro',
      confirmarTexto: 'Cancelar reserva',
      entrada: { etiqueta: 'Motivo de cancelación', requerida: true }
    });
    if (motivo && (!!this.reserva && ['Borrador', 'Activa'].includes(this.reserva.estado))) this.ejecutar(() => this.service.cancelar(this.id, motivo), 'Reserva cancelada.', 'Cancelada', 'Anular');
  }
  async editar(): Promise<void> { if (this.procesando || this.loading || this.editor.pendiente() || this.reserva?.estado !== 'Borrador' || !this.editor.valido('Editar')) return; if (this.editor.ref) { if (await this.editor.abrir(() => import('./reserva-inventario-form.component').then(m => m.ReservaInventarioFormComponent), 'xl', 'Editar', this.id)) this.cargar(); } else {
      const actual = this.reserva;
      const id = this.id;
      const confirmado = await this.editor.confirmar('Editar', datosConfirmacionInstitucional(
        'editar', 'Registro seleccionado', 'Se abrirá la edición sin registrar cambios.'));
      if (!confirmado || this.procesando || this.loading || this.editor.pendiente() ||
        this.id !== id || this.reserva !== actual || actual?.estado !== 'Borrador' || !this.editor.valido('Editar')) return;
      void this.router.navigate(['/inventario/reservas', id, 'editar']);
    }
  }
  volver(): void { if (this.procesando || this.editor.pendiente()) return; if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/inventario/reservas']); }
  descripcionProducto(d: ReservaInventario['detalles'][number]): string { return [d.productoMarca, d.productoModelo, d.productoColor, d.productoTalla].filter(Boolean).join(' · '); }
  private ejecutar(factory: () => ReturnType<ReservaInventarioService['activar']>, ok: string, estado: string, permiso: string): void {
    const anterior = this.reserva;
    if (this.procesando || this.loading || this.editor.pendiente() || !anterior || !this.editor.valido(permiso)) return;
    this.procesando = true;
    this.error = '';
    this.mensaje = '';
    const vigente = () => this.editor.valido('Ver') && this.editor.valido(permiso);
    factory().pipe(
      switchMap(r => {
        if (!vigente() || r?.success !== true || !documentoInventarioValido(r.data, this.id, [estado]) ||
            !this.alcanceCoincide(anterior, r.data, estado)) throw new Error('Resultado de reserva no verificable.');
        return this.service.getById(this.id);
      }),
      defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef),
      finalize(() => this.procesando = false)
    ).subscribe({
      next: r => {
        if (!vigente() || r?.success !== true || !documentoInventarioValido(r.data, this.id, [estado]) ||
            !this.alcanceCoincide(anterior, r.data, estado)) {
          this.invalidarOperacion(); return;
        }
        this.mostrarReserva(r.data);
        this.mensaje = ok;
      },
      error: () => this.invalidarOperacion()
    });
  }

  private alcanceCoincide(anterior: ReservaInventario, actual: ReservaInventario, estado: string): boolean {
    return actual.numero === anterior.numero && (actual.ventaId ?? null) === (anterior.ventaId ?? null) &&
      (actual.fechaExpiracion == null ? null : this.instantePersistido(actual.fechaExpiracion)) ===
        (anterior.fechaExpiracion == null ? null : this.instantePersistido(anterior.fechaExpiracion)) &&
      actual.detalles.length === anterior.detalles.length && anterior.detalles.every(linea =>
        actual.detalles.some(d => d.id === linea.id && d.productoVarianteId === linea.productoVarianteId &&
          d.almacenId === linea.almacenId && (d.ubicacionAlmacenId ?? null) === (linea.ubicacionAlmacenId ?? null) &&
          d.cantidadReservada === linea.cantidadReservada &&
          d.cantidadConsumida === (estado === 'Consumida' ? linea.cantidadReservada : linea.cantidadConsumida)));
  }

  private instantePersistido(value: string): number {
    return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + 'Z');
  }

  private mostrarReserva(reserva: ReservaInventario | null): void {
    this.expiracion?.unsubscribe();
    this._reserva = reserva;
    const ahora = Date.now();
    this.ahora.set(ahora);
    const vencimiento = reserva?.fechaExpiracion ? this.instantePersistido(reserva.fechaExpiracion) : NaN;
    if (reserva?.estado === 'Activa' && Number.isFinite(vencimiento) && vencimiento > ahora) {
      this.expiracion = timer(1000, 1000).pipe(
        map(() => Date.now()),
        takeWhile(fecha => fecha < vencimiento && this.editor.valido('Ver'), true),
        takeUntilDestroyed(this.editor.destroyRef)
      ).subscribe(fecha => this.ahora.set(fecha));
    }
  }

  private invalidarOperacion(): void {
    this.mostrarReserva(null);
    this.mensaje = '';
    this.error = 'No se pudo verificar el resultado de la operación. Consulta nuevamente el registro antes de continuar.';
  }
}
