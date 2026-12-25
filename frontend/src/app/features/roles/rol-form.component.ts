import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, DestroyRef, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { Subscription, take, defaultIfEmpty } from 'rxjs';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { RolService } from '../../services/rol.service';
import { rolValido, idRolValido } from './rol-validacion';

@Component({
  selector: 'app-rol-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule
],
  templateUrl: './rol-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './rol-form.component.scss'
})
export class RolFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  readonly modalRef = inject(MatDialogRef<RolFormComponent>, { optional: true });
  private readonly modalData = inject<{ id?: number }>(MAT_DIALOG_DATA, { optional: true });
  private readonly contextoModal = this.tenant.contextoVerificado();
  readonly loading = signal(false);
  readonly errorCarga = signal(false);
  private administradorOriginal = false;
  private activoOriginal = true;
  private generacion = 0;
  private lectura?: Subscription;
  private inicializado = false;
  readonly guardadoIncierto = signal(false);
  private vigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoModal && this.contextoModal === this.tenant.contextoVerificado() &&
      this.permisos.puede('Roles', this.isEdit() ? 'Editar' : 'Crear') && (!this.isEdit() || this.permisos.puede('Roles', 'Ver'));
  }
  readonly editorDescarte = crearEditorInstitucional('Roles');
  private borradorInicial: string | null = null;
  private firmaBorrador(): string { return JSON.stringify(this.form.getRawValue()); }
  hayCambios(): boolean { return this.borradorInicial === null || this.borradorInicial !== this.firmaBorrador(); }
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editorDescarte,()=>!this.saving()&&this.isEdit(),()=>JSON.stringify([this.rolId,this.generacion,this.form.getRawValue()]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    if (this.saving() || this.editorDescarte.pendiente()) return;
    const snapshot = () => JSON.stringify([this.rolId,this.isEdit(),this.generacion,this.form.getRawValue()]);
    const previo = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editorDescarte.ref && !this.editorDescarte.valido(accion)) {
      void this.router.navigate(['/roles']); return;
    }
    await this.editorDescarte.descartar(accion,
      () => !(this.saving()) && snapshot() === previo, () => this.router.navigate(['/roles']), () => this.hayCambios());
  }
  readonly isEdit = signal(false);
  readonly esSistema = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private rolId: number | null = null;

  form = this.fb.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    descripcion: ['', Validators.maxLength(300)],
    esAdministrador: [false]
  });

  constructor(private rolService: RolService, private route: ActivatedRoute, private router: Router) {
    effect(() => {
      const autorizado = this.vigente();
      if (autorizado) return;
      untracked(() => {
        if (!this.inicializado) return;
        ++this.generacion;
        this.lectura?.unsubscribe();
        this.form.reset({nombre:'',descripcion:'',esAdministrador:false});
    this.borradorInicial = this.firmaBorrador();
        this.form.disable();
        this.loading.set(false);
        this.saving.set(false);
        this.esSistema.set(false);
        this.errorCarga.set(this.isEdit() && idRolValido(this.rolId));
        this.errorMessage.set('No tienes permiso para administrar este rol.');
        this.modalRef?.close(false);
      });
    });
  }

  ngOnInit(): void {
    this.inicializado = true;
    if (this.modalRef) this.cargarRuta(this.modalData?.id ?? null);
    else this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => this.cargarRuta(params.get('id')));
  }

  private cargarRuta(valor: string | number | null): void {
    ++this.generacion;
    this.lectura?.unsubscribe();
    this.rolId = null;
    this.isEdit.set(valor !== null);
    this.administradorOriginal = false;
    this.activoOriginal = true;
    this.form.reset({nombre:'',descripcion:'',esAdministrador:false});
    this.borradorInicial = this.firmaBorrador();
    this.form.disable();
    this.esSistema.set(false);
    this.loading.set(false);
    this.saving.set(false);
    this.errorCarga.set(false);
    this.guardadoIncierto.set(false);
    this.errorMessage.set(null);

    if (valor !== null) {
      const texto = String(valor);
      const id = /^[1-9][0-9]*$/.test(texto) ? Number(texto) : null;
      if (!idRolValido(id)) {
        this.errorMessage.set('Identificador de rol inválido.');
        return;
      }
      this.rolId = id;
    }
    if (!this.vigente()) {
      this.errorCarga.set(this.isEdit() && idRolValido(this.rolId));
      this.errorMessage.set('No tienes permiso para administrar este rol.');
      this.modalRef?.close(false);
      return;
    }
    if (this.isEdit()) this.reintentarRegistro();
    else this.form.enable();
  }

  reintentarRegistro(): void {
    const id = this.rolId;
    if (!idRolValido(id) || !this.vigente() || this.loading() || this.saving()) return;
    const generacion = ++this.generacion;
    this.lectura?.unsubscribe();
    this.form.reset({nombre:'',descripcion:'',esAdministrador:false});
    this.borradorInicial = this.firmaBorrador();
    this.form.disable();
    this.esSistema.set(false);
    this.loading.set(true);
    this.errorCarga.set(false);
    this.errorMessage.set(null);
    const actual = () => generacion === this.generacion && id === this.rolId && this.vigente();
    const fallo = (mensaje: string) => {
      if (!actual()) return;
      this.loading.set(false);
      this.errorCarga.set(true);
      this.errorMessage.set(mensaje);
    };
    this.lectura = this.rolService.getById(id).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success !== true || !rolValido(res.data) || res.data.id !== id) {
          fallo('No se pudo confirmar la identidad del rol.');
          return;
        }
        const rol = res.data;
        this.loading.set(false);
        this.guardadoIncierto.set(false);
        this.esSistema.set(rol.esSistema);
        this.administradorOriginal = rol.esAdministrador;
        this.activoOriginal = rol.activo;
        this.form.patchValue({ nombre: rol.nombre, descripcion: rol.descripcion ?? '', esAdministrador: rol.esAdministrador });
        this.borradorInicial=this.firmaBorrador();
        if (rol.esSistema) {
          this.errorMessage.set('Los roles de sistema no pueden modificarse desde la empresa.');
          return;
        }
        this.form.enable();
        this.form.controls.esAdministrador.disable();
      },
      error: () => fallo('No se pudo cargar el rol.')
    });
  }

  async submit(): Promise<void> {
    if(!this.hayCambios()) return;
    if (this.editorDescarte.pendiente()) return;
    if (!this.vigente() || this.form.disabled || this.loading() || this.saving() || this.esSistema() || this.guardadoIncierto()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const generacion = this.generacion, id = this.rolId, editar = this.isEdit();
    if (editar && !idRolValido(id)) return;
    const actual = () => generacion === this.generacion && id === this.rolId && editar === this.isEdit() && this.vigente();
    const valores = this.form.getRawValue();
    const nombre = valores.nombre?.trim() ?? '';
    const descripcion = valores.descripcion || undefined;
    if (!nombre) return;
    const adminEsperado = editar ? this.administradorOriginal : !!valores.esAdministrador;
    const activoEsperado = editar ? this.activoOriginal : true;
    this.saving.set(true);
    const confirmado = await this.alerts.confirmar({
      titulo: editar ? 'Confirmar actualización' : 'Confirmar creación',
      mensaje: adminEsperado && !editar ? '¿Deseas crear un rol con acceso total de administrador?' : '¿Deseas guardar los datos del rol?',
      confirmarTexto: 'Guardar'
    }).catch(() => false);
    if (!confirmado || !actual() || this.form.invalid || this.form.disabled ||
        JSON.stringify(this.form.getRawValue()) !== JSON.stringify(valores)) {
      if (generacion === this.generacion) this.saving.set(false);
      return;
    }
    this.errorMessage.set(null);
    const fallo = () => {
      if (!actual()) return;
      this.saving.set(false);
      this.guardadoIncierto.set(true);
      this.form.disable();
      this.errorCarga.set(editar);
      this.errorMessage.set(editar ?
        'El servidor no confirmó el guardado del rol. Reintenta la carga antes de volver a guardar.' :
        'El servidor no confirmó el guardado del rol. Vuelve al listado y verifica el registro antes de reintentar.');
    };
    const request$ = editar
      ? this.rolService.update(id!, { nombre, descripcion })
      : this.rolService.create({ nombre, descripcion, esAdministrador: adminEsperado });
    request$.pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success !== true || !rolValido(res.data) || res.data.nombre !== nombre ||
            (res.data.descripcion ?? '') !== (descripcion ?? '') ||
            res.data.esSistema || res.data.esAdministrador !== adminEsperado || res.data.activo !== activoEsperado ||
            (editar && res.data.id !== id)) {
          fallo(); return;
        }
        this.saving.set(false);
        if (this.modalRef) this.modalRef.close(true);
        else void this.router.navigate(['/roles']);
      },
      error: fallo
    });
  }

}
