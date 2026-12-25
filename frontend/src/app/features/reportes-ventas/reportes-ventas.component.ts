import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { forkJoin, map } from 'rxjs';
import { crearConsultaReporte, paginaReporteValida, idReporteValido } from '../reportes-inventario/consulta-reporte';
import { filtroVentasValido, resumenVentasValido, filaVentasValida } from '../reportes-inventario/validacion-reporte-comercial';
import { PagedResult } from '../../core/models/api-response.model';
import {
  ReporteVentasDetalleDto,
  ReporteVentasFiltroDto,
  ReporteVentasResumenDto,
} from '../../core/models/reporte-ventas.models';
import { ReporteVentasService } from '../../core/services/reporte-ventas.service';
import { ReporteVentasDetalleComponent } from './detalle/reporte-ventas-detalle.component';
import { ReporteVentasFiltrosComponent } from './filtros/reporte-ventas-filtros.component';
import { ReporteVentasResumenComponent } from './resumen/reporte-ventas-resumen.component';

type DatosReporteVentas = {
  resumen: ReporteVentasResumenDto | null;
  detalle: PagedResult<ReporteVentasDetalleDto> | null;
};

@Component({
  selector: 'app-reportes-ventas',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, MatTooltipModule,
    ReporteVentasFiltrosComponent,
    ReporteVentasResumenComponent,
    ReporteVentasDetalleComponent
],
  templateUrl: './reportes-ventas.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './reportes-ventas.component.scss',
})
export class ReportesVentasComponent implements OnInit {
  private readonly reporteVentasService = inject(ReporteVentasService);

  filtro: ReporteVentasFiltroDto = {
    page: 1,
    pageSize: 20,
    sortBy: 'Fecha',
    sortDirection: 'desc',
  };
  readonly consulta = crearConsultaReporte<DatosReporteVentas>('Ventas', 'Ver');
  private filtroError = '';
  get contextoVigente(): boolean { return this.consulta.vigente(); }
  get resumen(): ReporteVentasResumenDto | null {
    return this.contextoVigente ? this.consulta.data()?.resumen ?? null : null;
  }
  get detalle(): PagedResult<ReporteVentasDetalleDto> | null {
    return this.contextoVigente ? this.consulta.data()?.detalle ?? null : null;
  }
  get cargando(): boolean { return this.contextoVigente && this.consulta.loading(); }
  get error(): string {
    return !this.contextoVigente ? 'El contexto o permiso del reporte ya no está vigente.' :
      this.filtroError || this.consulta.error();
  }
  ngOnInit(): void { this.cargarReporte(); }
  aplicarFiltros(filtro: ReporteVentasFiltroDto): void {
    this.filtro = { ...filtro, page: 1 };
    this.cargarReporte();
  }
  cambiarPagina(page: number): void {
    const actual = this.detalle;
    if (this.cargando || !actual || !idReporteValido(page) ||
        page > Math.max(1, actual.totalPages, actual.page - 1) || page === actual.page) return;
    this.filtro = { ...this.filtro, page };
    this.cargarReporte();
  }
  cargarReporte(): void {
    this.filtroError = '';
    const f = { ...this.filtro };
    if (!filtroVentasValido(f)) {
      this.consulta.limpiar();
      this.filtroError = 'Revisa el rango de fechas, los identificadores y la página.';
      return;
    }
    this.consulta.consultar(() => forkJoin({
      resumen: this.reporteVentasService.getResumen(f),
      detalle: this.reporteVentasService.getDetalle(f),
    }).pipe(map(({ resumen, detalle }) => ({
      success: resumen?.success === true && detalle?.success === true,
      data: { resumen: resumen?.data ?? null, detalle: detalle?.data ?? null },
      message: '', errors: [],
    }))), r => resumenVentasValido(r.resumen) &&
      paginaReporteValida(r.detalle, f.page, f.pageSize, fila => filaVentasValida(fila, f)),
      'No fue posible cargar el reporte de ventas.');
  }
}
