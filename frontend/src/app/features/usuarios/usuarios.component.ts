import { MatTooltipModule } from '@angular/material/tooltip';
import { DOCUMENT } from '@angular/common';
import { restaurarFocoInstitucional } from '../../shared/modal-institucional/foco-institucional';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, inject, signal, computed, ChangeDetectionStrategy, TemplateRef, ViewChild, effect, untracked, DestroyRef } from '@angular/core';

import { ReactiveFormsModule, FormBuilder, FormControl, Validators } from '@angular/forms';
import { debounceTime, map, take, defaultIfEmpty, Observable } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule, MatSelectChange } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { UsuarioService, UsuarioEmpresa } from '../../services/usuario.service';
import { RolService } from '../../services/rol.service';
import { EmpresaService, EmpresaResumen } from '../../services/empresa.service';
import { Usuario } from '../../core/models/usuario.model';
import { Rol } from '../../core/models/rol.model';
import { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AuthService } from '../../core/auth/auth.service';

const USUARIO_VALIDO = /^[a-zA-Z0-9._-]{3,50}$/;
const PASSWORD_SEGURA = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;

interface MutacionUsuario {
  actual: () => boolean;
  autorizado: () => boolean;
  cancelar: () => void;
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [MatTooltipModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatProgressSpinnerModule
],
  templateUrl: './usuarios.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './usuarios.component.scss'
})
export class UsuariosComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly documento = inject(DOCUMENT);
  private readonly acciones = crearAccionesInstitucionales('Usuarios');
  readonly confirmacionPendiente = this.acciones.pendiente;
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('crearUsuarioModal') private crearUsuarioModal?: TemplateRef<unknown>;
  @ViewChild('gestionEmpresasModal') private gestionEmpresasModal?: TemplateRef<unknown>;
  private crearRef?: MatDialogRef<unknown>;
  private empresasRef?: MatDialogRef<unknown>;
  private contextoEditor: TenantContextoVerificado | null = null;
  private contextoEmpresas: TenantContextoVerificado | null = null;
  private inicializado = false;
  private contextoCarga: TenantContextoVerificado | null = null;
  private verCarga = false;
  private rolesCarga = false;
  private empresasCarga = false;
  private crearCarga = false;
  private consulta = 0;
  private mutacionFila = 0;
  private consultaMembresias = 0;
  private readonly contextoDatos = signal<TenantContextoVerificado | null>(null);
  private readonly filasDatos = signal<Usuario[]>([]);
  private readonly totalDatos = signal(0);
  readonly pagina = signal(1);
  readonly tamanoPagina = 100;
  readonly datosVigentes = computed(() => this.acciones.vigente(this.contextoDatos(), 'Ver'));
  readonly total = computed(() => this.datosVigentes() ? this.totalDatos() : 0);
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / this.tamanoPagina)));
  readonly errorListado = signal<string | null>(null);
  readonly cambiandoEstado = signal(false);
  readonly estadoFiltro = signal<'todos' | 'activos' | 'inactivos' | 'bloqueados'>('todos');
  readonly usuariosVisibles = computed(() => this.usuarios().filter(u => this.estadoFiltro() === 'todos' ||
    (this.estadoFiltro() === 'bloqueados' ? u.bloqueado : u.activo === (this.estadoFiltro() === 'activos'))));
  limpiarFiltros(): void {
    this.estadoFiltro.set('todos');
    this.pagina.set(1);
    this.buscador.setValue('', { emitEvent: false });
    this.cargar();
  }

  cambiarPagina(delta: number): void {
    if (this.loading() || !this.datosVigentes() || ![-1,1].includes(delta)) return;
    const siguiente = this.pagina() + delta;
    if (siguiente < 1 || siguiente > this.paginas()) return;
    this.pagina.set(siguiente);
    this.cargar();
  }

  async abrirCreacion(): Promise<void> {
    const contexto = this.acciones.contexto();
    const vigente = () => !!this.crearUsuarioModal && !this.crearRef && !this.empresasRef &&
      !this.cambiandoEstado() && this.puedeCrear() && this.puedeVerRoles() &&
      this.acciones.vigente(contexto, 'Ver') && this.acciones.vigente(contexto, 'Crear');
    if (!vigente() || this.confirmacionPendiente()) return;
    const origen = this.documento.activeElement, superficie = origen?.closest('mat-dialog-container') ?? null;
    await this.acciones.ejecutarApertura('Crear',
      async () => this.abrirCreacionConfirmada(contexto, origen, superficie), vigente);
  }

  private abrirCreacionConfirmada(contexto: TenantContextoVerificado | null, origen: Element | null, superficie: Element | null): void {
    if (!this.crearUsuarioModal) return;
    this.contextoEditor = contexto;
    if (this.roles().length === 0) this.cargarRoles();
    this.form.reset();
    this.creacionIncierta.set(false);
    this.errorMessage.set(null);
    this.mostrarFormulario.set(true);
    const ref = this.dialog.open(this.crearUsuarioModal, modalInstitucional('l', { ariaLabel: 'Nuevo usuario' }));
    this.crearRef = ref;
    ref.afterClosed().pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(resultado => {
      if (this.crearRef !== ref) return;
      this.crearRef = undefined;
      this.contextoEditor = null;
      this.mostrarFormulario.set(false);
      this.saving.set(false);
      this.creacionIncierta.set(false);
      this.errorMessage.set(null);
      this.form.reset();
      if (resultado !== true && origen instanceof HTMLElement)
        restaurarFocoInstitucional(this.documento, origen, superficie, () =>
          !this.crearRef && !this.empresasRef && !this.confirmacionPendiente() && !this.cambiandoEstado() &&
          this.puedeCrear() && this.puedeVerRoles() && this.acciones.vigente(contexto,'Crear') && this.acciones.vigente(contexto,'Ver'));
    });
  }

  async cancelarCreacion(): Promise<void> {
    const ref = this.crearRef, contexto = this.contextoEditor;
    if (!ref || this.saving() || this.confirmacionPendiente()) return;
    if (!this.puedeCrear() || !this.acciones.vigente(contexto,'Crear')) { ref.close(); return; }
    const anterior = this.form.getRawValue();
    if(!anterior.nombreUsuario?.trim()&&!anterior.nombreCompleto?.trim()&&!anterior.password&&!anterior.rolId&&!this.creacionIncierta()){ref.close();return;}
    await this.acciones.ejecutarConfirmada('Crear',
      datosConfirmacionInstitucional('cancelar','Nuevo usuario','Se descartarán los datos sin guardar. No se creará ninguna cuenta.'),
      async () => ref.close(),
      () => !this.saving() && this.crearRef === ref && this.contextoEditor === contexto &&
        this.puedeCrear() && this.puedeVerRoles() && this.acciones.vigente(contexto,'Ver') &&
        Object.entries(anterior).every(([clave,valor]) => this.form.getRawValue()[clave as keyof typeof anterior] === valor));
  }

  async abrirUsuario(id: number, modo: 'Ver' | 'Editar'): Promise<void> {
    if (!this.datosVigentes() || !this.usuarios().some(u => u.id === id)) return;
    if (modo === 'Ver') {
      await this.acciones.abrir(() => import('./usuario-detail.component').then(m => m.UsuarioDetailComponent), 'm', modo, id);
    } else if (await this.acciones.abrir(() => import('./usuario-form.component').then(m => m.UsuarioFormComponent), 'l', modo, id)) this.cargar();
  }


  readonly usuarios = computed(() => this.datosVigentes() ? this.filasDatos() : []);
  readonly roles = signal<Rol[]>([]);
  readonly empresas = signal<EmpresaResumen[]>([]);
  readonly membresias = signal<UsuarioEmpresa[]>([]);
  readonly empresasRestaurables = computed(() => {
    const empresaId = this.acciones.contexto()?.empresaId;
    return this.empresas().filter(e => e.id === empresaId && e.activa === true &&
      this.membresias().some(m => m.empresaId === e.id && !m.activa));
  });
  readonly usuarioGestionado = signal<Usuario | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly creacionIncierta = signal(false);
  readonly loadingMembresias = signal(false);
  readonly savingMembresia = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly mensajeMembresias = signal<string | null>(null);
  readonly mostrarFormulario = signal(false);
  readonly buscador = new FormControl('');

  readonly puedeAsignarRol = computed(() => this.permisosRuntime.puede('Usuarios', 'AsignarRol'));
  readonly puedeCrear = computed(() => this.permisosRuntime.puede('Usuarios', 'Crear') && this.puedeAsignarRol());
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('Usuarios', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('Usuarios', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('Usuarios', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('Usuarios', 'EliminarLogico'));
  readonly puedeVerEmpresas = computed(() => this.permisosRuntime.puede('Configuracion', 'Ver'));
  readonly puedeVerRoles = computed(() => this.permisosRuntime.puede('Roles', 'Ver'));

  readonly form = this.fb.group({
    nombreUsuario: ['', [Validators.required, Validators.pattern(USUARIO_VALIDO)]],
    nombreCompleto: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    password: ['', [Validators.required, Validators.pattern(PASSWORD_SEGURA)]],
    rolId: [null as number | null, Validators.required]
  });

  readonly empresaForm = this.fb.group({
    empresaId: [null as number | null, Validators.required],
    rolId: [null as number | null, Validators.required]
  });

  constructor(
    private usuarioService: UsuarioService,
    private rolService: RolService,
    private empresaService: EmpresaService,
    private permisosRuntime: PermisosRuntimeService,
    private auth: AuthService,
    private snackBar: MatSnackBar
  ) {
    effect(() => {
      const contexto = this.acciones.contexto();
      const ver = this.permisosRuntime.puede('Usuarios', 'Ver');
      const roles = this.puedeVerRoles(), empresas = this.puedeVerEmpresas();
      const crear = this.puedeCrear(), asignar = this.puedeAsignarRol();
      untracked(() => {
        if (this.mostrarFormulario() && (contexto !== this.contextoEditor || !crear || !ver || !roles)) this.crearRef?.close();
        if (this.usuarioGestionado() && (contexto !== this.contextoEmpresas || !asignar || !ver)) this.empresasRef?.close();
        if (!this.inicializado || (contexto === this.contextoCarga && ver === this.verCarga &&
            roles === this.rolesCarga && empresas === this.empresasCarga && crear === this.crearCarga)) return;
        if (contexto !== this.contextoCarga || ver !== this.verCarga) {
          ++this.mutacionFila;
          this.cambiandoEstado.set(false);
        }
        this.pagina.set(1);
        this.roles.set([]);
        this.empresas.set([]);
        this.cargar();
        if (crear && roles) this.cargarRoles();
      });
    });
  }

  ngOnInit(): void {
    this.inicializado = true;
    this.cargar();
    if (this.puedeCrear() && this.puedeVerRoles()) this.cargarRoles();
    this.buscador.valueChanges.pipe(
      map(value => {
        const consulta = ++this.consulta;
        this.pagina.set(1);
        this.contextoDatos.set(null);
        this.filasDatos.set([]);
        this.totalDatos.set(0);
        this.loading.set(true);
        this.errorListado.set(null);
        return { consulta, search: (value || '').trim() };
      }),
      debounceTime(350), takeUntilDestroyed(this.destroyRef)
    ).subscribe(({ consulta, search }) => {
      if (consulta === this.consulta && search === (this.buscador.value || '').trim()) this.cargar();
    });
  }

  esUsuarioActual(u: Usuario): boolean {
    return this.auth.isAuthenticated() && this.acciones.contexto()?.usuarioId === u.id;
  }

  private filaVigente(usuario: Usuario): boolean {
    return this.datosVigentes() && this.usuarios().some(u => u.id === usuario.id &&
      u.activo === usuario.activo && u.bloqueado === usuario.bloqueado);
  }

  puedeCambiarEstado(usuario: Usuario): boolean {
    if (!this.filaVigente(usuario) || this.esUsuarioActual(usuario)) return false;
    return usuario.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  puedeBloquearUsuario(usuario: Usuario): boolean {
    if (!this.filaVigente(usuario) || this.esUsuarioActual(usuario)) return false;
    return usuario.bloqueado ? this.puedeActivar() : this.puedeDesactivar();
  }

  puedeGestionarEmpresas(): boolean {
    return this.puedeAsignarRol();
  }

  puedeCambiarEstadoMembresia(membresia: UsuarioEmpresa): boolean {
    if (!this.membresiaVigente(membresia)) return false;
    if (membresia.activa && membresia.usuarioId === this.acciones.contexto()?.usuarioId) return false;
    return membresia.activa ? this.puedeDesactivar() : this.puedeActivar();
  }

  cargar(): void {
    const consulta = ++this.consulta;
    const contexto = this.acciones.contexto();
    this.contextoCarga = contexto;
    this.verCarga = this.permisosRuntime.puede('Usuarios', 'Ver');
    this.rolesCarga = this.puedeVerRoles();
    this.empresasCarga = this.puedeVerEmpresas();
    this.crearCarga = this.puedeCrear();
    const pagina = this.pagina();
    const search = (this.buscador.value || '').trim();
    this.loading.set(true);
    this.errorListado.set(null);
    this.contextoDatos.set(null);
    this.filasDatos.set([]);
    this.totalDatos.set(0);
    if (!this.acciones.vigente(contexto, 'Ver')) {
      this.loading.set(false);
      this.errorListado.set('No hay un contexto autorizado para consultar usuarios.');
      return;
    }
    const actual = () => consulta === this.consulta && this.acciones.vigente(contexto, 'Ver') &&
      pagina === this.pagina() && search === (this.buscador.value || '').trim();
    const fallo = () => {
      if (!actual()) return;
      this.loading.set(false);
      this.errorListado.set('No se pudo confirmar la lista de usuarios. Reintenta la consulta.');
    };
    this.usuarioService.getPaged({page: pagina, pageSize: this.tamanoPagina, search: search || undefined,
      sortBy: 'NombreUsuario', sortDirection: 'asc'}).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success !== true || !this.paginaValida(res.data, pagina)) { fallo(); return; }
        if (pagina > Math.max(1, res.data.totalPages)) {
          // The last page may disappear after another authorized mutation.
          this.pagina.set(Math.max(1, res.data.totalPages));
          this.cargar();
          return;
        }
        this.filasDatos.set(res.data.items);
        this.totalDatos.set(res.data.totalCount);
        this.contextoDatos.set(contexto);
        this.loading.set(false);
      },
      error: fallo
    });
  }

  private paginaValida(data: PagedResult<Usuario>, pagina: number): boolean {
    if (!data || !Array.isArray(data.items) || data.page !== pagina || data.pageSize !== this.tamanoPagina ||
        !Number.isSafeInteger(data.totalCount) || data.totalCount < 0 ||
        data.totalPages !== Math.ceil(data.totalCount / this.tamanoPagina) ||
        data.items.length !== Math.min(this.tamanoPagina, Math.max(0, data.totalCount - (pagina - 1) * this.tamanoPagina))) return false;
    return data.items.every(u => !!u && Number.isSafeInteger(u.id) && u.id > 0 &&
      typeof u.nombreUsuario === 'string' && !!u.nombreUsuario.trim() &&
      typeof u.nombreCompleto === 'string' && typeof u.rol === 'string' &&
      typeof u.activo === 'boolean' && typeof u.bloqueado === 'boolean') &&
      new Set(data.items.map(u => u.id)).size === data.items.length;
  }

  private cargarRoles(): void {
    const contexto = this.acciones.contexto();
    if (!this.puedeVerRoles() || !this.acciones.vigente(contexto, 'Ver')) return;
    const actual = () => this.acciones.vigente(contexto, 'Ver') && this.puedeVerRoles();
    this.rolService.getAll().pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        this.roles.set(res?.success === true && Array.isArray(res.data) ? res.data.filter(r => r && r.activo) : []);
      },
      error: () => { if (actual()) this.roles.set([]); }
    });
  }

  private cargarEmpresas(): void {
    const contexto = this.acciones.contexto();
    if (!this.puedeVerEmpresas() || !this.acciones.vigente(contexto, 'Ver')) return;
    const actual = () => this.acciones.vigente(contexto, 'Ver') && this.puedeVerEmpresas();
    this.empresaService.getAll().pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        const empresas = res?.success === true && Array.isArray(res.data)
          ? res.data.filter(e => !!e && e.id === contexto?.empresaId &&
            typeof e.nombre === 'string' && !!e.nombre.trim() && typeof e.activa === 'boolean') : [];
        if (empresas.length === 1) this.empresas.set(empresas);
        else {
          this.empresas.set([]);
          this.mensajeMembresias.set('No se pudo confirmar el catálogo de empresas.');
        }
      },
      error: () => {
        if (!actual()) return;
        this.empresas.set([]);
        this.mensajeMembresias.set('No se pudo cargar el catálogo de empresas.');
      }
    });
  }

  async abrirGestionEmpresas(usuario: Usuario): Promise<void> {
    const contexto = this.acciones.contexto();
    const vigente = () => this.filaVigente(usuario) && !!this.gestionEmpresasModal && !this.empresasRef &&
      !this.crearRef && !this.cambiandoEstado() && this.puedeGestionarEmpresas() && this.acciones.vigente(contexto,'AsignarRol');
    if (!vigente() || this.confirmacionPendiente()) return;
    const origen = this.documento.activeElement, superficie = origen?.closest('mat-dialog-container') ?? null;
    await this.acciones.ejecutarApertura('AsignarRol',
      async () => this.abrirGestionConfirmada(usuario,contexto,origen,superficie), vigente);
  }

  private abrirGestionConfirmada(usuario: Usuario, contexto: TenantContextoVerificado | null, origen: Element | null, superficie: Element | null): void {
    if (!this.gestionEmpresasModal) return;
    this.contextoEmpresas = contexto;
    this.usuarioGestionado.set(usuario);
    const ref = this.dialog.open(this.gestionEmpresasModal, modalInstitucional('xl', { ariaLabel: 'Empresas y roles del usuario' }));
    this.empresasRef = ref;
    ref.afterClosed().pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.empresasRef !== ref) return;
      this.empresasRef = undefined;
      this.contextoEmpresas = null;
      ++this.consultaMembresias;
      this.loadingMembresias.set(false);
      this.savingMembresia.set(false);
      this.usuarioGestionado.set(null); this.membresias.set([]); this.empresaForm.reset(); this.mensajeMembresias.set(null);
      if (origen instanceof HTMLElement) restaurarFocoInstitucional(this.documento, origen, superficie, () =>
        !this.empresasRef && !this.crearRef && !this.confirmacionPendiente() && !this.cambiandoEstado() &&
        this.puedeGestionarEmpresas() && this.acciones.vigente(contexto,'AsignarRol') && this.filaVigente(usuario));
    });
    this.empresaForm.reset();
    this.mensajeMembresias.set(null);

    if (this.puedeVerEmpresas() && this.empresas().length === 0) {
      this.cargarEmpresas();
    }
    if (this.puedeVerRoles() && this.roles().length === 0) {
      this.cargarRoles();
    }

    this.cargarMembresias(usuario.id);
  }

  async cerrarGestionEmpresas(): Promise<void> {
    const ref=this.empresasRef, contexto=this.contextoEmpresas;
    if(!ref||this.savingMembresia()||this.confirmacionPendiente())return;
    const anterior=this.empresaForm.getRawValue();
    if(!anterior.empresaId&&!anterior.rolId){ref.close();return;}
    if(!this.acciones.vigente(contexto,'AsignarRol')){ref.close();return;}
    await this.acciones.ejecutarConfirmada('AsignarRol',
      datosConfirmacionInstitucional('cancelar','Asignación empresarial','Se descartará solamente la selección sin guardar. Las membresías ya confirmadas se conservan.'),
      async()=>ref.close(),()=>this.empresasRef===ref&&this.contextoEmpresas===contexto&&!this.savingMembresia()&&
        anterior.empresaId===this.empresaForm.getRawValue().empresaId&&anterior.rolId===this.empresaForm.getRawValue().rolId);
  }

  private cargarMembresias(usuarioId: number): void {
    const consulta = ++this.consultaMembresias;
    const contexto = this.contextoEmpresas;
    const ref = this.empresasRef;
    const vigente = () => consulta === this.consultaMembresias && !!ref && this.empresasRef === ref &&
      this.usuarioGestionado()?.id === usuarioId && this.puedeAsignarRol() &&
      this.acciones.vigente(contexto, 'AsignarRol') && this.acciones.vigente(contexto, 'Ver');
    if (!vigente()) return;
    this.membresias.set([]);
    this.loadingMembresias.set(true);
    const fallo = () => {
      if (!vigente()) return;
      this.membresias.set([]);
      this.loadingMembresias.set(false);
      this.mensajeMembresias.set('No se pudieron confirmar las empresas del usuario. Vuelve a abrir el registro.');
    };
    this.usuarioService.getEmpresas(usuarioId).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        const datos = res?.data;
        if (res?.success !== true || !Array.isArray(datos) ||
            !datos.every(m => !!m && Number.isSafeInteger(m.id) && m.id > 0 &&
              m.usuarioId === usuarioId && m.empresaId === contexto?.empresaId &&
              Number.isSafeInteger(m.rolId) && m.rolId > 0 && typeof m.activa === 'boolean') ||
            new Set(datos.map(m => m.empresaId)).size !== datos.length) { fallo(); return; }
        this.membresias.set(datos);
        this.loadingMembresias.set(false);
      },
      error: fallo
    });
  }

  private membresiaVigente(m: UsuarioEmpresa): boolean {
    return !this.loadingMembresias() && m.empresaId === this.contextoEmpresas?.empresaId &&
      m.usuarioId === this.usuarioGestionado()?.id && this.membresias().some(actual =>
        actual.id === m.id && actual.usuarioId === m.usuarioId && actual.empresaId === m.empresaId &&
        actual.rolId === m.rolId && actual.activa === m.activa);
  }

  private gestionVigente(ref: MatDialogRef<unknown> | undefined,
    contexto: TenantContextoVerificado | null, usuarioId: number): boolean {
    return !!ref && this.empresasRef === ref && this.contextoEmpresas === contexto &&
      this.usuarioGestionado()?.id === usuarioId && this.puedeAsignarRol() &&
      this.acciones.vigente(contexto, 'AsignarRol') && this.acciones.vigente(contexto, 'Ver');
  }

  private reconciliarMembresia(solicitud: Observable<ApiResponse<UsuarioEmpresa>>,
    actual: () => boolean, autorizado: () => boolean, previa: UsuarioEmpresa,
    rolId: number, activa: boolean, mensaje: string): void {
    const finalizar = (res: ApiResponse<UsuarioEmpresa> | null) => {
      if (!actual()) return;
      const m = res?.data;
      const confirmada = autorizado() && res?.success === true && !!m &&
        m.id === previa.id && m.usuarioId === previa.usuarioId && m.empresaId === previa.empresaId &&
        m.rolId === rolId && m.activa === activa;
      this.savingMembresia.set(false);
      this.empresaForm.reset();
      this.mensajeMembresias.set(confirmada ? mensaje :
        'No se pudo confirmar el cambio de membresía. Revisa el estado consultado antes de volver a intentar.');
      this.cargarMembresias(previa.usuarioId);
      this.cargar();
    };
    solicitud.pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: finalizar,
      error: () => finalizar(null)
    });
  }

  nombreEmpresa(empresaId: number): string {
    return this.empresas().find((e) => e.id === empresaId)?.nombre ?? `Empresa #${empresaId}`;
  }

  nombreRol(rolId: number): string {
    return this.roles().find((r) => r.id === rolId)?.nombre ?? `Rol #${rolId}`;
  }

  async asignarEmpresa(): Promise<void> {
    const usuario = this.usuarioGestionado(), ref = this.empresasRef, contexto = this.contextoEmpresas;
    if (!usuario || this.savingMembresia() || this.empresaForm.invalid) {
      this.empresaForm.markAllAsTouched(); return;
    }
    const { empresaId, rolId } = this.empresaForm.getRawValue();
    const previa = this.membresias().find(m => m.empresaId === empresaId && !m.activa);
    if (!previa || empresaId === null || rolId === null || !Number.isSafeInteger(rolId) || rolId <= 0) return;
    const actual = () => this.gestionVigente(ref, contexto, usuario.id);
    const autorizado = () => actual() && this.membresiaVigente(previa) &&
      this.puedeVerEmpresas() && this.puedeVerRoles() && this.puedeActivar() &&
      this.acciones.vigente(contexto, 'Activar') &&
      this.empresasRestaurables().some(e => e.id === empresaId) &&
      this.roles().some(r => r.id === rolId && r.activo === true);
    if (!autorizado()) return;

    this.savingMembresia.set(true);
    const confirmado = await this.acciones.confirmar('AsignarRol', {
      titulo: 'Restaurar membresía', mensaje: '¿Deseas restaurar la membresía de esta empresa con el rol seleccionado?',
      confirmarTexto: 'Restaurar'
    });
    if (!confirmado || !autorizado()) {
      if (this.empresasRef === ref) this.savingMembresia.set(false);
      return;
    }
    this.mensajeMembresias.set(null);
    this.reconciliarMembresia(this.usuarioService.asignarEmpresa(usuario.id, empresaId, rolId),
      actual, autorizado, previa, rolId, true, 'Membresía restaurada correctamente.');
  }

  async cambiarRolMembresia(membresia: UsuarioEmpresa, evento: MatSelectChange): Promise<void> {
    const rolId = Number(evento.value);
    evento.source.value = membresia.rolId;
    const usuario = this.usuarioGestionado(), ref = this.empresasRef, contexto = this.contextoEmpresas;
    if (!usuario || this.savingMembresia() || rolId === membresia.rolId ||
        !Number.isSafeInteger(rolId) || rolId <= 0) return;
    const actual = () => this.gestionVigente(ref, contexto, usuario.id);
    const autorizado = () => actual() && this.membresiaVigente(membresia) && this.puedeVerRoles() &&
      this.roles().some(r => r.id === rolId && r.activo === true &&
        (usuario.id !== contexto?.usuarioId || r.esAdministrador === true));
    if (!autorizado()) return;

    this.savingMembresia.set(true);
    const confirmado = await this.acciones.confirmar('AsignarRol', {
      titulo: 'Confirmar cambio de rol', mensaje: '¿Deseas asignar «' + this.nombreRol(rolId) + '» en esta empresa?',
      confirmarTexto: 'Cambiar rol'
    });
    if (!confirmado || !autorizado()) {
      if (this.empresasRef === ref) this.savingMembresia.set(false);
      return;
    }
    this.mensajeMembresias.set(null);
    this.reconciliarMembresia(this.usuarioService.cambiarRolEmpresa(usuario.id, membresia.empresaId, rolId),
      actual, autorizado, membresia, rolId, membresia.activa, 'Rol empresarial actualizado correctamente.');
  }

  cambiarEstadoMembresiaSwitch(membresia: UsuarioEmpresa, evento: MatSlideToggleChange): void {
    evento.source.checked = membresia.activa;
    void this.toggleMembresia(membresia);
  }

  async toggleMembresia(membresia: UsuarioEmpresa): Promise<void> {
    const usuario = this.usuarioGestionado(), ref = this.empresasRef, contexto = this.contextoEmpresas;
    if (!usuario || this.savingMembresia()) return;
    const activar = !membresia.activa;
    const accion = activar ? 'Activar' : 'Desactivar';
    const actual = () => this.gestionVigente(ref, contexto, usuario.id);
    const autorizado = () => actual() && this.puedeCambiarEstadoMembresia(membresia) &&
      this.acciones.vigente(contexto, accion);
    if (!autorizado()) return;

    this.savingMembresia.set(true);
    const confirmado = await this.acciones.confirmar(accion, {
      titulo: activar ? 'Restaurar empresa' : 'Quitar empresa',
      mensaje: `${activar ? 'Se restaurará' : 'Se quitará'} ${this.nombreEmpresa(membresia.empresaId)} para ${usuario.nombreCompleto}.`,
      detalle: activar ? 'La membresía volverá a estar activa.' : 'La membresía quedará inactiva y podrá restaurarse después.',
      tipo: activar ? 'info' : 'advertencia',
      confirmarTexto: activar ? 'Restaurar' : 'Quitar'
    });
    if (!confirmado || !autorizado()) {
      if (this.empresasRef === ref) this.savingMembresia.set(false);
      return;
    }
    this.mensajeMembresias.set(null);
    this.reconciliarMembresia(this.usuarioService.cambiarEstadoEmpresa(usuario.id, membresia.empresaId, activar),
      actual, autorizado, membresia, membresia.rolId, activar, activar ? 'Membresía restaurada.' : 'Empresa quitada del usuario.');
  }

  async crear(): Promise<void> {
    const ref = this.crearRef;
    const contexto = this.contextoEditor;
    const vigente = () => !!ref && this.crearRef === ref && this.contextoEditor === contexto &&
      this.puedeCrear() && this.puedeVerRoles() && this.acciones.vigente(contexto, 'Crear') &&
      this.acciones.vigente(contexto, 'Ver');
    if (!vigente() || this.saving() || this.confirmacionPendiente() || this.creacionIncierta() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const valor = this.form.getRawValue();
    const nombreUsuario = (valor.nombreUsuario ?? '').trim();
    const nombreCompleto = (valor.nombreCompleto ?? '').trim().replace(/\s+/g, ' ');
    const password = valor.password ?? '';
    const rolId = valor.rolId;
    const rolVigente = () => rolId !== null && Number.isSafeInteger(rolId) && rolId > 0 &&
      this.roles().some(r => r.id === rolId && r.activo === true);
    if (!USUARIO_VALIDO.test(nombreUsuario) || nombreCompleto.length < 3 ||
        nombreCompleto.length > 150 || !PASSWORD_SEGURA.test(password) || !rolVigente()) {
      this.errorMessage.set('Revisa los datos del usuario y selecciona un rol activo.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);
    const confirmado = await this.acciones.confirmar('Crear', {
      titulo: 'Confirmar nuevo usuario', mensaje: '¿Deseas crear este usuario con el rol seleccionado?',
      confirmarTexto: 'Crear usuario'
    });
    if (!confirmado || !vigente() || !rolVigente()) {
      if (this.crearRef === ref) this.saving.set(false);
      return;
    }

    const fallo = () => {
      if (!vigente()) return;
      this.saving.set(false);
      this.creacionIncierta.set(true);
      this.form.controls.password.reset('');
      this.errorMessage.set('No se pudo confirmar el alta. Cierra el formulario y verifica el listado antes de intentar crear otro usuario.');
      this.cargar();
    };
    this.usuarioService.create({
      nombreUsuario, nombreCompleto, password, rol: 'Vendedor', rolId: rolId!
    }).pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        const u = res?.data;
        if (res?.success !== true || !u || !Number.isSafeInteger(u.id) || u.id <= 0 ||
            u.nombreUsuario !== nombreUsuario || u.nombreCompleto !== nombreCompleto ||
            u.rolId !== rolId || u.activo !== true || u.bloqueado !== false) {
          fallo(); return;
        }
        this.saving.set(false);
        ref?.close(true);
        this.mostrarFormulario.set(false);
        this.form.reset();
        this.cargar();
      },
      error: fallo
    });
  }

  private prepararMutacionFila(permitido: () => boolean): MutacionUsuario | null {
    const contexto = this.acciones.contexto();
    if (this.cambiandoEstado() || !permitido() || !this.acciones.vigente(contexto, 'Ver')) return null;
    const token = ++this.mutacionFila;
    this.cambiandoEstado.set(true);
    const actual = () => token === this.mutacionFila && this.acciones.vigente(contexto, 'Ver');
    return {
      actual,
      autorizado: () => actual() && permitido(),
      cancelar: () => { if (token === this.mutacionFila) this.cambiandoEstado.set(false); }
    };
  }

  private reconciliarFila<T>(solicitud: Observable<ApiResponse<T>>, operacion: MutacionUsuario,
    valida: (data: T) => boolean): void {
    const finalizar = (res: ApiResponse<T> | null) => {
      if (!operacion.actual()) { operacion.cancelar(); return; }
      const confirmada = operacion.autorizado() && res?.success === true &&
        res.data != null && valida(res.data);
      operacion.cancelar();
      if (!confirmada) this.snackBar.open(
        'No se pudo confirmar el cambio. Revisa el estado consultado antes de volver a intentar.',
        'Cerrar', { duration: 5000 });
      this.cargar();
    };
    solicitud.pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: finalizar,
      error: () => finalizar(null)
    });
  }

  async toggleEstado(usuario: Usuario, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = usuario.activo;
    const operacion = this.prepararMutacionFila(() => !usuario.bloqueado && this.puedeCambiarEstado(usuario));
    if (!operacion) return;

    const activar = !usuario.activo;
    const confirmado = await this.acciones.confirmar(activar ? 'Activar' : 'Desactivar', {
      titulo: activar ? 'Activar usuario' : 'Desactivar usuario',
      mensaje: `Se ${activar ? 'habilitará' : 'deshabilitará'} el acceso de "${usuario.nombreCompleto}".`,
      detalle: activar ? 'Podrá ingresar según los permisos de su rol.' : 'No podrá iniciar nuevas sesiones.',
      tipo: activar ? 'info' : 'advertencia',
      confirmarTexto: activar ? 'Activar' : 'Desactivar'
    });
    if (!confirmado || !operacion.autorizado()) { operacion.cancelar(); return; }

    this.reconciliarFila(this.usuarioService.updateEstado(usuario.id, activar), operacion,
      u => u.id === usuario.id && u.activo === activar && u.bloqueado === usuario.bloqueado);
  }

  async bloquear(usuario: Usuario): Promise<void> {
    const operacion = this.prepararMutacionFila(() => !usuario.bloqueado && this.puedeBloquearUsuario(usuario));
    if (!operacion) return;

    const motivo = await this.acciones.solicitarTexto('Desactivar', {
      titulo: 'Bloquear usuario',
      mensaje: `Indica por qué se bloqueará a "${usuario.nombreCompleto}".`,
      tipo: 'advertencia',
      confirmarTexto: 'Bloquear',
      entrada: { etiqueta: 'Motivo del bloqueo', requerida: true }
    });
    if (!motivo || !operacion.autorizado()) { operacion.cancelar(); return; }
    if (motivo.length > 300) {
      operacion.cancelar();
      this.snackBar.open('El motivo del bloqueo no puede superar 300 caracteres.', 'Cerrar', { duration: 5000 });
      return;
    }

    this.reconciliarFila(this.usuarioService.bloquear(usuario.id, motivo), operacion,
      u => u.id === usuario.id && u.bloqueado === true && u.activo === usuario.activo);
  }

  async desbloquear(usuario: Usuario): Promise<void> {
    const operacion = this.prepararMutacionFila(() => usuario.bloqueado && this.puedeBloquearUsuario(usuario));
    if (!operacion) return;

    const confirmado = await this.acciones.confirmar('Activar', {
      titulo: 'Desbloquear usuario',
      mensaje: `Se restablecerá el acceso de "${usuario.nombreCompleto}".`,
      confirmarTexto: 'Desbloquear'
    });
    if (!confirmado || !operacion.autorizado()) { operacion.cancelar(); return; }

    this.reconciliarFila(this.usuarioService.desbloquear(usuario.id), operacion,
      u => u.id === usuario.id && u.bloqueado === false && u.activo === usuario.activo);
  }

  puedeDesbloquearIntentos(usuario:Usuario):boolean {
    return this.filaVigente(usuario)&&usuario.activo&&!usuario.bloqueado&&!this.esUsuarioActual(usuario)&&
      this.permisosRuntime.puede('Usuarios','RestablecerContrasena');
  }

  async desbloquearIntentos(usuario:Usuario):Promise<void> {
    const operacion=this.prepararMutacionFila(()=>this.puedeDesbloquearIntentos(usuario));
    if(!operacion)return;
    const confirmado=await this.acciones.confirmar('RestablecerContrasena',{
      titulo:'Desbloquear intentos de acceso',mensaje:'Se limpiará únicamente un bloqueo temporal vigente. No se activará la cuenta ni se cambiará su contraseña.',
      confirmarTexto:'Desbloquear intentos'
    });
    if(!confirmado||!operacion.autorizado()){operacion.cancelar();return;}
    this.reconciliarFila(this.usuarioService.desbloquearIntentos(usuario.id),operacion,cambio=>{
      if(typeof cambio!=='boolean')return false;
      this.snackBar.open(cambio?'Bloqueo temporal retirado.':'No había un bloqueo temporal vigente.','Cerrar',{duration:3500});return true;
    });
  }

  async eliminar(usuario: Usuario): Promise<void> {
    const operacion = this.prepararMutacionFila(() => this.filaVigente(usuario) &&
      this.puedeEliminar() && !this.esUsuarioActual(usuario));
    if (!operacion) return;

    const confirmado = await this.acciones.confirmar('EliminarLogico', {
      titulo: 'Eliminar usuario',
      mensaje: `Se eliminará lógicamente a "${usuario.nombreCompleto}".`,
      detalle: 'Sus registros históricos se conservarán.',
      tipo: 'peligro',
      confirmarTexto: 'Eliminar usuario'
    });
    if (!confirmado || !operacion.autorizado()) { operacion.cancelar(); return; }

    this.reconciliarFila(this.usuarioService.eliminar(usuario.id), operacion,
      data => typeof data === 'object' && !Array.isArray(data));
  }
}
