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
import { ReglaFiscalImpuesto } from '../../core/models/impuesto.model';
import { ImpuestoService } from '../../services/impuesto.service';

import { esIdAlcance, guardadoComercialConfirmado, coincidenciaComercial, idsRespuestaValidos, parseIdsAlcance, validarIdsAlcance } from '../../shared/validacion/alcance-comercial';

@Component({
  selector: 'app-impuesto-form',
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
  templateUrl: './impuesto-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './impuesto-form.component.scss'
})
export class ImpuestoFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Impuestos');
  readonly loading = signal(false);
  readonly errorCarga = signal(false);
  private borradorInicial: string | null = null;
  private firmaBorrador(): string { return JSON.stringify(this.form.getRawValue()); }
  hayCambios(): boolean { return this.borradorInicial === null || this.borradorInicial !== this.firmaBorrador(); }
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving()&&this.isEdit(),()=>JSON.stringify([this.impuestoId,this.generacion,this.form.getRawValue()]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    const disponible = () => !this.saving();
    if (!disponible() || this.editor.pendiente() || !this.form) return;
    const snapshot = () => JSON.stringify([this.form.getRawValue()]);
    const borrador = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/impuestos']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot(), () => this.router.navigate(['/impuestos']), () => this.hayCambios());
  }

  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private impuestoId: number | null = null;
  private generacion = 0;
  private lectura?: Subscription;
  private iniciado = false;
  readonly guardadoIncierto = signal(false);

  readonly reglasFiscales=signal<ReglaFiscalImpuesto[]>([]);
  readonly reglasConsultadas=signal(false);
  form = this.fb.group({
    reglaImpuestoPerfilFiscalId:[null as number|null],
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

  private readonly valoresIniciales = this.form.getRawValue();

  constructor(private service: ImpuestoService, private route: ActivatedRoute, private router: Router) {
    effect(() => {
      const vigente = this.autorizado(this.isEdit() ? 'Editar' : 'Crear');
      if (vigente) return;
      untracked(() => {
        if (!this.iniciado) return;
        ++this.generacion;
        this.lectura?.unsubscribe();
        this.form.reset(this.valoresIniciales);
    this.borradorInicial = this.firmaBorrador();
        this.form.disable();
        this.loading.set(false);
        this.saving.set(false);
        this.errorCarga.set(this.isEdit() && esIdAlcance(this.impuestoId));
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
    this.reglasFiscales.set([]);this.reglasConsultadas.set(false);
    this.lectura?.unsubscribe();
    this.impuestoId = null;
    this.isEdit.set(param !== null);
    this.form.reset(this.valoresIniciales);
    this.borradorInicial = this.firmaBorrador();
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
      this.impuestoId = id;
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
    const id = this.impuestoId;
    if (!esIdAlcance(id) || this.loading() || this.saving() || !this.autorizado('Editar')) return;
    const generacion = ++this.generacion;
    this.lectura?.unsubscribe();
    this.form.reset(this.valoresIniciales);
    this.borradorInicial = this.firmaBorrador();
    const actual = () => generacion === this.generacion && this.impuestoId === id && this.autorizado('Editar');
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
        const i = res?.data;
        if (res?.success !== true || !i || i.id !== id ||
            typeof i.nombre !== 'string' || !i.nombre.trim() ||
            (i.tipo !== 'Porcentaje' && i.tipo !== 'MontoFijo') ||
            !Number.isFinite(i.tasa) || i.tasa < 0 ||
            !Number.isSafeInteger(i.prioridad) || typeof i.activo !== 'boolean' ||
            typeof i.codigo !== 'string' || !i.codigo.trim() ||
            (i.descripcion != null && typeof i.descripcion !== 'string') ||
            [i.incluidoEnPrecio, i.seCalculaAntesDescuento, i.acumulativo, i.requiereRetencion].some(v => typeof v !== 'boolean') ||
            (i.tipo === 'MontoFijo' && i.montoFijo == null) ||
            (i.montoFijo != null && (!Number.isFinite(i.montoFijo) || i.montoFijo < 0)) ||
            !idsRespuestaValidos(i.productoIds) || !idsRespuestaValidos(i.categoriaIds) || !idsRespuestaValidos(i.clienteExentoIds) || !idsRespuestaValidos(i.proveedorExentoIds) || !Array.isArray(i.operaciones) || i.operaciones.length === 0 || new Set(i.operaciones).size !== i.operaciones.length || !i.operaciones.every(op => op === 'Venta' || op === 'Compra') ||
            (i.fechaInicio != null && typeof i.fechaInicio !== 'string') || (i.fechaFin != null && typeof i.fechaFin !== 'string')) {
          this.errorCarga.set(true);
          this.errorMessage.set('No se pudo confirmar la identidad o el alcance del registro.');
          return;
        }
        this.guardadoIncierto.set(false);
        this.form.enable();
        this.form.patchValue({
          nombre: i.nombre, codigo: i.codigo, descripcion: i.descripcion, reglaImpuestoPerfilFiscalId:i.reglaImpuestoPerfilFiscalId??null,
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
        this.borradorInicial=this.firmaBorrador();
      }, error: fallo });
  }

  consultarReglasFiscales():void {
    const g=this.generacion,accion=this.isEdit()?'Editar':'Crear';
    if(!this.autorizado(accion))return;
    this.service.reglasFiscales().pipe(take(1),takeUntilDestroyed(this.editor.destroyRef)).subscribe({next:r=>{
      if(g!==this.generacion||!this.autorizado(accion))return;
      if(r.success&&Array.isArray(r.data)){this.reglasFiscales.set(r.data);this.reglasConsultadas.set(true);}
    },error:()=>{if(g===this.generacion&&this.autorizado(accion))this.errorMessage.set('No se pudieron consultar las reglas fiscales.');}});
  }
  aplicarReglaFiscal(id:number|null):void {
    const r=this.reglasFiscales().find(x=>x.id===id);
    if(r)this.form.patchValue({tipo:'Porcentaje',tasa:r.regla.tasa,incluidoEnPrecio:r.regla.incluidoEnPrecio,montoFijo:null});
  }
  async submit(): Promise<void> {
    if(!this.hayCambios()) return;
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.autorizado(accion) || this.form.disabled || this.loading() || this.saving() || this.guardadoIncierto()) return;
    const generacion = this.generacion, id = this.impuestoId;
    if (accion === 'Editar' && !esIdAlcance(id)) return;
    const actual = () => generacion === this.generacion && id === this.impuestoId && this.autorizado(accion);
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.errorMessage.set(null);
    const v = this.form.getRawValue();
    if (!Number.isSafeInteger(v.prioridad) || (v.tipo !== 'Porcentaje' && v.tipo !== 'MontoFijo')) {
      this.errorMessage.set('Revisa el tipo y la prioridad del registro.'); return;
    }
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
        (v.tipo === 'MontoFijo' && v.montoFijo == null) ||
        (v.montoFijo != null && (!Number.isFinite(v.montoFijo) || v.montoFijo < 0)) || operaciones.length === 0) {
      this.errorMessage.set('Revisa la tasa, el monto fijo y las operaciones del impuesto.');
      return;
    }
    const valor = {
      ...(v.reglaImpuestoPerfilFiscalId?{reglaImpuestoPerfilFiscalId:v.reglaImpuestoPerfilFiscalId}:{}),
      nombre: v.nombre!.trim(), codigo: v.codigo!.trim().toUpperCase(), descripcion: v.descripcion || undefined,
      tipo: v.tipo!, tasa: v.tasa!, montoFijo: v.montoFijo ?? undefined,
      fechaInicio: v.fechaInicio || undefined, fechaFin: v.fechaFin || undefined,
      incluidoEnPrecio: !!v.incluidoEnPrecio, seCalculaAntesDescuento: !!v.seCalculaAntesDescuento,
      acumulativo: !!v.acumulativo, prioridad: v.prioridad!, requiereRetencion: !!v.requiereRetencion,
      operaciones,
      productoIds, categoriaIds,
      clienteExentoIds, proveedorExentoIds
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
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/impuestos']);
      },
      error: fallo
    });
  }
}
