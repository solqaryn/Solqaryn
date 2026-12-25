import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { PageEvent } from '@angular/material/paginator';
import { PagedResult } from '../../core/models/api-response.model';
import { crearConsultaReporte, paginaReporteValida, idReporteValido } from '../reportes-inventario/consulta-reporte';
import { filtroComprasValido, filaComprasValida } from '../reportes-inventario/validacion-reporte-comercial';
import { ReporteComprasDetalleDto, ReporteComprasFiltroDto } from '../../core/models/reporte-compras.models';
import { ReporteComprasService } from '../../core/services/reporte-compras.service';
import { PurchaseReportDisclosureComponent, PurchaseReportState } from './disclosure/purchase-report-disclosure.component';
import { EstadoSelectorComponent } from './estados/estado-selector.component';
import { ReporteComprasFiltrosComponent } from './filtros/reporte-compras-filtros.component';
import { ReportesComprasTablaComponent } from './tabla/reportes-compras-tabla.component';

@Component({
  selector: 'app-reportes-compras',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, MatTooltipModule, ReactiveFormsModule, ReporteComprasFiltrosComponent, EstadoSelectorComponent, PurchaseReportDisclosureComponent, ReportesComprasTablaComponent],
  templateUrl: './reportes-compras.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./reportes-compras.component.scss'],
})
export class ReportesComprasComponent implements OnInit {
  private readonly reporteService = inject(ReporteComprasService);

  readonly estadoOrden = new FormControl<any>(null);
  readonly estadoFactura = new FormControl<any>(null);
  readonly estadoRecepcion = new FormControl<any>(null);
  readonly estadoDevolucion = new FormControl<any>(null);

  filtro: ReporteComprasFiltroDto = { page: 1, pageSize: 50 };
  readonly consulta = crearConsultaReporte<PagedResult<ReporteComprasDetalleDto>>('Compras', 'Ver');
  private filtroError = '';
  get contextoVigente(): boolean { return this.consulta.vigente(); }
  get result(): PagedResult<ReporteComprasDetalleDto> | null {
    return this.contextoVigente ? this.consulta.data() : null;
  }
  get errorMessage(): string {
    return !this.contextoVigente ? 'El contexto o permiso del reporte ya no está vigente.' :
      this.filtroError || this.consulta.error();
  }
  get state(): PurchaseReportState {
    if (this.errorMessage) return 'error';
    if (this.consulta.loading()) return 'loading';
    return this.result?.items.length ? 'loaded' : 'empty';
  }

  ngOnInit(): void {
    this.cargar();
  }

  aplicarFiltros(filtro: ReporteComprasFiltroDto): void {
    this.filtro = { ...filtro, ...this.estadosSeleccionados(), page: 1 };
    this.cargar();
  }

  aplicarEstados(): void {
    this.filtro = { ...this.filtro, ...this.estadosSeleccionados(), page: 1 };
    this.cargar();
  }

  cambiarPagina(event: PageEvent): void {
    if (!this.result || this.state === 'loading' || !idReporteValido(event.pageIndex + 1) ||
        !idReporteValido(event.pageSize)) return;
    const page = event.pageSize === this.filtro.pageSize ? event.pageIndex + 1 : 1;
    this.filtro = { ...this.filtro, page, pageSize: event.pageSize };
    this.cargar();
  }

  private estadosSeleccionados(): Partial<ReporteComprasFiltroDto> {
    return {
      estadoOrden: this.estadoOrden.value ?? undefined,
      estadoFactura: this.estadoFactura.value ?? undefined,
      estadoRecepcion: this.estadoRecepcion.value ?? undefined,
      estadoDevolucion: this.estadoDevolucion.value ?? undefined,
    };
  }

  cargar(): void {
    this.filtroError = '';
    const f = { ...this.filtro };
    if (!filtroComprasValido(f)) {
      this.consulta.limpiar();
      this.filtroError = 'Revisa el rango de fechas, los identificadores y la página.';
      return;
    }
    this.consulta.consultar(() => this.reporteService.getDetalle(f),
      r => paginaReporteValida(r, f.page, f.pageSize, fila => filaComprasValida(fila, f),
        fila => fila.ordenCompraDetalleId),
      'No fue posible cargar el reporte de compras.');
  }
}
