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
import { ImpuestoService } from '../../services/impuesto.service';

import { esIdAlcance, guardadoComercialConfirmado, idsRespuestaValidos, parseIdsAlcance, validarIdsAlcance } from '../../shared/validacion/alcance-comercial';

@Component({
  selector: 'app-impuesto-form',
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
  templateUrl: './impuesto-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './impuesto-form.component.scss'
})
export class ImpuestoFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Impuestos');
  readonly loading = signal(false);
  readonly errorCarga = signal(false);
  cancelarModal(): void { if (!this.saving()) this.editor.cerrar(false); }

  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private impuestoId: number | null = null;

  form = this.fb.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)]],
    descripcion: [''],
    tipo: ['Porcentaje' as 'Porcentaje' | 'MontoFijo', Validators.required],
    tasa: [0, [Validators.required, Validators.min(0)]],
    montoFijo: [null as number | null],
    fechaInicio: [''],
    fechaFin: [''],
    incluidoEnPrecio: [false],
    seCalculaAntesDescuento: [false],
    acumulativo: [true],
    prioridad: [100, Validators.required],
    requiereRetencion: [false],
    aplicaVenta: [true],
    aplicaCompra: [false],
    productoIdsTexto: ['', validarIdsAlcance],
    categoriaIdsTexto: ['', validarIdsAlcance],
    clienteExentoIdsTexto: ['', validarIdsAlcance],
    proveedorExentoIdsTexto: ['', validarIdsAlcance]
  });

  constructor(private service: ImpuestoService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    const idParam = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    const edicion = idParam != null;
    if (!this.editor.valido(edicion ? 'Editar' : 'Crear')) { this.form.disable(); this.editor.cerrar(false); return; }
    if (edicion) {
      this.isEdit.set(true);
      this.impuestoId = Number(idParam);
      if (!esIdAlcance(this.impuestoId)) { this.form.disable(); this.errorMessage.set('Identificador de registro inválido.'); return; }
      this.reintentarRegistro();
    }
  }

  reintentarRegistro(): void {
    const id = this.impuestoId;
    if (!esIdAlcance(id) || this.loading() || this.saving() || !this.editor.valido('Editar')) return;
    this.loading.set(true);
    this.errorCarga.set(false);
    this.errorMessage.set(null);
    this.form.disable();
    this.service.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({ next: (res) => {
        this.loading.set(false);
        const i = res?.data;
        if (!this.editor.valido('Editar') || res?.success !== true || !i || i.id !== id ||
            !idsRespuestaValidos(i.productoIds) || !idsRespuestaValidos(i.categoriaIds) || !idsRespuestaValidos(i.clienteExentoIds) || !idsRespuestaValidos(i.proveedorExentoIds) || !Array.isArray(i.operaciones) || !i.operaciones.every(op => op === 'Venta' || op === 'Compra') ||
            (i.fechaInicio != null && typeof i.fechaInicio !== 'string') || (i.fechaFin != null && typeof i.fechaFin !== 'string')) {
          this.errorCarga.set(true);
          this.errorMessage.set('No se pudo confirmar la identidad o el alcance del registro.');
          return;
        }
        this.form.enable();
        this.form.patchValue({
          nombre: i.nombre, codigo: i.codigo, descripcion: i.descripcion,
          tipo: i.tipo, tasa: i.tasa, montoFijo: i.montoFijo ?? null,
          fechaInicio: i.fechaInicio?.substring(0, 10), fechaFin: i.fechaFin?.substring(0, 10),
          incluidoEnPrecio: i.incluidoEnPrecio, seCalculaAntesDescuento: i.seCalculaAntesDescuento,
          acumulativo: i.acumulativo, prioridad: i.prioridad, requiereRetencion: i.requiereRetencion,
          aplicaVenta: i.operaciones.includes('Venta'), aplicaCompra: i.operaciones.includes('Compra'),
          productoIdsTexto: i.productoIds.join(', '), categoriaIdsTexto: i.categoriaIds.join(', '),
          clienteExentoIdsTexto: i.clienteExentoIds.join(', '), proveedorExentoIdsTexto: i.proveedorExentoIds.join(', ')
        });
        // Codigo es la identidad técnica estable usada por el seed y por
        // snapshots/integraciones. Puede definirse al crear, no renombrarse.
        this.form.controls.codigo.disable({ emitEvent: false });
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
    const clienteExentoIds = parseIdsAlcance(v.clienteExentoIdsTexto);
    const proveedorExentoIds = parseIdsAlcance(v.proveedorExentoIdsTexto);
    if (productoIds === null || categoriaIds === null || clienteExentoIds === null || proveedorExentoIds === null) {
      this.errorMessage.set('Corrige los identificadores del alcance antes de guardar.');
      return;
    }
    if (v.fechaInicio && v.fechaFin && v.fechaInicio > v.fechaFin) {
      this.errorMessage.set('La fecha final no puede preceder a la inicial.');
      return;
    }
    const operaciones: string[] = [];
    if (v.aplicaVenta) operaciones.push('Venta');
    if (v.aplicaCompra) operaciones.push('Compra');

    if (v.tasa == null || !Number.isFinite(v.tasa) || v.tasa < 0 ||
        (v.tipo === 'MontoFijo' && (v.montoFijo == null || !Number.isFinite(v.montoFijo) || v.montoFijo < 0)) || operaciones.length === 0) {
      this.errorMessage.set('Revisa la tasa, el monto fijo y las operaciones del impuesto.');
      return;
    }
    const valor = {
      nombre: v.nombre!.trim(), codigo: v.codigo!.trim(), descripcion: v.descripcion || undefined,
      tipo: v.tipo!, tasa: v.tasa!, montoFijo: v.montoFijo ?? undefined,
      fechaInicio: v.fechaInicio || undefined, fechaFin: v.fechaFin || undefined,
      incluidoEnPrecio: !!v.incluidoEnPrecio, seCalculaAntesDescuento: !!v.seCalculaAntesDescuento,
      acumulativo: !!v.acumulativo, prioridad: v.prioridad!, requiereRetencion: !!v.requiereRetencion,
      operaciones,
      productoIds, categoriaIds,
      clienteExentoIds, proveedorExentoIds
    };

    this.saving.set(true);
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar ' + (this.isEdit() ? 'actualización' : 'creación'), mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar' })) { this.saving.set(false); return; }
    if (!this.editor.valido(accion) || this.form.invalid || this.form.disabled || JSON.stringify(this.form.getRawValue()) !== JSON.stringify(v)) {
      this.saving.set(false);
      this.errorMessage.set('El registro o sus permisos cambiaron durante la confirmación. Revisa los datos.');
      return;
    }
    const request$ = this.isEdit() ? this.service.update(this.impuestoId!, valor) : this.service.create(valor);
    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        if (!guardadoComercialConfirmado(res, this.impuestoId)) {
          this.errorMessage.set('El servidor no confirmó el guardado. Verifica el registro antes de volver a intentarlo.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/impuestos']);
      },
      error: (err) => { this.saving.set(false); this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el impuesto.'); }
    });
  }
}
