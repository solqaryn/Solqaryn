import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, DestroyRef, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
  imports: [MatDialogModule,
    ReactiveFormsModule,
    RouterLink,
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
  private vigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoModal && this.contextoModal === this.tenant.contextoVerificado() &&
      this.permisos.puede('Roles', this.isEdit() ? 'Editar' : 'Crear') && (!this.isEdit() || this.permisos.puede('Roles', 'Ver'));
  }
  cancelarModal(): void { if (!this.saving()) this.modalRef?.close(false); }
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
    if (this.modalRef) effect(() => { if (!this.contextoModal || this.tenant.contextoVerificado() !== this.contextoModal) this.modalRef?.close(false); });
  }

  ngOnInit(): void {
    const idParam = this.modalRef ? this.modalData?.id : this.route.snapshot.paramMap.get('id');
    this.isEdit.set(idParam != null);
    if (!this.vigente()) {
      this.form.disable();
      this.errorMessage.set('No tienes permiso para administrar este rol.');
      this.modalRef?.close(false);
      return;
    }
    if (idParam != null) {
      this.rolId = Number(idParam);
      if (!idRolValido(this.rolId)) {
        this.form.disable();
        this.errorMessage.set('Identificador de rol inválido.');
        return;
      }
      this.reintentarRegistro();
    }
  }

  reintentarRegistro(): void {
    const id = this.rolId;
    if (!idRolValido(id) || !this.vigente() || this.loading() || this.saving()) return;
    this.form.disable();
    this.loading.set(true);
    this.errorCarga.set(false);
    this.errorMessage.set(null);
    this.rolService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.loading.set(false);
        if (!this.vigente()) return;
        if (res?.success !== true || !rolValido(res.data) || res.data.id !== id) {
          this.errorCarga.set(true);
          this.errorMessage.set('No se pudo confirmar la identidad del rol.');
          return;
        }
        const rol = res.data;
        this.esSistema.set(rol.esSistema);
        this.administradorOriginal = rol.esAdministrador;
        this.form.patchValue({ nombre: rol.nombre, descripcion: rol.descripcion ?? '', esAdministrador: rol.esAdministrador });
        if (rol.esSistema) {
          this.errorMessage.set('Los roles de sistema no pueden modificarse desde la empresa.');
          return;
        }
        this.form.enable();
        this.form.controls.esAdministrador.disable();
      },
      error: () => {
        this.loading.set(false);
        if (!this.vigente()) return;
        this.errorCarga.set(true);
        this.errorMessage.set('No se pudo cargar el rol.');
      }
    });
  }

  async submit(): Promise<void> {
    if (!this.vigente() || this.form.disabled || this.loading() || this.saving() || this.esSistema()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const valores = this.form.getRawValue();
    const nombre = valores.nombre?.trim() ?? '';
    const descripcion = valores.descripcion || undefined;
    if (!nombre) return;
    this.saving.set(true);
    const confirmado = await this.alerts.confirmar({
      titulo: this.isEdit() ? 'Confirmar actualización' : 'Confirmar creación',
      mensaje: valores.esAdministrador && !this.isEdit() ? '¿Deseas crear un rol con acceso total de administrador?' : '¿Deseas guardar los datos del rol?',
      confirmarTexto: 'Guardar'
    }).catch(() => false);
    if (!confirmado || !this.vigente() || this.form.invalid || this.form.disabled ||
        JSON.stringify(this.form.getRawValue()) !== JSON.stringify(valores)) { this.saving.set(false); return; }
    this.errorMessage.set(null);
    const adminEsperado = this.isEdit() ? this.administradorOriginal : !!valores.esAdministrador;
    const request$ = this.isEdit()
      ? this.rolService.update(this.rolId!, { nombre, descripcion })
      : this.rolService.create({ nombre, descripcion, esAdministrador: adminEsperado });
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.saving.set(false);
        if (!this.vigente()) return;
        if (res?.success !== true || !rolValido(res.data) || res.data.nombre !== nombre ||
            res.data.esSistema || res.data.esAdministrador !== adminEsperado ||
            (this.isEdit() && res.data.id !== this.rolId)) {
          this.errorMessage.set('El servidor no confirmó el guardado del rol. Verifica el registro antes de reintentar.');
          return;
        }
        if (this.modalRef) this.modalRef.close(true);
        else void this.router.navigate(['/roles']);
      },
      error: err => {
        this.saving.set(false);
        if (this.vigente()) this.errorMessage.set(err.error?.message ?? 'No se pudo guardar el rol.');
      }
    });
  }
}
