import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TipoInventario } from '../../core/models/producto.model';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { EstadoPedidoVenta, PedidoVenta, PedidoVentaDetalle } from './pedido-venta.model';
import { PedidoVentaService } from './pedido-venta.service';
import { PedidoVentaDetailComponent } from './pedidos-venta.components';

describe('C07-01.M06.06: confirmación ERP desde snapshot comercial persistido', () => {
  const servicio: PedidoVentaDetalle = {
    id: 1, productoId: 22, productoVarianteId: null,
    tipoInventarioSnapshot: TipoInventario.ServicioNoInventariable,
    cantidad: 1.5, precioUnitario: 75, total: 112.5
  };
  const mercaderia: PedidoVentaDetalle = {
    id: 2, productoId: 23, productoVarianteId: 33,
    tipoInventarioSnapshot: TipoInventario.MercaderiaVenta,
    cantidad: 2, precioUnitario: 50, total: 100
  };
  let component: PedidoVentaDetailComponent;
  let permiso: boolean;
  const confirmar = vi.fn();
  const dialogo = vi.fn();
  const notificar = vi.fn();

  beforeEach(() => {
    permiso = true;
    confirmar.mockReset();
    dialogo.mockReset();
    dialogo.mockResolvedValue(true);
    notificar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: PedidoVentaService, useValue: { confirmar } },
        { provide: PermisosRuntimeService, useValue: { puede: () => permiso } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: Router, useValue: {} },
        { provide: MatSnackBar, useValue: { open: notificar } },
        { provide: AppAlertService, useValue: { confirmar: dialogo } }
      ]
    });
    component = TestBed.runInInjectionContext(() => new PedidoVentaDetailComponent());
  });

  afterEach(() => TestBed.resetTestingModule());

  function cargar(detalles: PedidoVentaDetalle[]): PedidoVenta {
    const pedido: PedidoVenta = {
      id: 7, clienteId: 4, clienteNombreSnapshot: 'Cliente',
      estado: EstadoPedidoVenta.Borrador,
      total: detalles.reduce((sum, d) => sum + d.total, 0),
      detalles
    };
    component.pedido.set(pedido);
    confirmar.mockReturnValue(of({ data: { ...pedido, estado: EstadoPedidoVenta.Confirmado } }));
    return pedido;
  }

  it('confirma 1,5 unidades de servicio sin almacén, variante ni asignaciones', async () => {
    const pedido = cargar([servicio]);
    expect(component.requiereReserva(pedido)).toBe(false);
    await component.confirmar();
    expect(confirmar).toHaveBeenCalledExactlyOnceWith(7, { asignaciones: [] });
    expect(component.pedido()?.estado).toBe(EstadoPedidoVenta.Confirmado);
    expect(component.pedido()?.total).toBe(112.5);
  });

  it('en pedido mixto reserva exclusivamente las unidades físicas enteras', async () => {
    const pedido = cargar([servicio, mercaderia]);
    expect(component.detallesFisicos(pedido)).toEqual([mercaderia]);
    component.cambiar(2, 'almacenId', '5');
    component.cambiar(2, 'cantidad', '2');
    await component.confirmar();
    expect(confirmar).toHaveBeenCalledExactlyOnceWith(7, {
      asignaciones: [{ productoVarianteId: 33, almacenId: 5, ubicacionAlmacenId: null, cantidad: 2 }]
    });
  });

  it.each([0, -1, NaN, Infinity])('rechaza cantidad inválida de servicio %s', async cantidad => {
    cargar([{ ...servicio, cantidad }]);
    await component.confirmar();
    expect(confirmar).not.toHaveBeenCalled();
    expect(dialogo).not.toHaveBeenCalled();
  });

  it('rechaza servicio con variante física y mercancía fraccionaria', async () => {
    cargar([{ ...servicio, productoVarianteId: 33 }]);
    await component.confirmar();
    cargar([{ ...mercaderia, cantidad: 1.5 }]);
    component.cambiar(2, 'almacenId', '5');
    component.cambiar(2, 'cantidad', '1');
    await component.confirmar();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('conserva la denegación de permiso aun después de aceptar el diálogo', async () => {
    cargar([servicio]);
    dialogo.mockImplementationOnce(async () => { permiso = false; return true; });
    await component.confirmar();
    expect(confirmar).not.toHaveBeenCalled();
    expect(component.confirmando()).toBe(false);
  });
});
