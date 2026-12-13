
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
interface ReporteDisponible {
  ruta: string;
  etiqueta: string;
  modulo: string;
  accion: string;
  soloAdministrador?: boolean;
}

const REPORTES: readonly ReporteDisponible[] = [
  { ruta: 'financieros', etiqueta: 'Estados financieros', modulo: 'Finanzas', accion: 'Ver' },
  { ruta: 'administrativos', etiqueta: 'Reportes administrativos', modulo: 'ReportesAdministrativos', accion: 'Ver', soloAdministrador: true },
  { ruta: 'inventario/valorizacion', etiqueta: 'Valorización', modulo: 'Inventario', accion: 'Ver' },
  { ruta: 'inventario/kardex', etiqueta: 'Kardex', modulo: 'MovimientosInventario', accion: 'ConsultarHistorial' },
  { ruta: 'inventario/stock-health', etiqueta: 'Salud de inventario', modulo: 'Inventario', accion: 'Ver' },
  { ruta: 'inventario/reconciliacion', etiqueta: 'Reconciliación', modulo: 'Inventario', accion: 'Ver' },
  { ruta: 'ventas', etiqueta: 'Reportes de ventas', modulo: 'Ventas', accion: 'Ver' },
  { ruta: 'compras', etiqueta: 'Reportes de compras', modulo: 'Compras', accion: 'Ver' },
  { ruta: 'rentabilidad', etiqueta: 'Rentabilidad', modulo: 'Ventas', accion: 'Ver' }
];

@Component({selector:'app-centro-reportes',standalone:true,imports: [RouterLink, RouterLinkActive, RouterOutlet],templateUrl:'./centro-reportes.component.html',changeDetection: ChangeDetectionStrategy.Eager,
styleUrl:'./centro-reportes.component.scss'})
export class CentroReportesComponent implements OnInit {
  readonly permisosRuntime = inject(PermisosRuntimeService);

  ngOnInit(): void {
    // Esta ruta sólo usa authGuard. Rehidratar aquí evita que un reload completo
    // evalúe el menú con el set vacío, sin convertir el estado local en autoridad.
    this.permisosRuntime.cargar().subscribe();
  }

  reportesDisponibles(): readonly ReporteDisponible[] {
    // Match permisoGuard's full nested path, not a homonymous root route.
    // Read live tenant context on every evaluation; never cache a grant.
    return REPORTES.filter(reporte =>
      (!reporte.soloAdministrador || this.permisosRuntime.esAdministrador()) &&
      this.permisosRuntime.puede(reporte.modulo, reporte.accion) &&
      this.permisosRuntime.rutaHabilitada('centro-reportes/' + reporte.ruta));
  }
}
