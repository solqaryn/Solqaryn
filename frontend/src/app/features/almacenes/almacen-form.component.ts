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
import { AlmacenFormValue, TipoAlmacenOpcion } from '../../core/models/almacen.model';
import { Sucursal } from '../../core/models/sucursal.model';
import { AlmacenService } from '../../services/almacen.service';
import { SucursalService } from '../../services/sucursal.service';

interface SucursalAlmacenOpcion {
  id: number;
  codigo: string;
  nombre: string;
  activa: boolean;
}

@Component({
  selector: 'app-almacen-form',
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
  templateUrl: './almacen-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './almacen-form.component.scss'
})
export class AlmacenFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Almacenes');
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
    if (!this.editor.ref && !this.editor.valido(accion)) { void this.router.navigate(['/almacenes']); return; }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot() && galeria === this.galeria() && fotos === galeria?.fotos() && retiros === galeria?.retiros(), () => this.router.navigate(['/almacenes']), () => this.hayCambios());
  }

  private readonly fb = inject(FormBuilder);
  readonly isEdit = signal(false);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly cargaFallida = signal(false);
  private generacion = 0;
  private consulta?: Subscription;
  private sucursalOriginal: number | null = null;
  readonly sucursales = signal<SucursalAlmacenOpcion[]>([]);
  readonly tipos = signal<TipoAlmacenOpcion[]>([]);

  private almacenId: number | null = null;

  readonly form = this.fb.group({
    sucursalId: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    tipo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]]
  });

  constructor(
    private almacenService: AlmacenService,
    private sucursalService: SucursalService,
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
    const propietario = this.sucursales().find(r => r.id === raw.sucursalId);
    return this.contextoValido() && !this.form.invalid && !this.form.disabled && !this.loading() &&
      !this.saving() && !this.editor.pendiente() && !this.cargaFallida() && !this.galeriaPendiente() &&
      !!propietario && (propietario.activa || (this.isEdit() && propietario.id === this.sucursalOriginal)) &&
      this.tipos().some(t => t.codigo === raw.tipo);
  }

  ngOnInit(): void {
    if (this.editor.ref) this.abrirRegistro(this.editor.id ?? null);
    else this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(p => this.abrirRegistro(p.get('id')));
  }

  private limpiarRegistro(): void {
    ++this.generacion;
    this.consulta?.unsubscribe();
    this.sucursalOriginal = null;
    this.galeriaId.set(null);
    this.almacenId = null;
    this.saving.set(false);
    this.loading.set(false);
    this.cargaFallida.set(false);
    this.errorMessage.set(null);
    this.form.reset();this.borradorInicial=JSON.stringify(this.form.getRawValue());
    this.form.disable();
    this.sucursales.set([]);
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
    this.almacenId = identificador;
    this.cargarEdicion(identificador);
  }

  recargarRegistro(): void {
    if (!this.cargaFallida() || this.loading() || this.saving() || !this.contextoValido()) return;
    if (this.isEdit() && this.almacenId) this.cargarEdicion(this.almacenId);
    else if (!this.isEdit()) this.cargarNuevo();
  }

  private falloCarga(g: number, mensaje: string): void {
    if (g !== this.generacion || this.editor.destroyRef.destroyed) return;
    this.form.disable();
    this.galeriaId.set(null);
    this.sucursales.set([]);
    this.tipos.set([]);
    this.loading.set(false);
    this.cargaFallida.set(true);
    this.errorMessage.set(mensaje);
  }

  async submit(): Promise<void> {
    if(!this.hayCambios())return;
    this.form.markAllAsTouched();
    if (!this.puedeGuardar()) return;
    const g = this.generacion;
    const id = this.almacenId;
    const vigente = () => g === this.generacion && id === this.almacenId && !this.editor.destroyRef.destroyed;

    this.saving.set(true);
    this.errorMessage.set(null);

    const raw = this.form.getRawValue();
    const snapshot = JSON.stringify(raw);
    const value: AlmacenFormValue = {
      sucursalId: Number(raw.sucursalId),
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
    const request$ = accion === 'Editar' && id !== null ? this.almacenService.update(id, value) : this.almacenService.create(value);

    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.saving.set(false);
        if (!this.contextoValido(accion)) return;
        const dato = res?.data;
        if (res?.success !== true || !dato || !Number.isSafeInteger(dato.id) || dato.id <= 0 ||
            (accion === 'Editar' && dato.id !== id) || dato.sucursalId !== value.sucursalId ||
            dato.nombre !== value.nombre || dato.tipo !== value.tipo || typeof dato.activo !== 'boolean') {
          this.errorMessage.set('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/almacenes']);
      },
      error: (err) => {
        if (!vigente()) return;
        this.saving.set(false);
        if (!this.contextoValido(accion)) return;
        this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el almacén.');
      }
    });
  }

  private catalogosValidos(propietarios: { success: boolean; data: Sucursal[] }, tipos: { success: boolean; data: TipoAlmacenOpcion[] }): boolean {
    return propietarios?.success === true && Array.isArray(propietarios.data) &&
      propietarios.data.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
        typeof r.codigo === 'string' && !!r.codigo.trim() && typeof r.nombre === 'string' &&
        !!r.nombre.trim() && r.activa === true) &&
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
    this.errorMessage.set(null);
    this.form.disable();

    this.consulta = forkJoin({
      sucursales: this.sucursalService.getActivas(),
      tipos: this.almacenService.getTipos()
    }).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: ({ sucursales, tipos }) => {
        if (g !== this.generacion) return;
        if (!this.contextoValido() || !this.catalogosValidos(sucursales, tipos)) {
          this.falloCarga(g, 'No se pudieron cargar los catálogos del registro.');
          return;
        }
        this.sucursales.set(sucursales.data.map(s => ({ id: s.id, codigo: s.codigo, nombre: s.nombre, activa: true })));
        this.tipos.set(tipos.data);
        this.form.enable();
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
    this.errorMessage.set(null);
    this.form.disable();

    this.consulta = forkJoin({
      almacen: this.almacenService.getById(id),
      sucursales: this.sucursalService.getActivas(),
      tipos: this.almacenService.getTipos()
    }).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: ({ almacen, sucursales, tipos }) => {
        if (g !== this.generacion || id !== this.almacenId) return;
        const actual = almacen?.data;
        if (!this.contextoValido() || !this.catalogosValidos(sucursales, tipos) || almacen?.success !== true ||
            !actual || actual.id !== id || !Number.isSafeInteger(actual.sucursalId) || actual.sucursalId <= 0 ||
            typeof actual.codigo !== 'string' || !actual.codigo.trim() || typeof actual.nombre !== 'string' ||
            !actual.nombre.trim() || typeof actual.activo !== 'boolean' ||
            !tipos.data.some(t => t.codigo === actual.tipo)) {
          this.falloCarga(g, 'No se pudo cargar el registro y sus catálogos.');
          return;
        }
        this.sucursalOriginal = actual.sucursalId;
        this.galeriaId.set(Number.isSafeInteger(actual.id) && actual.id > 0 && actual.id === id ? actual.id : null);
        const opciones: SucursalAlmacenOpcion[] = sucursales.data.map(s => ({
          id: s.id,
          codigo: s.codigo,
          nombre: s.nombre,
          activa: true
        }));

        if (!opciones.some(s => s.id === actual.sucursalId)) {
          opciones.unshift({
            id: actual.sucursalId,
            codigo: actual.sucursalCodigo,
            nombre: actual.sucursalNombre,
            activa: false
          });
        }

        this.sucursales.set(opciones);
        this.tipos.set(tipos.data);
        this.form.patchValue({
          sucursalId: actual.sucursalId,
          codigo: actual.codigo,
          nombre: actual.nombre,
          tipo: actual.tipo
        });
        this.borradorInicial=JSON.stringify(this.form.getRawValue());
        this.form.enable();
        this.loading.set(false);
      },
      error: () => this.falloCarga(g, 'No se pudo cargar el registro y sus catálogos.')
    });
  }
}
