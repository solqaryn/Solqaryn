import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { TipoInventario } from '../../core/models/producto.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PedidoVentaDetailComponent } from './pedidos-venta.components';
import { EstadoPedidoVenta, PedidoVenta, PedidoVentaDetalle } from './pedido-venta.model';

describe('C07-01.M06.06 - confirmación comercial por snapshot persistido', () => {
  let fixture: ComponentFixture<PedidoVentaDetailComponent>;
  let http: HttpTestingController;
  const dialog = vi.fn(async () => true);
  const permiso = vi.fn(() => true);
  const snack = vi.fn();
  const servicio: PedidoVentaDetalle = {id:1, productoId:10, productoVarianteId:null, tipoInventarioSnapshot:TipoInventario.ServicioNoInventariable, cantidad:2, precioUnitario:20, total:40};
  const fisico: PedidoVentaDetalle = {id:2, productoId:11, productoVarianteId:91, tipoInventarioSnapshot:TipoInventario.MercaderiaVenta, cantidad:3, precioUnitario:10, total:30};
  function cargar(detalles: PedidoVentaDetalle[]): PedidoVenta {
    const p: PedidoVenta = {id:99, clienteId:1, clienteNombreSnapshot:'Cliente', estado:EstadoPedidoVenta.Borrador, total:detalles.reduce((a,d)=>a+d.total,0), detalles};
    fixture.detectChanges();
    http.expectOne(req=>req.method==='GET' && req.url.endsWith('/pedidos-venta/99')).flush({data:p});
    fixture.detectChanges();
    return p;
  }
  beforeEach(async () => {
    dialog.mockReset().mockResolvedValue(true);
    permiso.mockReset().mockReturnValue(true);
    snack.mockClear();
    await TestBed.configureTestingModule({
      imports:[PedidoVentaDetailComponent],
      providers:[provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide:ActivatedRoute,useValue:{snapshot:{paramMap:convertToParamMap({id:'99'})}}},
        {provide:PermisosRuntimeService,useValue:{puede:permiso}},
        {provide:AppAlertService,useValue:{confirmar:dialog}},
        {provide:MatSnackBar,useValue:{open:snack}}]
    }).compileComponents();
    fixture=TestBed.createComponent(PedidoVentaDetailComponent);
    http=TestBed.inject(HttpTestingController);
  });
  afterEach(()=>http.verify());
  it('confirma solo servicios mediante POST real sin asignaciones físicas',async()=>{
    const p=cargar([servicio]);
    expect(fixture.nativeElement.querySelectorAll('.asignacion').length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Los servicios no requieren almacén');
    await fixture.componentInstance.confirmar();
    const req=http.expectOne(q=>q.method==='POST' && q.url.endsWith('/pedidos-venta/99/confirmar'));
    expect(req.request.body).toEqual({asignaciones:[]});
    req.flush({data:{...p,estado:EstadoPedidoVenta.Confirmado}});
    expect(fixture.componentInstance.pedido()?.estado).toBe(EstadoPedidoVenta.Confirmado);
  });
  it('reserva exclusivamente mercadería en pedido mixto',async()=>{
    const p=cargar([servicio,fisico]);
    expect(fixture.nativeElement.querySelectorAll('.asignacion').length).toBe(1);
    fixture.componentInstance.cambiar(2,'almacenId','7');
    await fixture.componentInstance.confirmar();
    const req=http.expectOne(q=>q.method==='POST' && q.url.endsWith('/pedidos-venta/99/confirmar'));
    expect(req.request.body).toEqual({asignaciones:[{productoVarianteId:91,almacenId:7,ubicacionAlmacenId:null,cantidad:3}]});
    req.flush({data:{...p,estado:EstadoPedidoVenta.Confirmado}});
  });
  it('rechaza ausencia de snapshot sin variante, servicio con variante e insumo',async()=>{
    cargar([{...servicio,tipoInventarioSnapshot:null}]);
    for(const d of [{...servicio,tipoInventarioSnapshot:null},{...servicio,productoVarianteId:91},{...fisico,tipoInventarioSnapshot:TipoInventario.InsumoAdministrativo}]){
      fixture.componentInstance.pedido.update(p=>p?{...p,detalles:[d]}:p);
      await fixture.componentInstance.confirmar();
    }
    expect(dialog).not.toHaveBeenCalled();
    http.expectNone(q=>q.method==='POST');
  });
  it('no envía al cancelar ni al perder permiso',async()=>{
    cargar([servicio]);
    dialog.mockResolvedValueOnce(false);
    await fixture.componentInstance.confirmar();
    permiso.mockReturnValue(false);
    await fixture.componentInstance.confirmar();
    http.expectNone(q=>q.method==='POST');
    expect(fixture.componentInstance.confirmando()).toBe(false);
  });

  it('confirma servicio de 1,5 unidades por POST sin reserva y conserva total',async()=>{
    const fraccion={...servicio,cantidad:1.5,precioUnitario:75,total:112.5};
    const p=cargar([fraccion]);
    expect(fixture.nativeElement.querySelectorAll('.asignacion').length).toBe(0);
    await fixture.componentInstance.confirmar();
    const req=http.expectOne(q=>q.method==='POST' && q.url.endsWith('/pedidos-venta/99/confirmar'));
    expect(req.request.body).toEqual({asignaciones:[]});
    req.flush({data:{...p,estado:EstadoPedidoVenta.Confirmado}});
    expect(fixture.componentInstance.pedido()?.estado).toBe(EstadoPedidoVenta.Confirmado);
    expect(fixture.componentInstance.pedido()?.total).toBe(112.5);
  });
  it('en pedido mixto con servicio fraccionario solo asigna unidades físicas enteras',async()=>{
    const p=cargar([{...servicio,cantidad:1.5,precioUnitario:75,total:112.5},fisico]);
    expect(fixture.nativeElement.querySelectorAll('.asignacion').length).toBe(1);
    fixture.componentInstance.cambiar(2,'almacenId','7');
    await fixture.componentInstance.confirmar();
    const req=http.expectOne(q=>q.method==='POST' && q.url.endsWith('/pedidos-venta/99/confirmar'));
    expect(req.request.body).toEqual({asignaciones:[{productoVarianteId:91,almacenId:7,ubicacionAlmacenId:null,cantidad:3}]});
    req.flush({data:{...p,estado:EstadoPedidoVenta.Confirmado}});
  });
  it.each([0,-1,NaN,Infinity])('rechaza cantidad inválida de servicio %s',async cantidad=>{
    cargar([servicio]);
    fixture.componentInstance.pedido.update(p=>p?{...p,detalles:[{...servicio,cantidad}]}:p);
    await fixture.componentInstance.confirmar();
    expect(dialog).not.toHaveBeenCalled();
    http.expectNone(q=>q.method==='POST');
  });
  it('rechaza servicio con variante y mercancía fraccionaria',async()=>{
    cargar([{...servicio,cantidad:1.5,productoVarianteId:91}]);
    await fixture.componentInstance.confirmar();
    fixture.componentInstance.pedido.update(p=>p?{...p,detalles:[{...fisico,cantidad:1.5}]}:p);
    fixture.componentInstance.cambiar(2,'almacenId','7');
    fixture.componentInstance.cambiar(2,'cantidad','1');
    await fixture.componentInstance.confirmar();
    expect(dialog).not.toHaveBeenCalled();
    http.expectNone(q=>q.method==='POST');
  });
  it('no envía servicio fraccionario si se revoca el permiso durante el diálogo',async()=>{
    cargar([{...servicio,cantidad:1.5}]);
    dialog.mockImplementationOnce(async()=>{permiso.mockReturnValue(false);return true;});
    await fixture.componentInstance.confirmar();
    http.expectNone(q=>q.method==='POST');
    expect(fixture.componentInstance.confirmando()).toBe(false);
  });
});
