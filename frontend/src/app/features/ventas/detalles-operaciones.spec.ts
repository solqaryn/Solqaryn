import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, of, Subject, throwError, EMPTY } from 'rxjs';
import { CompraDetailComponent } from '../compras/compra-detail.component';
import { VentaDetailComponent } from './venta-detail.component';
import { CompraService } from '../../services/compra.service';
import { VentaService } from '../../services/venta.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { compraDetalleValido, ventaDetalleValido, documentosCompraValidos } from '../../shared/detalle-documental/detalle-operacion';
import type { Compra, CompraDocumento } from '../../core/models/compra.model';
import type { Venta } from '../../core/models/venta.model';

const base = { fecha: '2026-12-10T00:00:00Z', fechaCreacion: '2026-12-10T00:00:00Z', estado: 'Borrador', estadoPago: 'Pendiente',
  metodoPago: 'Efectivo', subtotal: 10, descuento: 0, impuesto: 0, total: 10, impuestosAplicados: [],
  detalles: [{ id: 1, productoId: 3, productoNombre: 'Producto QA', productoMarca: '', productoModelo: '', cantidad: 1, subtotal: 10, costoUnitario: 10, precioUnitario: 10, utilidadBruta: 0 }] };
const compra = (id: number) => ({ ...base, id, numeroCompra: 'COM-' + id, proveedorNombre: 'Proveedor QA' }) as Compra;
const venta = (id: number) => ({ ...base, id, numeroVenta: 'VEN-' + id, clienteNombre: 'Cliente QA', importeBruto: 10, importeProductos: 10,
  costoEnvio: 0, envioExonerado: true, costoTotal: 10, utilidadBruta: 0, descuentosAplicados: [] }) as Venta;
const documento: CompraDocumento = { id: 5, compraId: 1, nombreOriginal: 'comprobante.pdf', contentType: 'application/pdf', sizeBytes: 10, esImagen: false, fechaCreacion: base.fecha };
const ok = <T>(data: T) => ({ success: true, data, message: '', errors: [] });

describe('Validación de detalle comercial', () => {
  it('rechaza importes, identidades, impuestos y líneas incoherentes', () => {
    expect(compraDetalleValido(compra(1))).toBe(true);
    expect(ventaDetalleValido(venta(1))).toBe(true);
    expect(compraDetalleValido({ ...compra(1), detalles: [compra(1).detalles[0], compra(1).detalles[0]] })).toBe(false);
    expect(ventaDetalleValido({ ...venta(1), total: -1 })).toBe(false);
    expect(ventaDetalleValido({ ...venta(1), facturaId: 0 })).toBe(false);
    expect(compraDetalleValido({ ...compra(1), fecha: 'inválida' })).toBe(false);
  });
  it('rechaza comprobantes de otra compra, duplicados y tipos incompatibles', () => {
    expect(documentosCompraValidos([documento], 1)).toBe(true);
    expect(documentosCompraValidos([documento], 2)).toBe(false);
    expect(documentosCompraValidos([documento, documento], 1)).toBe(false);
    expect(documentosCompraValidos([{ ...documento, contentType: 'text/html' }], 1)).toBe(false);
  });
});

for (const tipo of ['compras','ventas'] as const) describe('Detalle de ' + tipo, () => {
  const contexto = signal({ empresaId: 1 });
  const permiso = signal(true);
  const params = new BehaviorSubject(convertToParamMap({id: '1'}));
  const servicio = { getById: vi.fn(), confirmar: vi.fn(), anular: vi.fn(), deleteBorrador: vi.fn(), getDocumentos: vi.fn(), eliminarDocumento: vi.fn() };
  const alertas = { confirmar: vi.fn() };
  const router = { navigate: vi.fn() };
  const dialog = { open: vi.fn() };
  let c: CompraDetailComponent | VentaDetailComponent;
  const registro = (id: number) => tipo === 'compras' ? compra(id) : venta(id);
  const actual = () => c instanceof CompraDetailComponent ? c.compra() : c.venta();
  beforeEach(() => {
    vi.resetAllMocks();
    contexto.set({ empresaId: 1 }); permiso.set(true); params.next(convertToParamMap({id: '1'}));
    servicio.getById.mockImplementation((id: number) => of(ok(registro(id))));
    servicio.getDocumentos.mockReturnValue(of(ok([documento])));
    alertas.confirmar.mockResolvedValue(true);
    dialog.open.mockReturnValue({ afterClosed: () => of('Motivo QA') });
    TestBed.configureTestingModule({providers: [
      {provide: tipo === 'compras' ? CompraService : VentaService, useValue: servicio},
      {provide: TenantContextService, useValue: {contextoVerificado: contexto}},
      {provide: PermisosRuntimeService, useValue: {puede: () => permiso(), esAdministrador: () => permiso()}},
      {provide: AppAlertService, useValue: alertas},
      {provide: ActivatedRoute, useValue: {paramMap: params}},
      {provide: Router, useValue: router}, {provide: MatDialog, useValue: dialog},
      {provide: MatSnackBar, useValue: {open: vi.fn()}}
    ]});
    c = TestBed.runInInjectionContext(() => tipo === 'compras' ? new CompraDetailComponent() : new VentaDetailComponent());
    c.ngOnInit();
  });
  it('cancela la consulta anterior y rechaza una respuesta con otro ID', () => {
    const pendiente = new Subject<ReturnType<typeof ok<Compra | Venta>>>();
    servicio.getById.mockReturnValueOnce(pendiente);
    c.cargar();
    params.next(convertToParamMap({id:'2'}));
    expect(pendiente.observed).toBe(false);
    pendiente.next(ok(registro(1)));
    expect(actual()?.id).toBe(2);
    servicio.getById.mockReturnValueOnce(of(ok(registro(1))));
    c.cargar();
    expect(actual()).toBeNull();
    expect(c.errorConsulta()).toBeTruthy();
    c.cargar();
    expect(actual()?.id).toBe(2);
  });
  it('no confirma una transición rechazada ni reenvía sin reconciliar', async () => {
    servicio.confirmar.mockReturnValueOnce(of({...ok(registro(1)), success:false}));
    await c.confirmar();
    expect(actual()).toBeNull();
    expect(c.errorConsulta()).toContain('verificar el resultado');
    await c.confirmar();
    expect(servicio.confirmar).toHaveBeenCalledTimes(1);
    c.cargar();
    expect(actual()?.estado).toBe('Borrador');
  });
  it('exige persistencia de la transición y el estado esperado', async () => {
    const confirmada = {...registro(1), estado:'Confirmada' as const};
    servicio.confirmar.mockReturnValue(of(ok(confirmada)));
    await c.confirmar();
    expect(actual()).toBeNull();
    c.cargar();
    servicio.getById.mockReturnValueOnce(of(ok(confirmada)));
    await c.confirmar();
    expect(actual()?.estado).toBe('Confirmada');
    expect(c.procesando()).toBe(false);
  });
  it('serializa acciones y no escribe tras un cambio de empresa en la confirmación', async () => {
    let resolver!: (v: boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => {resolver = r;}));
    const p = c.confirmar();
    await c.eliminarBorrador();
    expect(alertas.confirmar).toHaveBeenCalledTimes(1);
    contexto.set({empresaId:2}); resolver(true); await p;
    expect(servicio.confirmar).not.toHaveBeenCalled();
    expect(servicio.deleteBorrador).not.toHaveBeenCalled();
    expect(actual()).toBeNull();
    expect(c.puedeConfirmar()).toBe(false);
  });
  it('solo navega al eliminar tras comprobar que el registro ya no está disponible', async () => {
    servicio.deleteBorrador.mockReturnValue(of(ok({})));
    await c.eliminarBorrador();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(actual()).toBeNull();
    c.cargar();
    servicio.getById.mockReturnValueOnce(throwError(() => ({status:404})));
    await c.eliminarBorrador();
    expect(router.navigate).toHaveBeenCalledWith(['/' + tipo]);
  });
  it('distingue consulta sin emisión y revocación de permiso', () => {
    servicio.getById.mockReturnValueOnce(EMPTY);
    c.cargar();
    expect(c.loading()).toBe(false);
    expect(c.errorConsulta()).toBeTruthy();
    c.cargar(); permiso.set(false);
    expect(actual()).toBeNull();
    expect(c.reintentable()).toBe(false);
  });
  if (tipo === 'compras') it('recupera el mismo retiro aunque el registro ya no aparezca en la lista', async () => {
    const component = c as CompraDetailComponent;
    servicio.eliminarDocumento.mockReturnValueOnce(throwError(() => ({status:503})));
    await component.eliminarDocumento(documento);
    expect(component.retiroPorConfirmar()?.documentoId).toBe(5);
    expect(servicio.eliminarDocumento).toHaveBeenCalledTimes(1);
    servicio.getDocumentos.mockReturnValue(of(ok([])));
    component.cargarDocumentos();
    expect(component.documentos()).toEqual([]);
    servicio.eliminarDocumento.mockReturnValueOnce(of(ok({})));
    await component.reintentarRetiroDocumento();
    expect(servicio.eliminarDocumento).toHaveBeenLastCalledWith(1,5);
    expect(servicio.eliminarDocumento).toHaveBeenCalledTimes(2);
    expect(component.retiroPorConfirmar()).toBeNull();
  });
  if (tipo === 'compras') it('no recupera un retiro tras cambiar de empresa', async () => {
    const component = c as CompraDetailComponent;
    servicio.eliminarDocumento.mockReturnValueOnce(throwError(() => ({status:503})));
    await component.eliminarDocumento(documento);
    contexto.set({empresaId:2});
    expect(component.retiroPorConfirmar()).toBeNull();
    await component.reintentarRetiroDocumento();
    expect(servicio.eliminarDocumento).toHaveBeenCalledTimes(1);
  });
  if (tipo === 'compras') it('rechaza comprobantes ajenos y exige lectura posterior al retiro', async () => {
    const component = c as CompraDetailComponent;
    await component.eliminarDocumento({...documento, id:99});
    expect(servicio.eliminarDocumento).not.toHaveBeenCalled();
    servicio.eliminarDocumento.mockReturnValue(of(ok({})));
    await component.eliminarDocumento(documento);
    expect(component.documentosError()).toBeTruthy();
    expect(component.documentos()).toEqual([]);
    component.cargarDocumentos();
    servicio.getDocumentos.mockReturnValueOnce(of(ok([])));
    await component.eliminarDocumento(documento);
    expect(component.documentosError()).toBeNull();
    expect(component.documentos()).toEqual([]);
  });
});
