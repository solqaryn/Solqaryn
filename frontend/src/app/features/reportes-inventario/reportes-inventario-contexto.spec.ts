import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ReporteInventarioKardexService } from '../../core/services/reporte-inventario-kardex.service';
import { ReporteInventarioStockHealthService } from '../../core/services/reporte-inventario-stock-health.service';
import { ReporteInventarioReconciliacionService } from '../../core/services/reporte-inventario-reconciliacion.service';
import { ReporteInventarioValorizacionService } from '../../core/services/reporte-inventario-valorizacion.service';
import { KardexComponent } from './kardex/kardex.component';
import { StockHealthComponent } from './stock-health/stock-health.component';
import { ReconciliacionComponent } from './reconciliacion/reconciliacion.component';
import { ValorizacionComponent } from './valorizacion/valorizacion.component';
import { paginaReporteValida } from './consulta-reporte';

describe('QA lote 39: cuatro reportes de inventario',()=>{
  const inicial:TenantContextoVerificado={usuarioId:1,empresaId:7,rolId:1,rolNombre:'Operador',esAdministrador:false};
  const contexto=signal<TenantContextoVerificado|null>(inicial);
  const permisos={puede:vi.fn((_m:string,_a:string)=>true)};
  const service={get:vi.fn(),getResumen:vi.fn()};
  const ok=<T>(data:T)=>({success:true,data,message:'',errors:[]});
  const page=(items:unknown[],numero=1,tamano=20,total=items.length)=>ok({
    items,page:numero,pageSize:tamano,totalCount:total,totalPages:Math.ceil(total/tamano)});
  const kardex={id:1,productoId:2,productoVarianteId:3,almacenId:4,ubicacionAlmacenId:null,
    productoNombre:'Producto QA',fecha:'2026-12-14T10:00:00Z',cantidad:2,stockAnterior:1,stockNuevo:3};
  const stock={productoId:2,productoVarianteId:3,almacenId:4,ubicacionAlmacenId:null,productoNombre:'Producto QA',
    almacenNombre:'Almacén QA',stockDisponible:3,stockMinimo:5,diasSinMovimiento:2,unidadesSalidaPeriodo:1,
    rotacionPeriodo:0.3,stockBajo:true,agotado:false,ultimoMovimientoUtc:null};
  const recon={documentoId:1,productoId:2,productoVarianteId:3,almacenId:4,ubicacionAlmacenId:null,
    origen:1,productoNombre:'Producto QA',numeroDocumento:'Q1',fecha:kardex.fecha,cantidadEsperada:4,
    cantidadObservada:3,diferenciaNormalizada:-1,costoUnitario:null,impactoCosto:null};
  const valor={valorInventarioCosto:10,valorInventarioCostoMercaderia:8,
    valorInventarioCostoInsumosAdministrativos:2,valorPotencialVentaMercaderia:15};
  beforeEach(()=>{
    vi.resetAllMocks();contexto.set(inicial);permisos.puede.mockReturnValue(true);
    service.get.mockReturnValue(of(page([])));service.getResumen.mockReturnValue(of(ok(valor)));
    TestBed.configureTestingModule({providers:[FormBuilder,
      {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
      {provide:PermisosRuntimeService,useValue:permisos},
      {provide:ReporteInventarioKardexService,useValue:service},
      {provide:ReporteInventarioStockHealthService,useValue:service},
      {provide:ReporteInventarioReconciliacionService,useValue:service},
      {provide:ReporteInventarioValorizacionService,useValue:service}
    ]});
  });
  it('muestra Antigüedad y conserva el filtro de servidor 4',()=>{
    const fixture=TestBed.createComponent(StockHealthComponent);
    fixture.detectChanges();
    const host:HTMLElement=fixture.nativeElement;
    const select=host.querySelector<HTMLSelectElement>('select[formcontrolname="tipoReporte"]');
    expect(select).not.toBeNull();
    const opcion=[...select!.options].find(x=>x.textContent?.trim()==='Antigüedad');
    expect(opcion).toBeDefined();
    select!.value=opcion!.value;
    select!.dispatchEvent(new Event('change'));
    fixture.componentInstance.buscar(true);
    expect(fixture.componentInstance.form.controls.tipoReporte.value).toBe(4);
    expect(service.get).toHaveBeenLastCalledWith(expect.objectContaining({tipoReporte:4}));
  });
  it('conserva permiso específico de Kardex sin exigir Inventario.Ver',()=>{
    permisos.puede.mockImplementation((m,a)=>m==='MovimientosInventario'&&a==='ConsultarHistorial');
    service.get.mockReturnValue(of(page([kardex])));
    const c=TestBed.runInInjectionContext(()=>new KardexComponent());
    c.buscar(true);expect(c.rows).toEqual([kardex]);expect(c.error).toBe('');
  });
  it('rechaza ID fraccionario y no conserva resultados del filtro anterior',()=>{
    service.get.mockReturnValue(of(page([kardex])));
    const c=TestBed.runInInjectionContext(()=>new KardexComponent());c.buscar(true);
    c.form.controls.productoId.setValue(1.5);c.buscar(true);
    expect(c.rows).toEqual([]);expect(c.filtroError).toBeTruthy();expect(service.get).toHaveBeenCalledTimes(1);
  });
  it('cancela respuestas tardías y reinicia página al cambiar filtro',()=>{
    const pending=new Subject<unknown>();service.get.mockReturnValueOnce(pending);
    const c=TestBed.runInInjectionContext(()=>new StockHealthComponent());c.buscar(true);
    c.form.controls.productoId.setValue(2);service.get.mockReturnValueOnce(of(page([stock])));
    c.buscar(true);pending.next(page([{...stock,productoId:9}]));pending.complete();
    expect(c.rows).toEqual([stock]);expect(c.loading).toBe(false);
  });
  it('rechaza filas de otra selección, duplicados de Kardex y página incoherente',()=>{
    const c=TestBed.runInInjectionContext(()=>new KardexComponent());
    c.form.controls.productoId.setValue(2);
    for(const response of [page([{...kardex,productoId:9}]),page([kardex,kardex]),page([kardex],2)]){
      service.get.mockReturnValueOnce(of(response));c.buscar(true);
      expect(c.rows).toEqual([]);expect(c.error).toBeTruthy();
    }
  });
  it('no confunde error de contrato con vacío y permite reintento',()=>{
    const c=TestBed.runInInjectionContext(()=>new StockHealthComponent());
    for(const response of [EMPTY,of({success:false,data:null}),throwError(()=>new Error('red'))]){
      service.get.mockReturnValueOnce(response);c.buscar(true);
      expect(c.error).toBeTruthy();expect(c.loading).toBe(false);
    }
    service.get.mockReturnValue(of(page([stock])));c.buscar();
    expect(c.rows).toEqual([stock]);expect(c.error).toBe('');
  });
  it('reconciliación admite detalles repetidos de un documento sin clave artificial',()=>{
    service.get.mockReturnValue(of(page([recon,{...recon,ubicacionAlmacenId:9}])));
    const c=TestBed.runInInjectionContext(()=>new ReconciliacionComponent());c.buscar(true);
    expect(c.rows).toHaveLength(2);expect(c.error).toBe('');
  });
  it('rechaza importes no censurados sin Finanzas.Ver y acepta respuesta censurada',()=>{
    permisos.puede.mockImplementation((m,a)=>m==='Inventario'&&a==='Ver');
    const c=TestBed.runInInjectionContext(()=>new ReconciliacionComponent());
    service.get.mockReturnValueOnce(of(page([{...recon,costoUnitario:10,impactoCosto:2}])));c.buscar(true);
    expect(c.rows).toEqual([]);expect(c.error).toBeTruthy();
    service.get.mockReturnValueOnce(of(page([recon])));c.buscar(true);
    expect(c.rows).toEqual([recon]);expect(c.puedeVerFinanzas()).toBe(false);
  });
  it('descarta respuestas tras cambio de empresa y no vuelve a consultar',()=>{
    const pending=new Subject<unknown>();service.get.mockReturnValueOnce(pending);
    const c=TestBed.runInInjectionContext(()=>new KardexComponent());c.buscar(true);
    contexto.set({...inicial,empresaId:8});pending.next(page([kardex]));pending.complete();
    c.buscar(true);expect(c.rows).toEqual([]);expect(service.get).toHaveBeenCalledTimes(1);
  });
  it('valorización valida contrato completo y oculta datos después de revocar Finanzas',()=>{
    const c=TestBed.runInInjectionContext(()=>new ValorizacionComponent());
    c.cargar();expect(c.resumen).toEqual(valor);
    permisos.puede.mockImplementation((m,a)=>m==='Inventario'&&a==='Ver');
    expect(c.resumen).toBeNull();
    service.getResumen.mockReturnValueOnce(of(ok(valor)));c.cargar();expect(c.error).toBeTruthy();
    const censura=Object.fromEntries(Object.keys(valor).map(k=>[k,null]));
    service.getResumen.mockReturnValueOnce(of(ok(censura)));c.cargar();expect(c.censurado).toBe(true);
  });
  it('página vacía real y posterior al último registro conserva aritmética del servidor',()=>{
    expect(paginaReporteValida(page([],1,20,0).data,1,20,()=>true)).toBe(true);
    expect(paginaReporteValida(page([],3,20,21).data,3,20,()=>true)).toBe(true);
    expect(paginaReporteValida(page([],1,20,21).data,1,20,()=>true)).toBe(false);
  });
});
