import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CotizacionesListComponent } from '../cotizaciones/cotizaciones.components';
import { CotizacionService } from '../cotizaciones/cotizacion.service';
import { PedidosVentaListComponent } from '../pedidos-venta/pedidos-venta.components';
import { PedidoVentaService } from '../pedidos-venta/pedido-venta.service';
import { DevolucionesClienteListComponent } from './devoluciones-cliente/devoluciones-cliente.components';
import { DevolucionClienteService } from '../../services/devolucion-cliente.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

type List = CotizacionesListComponent | PedidosVentaListComponent | DevolucionesClienteListComponent;
const variants = [
  { name: 'cotizaciones', component: CotizacionesListComponent, token: CotizacionService, size: 10 },
  { name: 'pedidos', component: PedidosVentaListComponent, token: PedidoVentaService, size: 10 },
  { name: 'devoluciones', component: DevolucionesClienteListComponent, token: DevolucionClienteService, size: 20 }
];
const row = (id: number, estado=1) => ({ id, estado, clienteId: 2, ventaId: 3 });
const ok = (items: ReturnType<typeof row>[], size: number, page=1, totalCount=items.length) =>
  ({ success:true, data:{items, page, pageSize:size, totalCount, totalPages:Math.ceil(totalCount/size)}, message:'', errors:[] });
function navigate(component:List,page:number) {
  if(component instanceof DevolucionesClienteListComponent) component.irPagina(page);
  else component.pagina(page);
}
function filter(component:List) {
  if(component instanceof DevolucionesClienteListComponent) {
    component.estado='Borrador';component.aplicar();
  } else if(component instanceof CotizacionesListComponent) component.filtrar(1);
  else component.filtrar(1);
}
for(const v of variants) {
  describe('Listado comercial '+v.name,()=>{
    let component:List;
    const service={getPaged:vi.fn()};
    const permissions={puede:vi.fn()};
    beforeEach(()=>{
      vi.resetAllMocks();permissions.puede.mockReturnValue(true);
      service.getPaged.mockReturnValue(of(ok([row(1)],v.size)));
      TestBed.configureTestingModule({providers:[
        {provide:v.token,useValue:service},{provide:PermisosRuntimeService,useValue:permissions}
      ]});
      component=TestBed.runInInjectionContext(()=>new v.component());component.ngOnInit();
    });
    it('rechaza metadatos, cardinalidad, duplicados e identificadores inválidos y recupera',()=>{
      for(const value of [
        {...ok([row(1)],v.size),success:false},
        ok([row(1)],v.size,2),ok([row(1)],v.size+1),
        ok([row(1)],v.size,1,2),ok([row(1),row(1)],v.size),
        ok([row(2147483648)],v.size),ok([row(1,99)],v.size),
        {...ok([row(1)],v.size),data:{...ok([row(1)],v.size).data,totalPages:2}}
      ]){
        service.getPaged.mockReturnValueOnce(of(value));component.cargar();
        expect(component.error()).toBeTruthy();expect(component.items()).toEqual([]);expect(component.total()).toBe(0);
      }
      component.cargar();expect(component.error()).toBeFalsy();expect(component.items()).toEqual([row(1)]);
    });
    it('conserva el filtro y descarta filas de otro estado',()=>{
      service.getPaged.mockReturnValueOnce(of(ok([row(1,2)],v.size)));filter(component);
      expect(component.error()).toBeTruthy();expect(component.items()).toEqual([]);
      component.cargar();expect(component.items()).toEqual([row(1)]);
    });
    it('no pagina fuera del rango y no publica lecturas antiguas',()=>{
      service.getPaged.mockReturnValueOnce(of(ok(Array.from({length:v.size},(_,i)=>row(i+1)),v.size,1,v.size+1)));
      component.cargar();service.getPaged.mockClear();
      for(const p of [0,1.5,3,NaN,Infinity])navigate(component,p);
      expect(service.getPaged).not.toHaveBeenCalled();
      const old=new Subject<ReturnType<typeof ok>>();
      service.getPaged.mockReturnValueOnce(old);navigate(component,2);
      expect(component.loading()).toBe(true);
      service.getPaged.mockReturnValueOnce(of(ok([row(99)],v.size)));filter(component);
      expect(old.observed).toBe(false);
      old.next(ok([row(100)],v.size,2,v.size+1));old.complete();
      expect(component.items()).toEqual([row(99)]);
    });
    it('recupera transporte y bloquea una lectura con permiso revocado',()=>{
      service.getPaged.mockReturnValueOnce(throwError(()=>({status:503})));component.cargar();
      expect(component.error()).toBeTruthy();expect(component.items()).toEqual([]);
      component.cargar();expect(component.error()).toBeFalsy();
      permissions.puede.mockReturnValue(false);service.getPaged.mockClear();component.cargar();
      expect(service.getPaged).not.toHaveBeenCalled();expect(component.error()).toBeTruthy();expect(component.items()).toEqual([]);
    });
    if(v.component===DevolucionesClienteListComponent)it('no transforma una venta inválida en consulta sin filtro',()=>{
      if(!(component instanceof DevolucionesClienteListComponent))throw Error('componente');
      service.getPaged.mockClear();
      for(const id of ['0','-1','1.5','2147483648','1e2']){
        component.actualizarVentaId(id);component.aplicar();expect(component.error()).toContain('identificador');
      }
      expect(service.getPaged).not.toHaveBeenCalled();
      component.actualizarVentaId('4');component.aplicar();expect(component.error()).toBeTruthy();
      component.limpiar();expect(component.error()).toBeFalsy();expect(component.items()).toEqual([row(1)]);
    });
  });
}
