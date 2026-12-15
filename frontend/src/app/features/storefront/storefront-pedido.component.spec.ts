import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { StorefrontPedidoComponent } from './storefront-pedido.component';
import { StorefrontPedidoService } from './storefront-pedido.service';
import { StorefrontCuentaService } from './storefront-cuenta.service';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontCarritoService } from './storefront-carrito.service';
import { TiendaPedidoCuenta } from './storefront.models';

describe('QA lote 44: identidad y recuperación de referencia de pedido', () => {
  it('cancela la consulta anterior al cambiar parámetro y recupera un fallo sin recargar la ruta', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: 'erp-21' }));
    const anterior = new Subject<TiendaPedidoCuenta>();
    const nueva = new Subject<TiendaPedidoCuenta>();
    const reintento = new Subject<TiendaPedidoCuenta>();
    let consultas22 = 0;
    const cuenta = { pedidoCheckout: vi.fn((id: number) => id === 21 ? anterior : ++consultas22 === 1 ? nueva : reintento) };
    const pedidos = { accesoPedido: vi.fn(() => undefined), obtener: vi.fn(() => null) };
    const pedido = (id: number): TiendaPedidoCuenta => ({ id, estado: 'Borrador', total: 100, subtotal: 100,
      costoEnvio: 0, moneda: 'HNL', fechaUtc: '2026-12-14T00:00:00Z',
      lineas: [{ productoId: 11, nombre: 'Producto QA', cantidad: 1, precioUnitario: 100, total: 100 }] });
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: Router, useValue: {} },
      { provide: StorefrontPedidoService, useValue: pedidos },
      { provide: StorefrontCuentaService, useValue: cuenta },
      { provide: StorefrontIdentidadService, useValue: { cargar: () => of(null) } },
      { provide: StorefrontCarritoService, useValue: {} }
    ] });
    const component = TestBed.runInInjectionContext(() => new StorefrontPedidoComponent());
    component.ngOnInit();
    expect(cuenta.pedidoCheckout).toHaveBeenCalledWith(21, undefined);
    params.next(convertToParamMap({ id: 'erp-22' }));
    expect(cuenta.pedidoCheckout).toHaveBeenCalledWith(22, undefined);
    anterior.next(pedido(21));
    expect(component.recibo()).toBeNull();
    expect(component.estado()).toBe('loading');
    nueva.error(new Error('Transporte QA'));
    expect(component.estado()).toBe('error');
    component.reintentar();
    expect(component.estado()).toBe('loading');
    reintento.next(pedido(22)); reintento.complete();
    expect(component.recibo()?.referencia).toBe('erp-22');
    expect(component.estado()).toBe('success');
    params.next(convertToParamMap({ id: 'referencia-ausente' }));
    expect(component.recibo()).toBeNull();
    expect(component.estado()).toBe('not-found');
    params.next(convertToParamMap({ id: 'erp-2147483648' }));
    expect(component.estado()).toBe('not-found');
    expect(cuenta.pedidoCheckout).toHaveBeenCalledTimes(3);
  });
});
