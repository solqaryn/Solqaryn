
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
import { defaultIfEmpty, defer, finalize, take } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { AutomatizacionConfiguracion } from '../../core/models/automatizacion.model';

@Component({
  selector: 'app-automatizacion-configuracion-card',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <section class="card automation-settings" aria-labelledby="m12-config-title">
      <div class="heading">
        <div><h2 id="m12-config-title">Automatización transversal</h2><p>Configura cuándo SOLQARYN recuerda pendientes y cuántos resultados propone. Estas reglas no ejecutan operaciones por sí solas.</p></div>
        @if (version()) { <span class="version-label" title="Identificador técnico de la política vigente">Versión: {{ version() }}</span> }
      </div>
      @if (loading()) { <div class="loading"><mat-spinner diameter="32"></mat-spinner></div> }
      @else if (!cargada()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button>
      }
      @else {
        <form [formGroup]="form" (ngSubmit)="guardar()">
          <div class="automation-group"><h3><mat-icon aria-hidden="true">notifications</mat-icon> Recordatorios de pendientes</h3><p class="hint">Días transcurridos antes de mostrar un aviso de seguimiento.</p><div class="grid">
            <mat-form-field appearance="outline"><mat-label>Ventas en borrador (días)</mat-label><input matInput type="number" min="1" max="90" formControlName="diasBorradorVentaAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Compras en borrador (días)</mat-label><input matInput type="number" min="1" max="180" formControlName="diasBorradorCompraAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Cargas pendientes (días)</mat-label><input matInput type="number" min="1" max="30" formControlName="diasCargaPendienteAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Movimientos financieros pendientes (días)</mat-label><input matInput type="number" min="1" max="180" formControlName="diasMovimientoFinancieroPendienteAlerta"></mat-form-field>
            </div></div><div class="automation-group"><h3><mat-icon aria-hidden="true">search</mat-icon> Sugerencias y autocompletado</h3><p class="hint">Límites de resultados que se ofrecen en las ayudas de búsqueda y captura de datos.</p><div class="grid"><mat-form-field appearance="outline"><mat-label>Máximo de sugerencias</mat-label><input matInput type="number" min="5" max="100" formControlName="limiteSugerencias"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Máximo de autocompletado</mat-label><input matInput type="number" min="5" max="50" formControlName="limiteAutocompletado"></mat-form-field>
          </div></div>
          <div class="automation-group"><h3><mat-icon aria-hidden="true">dashboard</mat-icon> Panel de seguimiento</h3><label class="toggle"><input type="checkbox" formControlName="mostrarRecordatoriosDashboard"> Mostrar recordatorios operativos en Dashboard</label></div>
          <p class="hint">Las operaciones masivas solo presentan una vista previa; cualquier operación real requiere confirmación en su módulo.</p>
          @if (!puedeEditar()) { <p class="readonly"><mat-icon>info</mat-icon> Necesitas autorización de plataforma para modificar estos valores globales.</p> }
          @if (error()) { <p class="error">{{ error() }}</p> }
          @if (puedeEditar()) {
            <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || saving() || confirmando()">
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
    .automation-settings{margin:24px 0;padding:24px}.heading{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.heading h2{margin:0 0 6px}.heading p{margin:0;max-width:760px}.heading>span{font-weight:700}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px;margin-top:12px}.grid mat-form-field{min-width:0;width:100%}.automation-group{padding:14px;border:1px solid var(--color-border);border-radius:10px;margin:14px 0;min-width:0}.automation-group h3{display:flex;align-items:center;gap:8px;margin:0 0 6px;color:var(--color-heading);font-size:15px}.automation-group h3 mat-icon{flex:0 0 24px;color:var(--color-primary)}.version-label{font-size:12px;color:var(--color-text-muted);overflow-wrap:anywhere}.toggle{display:flex;gap:10px;align-items:center;margin:4px 0 14px}.hint{opacity:.78}.readonly{display:flex;gap:8px;align-items:center}.error{color:var(--color-danger)}button{min-height:44px}.loading{display:flex;justify-content:center;padding:24px}@media(max-width:600px){.automation-settings{padding:18px}.heading{flex-direction:column}}
  `]
})
export class AutomatizacionConfiguracionCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  private readonly auth = inject(AuthService);
  private readonly alerts = inject(AppAlertService);
  private readonly sesionAutorizada = signal<number | null>(null);
  private revision = 0;
  readonly error = signal<string | null>(null);
  readonly version = signal('');
  private readonly autorizada = signal(false);
  readonly cargada = signal(false);
  readonly puedeEditar = computed(() => this.autorizada() && this.cargada() && this.auth.isAuthenticated() && this.sesionAutorizada() === this.auth.generacionSesion());

  @Input() set edicionAutorizada(value: boolean) {
    this.sesionAutorizada.set(value === true ? this.auth.generacionSesion() : null);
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
    if (this.saving() || this.confirmando()) return;
    const sesion = this.auth.generacionSesion(), revision = ++this.revision;
    const vigente = () => !this.destroyRef.destroyed && this.auth.isAuthenticated() && sesion === this.auth.generacionSesion() && revision === this.revision;
    this.cargada.set(false); this.loading.set(true); this.error.set(null); this.version.set('');
    this.sincronizarFormulario();
    this.service.getConfiguracion().pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!vigente()) return;
        if (res?.success === true && this.valida(res.data)) {
          this.form.patchValue(res.data, { emitEvent: false });
          this.version.set(res.data.versionReglas);
          this.cargada.set(true);
        } else this.error.set(res?.message || 'No se pudo verificar la configuración global.');
        this.loading.set(false); this.sincronizarFormulario();
      },
      error: (err) => {
        if (!vigente()) return;
        this.error.set(err.error?.message ?? 'No se pudo cargar la automatización.');
        this.loading.set(false); this.sincronizarFormulario();
      }
    });
  }

  async guardar(): Promise<void> {
    if (!this.puedeEditar() || this.loading() || this.form.invalid || this.saving() || this.confirmando()) return;
    const v = this.form.getRawValue(), revision = this.revision, sesion = this.auth.generacionSesion();
    const borrador = JSON.stringify(v);
    const vigente = () => !this.destroyRef.destroyed && this.auth.isAuthenticated() && sesion === this.auth.generacionSesion() && revision === this.revision;
    const resultado = await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => vigente() ? sesion : null,
      permisoVigente: () => this.puedeEditar(),
      datosVigentes: () => !this.loading() && !this.saving() && this.form.valid && borrador === JSON.stringify(this.form.getRawValue()),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('guardar', 'Automatización global de plataforma', 'Se modificarán los umbrales globales de recordatorios y sugerencias. No se ejecutarán movimientos comerciales.')),
      aceptar: valor => valor === true,
      ejecutar: () => new Promise<void>(resolve => {
          this.saving.set(true); this.error.set(null);
          this.sincronizarFormulario();
          defer(() => this.service.updateConfiguracion({
            diasBorradorVentaAlerta: Number(v.diasBorradorVentaAlerta), diasBorradorCompraAlerta: Number(v.diasBorradorCompraAlerta),
            diasCargaPendienteAlerta: Number(v.diasCargaPendienteAlerta), diasMovimientoFinancieroPendienteAlerta: Number(v.diasMovimientoFinancieroPendienteAlerta),
            limiteSugerencias: Number(v.limiteSugerencias), limiteAutocompletado: Number(v.limiteAutocompletado), mostrarRecordatoriosDashboard: !!v.mostrarRecordatoriosDashboard
          })).pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef), finalize(resolve)).subscribe({
            next: (res) => {
              this.saving.set(false);
              if (!vigente()) { this.cargada.set(false); this.sincronizarFormulario(); return; }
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
              if (vigente()) this.error.set(err.error?.message ?? 'No se pudo guardar la automatización. Recarga antes de reintentar.');
              this.saving.set(false); this.cargada.set(false); this.sincronizarFormulario();
            }
          });
      })
    });
    if (resultado.estado === 'error-confirmacion' && vigente()) this.error.set('No se pudo abrir la confirmación. No se enviaron cambios.');
  }
}
