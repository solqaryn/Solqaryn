
import { Component, OnInit, Input, inject, signal, computed, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatTooltipModule } from '@angular/material/tooltip';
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

const SECCIONES_AUTOMATIZACION = {"recordatorios":["diasBorradorVentaAlerta","diasBorradorCompraAlerta","diasCargaPendienteAlerta","diasMovimientoFinancieroPendienteAlerta"],"sugerencias":["limiteSugerencias","limiteAutocompletado"],"panel":["mostrarRecordatoriosDashboard"]} as const;
type SeccionAutomatizacion = keyof typeof SECCIONES_AUTOMATIZACION;

@Component({
  selector: 'app-automatizacion-configuracion-card',
  standalone: true,
  imports: [MatTooltipModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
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
        <form [formGroup]="form" (ngSubmit)="$event.preventDefault()">
          <div class="automation-group"><h3><mat-icon aria-hidden="true">notifications</mat-icon> Recordatorios de pendientes</h3><p class="hint">Días transcurridos antes de mostrar un aviso de seguimiento.</p><div class="grid">
            <mat-form-field appearance="outline"><mat-label>Ventas en borrador (días)</mat-label><input matInput type="number" min="1" max="90" formControlName="diasBorradorVentaAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Compras en borrador (días)</mat-label><input matInput type="number" min="1" max="180" formControlName="diasBorradorCompraAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Cargas pendientes (días)</mat-label><input matInput type="number" min="1" max="30" formControlName="diasCargaPendienteAlerta"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Mov. financieros pendientes (días)</mat-label><input matInput type="number" min="1" max="180" formControlName="diasMovimientoFinancieroPendienteAlerta" aria-label="Movimientos financieros pendientes (días)" title="Movimientos financieros pendientes (días)"></mat-form-field>
            </div>@if(puedeEditar()){<div class="section-actions"><button mat-icon-button type="button" (click)="cancelar('recordatorios')" [disabled]="!modificada('recordatorios') || saving() || confirmando()" aria-label="Cancelar cambios de recordatorios" matTooltip="Cancelar cambios"><mat-icon>undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('recordatorios')" [disabled]="!modificada('recordatorios') || !validaSeccion('recordatorios') || saving() || confirmando()" aria-label="Guardar recordatorios" matTooltip="Guardar esta tarjeta"><mat-icon>save</mat-icon></button></div>}</div><div class="automation-group"><h3><mat-icon aria-hidden="true">search</mat-icon> Sugerencias y autocompletado</h3><p class="hint">Límites de resultados que se ofrecen en las ayudas de búsqueda y captura de datos.</p><div class="grid"><mat-form-field appearance="outline"><mat-label>Máximo de sugerencias</mat-label><input matInput type="number" min="5" max="100" formControlName="limiteSugerencias"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Máximo de autocompletado</mat-label><input matInput type="number" min="5" max="50" formControlName="limiteAutocompletado"></mat-form-field>
          </div>@if(puedeEditar()){<div class="section-actions"><button mat-icon-button type="button" (click)="cancelar('sugerencias')" [disabled]="!modificada('sugerencias') || saving() || confirmando()" aria-label="Cancelar cambios de sugerencias" matTooltip="Cancelar cambios"><mat-icon>undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('sugerencias')" [disabled]="!modificada('sugerencias') || !validaSeccion('sugerencias') || saving() || confirmando()" aria-label="Guardar sugerencias" matTooltip="Guardar esta tarjeta"><mat-icon>save</mat-icon></button></div>}</div>
          <div class="automation-group"><h3><mat-icon aria-hidden="true">dashboard</mat-icon> Panel de seguimiento</h3><label class="toggle"><input type="checkbox" formControlName="mostrarRecordatoriosDashboard"> Mostrar recordatorios operativos en Dashboard</label>@if(puedeEditar()){<div class="section-actions"><button mat-icon-button type="button" (click)="cancelar('panel')" [disabled]="!modificada('panel') || saving() || confirmando()" aria-label="Cancelar cambios de panel" matTooltip="Cancelar cambios"><mat-icon>undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('panel')" [disabled]="!modificada('panel') || !validaSeccion('panel') || saving() || confirmando()" aria-label="Guardar panel" matTooltip="Guardar esta tarjeta"><mat-icon>save</mat-icon></button></div>}</div>
          <p class="hint">Las operaciones masivas solo presentan una vista previa; cualquier operación real requiere confirmación en su módulo.</p>
          @if (!puedeEditar()) { <p class="readonly"><mat-icon>info</mat-icon> Necesitas autorización de plataforma para modificar estos valores globales.</p> }
        </form>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .section-actions{display:flex;justify-content:flex-end;gap:8px}.automation-settings{margin:24px 0;padding:24px}.heading{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.heading h2{margin:0 0 6px}.heading p{margin:0;max-width:760px}.heading>span{font-weight:700}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px;margin-top:12px}.grid mat-form-field{min-width:0;width:100%}.automation-group{padding:14px;border:1px solid var(--color-border);border-radius:10px;margin:14px 0;min-width:0}.automation-group h3{display:flex;align-items:center;gap:8px;margin:0 0 6px;color:var(--color-heading);font-size:15px}.automation-group h3 mat-icon{flex:0 0 24px;color:var(--color-primary)}.version-label{font-size:12px;color:var(--color-text-muted);overflow-wrap:anywhere}.toggle{display:flex;gap:10px;align-items:center;margin:4px 0 14px}.hint{opacity:.78}.readonly{display:flex;gap:8px;align-items:center}.error{color:var(--color-danger)}button{min-height:44px}.loading{display:flex;justify-content:center;padding:24px}@media(max-width:600px){.automation-settings{padding:18px}.heading{flex-direction:column}}

    :host{display:block;min-width:0;width:100%}.automation-settings{margin:0;padding:clamp(12px,2vw,20px)}
    .automation-settings form{display:flex;flex-wrap:wrap;gap:.75rem;align-items:flex-start}
    .automation-settings form>.automation-group{flex:1 1 25rem;margin:0;min-width:min(100%,25rem);box-sizing:border-box}
    .automation-settings form>p{flex:1 1 100%;margin:0;min-width:0}
    .heading{flex-wrap:wrap}.heading>div{min-width:0}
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

  private base?: ReturnType<AutomatizacionConfiguracionCardComponent['form']['getRawValue']>;
  private revisionGuardada?: string | null;
  modificada(seccion: SeccionAutomatizacion): boolean { return !!this.base && SECCIONES_AUTOMATIZACION[seccion].some(k=>this.form.controls[k].value!==this.base![k]); }
  validaSeccion(seccion: SeccionAutomatizacion): boolean { return SECCIONES_AUTOMATIZACION[seccion].every(k=>this.form.controls[k].valid); }
  async cancelar(seccion: SeccionAutomatizacion): Promise<void> {
    const base=this.base, sesion=this.auth.generacionSesion(), borrador=JSON.stringify(this.form.getRawValue());
    if(!base || !this.puedeEditar() || !this.modificada(seccion)) return;
    await ejecutarConfirmacionInstitucional({
      ocupado:this.confirmando,autoridad:()=>this.auth.isAuthenticated()&&sesion===this.auth.generacionSesion()?sesion:null,
      permisoVigente:()=>this.puedeEditar(),datosVigentes:()=>base===this.base&&borrador===JSON.stringify(this.form.getRawValue()),
      solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Descartar cambios','Solo se descartan los cambios de esta tarjeta.')),
      aceptar:v=>v===true,ejecutar:async()=>this.form.patchValue(Object.fromEntries(SECCIONES_AUTOMATIZACION[seccion].map(k=>[k,base[k]])))
    });
  }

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
          this.base=this.form.getRawValue(); this.revisionGuardada=res.data.revision;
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

  async guardar(seccion?: SeccionAutomatizacion): Promise<void> {
    if (!seccion || !this.base || !this.puedeEditar() || this.loading() || !this.validaSeccion(seccion) || !this.modificada(seccion) || this.saving() || this.confirmando()) return;
    const actual=this.form.getRawValue(), base=this.base, v={...base,...Object.fromEntries(SECCIONES_AUTOMATIZACION[seccion].map(k=>[k,actual[k]]))}, revision = this.revision, sesion = this.auth.generacionSesion();
    const borrador = JSON.stringify(actual);
    const vigente = () => !this.destroyRef.destroyed && this.auth.isAuthenticated() && sesion === this.auth.generacionSesion() && revision === this.revision;
    const resultado = await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => vigente() ? sesion : null,
      permisoVigente: () => this.puedeEditar(),
      datosVigentes: () => !this.loading() && !this.saving() && this.validaSeccion(seccion) && borrador === JSON.stringify(this.form.getRawValue()),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('guardar', 'Automatización global de plataforma', 'Se guardará únicamente esta tarjeta; no se ejecutarán movimientos comerciales.')),
      aceptar: valor => valor === true,
      ejecutar: () => new Promise<void>(resolve => {
          this.saving.set(true); this.error.set(null);
          this.sincronizarFormulario();
          defer(() => this.service.updateConfiguracion({
            seccion,revision:this.revisionGuardada,
            diasBorradorVentaAlerta: Number(v.diasBorradorVentaAlerta), diasBorradorCompraAlerta: Number(v.diasBorradorCompraAlerta),
            diasCargaPendienteAlerta: Number(v.diasCargaPendienteAlerta), diasMovimientoFinancieroPendienteAlerta: Number(v.diasMovimientoFinancieroPendienteAlerta),
            limiteSugerencias: Number(v.limiteSugerencias), limiteAutocompletado: Number(v.limiteAutocompletado), mostrarRecordatoriosDashboard: !!v.mostrarRecordatoriosDashboard
          })).pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef), finalize(resolve)).subscribe({
            next: (res) => {
              this.saving.set(false);
              if (!vigente()) { this.cargada.set(false); this.sincronizarFormulario(); return; }
              if (this.puedeEditar() && res?.success === true && this.valida(res.data)) {
                this.form.patchValue(res.data, { emitEvent: false });
                this.base=this.form.getRawValue(); this.revisionGuardada=res.data.revision;
                const pendientes=(Object.keys(actual) as (keyof typeof actual)[]).filter(k=>!(SECCIONES_AUTOMATIZACION[seccion] as readonly string[]).includes(k)&&actual[k]!==base[k]);
                this.form.patchValue(Object.fromEntries(pendientes.map(k=>[k,actual[k]])));
                this.version.set(res.data.versionReglas);
                void this.alerts.notificar({titulo:'Configuración guardada',mensaje:'Se actualizó únicamente esta tarjeta.',tipo:'success'});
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
