import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { ComprasListComponent } from '../compras/compras-list.component';
import { VentasListComponent } from './ventas-list.component';
import { CompraService } from '../../services/compra.service';
import { VentaService } from '../../services/venta.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import type { Compra } from '../../core/models/compra.model';
import type { Venta } from '../../core/models/venta.model';

const row = (id:number) => ({id,numeroCompra:'COM-'+id,numeroVenta:'VEN-'+id,proveedorNombre:'Proveedor QA',clienteNombre:'Cliente QA',
  fecha:'2026-12-10T00:00:00Z',total:100,estado:'Borrador' as const,detalles:[{id:1,productoId:2,productoNombre:'Producto QA'}]});
const pag=(items:ReturnType<typeof row>[],page=1,pageSize=10,totalCount=items.length)=>({success:true,message:'',errors:[],
  data:{items,page,pageSize,totalCount,totalPages:Math.ceil(totalCount/pageSize)}});
const variants=[{name:'compras',component:ComprasListComponent,service:CompraService},{name:'ventas',component:VentasListComponent,service:VentaService}];
for(const v of variants)describe('Operaciones '+v.name,()=>{
  let component:ComprasListComponent|VentasListComponent;
  const context=signal({empresaId:1});
  const grant=signal(true);
  const service={getPaged:vi.fn(),deleteBorrador:vi.fn()};
  const permissions={puede:vi.fn()};
  const alerts={confirmar:vi.fn()};
  const snack={open:vi.fn()};
  const navigation={restore:vi.fn(),persist:vi.fn(),clear:vi.fn()};
  const rows=()=>component instanceof ComprasListComponent?component.compras():component.ventas();
  const remove=(id:number)=>component instanceof ComprasListComponent?component.eliminarBorrador(row(id) as unknown as Compra):component.eliminarBorrador(row(id) as unknown as Venta);
  beforeEach(()=>{
    vi.resetAllMocks();
    context.set({empresaId:1});grant.set(true);
    permissions.puede.mockImplementation(()=>grant());
    alerts.confirmar.mockResolvedValue(true);
    service.getPaged.mockImplementation(()=>of(pag([row(1)])));
    navigation.restore.mockImplementation((_scope,_route,defaults)=>defaults);
    TestBed.configureTestingModule({providers:[
      {provide:v.service,useValue:service},{provide:TenantContextService,useValue:{contextoVerificado:context}},
      {provide:PermisosRuntimeService,useValue:permissions},{provide:MatSnackBar,useValue:snack},
      {provide:AppAlertService,useValue:alerts},{provide:ActivatedRoute,useValue:{}},
      {provide:ListNavigationStateService,useValue:navigation}
    ]});
    component=TestBed.runInInjectionContext(()=>v.name==='compras'?
      new ComprasListComponent(service as unknown as CompraService,permissions as unknown as PermisosRuntimeService,{} as ActivatedRoute,navigation as unknown as ListNavigationStateService):
      new VentasListComponent(service as unknown as VentaService,permissions as unknown as PermisosRuntimeService,{} as ActivatedRoute,navigation as unknown as ListNavigationStateService));
    component.ngOnInit();
  });
  afterEach(()=>component.ngOnDestroy());

  it('rechaza página ajena, duplicados, importes inválidos y finalización vacía; recupera',()=>{
    for(const value of [pag([row(1)],2),pag([row(1)],1,25),pag([row(1),row(1)]),pag([{...row(1),total:-1}]),pag([{...row(1),fecha:'inválida'}]),pag([row(1)],1,10,2)]){
      service.getPaged.mockReturnValueOnce(of(value));component.cargar();
      expect(component.errorMessage()).toBeTruthy();expect(rows()).toEqual([]);expect(component.totalCount()).toBe(0);
    }
    service.getPaged.mockReturnValueOnce(EMPTY);component.cargar();
    expect(component.loading()).toBe(false);expect(component.errorMessage()).toBeTruthy();
    component.cargar();expect(rows().map(x=>x.id)).toEqual([1]);
  });

  it('recupera una página desaparecida y conserva la nueva consulta y filtros',()=>{
    component.search='QA';
    service.getPaged.mockReturnValueOnce(of(pag(Array.from({length:10},(_,i)=>row(i+1)),1,10,11)));component.cargar();
    const recovered=new Subject<ReturnType<typeof pag>>();
    service.getPaged.mockReturnValueOnce(of(pag([],2,10,10))).mockReturnValueOnce(recovered);
    component.onPageChange({pageIndex:1,pageSize:10,length:11});
    expect(component.page).toBe(1);expect(component.loading()).toBe(true);expect(recovered.observed).toBe(true);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:1,pageSize:10,search:'QA'}));
    recovered.next(pag([row(2)]));expect(rows().map(x=>x.id)).toEqual([2]);expect(component.loading()).toBe(false);
    recovered.complete();
  });

  it('cancela lecturas inmediatamente al modificar búsqueda y bloquea la apertura durante la espera',async()=>{
    const old=new Subject<ReturnType<typeof pag>>();
    service.getPaged.mockReturnValueOnce(old);component.cargar();
    component.onSearchChange('Nueva búsqueda');
    expect(old.observed).toBe(false);expect(component.loading()).toBe(true);expect(rows()).toEqual([]);
    await component.abrir('Crear');
    expect(component.ocupado()).toBe(false);
    component.limpiarFiltros();expect(component.loading()).toBe(false);expect(rows().map(x=>x.id)).toEqual([1]);
  });

  it('invalida lecturas y datos al cambiar empresa o perder permiso',()=>{
    TestBed.tick();const old=new Subject<ReturnType<typeof pag>>();
    service.getPaged.mockReturnValueOnce(old);component.cargar();context.set({empresaId:2});TestBed.tick();
    expect(old.observed).toBe(false);expect(rows()).toEqual([]);
    old.next(pag([row(99)]));component.cargar();expect(rows().map(x=>x.id)).toEqual([1]);
    grant.set(false);TestBed.tick();expect(rows()).toEqual([]);expect(component.puedeCrear()).toBe(false);
    service.getPaged.mockClear();component.cargar();expect(service.getPaged).not.toHaveBeenCalled();
  });

  it('bloquea borradores ajenos y una operación durante la confirmación',async()=>{
    let resolve!:(v:boolean)=>void;alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>{resolve=r;}));
    await remove(999);expect(alerts.confirmar).not.toHaveBeenCalled();
    const pending=remove(1);expect(component.ocupado()).toBe(true);
    await remove(1);component.limpiarFiltros();expect(alerts.confirmar).toHaveBeenCalledTimes(1);
    context.set({empresaId:2});resolve(true);await pending;
    expect(service.deleteBorrador).not.toHaveBeenCalled();expect(component.ocupado()).toBe(false);
  });

  it('no acepta HTTP exitoso con rechazo lógico y reconcilia sin reenviar',async()=>{
    service.deleteBorrador.mockReturnValueOnce(of({success:false,data:{}}));
    await remove(1);
    expect(service.deleteBorrador).toHaveBeenCalledTimes(1);expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'), 'Cerrar',expect.anything());
    expect(rows().map(x=>x.id)).toEqual([1]);expect(component.ocupado()).toBe(false);
    service.deleteBorrador.mockReturnValueOnce(throwError(()=>({status:503})));
    await remove(1);expect(service.deleteBorrador).toHaveBeenCalledTimes(2);expect(rows().map(x=>x.id)).toEqual([1]);
  });

  it('confirma el contrato de eliminación y recupera la última página',async()=>{
    service.getPaged.mockReturnValueOnce(of(pag(Array.from({length:10},(_,i)=>row(i+1)),1,10,11)));component.cargar();
    service.getPaged.mockReturnValueOnce(of(pag([row(11)],2,10,11)));component.onPageChange({pageIndex:1,pageSize:10,length:11});
    service.deleteBorrador.mockReturnValueOnce(of({success:true,data:{}}));
    service.getPaged.mockReturnValueOnce(of(pag([],2,10,10))).mockReturnValueOnce(of(pag(Array.from({length:10},(_,i)=>row(i+1)))));
    await remove(11);expect(component.page).toBe(1);expect(rows()).toHaveLength(10);expect(snack.open).not.toHaveBeenCalled();
  });
});
