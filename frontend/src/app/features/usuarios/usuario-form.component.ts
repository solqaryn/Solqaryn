import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Component, OnInit, inject, signal, computed, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { Subscription, take, defaultIfEmpty } from 'rxjs';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { UsuarioService } from '../../services/usuario.service';
import { RolService } from '../../services/rol.service';
import { Rol } from '../../core/models/rol.model';
import { UpdateUsuarioValue } from '../../core/models/usuario.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

const USUARIO_VALIDO = /^[a-zA-Z0-9._-]{3,50}$/;
const PASSWORD_SEGURA = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;

@Component({
  selector: 'app-usuario-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule
],
  templateUrl: './usuario-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './usuario-form.component.scss'
})
export class UsuarioFormComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Usuarios');
  private borradorInicial: string | null = null;
  private firmaBorrador(): string { return JSON.stringify({...this.form.getRawValue(),nuevaPassword:!!this.form.getRawValue().nuevaPassword}); }
  hayCambios(): boolean { return this.borradorInicial === null || this.borradorInicial !== this.firmaBorrador(); }
  confirmarCambioIdentidad(): Promise<boolean> {
    const id=this.usuarioId,v=this.form.getRawValue();
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving(),()=>{
      const actual=this.form.getRawValue();
      return id===this.usuarioId&&v.nombreUsuario===actual.nombreUsuario&&v.nombreCompleto===actual.nombreCompleto&&
        v.rolId===actual.rolId&&v.nuevaPassword===actual.nuevaPassword;
    }, () => this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    if (this.saving() || this.editor.pendiente()) return;
    const v = this.form.getRawValue(), id = this.usuarioId;
    if (!this.editor.ref && !this.editor.valido('Editar')) { void this.router.navigate(['/usuarios']); return; }
    await this.editor.descartar('Editar', () => {
      const actual = this.form.getRawValue();
      return !this.saving() && id === this.usuarioId && v.nombreUsuario === actual.nombreUsuario &&
        v.nombreCompleto === actual.nombreCompleto && v.rolId === actual.rolId &&
        v.nuevaPassword === actual.nuevaPassword;
    }, () => this.router.navigate(['/usuarios']), () => this.hayCambios());
  }
  private readonly fb = inject(FormBuilder);
  private readonly permisosRuntime = inject(PermisosRuntimeService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly errorConsulta = signal<string | null>(null);
  readonly roles = signal<Rol[]>([]);
  private readonly nombreOriginal = signal('');
  private readonly registroListo = signal(false);
  readonly rolActualNombre = signal('—');
  readonly puedeAdministrar = computed(() => this.editor.valido('Editar') && this.permisosRuntime.puede('Usuarios','Editar'));
  readonly puedeAsignarRol = computed(() => this.puedeAdministrar() &&
    this.permisosRuntime.puede('Usuarios', 'AsignarRol'));
  readonly puedeRestablecerPassword = computed(() => this.puedeAdministrar() &&
    this.permisosRuntime.puede('Usuarios', 'RestablecerContrasena'));
  readonly cargado = computed(() => this.puedeAdministrar() && this.registroListo());
  readonly usuarioOriginal = computed(() => this.cargado() ? this.nombreOriginal() : '');

  private usuarioId = 0;
  private rolIdOriginal: number | undefined;
  private rolLegadoOriginal = '';
  private consulta = 0;
  private lectura?: Subscription;
  private consultaRoles?: Subscription;

  readonly form = this.fb.group({
    nombreUsuario: ['', [Validators.required, Validators.pattern(USUARIO_VALIDO)]],
    nombreCompleto: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    rolId: [null as number | null, Validators.required],
    nuevaPassword: ['', Validators.pattern(PASSWORD_SEGURA)]
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private usuarioService: UsuarioService,
    private rolService: RolService,
    private snackBar: MatSnackBar
  ) {
    effect(() => {
      if (this.puedeAdministrar()) return;
      untracked(() => {
        ++this.consulta;
        this.lectura?.unsubscribe();
        this.consultaRoles?.unsubscribe();
        this.registroListo.set(false);
        this.loading.set(false);
        this.saving.set(false);
        this.nombreOriginal.set('');
        this.rolIdOriginal = undefined;
        this.rolLegadoOriginal = '';
        this.rolActualNombre.set('—');
        this.roles.set([]);
        this.form.reset();
    this.borradorInicial = this.firmaBorrador();
        this.errorMessage.set(null);
        this.errorConsulta.set('La autoridad de edición cambió. Consulta de nuevo si recuperas el acceso.');
        if (this.editor.ref) this.editor.cerrar(false);
      });
    });
  }

  ngOnInit(): void {
    if (this.editor.ref) {
      this.cargar(this.editor.id);
    } else {
      this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params =>
        this.cargar(params.get('id')));
    }
  }

  reintentar(): void {
    if (!this.saving()) this.cargar(this.usuarioId);
  }

  private vigente(consulta: number, id: number): boolean {
    return consulta === this.consulta && id === this.usuarioId && this.puedeAdministrar();
  }

  private cargar(valor: string | number | null | undefined): void {
    const consulta = ++this.consulta;
    this.lectura?.unsubscribe();
    this.consultaRoles?.unsubscribe();
    this.registroListo.set(false);
    this.loading.set(false);
    this.saving.set(false);
    this.errorMessage.set(null);
    this.errorConsulta.set(null);
    this.roles.set([]);
    this.nombreOriginal.set('');
    this.rolActualNombre.set('—');
    this.rolIdOriginal = undefined;
    this.rolLegadoOriginal = '';
    this.form.reset();
    this.borradorInicial = this.firmaBorrador();
    const texto = String(valor ?? '');
    const id = /^[1-9][0-9]*$/.test(texto) ? Number(texto) : 0;
    this.usuarioId = id;
    if (!this.puedeAdministrar()) {
      if (this.editor.ref) this.editor.cerrar(false);
      return;
    }
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.errorConsulta.set('El identificador del usuario no es válido.');
      return;
    }
    this.loading.set(true);
    if (this.puedeAsignarRol()) this.form.controls.rolId.enable();
    else this.form.controls.rolId.disable();
    if (this.puedeRestablecerPassword()) this.form.controls.nuevaPassword.enable();
    else this.form.controls.nuevaPassword.disable();
    const fallo = () => {
      if (!this.vigente(consulta,id)) return;
      this.loading.set(false);
      this.errorConsulta.set('No se pudo confirmar el usuario. Reintenta la consulta.');
    };
    this.lectura = this.usuarioService.getById(id).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(consulta,id)) return;
        const u = res?.data;
        if (res?.success !== true || !u || u.id !== id ||
            typeof u.nombreUsuario !== 'string' || !u.nombreUsuario.trim() || u.nombreUsuario.length > 100 ||
            typeof u.nombreCompleto !== 'string' || u.nombreCompleto.length > 150 ||
            typeof u.rol !== 'string' ||
            typeof u.rolId !== 'number' || !Number.isSafeInteger(u.rolId) || u.rolId <= 0) {
          fallo(); return;
        }
        this.nombreOriginal.set(u.nombreUsuario);
        this.rolIdOriginal = u.rolId;
        this.rolLegadoOriginal = u.rol;
        this.rolActualNombre.set(u.rolNombre || u.rol);
        this.form.patchValue({
          nombreUsuario: u.nombreUsuario, nombreCompleto: u.nombreCompleto,
          rolId: u.rolId, nuevaPassword: ''
        });
        this.borradorInicial=this.firmaBorrador();
        if (this.puedeAsignarRol()) this.cargarRoles(consulta,id);
        else { this.registroListo.set(true); this.loading.set(false); }
      },
      error: fallo
    });
  }

  private cargarRoles(consulta: number, id: number): void {
    const fallo = () => {
      if (!this.vigente(consulta,id)) return;
      this.loading.set(false);
      this.errorConsulta.set('No se pudieron confirmar los roles asignables. Reintenta la consulta.');
    };
    if (!this.permisosRuntime.puede('Roles', 'Ver')) { fallo(); return; }
    this.consultaRoles = this.rolService.getAll(false).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(consulta,id)) return;
        const datos = res?.data;
        if (res?.success !== true || !Array.isArray(datos) || !this.puedeAsignarRol() ||
            !this.permisosRuntime.puede('Roles', 'Ver') ||
            !datos.every(r => !!r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.nombre === 'string' && !!r.nombre.trim() &&
              typeof r.activo === 'boolean' && typeof r.esAdministrador === 'boolean') ||
            new Set(datos.map(r => r.id)).size !== datos.length) { fallo(); return; }
        const activos = datos.filter(r => r.activo);
        this.roles.set(activos);
        if (!activos.some(r => r.id === this.rolIdOriginal)) this.form.controls.rolId.setValue(null);
        this.registroListo.set(true);
        this.loading.set(false);
      },
      error: fallo
    });
  }

  async guardar(): Promise<void> {
    if(!this.hayCambios()) return;
    if (!this.cargado() || this.form.invalid || this.form.disabled || this.loading() || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const consulta = this.consulta, id = this.usuarioId;
    const valor = this.form.getRawValue();
    const nombre = (valor.nombreCompleto ?? '').trim().replace(/\s+/g, ' ');
    const usuario = (valor.nombreUsuario ?? '').trim();
    if (!USUARIO_VALIDO.test(usuario) || nombre.length < 3 || nombre.length > 150) {
      this.errorMessage.set('Revisa el nombre de usuario y el nombre completo.');
      return;
    }
    let rolId = this.rolIdOriginal;
    let rolLegado = this.rolLegadoOriginal;
    if (this.puedeAsignarRol()) {
      const rol = this.roles().find(item => item.id === valor.rolId && item.activo);
      if (!rol) {
        this.errorMessage.set('Selecciona un rol activo.');
        return;
      }
      rolId = rol.id;
      rolLegado = rol.esAdministrador ? 'Administrador' : 'Vendedor';
    }
    const password = valor.nuevaPassword || undefined;
    if (password && (!this.puedeRestablecerPassword() || !PASSWORD_SEGURA.test(password))) {
      this.errorMessage.set('No se puede autorizar la nueva contraseña.');
      return;
    }
    const dto: UpdateUsuarioValue = {
      nombreUsuario: usuario, nombreCompleto: nombre, rol: rolLegado, rolId,
      nuevaPassword: password
    };
    this.saving.set(true);
    const confirmado = await this.editor.confirmar('Editar', {
      titulo: 'Confirmar actualización',
      mensaje: '¿Deseas guardar los datos, rol y cambios autorizados de este usuario?',
      confirmarTexto: 'Guardar cambios'
    });
    if (!this.vigente(consulta,id) || !this.cargado() || !confirmado ||
        (rolId !== this.rolIdOriginal && !this.puedeAsignarRol()) ||
        (password && !this.puedeRestablecerPassword())) {
      if (consulta === this.consulta) this.saving.set(false);
      return;
    }
    this.errorMessage.set(null);
    const fallo = () => {
      if (!this.vigente(consulta,id)) return;
      this.saving.set(false);
      this.errorMessage.set('No se pudo confirmar la actualización. Consulta el registro antes de volver a guardar.');
      this.registroListo.set(false);
      this.errorConsulta.set(this.errorMessage());
      this.form.controls.nuevaPassword.reset('');
    };
    this.usuarioService.update(id,dto).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(consulta,id)) return;
        const u = res?.data;
        if (res?.success !== true || !u || u.id !== id ||
            u.nombreUsuario !== dto.nombreUsuario || u.nombreCompleto !== dto.nombreCompleto ||
            u.rolId !== dto.rolId) { fallo(); return; }
        this.saving.set(false);
        this.form.controls.nuevaPassword.reset('');
        this.snackBar.open('Usuario actualizado correctamente.', 'Cerrar', { duration: 4000 });
        if (this.editor.ref) this.editor.cerrar(true);
        else void this.router.navigate(['/usuarios', id]);
      },
      error: fallo
    });
  }
}
