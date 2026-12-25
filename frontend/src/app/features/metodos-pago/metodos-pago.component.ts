import { MatTooltipModule } from '@angular/material/tooltip';
import { TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';

import { Component, OnInit, OnDestroy, DestroyRef, inject, signal, computed, effect, ChangeDetectionStrategy, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { firstValueFrom, Subscription } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MetodoPago, MetodoPagoCreate, MetodoPagoUpdate } from '../../core/models/metodo-pago.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';

@Component({
  selector: 'app-metodos-pago',
  standalone: true,
  imports: [MatTooltipModule, ConsultaRegistroDirective,
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule, FeedbackStateComponent,
    MatSelectModule,
    MatSlideToggleModule, MatDialogModule
],
  template: `
    <section class="page-shell">
      <header class="page-header">
        <div>
          <p class="eyebrow">Configuración financiera</p>
          <h1>Métodos de pago</h1>
          <p>Administra el catálogo relacional utilizado por ventas, pagos y operaciones financieras.</p>
        </div>
        @if (puedeCrear()) {
          <button mat-icon-button color="primary" type="button" [disabled]="mutacionPendiente()" (click)="nuevo()" aria-label="Nuevo método" title="Nuevo método" matTooltip="Nuevo método"><mat-icon aria-hidden="true">add</mat-icon></button>
        }
      </header>

      <ng-template #formularioModal>
        <form class="app-dialog-layout" [formGroup]="form" (ngSubmit)="guardar()">
          <h2 mat-dialog-title>{{ editandoId() ? 'Editar método de pago' : 'Nuevo método de pago' }}</h2>
          <mat-dialog-content class="app-dialog-layout__body">

          <div class="form-grid">
            <mat-form-field appearance="outline">
              <mat-label>Código</mat-label>
              <input matInput formControlName="codigo" maxlength="40" autocomplete="off">
              @if (form.controls.codigo.hasError('required')) { <mat-error>El código es obligatorio.</mat-error> }
              @if (form.controls.codigo.hasError('pattern')) { <mat-error>Usa letras, números, guion o guion bajo.</mat-error> }
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Nombre</mat-label>
              <input matInput formControlName="nombre" maxlength="120" autocomplete="off">
              @if (form.controls.nombre.hasError('required')) { <mat-error>El nombre es obligatorio.</mat-error> }
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Tipo</mat-label>
              <mat-select formControlName="tipo">
                @for (tipo of tipos; track tipo) { <mat-option [value]="tipo">{{ tipo }}</mat-option> }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Orden</mat-label>
              <input matInput type="number" min="0" formControlName="orden">
              @if (form.controls.orden.hasError('min')) { <mat-error>El orden no puede ser negativo.</mat-error> }
            </mat-form-field>
          </div>

          <div class="flags">
            <mat-slide-toggle formControlName="activo">Activo</mat-slide-toggle>
            <mat-checkbox formControlName="requiereReferencia">Requiere referencia</mat-checkbox>
            <mat-checkbox formControlName="requiereBanco">Requiere banco</mat-checkbox>
            <mat-checkbox formControlName="permiteCambio">Permite cambio</mat-checkbox>
          </div>

          <mat-form-field appearance="outline" class="metadata-field">
            <mat-label>Metadata JSON</mat-label>
            <textarea matInput rows="4" formControlName="metadata" placeholder='{"clave":"valor"}'></textarea>
            <mat-hint>Opcional. Debe ser un objeto JSON válido.</mat-hint>
          </mat-form-field>

          @if (metadataError()) { <p class="form-error" role="alert">{{ metadataError() }}</p> }

          </mat-dialog-content>
          <mat-dialog-actions align="end">
            <button mat-icon-button type="button" [disabled]="mutacionPendiente()" (click)="cancelar()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
            <button mat-icon-button color="primary" type="submit" [disabled]="saving()" [attr.aria-label]="saving() ? 'Guardando…' : 'Guardar'" [title]="saving() ? 'Guardando…' : 'Guardar'" [matTooltip]="saving() ? 'Guardando…' : 'Guardar'">@if (saving()) { <mat-spinner diameter="20"></mat-spinner> }
              @if (!saving()) { <mat-icon>save</mat-icon> }</button>
          </mat-dialog-actions>
        </form>
      </ng-template>

      <div class="list-card">
        <div class="app-table-filters" aria-label="Filtros de métodos de pago">
          <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Buscar por nombre o código</mat-label><mat-icon matPrefix>search</mat-icon><input matInput #busqueda [value]="buscar()" (input)="buscar.set(busqueda.value)"></mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Estado</mat-label><mat-select [value]="estadoFiltro()" (selectionChange)="estadoFiltro.set($event.value)"><mat-option value="todos">Todos</mat-option><mat-option value="activos">Activos</mat-option><mat-option value="inactivos">Inactivos</mat-option></mat-select></mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Tipo</mat-label><mat-select [value]="tipoFiltro()" (selectionChange)="tipoFiltro.set($event.value)"><mat-option value="todos">Todos</mat-option>@for (tipo of tipos; track tipo) { <mat-option [value]="tipo">{{ tipo }}</mat-option> }</mat-select></mat-form-field>
          <button mat-icon-button type="button" (click)="limpiarFiltros()" aria-label="Limpiar filtros" title="Limpiar filtros" matTooltip="Limpiar filtros"><mat-icon aria-hidden="true">filter_alt_off</mat-icon></button>
        </div>
        @if (loading()) {
          <app-feedback-state type="loading" title="Cargando métodos de pago"></app-feedback-state>
        } @else if (errorMessage()) {
          <app-feedback-state type="error" title="No fue posible cargar los métodos de pago" [message]="errorMessage() || ''">
            <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
          </app-feedback-state>
        } @else if (visibles().length === 0) {
          <app-feedback-state type="empty" [title]="metodos().length ? 'No hay métodos de pago que coincidan con los filtros.' : 'No hay métodos de pago registrados.'"></app-feedback-state>
        } @else {
          <div class="app-table-shell" role="region" aria-label="Tabla de métodos de pago" tabindex="0">
            <table class="app-data-table">
              <thead><tr><th>Orden</th><th>Código</th><th>Nombre</th><th>Tipo</th><th>Reglas</th><th class="app-col-center">Estado</th><th class="actions-col">Acciones</th></tr></thead>
              <tbody>
                @for (metodo of visibles(); track metodo.id; let i = $index) {
                  <tr [class.inactivo]="!metodo.activo">
                    <td class="order-cell">
                      <span>{{ metodo.orden }}</span>
                      @if (puedeEditar()) {
                        <span class="order-buttons">
                          <button mat-icon-button type="button" [disabled]="filtrado() || i === 0 || reordering()" (click)="mover(i, -1)" aria-label="Subir método"><mat-icon>keyboard_arrow_up</mat-icon></button>
                          <button mat-icon-button type="button" [disabled]="filtrado() || i === metodos().length - 1 || reordering()" (click)="mover(i, 1)" aria-label="Bajar método"><mat-icon>keyboard_arrow_down</mat-icon></button>
                        </span>
                      }
                    </td>
                    <td><code>{{ metodo.codigo }}</code></td>
                    <td><strong>{{ metodo.nombre }}</strong></td>
                    <td>{{ metodo.tipo }}</td>
                    <td>
                      <div class="chips">
                        @if (metodo.requiereReferencia) { <span>Referencia</span> }
                        @if (metodo.requiereBanco) { <span>Banco</span> }
                        @if (metodo.permiteCambio) { <span>Cambio</span> }
                        @if (!metodo.requiereReferencia && !metodo.requiereBanco && !metodo.permiteCambio) { <span class="muted-chip">Sin reglas extra</span> }
                      </div>
                    </td>
                    <td class="app-col-center">@if (puedeCambiarEstado(metodo)) {
                      <mat-slide-toggle [checked]="metodo.activo" [disabled]="cambiandoEstado()" (change)="cambiarEstado(metodo, $event)" [aria-label]="(metodo.activo ? 'Desactivar ' : 'Activar ') + metodo.nombre"></mat-slide-toggle>
                    } @else { <mat-slide-toggle class="status-toggle" [checked]="metodo.activo" [disabled]="true" [aria-label]="metodo.activo ? 'Activo' : 'Inactivo'" title="Estado de solo lectura"></mat-slide-toggle> }</td>
                    <td class="actions">
                      <button type="button" class="action-view" mat-icon-button title="Ver detalle" [attr.aria-label]="'Ver ' + metodo.nombre" [appConsultaRegistro]="{ titulo: 'Método de pago: ' + metodo.nombre, campos: { 'Nombre': metodo.nombre, 'Código': metodo.codigo, 'Tipo': metodo.tipo, 'Estado': metodo.activo, 'Requiere referencia': metodo.requiereReferencia, 'Requiere banco': metodo.requiereBanco, 'Permite cambio': metodo.permiteCambio, 'Orden': metodo.orden } }"><mat-icon>visibility</mat-icon></button>
                      @if (puedeEditar()) { <button mat-icon-button type="button" [disabled]="mutacionPendiente()" (click)="editar(metodo)" aria-label="Editar método"><mat-icon>edit</mat-icon></button> }
                      @if (puedeEliminar()) { <button mat-icon-button type="button" (click)="eliminar(metodo)" aria-label="Eliminar método"><mat-icon>delete_outline</mat-icon></button> }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <footer class="app-table-footer" aria-live="polite">{{ visibles().length }} de {{ metodos().length }} registro(s)</footer>
        }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page-shell{display:grid;grid-template-columns:minmax(0,1fr);gap:20px}.page-header{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}.page-header h1{margin:2px 0 6px;font-size:clamp(1.6rem,2.5vw,2.2rem)}.page-header p{margin:0;color:var(--text-secondary,#64748b)}.eyebrow{text-transform:uppercase;letter-spacing:.09em;font-weight:700;font-size:.75rem;color:var(--primary,#2563eb)!important}.editor,.list-card{background:var(--surface,#fff);border:1px solid var(--border,#e2e8f0);border-radius:16px;padding:20px;box-shadow:0 8px 24px rgba(15,23,42,.05)}.editor-title{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:18px}.editor-title h2{margin:0 0 4px}.editor-title p{margin:0;color:var(--text-secondary,#64748b)}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.flags{display:flex;flex-wrap:wrap;gap:18px 28px;align-items:center;margin:4px 0 18px}.metadata-field{width:100%}.form-actions{display:flex;justify-content:flex-end;gap:10px;align-items:center}.form-error{color:#b91c1c;margin:0 0 12px}.loading,.empty{min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:var(--text-secondary,#64748b)}.empty mat-icon{font-size:42px;width:42px;height:42px}.empty h2,.empty p{margin:0}.list-card{min-width:0}.app-table-shell{min-width:0;max-width:100%;overflow-x:auto}table{width:100%;border-collapse:collapse;min-width:900px}th,td{text-align:left;padding:13px 10px;border-bottom:1px solid var(--border,#e2e8f0);vertical-align:middle}th{font-size:.75rem;text-transform:uppercase;letter-spacing:.05em;color:var(--text-secondary,#64748b)}tr.inactivo{opacity:.68}.actions{white-space:nowrap}.order-cell{white-space:nowrap}.order-cell>span{vertical-align:middle}.order-buttons{display:inline-flex}.order-buttons button{width:30px;height:30px}.chips{display:flex;gap:5px;flex-wrap:wrap}.chips span,.status{display:inline-flex;padding:3px 8px;border-radius:999px;background:#eef2ff;font-size:.76rem}.chips .muted-chip{background:#f1f5f9}.status{background:#fee2e2;color:#991b1b}.status.ok{background:#dcfce7;color:#166534}code{font-size:.85rem}@media(max-width:760px){.page-header{flex-direction:column}.form-grid{grid-template-columns:1fr}.editor,.list-card{padding:14px}}
  `]
})
export class MetodosPagoComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(MetodoPagoService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog, { optional: true });
  @ViewChild('formularioModal') private formularioModal?: TemplateRef<unknown>;
  private editorRef?: MatDialogRef<unknown>;
  private contextoEditor: TenantContextoVerificado | null = null;
  private contextoLista: TenantContextoVerificado | null = null;
  readonly cambiandoEstado = signal(false);
  readonly eliminando = signal(false);
  readonly mutacionPendiente = computed(() => this.saving() || this.reordering() || this.cambiandoEstado() || this.eliminando() || this.acciones.pendiente());

  constructor() {
    effect(() => {
      const actual = this.acciones.contexto();
      if (this.contextoLista && actual !== this.contextoLista) {
        this.consulta?.unsubscribe();
        this.metodos.set([]);
        this.contextoLista = null;
        this.loading.set(false);
        this.errorMessage.set('La empresa cambió. Vuelve a consultar los métodos de pago.');
      }
      if (this.mostrandoFormulario() && actual !== this.contextoEditor) {
        this.editorRef?.close();
        this.mostrandoFormulario.set(false);
        this.editandoId.set(null);
      }
    });
  }

  private borradorInicial: string | null = null;
  hayCambios(): boolean { return this.borradorInicial === null || this.borradorInicial !== JSON.stringify(this.form.getRawValue()); }
  private abrirFormulario(): void {
    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, this.editandoId() ? 'Editar' : 'Crear')) return;
    this.contextoEditor = contexto;
    this.borradorInicial=JSON.stringify(this.form.getRawValue());
    this.mostrandoFormulario.set(true);
    if (!this.formularioModal || !this.dialog) return;
    const ref = this.dialog.open(this.formularioModal, modalInstitucional('l', { ariaLabel: this.editandoId() ? 'Editar registro' : 'Crear registro' }));
    this.editorRef = ref;
    ref.afterClosed().subscribe(() => {
      if (this.editorRef !== ref) return;
      this.editorRef = undefined;
      this.mostrandoFormulario.set(false);
      this.editandoId.set(null);
    });
  }

  private readonly acciones = crearAccionesInstitucionales('MetodosPago');
  readonly metodos = signal<MetodoPago[]>([]);
  readonly buscar = signal('');
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly tipoFiltro = signal('todos');
  readonly visibles = computed(() => {
    const termino = this.buscar().trim().toLocaleLowerCase('es-HN');
    return this.metodos().filter(item => (!termino || (item.nombre + ' ' + item.codigo).toLocaleLowerCase('es-HN').includes(termino)) &&
      (this.estadoFiltro() === 'todos' || item.activo === (this.estadoFiltro() === 'activos')) &&
      (this.tipoFiltro() === 'todos' || item.tipo === this.tipoFiltro()));
  });
  readonly filtrado = computed(() => !!this.buscar().trim() || this.estadoFiltro() !== 'todos' || this.tipoFiltro() !== 'todos');
  limpiarFiltros(): void { this.buscar.set(''); this.estadoFiltro.set('todos'); this.tipoFiltro.set('todos'); }
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly saving = signal(false);
  readonly reordering = signal(false);
  readonly mostrandoFormulario = signal(false);
  readonly editandoId = signal<number | null>(null);
  readonly metadataError = signal('');

  readonly puedeCrear = computed(() => this.permisos.puede('MetodosPago', 'Crear'));
  readonly puedeEditar = computed(() => this.permisos.puede('MetodosPago', 'Editar'));
  readonly puedeActivar = computed(() => this.permisos.puede('MetodosPago', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisos.puede('MetodosPago', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisos.puede('MetodosPago', 'EliminarLogico'));
  readonly tipos = ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Credito', 'Otro'];

  readonly form = this.fb.group({
    codigo: ['', [Validators.required, Validators.maxLength(40), Validators.pattern(/^[A-Za-z0-9_]+$/)]],
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    tipo: ['Otro', [Validators.required, Validators.maxLength(50)]],
    activo: [true],
    requiereReferencia: [false],
    requiereBanco: [false],
    permiteCambio: [false],
    orden: [0, [Validators.required, Validators.min(0), Validators.max(2147483647), Validators.pattern(/^\d+$/)]],
    metadata: ['']
  });

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.destroyRef.destroyed) return;
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.metodos.set([]);
    const contexto = this.acciones.contexto();
    this.contextoLista = contexto;
    if (!this.acciones.vigente(contexto, 'Ver')) {
      this.falloConsulta();
      return;
    }
    this.consulta = this.service.getAll().subscribe({
      next: res => {
        if (contexto !== this.acciones.contexto() || !this.acciones.vigente(contexto, 'Ver')) return;
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(item => this.registroValido(item)) ||
            new Set(res.data.map(item => item.id)).size !== res.data.length) {
          this.falloConsulta();
          return;
        }
        this.metodos.set([...res.data].sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo) || a.id - b.id));
        this.loading.set(false);
      },
      error: () => {
        if (contexto === this.acciones.contexto()) this.falloConsulta();
      }
    });
  }

  private registroValido(item: MetodoPago | null | undefined, id?: number): item is MetodoPago {
    return !!item && Number.isSafeInteger(item.id) && item.id > 0 && (id === undefined || item.id === id) &&
      typeof item.codigo === 'string' && !!item.codigo.trim() &&
      typeof item.nombre === 'string' && !!item.nombre.trim() &&
      typeof item.tipo === 'string' && !!item.tipo.trim() && typeof item.activo === 'boolean' &&
      typeof item.requiereReferencia === 'boolean' && typeof item.requiereBanco === 'boolean' &&
      typeof item.permiteCambio === 'boolean' && Number.isSafeInteger(item.orden) && item.orden >= 0 &&
      (item.metadata === null || item.metadata === undefined || typeof item.metadata === 'string');
  }

  private falloConsulta(): void {
    this.metodos.set([]);
    this.errorMessage.set('No se pudieron cargar los métodos de pago.');
    this.loading.set(false);
  }

  async nuevo(): Promise<void> {
    if (this.mostrandoFormulario() || this.mutacionPendiente() || !this.puedeCrear()) return;
    await this.acciones.ejecutarApertura('Crear',
      async () => {
        this.editandoId.set(null);
        this.form.controls.codigo.enable();
        this.form.reset({ codigo: '', nombre: '', tipo: 'Otro', activo: true, requiereReferencia: false, requiereBanco: false, permiteCambio: false, orden: this.siguienteOrden(), metadata: '' });
        this.metadataError.set('');
        this.abrirFormulario();
      }, () => !this.mostrandoFormulario() && !this.saving());
  }

  async editar(metodo: MetodoPago): Promise<void> {
    if (this.mostrandoFormulario() || this.mutacionPendiente() || !this.puedeEditar() || !this.metodos().includes(metodo)) return;
    await this.acciones.ejecutarApertura('Editar',
      async () => {
        this.editandoId.set(metodo.id);
        this.form.reset({
          codigo: metodo.codigo,
          nombre: metodo.nombre,
          tipo: metodo.tipo || 'Otro',
          activo: metodo.activo,
          requiereReferencia: metodo.requiereReferencia,
          requiereBanco: metodo.requiereBanco,
          permiteCambio: metodo.permiteCambio,
          orden: metodo.orden,
          metadata: metodo.metadata ?? ''
        });
        this.form.controls.codigo.disable();
        this.metadataError.set('');
        this.abrirFormulario();
      }, () => !this.mostrandoFormulario() && !this.saving() && this.metodos().includes(metodo));
  }

  async cancelar(): Promise<void> {
    if (this.saving() || this.acciones.pendiente() || !this.mostrandoFormulario()) return;
    const id = this.editandoId(), contexto = this.contextoEditor, borrador = JSON.stringify(this.form.getRawValue());
    const accion = id ? 'Editar' : 'Crear';
    if (!this.acciones.vigente(contexto, accion)) { this.cerrarFormulario(); return; }
    if(!this.hayCambios()){this.cerrarFormulario();return;}
    await this.acciones.ejecutarConfirmada(accion,
      datosConfirmacionInstitucional('cancelar', 'Método de pago', 'Se descartarán solo los cambios sin guardar. El registro vigente se conserva.'),
      async () => this.cerrarFormulario(),
      () => !this.saving() && this.mostrandoFormulario() && id === this.editandoId() &&
        this.acciones.vigente(contexto, accion) && borrador === JSON.stringify(this.form.getRawValue()));
  }

  private cerrarFormulario(): void {
    const ref = this.editorRef;
    this.editorRef = undefined;
    ref?.close();
    this.mostrandoFormulario.set(false);
    this.editandoId.set(null);
    this.form.controls.codigo.enable();
    this.metadataError.set('');
  }

  async guardar(): Promise<void> {
    if(!this.hayCambios())return;
    if (this.form.invalid || this.mutacionPendiente()) {
      this.form.markAllAsTouched();
      return;
    }
    const id = this.editandoId();
    const accion = id ? 'Editar' : 'Crear';
    const contexto = this.contextoEditor;
    if (!this.mostrandoFormulario() || !this.acciones.vigente(contexto, accion)) return;

    const raw = this.form.getRawValue();
    const metadata = this.normalizarMetadata(raw.metadata ?? '');
    if (metadata === undefined) return;
    const base = {
      nombre: raw.nombre!.trim(),
      tipo: raw.tipo!.trim(),
      activo: Boolean(raw.activo),
      requiereReferencia: Boolean(raw.requiereReferencia),
      requiereBanco: Boolean(raw.requiereBanco),
      permiteCambio: Boolean(raw.permiteCambio),
      orden: Number(raw.orden ?? 0),
      metadata
    } satisfies MetodoPagoUpdate;
    this.saving.set(true);
    try {
      const confirmado = await this.acciones.confirmar(accion, {
        titulo: id ? 'Confirmar actualización' : 'Confirmar creación',
        mensaje: '¿Deseas guardar los cambios del método de pago?',
        confirmarTexto: 'Guardar'
      });
      if (!confirmado || !this.mostrandoFormulario() || this.editandoId() !== id ||
          !this.acciones.vigente(contexto, accion)) return;
      if (this.form.invalid || JSON.stringify(this.form.getRawValue()) !== JSON.stringify(raw)) {
        this.error('Los datos cambiaron durante la confirmación. Revísalos y vuelve a guardar.');
        return;
      }
      const result = await firstValueFrom(id
        ? this.service.update(id, base)
        : this.service.create({ ...base, codigo: raw.codigo!.trim().toUpperCase() } satisfies MetodoPagoCreate));
      if (!this.acciones.vigente(contexto, accion)) return;
      if (result?.success !== true || !this.registroValido(result.data, id ?? undefined) ||
          result.data.nombre !== base.nombre ||
          result.data.codigo !== raw.codigo!.trim().toUpperCase()) {
        this.error('No se pudo confirmar el registro guardado. Consulta el catálogo antes de reintentar.');
        return;
      }
      this.saving.set(false);
      this.cerrarFormulario();
      this.snackBar.open('Método de pago guardado correctamente.', 'Cerrar', { duration: 3500 });
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, accion)) this.error(this.mensajeMutacion(err, 'No se pudo guardar el método de pago.'));
    } finally {
      this.saving.set(false);
    }
  }

  private mensajeMutacion(err: unknown, fallback: string): string {
    const value = err as { error?: { detail?: unknown; message?: unknown } } | null;
    const texto = value?.error?.detail ?? value?.error?.message;
    return typeof texto === 'string' && texto.trim() ? texto : fallback;
  }

  puedeCambiarEstado(metodo: MetodoPago): boolean {
    return metodo.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async cambiarEstado(metodo: MetodoPago, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = metodo.activo;
    if (!this.puedeCambiarEstado(metodo) || this.mutacionPendiente()) return;
    const accion = metodo.activo ? 'Desactivar' : 'Activar';
    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, accion)) return;
    this.cambiandoEstado.set(true);
    try {
      const confirmado = await this.acciones.confirmar(accion, {
        titulo: accion + ' método', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + metodo.nombre + '»?', confirmarTexto: accion
      });
      if (!confirmado || !this.acciones.vigente(contexto, accion)) return;
      const result = await firstValueFrom(metodo.activo ? this.service.desactivar(metodo.id) : this.service.activar(metodo.id));
      if (!this.acciones.vigente(contexto, accion)) return;
      if (result?.success !== true || !this.registroValido(result.data, metodo.id) ||
          result.data.activo === metodo.activo) {
        this.error('No se pudo confirmar el estado del método de pago.');
      }
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, accion)) {
        this.error(this.mensajeMutacion(err, 'No se pudo cambiar el estado del método de pago.'));
        this.cargar();
      }
    } finally {
      this.cambiandoEstado.set(false);
    }
  }

  async eliminar(metodo: MetodoPago): Promise<void> {
    if (this.mutacionPendiente()) return;
    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, 'EliminarLogico')) return;
    this.eliminando.set(true);
    try {
      const confirmado = await this.acciones.confirmar('EliminarLogico', {
        titulo: 'Eliminar método de pago',
        mensaje: `Se ocultará “${metodo.nombre}” para nuevas operaciones sin borrar su historial relacionado.`,
        tipo: 'peligro',
        confirmarTexto: 'Eliminar',
        cancelarTexto: 'Cancelar'
      });
      if (!confirmado || !this.acciones.vigente(contexto, 'EliminarLogico')) return;
      const result = await firstValueFrom(this.service.delete(metodo.id));
      if (!this.acciones.vigente(contexto, 'EliminarLogico')) return;
      if (result?.success !== true) {
        this.error('No se pudo confirmar la eliminación del método de pago.');
        this.cargar();
        return;
      }
      this.snackBar.open('Método de pago eliminado correctamente.', 'Cerrar', { duration: 3500 });
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, 'EliminarLogico')) {
        this.error(this.mensajeMutacion(err, 'No se pudo eliminar el método de pago.'));
        this.cargar();
      }
    } finally {
      this.eliminando.set(false);
    }
  }

  async mover(indice: number, delta: -1 | 1): Promise<void> {
    if (this.mutacionPendiente() || this.filtrado() || !this.puedeEditar()) return;
    const destino = indice + delta;
    const actual = [...this.metodos()];
    if (destino < 0 || destino >= actual.length) return;
    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, 'Editar')) return;
    this.reordering.set(true);
    try {
      const confirmado = await this.acciones.confirmar('Editar', {
        titulo: 'Confirmar orden', mensaje: '¿Deseas cambiar el orden de este método de pago?', confirmarTexto: 'Mover'
      });
      if (!confirmado || !this.acciones.vigente(contexto, 'Editar')) return;
      [actual[indice], actual[destino]] = [actual[destino], actual[indice]];
      const normalizados = actual.map((item, position) => ({ id: item.id, orden: position }));
      const result = await firstValueFrom(this.service.reordenar(normalizados));
      if (!this.acciones.vigente(contexto, 'Editar')) return;
      if (result?.success !== true) this.error('No se pudo confirmar el orden de los métodos de pago.');
      this.cargar();
    } catch (err: unknown) {
      if (this.acciones.vigente(contexto, 'Editar')) {
        this.error(this.mensajeMutacion(err, 'No se pudo actualizar el orden.'));
        this.cargar();
      }
    } finally {
      this.reordering.set(false);
    }
  }

  private normalizarMetadata(valor: string): string | null | undefined {
    const texto = valor.trim();
    if (!texto) {
      this.metadataError.set('');
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(texto);
      if (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object') {
        this.metadataError.set('Metadata debe ser un objeto JSON.');
        return undefined;
      }
      this.metadataError.set('');
      return JSON.stringify(parsed);
    } catch {
      this.metadataError.set('Metadata contiene JSON inválido.');
      return undefined;
    }
  }

  private siguienteOrden(): number {
    return this.metodos().reduce((max, item) => Math.max(max, item.orden), -1) + 1;
  }

  private error(mensaje: string): void {
    this.snackBar.open(mensaje, 'Cerrar', { duration: 5000 });
  }
}
