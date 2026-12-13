
import { Component, OnInit, Input, inject, signal, computed, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AutomatizacionService } from '../../services/automatizacion.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty } from 'rxjs';
import { AutomatizacionConfiguracion } from '../../core/models/automatizacion.model';

@Component({
  selector: 'app-automatizacion-configuracion-card',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <section class="card automation-settings" aria-labelledby="m12-config-title">
      <div class="heading">
        <div><h2 id="m12-config-title">Automatización transversal</h2><p>Umbrales globales de plataforma para recordatorios, sugerencias y autocompletado. Ninguna regla modifica inventario o finanzas automáticamente.</p></div>
        @if (version()) { <span>{{ version() }}</span> }
      </div>
      @if (loading()) { <div class="loading"><mat-spinner diameter="32"></mat-spinner></div> }
      @else if (!cargada()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button>
      }
      @else {
        <form [formGroup]="form" (ngSubmit)="guardar()">
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Días alerta venta en borrador</mat-label><input matInput type="number" min="1" max="90" formControlName="diasBorradorVentaAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Días alerta compra en borrador</mat-label><input matInput type="number" min="1" max="180" formControlName="diasBorradorCompraAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Días alerta carga pendiente</mat-label><input matInput type="number" min="1" max="30" formControlName="diasCargaPendienteAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Días alerta finanzas pendientes</mat-label><input matInput type="number" min="1" max="180" formControlName="diasMovimientoFinancieroPendienteAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Máximo de sugerencias</mat-label><input matInput type="number" min="5" max="100" formControlName="limiteSugerencias"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Máximo de autocompletado</mat-label><input matInput type="number" min="5" max="50" formControlName="limiteAutocompletado"></mat-form-field>
          </div>
          <label class="toggle"><input type="checkbox" formControlName="mostrarRecordatoriosDashboard"> Mostrar recordatorios operativos en Dashboard</label>
          <p class="hint">Las acciones masivas M12 son únicamente vistas previas y siempre requieren confirmación mediante el flujo transaccional correspondiente.</p>
          @if (!puedeEditar()) { <p class="readonly"><mat-icon>info</mat-icon> Necesitas autorización de plataforma para modificar estos valores globales.</p> }
          @if (error()) { <p class="error">{{ error() }}</p> }
          @if (puedeEditar()) {
            <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || saving()">
              @if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon>automation</mat-icon> }
              Guardar automatización
            </button>
          }
        </form>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .automation-settings{margin:24px 0;padding:24px}.heading{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.heading h2{margin:0 0 6px}.heading p{margin:0;max-width:760px}.heading>span{font-weight:700}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-top:20px}.toggle{display:flex;gap:10px;align-items:center;margin:4px 0 14px}.hint{opacity:.78}.readonly{display:flex;gap:8px;align-items:center}.error{color:var(--color-danger)}button{min-height:44px}.loading{display:flex;justify-content:center;padding:24px}@media(max-width:600px){.automation-settings{padding:18px}.heading{flex-direction:column}}
  `]
})
export class AutomatizacionConfiguracionCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly version = signal('');
  private readonly autorizada = signal(false);
  readonly cargada = signal(false);
  readonly puedeEditar = computed(() => this.autorizada() && this.cargada());

  @Input() set edicionAutorizada(value: boolean) {
    this.autorizada.set(value === true);
    this.sincronizarFormulario();
  }

  readonly form = this.fb.group({
    diasBorradorVentaAlerta: [2, [Validators.required, Validators.min(1), Validators.max(90)]],
    diasBorradorCompraAlerta: [7, [Validators.required, Validators.min(1), Validators.max(180)]],
    diasCargaPendienteAlerta: [1, [Validators.required, Validators.min(1), Validators.max(30)]],
    diasMovimientoFinancieroPendienteAlerta: [7, [Validators.required, Validators.min(1), Validators.max(180)]],
    limiteSugerencias: [20, [Validators.required, Validators.min(5), Validators.max(100)]],
    limiteAutocompletado: [10, [Validators.required, Validators.min(5), Validators.max(50)]],
    mostrarRecordatoriosDashboard: [true]
  });

  constructor(private readonly service: AutomatizacionService, private readonly snackBar: MatSnackBar) {
    this.form.disable({ emitEvent: false });
  }

  ngOnInit(): void { this.cargar(); }

  private sincronizarFormulario(): void {
    if (this.puedeEditar() && !this.saving()) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  }

  private valida(data: AutomatizacionConfiguracion | null | undefined): data is AutomatizacionConfiguracion {
    return !!data && data.versionReglas === 'M12.1' &&
      [[data.diasBorradorVentaAlerta, 1, 90], [data.diasBorradorCompraAlerta, 1, 180],
       [data.diasCargaPendienteAlerta, 1, 30], [data.diasMovimientoFinancieroPendienteAlerta, 1, 180],
       [data.limiteSugerencias, 5, 100], [data.limiteAutocompletado, 5, 50]]
        .every(([valor, min, max]) => Number.isInteger(valor) && valor >= min && valor <= max) &&
      typeof data.mostrarRecordatoriosDashboard === 'boolean';
  }

  cargar(): void {
    if (this.saving()) return;
    this.cargada.set(false); this.loading.set(true); this.error.set(null); this.version.set('');
    this.sincronizarFormulario();
    this.service.getConfiguracion().pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (res?.success === true && this.valida(res.data)) {
          this.form.patchValue(res.data, { emitEvent: false });
          this.version.set(res.data.versionReglas);
          this.cargada.set(true);
        } else this.error.set(res?.message || 'No se pudo verificar la configuración global.');
        this.loading.set(false); this.sincronizarFormulario();
      },
      error: (err) => {
        this.error.set(err.error?.message ?? 'No se pudo cargar la automatización.');
        this.loading.set(false); this.sincronizarFormulario();
      }
    });
  }

  guardar(): void {
    if (!this.puedeEditar() || this.loading() || this.form.invalid || this.saving()) return;
    this.saving.set(true); this.error.set(null);
    const v = this.form.getRawValue();
    this.sincronizarFormulario();
    this.service.updateConfiguracion({
      diasBorradorVentaAlerta: Number(v.diasBorradorVentaAlerta), diasBorradorCompraAlerta: Number(v.diasBorradorCompraAlerta),
      diasCargaPendienteAlerta: Number(v.diasCargaPendienteAlerta), diasMovimientoFinancieroPendienteAlerta: Number(v.diasMovimientoFinancieroPendienteAlerta),
      limiteSugerencias: Number(v.limiteSugerencias), limiteAutocompletado: Number(v.limiteAutocompletado), mostrarRecordatoriosDashboard: !!v.mostrarRecordatoriosDashboard
    }).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.saving.set(false);
        if (this.puedeEditar() && res?.success === true && this.valida(res.data)) {
          this.form.patchValue(res.data, { emitEvent: false });
          this.version.set(res.data.versionReglas);
          this.snackBar.open('Automatización transversal actualizada.', 'Cerrar', { duration: 3500 });
        } else {
          this.cargada.set(false);
          this.error.set(res?.message || 'No se pudo acreditar el guardado. Recarga la configuración.');
        }
        this.sincronizarFormulario();
      },
      error: (err) => {
        this.error.set(err.error?.message ?? 'No se pudo guardar la automatización.');
        this.saving.set(false); this.cargada.set(false); this.sincronizarFormulario();
      }
    });
  }
}
