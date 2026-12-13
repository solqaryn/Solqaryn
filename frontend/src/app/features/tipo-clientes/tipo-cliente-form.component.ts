import { Component, OnInit, signal, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap } from 'rxjs';

import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
  readonly loadFailed = signal(false);
  private readonly destroyRef = inject(DestroyRef);
  private routeVersion = 0;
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

    this.route.paramMap.pipe(
      switchMap(params => {
        this.routeVersion++;
        this.saving.set(false);
        this.loadFailed.set(false);
        this.errorMessage.set(null);
        this.esSistema.set(false);
        this.codigo.set(null);
        this.tipoId = null;
        this.form.enable();
        this.form.reset({
          nombre: '', descripcion: '', colorHex: '#9E9E9E',
          orden: 0, esPredeterminado: false, activo: true
        });

        const idParam = params.get('id');
        this.isEdit.set(idParam !== null);
        this.loading.set(idParam !== null);
        if (idParam === null) return of(null);
        const id = Number(idParam);
        if (!/^[1-9][0-9]*$/.test(idParam) || !Number.isSafeInteger(id) || id > 2147483647) {
          return of(null);
        }
        return this.tipoClienteService.getById(id).pipe(
          map(res => res.success && res.data?.id === id ? res.data : null),
          catchError(() => of(null))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((data: TipoCliente | null) => {
      if (this.isEdit()) {
        if (!data) {
          this.loadFailed.set(true);
        } else {
          this.tipoId = data.id;
          this.form.patchValue(data);
          this.esSistema.set(data.esSistema);
          this.codigo.set(data.codigo);
          if (data.codigo === 'SIN_CLASIFICAR') {
            this.form.get('activo')?.disable();
            this.form.get('esPredeterminado')?.disable();
          }
        }
      }
      this.loading.set(false);
    });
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
    if (this.loading() || this.loadFailed() || this.saving() || this.form.invalid ||
        (this.isEdit() && this.tipoId === null)) return;
    const routeVersion = this.routeVersion;

    this.saving.set(true);
    this.errorMessage.set(null);

    const value = this.form.getRawValue();
    const request$ = this.isEdit()
      ? this.tipoClienteService.update(this.tipoId!, value)
      : this.tipoClienteService.create(value);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (routeVersion !== this.routeVersion) return;
        this.saving.set(false);
        this.router.navigate(['/tipo-clientes']);
      },
      error: (err) => {
        if (routeVersion !== this.routeVersion) return;
        this.saving.set(false);
        this.errorMessage.set(err.error?.message ?? 'No se pudo guardar la clasificación.');
      }
    });
  }
}
