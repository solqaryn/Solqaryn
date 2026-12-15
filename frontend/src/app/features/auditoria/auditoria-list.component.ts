import { Component, OnDestroy, OnInit, signal, computed, effect, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuditoriaService } from '../../services/auditoria.service';
import { RegistroAuditoria } from '../../core/models/auditoria.model';
import { ReportesAdministrativosComponent } from '../reportes-administrativos/reportes-administrativos.component';

@Component({
  selector: 'app-auditoria-list',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatFormFieldModule, MatSelectModule, MatInputModule,
    MatIconModule, MatButtonModule, MatPaginatorModule, MatProgressSpinnerModule,
    ReportesAdministrativosComponent
  ],
  templateUrl: './auditoria-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './auditoria-list.component.scss'
})
export class AuditoriaListComponent implements OnInit, OnDestroy {
  readonly registros = signal<RegistroAuditoria[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private readonly contextoCarga = signal<TenantContextoVerificado | null>(null);
  readonly contextoVigente = computed(() => {
    const contexto = this.contextoCarga();
    return contexto !== null && this.tenantContext.contextoVerificado() === contexto &&
      this.tenantContext.contextoParaPermisos() === contexto;
  });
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
    'Colores', 'Tallas', 'Marcas', 'Modelos', 'CargasMasivas'
  ];
  readonly acciones = [
    'Ver', 'Crear', 'Editar', 'Actualizar', 'Activar', 'Desactivar', 'EliminarLogico',
    'EliminarPermanente', 'Confirmar', 'Anular', 'Aprobar', 'Rechazar', 'Exportar', 'Imprimir',
    'Administrar', 'AsignarRol', 'RestablecerContrasena', 'CambiarEstado', 'ConsultarHistorial',
    'Aplicar', 'Duplicar', 'Compartir'
  ];

  constructor(private auditoriaService: AuditoriaService, private tenantContext: TenantContextService) {
    effect(() => {
      if (this.contextoCarga() && !this.contextoVigente()) {
        this.consulta?.unsubscribe();
        this.contextoCarga.set(null);
        this.limpiarResultados();
        this.loading.set(false);
        this.error.set('La sesión de empresa cambió. Verifica tus permisos y vuelve a consultar.');
      }
    });
  }

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.consulta?.unsubscribe();
    this.limpiarResultados();
  }

  private limpiarResultados(): void {
    this.registros.set([]);
    this.totalCount.set(0);
    this.expandidoId.set(null);
  }

  private mensajeError(error: unknown): string {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    switch (status) {
      case 401: return 'La sesión expiró. Inicia sesión nuevamente.';
      case 403: return 'No tienes permiso para consultar esta bitácora.';
      case 404: return 'La consulta de auditoría no está disponible. Intenta nuevamente.';
      case 429: return 'Hay demasiadas consultas. Espera un momento antes de reintentar.';
      default: return 'No se pudo consultar la bitácora. Intenta nuevamente.';
    }
  }

  cargar(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.consulta?.unsubscribe();
    this.limpiarResultados();
    this.error.set(null);
    const contexto = this.tenantContext.contextoParaPermisos();
    this.contextoCarga.set(contexto);
    if (!contexto) {
      this.loading.set(false);
      this.error.set('Verifica tu sesión de empresa antes de consultar la bitácora.');
      return;
    }
    this.loading.set(true);
    this.consulta = this.auditoriaService.getFiltered({
      page: this.page,
      pageSize: this.pageSize,
      modulo: this.filtroModulo || undefined,
      accion: this.filtroAccion || undefined,
      resultado: this.filtroResultado || undefined,
      texto: this.filtroTexto || undefined,
      desde: this.filtroDesde || undefined,
      hasta: this.filtroHasta || undefined
    }).subscribe({
      next: (res) => {
        if (this.tenantContext.contextoParaPermisos() !== contexto) {
          this.contextoCarga.set(null);
          this.limpiarResultados();
          this.error.set('La sesión de empresa cambió. Verifica tus permisos y vuelve a consultar.');
        } else if (res?.success !== true || !Array.isArray(res.data?.items) ||
          !Number.isSafeInteger(res.data.totalCount) || res.data.totalCount < 0) {
          this.error.set(this.mensajeError(null));
        } else {
          this.registros.set(res.data.items);
          this.totalCount.set(res.data.totalCount);
        }
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.limpiarResultados();
        this.error.set(this.mensajeError(error));
        this.loading.set(false);
      }
    });
  }

  aplicarFiltros(): void {
    this.page = 1;
    this.cargar();
  }

  programarFiltro(): void {
    if (this.filtroTimer) clearTimeout(this.filtroTimer);
    this.filtroTimer = setTimeout(() => this.aplicarFiltros(), 300);
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }

  toggleDetalle(id: number): void {
    this.expandidoId.set(this.expandidoId() === id ? null : id);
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
