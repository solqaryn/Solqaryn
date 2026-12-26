import {FechaRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearConsultaReporte, idReporteValido, idReporteOpcional, numeroReporteValido, fechaReporteValida, paginaReporteValida } from '../consulta-reporte';
import type { PagedResult } from '../../../core/models/api-response.model';
import type { ReporteKardexFiltro } from '../../../core/services/reporte-inventario-kardex.service';
import { CommonModule } from '@angular/common';import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';import { FormBuilder,ReactiveFormsModule,Validators } from '@angular/forms';import { MatButtonModule } from '@angular/material/button';import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';import { MovimientoInventarioReporteDto,ReporteInventarioKardexService } from '../../../core/services/reporte-inventario-kardex.service';
@Component({selector:'app-reporte-inventario-kardex',standalone:true,imports:[FechaRegionalPipe, MatIconModule, MatTooltipModule, CommonModule,ReactiveFormsModule,MatButtonModule,MatProgressSpinnerModule],template:`<section class="report-page" aria-labelledby="kardex-title"><header><h2 id="kardex-title">Kardex de inventario</h2><p>Consulta los movimientos de inventario por producto, almacén y período.</p></header>@if(!consulta.vigente()){<div class="state error" role="alert">El contexto o permiso del reporte ya no está vigente.</div>}@else{<form class="filters" [formGroup]="form" (ngSubmit)="buscar(true)"><label>Producto ID<input type="number" min="1" formControlName="productoId"></label><label>Variante ID<input type="number" min="1" formControlName="productoVarianteId"></label><label>Almacén ID<input type="number" min="1" formControlName="almacenId"></label><label>Ubicación ID<input type="number" min="1" formControlName="ubicacionAlmacenId"></label><label>Desde<input type="date" formControlName="desde"></label><label>Hasta<input type="date" formControlName="hasta"></label><label>Tipo<input type="text" maxlength="50" formControlName="tipo"></label><label>Causa<input type="text" maxlength="80" formControlName="causa"></label><button mat-icon-button type="submit" [disabled]="loading||form.invalid||rangoInvalido" aria-label="Consultar" title="Consultar" matTooltip="Consultar"><mat-icon aria-hidden="true">search</mat-icon></button></form>@if(filtroError){<p role="alert" class="error">{{filtroError}}</p>}@if(rangoInvalido){<p role="alert" class="error">Desde no puede ser posterior a Hasta.</p>}@if(loading){<div class="state"><mat-spinner diameter="30"></mat-spinner>Consultando Kardex…</div>}@else if(error){<div class="state error" role="alert">{{error}}<button mat-icon-button type="button" (click)="buscar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>}@else if(rows.length===0){<div class="state" role="status">No hay movimientos para los filtros actuales.</div>}@else{<div class="table-wrap" role="region" aria-label="Resultados del reporte" tabindex="0"><table><thead><tr><th>Fecha</th><th>Producto</th><th>SKU</th><th>Tipo</th><th>Causa</th><th>Cantidad</th><th>Stock</th><th>Origen</th><th>Correlación</th></tr></thead><tbody>@for(row of rows;track row.id){<tr><td>{{row.fecha| fechaRegional:'short'}}</td><td>{{row.productoNombre}}</td><td>{{row.productoSku||'—'}}</td><td>{{row.tipo}}</td><td>{{row.causa}}</td><td>{{row.cantidad}}</td><td>{{row.stockAnterior}} → {{row.stockNuevo}}</td><td>{{row.origenTipo||row.referenciaTipo}} {{row.origenId||row.referenciaId}}</td><td><code>{{row.correlationId}}</code></td></tr>}</tbody></table></div>}@if(!loading&&!error&&!filtroError&&(totalPages>1||page>1)){<div class="pager"><button mat-icon-button type="button" (click)="pagina(-1)" [disabled]="page<=1" aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button><span>Página {{page}} de {{totalPages||1}}</span><button mat-stroked-button type="button" (click)="pagina(1)" [disabled]="page>=totalPages">Siguiente</button></div>}}</section>`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.report-page{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1rem}.report-page header h2,.report-page header p{margin:0}.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.65rem;align-items:end}.filters label{display:grid;min-width:0;gap:.25rem}.filters input,.filters button{min-width:0;max-width:100%;min-height:2.5rem}.table-wrap{min-width:0;max-width:100%;overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:.55rem;border-bottom:1px solid var(--border-color,#ddd);text-align:left;white-space:nowrap}.state{padding:1rem;display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;overflow-wrap:anywhere}.error{color:#b91c1c}.pager{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;justify-content:flex-end}`]})
export class KardexComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(ReporteInventarioKardexService);
  readonly consulta = crearConsultaReporte<PagedResult<MovimientoInventarioReporteDto>>('MovimientosInventario','ConsultarHistorial');
  readonly form = this.fb.group({productoId:[null as number|null,Validators.min(1)],
    productoVarianteId:[null as number|null,Validators.min(1)],almacenId:[null as number|null,Validators.min(1)],
    ubicacionAlmacenId:[null as number|null,Validators.min(1)],desde:[''],hasta:[''],tipo:[''],causa:['']});
  page=1; pageSize=20; filtroError='';
  private firma='';
  get rows(): MovimientoInventarioReporteDto[] { return this.consulta.vigente()?this.consulta.data()?.items??[]:[]; }
  get totalPages(): number { return this.consulta.vigente()?this.consulta.data()?.totalPages??0:0; }
  get loading(): boolean { return this.consulta.loading(); }
  get error(): string { return this.consulta.error(); }
  ngOnInit(): void { this.buscar(true); }
  get rangoInvalido(): boolean { const v=this.form.getRawValue(); return !!v.desde && !!v.hasta && v.desde>v.hasta; }
  buscar(reset=false): void {
    if(!this.consulta.vigente()){this.consulta.limpiar();return;}
    const v=this.form.getRawValue();
    this.filtroError='';
    if(this.form.invalid || this.rangoInvalido || ![v.productoId,v.productoVarianteId,v.almacenId,v.ubicacionAlmacenId].every(idReporteOpcional) || (v.tipo?.length??0)>50 || (v.causa?.length??0)>80){
      this.consulta.limpiar();
      this.filtroError='Revisa los filtros y sus límites antes de consultar.';
      return;
    }
    const firma=JSON.stringify(v);
    if(reset||firma!==this.firma)this.page=1;
    this.firma=firma;
    const q: ReporteKardexFiltro={page:this.page,pageSize:this.pageSize,sortBy:'Fecha',sortDirection:'desc',
      ...(v.productoId?{productoId:v.productoId}:{}),...(v.productoVarianteId?{productoVarianteId:v.productoVarianteId}:{}),
      ...(v.almacenId?{almacenId:v.almacenId}:{}),...(v.ubicacionAlmacenId?{ubicacionAlmacenId:v.ubicacionAlmacenId}:{}),
      ...(v.desde?{desde:v.desde}:{}),...(v.hasta?{hasta:v.hasta}:{}),...(v.tipo?.trim()?{tipo:v.tipo.trim()}:{}),
      ...(v.causa?.trim()?{causa:v.causa.trim()}:{})};
    this.consulta.consultar(()=>this.service.get(q), p=>paginaReporteValida(p,q.page,q.pageSize,
      r=>idReporteValido(r.id) && idReporteValido(r.productoId) && idReporteOpcional(r.productoVarianteId) &&
        idReporteOpcional(r.almacenId) && idReporteOpcional(r.ubicacionAlmacenId) && typeof r.productoNombre==='string' &&
        fechaReporteValida(r.fecha) && [r.cantidad,r.stockAnterior,r.stockNuevo].every(numeroReporteValido) &&
        (!q.productoId||r.productoId===q.productoId) && (!q.productoVarianteId||r.productoVarianteId===q.productoVarianteId) &&
        (!q.almacenId||r.almacenId===q.almacenId) && (!q.ubicacionAlmacenId||r.ubicacionAlmacenId===q.ubicacionAlmacenId), r=>r.id), 'No se pudo consultar el Kardex.');
  }
  pagina(delta:number): void {
    if(this.loading||!this.consulta.vigente()||![-1,1].includes(delta))return;
    const n=this.page+delta;
    if(n<1||(delta>0&&n>this.totalPages))return;
    this.page=n;this.buscar();
  }
}
