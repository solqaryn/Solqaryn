import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Component, OnInit, inject, signal, ChangeDetectionStrategy, computed, viewChild, effect, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { forkJoin, Subscription } from 'rxjs';
import { TipoUbicacionAlmacenOpcion, UbicacionAlmacen, UbicacionAlmacenFormValue } from '../../core/models/ubicacion-almacen.model';
import { Almacen } from '../../core/models/almacen.model';
import { AlmacenService } from '../../services/almacen.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';

interface AlmacenOpcion {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
}

interface PadreOpcion {
  id: number;
  codigo: string;
  nombre: string;
  activa: boolean;
}

@Component({
  selector: 'app-ubicacion-almacen-form',
  standalone: true,
  imports: [MatTooltipModule, RegistroGaleriaComponent, MatDialogModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule
],
  templateUrl: './ubicacion-almacen-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './ubicacion-almacen-form.component.scss'
})
export class UbicacionAlmacenFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('UbicacionesAlmacen');
  private readonly galeriaTenant = inject(TenantContextService);
  private readonly contextoInicial = this.galeriaTenant.contextoVerificado();
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly registroAbierto = signal(false);
  private parametroActual: string | number | null = null;
  private revalidandoPermisos = false;
  private contextoBloqueado = false;
  readonly galeriaEmpresa = computed(() => this.contextoInicial === this.galeriaTenant.contextoVerificado() ? this.contextoInicial?.empresaId ?? null : null);
  readonly galeriaId = signal<number | null>(null);
  readonly galeria = viewChild(RegistroGaleriaComponent);
  galeriaEnOperacion(): boolean { return !!(this.galeria()?.guardando() || this.galeria()?.preparando()); }
  galeriaPendiente(): boolean { return this.galeriaEnOperacion() || !!this.galeria()?.cargando() || !!this.galeria()?.modificada(); }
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
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/ubicaciones-almacen']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot() && galeria === this.galeria() && fotos === galeria?.fotos() && retiros === galeria?.retiros(), () => this.router.navigate(['/ubicaciones-almacen']), () => this.hayCambios());
  }

  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly loading = signal(true);
  readonly loadingPadres = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly cargaFallida = signal(false);
  private generacion = 0;
  private consulta?: Subscription;
  readonly padresError = signal<string | null>(null);
  private consultaPadres?: Subscription;
  private padresAlmacenId: number | null = null;
  readonly almacenes = signal<AlmacenOpcion[]>([]);
  readonly padres = signal<PadreOpcion[]>([]);
  readonly tipos = signal<TipoUbicacionAlmacenOpcion[]>([]);

  private ubicacionId: number | null = null;
  private ubicacionActual: UbicacionAlmacen | null = null;

  readonly form = this.fb.group({
    almacenId: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    ubicacionPadreId: this.fb.control<number | null>(null),
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(60)]],
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    tipo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]]
  });

  constructor(
    private ubicacionService: UbicacionAlmacenService,
    private almacenService: AlmacenService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    effect(() => {
      const abierto = this.registroAbierto();
      const mismoContexto = !!this.contextoInicial && this.contextoInicial === this.galeriaTenant.contextoVerificado();
      const revalidando = !this.editor.ref && mismoContexto && !this.permisosRuntime.cargado();
      const autorizado = this.contextoValido();
      if (!abierto || this.contextoBloqueado) return;
      untracked(() => {
        if (!autorizado) {
          if (revalidando) {
            if (!this.revalidandoPermisos) {
              this.revalidandoPermisos = true;
              this.limpiarRegistro();
              this.loading.set(true);
            }
          } else {
            this.bloquearContexto();
          }
        } else if (this.revalidandoPermisos) {
          this.abrirRegistro(this.parametroActual);
        }
      });
    });
  }

  private contextoValido(accion = this.isEdit() ? 'Editar' : 'Crear'): boolean {
    return !this.contextoBloqueado && !!this.contextoInicial && this.contextoInicial === this.galeriaTenant.contextoVerificado() &&
      this.editor.valido(accion) && (!this.isEdit() || this.editor.valido('Ver'));
  }

  puedeGuardar(): boolean {
    const raw = this.form.getRawValue();
    const propietario = this.almacenes().find(r => r.id === raw.almacenId);
    return this.contextoValido() && !this.form.invalid && !this.form.disabled && !this.loading() &&
      !this.saving() && !this.editor.pendiente() && !this.cargaFallida() && !this.galeriaPendiente() &&
      !!propietario && (propietario.activo || (this.isEdit() && propietario.id === this.ubicacionActual?.almacenId)) &&
      this.tipos().some(t => t.codigo === raw.tipo) && !this.loadingPadres() && !this.padresError() &&
      this.padresAlmacenId === raw.almacenId &&
      (!this.isEdit() || raw.almacenId === this.ubicacionActual?.almacenId) &&
      (raw.ubicacionPadreId == null || this.padres().some(p => p.id === raw.ubicacionPadreId &&
        (p.activa || p.id === this.ubicacionActual?.ubicacionPadreId)));
  }

  ngOnInit(): void {
    if (this.editor.ref) this.abrirRegistro(this.editor.id ?? null);
    else this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(p => this.abrirRegistro(p.get('id')));
  }

  private limpiarRegistro(): void {
    ++this.generacion;
    this.consulta?.unsubscribe();
    this.consultaPadres?.unsubscribe();
    this.padresAlmacenId = null;
    this.padres.set([]);
    this.padresError.set(null);
    this.loadingPadres.set(false);
    this.ubicacionActual = null;
    this.galeriaId.set(null);
    this.ubicacionId = null;
    this.saving.set(false);
    this.loading.set(false);
    this.cargaFallida.set(false);
    this.errorMessage.set(null);
    this.form.reset();this.borradorInicial=JSON.stringify(this.form.getRawValue());
    this.form.disable();
    this.almacenes.set([]);
    this.tipos.set([]);
  }

  private bloquearContexto(): void {
    this.contextoBloqueado = true;
    this.revalidandoPermisos = false;
    this.limpiarRegistro();
    this.errorMessage.set('No tienes autorización para abrir este registro en la empresa activa.');
    this.editor.cerrar(false);
  }

  private abrirRegistro(param: string | number | null): void {
    this.parametroActual = param;
    this.isEdit.set(param !== null);
    this.registroAbierto.set(true);
    this.limpiarRegistro();
    if (this.contextoBloqueado) {
      this.bloquearContexto();
      return;
    }
    if (!this.contextoValido()) {
      if (!this.editor.ref && !!this.contextoInicial &&
          this.contextoInicial === this.galeriaTenant.contextoVerificado() && !this.permisosRuntime.cargado()) {
        this.revalidandoPermisos = true;
        this.loading.set(true);
      } else {
        this.bloquearContexto();
      }
      return;
    }
    this.revalidandoPermisos = false;
    if (param === null) { this.cargarNuevo(); return; }
    const identificador = Number(param);
    if (!Number.isSafeInteger(identificador) || identificador <= 0 || identificador > 2147483647 || !/^[1-9]\d*$/.test(String(param))) {
      this.errorMessage.set('El identificador del registro no es válido.');
      return;
    }
    this.ubicacionId = identificador;
    this.cargarEdicion(identificador);
  }

  recargarRegistro(): void {
    if (!this.cargaFallida() || this.loading() || this.saving() || !this.contextoValido()) return;
    if (this.isEdit() && this.ubicacionId) this.cargarEdicion(this.ubicacionId);
    else if (!this.isEdit()) this.cargarNuevo();
  }

  private falloCarga(g: number, mensaje: string): void {
    if (g !== this.generacion || this.editor.destroyRef.destroyed) return;
    this.form.disable();
    this.galeriaId.set(null);
    this.almacenes.set([]);
    this.tipos.set([]);
    this.loading.set(false);
    this.cargaFallida.set(true);
    this.errorMessage.set(mensaje);
  }

  onAlmacenSeleccionado(): void {
    if (this.isEdit() || this.loading() || this.saving() || !this.contextoValido()) return;
    const almacenId = Number(this.form.controls.almacenId.value);
    this.consultaPadres?.unsubscribe();
    this.padresAlmacenId = null;
    this.form.controls.ubicacionPadreId.disable({ emitEvent: false });
    this.loadingPadres.set(false);
    this.padresError.set(null);
    this.form.controls.ubicacionPadreId.setValue(null);
    this.padres.set([]);
    if (this.almacenes().some(a => a.id === almacenId && a.activo)) this.cargarPadres(almacenId);
  }

  async submit(): Promise<void> {
    if(!this.hayCambios())return;
    this.form.markAllAsTouched();
    if (!this.puedeGuardar()) return;
    const g = this.generacion;
    const id = this.ubicacionId;
    const vigente = () => g === this.generacion && id === this.ubicacionId && !this.editor.destroyRef.destroyed;

    this.saving.set(true);
    this.errorMessage.set(null);

    const raw = this.form.getRawValue();
    const snapshot = JSON.stringify(raw);
    const value: UbicacionAlmacenFormValue = {
      almacenId: Number(raw.almacenId),
      ubicacionPadreId: raw.ubicacionPadreId ? Number(raw.ubicacionPadreId) : null,
      codigo: raw.codigo?.trim() ?? '',
      nombre: raw.nombre?.trim() ?? '',
      tipo: raw.tipo?.trim() ?? ''
    };

    const accion = this.isEdit() ? 'Editar' : 'Crear';
    const confirmado = await this.editor.confirmar(accion, { titulo: 'Confirmar ' + (accion === 'Editar' ? 'actualización' : 'creación'), mensaje: '¿Deseas guardar los datos del registro?', confirmarTexto: 'Guardar' });
    if (!vigente()) return;
    this.saving.set(false);
    if (!confirmado || !this.puedeGuardar() || JSON.stringify(this.form.getRawValue()) !== snapshot) {
      if (confirmado && this.contextoValido(accion)) this.errorMessage.set('Los datos cambiaron durante la confirmación. Confirma nuevamente.');
      return;
    }
    this.saving.set(true);
    const request$ = accion === 'Editar' && id !== null ? this.ubicacionService.update(id, value) : this.ubicacionService.create(value);

    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.saving.set(false);
        if (!this.contextoValido(accion)) return;
        const dato = res?.data;
        if (res?.success !== true || !dato || !Number.isSafeInteger(dato.id) || dato.id <= 0 ||
            (accion === 'Editar' && dato.id !== id) || dato.almacenId !== value.almacenId ||
            dato.nombre !== value.nombre || dato.tipo !== value.tipo || typeof dato.activa !== 'boolean' || (dato.ubicacionPadreId ?? null) !== (value.ubicacionPadreId ?? null)) {
          this.errorMessage.set('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/ubicaciones-almacen']);
      },
      error: (err) => {
        if (!vigente()) return;
        this.saving.set(false);
        if (!this.contextoValido(accion)) return;
        this.errorMessage.set(err.error?.message ?? 'No se pudo guardar la ubicación.');
      }
    });
  }

  private catalogosValidos(propietarios: { success: boolean; data: Almacen[] }, tipos: { success: boolean; data: TipoUbicacionAlmacenOpcion[] }): boolean {
    return propietarios?.success === true && Array.isArray(propietarios.data) &&
      propietarios.data.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
        typeof r.codigo === 'string' && !!r.codigo.trim() && typeof r.nombre === 'string' &&
        !!r.nombre.trim() && r.activo === true) &&
      new Set(propietarios.data.map(r => r.id)).size === propietarios.data.length &&
      tipos?.success === true && Array.isArray(tipos.data) && tipos.data.length > 0 &&
      tipos.data.every(t => t && typeof t.codigo === 'string' && !!t.codigo.trim() &&
        typeof t.nombre === 'string' && !!t.nombre.trim()) &&
      new Set(tipos.data.map(t => t.codigo)).size === tipos.data.length;
  }

  private cargarNuevo(): void {
    this.consulta?.unsubscribe();
    const g = ++this.generacion;
    this.cargaFallida.set(false);
    this.errorMessage.set(null);
    this.loading.set(true);
    this.form.disable();

    this.consulta = forkJoin({
      almacenes: this.almacenService.getActivos(),
      tipos: this.ubicacionService.getTipos()
    }).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: ({ almacenes, tipos }) => {
        if (g !== this.generacion) return;
        if (!this.contextoValido() || !this.catalogosValidos(almacenes, tipos)) {
          this.falloCarga(g, 'No se pudieron cargar los catálogos del registro.');
          return;
        }
        this.almacenes.set(almacenes.data.map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, activo: true })));
        this.tipos.set(tipos.data);
        this.form.enable();
        this.form.controls.ubicacionPadreId.disable({ emitEvent: false });
        this.loading.set(false);
      },
      error: () => this.falloCarga(g, 'No se pudo cargar el registro y sus catálogos.')
    });
  }

  private cargarEdicion(id: number): void {
    this.consulta?.unsubscribe();
    const g = ++this.generacion;
    this.cargaFallida.set(false);
    this.errorMessage.set(null);
    this.loading.set(true);
    this.form.disable();

    this.consulta = forkJoin({
      ubicacion: this.ubicacionService.getById(id),
      almacenes: this.almacenService.getActivos(),
      tipos: this.ubicacionService.getTipos()
    }).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: ({ ubicacion, almacenes, tipos }) => {
        if (g !== this.generacion || id !== this.ubicacionId) return;
        const actual = ubicacion?.data;
        if (!this.contextoValido() || !this.catalogosValidos(almacenes, tipos) || ubicacion?.success !== true ||
            !actual || actual.id !== id || !Number.isSafeInteger(actual.almacenId) || actual.almacenId <= 0 ||
            typeof actual.codigo !== 'string' || !actual.codigo.trim() || typeof actual.nombre !== 'string' ||
            !actual.nombre.trim() || typeof actual.activa !== 'boolean' ||
            !tipos.data.some(t => t.codigo === actual.tipo)) {
          this.falloCarga(g, 'No se pudo cargar el registro y sus catálogos.');
          return;
        }
        this.galeriaId.set(Number.isSafeInteger(actual.id) && actual.id > 0 && actual.id === id ? actual.id : null);
        this.ubicacionActual = actual;
        const opciones: AlmacenOpcion[] = almacenes.data.map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, activo: true }));
        if (!opciones.some(a => a.id === actual.almacenId)) {
          opciones.unshift({ id: actual.almacenId, codigo: actual.almacenCodigo, nombre: actual.almacenNombre, activo: false });
        }

        this.almacenes.set(opciones);
        this.tipos.set(tipos.data);
        this.form.patchValue({
          almacenId: actual.almacenId,
          ubicacionPadreId: actual.ubicacionPadreId ?? null,
          codigo: actual.codigo,
          nombre: actual.nombre,
          tipo: actual.tipo
        });
        this.borradorInicial=JSON.stringify(this.form.getRawValue());
        this.form.enable();
        this.form.controls.almacenId.disable();
        this.cargarPadres(actual.almacenId, actual);
        this.loading.set(false);
      },
      error: () => this.falloCarga(g, 'No se pudo cargar el registro y sus catálogos.')
    });
  }

  reintentarPadres(): void {
    const id = this.form.controls.almacenId.value;
    if (id && this.almacenes().some(a => a.id === id && (a.activo || a.id === this.ubicacionActual?.almacenId)) &&
        !this.loadingPadres() && this.contextoValido() && !this.saving()) this.cargarPadres(id);
  }

  private cargarPadres(almacenId: number, actual: UbicacionAlmacen | null = this.ubicacionActual): void {
    this.consultaPadres?.unsubscribe();
    this.padresAlmacenId = null;
    this.form.controls.ubicacionPadreId.disable({ emitEvent: false });
    const g = this.generacion;
    this.loadingPadres.set(true);
    this.padresError.set(null);
    this.padres.set([]);
    const vigente = () => g === this.generacion && this.form.controls.almacenId.value === almacenId && !this.editor.destroyRef.destroyed;
    const fail = () => {
      if (!vigente()) return;
      this.form.controls.ubicacionPadreId.disable({ emitEvent: false });
      this.padres.set([]);
      this.loadingPadres.set(false);
      this.padresError.set('No se pudieron cargar las ubicaciones padre.');
    };
    this.consultaPadres = this.ubicacionService.getActivas(almacenId).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (!vigente()) return;
        if (!this.contextoValido() || res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(p => p && Number.isSafeInteger(p.id) && p.id > 0 && p.almacenId === almacenId &&
              typeof p.codigo === 'string' && !!p.codigo.trim() && typeof p.nombre === 'string' &&
              !!p.nombre.trim() && p.activa === true) || new Set(res.data.map(p => p.id)).size !== res.data.length) {
          fail(); return;
        }
        const opciones: PadreOpcion[] = res.data
          .filter(p => p.id !== this.ubicacionId)
          .map(p => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, activa: true }));

        if (actual?.ubicacionPadreId && actual.almacenId === almacenId && !opciones.some(p => p.id === actual.ubicacionPadreId)) {
          opciones.unshift({
            id: actual.ubicacionPadreId,
            codigo: actual.ubicacionPadreCodigo ?? 'HIST',
            nombre: actual.ubicacionPadreNombre ?? 'Ubicación histórica',
            activa: false
          });
        }

        this.padresAlmacenId = almacenId;
        this.padres.set(opciones);
        this.loadingPadres.set(false);
        this.form.controls.ubicacionPadreId.enable({ emitEvent: false });
      },
      error: fail
    });
  }
}
