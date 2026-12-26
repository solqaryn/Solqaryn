import { MatTooltipModule } from '@angular/material/tooltip';

import { Component, OnInit, inject, signal, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, combineLatest } from 'rxjs';
import { ApiResponse } from '../../core/models/api-response.model';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { EstadoPreparacionPedidoVenta, PreparacionPedidoVenta } from './preparacion-pedido-venta.model';
import { PreparacionPedidoVentaService } from './preparacion-pedido-venta.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

@Component({
  selector: 'app-preparaciones-pedido-venta',
  standalone: true,
  imports: [MatTooltipModule, RouterLink, MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSnackBarModule],
  template: `
    @if (!contextoVigente()) { <p role="alert">La empresa activa cambió. Vuelve a abrir la sección.</p> } @else {
    <section class="page">
      <header class="hero">
        <div>
          <p class="eyebrow">Ventas · logística</p>
          <h1>Preparación y despacho</h1>
          <p>Consulta la recogida, el empaque, el despacho y la entrega del pedido confirmado y su reserva de inventario.</p>
        </div>
        <a mat-stroked-button routerLink="/pedidos-venta"><mat-icon>shopping_bag</mat-icon> Pedidos</a>
      </header>

      <mat-card class="lookup">
        <mat-card-content>
          <form class="lookup-form" (submit)="buscar($event)">
            <mat-form-field appearance="outline">
              <mat-label>ID del pedido de venta</mat-label>
              <input matInput type="number" min="1" [value]="pedidoBuscado() ?? ''" (input)="actualizarPedido($any($event.target).value)" aria-describedby="pedido-ayuda">
              <mat-hint id="pedido-ayuda">Consulta una preparación existente o inicia una para un pedido confirmado.</mat-hint>
            </mat-form-field>
            <button mat-icon-button color="primary" type="submit" [disabled]="!pedidoBuscado() || loading() || saving()" aria-label="Consultar" title="Consultar" matTooltip="Consultar"><mat-icon aria-hidden="true">search</mat-icon></button>
          </form>
        </mat-card-content>
      </mat-card>

      @if (loading()) {
        <div class="center" role="status" aria-live="polite"><mat-spinner diameter="44"></mat-spinner><span>Cargando preparación…</span></div>
      } @else if (error()) {
        <mat-card class="empty" role="alert">
          <mat-card-content>
            <mat-icon>warehouse</mat-icon>
            <h2>{{ sinPreparacion() ? 'No hay preparación disponible' : 'No se pudo mostrar la preparación' }}</h2>
            <p data-testid="preparacion-error">{{ error() }}</p>
            @if (consultado() && !sinPreparacion()) {
              <button mat-icon-button type="button" (click)="reintentar()" aria-label="Reintentar consulta" title="Reintentar consulta" matTooltip="Reintentar consulta"><mat-icon aria-hidden="true">refresh</mat-icon></button>
            }
            @if (puedeIniciar()) {
              <button mat-icon-button color="primary" (click)="iniciar()" [disabled]="saving() || pedidoBuscado() !== consultado()" aria-label="Iniciar preparación" title="Iniciar preparación" matTooltip="Iniciar preparación"><mat-icon aria-hidden="true">play_arrow</mat-icon></button>
            }
          </mat-card-content>
        </mat-card>
      } @else if (preparacion(); as p) {
        <div class="summary">
          <mat-card><mat-card-content><span>Preparación</span><strong>PREP-{{p.id}}</strong></mat-card-content></mat-card>
          <mat-card><mat-card-content><span>Pedido</span><strong>PED-{{p.pedidoVentaId}}</strong></mat-card-content></mat-card>
          <mat-card><mat-card-content><span>Reserva</span><strong>RES-{{p.reservaInventarioId}}</strong></mat-card-content></mat-card>
          <mat-card><mat-card-content><span>Estado</span><strong>{{ nombreEstado(p.estado) }}</strong></mat-card-content></mat-card>
        </div>

        <mat-card class="workflow">
          <mat-card-header><mat-card-title>Flujo operativo</mat-card-title></mat-card-header>
          <mat-card-content>
            <ol class="steps" aria-label="Progreso de preparación">
              @for (s of pasos; track s.estado) {
                <li [class.done]="p.estado >= s.estado && p.estado !== Estado.Cancelado" [class.current]="p.estado === s.estado">
                  <span>{{s.numero}}</span><div><strong>{{s.titulo}}</strong><small>{{s.descripcion}}</small></div>
                </li>
              }
            </ol>
            @if (p.estado === Estado.Cancelado) {
              <div class="cancelled" role="status"><mat-icon>cancel</mat-icon><div><strong>Preparación cancelada</strong><span>{{p.motivoCancelacion || 'Sin motivo registrado.'}}</span></div></div>
            }
            <div class="actions">
              @if (p.estado === Estado.PendientePicking && puede('Editar')) {
                <button mat-icon-button color="primary" (click)="accion('picking')" [disabled]="saving() || pedidoBuscado() !== consultado()" aria-label="Completar picking" title="Completar picking" matTooltip="Completar picking"><mat-icon aria-hidden="true">checklist</mat-icon></button>
              }
              @if (p.estado === Estado.PickingCompletado && puede('Editar')) {
                <button mat-icon-button color="primary" (click)="accion('packing')" [disabled]="saving() || pedidoBuscado() !== consultado()" aria-label="Completar packing" title="Completar packing" matTooltip="Completar packing"><mat-icon aria-hidden="true">check_circle</mat-icon></button>
              }
              @if (p.estado === Estado.PackingCompletado && puede('Confirmar')) {
                <button mat-icon-button color="primary" (click)="accion('despachar')" [disabled]="saving() || pedidoBuscado() !== consultado()" aria-label="Marcar despachado" title="Marcar despachado" matTooltip="Marcar despachado"><mat-icon aria-hidden="true">local_shipping</mat-icon></button>
              }
              @if (p.estado === Estado.Despachado && puede('Confirmar')) {
                <button mat-icon-button color="primary" (click)="accion('entregar')" [disabled]="saving() || pedidoBuscado() !== consultado()" aria-label="Marcar entregado" title="Marcar entregado" matTooltip="Marcar entregado"><mat-icon aria-hidden="true">task_alt</mat-icon></button>
              }
              @if (p.estado < Estado.Despachado && puede('Anular')) {
                <button mat-icon-button color="warn" (click)="cancelar()" [disabled]="saving() || pedidoBuscado() !== consultado()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">cancel</mat-icon></button>
              }
            </div>
          </mat-card-content>
        </mat-card>

        <mat-card>
          <mat-card-header><mat-card-title>Detalle físico</mat-card-title></mat-card-header>
          <mat-card-content>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Variante</th><th>SKU / descripción</th><th>Almacén</th><th>Ubicación</th><th>Cantidad</th></tr></thead>
                <tbody>
                  @for (d of p.detalles; track d.id) {
                    <tr>
                      <td>#{{d.productoVarianteId}}</td>
                      <td>{{ descripcion(d) }}</td>
                      <td>ALM-{{d.almacenId}}</td>
                      <td>{{d.ubicacionAlmacenId ? ('UBI-' + d.ubicacionAlmacenId) : '—'}}</td>
                      <td>{{d.cantidadPreparar}}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5">La preparación no contiene detalles físicos.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </mat-card-content>
        </mat-card>
      }
    </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page{max-width:1180px;margin:auto;padding:16px;display:grid;gap:16px}.hero{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}.hero h1{margin:.15rem 0}.hero p{margin:.2rem 0;max-width:760px}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-weight:700;font-size:.78rem;opacity:.7}.lookup-form{display:flex;gap:12px;align-items:flex-start}.lookup-form mat-form-field{flex:1;max-width:520px}.center{display:flex;flex-direction:column;align-items:center;gap:12px;padding:40px}.empty{text-align:center}.empty mat-icon{font-size:40px;width:40px;height:40px}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.summary mat-card-content{display:flex;flex-direction:column;gap:4px}.summary span{font-size:.8rem;opacity:.7}.summary strong{font-size:1.05rem}.steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.steps li{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid var(--color-border);border-radius:10px;opacity:.62}.steps li>span{display:grid;place-items:center;width:28px;height:28px;border-radius:999px;border:1px solid currentColor;font-weight:700}.steps li div{display:flex;flex-direction:column}.steps small{opacity:.75}.steps .done,.steps .current{opacity:1}.steps .current{outline:2px solid currentColor;outline-offset:1px}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}.cancelled{display:flex;gap:10px;align-items:center;padding:14px;border:1px solid var(--color-border);border-radius:10px;margin-top:14px}.cancelled div{display:flex;flex-direction:column}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:11px;border-bottom:1px solid var(--color-border)}@media(max-width:850px){.summary,.steps{grid-template-columns:1fr 1fr}}@media(max-width:650px){.hero,.lookup-form{flex-direction:column}.summary,.steps{grid-template-columns:1fr}.lookup-form mat-form-field{width:100%}}
  `]
})
export class PreparacionesPedidoVentaComponent implements OnInit {
  private readonly svc = inject(PreparacionPedidoVentaService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();

  readonly preparacion = signal<PreparacionPedidoVenta | null>(null);
  readonly pedidoBuscado = signal<number | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  private lectura?: Subscription;
  private revision = 0;
  readonly consultado = signal<number | null>(null);
  readonly sinPreparacion = signal(false);
  readonly Estado = EstadoPreparacionPedidoVenta;
  readonly pasos = [
    { estado: EstadoPreparacionPedidoVenta.PendientePicking, numero: 1, titulo: 'Picking', descripcion: 'Preparar unidades reservadas.' },
    { estado: EstadoPreparacionPedidoVenta.PickingCompletado, numero: 2, titulo: 'Packing', descripcion: 'Validar y empacar el pedido.' },
    { estado: EstadoPreparacionPedidoVenta.Despachado, numero: 3, titulo: 'Despacho', descripcion: 'Entregar al transportista.' },
    { estado: EstadoPreparacionPedidoVenta.Entregado, numero: 4, titulo: 'Entrega', descripcion: 'Confirmar recepción final.' }
  ];

  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([path, query]) => {
      const raw = path.get('pedidoVentaId') ?? query.get('pedidoVentaId');
      const id = this.identificador(raw);
      if (id !== null && this.consultado() === id) return;
      this.pedidoBuscado.set(id);
      if (id !== null) this.cargar(id);
      else {
        this.reiniciar(null);
        if (raw !== null) this.error.set('Identificador de pedido inválido.');
      }
    });
  }

  contextoVigente(): boolean { return !this.destroyRef.destroyed && !!this.contextoInicial && this.contextoInicial === this.tenant.contextoVerificado(); }
  puede(accion: string): boolean { return this.contextoVigente() && this.permisos.puede('Ventas', accion); }

  private identificador(raw: string | null): number | null {
    if (raw === null || !/^[1-9][0-9]{0,9}$/.test(raw)) return null;
    const n = Number(raw);
    return n <= 2147483647 ? n : null;
  }

  actualizarPedido(raw: string): void { this.pedidoBuscado.set(this.identificador(raw)); }

  buscar(event: Event): void {
    event.preventDefault();
    const id = this.pedidoBuscado();
    if (id === null || this.saving()) return;
    if (this.consultado() === id) this.cargar(id);
    else void this.router.navigate(['/pedidos-venta', id, 'preparacion']);
  }

  reintentar(): void {
    const id = this.consultado();
    if (id !== null && !this.saving() && id === this.pedidoBuscado()) this.cargar(id);
  }

  puedeIniciar(): boolean {
    return this.sinPreparacion() && this.consultado() !== null &&
      this.pedidoBuscado() === this.consultado() && this.puede('Ver') && this.puede('Crear');
  }

  private reiniciar(id: number | null): number {
    const revision = ++this.revision;
    this.lectura?.unsubscribe();
    this.consultado.set(id);
    this.loading.set(false);
    this.saving.set(false);
    this.error.set(null);
    this.sinPreparacion.set(false);
    this.preparacion.set(null);
    return revision;
  }

  private valida(data: PreparacionPedidoVenta | null | undefined, pedido: number, id?: number): data is PreparacionPedidoVenta {
    return !!data && data.pedidoVentaId === pedido && this.identificador(String(data.id)) !== null &&
      (id === undefined || data.id === id) && [1, 2, 3, 4, 5, 6].includes(data.estado) && Array.isArray(data.detalles);
  }

  private cargar(id: number): void {
    const revision = this.reiniciar(id);
    if (!this.puede('Ver')) { this.error.set('No tienes permiso para consultar la preparación.'); return; }
    this.loading.set(true);
    const fallo = (mensaje: string, vacio = false) => {
      if (revision !== this.revision || !this.contextoVigente()) return;
      this.loading.set(false);
      this.error.set(mensaje);
      this.sinPreparacion.set(vacio);
    };
    this.lectura = this.svc.getByPedidoVentaId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (revision !== this.revision || !this.contextoVigente()) return;
        if (r?.success !== true || !this.valida(r.data, id)) {
          fallo('No se pudo verificar la preparación. Vuelve a consultar.'); return;
        }
        this.preparacion.set(r.data);
        this.loading.set(false);
      },
      error: e => {
        if (e?.status === 404) fallo('No existe una preparación para este pedido.', true);
        else if (e?.status === 401 || e?.status === 403) fallo('No tienes permiso para consultar la preparación.');
        else fallo('No fue posible consultar la preparación. Vuelve a intentar.');
      },
      complete: () => { if (revision === this.revision && this.loading()) fallo('La consulta terminó sin un resultado verificable.'); }
    });
  }

  async iniciar(): Promise<void> {
    const pedido = this.consultado();
    if (pedido === null || !this.puedeIniciar() || this.saving()) return;
    await this.confirmarAccion('Iniciar preparación', 'Se creará la preparación del pedido consultado.', () => this.consultado() === pedido && this.puedeIniciar() && !this.saving(),
      () => this.mutar(() => this.svc.iniciar(pedido), pedido, EstadoPreparacionPedidoVenta.PendientePicking, 'Preparación iniciada.'));
  }

  private async confirmarAccion(titulo: string, mensaje: string, vigente: () => boolean, ejecutar: () => void): Promise<void> {
    if (this.saving() || !this.contextoVigente()) return;
    const revision = this.revision;
    this.saving.set(true);
    let aceptada = false;
    try {
      aceptada = await this.alerts.confirmar({titulo, mensaje, confirmarTexto: titulo, cancelarTexto: 'Cancelar'});
    } catch {
      return;
    } finally {
      if (!this.destroyRef.destroyed && revision === this.revision) this.saving.set(false);
    }
    if (!aceptada || revision !== this.revision || !this.contextoVigente() || !vigente()) return;
    ejecutar();
  }

  async accion(tipo: 'picking' | 'packing' | 'despachar' | 'entregar'): Promise<void> {
    const p = this.preparacion();
    if (!p || !this.puedeActuar(p)) return;
    const e = EstadoPreparacionPedidoVenta;
    const opciones = {
      picking: { desde:e.PendientePicking, hasta:e.PickingCompletado, permiso:'Editar', fn:()=>this.svc.completarPicking(p.id) },
      packing: { desde:e.PickingCompletado, hasta:e.PackingCompletado, permiso:'Editar', fn:()=>this.svc.completarPacking(p.id) },
      despachar: { desde:e.PackingCompletado, hasta:e.Despachado, permiso:'Confirmar', fn:()=>this.svc.despachar(p.id) },
      entregar: { desde:e.Despachado, hasta:e.Entregado, permiso:'Confirmar', fn:()=>this.svc.entregar(p.id) }
    };
    const op = opciones[tipo];
    if (!op || p.estado !== op.desde || !this.puede(op.permiso)) return;
    const titulos = {picking:'Completar picking',packing:'Completar packing',despachar:'Despachar pedido',entregar:'Confirmar entrega'};
    await this.confirmarAccion(titulos[tipo], 'Se registrará la transición de la preparación consultada.',
      () => this.preparacion() === p && this.puedeActuar(p) && p.estado === op.desde && this.puede(op.permiso),
      () => this.mutar(op.fn, p.pedidoVentaId, op.hasta, 'Estado actualizado correctamente.', p.id));
  }

  private puedeActuar(p: PreparacionPedidoVenta): boolean {
    return !this.saving() && !this.loading() && this.puede('Ver') &&
      this.pedidoBuscado() === p.pedidoVentaId && this.consultado() === p.pedidoVentaId;
  }

  async cancelar(): Promise<void> {
    const p = this.preparacion();
    if (!p || !this.puedeActuar(p) || p.estado >= EstadoPreparacionPedidoVenta.Despachado || !this.puede('Anular')) return;
    const revision = this.revision;
    this.saving.set(true);
    let motivo: string | null | undefined;
    try {
      motivo = await this.alerts.solicitarTexto({
        titulo: 'Cancelar preparación',
        mensaje: 'La preparación se marcará como cancelada y dejará de avanzar en el despacho.',
        detalle: 'Indica un motivo trazable para la auditoría.',
        tipo: 'peligro',
        entrada: { etiqueta: 'Motivo de cancelación', requerida: true },
        confirmarTexto: 'Cancelar preparación'
      });
    } catch {
      return;
    } finally {
      if (!this.destroyRef.destroyed && revision === this.revision) this.saving.set(false);
    }
    if (this.destroyRef.destroyed || revision !== this.revision || !motivo?.trim() ||
        this.preparacion() !== p || !this.puedeActuar(p) || !this.puede('Anular')) return;
    const motivoConfirmado = motivo.trim();
    this.mutar(() => this.svc.cancelar(p.id, motivoConfirmado), p.pedidoVentaId, EstadoPreparacionPedidoVenta.Cancelado, 'Preparación cancelada.', p.id);
  }

  private mutar(solicitud: () => Observable<ApiResponse<PreparacionPedidoVenta>>, pedido: number,
      esperado: EstadoPreparacionPedidoVenta, mensaje: string, id?: number): void {
    if (!this.contextoVigente()) return;
    const revision = this.revision;
    this.saving.set(true);
    const noVerificado = () => {
      if (revision !== this.revision || !this.saving() || !this.contextoVigente()) return;
      this.saving.set(false);
      this.preparacion.set(null);
      this.sinPreparacion.set(false);
      this.error.set('No se pudo verificar la operación. Vuelve a consultar antes de repetirla.');
    };
    solicitud().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (revision !== this.revision || !this.saving() || !this.contextoVigente()) return;
        if (r?.success !== true || !this.valida(r.data, pedido, id) || r.data.estado !== esperado) {
          noVerificado(); return;
        }
        this.preparacion.set(r.data);
        this.sinPreparacion.set(false);
        this.error.set(null);
        this.saving.set(false);
        this.snack.open(mensaje,'Cerrar',{duration:3000});
      },
      error: noVerificado,
      complete: noVerificado
    });
  }

  nombreEstado(estado: EstadoPreparacionPedidoVenta): string {
    return ({1:'Pendiente de picking',2:'Picking completado',3:'Packing completado',4:'Despachado',5:'Entregado',6:'Cancelado'} as Record<number,string>)[estado] ?? String(estado);
  }

  descripcion(d: PreparacionPedidoVenta['detalles'][number]): string {
    return [d.productoSkuSnapshot, d.productoMarcaSnapshot, d.productoModeloSnapshot, d.productoColorSnapshot, d.productoTallaSnapshot].filter(Boolean).join(' · ') || `Variante #${d.productoVarianteId}`;
  }
}
