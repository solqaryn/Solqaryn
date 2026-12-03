import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { RecepcionCompraSaldoOrden } from '../../core/models/recepcion-compra.model';
import { ApiResponse } from '../../core/models/api-response.model';
import { AlmacenService } from '../../services/almacen.service';
import { OrdenCompraService } from '../../services/orden-compra.service';
import { RecepcionCompraService } from '../../services/recepcion-compra.service';
import { RecepcionCompraFormComponent } from './recepcion-compra-form.component';

describe('QA — recepción de compra: selección y rechazo', () => {
  const respuesta = <T>(data: T, success = true, message = '') => ({ success, message, data, errors: [] });
  const saldo = (id: number): RecepcionCompraSaldoOrden => ({
    ordenCompraId: id, numeroOrden: 'OC-' + id, estadoOrden: 'Aprobada', completa: false,
    lineas: [{ ordenCompraDetalleId: id * 10, productoId: 1, cantidadOrdenada: 5, cantidadAceptadaAcumulada: 0, cantidadPendiente: 5 }]
  });
  const recepciones = { getSaldoOrden: vi.fn(), create: vi.fn() };
  const ordenes = { getPaged: vi.fn() };
  const almacenes = { getActivos: vi.fn() };
  const orden = { id: 2, numeroOrden: 'OC-2', proveedorNombre: 'Proveedor QA', estado: 3 };
  const almacen = { id: 1, codigo: 'ALM-1', nombre: 'Almacén QA', activo: true };
  const pagina = (items: unknown[]) => ({ items, page: 1, pageSize: 100, totalCount: items.length, totalPages: items.length ? 1 : 0 });
  const router = { navigate: vi.fn() };
  const permisos = { puede: vi.fn(() => true) };
  let component: RecepcionCompraFormComponent;
  beforeEach(() => {
    vi.clearAllMocks();
    permisos.puede.mockReturnValue(true);
    ordenes.getPaged.mockReturnValue(of(respuesta(pagina([orden]))));
    almacenes.getActivos.mockReturnValue(of(respuesta([almacen])));
    TestBed.configureTestingModule({ providers: [
      FormBuilder, { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }, { provide: Router, useValue: router },
      { provide: RecepcionCompraService, useValue: recepciones }, { provide: OrdenCompraService, useValue: ordenes },
      { provide: AlmacenService, useValue: almacenes }, { provide: PermisosRuntimeService, useValue: permisos }
    ] });
    component = TestBed.runInInjectionContext(() => new RecepcionCompraFormComponent());
    component.puedeCrear.set(true);
  });
  const seleccionar = (id: number) => {
    component.form.controls.ordenCompraId.setValue(id);
    component.seleccionarOrden(id);
  };
  it('oculta catálogos inválidos y recupera ambos catálogos sin duplicar una carga pendiente', () => {
    ordenes.getPaged.mockReturnValueOnce(throwError(() => new Error('transporte')))
      .mockReturnValueOnce(of(respuesta(pagina([orden, orden]))));
    component.ngOnInit();
    expect(component.catalogosFallidos()).toBe(true);
    expect(component.ordenes()).toEqual([]);
    expect(component.almacenes()).toEqual([]);
    expect(component.puedeGuardar()).toBe(false);
    component.cargarCatalogos();
    expect(component.catalogosFallidos()).toBe(true);
    const carga = new Subject<ReturnType<typeof respuesta<ReturnType<typeof pagina>>>>();
    ordenes.getPaged.mockReturnValueOnce(carga);
    component.cargarCatalogos();
    component.cargarCatalogos();
    expect(ordenes.getPaged).toHaveBeenCalledTimes(3);
    expect(component.cargandoCatalogos()).toBe(true);
    carga.next(respuesta(pagina([orden])));
    carga.complete();
    expect(component.catalogosFallidos()).toBe(false);
    expect(component.cargandoCatalogos()).toBe(false);
    expect(component.ordenes().map(x => x.id)).toEqual([2]);
    expect(component.almacenes().map(x => x.id)).toEqual([1]);
    expect(component.error()).toBe('');
  });

  it('rechaza almacenes inactivos y permite recuperarse de la dependencia', () => {
    almacenes.getActivos.mockReturnValueOnce(of(respuesta([{ ...almacen, activo: false }])));
    component.ngOnInit();
    expect(component.catalogosFallidos()).toBe(true);
    expect(component.ordenes()).toEqual([]);
    expect(component.almacenes()).toEqual([]);
    component.cargarCatalogos();
    expect(component.catalogosFallidos()).toBe(false);
    expect(component.almacenes().map(x => x.id)).toEqual([1]);
  });

  it('rechaza saldo inconsistente y reintenta la misma orden sin perder observaciones', () => {
    const valido = saldo(2);
    const rechazados = [
      { ...valido, ordenCompraId: 1 },
      { ...valido, estadoOrden: 'Cancelada' },
      { ...valido, completa: true },
      { ...valido, lineas: [...valido.lineas, ...valido.lineas] },
      { ...valido, lineas: [{ ...valido.lineas[0], cantidadPendiente: -1 }] },
      { ...valido, lineas: [{ ...valido.lineas[0], cantidadPendiente: Number.NaN }] }
    ];
    component.form.controls.observaciones.setValue('Conservar');
    for (const invalido of rechazados) {
      recepciones.getSaldoOrden.mockReturnValueOnce(of(respuesta(invalido)));
      seleccionar(2);
      expect(component.saldoFallido()).toBe(true);
      expect(component.saldo()).toBeNull();
      expect(component.detalles.length).toBe(0);
      component.guardar();
      expect(recepciones.create).not.toHaveBeenCalled();
    }
    recepciones.getSaldoOrden.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.reintentarSaldo();
    expect(component.saldoFallido()).toBe(true);
    recepciones.getSaldoOrden.mockReturnValueOnce(of(respuesta(valido)));
    component.reintentarSaldo();
    expect(recepciones.getSaldoOrden).toHaveBeenLastCalledWith(2);
    expect(component.saldo()).toEqual(valido);
    expect(component.saldoFallido()).toBe(false);
    expect(component.detalles.length).toBe(1);
    expect(component.form.controls.observaciones.value).toBe('Conservar');
    expect(component.error()).toBe('');
  });

  it('ignora el saldo anterior cuando se selecciona otra orden', () => {
    const anterior = new Subject<ApiResponse<RecepcionCompraSaldoOrden>>();
    const actual = new Subject<ApiResponse<RecepcionCompraSaldoOrden>>();
    recepciones.getSaldoOrden.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    seleccionar(1);
    seleccionar(2);
    anterior.next(respuesta(saldo(1)));
    anterior.complete();
    expect(component.saldo()).toBeNull();
    expect(component.cargandoSaldo()).toBe(true);
    actual.next(respuesta(saldo(2)));
    actual.complete();
    expect(component.saldo()?.ordenCompraId).toBe(2);
    expect(component.detalles.length).toBe(1);
    expect(component.detalle(0).getRawValue().ordenCompraDetalleId).toBe(20);
  });
  it('no permite guardar con saldo rechazado o de otra orden', () => {
    recepciones.getSaldoOrden.mockReturnValueOnce(of(respuesta(saldo(1), false))).mockReturnValueOnce(of(respuesta(saldo(1))));
    seleccionar(1);
    expect(component.saldo()).toBeNull();
    seleccionar(2);
    expect(component.saldo()).toBeNull();
    component.guardar();
    expect(recepciones.create).not.toHaveBeenCalled();
  });
  it('conserva los datos al rechazar el guardado y no duplica solicitudes', () => {
    recepciones.getSaldoOrden.mockReturnValue(of(respuesta(saldo(2))));
    seleccionar(2);
    component.detalle(0).patchValue({ almacenId: 1, cantidadRecibida: 3 });
    const resultado = new Subject<ReturnType<typeof respuesta<null>>>();
    recepciones.create.mockReturnValue(resultado);
    component.guardar();
    component.guardar();
    expect(recepciones.create).toHaveBeenCalledTimes(1);
    resultado.next(respuesta(null, false, 'Recepción rechazada.'));
    resultado.complete();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.guardando()).toBe(false);
    expect(component.detalle(0).getRawValue().cantidadRecibida).toBe(3);
    expect(component.error()).toBe('Recepción rechazada.');
    permisos.puede.mockReturnValue(false);
    component.guardar();
    expect(recepciones.create).toHaveBeenCalledTimes(1);
  });
  it('reutiliza la clave de idempotencia de un payload después de una respuesta perdida', () => {
    recepciones.getSaldoOrden.mockReturnValue(of(respuesta(saldo(2))));
    seleccionar(2);
    component.detalle(0).patchValue({ almacenId: 1, cantidadRecibida: 3 });
    recepciones.create.mockReturnValue(throwError(() => new Error('transporte')));
    component.guardar();
    component.guardar();
    expect(recepciones.create).toHaveBeenCalledTimes(2);
    const [payload, clave] = recepciones.create.mock.calls[0];
    expect(typeof clave).toBe('string');
    expect(recepciones.create.mock.calls[1]).toEqual([payload, clave]);
    component.detalle(0).patchValue({ cantidadRecibida: 2 });
    component.guardar();
    expect(recepciones.create.mock.calls[2][1]).not.toBe(clave);
    component.detalle(0).patchValue({ cantidadRecibida: 3 });
    component.guardar();
    expect(recepciones.create.mock.calls[3]).toEqual([payload, clave]);
    expect(router.navigate).not.toHaveBeenCalled();
  });

});
