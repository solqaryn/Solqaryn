import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ProveedorService } from '../../services/proveedor.service';
import { ProveedorFormValue } from '../../core/models/proveedor.model';

@Component({
  selector: 'app-proveedor-form',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './proveedor-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './proveedor-form.component.scss'
})
export class ProveedorFormComponent implements OnInit {
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private proveedorId: number | null = null;

  form!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private proveedorService: ProveedorService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', Validators.required],
      telefono: [''],
      documento: [''],
      correo: [''],
      direccion: ['']
    });

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam === null) return;

    this.isEdit.set(true);
    this.form.disable();
    const id = Number(idParam);
    if (!/^\d+$/.test(idParam) || !Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.errorMessage.set('El proveedor solicitado no es válido.');
      return;
    }

    this.loading.set(true);
    this.proveedorService.getById(id).subscribe({
      next: (res) => {
        if (!res.data || res.data.id !== id) {
          this.loading.set(false);
          this.errorMessage.set('No se pudo cargar el proveedor.');
          return;
        }
        this.form.patchValue({
          nombre: res.data.nombre,
          telefono: res.data.telefono ?? '',
          documento: res.data.documento ?? '',
          correo: res.data.correo ?? '',
          direccion: res.data.direccion ?? ''
        });
        this.proveedorId = id;
        this.form.enable();
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('No se pudo cargar el proveedor. Vuelve al listado e inténtalo nuevamente.');
      }
    });
  }

  submit(): void {
    if (!this.form.valid || this.loading() || this.saving() || (this.isEdit() && this.proveedorId === null)) return;

    this.saving.set(true);
    this.errorMessage.set(null);

    const value: ProveedorFormValue = this.form.getRawValue();
    const request$ = this.isEdit()
      ? this.proveedorService.update(this.proveedorId!, value)
      : this.proveedorService.create(value);

    request$.subscribe({
      next: () => { this.saving.set(false); this.router.navigate(['/proveedores']); },
      error: (err) => { this.saving.set(false); this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el proveedor.'); }
    });
  }
}
