import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { DocumentoSelectorComponent } from '../../shared/documentos/documento-selector.component';
import { DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
import { ViewChild } from '@angular/core';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, signal, ChangeDetectionStrategy, computed, inject, viewChild } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ProveedorService } from '../../services/proveedor.service';
import { ProveedorFormValue } from '../../core/models/proveedor.model';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-proveedor-form',
  standalone: true,
  imports: [DireccionSelectorComponent, DocumentoSelectorComponent, TelefonoReglaSelectorComponent, MatTooltipModule, RegistroGaleriaComponent, MatDialogModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './proveedor-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './proveedor-form.component.scss'
})
export class ProveedorFormComponent implements OnInit {
  direccionActual:DireccionGeograficaEntrada|null=null;
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  telefonoOriginal = "";
  @ViewChild("selectorDocumento") selectorDocumento?:DocumentoSelectorComponent;
  documentoExistente=false;
  documentoResumen?:DocumentoIdentidadResumen;
  readonly editor = crearEditorInstitucional('Proveedores');
  private readonly tenant = inject(TenantContextService);
  private readonly fb = inject(FormBuilder);
  private readonly proveedorService = inject(ProveedorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly contextoInicial = this.tenant.contextoVerificado();

  readonly galeriaEmpresa = computed(() => this.contextoInicial === this.tenant.contextoVerificado()
    ? this.contextoInicial?.empresaId ?? null : null);
  readonly galeriaId = signal<number | null>(null);
  readonly galeria = viewChild(RegistroGaleriaComponent);
  readonly loading = signal(false);
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly detalleFallido = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private activoOriginal = true;
  private proveedorId: number | null = null;
  private generacion = 0;
  private lectura?: Subscription;

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    telefono: ['', Validators.maxLength(30)],
    documento: ['', Validators.maxLength(50)],
    correo: ['', [Validators.email, Validators.maxLength(150)]],
    direccionEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    direccion: ['', Validators.maxLength(300)]
  });

  galeriaEnOperacion(): boolean {
    return !!(this.galeria()?.guardando() || this.galeria()?.preparando());
  }

  galeriaPendiente(): boolean {
    return this.galeriaEnOperacion() || !!this.galeria()?.cargando() || !!this.galeria()?.modificada();
  }

  private contextoValido(accion = this.isEdit() ? 'Editar' : 'Crear'): boolean {
    return !!this.contextoInicial && this.contextoInicial === this.tenant.contextoVerificado() &&
      this.editor.valido(accion) && (!this.isEdit() || this.editor.valido('Ver'));
  }

  puedeGuardar(): boolean {
    return this.contextoValido() && !this.form.invalid && !this.form.disabled &&
      !this.loading() && !this.saving() && !this.detalleFallido() && !this.galeriaPendiente();
  }

  private borradorInicial: string | null = null;
  hayCambios():boolean{return !!this.selectorDocumento?.modificado()||this.borradorInicial===null||this.borradorInicial!==JSON.stringify(this.form.getRawValue())||!!this.galeria()?.modificada();}
  confirmarCambioIdentidad(): Promise<boolean> {
    const galeria=this.galeria(),fotos=galeria?.fotos(),retiros=galeria?.retiros();
    return confirmarCambioIdentidadEditor(this.editor,()=>this.isEdit()&&!this.saving()&&!this.galeriaEnOperacion()&&
      galeria===this.galeria()&&fotos===galeria?.fotos()&&retiros===galeria?.retiros(),()=>JSON.stringify(this.form.getRawValue()),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    const disponible = () => !this.saving() && !this.galeriaEnOperacion();
    if (!disponible() || this.editor.pendiente() || !this.form) return;
    const snapshot = () => JSON.stringify([this.form.getRawValue()]);
    const borrador = snapshot();
    const galeria = this.galeria(), fotos = galeria?.fotos(), retiros = galeria?.retiros();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/proveedores']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot() && galeria === this.galeria() && fotos === galeria?.fotos() && retiros === galeria?.retiros(), () => this.router.navigate(['/proveedores']), () => this.hayCambios());
  }

  ngOnInit(): void {
    if (this.editor.ref) {
      this.abrirRegistro(this.editor.id ?? null);
    } else {
      // Angular puede reutilizar el componente al cambiar el parámetro.
      this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params =>
        this.abrirRegistro(params.get('id')));
    }
  }

  private abrirRegistro(param: string | number | null): void {
    ++this.generacion;
    this.lectura?.unsubscribe();
    this.galeriaId.set(null);
    this.loading.set(false);
    this.saving.set(false);
    this.detalleFallido.set(false);
    this.errorMessage.set(null);
    this.proveedorId = null;
    this.activoOriginal = true;
    this.telefonoOriginal = "";this.selectorTelefono?.reset();this.documentoExistente=false;this.documentoResumen=undefined;this.selectorDocumento?.reset();
    this.isEdit.set(param !== null);
    this.form.reset();this.borradorInicial=JSON.stringify(this.form.getRawValue());
    this.form.disable();
    if (!this.contextoValido()) {
      this.errorMessage.set('No tienes autorización para abrir este proveedor en la empresa activa.');
      if (this.editor.ref) this.editor.cerrar(false);
      return;
    }
    if (param === null) {
      this.form.enable();
      return;
    }
    const id = Number(param);
    if (!Number.isSafeInteger(id) || id <= 0 || !/^[1-9]\d*$/.test(String(param))) {
      this.errorMessage.set('El identificador del proveedor no es válido.');
      return;
    }
    this.proveedorId = id;
    this.recargarDetalle();
  }

  recargarDetalle(): void {
    const id = this.proveedorId;
    if (!id || !this.isEdit() || this.loading() || this.saving() || !this.contextoValido()) return;
    const g = ++this.generacion;
    this.lectura?.unsubscribe();
    this.form.disable();
    this.galeriaId.set(null);
    this.detalleFallido.set(false);
    this.errorMessage.set(null);
    this.loading.set(true);
    const vigente = () => g === this.generacion && id === this.proveedorId && !this.editor.destroyRef.destroyed;
    const fail = () => {
      if (!vigente()) return;
      this.loading.set(false);
      this.detalleFallido.set(true);
      this.errorMessage.set('No se pudo cargar el registro.');
    };
    this.lectura = this.proveedorService.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        const p = res?.data;
        if (!this.contextoValido() || res?.success !== true || !p || p.id !== id ||
            typeof p.nombre !== 'string' || !p.nombre.trim() || typeof p.activo !== 'boolean' ||
            ![p.telefono, p.documento, p.correo, p.direccion].every(v => v == null || typeof v === 'string')) {
          fail();
          return;
        }
        this.activoOriginal = p.activo;
        this.telefonoOriginal = p.telefono ?? "";
        this.documentoExistente=!!(p.documentoRegistrado||p.documento);this.documentoResumen=p.documentoResumen;
        this.direccionActual=p.direccionGeografica??null;this.form.reset({
          nombre: p.nombre, telefono: p.telefono ?? '', documento: p.documento ?? '',
          correo: p.correo ?? '', direccion: p.direccion ?? ''
        });
        this.borradorInicial=JSON.stringify(this.form.getRawValue());
        this.form.enable();
        this.galeriaId.set(id);
        this.loading.set(false);
      },
      error: fail
    });
  }

  private valor(): ProveedorFormValue {
    const raw = this.form.getRawValue();
    return {
      nombre: raw.nombre.trim(),
      telefono: raw.telefono.trim() || undefined,
      documento: raw.documento.trim() || undefined,
      correo: raw.correo.trim() || undefined,
      direccion: raw.direccion.trim() || undefined, ...(raw.direccionEntrada?{direccionEntrada:raw.direccionEntrada}:{}),
      activo: this.isEdit() ? this.activoOriginal : true
    };
  }

  async submit(): Promise<void> {
    if(!this.hayCambios())return;
    this.form.markAllAsTouched();
    if (!this.puedeGuardar()) return;
    const g = this.generacion;
    const id = this.proveedorId;
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    const value = this.valor();
    const telefonoActual=()=>this.selectorTelefono?.resultado(value.telefono,this.telefonoOriginal)
      ?? resolverEdicionTelefono(value.telefono,this.telefonoOriginal,undefined);
    const tel=telefonoActual();
    const doc=this.selectorDocumento?.resultado();
    if(doc&&!doc.valido){this.errorMessage.set(doc.motivo);return;}
    if(!tel.valido){this.errorMessage.set('Selecciona un país y un prefijo válidos para el teléfono.');return;}
    const vigente = () => g === this.generacion && id === this.proveedorId && !this.editor.destroyRef.destroyed;
    this.saving.set(true);
    this.errorMessage.set(null);
    const confirmado = await this.editor.confirmar(accion, {
      titulo: 'Confirmar ' + (accion === 'Editar' ? 'actualización' : 'creación'),
      mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar'
    });
    if (!vigente()) return;
    if (!confirmado || !this.contextoValido(accion) || this.form.invalid || this.form.disabled ||
        this.loading() || this.detalleFallido() || this.galeriaPendiente() ||
        JSON.stringify(value) !== JSON.stringify(this.valor()) || JSON.stringify(tel)!==JSON.stringify(telefonoActual()) || JSON.stringify(doc)!==JSON.stringify(this.selectorDocumento?.resultado())) {
      this.saving.set(false);
      if (confirmado && this.contextoValido(accion)) this.errorMessage.set('Los datos cambiaron durante la confirmación. Confirma nuevamente.');
      return;
    }
    const request$ = accion === 'Editar' && id !== null
      ? this.proveedorService.update(id, {...value,...(tel.entrada?{telefonoEntrada:tel.entrada}:{}),...(doc?.entrada?{documento:undefined,documentoEntrada:doc.entrada}:{})})
      : this.proveedorService.create({...value,...(tel.entrada?{telefonoEntrada:tel.entrada}:{}),...(doc?.entrada?{documento:undefined,documentoEntrada:doc.entrada}:{})});
    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.saving.set(false);
        if (!this.contextoValido(accion)) return;
        const saved = res?.data;
        if (res?.success !== true || !saved || !Number.isSafeInteger(saved.id) || saved.id <= 0 ||
            (accion === 'Editar' && saved.id !== id) || saved.nombre !== value.nombre ||
            typeof saved.activo !== 'boolean') {
          this.errorMessage.set('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/proveedores']);
      },
      error: err => {
        if (!vigente()) return;
        this.saving.set(false);
        if (this.contextoValido(accion)) this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el proveedor.');
      }
    });
  }
}
