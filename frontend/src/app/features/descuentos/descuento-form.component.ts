import { Component, OnInit, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DescuentoService } from '../../services/descuento.service';

function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

function parseIds(texto: string | null | undefined): number[] | null {
  if (!texto?.trim()) return [];
  const parts = texto.split(',').map(s => s.trim());
  const ids = parts.map(Number);
  return parts.every(s => /^[1-9]\d*$/.test(s)) && ids.every(validId) ? ids : null;
}

@Component({
  selector: 'app-descuento-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule
],
  templateUrl: './descuento-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './descuento-form.component.scss'
})
export class DescuentoFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readyForSave = false;
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private descuentoId: number | null = null;

  form = this.fb.group({
    nombre: ['', Validators.required],
    descripcion: [''],
    codigoPromocional: [''],
    tipo: ['Porcentaje' as 'Porcentaje' | 'MontoFijo', Validators.required],
    valor: [0, [Validators.required, Validators.min(0)]],
    fechaInicio: [''],
    fechaFin: [''],
    montoMinimo: [null as number | null],
    montoMaximoDescuento: [null as number | null],
    cantidadMinima: [null as number | null],
    requiereAprobacion: [false],
    acumulable: [false],
    prioridad: [100, Validators.required],
    limiteTotalUsos: [null as number | null],
    limiteUsosPorCliente: [null as number | null],
    // Simplificación (documentada): IDs separados por coma en vez de
    // autocompletado visual de productos/categorías/clientes/roles.
    productoIdsTexto: [''],
    categoriaIdsTexto: [''],
    clienteIdsTexto: [''],
    rolIdsTexto: ['']
  });

  constructor(private service: DescuentoService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam === null) {
      this.readyForSave = true;
      return;
    }
    this.isEdit.set(true);
    this.form.disable();
    const id = Number(idParam);
    if (!/^[1-9]\d*$/.test(idParam) || !validId(id)) {
      this.loadError.set('El ID del descuento no es válido.');
      return;
    }
    this.descuentoId = id;
    this.loading.set(true);
    this.service.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        const d = res.data;
        if (!res.success || !d || d.id !== id ||
            ![d.productoIds, d.categoriaIds, d.clienteIds, d.rolIds].every(ids => Array.isArray(ids) && ids.every(validId))) {
          this.loadError.set('No se pudo verificar el descuento y su alcance.');
          this.loading.set(false);
          return;
        }
        this.form.patchValue({
          nombre: d.nombre, descripcion: d.descripcion, codigoPromocional: d.codigoPromocional,
          tipo: d.tipo, valor: d.valor,
          fechaInicio: d.fechaInicio?.substring(0, 10), fechaFin: d.fechaFin?.substring(0, 10),
          montoMinimo: d.montoMinimo ?? null, montoMaximoDescuento: d.montoMaximoDescuento ?? null,
          cantidadMinima: d.cantidadMinima ?? null,
          requiereAprobacion: d.requiereAprobacion, acumulable: d.acumulable, prioridad: d.prioridad,
          limiteTotalUsos: d.limiteTotalUsos ?? null, limiteUsosPorCliente: d.limiteUsosPorCliente ?? null,
          productoIdsTexto: d.productoIds.join(', '),
          categoriaIdsTexto: d.categoriaIds.join(', '),
          clienteIdsTexto: d.clienteIds.join(', '),
          rolIdsTexto: d.rolIds.join(', ')
        });
        this.form.enable();
        this.readyForSave = true;
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('No se pudo cargar el descuento.');
        this.loading.set(false);
      }
    });
  }

  submit(): void {
    if (!this.readyForSave || this.loading() || this.saving() || this.form.disabled || this.form.invalid) return;
    const v = this.form.getRawValue();
    const productoIds = parseIds(v.productoIdsTexto);
    const categoriaIds = parseIds(v.categoriaIdsTexto);
    const clienteIds = parseIds(v.clienteIdsTexto);
    const rolIds = parseIds(v.rolIdsTexto);
    if (productoIds === null || categoriaIds === null || clienteIds === null || rolIds === null) {
      this.errorMessage.set('Revisa los IDs de alcance: usa enteros positivos separados por coma.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set(null);
    const valor = {
      nombre: v.nombre!, descripcion: v.descripcion || undefined, codigoPromocional: v.codigoPromocional || undefined,
      tipo: v.tipo!, valor: v.valor!,
      fechaInicio: v.fechaInicio || undefined, fechaFin: v.fechaFin || undefined,
      montoMinimo: v.montoMinimo ?? undefined, montoMaximoDescuento: v.montoMaximoDescuento ?? undefined,
      cantidadMinima: v.cantidadMinima ?? undefined,
      requiereAprobacion: !!v.requiereAprobacion, acumulable: !!v.acumulable, prioridad: v.prioridad!,
      limiteTotalUsos: v.limiteTotalUsos ?? undefined, limiteUsosPorCliente: v.limiteUsosPorCliente ?? undefined,
      productoIds, categoriaIds, clienteIds, rolIds
    };

    const request$ = this.isEdit() ? this.service.update(this.descuentoId!, valor) : this.service.create(valor);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.saving.set(false);
        if (!res.success) {
          this.errorMessage.set(res.message || 'No se pudo guardar el descuento.');
          return;
        }
        this.readyForSave = false;
        this.router.navigate(['/descuentos']);
      },
      error: (err) => { this.saving.set(false); this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el descuento.'); }
    });
  }
}
