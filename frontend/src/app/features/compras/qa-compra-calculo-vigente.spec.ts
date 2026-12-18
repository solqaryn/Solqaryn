import { AlmacenService } from '../../services/almacen.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { Producto } from '../../core/models/producto.model';
import { CompraFormComponent } from './compra-form.component';
import { CompraService } from '../../services/compra.service';
import { ProductoService } from '../../services/producto.service';
import { ProveedorService } from '../../services/proveedor.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

describe('CompraFormComponent: cálculo vigente', () => {
  const response = (total: number) => ({
    success: true, message: '', data: {
      importeBruto: total, subtotal: total, descuentosAplicados: [], totalDescuento: 0,
      impuestosAplicados: [], totalImpuesto: 0, impuestoIncluido: 0, impuestoAdicional: 0, total
    }
  });
  let component: CompraFormComponent;
  const calcular = vi.fn();
  const create = vi.fn();
  const confirmar = vi.fn();
  const navigate = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    const contexto = {};
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: AlmacenService, useValue: { getActivos: () => of({ success: true, data: [{ id: 1, codigo: 'QA', nombre: 'QA' }] }) } },
        { provide: UbicacionAlmacenService, useValue: { getActivas: () => of({ success: true, data: [] }) } },
        { provide: TenantContextService, useValue: { contextoVerificado: () => contexto } },
        { provide: PermisosRuntimeService, useValue: { puede: () => true } },
        { provide: AppAlertService, useValue: { confirmar } }
      ]
    });
    component = TestBed.runInInjectionContext(() => new CompraFormComponent(
      { calcular, create } as unknown as CompraService,
      {} as ProductoService,
      { buscar: () => of({ data: [] }) } as unknown as ProveedorService,
      { getActivos: () => of({ success: true, data: [{ id: 1, codigo: 'EFECTIVO', nombre: 'Efectivo', activo: true, orden: 1 }] }) } as unknown as MetodoPagoService,
      { snapshot: { paramMap: { get: () => null } } } as unknown as ActivatedRoute,
      { navigate } as unknown as Router
    ));
    component.ngOnInit();
    component.productos.set([{ id: 1, nombre: 'Producto QA', activo: true, usaVariantes: false, variantes: [] } as unknown as Producto]);
    component.form.patchValue({ proveedorNombre: 'Proveedor de prueba' });
    component.detalles.at(0).patchValue({ productoId: 1, cantidad: 1, costoUnitario: 10 });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('invalida inmediatamente y cancela la respuesta anterior al editar una línea', () => {
    const primera = new Subject<ReturnType<typeof response>>();
    const segunda = new Subject<ReturnType<typeof response>>();
    calcular.mockReturnValueOnce(primera).mockReturnValueOnce(segunda);
    vi.advanceTimersByTime(500);
    expect(component.calculando()).toBe(true);
    component.detalles.at(0).patchValue({ cantidad: 2 });
    expect(component.resultado()).toBeNull();
    primera.next(response(10));
    expect(component.resultado()).toBeNull();
    vi.advanceTimersByTime(500);
    segunda.next(response(20));
    segunda.complete();
    primera.next(response(10));
    primera.complete();
    expect(component.resultado()?.total).toBe(20);
    expect(component.calculando()).toBe(false);
    expect(calcular).toHaveBeenCalledTimes(2);
  });

  it('no recupera un total anterior al quitar la última línea', () => {
    const pendiente = new Subject<ReturnType<typeof response>>();
    calcular.mockReturnValue(pendiente);
    vi.advanceTimersByTime(500);
    component.quitarDetalle(0);
    pendiente.next(response(10));
    pendiente.complete();
    vi.advanceTimersByTime(500);
    expect(component.resultado()).toBeNull();
    expect(component.calculando()).toBe(false);
    expect(calcular).toHaveBeenCalledTimes(1);
  });

  it('rechaza un sobre de respuesta fallido y no permite guardar', async () => {
    calcular.mockReturnValue(of({ ...response(10), success: false, message: 'Cálculo rechazado' }));
    vi.advanceTimersByTime(500);
    expect(component.resultado()).toBeNull();
    expect(component.errorMessage()).toBe('Cálculo rechazado');
    await component.submit();
    expect(confirmar).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('no guarda la instantánea si el borrador cambia durante la confirmación', async () => {
    calcular.mockReturnValue(of(response(10)));
    vi.advanceTimersByTime(500);
    let aceptar!: (valor: boolean) => void;
    confirmar.mockReturnValue(new Promise<boolean>((resolve) => { aceptar = resolve; }));
    const guardado = component.submit();
    expect(confirmar).toHaveBeenCalledTimes(1);
    component.detalles.at(0).patchValue({ cantidad: 2 });
    aceptar(true);
    await guardado;
    expect(create).not.toHaveBeenCalled();
    expect(component.saving()).toBe(false);
    expect(component.resultado()).toBeNull();
  });
  it('conserva el proveedor elegido en cálculo y guardado, sin navegación ante rechazo', async () => {
    const proveedor = { id: 55, nombre: 'Proveedor QA', activo: true };
    component.onProveedorSeleccionado({ option: { value: proveedor } } as unknown as MatAutocompleteSelectedEvent);
    calcular.mockReturnValue(of(response(10)));
    vi.advanceTimersByTime(500);
    expect(calcular).toHaveBeenLastCalledWith(55, expect.any(Array));
    confirmar.mockResolvedValue(true);
    create.mockReturnValue(of({ success: false, data: null, message: 'Rechazado' }));
    await component.submit();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ proveedorId: 55 }));
    expect(navigate).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('Rechazado');
    expect(component.saving()).toBe(false);
  });

  it('permite seleccionar un método vigente cuando el método histórico dejó de estar activo', () => {
    component.isEdit.set(true);
    component.form.controls.metodoPago.setValue('RETIRADO');
    component.cargarMetodosPagoActivos();
    expect(component.errorMetodosPago()).toBeTruthy();
    expect(component.metodoPagoVigente()).toBe(false);
    component.form.controls.metodoPago.setValue('EFECTIVO');
    expect(component.errorMetodosPago()).toBeNull();
    expect(component.metodoPagoVigente()).toBe(true);
  });

  it('no calcula cuando la variante no pertenece al producto', () => {
    component.detalles.at(0).patchValue({ productoVarianteId: 999 });
    vi.advanceTimersByTime(500);
    expect(calcular).not.toHaveBeenCalled();
    expect(component.resultado()).toBeNull();
  });
});
