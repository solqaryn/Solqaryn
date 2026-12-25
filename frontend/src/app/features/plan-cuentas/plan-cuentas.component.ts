import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';

import { Component, computed, inject, OnInit, OnDestroy, DestroyRef, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { CuentaContableService } from '../../core/services/cuenta-contable.service';
import { CuentaContable, CuentaContableInput, TipoCuentaContable } from '../../core/models/cuenta-contable.model';

interface CuentaRow extends CuentaContable {
  depth: number;
}

@Component({
  selector: 'app-plan-cuentas',
  standalone: true,
  imports: [MatSlideToggleModule, ConsultaRegistroDirective,
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    FeedbackStateComponent,
    MatSelectModule
],
  template: `
    <section class="plan-cuentas" aria-labelledby="plan-cuentas-title">
      <header class="page-header">
        <div>
          
          <h1 id="plan-cuentas-title">Plan de cuentas</h1>
          <p class="subtitle">Consulta y organiza las cuentas contables de la empresa.</p>
        </div>
        @if (puedeCrear()) {
          <button mat-flat-button color="primary" type="button" (click)="nuevo()" [disabled]="loading() || saving() || !!errorConsulta()">
            <mat-icon>add</mat-icon> Nueva cuenta
          </button>
        }
      </header>

      @if (!contextoVigente()) {
        <app-feedback-state type="error" title="El contexto contable cambió" message="Vuelve a abrir la sección para consultar la empresa vigente."></app-feedback-state>
      } @else {
      @if (errorMessage()) {
        <div class="alert error" role="alert">{{ errorMessage() }}</div>
      }
      @if (successMessage()) {
        <div class="alert success" role="status">{{ successMessage() }}</div>
      }

      @if (mostrarFormulario()) {
        <section class="card form-card" aria-labelledby="form-title">
          <div class="section-heading">
            <h2 id="form-title">{{ editingId() === null ? 'Nueva cuenta' : 'Editar cuenta' }}</h2>
            <button mat-button type="button" (click)="cancelar()" [disabled]="saving()">Cancelar</button>
          </div>
          <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
            <div class="form-grid">
              <mat-form-field appearance="outline">
                <mat-label>Código</mat-label>
                <input matInput formControlName="codigo" autocomplete="off" />
                @if (form.controls.codigo.hasError('required')) { <mat-error>El código es obligatorio.</mat-error> }
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Nombre</mat-label>
                <input matInput formControlName="nombre" autocomplete="off" />
                @if (form.controls.nombre.hasError('required')) { <mat-error>El nombre es obligatorio.</mat-error> }
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Tipo</mat-label>
                <mat-select formControlName="tipo">
                  @for (tipo of tipos; track tipo.value) { <mat-option [value]="tipo.value">{{ tipo.label }}</mat-option> }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Cuenta padre</mat-label>
                <mat-select formControlName="cuentaPadreId">
                  <mat-option [value]="null">Sin cuenta padre</mat-option>
                  @for (parent of parentOptions(); track parent.id) {
                    <mat-option [value]="parent.id">{{ '—'.repeat(parent.depth) }} {{ parent.codigo }} · {{ parent.nombre }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Descripción</mat-label>
                <textarea matInput rows="3" formControlName="descripcion"></textarea>
              </mat-form-field>
            </div>
            <div class="checks">
              <mat-checkbox formControlName="aceptaMovimientos">Acepta movimientos directos</mat-checkbox>
              <mat-slide-toggle class="status-toggle" formControlName="activa" aria-label="Estado de cuenta" title="Cuenta activa">Cuenta activa</mat-slide-toggle>
            </div>
            <button mat-flat-button color="primary" type="submit" [attr.aria-busy]="saving() ? 'true' : null" [attr.aria-label]="saving() ? 'Guardando cuenta' : 'Guardar cuenta'" [disabled]="form.invalid || saving() || loading() || !!errorConsulta()">
              @if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { Guardar cuenta }
            </button>
          </form>
        </section>
      }

      <section class="card" aria-labelledby="tree-title">
        <div class="section-heading">
          <div>
            <h2 id="tree-title">Estructura contable</h2>
            <p class="muted">{{ rows().length }} cuentas visibles</p>
          </div>
          <button mat-stroked-button type="button" (click)="cargar()" [disabled]="loading() || saving()">
            <mat-icon>refresh</mat-icon> Actualizar
          </button>
        </div>

        @if (loading()) {
          <app-feedback-state type="loading" title="Cargando cuentas contables"></app-feedback-state>
        } @else if (errorConsulta()) {
          <app-feedback-state type="error" title="No fue posible cargar las cuentas contables" [message]="errorConsulta() || ''">
          <button mat-stroked-button type="button" (click)="cargar()"><mat-icon>refresh</mat-icon> Reintentar</button>
        </app-feedback-state>
        } @else if (rows().length === 0) {
          <div class="empty">No hay cuentas contables registradas.</div>
        } @else {
          <div class="table-wrap" role="region" aria-label="Tabla de cuentas contables" tabindex="0">
            <table>
              <thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Estado</th><th>Movimientos</th><th>Acciones</th></tr></thead>
              <tbody>
                @for (row of rows(); track row.id) {
                  <tr>
                    <td><span class="tree-code" [style.padding-left.rem]="row.depth * 1.25">{{ row.depth ? '↳ ' : '' }}{{ row.codigo }}</span></td>
                    <td>{{ row.nombre }}</td>
                    <td>{{ tipoLabel(row.tipo) }}</td>
                    <td><mat-slide-toggle class="status-toggle" [checked]="row.activa" [disabled]="true" [aria-label]="row.activa ? 'Activa' : 'Inactiva'" title="Estado de solo lectura"></mat-slide-toggle></td>
                    <td>{{ row.aceptaMovimientos ? 'Sí' : 'No' }}</td>
                    <td><button class="action-view" mat-icon-button type="button" title="Ver detalle" [attr.aria-label]="'Ver cuenta ' + row.nombre" [appConsultaRegistro]="{ titulo: 'Cuenta: ' + row.codigo + ' · ' + row.nombre, campos: { 'Código': row.codigo, 'Nombre': row.nombre, 'Descripción': row.descripcion, 'Tipo': tipoLabel(row.tipo), 'Cuenta padre ID': row.cuentaPadreId, 'Cuenta raíz': row.esRaiz, 'Acepta movimientos': row.aceptaMovimientos, 'Estado': row.activa } }"><mat-icon>visibility</mat-icon></button>@if (puedeEditar()) { <button mat-icon-button type="button" (click)="editar(row)" [disabled]="saving()" [attr.aria-label]="'Editar ' + row.nombre" title="Editar"><mat-icon>edit</mat-icon></button> }</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .plan-cuentas { max-width: 1180px; margin: 0 auto; padding: 24px; }
    .page-header, .section-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .page-header { margin-bottom: 24px; }
    h1, h2, p { margin-top: 0; }
    h1 { margin-bottom: 6px; } h2 { margin-bottom: 4px; }
    .eyebrow { color: var(--color-primary, #075985); font-size: .8rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 6px; }
    .subtitle, .muted { color: var(--color-text-muted, #64748b); }
    .card { background: var(--color-surface, #fff); border: 1px solid var(--color-border, #d9e0e8); border-radius: 12px; padding: 20px; margin-bottom: 20px; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; margin-top: 18px; }
    .full-width { grid-column: 1 / -1; }
    .checks { display: flex; flex-wrap: wrap; gap: 20px; margin: 2px 0 18px; }
    .alert { border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; } .error { background: #fef2f2; color: #991b1b; } .success { background: #f0fdf4; color: #166534; }
    .loading, .empty { display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 160px; color: var(--color-text-muted, #64748b); }
    .table-wrap { overflow-x: auto; } table { width: 100%; border-collapse: collapse; } th, td { padding: 12px 10px; border-bottom: 1px solid var(--color-border, #e2e8f0); text-align: left; white-space: nowrap; } th { font-size: .82rem; color: var(--color-text-muted, #64748b); }
    .tree-code { display: inline-block; min-width: 92px; font-variant-numeric: tabular-nums; } .status { color: #166534; font-weight: 600; } .status.inactive { color: #991b1b; }
    :host *:focus-visible { outline: 3px solid var(--color-primary, #0369a1); outline-offset: 2px; }
    @media (max-width: 700px) { .plan-cuentas { padding: 16px; } .page-header, .section-heading { align-items: flex-start; flex-direction: column; } .form-grid { grid-template-columns: 1fr; } .full-width { grid-column: auto; } }
  `]
})
export class PlanCuentasComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private consulta?: Subscription;
  private readonly service = inject(CuentaContableService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial && this.tenant.contextoVerificado() === this.contextoInicial && this.permisos.puede('Finanzas', 'Ver');
  }
  private readonly fb = inject(FormBuilder).nonNullable;

  private readonly cuentas = signal<CuentaContable[]>([]);
  readonly accounts = computed(() => this.contextoVigente() ? this.cuentas() : []);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly mostrarFormulario = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly errorConsulta = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly puedeCrear = computed(() => this.contextoVigente() && this.permisos.puede('Finanzas', 'Crear'));
  readonly puedeEditar = computed(() => this.contextoVigente() && this.permisos.puede('Finanzas', 'Editar'));
  readonly rows = computed(() => this.flatten(this.accounts()));
  readonly parentOptions = computed(() => {
    const excluded = new Set<number>();
    if (this.editingId() !== null) this.collectDescendants(this.accounts(), this.editingId()!, excluded);
    return this.rows().filter(row => row.id !== this.editingId() && !excluded.has(row.id));
  });

  readonly tipos = [
    { value: TipoCuentaContable.Activo, label: 'Activo' },
    { value: TipoCuentaContable.Pasivo, label: 'Pasivo' },
    { value: TipoCuentaContable.Patrimonio, label: 'Patrimonio' },
    { value: TipoCuentaContable.Ingreso, label: 'Ingreso' },
    { value: TipoCuentaContable.Gasto, label: 'Gasto' },
    { value: TipoCuentaContable.Costo, label: 'Costo' }
  ];

  readonly form = this.fb.group({
    codigo: ['', [Validators.required, Validators.maxLength(50)]],
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    descripcion: ['', Validators.maxLength(1000)],
    tipo: [TipoCuentaContable.Activo, Validators.required],
    cuentaPadreId: [null as number | null],
    aceptaMovimientos: [true],
    activa: [true]
  });

  ngOnInit(): void { this.cargar(); }

  ngOnDestroy(): void { this.consulta?.unsubscribe(); }

  cargar(): void {
    this.consulta?.unsubscribe();
    if (!this.contextoVigente()) { this.cuentas.set([]); this.loading.set(false); return; }
    this.loading.set(true);
    this.errorConsulta.set(null);
    this.cuentas.set([]);
    this.consulta = this.service.getAll().subscribe({
      next: response => {
        if (!this.contextoVigente()) return;
        if (response?.success !== true || !this.arbolValido(response.data)) {
          this.falloConsulta();
          return;
        }
        this.cuentas.set(response.data);
        this.loading.set(false);
      },
      error: () => { if (this.contextoVigente()) this.falloConsulta(); }
    });
  }

  private arbolValido(value: unknown): value is CuentaContable[] {
    if (!Array.isArray(value)) return false;
    const pendientes: { value: unknown; padre: CuentaContable | null }[] = value.map(value => ({ value, padre: null }));
    const ids = new Set<number>();
    while (pendientes.length) {
      const entrada = pendientes.pop()!;
      const node = entrada.value as CuentaContable | null | undefined;
      if (!node || !Number.isSafeInteger(node.id) || node.id <= 0 || ids.has(node.id) ||
          typeof node.codigo !== 'string' || !node.codigo.trim() || typeof node.nombre !== 'string' || !node.nombre.trim() ||
          !this.tipos.some(tipo => tipo.value === node.tipo) || node.cuentaPadreId !== (entrada.padre?.id ?? null) ||
          (entrada.padre !== null && entrada.padre.tipo !== node.tipo) ||
          typeof node.activa !== 'boolean' || typeof node.aceptaMovimientos !== 'boolean' ||
          !Array.isArray(node.subcuentas)) return false;
      ids.add(node.id);
      for (const child of node.subcuentas) pendientes.push({ value: child, padre: node });
    }
    return true;
  }

  private falloConsulta(): void {
    this.cuentas.set([]);
    this.errorConsulta.set('No se pudo consultar el árbol de cuentas contables.');
    this.loading.set(false);
  }

  async nuevo(): Promise<void> {
    if (!this.puedeCrear() || this.loading() || this.saving() || this.errorConsulta()) return;
    const previo = this.editingId(), datos = JSON.stringify(this.form.getRawValue());
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({ titulo: 'Abrir formulario de alta',
      mensaje: '¿Crear una cuenta contable?', detalle: 'Se abrirá el formulario sin guardar cambios.',
      confirmarTexto: 'Abrir formulario', cancelarTexto: 'Volver' }).catch(() => false);
    this.saving.set(false);
    if (aceptado !== true || !this.puedeCrear() || this.loading() || this.errorConsulta() ||
        previo !== this.editingId() || datos !== JSON.stringify(this.form.getRawValue())) return;
    this.editingId.set(null); this.form.reset({ codigo: '', nombre: '', descripcion: '', tipo: TipoCuentaContable.Activo, cuentaPadreId: null, aceptaMovimientos: true, activa: true });
    this.successMessage.set(null); this.errorMessage.set(null); this.mostrarFormulario.set(true);
  }

  async editar(row: CuentaRow): Promise<void> {
    if (!this.puedeEditar() || this.loading() || this.saving() || this.errorConsulta() || !this.rows().includes(row)) return;
    const previo = this.editingId(), datos = JSON.stringify(this.form.getRawValue());
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({ titulo: 'Abrir edición',
      mensaje: '¿Editar esta cuenta contable?', detalle: 'Todavía no se guardará ningún cambio.',
      confirmarTexto: 'Editar', cancelarTexto: 'Volver' }).catch(() => false);
    this.saving.set(false);
    if (aceptado !== true || !this.puedeEditar() || this.loading() || this.errorConsulta() ||
        !this.rows().includes(row) || previo !== this.editingId() || datos !== JSON.stringify(this.form.getRawValue())) return;
    this.editingId.set(row.id); this.form.reset({ codigo: row.codigo, nombre: row.nombre, descripcion: row.descripcion ?? '', tipo: row.tipo, cuentaPadreId: row.cuentaPadreId, aceptaMovimientos: row.aceptaMovimientos, activa: row.activa });
    this.successMessage.set(null); this.errorMessage.set(null); this.mostrarFormulario.set(true);
  }

  async cancelar(): Promise<void> {
    const id = this.editingId(), permiso = () => id === null ? this.puedeCrear() : this.puedeEditar();
    if (this.saving() || !this.mostrarFormulario() || !permiso()) return;
    const datos = JSON.stringify(this.form.getRawValue());
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({ titulo: 'Descartar cambios',
      mensaje: '¿Cerrar el formulario de cuenta contable?', detalle: 'Solo se descartarán los cambios sin guardar.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando' }).catch(() => false);
    this.saving.set(false);
    if (aceptado !== true || !permiso() || id !== this.editingId() || datos !== JSON.stringify(this.form.getRawValue())) return;
    this.mostrarFormulario.set(false);
    this.editingId.set(null);
  }

  async guardar(): Promise<void> {
    const id = this.editingId();
    if (!this.mostrarFormulario() || this.loading() || this.errorConsulta() || this.saving()) return;
    if (this.form.invalid || (id === null && !this.puedeCrear()) || (id !== null && !this.puedeEditar())) { this.form.markAllAsTouched(); return; }
    const raw = this.form.getRawValue();
    const input: CuentaContableInput = { ...raw, codigo: raw.codigo.trim(), nombre: raw.nombre.trim(), descripcion: raw.descripcion.trim() || null };
    if (!input.codigo || !input.nombre || !this.tipos.some(tipo => tipo.value === input.tipo) ||
        (input.cuentaPadreId !== null && !this.parentOptions().some(parent => parent.id === input.cuentaPadreId && parent.tipo === input.tipo))) {
      this.errorMessage.set('Verifica el código, el nombre, el tipo y la cuenta padre.');
      return;
    }
    this.saving.set(true);
    const datos = JSON.stringify(raw), cuentasIniciales = this.accounts();
    const aceptado = await this.alerts.confirmar({
      titulo: id === null ? 'Confirmar creación' : 'Confirmar cambios',
      mensaje: '¿Guardar esta cuenta contable?', detalle: 'Se actualizará su configuración en la empresa activa.',
      confirmarTexto: id === null ? 'Crear' : 'Guardar cambios'
    }).catch(() => false);
    if (aceptado !== true || !this.mostrarFormulario() || !this.contextoVigente() ||
        (id === null ? !this.puedeCrear() : !this.puedeEditar()) || this.loading() || this.errorConsulta() ||
        this.editingId() !== id || this.accounts() !== cuentasIniciales || this.form.invalid ||
        datos !== JSON.stringify(this.form.getRawValue())) { this.saving.set(false); return; }
    this.errorMessage.set(null); this.successMessage.set(null);
    this.form.disable({ emitEvent: false });
    const request = id === null ? this.service.create(input) : this.service.update(id, input);
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.form.enable({ emitEvent: false });
        this.saving.set(false);
      })
    ).subscribe({
      next: response => {
        if (!this.contextoVigente() || (id === null ? !this.puedeCrear() : !this.puedeEditar())) return;
        const saved = response?.data;
        if (response?.success !== true || !saved || !Number.isSafeInteger(saved.id) ||
            saved.id <= 0 || (id !== null && saved.id !== id) || saved.codigo !== input.codigo ||
            saved.nombre !== input.nombre || saved.tipo !== input.tipo || saved.cuentaPadreId !== input.cuentaPadreId || saved.activa !== input.activa || saved.aceptaMovimientos !== input.aceptaMovimientos) {
          this.errorMessage.set('No se confirmó el guardado de la cuenta. Revisa el plan antes de reintentar.');
          return;
        }
        this.successMessage.set(id === null ? 'Cuenta creada correctamente.' : 'Cuenta actualizada correctamente.');
        this.mostrarFormulario.set(false);
        this.editingId.set(null);
        this.cargar();
      },
      error: (error) => { if (this.contextoVigente()) this.errorMessage.set(error?.error?.detail ?? error?.error?.message ?? 'La operación fue rechazada. Verifica los datos y la jerarquía.'); }
    });
  }

  tipoLabel(tipo: TipoCuentaContable): string { return this.tipos.find(item => item.value === tipo)?.label ?? 'Desconocido'; }

  private flatten(nodes: CuentaContable[], depth = 0): CuentaRow[] {
    return nodes.flatMap(node => [{ ...node, depth }, ...this.flatten(node.subcuentas ?? [], depth + 1)]);
  }

  private collectDescendants(nodes: CuentaContable[], id: number, output: Set<number>): boolean {
    for (const node of nodes) {
      if (node.id === id) { this.markDescendants(node.subcuentas ?? [], output); return true; }
      if (this.collectDescendants(node.subcuentas ?? [], id, output)) return true;
    }
    return false;
  }

  private markDescendants(nodes: CuentaContable[], output: Set<number>): void { for (const node of nodes) { output.add(node.id); this.markDescendants(node.subcuentas ?? [], output); } }
}
