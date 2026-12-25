import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { ReporteVentasFiltroDto } from '../../core/models/reporte-ventas.models';
import { RentabilidadAgrupacion, ReporteRentabilidadDto } from '../../core/models/reporte-rentabilidad.models';
import { ReporteRentabilidadService } from '../../core/services/reporte-rentabilidad.service';
import { crearConsultaReporte } from '../reportes-inventario/consulta-reporte';
import { filtroVentasValido, rentabilidadValida } from '../reportes-inventario/validacion-reporte-comercial';
import { RentabilidadAgrupacionComponent } from './agrupacion/rentabilidad-agrupacion.component';
import { RentabilidadDisclosureComponent } from './disclosure/rentabilidad-disclosure.component';
import { RentabilidadFiltrosComponent } from './filtros/rentabilidad-filtros.component';
import { RentabilidadResultadosTablaComponent } from './tabla/rentabilidad-resultados-tabla/rentabilidad-resultados-tabla.component';

@Component({
  selector: 'app-rentabilidad',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, MatTooltipModule,
    RentabilidadAgrupacionComponent,
    RentabilidadDisclosureComponent,
    RentabilidadFiltrosComponent,
    RentabilidadResultadosTablaComponent
],
  templateUrl: './rentabilidad.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './rentabilidad.component.scss',
})
export class RentabilidadComponent implements OnInit {
  private readonly reporteRentabilidadService = inject(ReporteRentabilidadService);

  agrupacion: RentabilidadAgrupacion = 'vendedor';
  filtro: ReporteVentasFiltroDto = { page: 1, pageSize: 20 };
  readonly consulta = crearConsultaReporte<ReporteRentabilidadDto[]>('Ventas', 'Ver');
  private filtroError = '';
  get contextoVigente(): boolean { return this.consulta.vigente(); }
  get resultados(): readonly ReporteRentabilidadDto[] {
    return this.contextoVigente ? this.consulta.data() ?? [] : [];
  }
  get cargando(): boolean { return this.contextoVigente && this.consulta.loading(); }
  get error(): string {
    return !this.contextoVigente ? 'El contexto o permiso del reporte ya no está vigente.' :
      this.filtroError || this.consulta.error();
  }

  ngOnInit(): void {
    this.cargar();
  }

  aplicarFiltros(filtro: ReporteVentasFiltroDto): void {
    this.filtro = { ...filtro, page: 1 };
    this.cargar();
  }

  cambiarAgrupacion(agrupacion: RentabilidadAgrupacion): void {
    if (this.agrupacion === agrupacion || !['vendedor', 'cliente', 'producto', 'categoria'].includes(agrupacion)) return;
    this.agrupacion = agrupacion;
    this.filtro = { ...this.filtro, page: 1 };
    this.cargar();
  }

  cargar(): void {
    this.filtroError = '';
    const f = { ...this.filtro };
    const agrupacion = this.agrupacion;
    if (!filtroVentasValido(f)) {
      this.consulta.limpiar();
      this.filtroError = 'Revisa el rango de fechas, los identificadores y la página.';
      return;
    }
    this.consulta.consultar(() => this.reporteRentabilidadService.obtener(agrupacion, f),
      rentabilidadValida, 'No fue posible cargar el reporte de rentabilidad.');
  }
}
