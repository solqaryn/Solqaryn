import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { DocumentoSelectorComponent } from '../../shared/documentos/documento-selector.component';
import { DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
import { ViewChild } from '@angular/core';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ClienteService } from '../../services/cliente.service';
import { TipoClienteService } from '../../services/tipo-cliente.service';
import { TipoCliente } from '../../core/models/tipo-cliente.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CreditoCliente, CreditoClienteService } from './credito-cliente.service';

@Component({
  selector: 'app-cliente-form',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, DireccionSelectorComponent, DocumentoSelectorComponent, TelefonoReglaSelectorComponent, MatTooltipModule, MatDialogModule, CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatSelectModule],
  templateUrl: './cliente-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cliente-form.component.scss'
})
export class ClienteFormComponent implements OnInit {
  direccionActual:DireccionGeograficaEntrada|null=null;
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  telefonoOriginal = "";
  @ViewChild("selectorDocumento") selectorDocumento?:DocumentoSelectorComponent;
  documentoExistente=false;
  documentoResumen?:DocumentoIdentidadResumen;
  readonly editor = crearEditorInstitucional('Clientes');
  readonly loading = signal(false);
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving()&&!this.creditoSaving()&&this.isEdit(),()=>JSON.stringify([this.clienteId,this.form.getRawValue(),this.creditoForm.getRawValue(),this.bloqueoForm.getRawValue(),this.excepcionForm.getRawValue()]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    const disponible = () => !this.saving() && !this.creditoSaving();
    if (!disponible() || this.editor.pendiente() || !this.form) return;
    const snapshot = () => JSON.stringify([this.form.getRawValue(),this.creditoForm.getRawValue(),this.bloqueoForm.getRawValue(),this.excepcionForm.getRawValue()]);
    const borrador = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/clientes']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot(), () => this.router.navigate(['/clientes']),()=>this.hayCambios());
  }
  private activoOriginal = true;

  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly tiposClientes = signal<TipoCliente[]>([]);
  readonly tiposLoading = signal(false);
  readonly tiposError = signal<string | null>(null);
  readonly registroCargado = signal(false);
  readonly tipoOriginal = signal<{ id: number; nombre: string } | null>(null);
  readonly credito = signal<CreditoCliente | null>(null);
  readonly creditoLoading = signal(false);
  readonly creditoError = signal<string | null>(null);
  readonly creditoOperacionError = signal<string | null>(null);
  readonly creditoSaving = signal(false);
  readonly puedeCrearCredito = signal(false);
  readonly puedeEditarCredito = signal(false);
  private clienteId: number | null = null;

  private datosIniciales='';
  private creditoInicial='';
  private bloqueoInicial='';
  private excepcionInicial='';
  hayCambios(): boolean {
    return !!this.selectorDocumento?.modificado() || this.datosIniciales!==JSON.stringify(this.form.getRawValue()) ||
      this.creditoInicial!==JSON.stringify(this.creditoForm.getRawValue()) ||
      this.bloqueoInicial!==JSON.stringify(this.bloqueoForm.getRawValue()) ||
      this.excepcionInicial!==JSON.stringify(this.excepcionForm.getRawValue());
  }
  form!: FormGroup;
  creditoForm!: FormGroup;
  bloqueoForm!: FormGroup;
  excepcionForm!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private clienteService: ClienteService,
    private tipoClienteService: TipoClienteService,
    private creditoService: CreditoClienteService,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', Validators.required],
      telefono: [''],
      identidadORTN: [''],
      correo: [''],
    direccionEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
      direccion: [''],
      tipoClienteId: [null]
    });
    this.creditoForm = this.fb.group({
      moneda: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(3)]],
      limiteCredito: [0, [Validators.required, Validators.min(0)]],
      diasCredito: [0, [Validators.required, Validators.min(0)]],
      umbralAlertaPorcentaje: [null, [Validators.min(0.0001), Validators.max(100)]]
    });
    this.bloqueoForm = this.fb.group({ motivo: ['', Validators.required] });
    this.excepcionForm = this.fb.group({ monto: [0, [Validators.required, Validators.min(0.01)]], vigenteHastaLocal: ['', Validators.required] });
    this.datosIniciales=JSON.stringify(this.form.getRawValue());
    this.creditoInicial=JSON.stringify(this.creditoForm.getRawValue());
    this.bloqueoInicial=JSON.stringify(this.bloqueoForm.getRawValue());
    this.excepcionInicial=JSON.stringify(this.excepcionForm.getRawValue());

    this.puedeCrearCredito.set(this.permisosRuntime.puede('Clientes', 'Crear'));
    this.puedeEditarCredito.set(this.permisosRuntime.puede('Clientes', 'Editar'));

    const idParam = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    if (this.editor.ref && !this.editor.valido(idParam ? 'Editar' : 'Crear')) { this.editor.cerrar(false); return; }
    if (idParam) {
      this.isEdit.set(true);
      this.clienteId = Number(idParam);
      this.deshabilitarFormulariosCredito();
      if (!Number.isSafeInteger(this.clienteId) || this.clienteId <= 0) {
        this.form.disable();
        this.errorMessage.set('El identificador del cliente no es válido.');
        return;
      }
      this.loading.set(true);
      this.cargarTiposCliente();
      const fail = () => {
        this.loading.set(false);
        this.form.disable();
        this.errorMessage.set('No se pudo cargar el cliente.');
      };
      this.clienteService.getById(this.clienteId).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
        next: res => {
          if (res?.success !== true || res.data?.id !== this.clienteId || typeof res.data?.nombre !== 'string' || !res.data.nombre.trim() ||
              typeof res.data.activo !== 'boolean' ||
              !Number.isSafeInteger(res.data.tipoClienteId) || res.data.tipoClienteId <= 0 ||
              typeof res.data.tipoClienteNombre !== 'string' || !res.data.tipoClienteNombre.trim()) {
            fail();
            return;
          }
          this.activoOriginal = res.data.activo;
        this.telefonoOriginal = res.data.telefono ?? "";
          this.documentoExistente=!!(res.data.documentoRegistrado||res.data.identidadORTN);this.documentoResumen=res.data.documentoResumen;
          this.tipoOriginal.set({ id: res.data.tipoClienteId, nombre: res.data.tipoClienteNombre });
          this.direccionActual=res.data.direccionGeografica??null;this.form.patchValue(res.data);
          this.datosIniciales=JSON.stringify(this.form.getRawValue());
          this.registroCargado.set(true);
          this.loading.set(false);
          if (!this.tiposLoading() && !this.tiposError()) this.form.get('tipoClienteId')?.enable();
          this.cargarCredito();
        },
        error: fail
      });
    } else {
      this.cargarTiposCliente();
    }
  }

  cargarTiposCliente(): void {
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (this.tiposLoading() || this.saving() || !this.editor.valido(accion) ||
        (this.isEdit() && !this.loading() && !this.registroCargado())) return;
    this.tiposLoading.set(true);
    this.tiposError.set(null);
    this.tiposClientes.set([]);
    const selector = this.form.get('tipoClienteId');
    selector?.disable();
    const fail = () => {
      this.tiposClientes.set([]);
      this.tiposLoading.set(false);
      this.tiposError.set('No se pudieron cargar las clasificaciones de clientes. Reintenta antes de guardar.');
    };
    this.tipoClienteService.getActivos().pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.editor.valido(accion) || res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(t => t && Number.isSafeInteger(t.id) && t.id > 0 &&
              typeof t.nombre === 'string' && !!t.nombre.trim() && t.activo === true &&
              typeof t.colorHex === 'string') ||
            new Set(res.data.map(t => t.id)).size !== res.data.length) {
          fail();
          return;
        }
        this.tiposClientes.set(res.data);
        this.tiposLoading.set(false);
        if (!this.loading() && !this.form.disabled && (!this.isEdit() || this.registroCargado())) selector?.enable();
      },
      error: fail
    });
  }

  tipoOriginalNoDisponible(): boolean {
    const original = this.tipoOriginal();
    return !!original && !this.tiposClientes().some(t => t.id === original.id);
  }

  clasificacionValida(): boolean {
    if (this.tiposLoading() || this.tiposError()) return false;
    const id = this.form.get('tipoClienteId')?.value;
    return id === null || this.tiposClientes().some(t => t.id === id) ||
      (this.isEdit() && this.registroCargado() && this.tipoOriginal()?.id === id);
  }

  async submit(): Promise<void> {
    if(this.isEdit()&&!this.selectorDocumento?.modificado()&&this.datosIniciales===JSON.stringify(this.form.getRawValue()))return;
    if (this.form.invalid || this.form.disabled || this.loading() || this.saving() || this.creditoSaving() ||
        !this.clasificacionValida() || (this.isEdit() && !this.registroCargado())) return;
    this.saving.set(true);
    this.errorMessage.set(null);
    const value = this.form.getRawValue() as any;
    const tel=this.selectorTelefono?.resultado(value.telefono,this.telefonoOriginal)
      ?? resolverEdicionTelefono(value.telefono,this.telefonoOriginal,undefined);
    if(!tel.valido){this.saving.set(false);this.errorMessage.set('Selecciona un país y un prefijo válidos para el teléfono.');return;}
    if(tel.entrada)value.telefonoEntrada=tel.entrada;
    const doc=this.selectorDocumento?.resultado();
    if(doc&&!doc.valido){this.saving.set(false);this.errorMessage.set(doc.motivo);return;}
    if(doc?.entrada){value.documentoEntrada=doc.entrada;value.identidadORTN=null;}
    // PUT conserva la clasificación existente cuando no se envía un ID positivo.
    // No reenviar un tipo inactivo ni sustituirlo silenciosamente por el predeterminado.
    if (this.isEdit() && this.tipoOriginalNoDisponible() && value.tipoClienteId === this.tipoOriginal()?.id) {
      value.tipoClienteId = null;
    }
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar ' + (this.isEdit() ? 'actualización' : 'creación'), mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar' })) { this.saving.set(false); return; }
    if(JSON.stringify(doc)!==JSON.stringify(this.selectorDocumento?.resultado())){this.saving.set(false);this.errorMessage.set("El documento cambió durante la confirmación.");return;}
    const request$ = this.isEdit()
      ? this.clienteService.update(this.clienteId!, { ...value, activo: this.activoOriginal })
      : this.clienteService.create(value);
    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        const saved = res?.data;
        if (res?.success !== true || !saved || !Number.isSafeInteger(saved.id) || saved.id <= 0 ||
            (accion === 'Editar' && saved.id !== this.clienteId)) {
          this.errorMessage.set('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/clientes']); },
      error: (err) => { this.saving.set(false); this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el cliente.'); }
    });
  }

  cargarCredito(): void {
    if (!this.clienteId || !this.registroCargado() || this.creditoLoading() || this.creditoSaving()) return;
    const clienteId = this.clienteId;
    this.creditoLoading.set(true);
    this.creditoError.set(null);
    this.creditoOperacionError.set(null);
    this.deshabilitarFormulariosCredito();
    const fail = () => {
      this.credito.set(null);
      this.deshabilitarFormulariosCredito();
      this.creditoError.set('No se pudo cargar la política de crédito.');
      this.creditoLoading.set(false);
      this.snackBar.open('No se pudo cargar la política de crédito.', 'Cerrar', { duration: 5000 });
    };
    this.creditoService.getByCliente(this.clienteId).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (res?.success !== true || !Array.isArray(res.data) ||
            res.data.some(item => !this.creditoValido(item, clienteId))) {
          fail();
          return;
        }
        const actual = res.data[0] ?? null;
        this.credito.set(actual);
        if (actual) {
          this.creditoForm.patchValue({
            moneda: actual.moneda,
            limiteCredito: actual.limiteCredito,
            diasCredito: actual.diasCredito,
            umbralAlertaPorcentaje: actual.umbralAlertaPorcentaje
          });
        } else {
          this.creditoService.getMonedaBase().pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
            next: unidad=>{
              if(this.clienteId!==clienteId||!unidad?.success||!unidad.data||!/^[A-Z]{3}$/.test(unidad.data.codigo)){fail();return;}
              this.creditoForm.patchValue({moneda:unidad.data.codigo});
              this.creditoInicial=JSON.stringify(this.creditoForm.getRawValue());
              this.aplicarPermisosCredito();
              this.creditoLoading.set(false);
            }, error:fail
          });
          return;
        }
        this.creditoInicial=JSON.stringify(this.creditoForm.getRawValue());
        this.aplicarPermisosCredito();
        this.creditoLoading.set(false);
      },
      error: fail
    });
  }

  async guardarCredito(): Promise<void> {
    if(this.credito()&&this.creditoInicial===JSON.stringify(this.creditoForm.getRawValue()))return;
    const puedeMutar = this.credito() ? this.puedeEditarCredito() : this.puedeCrearCredito();
    if (!puedeMutar || !this.clienteId || this.creditoForm.invalid || this.creditoForm.disabled || this.creditoLoading() || this.creditoError() || this.creditoSaving()) return;
    const expectedId = this.credito()?.id ?? null;
    const value = this.creditoForm.getRawValue();
    this.creditoOperacionError.set(null);
    this.creditoSaving.set(true);
    if (!await this.editor.confirmar(this.credito() ? 'Editar' : 'Crear', { titulo: 'Confirmar política de crédito', mensaje: '¿Deseas guardar la política de crédito del cliente?', confirmarTexto: 'Guardar' })) { this.creditoSaving.set(false); return; }
    const op = this.credito()
      ? this.creditoService.actualizar(this.credito()!.id, value)
      : this.creditoService.crear(this.clienteId, value);
    op.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (!this.aceptarCredito(res, expectedId)) return;
        this.aplicarPermisosCredito();
        this.snackBar.open('Política de crédito guardada.', 'Cerrar', { duration: 3000 });
      },
      error: (err) => { this.creditoSaving.set(false); this.creditoOperacionError.set(err.error?.message ?? 'No se pudo guardar la política de crédito.'); }
    });
  }

  async aplicarBloqueo(): Promise<void> {
    const actual = this.credito();
    if (!this.puedeEditarCredito() || !actual || this.bloqueoForm.invalid) return;
    if (this.creditoSaving() || this.creditoLoading() || this.creditoError()) return;
    this.creditoOperacionError.set(null);
    this.creditoSaving.set(true);
    if (!await this.editor.confirmar('Editar', { titulo: 'Aplicar bloqueo de crédito', mensaje: '¿Deseas realizar esta operación sobre el crédito del cliente?', confirmarTexto: 'Confirmar' })) { this.creditoSaving.set(false); return; }
    this.creditoService.bloquear(actual.id, String(this.bloqueoForm.value.motivo).trim()).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => { if (this.aceptarCredito(res, actual.id)) {this.bloqueoForm.reset({ motivo: '' });this.bloqueoInicial=JSON.stringify(this.bloqueoForm.getRawValue());} },
      error: (err) => { this.creditoSaving.set(false); this.creditoOperacionError.set(err.error?.message ?? 'No se pudo aplicar el bloqueo.'); }
    });
  }

  async liberarBloqueo(): Promise<void> {
    const actual = this.credito();
    if (!this.puedeEditarCredito() || !actual) return;
    if (this.creditoSaving() || this.creditoLoading() || this.creditoError()) return;
    this.creditoOperacionError.set(null);
    this.creditoSaving.set(true);
    if (!await this.editor.confirmar('Editar', { titulo: 'Liberar bloqueo de crédito', mensaje: '¿Deseas realizar esta operación sobre el crédito del cliente?', confirmarTexto: 'Confirmar' })) { this.creditoSaving.set(false); return; }
    this.creditoService.liberarBloqueo(actual.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => { this.aceptarCredito(res, actual.id); },
      error: (err) => { this.creditoSaving.set(false); this.creditoOperacionError.set(err.error?.message ?? 'No se pudo liberar el bloqueo.'); }
    });
  }

  async autorizarExcepcion(): Promise<void> {
    const actual = this.credito();
    if (!this.puedeEditarCredito() || !actual || this.excepcionForm.invalid) return;
    const value = this.excepcionForm.getRawValue();
    const vigenteHastaUtc = new Date(value.vigenteHastaLocal).toISOString();
    if (this.creditoSaving() || this.creditoLoading() || this.creditoError()) return;
    this.creditoOperacionError.set(null);
    this.creditoSaving.set(true);
    if (!await this.editor.confirmar('Editar', { titulo: 'Autorizar excepción de crédito', mensaje: '¿Deseas realizar esta operación sobre el crédito del cliente?', confirmarTexto: 'Confirmar' })) { this.creditoSaving.set(false); return; }
    this.creditoService.autorizarExcepcion(actual.id, Number(value.monto), vigenteHastaUtc).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => { if (this.aceptarCredito(res, actual.id)) {this.excepcionForm.reset({ monto: 0, vigenteHastaLocal: '' });this.excepcionInicial=JSON.stringify(this.excepcionForm.getRawValue());} },
      error: (err) => { this.creditoSaving.set(false); this.creditoOperacionError.set(err.error?.message ?? 'No se pudo autorizar la excepción.'); }
    });
  }

  async revocarExcepcion(): Promise<void> {
    const actual = this.credito();
    if (!this.puedeEditarCredito() || !actual) return;
    if (this.creditoSaving() || this.creditoLoading() || this.creditoError()) return;
    this.creditoOperacionError.set(null);
    this.creditoSaving.set(true);
    if (!await this.editor.confirmar('Editar', { titulo: 'Revocar excepción de crédito', mensaje: '¿Deseas realizar esta operación sobre el crédito del cliente?', confirmarTexto: 'Confirmar' })) { this.creditoSaving.set(false); return; }
    this.creditoService.revocarExcepcion(actual.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => { this.aceptarCredito(res, actual.id); },
      error: (err) => { this.creditoSaving.set(false); this.creditoOperacionError.set(err.error?.message ?? 'No se pudo revocar la excepción.'); }
    });
  }

  private creditoValido(value: CreditoCliente | null | undefined, clienteId: number): value is CreditoCliente {
    return !!value && Number.isSafeInteger(value.id) && value.id > 0 &&
      value.clienteId === clienteId && typeof value.moneda === 'string' &&
      Number.isFinite(value.limiteCredito) && Number.isInteger(value.diasCredito) &&
      typeof value.bloqueadoAutomaticamente === 'boolean';
  }

  private aceptarCredito(res: { success: boolean; data: CreditoCliente }, expectedId: number | null): boolean {
    this.creditoSaving.set(false);
    if (!this.editor.valido(expectedId === null ? 'Crear' : 'Editar')) return false;
    const value = res?.data;
    if (res?.success !== true || !this.clienteId || !this.creditoValido(value, this.clienteId) ||
        (expectedId !== null && value.id !== expectedId)) {
      this.creditoOperacionError.set('No se confirmó la operación de crédito. Actualiza la política antes de reintentar.');
      return false;
    }
    this.credito.set(value);
    return true;
  }

  private aplicarPermisosCredito(): void {
    const puedeMutarPolitica = this.credito() ? this.puedeEditarCredito() : this.puedeCrearCredito();
    if (puedeMutarPolitica) {
      this.creditoForm.enable({ emitEvent: false });
    } else {
      this.creditoForm.disable({ emitEvent: false });
    }

    if (this.puedeEditarCredito()) {
      this.bloqueoForm.enable({ emitEvent: false });
      this.excepcionForm.enable({ emitEvent: false });
    } else {
      this.bloqueoForm.disable({ emitEvent: false });
      this.excepcionForm.disable({ emitEvent: false });
    }
  }

  private deshabilitarFormulariosCredito(): void {
    this.creditoForm.disable({ emitEvent: false });
    this.bloqueoForm.disable({ emitEvent: false });
    this.excepcionForm.disable({ emitEvent: false });
  }
}
