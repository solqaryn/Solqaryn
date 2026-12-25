import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Component, OnInit, signal, computed, inject, DestroyRef, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take, defaultIfEmpty } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { rolValido, idRolValido } from '../roles/rol-validacion';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule, MatSelectChange } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PermisoService } from '../../services/permiso.service';
import { RolService } from '../../services/rol.service';
import { PermisoMatrizItem, PermisoCatalogo } from '../../core/models/permiso.model';
import { Rol } from '../../core/models/rol.model';

@Component({
  selector: 'app-permisos-matrix',
  standalone: true,
  imports: [MatSlideToggleModule, MatTooltipModule, ConsultaRegistroDirective,
    FormsModule,
    MatCheckboxModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule
],
  templateUrl: './permisos-matrix.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './permisos-matrix.component.scss'
})
export class PermisosMatrixComponent implements OnInit {
  private readonly tenant = inject(TenantContextService);
  private readonly alertas = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextoCarga = signal<TenantContextoVerificado | null>(null);
  private iniciado = false;
  private firma = '';
  private secRoles = 0;
  private secCatalogo = 0;
  private secMatriz = 0;
  private readonly catalogoConfirmado = signal(false);
  readonly contextoAutorizado = computed(() => this.vigente(this.contextoCarga()));
  readonly roles = signal<Rol[]>([]);
  readonly catalogo = signal<PermisoCatalogo[]>([]);
  readonly loadingCatalogo = signal(false);
  readonly errorCatalogo = signal('');
  readonly errorRoles = signal('');
  readonly errorMatriz = signal('');
  readonly filtroCatalogo = signal('');
  readonly catalogoFiltrado = computed(() => {
    const filtro = this.filtroCatalogo().trim().toLocaleLowerCase('es');
    return this.catalogo().filter(item => !filtro || [item.codigo, item.nombre, item.modulo, item.accion, item.descripcion ?? ''].some(valor => valor.toLocaleLowerCase('es').includes(filtro)));
  });
  readonly catalogoCoincidente = computed(() => !this.permisosRuntime.puede('Permisos', 'Ver') ||
    (this.catalogoConfirmado() && this.mismasClaves(
      this.items(), this.catalogo().filter(p => p.activo && this.permisosRuntime.puede(p.modulo,p.accion)))));
  readonly permiteGuardar = computed(() => {
    const rol = this.rolSeleccionado();
    return this.contextoAutorizado() && this.permisosRuntime.puede('Roles', 'Ver') &&
      rol?.activo === true && !rol.esSistema &&
      !this.loadingRoles() && !this.loadingMatriz() && !this.errorMatriz() &&
      this.items().length > 0 && this.catalogoCoincidente() && !this.saving();
  });
  readonly rolSeleccionadoId = signal<number | null>(null);
  readonly items = signal<PermisoMatrizItem[]>([]);
  private readonly matrizInicial=signal<PermisoMatrizItem[]>([]);
  readonly hayCambiosMatriz=computed(()=>!this.mismaMatriz(this.matrizInicial(),this.items()));
  readonly loadingRoles = signal(true);
  readonly loadingMatriz = signal(false);
  readonly saving = signal(false);
  readonly filtroModulo = signal<string>('');

  readonly modulos = computed(() => [...new Set(this.items().map((i) => i.modulo))]);
  readonly rolSeleccionado = computed(() => this.roles().find((r) => r.id === this.rolSeleccionadoId()) ?? null);

  private readonly etiquetasModulos: Record<string, string> = {
    Categorias: 'Categorías',
    Facturacion: 'Facturación',
    MovimientosInventario: 'Movimientos de inventario',
    Auditoria: 'Auditoría',
    Configuracion: 'Configuración'
  };

  private readonly etiquetasAcciones: Record<string, string> = {
    Ver: 'Ver',
    Crear: 'Crear',
    Editar: 'Editar',
    Actualizar: 'Actualizar',
    Activar: 'Activar',
    Desactivar: 'Desactivar',
    Confirmar: 'Confirmar',
    Anular: 'Anular',
    Exportar: 'Exportar',
    Imprimir: 'Imprimir',
    Compartir: 'Compartir',
    Administrar: 'Administrar',
    Aplicar: 'Aplicar',
    Duplicar: 'Duplicar',
    EliminarLogico: 'Eliminar lógicamente',
    EliminarPermanente: 'Eliminar permanentemente',
    ConsultarHistorial: 'Consultar historial',
    AsignarRol: 'Asignar rol',
    RestablecerContrasena: 'Restablecer contraseña',
    CambiarEstado: 'Cambiar estado'
  };

  constructor(
    private permisoService: PermisoService,
    private rolService: RolService,
    private snackBar: MatSnackBar,
    private permisosRuntime: PermisosRuntimeService
  ) {
    effect(() => {
      const contexto = this.tenant.contextoVerificado();
      const firma = this.firmaPermisos();
      if (!this.iniciado || (contexto === this.contextoCarga() && firma === this.firma)) return;
      untracked(() => this.cargarTodo());
    });
  }

  private firmaPermisos(): string {
    return [
      this.permisosRuntime.puede('Permisos', 'Administrar'),
      this.permisosRuntime.puede('Permisos', 'Ver'),
      this.permisosRuntime.puede('Roles', 'Ver')
    ].join(':');
  }

  private vigente(contexto: TenantContextoVerificado | null): boolean {
    return !this.destroyRef.destroyed && !!contexto &&
      contexto === this.tenant.contextoVerificado() &&
      contexto === this.contextoCarga() &&
      this.permisosRuntime.puede('Permisos', 'Administrar');
  }

  ngOnInit(): void {
    this.iniciado = true;
    this.cargarTodo();
  }

  cargarTodo(): void {
    ++this.secCatalogo;
    ++this.secRoles;
    ++this.secMatriz;
    this.contextoCarga.set(this.tenant.contextoVerificado());
    this.firma = this.firmaPermisos();
    this.catalogo.set([]);
    this.catalogoConfirmado.set(false);
    this.roles.set([]);
    this.items.set([]);this.matrizInicial.set([]);
    this.rolSeleccionadoId.set(null);
    this.filtroCatalogo.set('');
    this.filtroModulo.set('');
    this.loadingRoles.set(false);
    this.loadingMatriz.set(false);
    this.loadingCatalogo.set(false);
    this.saving.set(false);
    this.errorCatalogo.set('');
    this.errorRoles.set('');
    this.errorMatriz.set('');
    if (!this.contextoAutorizado()) {
      this.errorCatalogo.set('No hay autorización vigente para consultar permisos.');
      this.errorRoles.set('No hay autorización vigente para consultar roles.');
      return;
    }
    this.cargarCatalogo();
    this.cargarRoles();
  }

  private clave(item: { modulo: string; accion: string }): string {
    return JSON.stringify([item.modulo, item.accion]);
  }

  private mismasClaves(a: { modulo: string; accion: string }[], b: { modulo: string; accion: string }[]): boolean {
    const claves = new Set(a.map(i => this.clave(i)));
    return claves.size === a.length && a.length === b.length &&
      new Set(b.map(i => this.clave(i))).size === b.length &&
      b.every(i => claves.has(this.clave(i)));
  }

  private catalogoValido(data: unknown): data is PermisoCatalogo[] {
    return Array.isArray(data) && data.every(p => !!p && idRolValido(p.id) &&
      typeof p.codigo === 'string' && !!p.codigo.trim() &&
      typeof p.nombre === 'string' && !!p.nombre.trim() &&
      typeof p.modulo === 'string' && !!p.modulo.trim() &&
      typeof p.accion === 'string' && !!p.accion.trim() &&
      (p.descripcion == null || typeof p.descripcion === 'string') &&
      typeof p.activo === 'boolean' && typeof p.esSistema === 'boolean' &&
      Number.isSafeInteger(p.cantidadRolesAsignados) && p.cantidadRolesAsignados >= 0) &&
      new Set(data.map(p => p.id)).size === data.length &&
      new Set(data.map(p => this.clave(p))).size === data.length;
  }

  private matrizValida(data: unknown, rol: Rol): data is PermisoMatrizItem[] {
    return Array.isArray(data) && data.every(i => !!i && i.rol === rol.nombre &&
      typeof i.modulo === 'string' && !!i.modulo.trim() &&
      typeof i.accion === 'string' && !!i.accion.trim() &&
      typeof i.permitido === 'boolean') &&
      new Set(data.map(i => this.clave(i))).size === data.length;
  }

  private mismaMatriz(a: PermisoMatrizItem[], b: PermisoMatrizItem[]): boolean {
    if (!this.mismasClaves(a,b)) return false;
    const valores = new Map(a.map(i => [this.clave(i), i.permitido]));
    return b.every(i => valores.get(this.clave(i)) === i.permitido);
  }

  cargarCatalogo(): void {
    if (this.saving()) return;
    const contexto = this.contextoCarga(), token = ++this.secCatalogo;
    this.catalogo.set([]);
    this.catalogoConfirmado.set(false);
    this.errorCatalogo.set('');
    this.loadingCatalogo.set(false);
    if (!this.vigente(contexto) || !this.permisosRuntime.puede('Permisos', 'Ver')) {
      this.errorCatalogo.set('Tu rol no tiene autorización para consultar el catálogo de permisos.');
      return;
    }
    this.loadingCatalogo.set(true);
    const actual = () => token === this.secCatalogo && this.vigente(contexto) &&
      this.permisosRuntime.puede('Permisos', 'Ver');
    const fallo = () => {
      if (!actual()) return;
      this.loadingCatalogo.set(false);
      this.errorCatalogo.set('No fue posible confirmar el catálogo. Reintenta la consulta.');
    };
    this.permisoService.getCatalogo().pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success !== true || !this.catalogoValido(res.data)) { fallo(); return; }
        this.catalogo.set(res.data);
        this.catalogoConfirmado.set(true);
        this.loadingCatalogo.set(false);
      },
      error: fallo
    });
  }

  cargarRoles(): void {
    if (this.saving()) return;
    const contexto = this.contextoCarga(), token = ++this.secRoles;
    ++this.secMatriz;
    this.roles.set([]);
    this.items.set([]);this.matrizInicial.set([]);
    this.rolSeleccionadoId.set(null);
    this.loadingRoles.set(false);
    this.loadingMatriz.set(false);
    this.errorRoles.set('');
    this.errorMatriz.set('');
    if (!this.vigente(contexto) || !this.permisosRuntime.puede('Roles', 'Ver')) {
      this.errorRoles.set('Tu rol no tiene autorización para consultar los roles.');
      return;
    }
    this.loadingRoles.set(true);
    const actual = () => token === this.secRoles && this.vigente(contexto) &&
      this.permisosRuntime.puede('Roles', 'Ver');
    const fallo = () => {
      if (!actual()) return;
      this.loadingRoles.set(false);
      this.errorRoles.set('No fue posible confirmar los roles. Reintenta la consulta.');
    };
    this.rolService.getAll().pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success !== true || !Array.isArray(res.data) || !res.data.every(rolValido) ||
            new Set(res.data.map(r => r.id)).size !== res.data.length) { fallo(); return; }
        const seleccionables = res.data.filter(r => !(r.esAdministrador && r.esSistema));
        this.roles.set(seleccionables);
        this.loadingRoles.set(false);
        if (seleccionables.length) this.seleccionarRol(seleccionables[0].id);
      },
      error: fallo
    });
  }

  cambiarSeleccionRol(evento:MatSelectChange):void{
    const anterior=this.rolSeleccionadoId();evento.source.value=anterior;void this.seleccionarRol(evento.value);
  }
  async seleccionarRol(rolId: number): Promise<void> {
    if (this.saving() || !this.contextoAutorizado() || !idRolValido(rolId) ||
        !this.permisosRuntime.puede('Roles', 'Ver') ||
        !this.roles().some(r => r.id === rolId)) return;
    const previo=this.rolSeleccionadoId();if(previo===rolId&&!this.errorMatriz())return;
    if(this.hayCambiosMatriz()){
      const contexto=this.contextoCarga(),antes=this.items().map(i=>({...i}));this.saving.set(true);
      const aceptado=await this.alertas.confirmar({titulo:'Descartar cambios',mensaje:'¿Cambiar el rol seleccionado?',detalle:'Se descartarán solamente los permisos que aún no se han guardado.',confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'}).catch(()=>false);
      this.saving.set(false);
      if(!aceptado||!this.vigente(contexto)||this.rolSeleccionadoId()!==previo||!this.mismaMatriz(antes,this.items())||!this.roles().some(r=>r.id===rolId)||!this.permisosRuntime.puede('Roles','Ver'))return;
    }
    this.rolSeleccionadoId.set(rolId);
    this.cargarMatriz(rolId);
  }

  reintentarMatriz(): void {
    const id = this.rolSeleccionadoId();
    if (idRolValido(id) && !this.saving()) this.cargarMatriz(id);
  }

  cargarMatriz(rolId: number, esperado?: PermisoMatrizItem[]): void {
    const contexto = this.contextoCarga(), rol = this.rolSeleccionado();
    if (this.saving() || !rol || rol.id !== rolId || !this.vigente(contexto) ||
        !this.permisosRuntime.puede('Roles', 'Ver')) return;
    const token = ++this.secMatriz;
    this.items.set([]);this.matrizInicial.set([]);
    this.errorMatriz.set('');
    this.loadingMatriz.set(true);
    const actual = () => token === this.secMatriz && this.vigente(contexto) &&
      this.rolSeleccionado() === rol && this.permisosRuntime.puede('Roles', 'Ver');
    const fallo = () => {
      if (!actual()) return;
      this.loadingMatriz.set(false);
      this.errorMatriz.set('No fue posible confirmar los permisos del rol. Reintenta la consulta.');
    };
    this.permisoService.getMatriz(rolId).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success !== true || !this.matrizValida(res.data, rol)) { fallo(); return; }
        this.items.set(res.data);this.matrizInicial.set(res.data.map(i=>({...i})));
        this.loadingMatriz.set(false);
        if (esperado) {
          if (this.mismaMatriz(esperado,res.data)) this.snackBar.open(
            'Matriz actualizada y confirmada mediante consulta.', 'Cerrar', { duration: 6000 });
          else this.snackBar.open(
            'La consulta no coincide con la matriz enviada. Revisa los permisos actuales.',
            'Cerrar', { duration: 6000 });
        }
      },
      error: fallo
    });
  }

  accionesDelModulo(modulo: string): PermisoMatrizItem[] {
    return this.items().filter((i) => i.modulo === modulo);
  }

  modulosFiltrados(): string[] {
    const filtro = this.filtroModulo().trim().toLowerCase();
    if (!filtro) return this.modulos();
    return this.modulos().filter((modulo) =>
      modulo.toLowerCase().includes(filtro) ||
      this.nombreModulo(modulo).toLowerCase().includes(filtro));
  }

  nombreModulo(modulo: string): string {
    return this.etiquetasModulos[modulo] ?? this.separarPalabras(modulo);
  }

  nombreAccion(accion: string): string {
    return this.etiquetasAcciones[accion] ?? this.separarPalabras(accion);
  }

  toggle(item: PermisoMatrizItem): void {
    if (!this.permiteGuardar()) return;
    this.items.set(this.items().map((i) => (i === item ? { ...i, permitido: !i.permitido } : i)));
  }

  async guardar(): Promise<void> {
    const contexto = this.contextoCarga(), rol = this.rolSeleccionado();
    if (!rol || !this.permiteGuardar() || !this.hayCambiosMatriz()) return;
    const token = ++this.secMatriz;
    const enviada = this.items().map(i => ({ ...i }));
    if (!this.matrizValida(enviada,rol)) return;
    this.saving.set(true);
    const actual = () => token === this.secMatriz && this.vigente(contexto) &&
      this.rolSeleccionado() === rol && this.permisosRuntime.puede('Roles', 'Ver');
    const confirmado = await this.alertas.confirmar({
      titulo: 'Confirmar asignación de permisos',
      mensaje: '¿Deseas reemplazar las asignaciones del rol «' + rol.nombre + '» en esta empresa?',
      detalle: 'Se conservarán ' + enviada.filter(i => i.permitido).length +
        ' de ' + enviada.length + ' permisos. El cambio se aplicará a las siguientes solicitudes de este rol.',
      tipo: 'advertencia',
      confirmarTexto: 'Guardar permisos'
    }).catch(() => false);
    if (!confirmado || !actual() || !rol.activo || rol.esSistema ||
        !this.catalogoCoincidente() || !this.matrizValida(this.items(),rol) ||
        !this.mismaMatriz(enviada,this.items())) {
      if (token === this.secMatriz) this.saving.set(false);
      return;
    }
    const reconciliar = (confirmada: boolean) => {
      if (!actual()) return;
      this.saving.set(false);
      if (!confirmada) this.snackBar.open(
        'No se pudo confirmar el guardado. Consulta la matriz antes de volver a intentar.',
        'Cerrar', { duration: 6000 });
      this.cargarMatriz(rol.id, confirmada ? enviada : undefined);
    };
    this.permisoService.updateMatriz(rol.id,enviada).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        reconciliar(res?.success === true && this.matrizValida(res.data,rol) &&
          this.mismaMatriz(enviada,res.data));
      },
      error: () => reconciliar(false)
    });
  }

  private separarPalabras(valor: string): string {
    return valor.replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2');
  }
}
