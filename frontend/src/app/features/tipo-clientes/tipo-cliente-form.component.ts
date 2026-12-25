import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TipoClienteService } from '../../services/tipo-cliente.service';
import { TipoCliente } from '../../core/models/tipo-cliente.model';

@Component({
  selector: 'app-tipo-cliente-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule
],
  templateUrl: './tipo-cliente-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tipo-cliente-form.component.scss'
})
export class TipoClienteFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('TiposClientes');
  readonly loading = signal(false);
  readonly detalleFallido = signal(false);
  readonly predeterminadoProtegido = signal(false);
  private borradorInicial: string | null = null;
  private firmaBorrador(): string { return JSON.stringify(this.form.getRawValue()); }
  hayCambios(): boolean { return this.borradorInicial === null || this.borradorInicial !== this.firmaBorrador(); }
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving()&&this.isEdit(),()=>JSON.stringify([this.tipoId,this.form.getRawValue()]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    const disponible = () => !this.saving();
    if (!disponible() || this.editor.pendiente() || !this.form) return;
    const snapshot = () => JSON.stringify([this.form.getRawValue()]);
    const borrador = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/tipo-clientes']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot(), () => this.router.navigate(['/tipo-clientes']), () => this.hayCambios());
  }

  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly esSistema = signal(false);
  readonly codigo = signal<string | null>(null);
  private tipoId: number | null = null;

  form!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private tipoClienteService: TipoClienteService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
      descripcion: ['', Validators.maxLength(500)],
      colorHex: ['#9E9E9E', [Validators.required, Validators.pattern(/^#[0-9A-Fa-f]{6}$/)]],
      orden: [0, [Validators.required, Validators.min(0), Validators.max(2147483647), Validators.pattern(/^\d+$/)]],
      esPredeterminado: [false],
      activo: [true]
    }, { validators: group => group.get('esPredeterminado')?.value === true && group.get('activo')?.value === false
      ? { predeterminadoInactivo: true } : null });

    const idParam = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    if (this.editor.ref && !this.editor.valido(idParam ? 'Editar' : 'Crear')) { this.editor.cerrar(false); return; }
    if (idParam) {
      this.isEdit.set(true);
      this.tipoId = Number(idParam);
      this.recargarDetalle();
    }
  }

  recargarDetalle(): void {
    if (!this.isEdit() || this.loading() || this.saving() || !this.editor.valido('Editar')) return;
    this.form.disable();
    this.detalleFallido.set(false);
    this.errorMessage.set(null);
    const id = this.tipoId;
    if (id === null || !Number.isSafeInteger(id) || id <= 0) {
      this.errorMessage.set('No se pudo cargar el registro. La identidad no es válida.');
      return;
    }
    this.loading.set(true);
    const fail = () => {
      this.loading.set(false);
      this.form.disable();
      this.detalleFallido.set(true);
      this.errorMessage.set('No se pudo cargar el registro. Reintenta la carga de la clasificación.');
    };
    this.tipoClienteService.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.editor.valido('Editar') || this.tipoId !== id) { this.loading.set(false); return; }
        const registro = res?.data;
        if (res?.success !== true || registro?.id !== id || typeof registro.nombre !== 'string' || !registro.nombre.trim() ||
            typeof registro.codigo !== 'string' || !registro.codigo.trim() || typeof registro.esSistema !== 'boolean' ||
            typeof registro.activo !== 'boolean' || typeof registro.esPredeterminado !== 'boolean' ||
            (registro.esPredeterminado && !registro.activo) ||
            typeof registro.colorHex !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(registro.colorHex) ||
            !Number.isSafeInteger(registro.orden) || registro.orden < 0 || registro.orden > 2147483647 ||
            (registro.descripcion != null && typeof registro.descripcion !== 'string')) {
          fail();
          return;
        }
        this.form.patchValue({ ...registro, descripcion: registro.descripcion ?? '' });
        this.borradorInicial=this.firmaBorrador();
        this.esSistema.set(registro.esSistema);
        this.codigo.set(registro.codigo);
        this.predeterminadoProtegido.set(registro.esPredeterminado);
        this.form.enable();
        // Cambiar el estado requiere una acción independiente. Quitar el
        // predeterminado actual exige asignar otro tipo, no desmarcarlo aquí.
        this.form.get('activo')?.disable();
        if (registro.esPredeterminado) this.form.get('esPredeterminado')?.disable();
        this.loading.set(false);
      },
      error: fail
    });
    this.borradorInicial=this.firmaBorrador();
  }

  async submit(): Promise<void> {
    if(!this.hayCambios()) return;
    if (this.form.invalid || this.form.disabled || this.loading() || this.saving()) return;

    this.saving.set(true);
    this.errorMessage.set(null);

    const value = this.form.getRawValue();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    const id = this.tipoId;
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar ' + (this.isEdit() ? 'actualización' : 'creación'), mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar' })) { this.saving.set(false); return; }
    const actual = this.form.getRawValue();
    if (this.form.invalid || this.form.disabled || !this.editor.valido(accion) || id !== this.tipoId ||
        Object.keys(value).some(key => value[key] !== actual[key])) {
      this.saving.set(false);
      this.errorMessage.set('Los datos cambiaron durante la confirmación. Confirma nuevamente.');
      return;
    }
    const request$ = accion === 'Editar'
      ? this.tipoClienteService.update(id!, value)
      : this.tipoClienteService.create(value);

    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        const saved = res?.data;
        if (res?.success !== true || !saved || !Number.isSafeInteger(saved.id) || saved.id <= 0 ||
            (accion === 'Editar' && saved.id !== this.tipoId)) {
          this.errorMessage.set('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/tipo-clientes']);
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMessage.set(err.error?.message ?? 'No se pudo guardar la clasificación.');
      }
    });
  }
}
