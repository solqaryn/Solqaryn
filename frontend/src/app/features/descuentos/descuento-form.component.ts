import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { DescuentoService } from '../../services/descuento.service';

import { esIdAlcance, guardadoComercialConfirmado, idsRespuestaValidos, parseIdsAlcance, validarIdsAlcance } from '../../shared/validacion/alcance-comercial';

@Component({
  selector: 'app-descuento-form',
  standalone: true,
  imports: [MatDialogModule, 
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
  readonly editor = crearEditorInstitucional('Descuentos');
  readonly loading = signal(false);
  readonly errorCarga = signal(false);
  cancelarModal(): void { if (!this.saving()) this.editor.cerrar(false); }

  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private descuentoId: number | null = null;

  form = this.fb.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    descripcion: [''],
    codigoPromocional: ['', Validators.maxLength(50)],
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
    productoIdsTexto: ['', validarIdsAlcance],
    categoriaIdsTexto: ['', validarIdsAlcance],
    clienteIdsTexto: ['', validarIdsAlcance],
    rolIdsTexto: ['', validarIdsAlcance]
  });

  constructor(private service: DescuentoService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    const idParam = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    const edicion = idParam != null;
    if (!this.editor.valido(edicion ? 'Editar' : 'Crear')) { this.form.disable(); this.editor.cerrar(false); return; }
    if (edicion) {
      this.isEdit.set(true);
      this.descuentoId = Number(idParam);
      if (!esIdAlcance(this.descuentoId)) { this.form.disable(); this.errorMessage.set('Identificador de registro inválido.'); return; }
      this.reintentarRegistro();
    }
  }

  reintentarRegistro(): void {
    const id = this.descuentoId;
    if (!esIdAlcance(id) || this.loading() || this.saving() || !this.editor.valido('Editar')) return;
    this.loading.set(true);
    this.errorCarga.set(false);
    this.errorMessage.set(null);
    this.form.disable();
    this.service.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({ next: (res) => {
        this.loading.set(false);
        const d = res?.data;
        if (!this.editor.valido('Editar') || res?.success !== true || !d || d.id !== id ||
            !idsRespuestaValidos(d.productoIds) || !idsRespuestaValidos(d.categoriaIds) || !idsRespuestaValidos(d.clienteIds) || !idsRespuestaValidos(d.rolIds) ||
            (d.fechaInicio != null && typeof d.fechaInicio !== 'string') || (d.fechaFin != null && typeof d.fechaFin !== 'string')) {
          this.errorCarga.set(true);
          this.errorMessage.set('No se pudo confirmar la identidad o el alcance del registro.');
          return;
        }
        this.form.enable();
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
      }, error: () => { this.loading.set(false); this.form.disable(); this.errorCarga.set(true); this.errorMessage.set('No se pudo cargar el registro.'); } });
  }

  async submit(): Promise<void> {
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.valido(accion) || this.form.disabled || this.loading() || this.saving()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.errorMessage.set(null);
    const v = this.form.getRawValue();
    const productoIds = parseIdsAlcance(v.productoIdsTexto);
    const categoriaIds = parseIdsAlcance(v.categoriaIdsTexto);
    const clienteIds = parseIdsAlcance(v.clienteIdsTexto);
    const rolIds = parseIdsAlcance(v.rolIdsTexto);
    if (productoIds === null || categoriaIds === null || clienteIds === null || rolIds === null) {
      this.errorMessage.set('Corrige los identificadores del alcance antes de guardar.');
      return;
    }
    if (v.fechaInicio && v.fechaFin && v.fechaInicio > v.fechaFin) {
      this.errorMessage.set('La fecha final no puede preceder a la inicial.');
      return;
    }
    if (v.valor == null || !Number.isFinite(v.valor) || v.valor < 0 || (v.tipo === 'Porcentaje' && v.valor > 100) ||
        [v.montoMinimo, v.montoMaximoDescuento].some(n => n != null && (!Number.isFinite(n) || n < 0)) ||
        [v.cantidadMinima, v.limiteTotalUsos, v.limiteUsosPorCliente].some(n => n != null && (!Number.isSafeInteger(n) || n < 0))) {
      this.errorMessage.set('Revisa el valor, los importes y los límites del descuento.');
      return;
    }
    const valor = {
      nombre: v.nombre!.trim(), descripcion: v.descripcion || undefined, codigoPromocional: v.codigoPromocional || undefined,
      tipo: v.tipo!, valor: v.valor!,
      fechaInicio: v.fechaInicio || undefined, fechaFin: v.fechaFin || undefined,
      montoMinimo: v.montoMinimo ?? undefined, montoMaximoDescuento: v.montoMaximoDescuento ?? undefined,
      cantidadMinima: v.cantidadMinima ?? undefined,
      requiereAprobacion: !!v.requiereAprobacion, acumulable: !!v.acumulable, prioridad: v.prioridad!,
      limiteTotalUsos: v.limiteTotalUsos ?? undefined, limiteUsosPorCliente: v.limiteUsosPorCliente ?? undefined,
      productoIds, categoriaIds,
      clienteIds, rolIds
    };

    this.saving.set(true);
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar ' + (this.isEdit() ? 'actualización' : 'creación'), mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar' })) { this.saving.set(false); return; }
    if (!this.editor.valido(accion) || this.form.invalid || this.form.disabled || JSON.stringify(this.form.getRawValue()) !== JSON.stringify(v)) {
      this.saving.set(false);
      this.errorMessage.set('El registro o sus permisos cambiaron durante la confirmación. Revisa los datos.');
      return;
    }
    const request$ = this.isEdit() ? this.service.update(this.descuentoId!, valor) : this.service.create(valor);
    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        if (!guardadoComercialConfirmado(res, this.descuentoId)) {
          this.errorMessage.set('El servidor no confirmó el guardado. Verifica el registro antes de volver a intentarlo.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/descuentos']);
      },
      error: (err) => { this.saving.set(false); this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el descuento.'); }
    });
  }
}
