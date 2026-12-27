import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada, mensajeErrorMutacionListado } from '../../shared/modal-institucional/mutacion-listado';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, OnInit, OnDestroy, signal, ChangeDetectionStrategy, inject, DestroyRef, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { FormsModule } from '@angular/forms';
import { debounceTime, Subject, Subscription, firstValueFrom, take, defaultIfEmpty } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PermisoService } from '../../services/permiso.service';
import { ClienteService } from '../../services/cliente.service';
import { TipoClienteService } from '../../services/tipo-cliente.service';
import { Cliente } from '../../core/models/cliente.model';
import { TipoCliente } from '../../core/models/tipo-cliente.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

type EstadoClienteFiltro = 'todos' | 'activos' | 'inactivos';
type OrdenCliente = 'nombre' | 'totalVentas' | 'totalVendido';

interface SegmentoClienteResumen {
  id: number;
  nombre: string;
  colorHex: string;
  activo: boolean;
  totalClientes: number;
  clientesActivos: number;
  totalVentas: number;
  totalVendido: number;
}

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-clientes-list',
  standalone: true,
  imports: [MonedaRegionalPipe, MatTooltipModule, ConsultaRegistroDirective,
    CommonModule, RouterLink, MatIconModule, MatButtonModule, FeedbackStateComponent,
    MatSlideToggleModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatPaginatorModule, FormsModule
  ],
  templateUrl: './clientes-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './clientes-list.component.scss'
})
export class ClientesListComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant=inject(TenantContextService);
  private readonly permisosServidor=inject(PermisoService);
  private readonly contextoInicial=this.tenant.contextoVerificado();
  readonly exportando=signal(false);
  contextoActivo():boolean{return !this.destroyRef.destroyed&&this.contextoInicial!==null&&this.tenant.contextoVerificado()===this.contextoInicial&&this.permisosRuntime.puede('Clientes','Ver');}
  readonly puedeExportar=computed(()=>this.contextoActivo()&&this.permisosRuntime.puede('Clientes','Exportar'));
  private readonly acciones = crearAccionesInstitucionales('Clientes');
  readonly cambiandoEstado = signal(false);

  async abrirEditor(id?: number): Promise<void> {
    if (this.cambiandoEstado()) return;
    if (await this.acciones.abrir(() => import('./cliente-form.component').then(m => m.ClienteFormComponent), 'xl', id ? 'Editar' : 'Crear', id)) this.cargar();
  }

  readonly clientes = signal<Cliente[]>([]);
  readonly tiposCliente = signal<TipoCliente[]>([]);
  readonly resumenSegmentos = signal<SegmentoClienteResumen[]>([]);
  readonly totalCount = signal(0);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly tiposLoading = signal(false);
  readonly tiposError = signal<string | null>(null);
  readonly puedeCrear = computed(() => this.permisosRuntime.puede('Clientes', 'Crear'));
  readonly puedeEditar = computed(() => this.permisosRuntime.puede('Clientes', 'Editar'));
  readonly puedeActivar = computed(() => this.permisosRuntime.puede('Clientes', 'Activar'));
  readonly puedeDesactivar = computed(() => this.permisosRuntime.puede('Clientes', 'Desactivar'));
  readonly puedeEliminar = computed(() => this.permisosRuntime.puede('Clientes', 'EliminarLogico'));
  readonly puedeVerTiposCliente = computed(() => this.permisosRuntime.puede('TiposClientes', 'Ver'));

  search = '';
  estado: EstadoClienteFiltro = 'todos';
  tipoClienteId = 0;
  sortBy: OrdenCliente = 'nombre';
  sortDirection: 'asc' | 'desc' = 'asc';
  page = 1;
  pageSize = 10;

  private clientesOrigen: Cliente[] = [];
  private tiposCatalogo: TipoCliente[] = [];
  private consulta?: Subscription;
  private consultaTipos?: Subscription;
  private readonly searchSubscription: Subscription;
  private clientesExportables: Cliente[] = [];
  private readonly navigationDefaults = {
    search: '', estado: 'todos', tipoClienteId: 0, sortBy: 'nombre', sortDirection: 'asc', page: 1, pageSize: 10
  };
  private readonly searchSubject = new Subject<string>();

  constructor(
    private clienteService: ClienteService,
    private tipoClienteService: TipoClienteService,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar,
    private alerts: AppAlertService,
    private route: ActivatedRoute,
    private navigationState: ListNavigationStateService
  ) {
    this.searchSubscription = this.searchSubject.pipe(debounceTime(250)).subscribe(() => { this.page = 1; this.aplicarVista(); });
  }

  ngOnInit(): void {
    const state = this.navigationState.restore('clientes', this.route, this.navigationDefaults);
    this.search = state.search;
    this.estado = ['todos', 'activos', 'inactivos'].includes(state.estado) ? state.estado as EstadoClienteFiltro : 'todos';
    this.tipoClienteId = Number.isFinite(Number(state.tipoClienteId)) ? Math.max(0, Math.trunc(Number(state.tipoClienteId))) : 0;
    this.sortBy = ['nombre', 'totalVentas', 'totalVendido'].includes(state.sortBy) ? state.sortBy as OrdenCliente : 'nombre';
    this.sortDirection = state.sortDirection === 'desc' ? 'desc' : 'asc';
    this.page = Math.max(1, Math.trunc(state.page));
    this.pageSize = [10, 25, 50].includes(state.pageSize) ? state.pageSize : 10;


    this.persistirEstado();
    this.cargarTiposCliente();
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.consultaTipos?.unsubscribe();
    this.searchSubscription.unsubscribe();
    this.searchSubject.complete();
  }

  cargar(): void {
    if (!this.contextoActivo()){this.limpiarResultados();this.loading.set(false);return;}
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.limpiarResultados();
    this.consulta = this.clienteService.getAll().subscribe({
      next: (res) => {
        if(!this.contextoActivo()){this.limpiarResultados();this.loading.set(false);return;}
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(c => c && Number.isSafeInteger(c.id) && c.id > 0 &&
              typeof c.nombre === 'string' && typeof c.activo === 'boolean' &&
              typeof c.tipoClienteNombre === 'string' && Number.isFinite(c.totalVentas) &&
              Number.isFinite(c.totalVendido))) {
          this.falloConsulta();
          return;
        }
        this.clientesOrigen = res.data;
        this.loading.set(false);
        this.completarTiposDesdeClientes();
        this.aplicarVista();
      },
      error: () => this.falloConsulta()
    });
  }

  private limpiarResultados(): void {
    this.clientesOrigen = [];
    this.clientesExportables = [];
    this.clientes.set([]);
    this.totalCount.set(0);
    this.resumenSegmentos.set([]);
    this.tiposCliente.set([...this.tiposCatalogo]);
  }

  private falloConsulta(): void {
    this.limpiarResultados();
    this.errorMessage.set('No se pudieron cargar los clientes.');
    this.loading.set(false);
  }

  onSearchChange(value: string): void {
    this.search = value;
    this.searchSubject.next(value);
  }

  aplicarFiltros(): void {
    this.page = 1;
    this.aplicarVista();
  }

  seleccionarSegmento(tipoClienteId: number): void {
    this.tipoClienteId = this.tipoClienteId === tipoClienteId ? 0 : tipoClienteId;
    this.page = 1;
    this.aplicarVista();
  }

  limpiarFiltros(): void {
    this.navigationState.clear('clientes');
    this.search = '';
    this.estado = 'todos';
    this.tipoClienteId = 0;
    this.sortBy = 'nombre';
    this.sortDirection = 'asc';
    this.page = 1;
    this.pageSize = 10;
    this.aplicarVista();
  }

  ordenarPor(campo: OrdenCliente): void {
    if (this.sortBy === campo) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = campo; this.sortDirection = 'asc'; }
    this.page = 1;
    this.aplicarVista();
  }

  onPageChange(event: PageEvent): void {
    if (this.loading() || this.errorMessage()) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.aplicarVista();
  }

  async exportarCsv():Promise<void> {
    if(!this.puedeExportar()||this.exportando())return;
    if (this.loading() || this.errorMessage() || this.clientesExportables.length === 0) {
      this.snackBar.open('No hay clientes para exportar con los filtros actuales.', 'Cerrar', { duration: 3000 });
      return;
    }

    const contexto=this.tenant.contextoVerificado();
    if(!contexto)return;
    const filasOriginales=this.clientesExportables, huella=JSON.stringify(filasOriginales);
    const filtros=()=>JSON.stringify([this.search,this.estado,this.tipoClienteId,this.sortBy,this.sortDirection]);
    const filtroOriginal=filtros();
    const vigente=()=>!this.destroyRef.destroyed&&this.tenant.contextoVerificado()===contexto&&this.puedeExportar()&&!this.loading()&&!this.errorMessage()&&this.clientesExportables===filasOriginales&&JSON.stringify(this.clientesExportables)===huella&&filtros()===filtroOriginal;
    this.exportando.set(true);
    try {
      const aceptado=await this.alerts.confirmar({titulo:'Confirmar exportación de clientes',mensaje:'Se descargará un archivo con datos de contacto e identificación de los clientes filtrados. Consérvalo de forma segura.',tipo:'advertencia',confirmarTexto:'Exportar CSV',cancelarTexto:'Volver'}).catch(()=>false);
      if(aceptado!==true||!vigente())return;
      // La autorización del servidor se verifica de nuevo al aceptar, no basta
      // el permiso en memoria ni la condición de administrador.
      const permiso=await firstValueFrom(this.permisosServidor.getMisPermisos(contexto.empresaId).pipe(take(1),defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)));
      if(!vigente())return;
      if(permiso?.success!==true||!Array.isArray(permiso.data?.permisos)||!permiso.data.permisos.includes('Clientes:Ver')||!permiso.data.permisos.includes('Clientes:Exportar')){
        this.snackBar.open('No se pudo verificar el permiso de exportación.', 'Cerrar', { duration: 4500 });return;
      }
    const cabeceras = ['Nombre', 'Telefono', 'Identidad/RTN', 'Correo', 'Direccion', 'Clasificacion', 'Estado', 'Ventas', 'Total vendido'];
    const filas = this.clientesExportables.map((c) => [
      c.nombre,
      c.telefono ?? '',
      c.identidadORTN ?? '',
      c.correo ?? '',
      c.direccion ?? '',
      c.tipoClienteNombre,
      c.activo ? 'Activo' : 'Inactivo',
      String(c.totalVentas),
      c.totalVendido.toFixed(2)
    ]);
    const csv = [cabeceras, ...filas]
      .map((fila) => fila.map((valor) => this.csvCell(valor)).join(','))
      .join('\r\n');

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `clientes-segmentacion-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
    } catch {
      if(!this.destroyRef.destroyed&&this.tenant.contextoVerificado()===contexto)this.snackBar.open('No se pudo verificar o completar la exportación.', 'Cerrar', { duration: 4500 });
    } finally {
      if(!this.destroyRef.destroyed)this.exportando.set(false);
    }
  }

  puedeCambiarEstado(cliente: Cliente): boolean {
    return cliente.activo ? this.puedeDesactivar() : this.puedeActivar();
  }

  async toggleActivo(c: Cliente, evento: MatSlideToggleChange): Promise<void> {
    evento.source.checked = c.activo;
    if (this.loading() || this.errorMessage() || !this.puedeCambiarEstado(c)) return;
    const accion = c.activo ? 'Desactivar' : 'Activar';
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion,
      confirmacion: { titulo: accion + ' registro', mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + c.nombre + '»?', confirmarTexto: accion },
      solicitud: () => c.activo ? this.clienteService.desactivar(c.id) : this.clienteService.activar(c.id),
      validar: datos => estadoRegistroConfirmado(datos, c.id, 'activo', !c.activo),
      alConfirmar: () => {
        this.cargar();
      },
      alFallar: () => {
        this.snackBar.open('No se pudo cambiar el estado.', 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }

  puedeDesbloquearIntentos(c:Cliente):boolean {
    return this.contextoActivo()&&c.activo&&this.puedeEditar()&&this.permisosRuntime.puede('Usuarios','RestablecerContrasena')&&
      this.clientes().some(x=>x.id===c.id&&x.activo);
  }
  async desbloquearIntentos(c:Cliente):Promise<void> {
    if(this.loading()||this.errorMessage()||this.cambiandoEstado()||!this.puedeDesbloquearIntentos(c))return;
    this.cambiandoEstado.set(true);
    try{
      const confirmado=await this.acciones.confirmar('Editar',{titulo:'Desbloquear intentos de acceso',
        mensaje:'Se limpiará únicamente un bloqueo temporal vigente de la cuenta web del cliente. No cambia su contraseña ni estado.',
        confirmarTexto:'Desbloquear intentos'});
      if(!confirmado||!this.puedeDesbloquearIntentos(c))return;
      const res=await firstValueFrom(this.clienteService.desbloquearIntentos(c.id));
      if(!this.puedeDesbloquearIntentos(c))return;
      if(res?.success!==true||typeof res.data!=='boolean')throw new Error('Resultado no confirmado');
      this.snackBar.open(res.data?'Bloqueo temporal retirado.':'No había un bloqueo temporal vigente.','Cerrar',{duration:3500});
      this.cargar();
    }catch{
      if(this.contextoActivo())this.snackBar.open('No se pudo confirmar el desbloqueo. No se reintentará automáticamente.','Cerrar',{duration:5000});
    }finally{this.cambiandoEstado.set(false);}
  }
  async eliminar(c: Cliente): Promise<void> {
    if (this.loading() || this.errorMessage() || this.cambiandoEstado()) return;
    await ejecutarMutacionListado({
      acciones: this.acciones,
      ocupado: this.cambiandoEstado,
      accion: 'EliminarLogico',
      confirmacion: {
        titulo: 'Eliminar cliente',
        mensaje: `“${c.nombre}” quedará inactivo y no estará disponible para nuevas ventas. Se conservarán sus datos y su historial.`,
        tipo: 'peligro',
        confirmarTexto: 'Eliminar',
        cancelarTexto: 'Cancelar'
      },
      solicitud: () => this.clienteService.delete(c.id),
      validar: eliminacionRegistroConfirmada,
      alConfirmar: () => {
        this.snackBar.open('Cliente inactivado. Se conservó su historial de ventas.', 'Cerrar', { duration: 3500 });
        this.cargar();
      },
      alFallar: error => {
        this.snackBar.open(mensajeErrorMutacionListado(error, 'No se pudo eliminar el cliente.'), 'Cerrar', { duration: 5000 });
        this.cargar();
      }
    });
  }

  cargarTiposCliente(): void {
    if (!this.contextoActivo() || !this.puedeVerTiposCliente() ||
        !this.permisosRuntime.puede('TiposClientes', 'Ver')) return;
    this.consultaTipos?.unsubscribe();
    this.tiposCatalogo = [];
    this.tiposError.set(null);
    this.tiposLoading.set(true);
    this.completarTiposDesdeClientes();
    this.consultaTipos = this.tipoClienteService.getAll().subscribe({
      next: (res) => {
        if (!this.contextoActivo()) return;
        if (res?.success !== true || !Array.isArray(res.data) ||
            !res.data.every(t => t && Number.isSafeInteger(t.id) && t.id > 0 &&
              typeof t.nombre === 'string' && typeof t.activo === 'boolean')) {
          this.falloTipos();
          return;
        }
        this.tiposCatalogo = res.data;
        this.tiposLoading.set(false);
        this.completarTiposDesdeClientes();
      },
      error: () => { if(this.contextoActivo()) this.falloTipos(); }
    });
  }

  private falloTipos(): void {
    this.tiposCatalogo = [];
    this.tiposLoading.set(false);
    this.tiposError.set('No se pudo consultar el catálogo de clasificaciones. Solo se muestran las clasificaciones presentes en los clientes consultados.');
    this.completarTiposDesdeClientes();
  }

  private completarTiposDesdeClientes(): void {
    const existentes = new Map(this.tiposCatalogo.map((tipo) => [tipo.id, tipo]));
    for (const cliente of this.clientesOrigen) {
      if (existentes.has(cliente.tipoClienteId)) continue;
      existentes.set(cliente.tipoClienteId, {
        id: cliente.tipoClienteId,
        codigo: '',
        esSistema: false,
        nombre: cliente.tipoClienteNombre,
        nombreNormalizado: cliente.tipoClienteNombre.toUpperCase(),
        colorHex: cliente.tipoClienteColorHex,
        activo: true,
        orden: 9999,
        esPredeterminado: false,
        totalClientesAsignados: 0
      });
    }
    this.tiposCliente.set([...existentes.values()].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')));
    this.recalcularResumenSegmentos();
  }

  private aplicarVista(): void {
    if(!this.contextoActivo()){this.limpiarResultados();return;}
    if (this.loading() || this.errorMessage()) { this.persistirEstado(); return; }
    let data = this.filtrarBase(true);
    const direction = this.sortDirection === 'asc' ? 1 : -1;
    data = [...data].sort((a, b) => {
      if (this.sortBy === 'totalVentas') return (a.totalVentas - b.totalVentas) * direction;
      if (this.sortBy === 'totalVendido') return (a.totalVendido - b.totalVendido) * direction;
      return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }) * direction;
    });

    this.clientesExportables = data;
    this.totalCount.set(data.length);
    const maxPage = Math.max(1, Math.ceil(data.length / this.pageSize));
    this.page = Math.min(Math.max(1, this.page), maxPage);
    const start = (this.page - 1) * this.pageSize;
    this.clientes.set(data.slice(start, start + this.pageSize));
    this.recalcularResumenSegmentos();
    this.persistirEstado();
  }

  private filtrarBase(incluirTipo: boolean): Cliente[] {
    const term = this.search.trim().toLowerCase();
    return this.clientesOrigen.filter((cliente) => {
      const coincideEstado = this.estado === 'todos'
        || (this.estado === 'activos' && cliente.activo)
        || (this.estado === 'inactivos' && !cliente.activo);
      if (!coincideEstado) return false;
      if (incluirTipo && this.tipoClienteId > 0 && cliente.tipoClienteId !== this.tipoClienteId) return false;
      if (!term) return true;
      return [cliente.nombre, cliente.telefono, cliente.identidadORTN, cliente.correo, cliente.tipoClienteNombre]
        .some((value) => value?.toLowerCase().includes(term));
    });
  }

  private recalcularResumenSegmentos(): void {
    if (this.loading() || this.errorMessage()) { this.resumenSegmentos.set([]); return; }
    const base = this.filtrarBase(false);
    const resumen = this.tiposCliente().map((tipo) => {
      const clientesTipo = base.filter((cliente) => cliente.tipoClienteId === tipo.id);
      return {
        id: tipo.id,
        nombre: tipo.nombre,
        colorHex: tipo.colorHex,
        activo: tipo.activo,
        totalClientes: clientesTipo.length,
        clientesActivos: clientesTipo.filter((cliente) => cliente.activo).length,
        totalVentas: clientesTipo.reduce((total, cliente) => total + cliente.totalVentas, 0),
        totalVendido: clientesTipo.reduce((total, cliente) => total + cliente.totalVendido, 0)
      };
    });
    this.resumenSegmentos.set(resumen);
  }

  private csvCell(value:string):string{
    // Comillas CSV no impiden que una hoja interprete una fórmula. El prefijo
    // de texto neutraliza incluso espacios y controles antes del operador.
    const seguro=/^[\t\r\n]|^[\s\u0000-\u001f\u007f]*[=+\-@]/u.test(value)?"'"+value:value;
    return '"'+seguro.replace(/"/g,'""')+'"';
  }

  private persistirEstado(): void {
    this.navigationState.persist('clientes', this.route, {
      search: this.search,
      estado: this.estado,
      tipoClienteId: this.tipoClienteId,
      sortBy: this.sortBy,
      sortDirection: this.sortDirection,
      page: this.page,
      pageSize: this.pageSize
    }, this.navigationDefaults);
  }
}
