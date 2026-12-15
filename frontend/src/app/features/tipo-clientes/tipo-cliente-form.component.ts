import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TipoClienteService } from '../../services/tipo-cliente.service';

@Component({
  selector: 'app-tipo-cliente-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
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
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly loading = signal(false);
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
      nombre: ['', [Validators.required, Validators.maxLength(100)]],
      descripcion: ['', Validators.maxLength(500)],
      colorHex: ['#9E9E9E', [Validators.required, Validators.pattern(/^#[0-9A-Fa-f]{6}$/)]],
      orden: [0, [Validators.required, Validators.min(0)]],
      esPredeterminado: [false],
      activo: [true]
    });

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam !== null) {
      this.isEdit.set(true);
      this.form.disable();
      const id = Number(idParam);
      if (!/^\d+$/.test(idParam) || !Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
        this.errorMessage.set('La clasificación solicitada no es válida.');
        return;
      }

      this.loading.set(true);
      this.tipoClienteService.getById(id).subscribe({
        next: (res) => {
          const data = res?.data;
          if (!data || data.id !== id) {
            this.loading.set(false);
            this.errorMessage.set('No se pudo cargar la clasificación solicitada.');
            return;
          }

          this.form.patchValue(data);
          this.esSistema.set(data.esSistema);
          this.codigo.set(data.codigo);
          this.tipoId = id;
          this.form.enable();
          if (data.codigo === 'SIN_CLASIFICAR') {
            this.form.get('activo')?.disable();
            this.form.get('esPredeterminado')?.disable();
          }
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.errorMessage.set('No se pudo cargar la clasificación solicitada. Vuelva al listado e inténtelo de nuevo.');
        }
      });
    }
  }

  revealColorPickerFocus(picker: HTMLInputElement): void {
    const view = picker.ownerDocument.defaultView;
    if (!view) return;

    // Native focus can leave part of the color input outside the viewport at zoom.
    // Wait for the browser's own focus scroll, then reveal only a clipped keyboard target.
    view.requestAnimationFrame(() => {
      if (!picker.isConnected || picker.ownerDocument.activeElement !== picker ||
          !picker.matches(':focus-visible')) return;

      const bounds = picker.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > view.innerHeight ||
          bounds.left < 0 || bounds.right > picker.ownerDocument.documentElement.clientWidth) {
        picker.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      }
    });
  }

  submit(): void {
    if (!this.form.valid || this.loading() || this.saving() || (this.isEdit() && this.tipoId === null)) return;

    this.saving.set(true);
    this.errorMessage.set(null);

    const value = this.form.getRawValue();
    const request$ = this.isEdit()
      ? this.tipoClienteService.update(this.tipoId!, value)
      : this.tipoClienteService.create(value);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.router.navigate(['/tipo-clientes']);
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMessage.set(err.error?.message ?? 'No se pudo guardar la clasificación.');
      }
    });
  }
}
