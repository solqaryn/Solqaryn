import {MonedaRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearConsultaReporte, numeroReporteValido } from '../consulta-reporte';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { ReporteInventarioValorizacionResumenDto, ReporteInventarioValorizacionService } from '../../../core/services/reporte-inventario-valorizacion.service';

@Component({
  selector: 'app-reporte-inventario-valorizacion', standalone: true,
  imports: [MonedaRegionalPipe, MatIconModule, MatTooltipModule, CommonModule, MatButtonModule, MatCardModule, MatProgressSpinnerModule],
  template: `<section class="report-page" aria-labelledby="valorizacion-title"><header><h2 id="valorizacion-title">Valorización de inventario</h2><p>Consulta el valor de las existencias y los importes disponibles para tus permisos.</p></header>@if (!consulta.vigente()) { <div class="state error" role="alert">El contexto o permiso del reporte ya no está vigente.</div> } @else if (loading) { <div class="state" role="status"><mat-spinner diameter="32"></mat-spinner><span>Cargando valorización…</span></div> } @else if (error) { <div class="state error" role="alert"><span>{{ error }}</span><button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div> } @else if (!puedeVerFinanzas() || censurado) { <div class="state" role="status">El reporte está disponible, pero los importes financieros están ocultos por permisos.</div> } @else if (resumen) { <div class="cards"><mat-card><mat-card-header><mat-card-title>Costo total</mat-card-title></mat-card-header><mat-card-content>{{ resumen.valorInventarioCosto | monedaRegional }}</mat-card-content></mat-card><mat-card><mat-card-header><mat-card-title>Mercadería</mat-card-title></mat-card-header><mat-card-content>{{ resumen.valorInventarioCostoMercaderia | monedaRegional }}</mat-card-content></mat-card><mat-card><mat-card-header><mat-card-title>Insumos administrativos</mat-card-title></mat-card-header><mat-card-content>{{ resumen.valorInventarioCostoInsumosAdministrativos | monedaRegional }}</mat-card-content></mat-card><mat-card><mat-card-header><mat-card-title>Venta potencial</mat-card-title></mat-card-header><mat-card-content>{{ resumen.valorPotencialVentaMercaderia | monedaRegional }}</mat-card-content></mat-card></div> }</section>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.report-page{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1rem}.report-page header h2,.report-page header p{margin:0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:1rem}.state{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem;padding:1rem;border:1px solid var(--border-color,#d1d5db);border-radius:.65rem}.error{border-color:#b91c1c}`]
})
export class ValorizacionComponent implements OnInit {
  private readonly service = inject(ReporteInventarioValorizacionService);
  private readonly permisos = inject(PermisosRuntimeService);
  readonly consulta = crearConsultaReporte<ReporteInventarioValorizacionResumenDto>('Inventario','Ver');
  get resumen(): ReporteInventarioValorizacionResumenDto | null {
    return this.consulta.vigente()&&this.puedeVerFinanzas()?this.consulta.data():null;
  }
  get loading(): boolean { return this.consulta.loading(); }
  get error(): string { return this.consulta.error(); }
  get censurado(): boolean {
    const r=this.consulta.data();
    return !!r&&r.valorInventarioCosto===null&&r.valorInventarioCostoMercaderia===null&&
      r.valorInventarioCostoInsumosAdministrativos===null&&r.valorPotencialVentaMercaderia===null;
  }
  ngOnInit(): void { this.cargar(); }
  puedeVerFinanzas(): boolean { return this.consulta.vigente()&&this.permisos.puede('Finanzas','Ver'); }
  cargar(): void {
    this.consulta.consultar(()=>this.service.getResumen(),r=>{
      const valores=[r.valorInventarioCosto,r.valorInventarioCostoMercaderia,
        r.valorInventarioCostoInsumosAdministrativos,r.valorPotencialVentaMercaderia];
      return valores.every(x=>x===null) || (this.puedeVerFinanzas()&&valores.every(numeroReporteValido));
    },'No se pudo cargar la valorización.');
  }
}
