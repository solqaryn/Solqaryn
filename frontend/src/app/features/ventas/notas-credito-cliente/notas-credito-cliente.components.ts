import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, catchError, map, of, startWith, switchMap } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { NotaCreditoClienteService } from './nota-credito-cliente.service';
import { CreateNotaCreditoCliente, NotaCreditoCliente } from './nota-credito-cliente.model';

function idValido(id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2_147_483_647;
}

function montoValido(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 &&
    Number.isSafeInteger(Math.round(value * 10_000)) && /^\d+(?:\.\d{1,4})?$/.test(String(value));
}

const PANEL_STYLES = `
  :host{display:block}.page{max-width:980px;margin:0 auto;padding:24px}.hero{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;margin-bottom:20px}.hero h1{margin:0 0 6px}.muted{color:var(--text-secondary,#667085)}.card{background:var(--surface,#fff);border:1px solid rgba(127,127,127,.22);border-radius:16px;padding:20px;box-shadow:0 10px 30px rgba(15,23,42,.06)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.field{display:flex;flex-direction:column;gap:6px}.field.full{grid-column:1/-1}label{font-weight:600}input,textarea{border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:11px 12px;font:inherit;background:transparent;color:inherit}textarea{min-height:96px;resize:vertical}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}.btn{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:10px;padding:10px 14px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}.btn.primary{background:#2563eb;color:#fff}.btn.secondary{background:rgba(127,127,127,.12);color:inherit}.btn:disabled{opacity:.55;cursor:not-allowed}.alert{margin-top:14px;padding:12px 14px;border-radius:10px;background:#fff1f2;color:#9f1239}.facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.fact{padding:12px;border-radius:10px;background:rgba(127,127,127,.08)}.fact strong{display:block;font-size:.82rem;color:var(--text-secondary,#667085);margin-bottom:4px}@media(max-width:720px){.page{padding:16px}.hero{flex-direction:column}.grid,.facts{grid-template-columns:1fr}.field.full{grid-column:auto}}
`;

@Component({
  selector: 'app-notas-credito-cliente-home',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="page">
      <div class="hero">
        <div>
          <h1>Notas de crédito de cliente</h1>
          <p class="muted">Consulta una nota existente por su identificador o registra una nueva contra una factura autorizada.</p>
        </div>
        @if (permisos.puede('Ventas','Crear')) {
          <a class="btn primary" routerLink="/notas-credito-cliente/nueva">Nueva nota</a>
        }
      </div>
      <div class="card">
        <form (ngSubmit)="consultar()" class="grid">
          <div class="field full">
            <label for="nota-id">Identificador de la nota</label>
            <input id="nota-id" name="notaId" type="number" min="1" max="2147483647" step="1" required [(ngModel)]="notaId" autocomplete="off">
          </div>
          <div class="actions field full">
            <button class="btn primary" type="submit" [disabled]="!consultaValida">Consultar</button>
          </div>
        </form>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [PANEL_STYLES]
})
export class NotasCreditoClienteHomeComponent {
  notaId?: number;
  constructor(private readonly router: Router, public readonly permisos: PermisosRuntimeService) {}
  get consultaValida(): boolean { return idValido(this.notaId); }
  consultar(): void {
    if (idValido(this.notaId)) void this.router.navigate(['/notas-credito-cliente', this.notaId]);
  }
}

@Component({
  selector: 'app-nota-credito-cliente-detail',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    <section class="page">
      <div class="hero">
        <div><h1>Detalle de nota de crédito</h1><p class="muted">Información registrada en la nota.</p></div>
        <a class="btn secondary" routerLink="/notas-credito-cliente">Volver</a>
      </div>
      @if (cargando) { <div class="card" role="status">Cargando nota…</div> }
      @if (error) { <div class="alert" role="alert">{{ error }} @if (reintentable) { <button class="btn secondary" type="button" (click)="reintentar()">Reintentar consulta</button> }</div> }
      @if (nota; as n) {
        <article class="card facts" aria-label="Detalle de la nota de crédito">
          <div class="fact"><strong>ID</strong>{{ n.id }}</div>
          <div class="fact"><strong>Factura</strong>{{ n.facturaId }}</div>
          <div class="fact"><strong>Venta</strong>{{ n.ventaId }}</div>
          <div class="fact"><strong>Moneda</strong>{{ n.moneda }}</div>
          <div class="fact"><strong>Monto crédito</strong>{{ n.montoCredito | number:'1.2-4' }}</div>
          <div class="fact"><strong>Creada</strong>{{ n.fechaCreacion | date:'medium' }}</div>
          <div class="fact full"><strong>Motivo</strong>{{ n.motivo }}</div>
          @if (n.observaciones) { <div class="fact full"><strong>Observaciones</strong>{{ n.observaciones }}</div> }
          @if (n.creadoPorNombreUsuario) { <div class="fact full"><strong>Creada por</strong>{{ n.creadoPorNombreUsuario }}</div> }
        </article>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [PANEL_STYLES]
})
export class NotaCreditoClienteDetailComponent implements OnInit {
  nota?: NotaCreditoCliente;
  cargando = true;
  error = '';
  reintentable = false;
  private readonly destroyRef = inject(DestroyRef);
  private readonly recargar = new Subject<void>();
  constructor(private readonly route: ActivatedRoute, private readonly service: NotaCreditoClienteService) {}
  ngOnInit(): void {
    this.route.paramMap.pipe(
      switchMap(params => {
        const valor = params.get('id') ?? '';
        const id = /^[0-9]+$/.test(valor) ? Number(valor) : NaN;
        if (!idValido(id)) return of({ cargando: false, error: 'Identificador de nota inválido.', reintento: false });
        return this.recargar.pipe(startWith(undefined), switchMap(() => this.service.getById(id).pipe(
          map(r => r?.success === true && r.data?.id === id && idValido(r.data.facturaId) && idValido(r.data.ventaId)
            ? { cargando: false, nota: r.data, error: '', reintento: false }
            : { cargando: false, error: 'No fue posible verificar la nota de crédito.', reintento: true }),
          catchError((e: unknown) => {
            const status = e instanceof HttpErrorResponse ? e.status : 0;
            if (status === 404) return of({ cargando: false, error: 'Nota de crédito no encontrada.', reintento: false });
            if (status === 401 || status === 403) return of({ cargando: false, error: 'No tienes acceso a esta nota de crédito.', reintento: false });
            return of({ cargando: false, error: 'No fue posible cargar la nota de crédito.', reintento: true });
          }),
          startWith({ cargando: true, error: '', reintento: false })
        )));
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(estado => {
      this.nota = 'nota' in estado ? estado.nota as NotaCreditoCliente : undefined;
      this.cargando = estado.cargando;
      this.error = estado.error;
      this.reintentable = estado.reintento;
    });
  }
  reintentar(): void { if (this.reintentable) this.recargar.next(); }
}

@Component({
  selector: 'app-nota-credito-cliente-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="page">
      <div class="hero">
        <div>
          <h1>Nueva nota de crédito de cliente</h1>
          <p class="muted">Registra únicamente los campos autorizados por el API. La moneda y la venta se derivan de la factura origen.</p>
        </div>
        <a class="btn secondary" routerLink="/notas-credito-cliente">Cancelar</a>
      </div>
      <form class="card grid" (ngSubmit)="guardar()" #form="ngForm">
        <div class="field">
          <label for="factura-id">Factura</label>
          <input id="factura-id" name="facturaId" type="number" min="1" max="2147483647" step="1" required [(ngModel)]="dto.facturaId" [disabled]="guardando || incierto">
        </div>
        <div class="field">
          <label for="monto">Monto de crédito</label>
          <input id="monto" name="montoCredito" type="number" min="0.0001" step="0.0001" required [(ngModel)]="dto.montoCredito" [disabled]="guardando || incierto">
        </div>
        <div class="field full">
          <label for="motivo">Motivo</label>
          <input id="motivo" name="motivo" maxlength="500" required [(ngModel)]="dto.motivo" [disabled]="guardando || incierto">
        </div>
        <div class="field full">
          <label for="observaciones">Observaciones <span class="muted">(opcional)</span></label>
          <textarea id="observaciones" name="observaciones" maxlength="1000" [(ngModel)]="dto.observaciones" [disabled]="guardando || incierto"></textarea>
        </div>
        @if (error) { <div class="alert field full" role="alert">{{ error }}</div> }
        <div class="actions field full">
          <button class="btn primary" type="submit" [disabled]="guardando || incierto || form.invalid">{{ guardando ? 'Guardando…' : 'Crear nota' }}</button>
        </div>
      </form>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [PANEL_STYLES]
})
export class NotaCreditoClienteFormComponent {
  dto: CreateNotaCreditoCliente = { facturaId: 0, montoCredito: 0, motivo: '', observaciones: '' };
  guardando = false;
  incierto = false;
  error = '';
  private readonly destroyRef = inject(DestroyRef);
  constructor(private readonly service: NotaCreditoClienteService, private readonly router: Router) {}
  guardar(): void {
    if (this.guardando || this.incierto) return;
    const payload: CreateNotaCreditoCliente = {
      facturaId: this.dto.facturaId,
      montoCredito: this.dto.montoCredito,
      motivo: this.dto.motivo?.trim() ?? '',
      observaciones: this.dto.observaciones?.trim() || null
    };
    if (!idValido(payload.facturaId) || !montoValido(payload.montoCredito) ||
        !payload.motivo || payload.motivo.length > 500 || (payload.observaciones?.length ?? 0) > 1000) {
      this.error = 'Completa factura, motivo y monto válido de hasta cuatro decimales.';
      return;
    }
    this.guardando = true;
    this.error = '';
    this.service.create(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (r?.success === true && idValido(r.data?.id) && r.data.facturaId === payload.facturaId &&
            r.data.montoCredito === payload.montoCredito && idValido(r.data.ventaId)) {
          const id = r.data.id;
          void this.router.navigate(['/notas-credito-cliente', id]).then(
            ok => { if (!ok) this.mostrarGuardado(id); },
            () => this.mostrarGuardado(id)
          );
        } else this.bloquearReenvio();
      },
      error: (e: unknown) => {
        if (e instanceof HttpErrorResponse && [400, 401, 403, 404, 422].includes(e.status)) {
          this.guardando = false;
          this.error = 'No fue posible crear la nota de crédito. Revisa la factura y los datos ingresados.';
        } else this.bloquearReenvio();
      }
    });
  }
  private mostrarGuardado(id: number): void {
    this.guardando = false;
    this.incierto = true;
    this.error = 'Nota creada con ID ' + id + '. Consúltala con ese identificador.';
  }
  private bloquearReenvio(): void {
    this.guardando = false;
    this.incierto = true;
    this.error = 'No se pudo confirmar si la nota fue creada. Verifica el resultado antes de volver a enviarla.';
  }
}
