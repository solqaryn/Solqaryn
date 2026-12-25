import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, inject, signal, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { Subscription, take, defaultIfEmpty } from 'rxjs';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { DescuentoService } from '../../services/descuento.service';

import { esIdAlcance, guardadoComercialConfirmado, coincidenciaComercial, idsRespuestaValidos, parseIdsAlcance, validarIdsAlcance } from '../../shared/validacion/alcance-comercial';

@Component({
  selector: 'app-descuento-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule,
    ReactiveFormsModule,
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
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving()&&this.isEdit()&&this.descuentoId!==null,
      ()=>JSON.stringify([this.descuentoId,this.generacion,this.guardadoIncierto(),this.form.getRawValue()]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    if (this.saving() || this.editor.pendiente()) return;
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    const generacion = this.generacion;
    const borrador = JSON.stringify(this.form.getRawValue());
    await this.editor.descartar(accion,
      () => !this.saving() && generacion === this.generacion && borrador === JSON.stringify(this.form.getRawValue()),
      () => this.router.navigate(['/descuentos']),()=>this.hayCambios());
  }

  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private descuentoId: number | null = null;
  private generacion = 0;
  private lectura?: Subscription;
  private iniciado = false;
  readonly guardadoIncierto = signal(false);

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

  private readonly valoresIniciales = this.form.getRawValue();
  private borradorInicial = JSON.stringify(this.valoresIniciales);
  hayCambios(): boolean { return this.borradorInicial !== JSON.stringify(this.form.getRawValue()); }

  constructor(private service: DescuentoService, private route: ActivatedRoute, private router: Router) {
    effect(() => {
      const vigente = this.autorizado(this.isEdit() ? 'Editar' : 'Crear');
      if (vigente) return;
      untracked(() => {
        if (!this.iniciado) return;
        ++this.generacion;
        this.lectura?.unsubscribe();
        this.form.reset(this.valoresIniciales);
        this.form.disable();
        this.loading.set(false);
        this.saving.set(false);
        this.errorCarga.set(this.isEdit() && esIdAlcance(this.descuentoId));
        this.errorMessage.set('No hay autorización vigente para administrar este registro.');
        this.editor.cerrar(false);
      });
    });
  }

  private autorizado(accion: 'Crear' | 'Editar'): boolean {
    return this.editor.valido(accion) && (accion !== 'Editar' || this.editor.valido('Ver'));
  }

  ngOnInit(): void {
    this.iniciado = true;
    if (this.editor.ref) this.cargarRuta(this.editor.id ?? null);
    else this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(p => this.cargarRuta(p.get('id')));
  }

  private cargarRuta(param: string | number | null): void {
    ++this.generacion;
    this.lectura?.unsubscribe();
    this.descuentoId = null;
    this.isEdit.set(param !== null);
    this.form.reset(this.valoresIniciales);
    this.borradorInicial = JSON.stringify(this.form.getRawValue());
    this.form.disable();
    this.loading.set(false);
    this.saving.set(false);
    this.errorCarga.set(false);
    this.guardadoIncierto.set(false);
    this.errorMessage.set(null);
    if (param !== null) {
      const valor = String(param);
      const id = /^[1-9][0-9]*$/.test(valor) ? Number(valor) : null;
      if (!esIdAlcance(id)) {
        this.errorMessage.set('Identificador de registro inválido.');
        return;
      }
      this.descuentoId = id;
    }
    if (!this.autorizado(this.isEdit() ? 'Editar' : 'Crear')) {
      this.errorMessage.set('No hay autorización vigente para administrar este registro.');
      this.editor.cerrar(false);
      return;
    }
    if (this.isEdit()) this.reintentarRegistro();
    else this.form.enable();
  }

  reintentarRegistro(): void {
    const id = this.descuentoId;
    if (!esIdAlcance(id) || this.loading() || this.saving() || !this.autorizado('Editar')) return;
    const generacion = ++this.generacion;
    this.lectura?.unsubscribe();
    this.form.reset(this.valoresIniciales);
    const actual = () => generacion === this.generacion && this.descuentoId === id && this.autorizado('Editar');
    this.loading.set(true);
    this.errorCarga.set(false);
    this.errorMessage.set(null);
    this.form.disable();
    const fallo = () => {
      if (!actual()) return;
      this.loading.set(false);
      this.form.disable();
      this.errorCarga.set(true);
      this.errorMessage.set('No se pudo cargar el registro. Reintenta la consulta.');
    };
    this.lectura = this.service.getById(id).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef)).subscribe({ next: (res) => {
        if (!actual()) return;
        this.loading.set(false);
        const d = res?.data;
        if (res?.success !== true || !d || d.id !== id ||
            typeof d.nombre !== 'string' || !d.nombre.trim() ||
            (d.tipo !== 'Porcentaje' && d.tipo !== 'MontoFijo') ||
            !Number.isFinite(d.valor) || d.valor < 0 ||
            !Number.isSafeInteger(d.prioridad) || typeof d.activo !== 'boolean' ||
            (d.tipo === 'Porcentaje' && d.valor > 100) ||
            typeof d.requiereAprobacion !== 'boolean' || typeof d.acumulable !== 'boolean' ||
            (d.descripcion != null && typeof d.descripcion !== 'string') ||
            (d.codigoPromocional != null && typeof d.codigoPromocional !== 'string') ||
            [d.montoMinimo, d.montoMaximoDescuento].some(n => n != null && (!Number.isFinite(n) || n < 0)) ||
            [d.cantidadMinima, d.limiteTotalUsos, d.limiteUsosPorCliente].some(n => n != null && (!Number.isSafeInteger(n) || n < 0)) ||
            !idsRespuestaValidos(d.productoIds) || !idsRespuestaValidos(d.categoriaIds) || !idsRespuestaValidos(d.clienteIds) || !idsRespuestaValidos(d.rolIds) ||
            (d.fechaInicio != null && typeof d.fechaInicio !== 'string') || (d.fechaFin != null && typeof d.fechaFin !== 'string')) {
          this.errorCarga.set(true);
          this.errorMessage.set('No se pudo confirmar la identidad o el alcance del registro.');
          return;
        }
        this.guardadoIncierto.set(false);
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
        this.borradorInicial = JSON.stringify(this.form.getRawValue());
      }, error: fallo });
  }

  async submit(): Promise<void> {
    if(this.isEdit()&&!this.hayCambios())return;
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.autorizado(accion) || this.form.disabled || this.loading() || this.saving() || this.guardadoIncierto()) return;
    const generacion = this.generacion, id = this.descuentoId;
    if (accion === 'Editar' && !esIdAlcance(id)) return;
    const actual = () => generacion === this.generacion && id === this.descuentoId && this.autorizado(accion);
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.errorMessage.set(null);
    const v = this.form.getRawValue();
    if (!Number.isSafeInteger(v.prioridad) || (v.tipo !== 'Porcentaje' && v.tipo !== 'MontoFijo')) {
      this.errorMessage.set('Revisa el tipo y la prioridad del registro.'); return;
    }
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
      nombre: v.nombre!.trim(), descripcion: v.descripcion || undefined, codigoPromocional: v.codigoPromocional?.trim() || undefined,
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
    const confirmado = await this.editor.confirmar(accion, {
      titulo: 'Confirmar ' + (accion === 'Editar' ? 'actualización' : 'creación'),
      mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar'
    }).catch(() => false);
    if (!confirmado || !actual() || this.form.invalid || this.form.disabled ||
        JSON.stringify(this.form.getRawValue()) !== JSON.stringify(v)) {
      if (generacion === this.generacion) this.saving.set(false);
      return;
    }
    const fallo = () => {
      if (!actual()) return;
      this.saving.set(false);
      this.guardadoIncierto.set(true);
      this.form.disable();
      this.errorCarga.set(accion === 'Editar');
      this.errorMessage.set(accion === 'Editar'
        ? 'El servidor no confirmó el guardado. Reintenta la carga antes de volver a guardar.'
        : 'El servidor no confirmó el guardado. Vuelve al listado y verifica el registro antes de reintentar.');
    };
    const request$ = accion === 'Editar' ? this.service.update(id!, valor) : this.service.create(valor);
    request$.pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (!guardadoComercialConfirmado(res, id) || !coincidenciaComercial(valor, res?.data)) {
          fallo(); return;
        }
        this.saving.set(false);
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/descuentos']);
      },
      error: fallo
    });
  }
}
