import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { ViewChild } from '@angular/core';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { SucursalFormValue } from '../../core/models/sucursal.model';
import { SucursalService } from '../../services/sucursal.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { SucursalGaleriaComponent } from './sucursal-galeria.component';

interface EmpresaOpcion {
  id: number;
  nombre: string;
  activa: boolean;
}

@Component({
  selector: 'app-sucursal-form',
  standalone: true,
  imports: [DireccionSelectorComponent, TelefonoReglaSelectorComponent, MatTooltipModule, MatDialogModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    SucursalGaleriaComponent
],
  templateUrl: './sucursal-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './sucursal-form.component.scss'
})
export class SucursalFormComponent implements OnInit {
  direccionActual:DireccionGeograficaEntrada|null=null;
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  telefonoOriginal = "";
  readonly editor = crearEditorInstitucional('Sucursales');
  private borradorInicial: string | null = null;
  hayCambios():boolean{return this.borradorInicial===null||this.borradorInicial!==JSON.stringify(this.form.getRawValue())||!!this.galeria()?.modificada();}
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
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/sucursales']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot() && galeria === this.galeria() && fotos === galeria?.fotos() && retiros === galeria?.retiros(), () => this.router.navigate(['/sucursales']), () => this.hayCambios());
  }
  readonly galeria = viewChild(SucursalGaleriaComponent);
  readonly galeriaPropietaria = signal<{ id: number; empresaId: number } | null>(null);
  galeriaEnOperacion(): boolean { return !!(this.galeria()?.guardando() || this.galeria()?.preparando()); }
  galeriaPendiente(): boolean { return this.galeriaEnOperacion() || !!this.galeria()?.modificada(); }

  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private registroCargado = false;
  readonly isEdit = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly empresas = signal<EmpresaOpcion[]>([]);
  readonly empresasLoading = signal(false);
  readonly empresasError = signal<string | null>(null);
  readonly zonasSugeridas = [
    'America/Tegucigalpa',
    'America/Guatemala',
    'America/El_Salvador',
    'America/Managua',
    'America/Costa_Rica',
    'America/Panama',
    'America/Mexico_City',
    'America/New_York'
  ];

  private readonly empresasUrl = `${environment.apiUrl}/empresas`;
  private sucursalId: number | null = null;

  readonly form = this.fb.group({
    empresaId: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    codigo: ['', [Validators.required, Validators.maxLength(40)]],
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    direccionEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    direccion: ['', [Validators.maxLength(500)]],
    telefono: ['', [Validators.maxLength(50)]],
    correo: ['', [Validators.email, Validators.maxLength(254)]],
    zonaHoraria: ['America/Tegucigalpa', [Validators.required, Validators.maxLength(100)]]
  });

  constructor(
    private sucursalService: SucursalService,
    private http: HttpClient,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.borradorInicial=JSON.stringify(this.form.getRawValue());
    const idParam = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    if (this.editor.ref && !this.editor.valido(idParam ? 'Editar' : 'Crear')) { this.editor.cerrar(false); return; }
    if (!idParam) {
      this.cargarEmpresas();
      return;
    }

    const id = Number(idParam);
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.errorMessage.set('El identificador de la sucursal no es válido.');
      this.form.disable();
      return;
    }

    this.isEdit.set(true);
    this.sucursalId = id;
    this.cargarSucursal(id);
    this.cargarEmpresas();
  }

  async submit(): Promise<void> {
    if(!this.hayCambios())return;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.form.disabled || this.saving() || this.loading() || !this.empresaPropietariaValida() || this.galeriaPendiente() || (this.isEdit() && !this.registroCargado)) return;

    this.saving.set(true);
    this.errorMessage.set(null);

    const raw = this.form.getRawValue();
    const empresaId = Number(raw.empresaId);
    if (!Number.isSafeInteger(empresaId) || empresaId <= 0 || !this.empresaPropietariaValida()) {
      this.saving.set(false);
      this.form.controls.empresaId.setErrors({ tenantOwnerRequired: true });
      return;
    }

    const tel=this.selectorTelefono?.resultado(raw.telefono,this.telefonoOriginal)
      ?? resolverEdicionTelefono(raw.telefono,this.telefonoOriginal,undefined);
    if(!tel.valido){this.saving.set(false);this.errorMessage.set('Selecciona un país y un prefijo válidos para el teléfono.');return;}
    const value: SucursalFormValue = {
      empresaId,
      codigo: raw.codigo?.trim() ?? '',
      nombre: raw.nombre?.trim() ?? '',
      direccion: this.opcional(raw.direccion),...(raw.direccionEntrada?{direccionEntrada:raw.direccionEntrada}:{}),
      telefono: this.opcional(raw.telefono),
      ...(tel.entrada?{telefonoEntrada:tel.entrada}:{}),
      correo: this.opcional(raw.correo),
      zonaHoraria: raw.zonaHoraria?.trim() || 'America/Tegucigalpa'
    };

    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!await this.editor.confirmar(accion, { titulo: 'Confirmar ' + (this.isEdit() ? 'actualización' : 'creación'), mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar' })) { this.saving.set(false); return; }
    const request$ = this.isEdit()
      ? this.sucursalService.update(this.sucursalId!, value)
      : this.sucursalService.create(value);

    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        const saved = res?.data;
        if (res?.success !== true || !saved || !Number.isSafeInteger(saved.id) || saved.id <= 0 ||
            (accion === 'Editar' && saved.id !== this.sucursalId)) {
          this.errorMessage.set('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/sucursales']);
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMessage.set(mensajeVisible('sucursales', err.error?.message ?? 'No se pudo guardar la sucursal.'));
      }
    });
  }

  empresaPropietariaValida(): boolean {
    if (this.empresasLoading() || this.empresasError()) return false;
    const id = this.form.controls.empresaId.value;
    return Number.isSafeInteger(id) && id === this.tenant.empresaIdVerificada() &&
      this.empresas().some(e => e.id === id && e.activa);
  }

  cargarEmpresas(): void {
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (this.empresasLoading() || this.saving() || !this.editor.valido(accion)) return;
    const empresaAutorizada = this.tenant.empresaIdVerificada();
    this.empresasLoading.set(true);
    this.empresasError.set(null);
    this.empresas.set([]);
    this.form.controls.empresaId.disable();
    const fail = () => {
      this.empresas.set([]);
      this.empresasLoading.set(false);
      this.empresasError.set('No se pudieron cargar las empresas. Reintenta antes de guardar.');
      this.form.controls.empresaId.disable();
    };
    this.http.get<ApiResponse<EmpresaOpcion[]>>(this.empresasUrl).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        // /empresas retorna exclusivamente la empresa autorizada de la sesión.
        if (!empresaAutorizada || !this.editor.valido(accion) ||
            empresaAutorizada !== this.tenant.empresaIdVerificada() ||
            res?.success !== true || !Array.isArray(res.data) || res.data.length > 1 ||
            !res.data.every(e => e && e.id === empresaAutorizada &&
              typeof e.nombre === 'string' && !!e.nombre.trim() && typeof e.activa === 'boolean')) {
          fail();
          return;
        }
        this.empresas.set(res.data);
        this.empresasLoading.set(false);
        if (!res.data.some(e => e.activa)) {
          this.empresasError.set('No hay una empresa propietaria activa disponible. Reintenta antes de guardar.');
          return;
        }
        if (!this.loading() && !this.form.disabled && (!this.isEdit() || this.registroCargado)) this.form.controls.empresaId.enable();
      },
      error: fail
    });
  }

  private cargarSucursal(id: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.form.disable();

    this.sucursalService.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        const sucursal = res?.data;
        if (res?.success !== true || !sucursal || sucursal.id !== id ||
            typeof sucursal.nombre !== 'string' || !sucursal.nombre.trim() ||
            typeof sucursal.codigo !== 'string' || !sucursal.codigo.trim() ||
            typeof sucursal.zonaHoraria !== 'string' || !sucursal.zonaHoraria.trim()) {
          this.loading.set(false);
          this.errorMessage.set('No se pudo cargar la sucursal.');
          return;
        }
        this.telefonoOriginal = sucursal.telefono ?? "";
        this.direccionActual=sucursal.direccionGeografica??null;this.form.patchValue({
          empresaId: sucursal.empresaId ?? null,
          codigo: sucursal.codigo,
          nombre: sucursal.nombre,
          direccion: sucursal.direccion ?? '',
          telefono: sucursal.telefono ?? '',
          correo: sucursal.correo ?? '',
          zonaHoraria: sucursal.zonaHoraria
        });
        this.borradorInicial=JSON.stringify(this.form.getRawValue());
        this.galeriaPropietaria.set(sucursal.empresaId && sucursal.empresaId > 0 ? { id: sucursal.id, empresaId: sucursal.empresaId } : null);
        this.registroCargado = true;
        this.form.enable();
        if (this.empresasLoading() || this.empresasError()) this.form.controls.empresaId.disable();
        if (!sucursal.empresaId) {
          this.form.controls.empresaId.markAsTouched();
          this.errorMessage.set('Esta sucursal proviene del rollout legado y todavía no tiene una empresa propietaria válida. Selecciona un Empresa ID antes de guardar.');
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(mensajeVisible('sucursales', err.error?.message || 'No se pudo cargar la sucursal.'));
      }
    });
  }

  private opcional(value: string | null | undefined): string | null {
    const limpio = value?.trim();
    return limpio ? limpio : null;
  }
}
