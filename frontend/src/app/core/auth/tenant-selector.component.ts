import { Component, DestroyRef, EventEmitter, OnInit, Output, ChangeDetectionStrategy, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TimeoutError, finalize, map, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TenantContextService } from './tenant-context.service';
import { TenantPreferenceService } from './tenant-preference.service';

@Component({
  selector: 'app-tenant-selector',
  standalone: true,
  imports: [FormsModule],
  host: { '(window:storage)': 'alCambiarSesionCompartida($event)' },
  template: `
    <section class="tenant-card" aria-labelledby="tenant-title">
      <div class="tenant-icon" aria-hidden="true">🏢</div>
      <h1 id="tenant-title">Selecciona tu empresa</h1>
      <p class="tenant-help">
        El acceso se habilita únicamente después de que el servidor confirme tu membresía activa.
      </p>

      <form (ngSubmit)="activarEmpresa()" novalidate>
        <label for="empresa-id">Empresa autorizada</label>
        <select
          id="empresa-id"
          name="empresaId"
          required
          [(ngModel)]="empresaId"
          [attr.disabled]="cargando || cargandoEmpresas || listaDesactualizada() || empresas.length === 0 ? '' : null"
          [attr.aria-invalid]="error ? 'true' : null"
          aria-describedby="tenant-help-inline">
          <option [ngValue]="null" disabled>Selecciona tu empresa</option>
          @for (empresa of listaDesactualizada() ? [] : empresas; track empresa.empresaId) {
            <option [ngValue]="empresa.empresaId">{{ empresa.nombre }}</option>
          }
        </select>
        <span id="tenant-help-inline" class="hint">Solo se muestran las empresas de tus membresías activas.</span>

        <button type="submit" [disabled]="cargando || cargandoEmpresas || !empresaValida()">
          {{ cargando ? 'Verificando…' : 'Entrar a la empresa' }}
        </button>
      </form>
      @if (cargandoEmpresas) {
        <p class="status" role="status" aria-live="polite">Buscando tus empresas autorizadas…</p>
      }
      @if (!cargandoEmpresas && empresas.length === 0 && !errorLista && !listaDesactualizada()) {
        <p class="status" role="status">No tienes membresías empresariales activas disponibles.</p>
      }
      @if ((errorLista || listaDesactualizada()) && !cargandoEmpresas && !cargando) {
        <button class="retry" type="button" (click)="cargarEmpresas()">Volver a consultar empresas</button>
      }

      @if (cargando) {
        <p class="status" role="status" aria-live="polite">Verificando acceso con el servidor…</p>
      }
      @if (error) {
        <p id="tenant-error" class="error" role="alert">{{ error }}</p>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; width: min(100%, 430px); }
    .tenant-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 18px; padding: 2rem; box-shadow: 0 18px 45px rgba(15, 23, 42, .10); }
    .tenant-icon { font-size: 2rem; margin-bottom: .75rem; }
    h1 { margin: 0; color: #111827; font-size: 1.55rem; }
    .tenant-help { margin: .65rem 0 1.5rem; color: #4b5563; line-height: 1.5; }
    form { display: grid; gap: .65rem; }
    label { font-weight: 650; color: #1f2937; }
    select { min-height: 44px; width: 100%; border: 1px solid #9ca3af; border-radius: 10px; padding: 0 .8rem; font: inherit; background: #fff; color: #111827; }
    select:focus-visible { outline: 3px solid rgba(37, 99, 235, .25); border-color: #2563eb; }
    .hint { color: #6b7280; font-size: .875rem; }
    button { min-height: 44px; margin-top: .55rem; border: 0; border-radius: 10px; padding: 0 1rem; font: inherit; font-weight: 700; background: #1d4ed8; color: #fff; cursor: pointer; }
    button:disabled { opacity: .6; cursor: not-allowed; }
    .retry { background: #334155; margin-top: .75rem; }
    .status { margin: 1rem 0 0; color: #374151; }
    .error { margin: 1rem 0 0; color: #b91c1c; font-weight: 600; }
  `]
})
export class TenantSelectorComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly preference = inject(TenantPreferenceService);
  @Output() readonly confirmado = new EventEmitter<void>();
  readonly seleccionManual = input(false);

  // The displayed memberships are bound to the identity that fetched them.
  private tokenEmpresas: string | null | undefined = undefined;
  private revisionSesionCompartida = 0;
  empresaId: number | null = null;
  cargando = false;
  cargandoEmpresas = false;
  errorLista = false;
  empresas: { empresaId: number; nombre: string }[] = [];
  error = '';

  constructor(public readonly tenant: TenantContextService) {}

  ngOnInit(): void {
    this.cargarEmpresas();
  }

  cargarEmpresas(): void {
    if (this.cargandoEmpresas || this.cargando) return;
    const token = localStorage.getItem('solqaryn_token');
    const revision = this.revisionSesionCompartida;
    // Do not inherit another account's browser hint, even for overlapping memberships.
    this.tenant.limpiar();
    this.empresaId = null;
    this.empresas = [];
    this.tokenEmpresas = undefined;
    this.cargandoEmpresas = true;
    this.errorLista = false;
    this.error = '';

    this.tenant.listarEmpresasSeleccionables()
      .pipe(
        switchMap(empresas => {
          if (this.revisionSesionCompartida !== revision || localStorage.getItem('solqaryn_token') !== token) {
            throw new Error('La identidad cambió durante la consulta empresarial.');
          }
          return this.preference.resolver(empresas).pipe(map(preferida => ({ empresas, preferida })));
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => { this.cargandoEmpresas = false; })
      )
      .subscribe({
        next: ({ empresas, preferida }) => {
          if (this.revisionSesionCompartida !== revision || localStorage.getItem('solqaryn_token') !== token) {
            this.invalidarListado();
            return;
          }
          this.tokenEmpresas = token;
          this.empresas = empresas;
          // Keep the resolved preference version for an explicit save, but never
          // auto-enter the previous company after the user requests a switch.
          this.empresaId = this.seleccionManual() ? null : preferida;
          if (this.seleccionManual()) return;
          if (!this.empresaValida()) this.empresaId = null;
          // A single live membership needs no manual choice, but still requires GET.
          if (this.empresaId === null && empresas.length === 1) {
            this.empresaId = empresas[0].empresaId;
          }
          if (this.empresaValida()) this.activarEmpresa();
        },
        error: () => {
          this.empresas = [];
          this.empresaId = null;
          this.errorLista = true;
          this.error = 'No pudimos consultar tus empresas autorizadas. Inténtalo de nuevo.';
        }
      });
  }

  alCambiarSesionCompartida(event: StorageEvent): void {
    if (event.storageArea !== localStorage ||
        (event.key !== null && event.key !== 'solqaryn_token') ||
        (event.key !== null && event.oldValue === event.newValue)) return;
    // A token replaced and later restored must not revive an earlier membership list.
    this.revisionSesionCompartida++;
    if (this.tokenEmpresas !== undefined || this.cargandoEmpresas || this.cargando) {
      this.invalidarListado();
    }
  }

  listaDesactualizada(): boolean {
    return this.tokenEmpresas !== undefined &&
      localStorage.getItem('solqaryn_token') !== this.tokenEmpresas;
  }

  private invalidarListado(): void {
    this.empresas = [];
    this.empresaId = null;
    this.tokenEmpresas = undefined;
    this.errorLista = true;
    this.error = 'La sesión cambió. Vuelve a consultar tus empresas autorizadas.';
  }

  empresaValida(): boolean {
    return this.tokenEmpresas !== undefined && !this.listaDesactualizada() &&
      Number.isInteger(this.empresaId) &&
      this.empresas.some(empresa => empresa.empresaId === Number(this.empresaId));
  }

  activarEmpresa(): void {
    if (this.cargando) return;
    if (this.listaDesactualizada()) {
      this.invalidarListado();
      return;
    }
    if (!this.empresaValida()) {
      this.error = 'Selecciona una empresa de tus membresías activas.';
      return;
    }

    const empresaId = Number(this.empresaId);
    const token = localStorage.getItem('solqaryn_token');
    const revision = this.revisionSesionCompartida;
    this.error = '';
    this.cargando = true;
    this.tenant.seleccionarEmpresa(empresaId)
      .pipe(
        // The preference is written only AFTER a genuine contextual confirmation.
        switchMap(() => {
          if (this.revisionSesionCompartida !== revision || localStorage.getItem('solqaryn_token') !== token) {
            throw new Error('La sesión cambió durante la selección empresarial.');
          }
          return this.preference.recordar(empresaId);
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => { this.cargando = false; })
      )
      .subscribe({
        next: () => {
          if (this.revisionSesionCompartida === revision && localStorage.getItem('solqaryn_token') === token &&
              this.tenant.empresaIdVerificada() === empresaId) this.confirmado.emit();
        },
        error: (err: unknown) => {
          const status = typeof err === 'object' && err !== null && 'status' in err
            ? Number(err.status) : null;
          this.error = err instanceof TimeoutError
            ? 'El servidor tardó demasiado en confirmar tu membresía. Inténtalo nuevamente o entra a la consola global.'
            : status === 403
              ? 'Esta cuenta no tiene membresía empresarial activa para el ID indicado. Selecciona otra empresa o entra a la consola global.'
              : 'No fue posible validar el acceso a esta empresa. Verifica tu membresía e inténtalo nuevamente.';
        }
      });
  }
}
