import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CategoriaService } from '../../services/categoria.service';

@Component({
  selector: 'app-categoria-form',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  templateUrl: './categoria-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './categoria-form.component.scss'
})
export class CategoriaFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private categoriaId: number | null = null;

  form = this.fb.group({
    nombre: ['', Validators.required],
    descripcion: ['']
  });

  constructor(
    private categoriaService: CategoriaService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam === null) return;

    this.isEdit.set(true);
    this.form.disable();
    const id = Number(idParam);
    if (!/^\d+$/.test(idParam) || !Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.errorMessage.set('La categoría solicitada no es válida.');
      return;
    }

    this.loading.set(true);
    this.categoriaService.getById(id).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (!res.data || res.data.id !== id) {
          this.errorMessage.set('No se pudo cargar la categoría.');
          return;
        }
        this.form.patchValue({ nombre: res.data.nombre, descripcion: res.data.descripcion ?? '' });
        this.categoriaId = id;
        this.form.enable();
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('No se pudo cargar la categoría. Vuelve al listado e inténtalo nuevamente.');
      }
    });
  }

  submit(): void {
    if (!this.form.valid || this.loading() || this.saving() || (this.isEdit() && this.categoriaId === null)) return;

    this.saving.set(true);
    this.errorMessage.set(null);

    const value = { nombre: this.form.value.nombre!, descripcion: this.form.value.descripcion || undefined };
    const request$ = this.isEdit()
      ? this.categoriaService.update(this.categoriaId!, value)
      : this.categoriaService.create(value);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.router.navigate(['/categorias']);
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMessage.set(err.error?.message ?? 'No se pudo guardar la categoría.');
      }
    });
  }
}
