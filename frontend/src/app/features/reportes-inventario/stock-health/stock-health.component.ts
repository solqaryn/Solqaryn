import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearConsultaReporte, idReporteValido, idReporteOpcional, numeroReporteValido, fechaReporteValida, paginaReporteValida } from '../consulta-reporte';
import type { PagedResult } from '../../../core/models/api-response.model';
import type { ReporteStockHealthFiltro } from '../../../core/services/reporte-inventario-stock-health.service';
import{CommonModule}from'@angular/common';import{Component, OnInit, inject, ChangeDetectionStrategy}from'@angular/core';import{FormBuilder,ReactiveFormsModule,Validators}from'@angular/forms';import{MatButtonModule}from'@angular/material/button';import{MatProgressSpinnerModule}from'@angular/material/progress-spinner';import{ReporteInventarioStockHealthService,ReporteStockHealthDto,TipoReporteStockHealth}from'../../../core/services/reporte-inventario-stock-health.service';
@Component({selector:'app-reporte-stock-health',standalone:true,imports:[FechaRegionalPipe, NumeroRegionalPipe, MatIconModule, MatTooltipModule, CommonModule,ReactiveFormsModule,MatButtonModule,MatProgressSpinnerModule],template:`<section class="report-page" aria-labelledby="stock-health-title"><header><h2 id="stock-health-title">Salud de inventario</h2><p>Consulta existencias bajas, productos agotados o sin movimiento, antigüedad y rotación de inventario.</p></header>@if(!consulta.vigente()){<div class="state error" role="alert">El contexto o permiso del reporte ya no está vigente.</div>}@else{<form class="filters" [formGroup]="form" (ngSubmit)="buscar(true)"><label>Vista<select formControlName="tipoReporte"><option [ngValue]="1">Stock bajo</option><option [ngValue]="2">Agotado</option><option [ngValue]="3">Sin movimiento</option><option [ngValue]="4">Antigüedad</option><option [ngValue]="5">Rotación</option></select></label><label>Días<input type="number" min="1" max="366" formControlName="dias"></label><label>Producto ID<input type="number" min="1" formControlName="productoId"></label><label>Variante ID<input type="number" min="1" formControlName="productoVarianteId"></label><label>Almacén ID<input type="number" min="1" formControlName="almacenId"></label><button mat-icon-button type="submit" [disabled]="loading||form.invalid" aria-label="Consultar" title="Consultar" matTooltip="Consultar"><mat-icon aria-hidden="true">search</mat-icon></button></form>@if(filtroError){<p role="alert" class="error">{{filtroError}}</p>}@if(loading){<div class="state"><mat-spinner diameter="30"></mat-spinner>Consultando salud de inventario…</div>}@else if(error){<div class="state error" role="alert">{{error}}<button mat-icon-button type="button" (click)="buscar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>}@else if(rows.length===0){<div class="state" role="status">Sin resultados.</div>}@else{<div class="table-wrap" role="region" aria-label="Resultados del reporte" tabindex="0"><table><thead><tr><th>Producto</th><th>SKU</th><th>Almacén</th><th>Disponible</th><th>Mínimo</th><th>Estado</th><th>Último movimiento</th><th>Días sin movimiento</th><th>Salidas</th><th>Rotación</th></tr></thead><tbody>@for(row of rows;track row.productoVarianteId+'-'+row.almacenId+'-'+row.ubicacionAlmacenId){<tr><td>{{row.productoNombre}}</td><td>{{row.sku||'—'}}</td><td>{{row.almacenNombre}}</td><td>{{row.stockDisponible}}</td><td>{{row.stockMinimo}}</td><td>{{row.agotado?'Agotado':(row.stockBajo?'Stock bajo':'Normal')}}</td><td>{{row.ultimoMovimientoUtc?(row.ultimoMovimientoUtc| fechaRegional:'short'):'—'}}</td><td>{{row.diasSinMovimiento}}</td><td>{{row.unidadesSalidaPeriodo}}</td><td>{{row.rotacionPeriodo| numeroRegional:'1.2-2'}}</td></tr>}</tbody></table></div>}@if(!loading&&!error&&!filtroError&&(totalPages>1||page>1)){<div class="pager"><button mat-icon-button type="button" (click)="pagina(-1)" [disabled]="page<=1" aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button><span>Página {{page}} de {{totalPages||1}}</span><button mat-stroked-button type="button" (click)="pagina(1)" [disabled]="page>=totalPages">Siguiente</button></div>}}</section>`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.report-page{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1rem}.report-page header h2,.report-page header p{margin:0}.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.65rem;align-items:end}.filters label{display:grid;min-width:0;gap:.25rem}.filters input,.filters select,.filters button{min-width:0;max-width:100%;min-height:2.5rem}.table-wrap{min-width:0;max-width:100%;overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:.55rem;border-bottom:1px solid var(--border-color,#ddd);text-align:left;white-space:nowrap}.state{padding:1rem;display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;overflow-wrap:anywhere}.error{color:#b91c1c}.pager{display:flex;flex-wrap:wrap;gap:.75rem;justify-content:flex-end;align-items:center}`]})
export class StockHealthComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(ReporteInventarioStockHealthService);
  readonly consulta = crearConsultaReporte<PagedResult<ReporteStockHealthDto>>('Inventario','Ver');
  readonly form = this.fb.group({tipoReporte:[1 as TipoReporteStockHealth,Validators.required],
    dias:[30,[Validators.required,Validators.min(1),Validators.max(366)]],
    productoId:[null as number|null,Validators.min(1)],productoVarianteId:[null as number|null,Validators.min(1)],
    almacenId:[null as number|null,Validators.min(1)]});
  page=1; pageSize=20; filtroError='';
  private firma='';
  get rows(): ReporteStockHealthDto[] { return this.consulta.vigente()?this.consulta.data()?.items??[]:[]; }
  get totalPages(): number { return this.consulta.vigente()?this.consulta.data()?.totalPages??0:0; }
  get loading(): boolean { return this.consulta.loading(); }
  get error(): string { return this.consulta.error(); }
  ngOnInit(): void { this.buscar(true); }
  buscar(reset=false): void {
    if(!this.consulta.vigente()){this.consulta.limpiar();return;}
    const v=this.form.getRawValue();
    this.filtroError='';
    if(this.form.invalid || ![v.productoId,v.productoVarianteId,v.almacenId].every(idReporteOpcional) || ![1,2,3,4,5].includes(v.tipoReporte??0) || !Number.isSafeInteger(v.dias) || (v.dias??0)<1 || (v.dias??0)>366){
      this.consulta.limpiar();
      this.filtroError='Revisa los filtros y sus límites antes de consultar.';
      return;
    }
    const firma=JSON.stringify(v);
    if(reset||firma!==this.firma)this.page=1;
    this.firma=firma;
    const q: ReporteStockHealthFiltro={page:this.page,pageSize:this.pageSize,sortBy:'Fecha',sortDirection:'desc',
      tipoReporte:v.tipoReporte!,dias:v.dias!,...(v.productoId?{productoId:v.productoId}:{}),
      ...(v.productoVarianteId?{productoVarianteId:v.productoVarianteId}:{}),...(v.almacenId?{almacenId:v.almacenId}:{})};
    this.consulta.consultar(()=>this.service.get(q), p=>paginaReporteValida(p,q.page,q.pageSize,
      r=>idReporteValido(r.productoId) && idReporteValido(r.productoVarianteId) && idReporteValido(r.almacenId) &&
        idReporteOpcional(r.ubicacionAlmacenId) && typeof r.productoNombre==='string' && typeof r.almacenNombre==='string' &&
        [r.stockDisponible,r.stockMinimo,r.diasSinMovimiento,r.unidadesSalidaPeriodo,r.rotacionPeriodo].every(numeroReporteValido) &&
        typeof r.stockBajo==='boolean' && typeof r.agotado==='boolean' && (r.ultimoMovimientoUtc==null||fechaReporteValida(r.ultimoMovimientoUtc)) &&
        (!q.productoId||r.productoId===q.productoId) && (!q.productoVarianteId||r.productoVarianteId===q.productoVarianteId) &&
        (!q.almacenId||r.almacenId===q.almacenId), r=>[r.productoVarianteId,r.almacenId,r.ubicacionAlmacenId??0].join(':')), 'No se pudo consultar la salud de inventario.');
  }
  pagina(delta:number): void {
    if(this.loading||!this.consulta.vigente()||![-1,1].includes(delta))return;
    const n=this.page+delta;
    if(n<1||(delta>0&&n>this.totalPages))return;
    this.page=n;this.buscar();
  }
}
