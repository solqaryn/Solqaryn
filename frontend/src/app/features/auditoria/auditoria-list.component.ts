import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { Component, OnDestroy, OnInit, computed, inject, signal, input, Injector, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { Subscription, map } from 'rxjs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../core/auth/auth.service';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { AuditoriaFiltro, AuditoriaService } from '../../services/auditoria.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import { RegistroAuditoria } from '../../core/models/auditoria.model';
import { ReportesAdministrativosComponent } from '../reportes-administrativos/reportes-administrativos.component';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-auditoria-list',
  standalone: true,
  imports: [FechaRegionalPipe,
    CommonModule, FormsModule, MatFormFieldModule, MatSelectModule, MatInputModule,
    MatIconModule, MatButtonModule, MatTooltipModule, MatPaginatorModule, FeedbackStateComponent,
    ReportesAdministrativosComponent
  ],
  templateUrl: './auditoria-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './auditoria-list.component.scss'
})
export class AuditoriaListComponent implements OnInit, OnDestroy {
  readonly plataforma = input(false);
  private readonly injector = inject(Injector);
  private auth?: AuthService;
  private generacionInicial?: number;
  private readonly tenant = inject(TenantContextService);
  private readonly modulosGlobales = signal<string[]>([]);
  private readonly accionesGlobales = signal<string[]>([]);
  private readonly resultadosGlobales = signal<string[]>([]);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private contextoVigente(): boolean {
    if (this.plataforma()) {
      return !!this.auth && this.auth.isAuthenticated() && this.auth.generacionSesion() === this.generacionInicial &&
        this.auth.puedePlataforma('AuditoriaPlataforma', 'Ver');
    }
    return !!this.contextoInicial?.esAdministrador && this.tenant.contextoVerificado() === this.contextoInicial;
  }
  private readonly _registros = signal<RegistroAuditoria[]>([]);
  readonly registros = computed(() => this.contextoVigente() ? this._registros() : []);
  private readonly _loading = signal(true);
  readonly loading = computed(() => this.contextoVigente() && this._loading());
  private readonly _errorMessage = signal<string | null>(null);
  readonly errorMessage = computed(() => this.contextoVigente() ? this._errorMessage() : 'El contexto de auditoría cambió. Vuelve a abrir la sección.');
  private consulta?: Subscription;
  private readonly _totalCount = signal(0);
  readonly totalCount = computed(() => this.contextoVigente() ? this._totalCount() : 0);
  private readonly _expandidoId = signal<number | null>(null);
  readonly expandidoId = computed(() => this.contextoVigente() ? this._expandidoId() : null);

  page = 1;
  pageSize = 25;
  filtroModulo = '';
  filtroAccion = '';
  filtroResultado = '';
  filtroTexto = '';
  filtroDesde = '';
  filtroHasta = '';
  private filtroTimer?: ReturnType<typeof setTimeout>;

  private readonly modulosEmpresa = [
    'Dashboard', 'Productos', 'Categorias', 'Compras', 'Ventas', 'Facturacion', 'Finanzas',
    'Inventario', 'MovimientosInventario', 'Proveedores', 'Clientes', 'Usuarios', 'Roles',
    'Permisos', 'Auditoria', 'ReportesAdministrativos', 'Configuracion', 'Descuentos', 'Impuestos',
    'Colores', 'Tallas', 'Marcas', 'Modelos', 'CargasMasivas', 'TiposClientes', 'InsumosAdministrativos',
    'MetodosPago', 'Sucursales', 'Almacenes', 'UbicacionesAlmacen', 'Caja', 'ConfiguracionPlataforma'
  ];
  private readonly accionesEmpresa = [
    'Ver', 'Crear', 'Editar', 'Actualizar', 'Activar', 'Desactivar', 'EliminarLogico',
    'EliminarPermanente', 'Confirmar', 'Anular', 'Aprobar', 'Rechazar', 'Exportar', 'Imprimir',
    'Administrar', 'AsignarRol', 'RestablecerContrasena', 'CambiarEstado', 'ConsultarHistorial',
    'Aplicar', 'Duplicar', 'Compartir', 'Eliminar', 'AjustarStock', 'RegistrarConsumo',
    'ExonerarEnvio', 'Importar', 'Cerrar', 'Reabrir'
  ];

  get modulos(): string[] { return this.plataforma() ? (this.contextoVigente() ? this.modulosGlobales() : []) : this.modulosEmpresa; }
  get acciones(): string[] { return this.plataforma() ? (this.contextoVigente() ? this.accionesGlobales() : []) : this.accionesEmpresa; }
  get resultados(): string[] { return this.plataforma() ? (this.contextoVigente() ? this.resultadosGlobales() : []) : ['Exito','Rechazado','Error','Denegado']; }

  constructor(private auditoriaService: AuditoriaService) {}

  ngOnInit(): void {
    if (this.plataforma()) {
      this.auth = this.injector.get(AuthService);
      this.generacionInicial = this.auth.generacionSesion();
    }
    this.cargar();
  }

  ngOnDestroy(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.consulta?.unsubscribe();
    if (!this.contextoVigente()) { this.falloConsulta(); return; }
    this._loading.set(true);
    this._errorMessage.set(null);
    this._registros.set([]);
    this._totalCount.set(0);
    this._expandidoId.set(null);
    if (this.filtroDesde && this.filtroHasta && this.filtroDesde > this.filtroHasta) {
      this._errorMessage.set('La fecha inicial no puede ser posterior a la fecha final.');
      this._loading.set(false);
      return;
    }
    const pagina = this.page, tamano = this.pageSize;
    const filtro: AuditoriaFiltro = {
      page: pagina,
      pageSize: tamano,
      modulo: this.filtroModulo || undefined,
      accion: this.filtroAccion || undefined,
      resultado: this.filtroResultado || undefined,
      texto: this.filtroTexto || undefined,
      desde: this.filtroDesde || undefined,
      hasta: this.filtroHasta ? this.filtroHasta + 'T23:59:59.999999Z' : undefined
    };
    // La presentación es compartida, pero el ámbito de la consulta es excluyente.
    // La API global sólo ofrece un resumen autorizado de las últimas cien acciones.
    const consulta = this.plataforma() ? this.auditoriaService.getPlataforma().pipe(map(res => {
      const datos = res?.data;
      if (res?.success !== true || !Array.isArray(datos) || datos.length > 100 ||
          new Set(datos.map(r => r?.id)).size !== datos.length ||
          !datos.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
            typeof r.fecha === 'string' && Number.isFinite(Date.parse(r.fecha)) &&
            typeof r.nombreUsuario === 'string' && typeof r.modulo === 'string' &&
            typeof r.accion === 'string' && typeof r.resultado === 'string' &&
            (r.empresaId === null || (Number.isSafeInteger(r.empresaId) && r.empresaId > 0)))) {
        throw new Error('Resumen global inválido');
      }
      if (!this.contextoVigente()) throw new Error('Ámbito global revocado');
      const opciones = (valores: string[]) => Array.from(new Set(valores)).sort((a,b) => a.localeCompare(b,'es'));
      this.modulosGlobales.set(opciones(datos.map(r=>r.modulo)));
      this.accionesGlobales.set(opciones(datos.map(r=>r.accion)));
      this.resultadosGlobales.set(opciones(datos.map(r=>r.resultado)));
      const texto=(filtro.texto??'').trim().toLocaleLowerCase('es');
      const desde=filtro.desde ? Date.parse(filtro.desde) : -Infinity;
      const hasta=filtro.hasta ? Date.parse(filtro.hasta) : Infinity;
      const filtrados=datos.filter(r => (!filtro.modulo || r.modulo===filtro.modulo) &&
        (!filtro.accion || r.accion===filtro.accion) && (!filtro.resultado || r.resultado===filtro.resultado) &&
        (!texto || r.nombreUsuario.toLocaleLowerCase('es').includes(texto)) &&
        Date.parse(r.fecha)>=desde && Date.parse(r.fecha)<=hasta)
        .sort((a,b)=>Date.parse(b.fecha)-Date.parse(a.fecha)||b.id-a.id);
      const items: RegistroAuditoria[]=filtrados.slice((pagina-1)*tamano,pagina*tamano).map(r=>({
        id:r.id,fecha:r.fecha,nombreUsuario:r.nombreUsuario,modulo:r.modulo,accion:r.accion,
        resultado:r.resultado as RegistroAuditoria['resultado'],
        descripcion:r.empresaId===null?'Administración de plataforma':'Acción de plataforma en ámbito empresarial'
      }));
      return {...res,data:{items,page:pagina,pageSize:tamano,totalCount:filtrados.length,totalPages:Math.ceil(filtrados.length/tamano)}};
    })) : this.auditoriaService.getFiltered(filtro);
    this.consulta = consulta.subscribe({
      next: (res) => {
        if (!this.contextoVigente()) { this.falloConsulta(); return; }
        if (res?.success !== true || !paginaCoherente(res.data, pagina, tamano) ||
            !res.data.items.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.fecha === 'string' && Number.isFinite(Date.parse(r.fecha)) && typeof r.nombreUsuario === 'string' &&
              typeof r.modulo === 'string' && typeof r.accion === 'string' &&
              typeof r.descripcion === 'string' && typeof r.resultado === 'string')) {
          this.falloConsulta();
          return;
        }
        this._registros.set(res.data.items);
        this._totalCount.set(res.data.totalCount);
        this._loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this._registros.set([]);
    this._totalCount.set(0);
    this._expandidoId.set(null);
    this.modulosGlobales.set([]);
    this.accionesGlobales.set([]);
    this.resultadosGlobales.set([]);
    this._errorMessage.set('No se pudieron consultar los registros de auditoría.');
    this._loading.set(false);
  }

  aplicarFiltros(): void {
    this.page = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    this.filtroModulo = this.filtroAccion = this.filtroResultado = this.filtroTexto = this.filtroDesde = this.filtroHasta = '';
    this.aplicarFiltros();
  }

  esResultadoAdverso(resultado: string): boolean {
    return resultado === 'Error' || resultado === 'Rechazado' || resultado === 'Denegado';
  }

  programarFiltro(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.filtroTimer = setTimeout(() => this.aplicarFiltros(), 300);
  }

  onPageChange(event: PageEvent): void {
    if (this.loading() || this.errorMessage()) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }

  toggleDetalle(id: number): void {
    if (this.registros().some(r => r.id === id)) this._expandidoId.set(this.expandidoId() === id ? null : id);
  }

  formatearJson(json: string | null | undefined): string {
    if (!json) return '—';
    try {
      return JSON.stringify(JSON.parse(json), null, 2);
    } catch {
      return json;
    }
  }
}
