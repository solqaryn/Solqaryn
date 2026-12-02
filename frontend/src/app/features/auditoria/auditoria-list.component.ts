import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { Subscription } from 'rxjs';
import { FeedbackStateComponent } from '../../shared/feedback-state/feedback-state.component';
import { AuditoriaService } from '../../services/auditoria.service';
import { RegistroAuditoria } from '../../core/models/auditoria.model';
import { ReportesAdministrativosComponent } from '../reportes-administrativos/reportes-administrativos.component';

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-auditoria-list',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatFormFieldModule, MatSelectModule, MatInputModule,
    MatIconModule, MatButtonModule, MatPaginatorModule, FeedbackStateComponent,
    ReportesAdministrativosComponent
  ],
  templateUrl: './auditoria-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './auditoria-list.component.scss'
})
export class AuditoriaListComponent implements OnInit, OnDestroy {
  readonly registros = signal<RegistroAuditoria[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  private consulta?: Subscription;
  readonly totalCount = signal(0);
  readonly expandidoId = signal<number | null>(null);

  page = 1;
  pageSize = 25;
  filtroModulo = '';
  filtroAccion = '';
  filtroResultado = '';
  filtroTexto = '';
  filtroDesde = '';
  filtroHasta = '';
  private filtroTimer?: ReturnType<typeof setTimeout>;

  readonly modulos = [
    'Dashboard', 'Productos', 'Categorias', 'Compras', 'Ventas', 'Facturacion', 'Finanzas',
    'Inventario', 'MovimientosInventario', 'Proveedores', 'Clientes', 'Usuarios', 'Roles',
    'Permisos', 'Auditoria', 'ReportesAdministrativos', 'Configuracion', 'Descuentos', 'Impuestos',
    'Colores', 'Tallas', 'Marcas', 'Modelos', 'CargasMasivas', 'TiposClientes', 'InsumosAdministrativos',
    'MetodosPago', 'Sucursales', 'Almacenes', 'UbicacionesAlmacen', 'Caja', 'ConfiguracionPlataforma'
  ];
  readonly acciones = [
    'Ver', 'Crear', 'Editar', 'Actualizar', 'Activar', 'Desactivar', 'EliminarLogico',
    'EliminarPermanente', 'Confirmar', 'Anular', 'Aprobar', 'Rechazar', 'Exportar', 'Imprimir',
    'Administrar', 'AsignarRol', 'RestablecerContrasena', 'CambiarEstado', 'ConsultarHistorial',
    'Aplicar', 'Duplicar', 'Compartir', 'Eliminar', 'AjustarStock', 'RegistrarConsumo',
    'ExonerarEnvio', 'Importar', 'Cerrar', 'Reabrir'
  ];

  constructor(private auditoriaService: AuditoriaService) {}

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.consulta?.unsubscribe();
  }

  cargar(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.consulta?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.registros.set([]);
    this.totalCount.set(0);
    this.expandidoId.set(null);
    if (this.filtroDesde && this.filtroHasta && this.filtroDesde > this.filtroHasta) {
      this.errorMessage.set('La fecha inicial no puede ser posterior a la fecha final.');
      this.loading.set(false);
      return;
    }
    this.consulta = this.auditoriaService.getFiltered({
      page: this.page,
      pageSize: this.pageSize,
      modulo: this.filtroModulo || undefined,
      accion: this.filtroAccion || undefined,
      resultado: this.filtroResultado || undefined,
      texto: this.filtroTexto || undefined,
      desde: this.filtroDesde || undefined,
      hasta: this.filtroHasta ? this.filtroHasta + 'T23:59:59.999999Z' : undefined
    }).subscribe({
      next: (res) => {
        if (res?.success !== true || !Array.isArray(res.data?.items) ||
            !Number.isInteger(res.data.totalCount) || res.data.totalCount < 0 ||
            !Number.isInteger(res.data.page) || res.data.page < 1 ||
            !Number.isInteger(res.data.pageSize) || res.data.pageSize < 1 ||
            !Number.isInteger(res.data.totalPages) || res.data.totalPages < 0 ||
            !res.data.items.every(r => r && Number.isSafeInteger(r.id) && r.id > 0 &&
              typeof r.fecha === 'string' && typeof r.nombreUsuario === 'string' &&
              typeof r.modulo === 'string' && typeof r.accion === 'string' &&
              typeof r.descripcion === 'string' && typeof r.resultado === 'string')) {
          this.falloConsulta();
          return;
        }
        this.registros.set(res.data.items);
        this.totalCount.set(res.data.totalCount);
        this.loading.set(false);
      },
      error: () => this.falloConsulta()
    });
  }

  private falloConsulta(): void {
    this.registros.set([]);
    this.totalCount.set(0);
    this.expandidoId.set(null);
    this.errorMessage.set('No se pudieron consultar los registros de auditoría.');
    this.loading.set(false);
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
    if (this.registros().some(r => r.id === id)) this.expandidoId.set(this.expandidoId() === id ? null : id);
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
