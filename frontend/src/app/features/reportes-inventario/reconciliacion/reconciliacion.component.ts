import {FechaRegionalPipe, MonedaRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearConsultaReporte, idReporteValido, idReporteOpcional, numeroReporteValido, fechaReporteValida, paginaReporteValida } from '../consulta-reporte';
import type { PagedResult } from '../../../core/models/api-response.model';
import type { ReporteReconciliacionFiltro } from '../../../core/services/reporte-inventario-reconciliacion.service';
import{CommonModule}from'@angular/common';import{Component, OnInit, inject, ChangeDetectionStrategy}from'@angular/core';import{FormBuilder,ReactiveFormsModule,Validators}from'@angular/forms';import{MatButtonModule}from'@angular/material/button';import{MatProgressSpinnerModule}from'@angular/material/progress-spinner';import{PermisosRuntimeService}from'../../../core/auth/permisos-runtime.service';import{OrigenReconciliacionInventario,ReporteInventarioReconciliacionService,ReporteReconciliacionDto}from'../../../core/services/reporte-inventario-reconciliacion.service';
@Component({selector:'app-reporte-reconciliacion',standalone:true,imports:[FechaRegionalPipe, MonedaRegionalPipe, MatIconModule, MatTooltipModule, CommonModule,ReactiveFormsModule,MatButtonModule,MatProgressSpinnerModule],template:`<section class="report-page" aria-labelledby="recon-title"><header><h2 id="recon-title">Reconciliación de inventario</h2><p>Revisa el historial de conteos, transferencias y ajustes. Los importes se muestran según tus permisos.</p></header>@if(!consulta.vigente()){<div class="state error" role="alert">El contexto o permiso del reporte ya no está vigente.</div>}@else{<form class="filters" [formGroup]="form" (ngSubmit)="buscar(true)"><label>Origen<select formControlName="origen"><option [ngValue]="null">Todos</option><option [ngValue]="1">Conteo</option><option [ngValue]="2">Transferencia</option><option [ngValue]="3">Ajuste</option></select></label><label>Producto ID<input type="number" min="1" formControlName="productoId"></label><label>Variante ID<input type="number" min="1" formControlName="productoVarianteId"></label><label>SKU<input type="text" maxlength="100" formControlName="sku"></label><label>Almacén ID<input type="number" min="1" formControlName="almacenId"></label><label>Desde<input type="date" formControlName="desde"></label><label>Hasta<input type="date" formControlName="hasta"></label><button mat-icon-button type="submit" [disabled]="loading||form.invalid||rangoInvalido" aria-label="Consultar" title="Consultar" matTooltip="Consultar"><mat-icon aria-hidden="true">search</mat-icon></button></form>@if(filtroError){<p role="alert" class="error">{{filtroError}}</p>}@if(rangoInvalido){<p class="error" role="alert">Desde no puede ser posterior a Hasta.</p>}@if(loading){<div class="state"><mat-spinner diameter="30"></mat-spinner>Consultando reconciliación…</div>}@else if(error){<div class="state error" role="alert">{{error}}<button mat-icon-button type="button" (click)="buscar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>}@else if(rows.length===0){<div class="state" role="status">Sin resultados.</div>}@else{<div class="table-wrap" role="region" aria-label="Resultados del reporte" tabindex="0"><table><thead><tr><th>Fecha</th><th>Origen</th><th>Documento</th><th>Producto</th><th>SKU</th><th>Esperada</th><th>Observada</th><th>Diferencia</th><th>Usuario</th><th>Correlación</th>@if(puedeVerFinanzas()){<th>Costo unit.</th><th>Impacto</th>}</tr></thead><tbody>@for(row of rows;track $index){<tr><td>{{row.fecha| fechaRegional:'short'}}</td><td>{{origenLabel(row.origen)}}</td><td>{{row.numeroDocumento}}</td><td>{{row.productoNombre}}</td><td>{{row.sku||'—'}}</td><td>{{row.cantidadEsperada}}</td><td>{{row.cantidadObservada}}</td><td>{{row.diferenciaNormalizada}}</td><td>{{row.usuarioNombre||'—'}}</td><td><code>{{row.correlationId||'—'}}</code></td>@if(puedeVerFinanzas()){<td>{{row.costoUnitario===null?'—':(row.costoUnitario| monedaRegional)}}</td><td>{{row.impactoCosto===null?'—':(row.impactoCosto| monedaRegional)}}</td>}</tr>}</tbody></table></div>}@if(!loading&&!error&&!filtroError&&(totalPages>1||page>1)){<div class="pager"><button mat-icon-button type="button" (click)="pagina(-1)" [disabled]="page<=1" aria-label="Anterior" title="Anterior" matTooltip="Anterior"><mat-icon aria-hidden="true">chevron_left</mat-icon></button><span>Página {{page}} de {{totalPages||1}}</span><button mat-stroked-button type="button" (click)="pagina(1)" [disabled]="page>=totalPages">Siguiente</button></div>}}</section>`,changeDetection: ChangeDetectionStrategy.Eager,
styles:[`.report-page{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:1rem}.report-page header h2,.report-page header p{margin:0}.filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.65rem;align-items:end}.filters label{display:grid;min-width:0;gap:.25rem}.filters input,.filters select,.filters button{min-width:0;max-width:100%;min-height:2.5rem}.table-wrap{min-width:0;max-width:100%;overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:.55rem;border-bottom:1px solid var(--border-color,#ddd);text-align:left;white-space:nowrap}.state{padding:1rem;display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;overflow-wrap:anywhere}.error{color:#b91c1c}.pager{display:flex;flex-wrap:wrap;gap:.75rem;justify-content:flex-end;align-items:center}`]})
export class ReconciliacionComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(ReporteInventarioReconciliacionService);
  readonly consulta = crearConsultaReporte<PagedResult<ReporteReconciliacionDto>>('Inventario','Ver');
  readonly form = this.fb.group({origen:[null as OrigenReconciliacionInventario|null],productoId:[null as number|null,Validators.min(1)],
    productoVarianteId:[null as number|null,Validators.min(1)],sku:[''],almacenId:[null as number|null,Validators.min(1)],
    desde:[''],hasta:['']});
  page=1; pageSize=20; filtroError='';
  private firma='';
  get rows(): ReporteReconciliacionDto[] { return this.consulta.vigente()?this.consulta.data()?.items??[]:[]; }
  get totalPages(): number { return this.consulta.vigente()?this.consulta.data()?.totalPages??0:0; }
  get loading(): boolean { return this.consulta.loading(); }
  get error(): string { return this.consulta.error(); }
  ngOnInit(): void { this.buscar(true); }
  private readonly permisos = inject(PermisosRuntimeService);
  puedeVerFinanzas(): boolean { return this.consulta.vigente() && this.permisos.puede('Finanzas','Ver'); }
  get rangoInvalido(): boolean { const v=this.form.getRawValue(); return !!v.desde && !!v.hasta && v.desde>v.hasta; }
  origenLabel(v: OrigenReconciliacionInventario): string { return v===1?'Conteo':v===2?'Transferencia':'Ajuste'; }
  buscar(reset=false): void {
    if(!this.consulta.vigente()){this.consulta.limpiar();return;}
    const v=this.form.getRawValue();
    this.filtroError='';
    if(this.form.invalid || this.rangoInvalido || ![v.productoId,v.productoVarianteId,v.almacenId].every(idReporteOpcional) || (v.origen!==null&&![1,2,3].includes(v.origen)) || (v.sku?.length??0)>100){
      this.consulta.limpiar();
      this.filtroError='Revisa los filtros y sus límites antes de consultar.';
      return;
    }
    const firma=JSON.stringify(v);
    if(reset||firma!==this.firma)this.page=1;
    this.firma=firma;
    const q: ReporteReconciliacionFiltro={page:this.page,pageSize:this.pageSize,sortBy:'Fecha',sortDirection:'desc',
      ...(v.origen?{origen:v.origen}:{}),...(v.productoId?{productoId:v.productoId}:{}),...(v.productoVarianteId?{productoVarianteId:v.productoVarianteId}:{}),
      ...(v.sku?.trim()?{sku:v.sku.trim()}:{}),...(v.almacenId?{almacenId:v.almacenId}:{}),...(v.desde?{desde:v.desde}:{}),...(v.hasta?{hasta:v.hasta}:{})};
    this.consulta.consultar(()=>this.service.get(q), p=>paginaReporteValida(p,q.page,q.pageSize,
      r=>idReporteValido(r.documentoId) && idReporteValido(r.productoId) && idReporteOpcional(r.productoVarianteId) &&
        idReporteOpcional(r.almacenId) && idReporteOpcional(r.ubicacionAlmacenId) && [1,2,3].includes(r.origen) &&
        typeof r.productoNombre==='string' && typeof r.numeroDocumento==='string' && fechaReporteValida(r.fecha) &&
        [r.cantidadEsperada,r.cantidadObservada,r.diferenciaNormalizada].every(numeroReporteValido) &&
        [r.costoUnitario,r.impactoCosto].every(x=>x===null||numeroReporteValido(x)) &&
        (this.puedeVerFinanzas()||(r.costoUnitario===null&&r.impactoCosto===null)) &&
        (!q.origen||r.origen===q.origen) && (!q.productoId||r.productoId===q.productoId) &&
        (!q.productoVarianteId||r.productoVarianteId===q.productoVarianteId) && (!q.almacenId||r.almacenId===q.almacenId)), 'No se pudo consultar la reconciliación.');
  }
  pagina(delta:number): void {
    if(this.loading||!this.consulta.vigente()||![-1,1].includes(delta))return;
    const n=this.page+delta;
    if(n<1||(delta>0&&n>this.totalPages))return;
    this.page=n;this.buscar();
  }
}
