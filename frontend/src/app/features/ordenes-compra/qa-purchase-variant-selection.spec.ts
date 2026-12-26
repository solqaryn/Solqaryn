import {FormatoRegionalService} from "../../shared/localizacion/formato-regional.service";
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ProductoService } from '../../services/producto.service';
import { OrdenCompraService } from '../../services/orden-compra.service';
import { SolicitudCompraService } from '../../services/solicitud-compra.service';
import { ProveedorService } from '../../services/proveedor.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { OrdenCompraFormComponent } from './orden-compra-form.component';
import { SolicitudesCompraShellComponent } from '../solicitudes-compra/solicitudes-compra-shell.component';

describe('QA: selección vigente de variantes en solicitudes y órdenes', () => {
  const contexto = {empresaId:1,usuarioId:2,rolId:3};
  const tenant = {contextoVerificado:()=>contexto};
  const producto = { getVariantes: vi.fn() };
  const orden = { create: vi.fn(), update: vi.fn() };
  const solicitud = { create: vi.fn(), update: vi.fn() };
  const confirmar=vi.fn().mockResolvedValue(true);
  const alertas={confirmar};
  const router = { navigate: vi.fn(async () => true) };
  const respuesta = (id: number, productoId: number, activo = true) => ({
    success: true, data: [{ id, productoId, activo, eliminado: false }]
  });
  let oc: OrdenCompraFormComponent;
  let sc: SolicitudesCompraShellComponent;

  beforeEach(() => {
    TestBed.resetTestingModule();
    vi.resetAllMocks();confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({ providers: [FormBuilder,{provide:TenantContextService,useValue:tenant},{provide:PermisosRuntimeService,useValue:{puede:()=>true}},{provide:AppAlertService,useValue:alertas}] });
    TestBed.inject(FormatoRegionalService).activar("empresa:1","es-HN","America/Tegucigalpa","HNL",2);
    oc = TestBed.runInInjectionContext(() => new OrdenCompraFormComponent(
      {} as ActivatedRoute, router as unknown as Router, orden as unknown as OrdenCompraService,
      {} as ProveedorService, solicitud as unknown as SolicitudCompraService, producto as unknown as ProductoService));
    oc.loading.set(false); // Unit context represents an already loaded editor.
    oc.agregarLinea();
    oc.form.controls.proveedorId.setValue(1);
    sc = TestBed.runInInjectionContext(()=>new SolicitudesCompraShellComponent(solicitud as unknown as SolicitudCompraService,
      {} as ProveedorService, producto as unknown as ProductoService,
      { puede: () => true } as unknown as PermisosRuntimeService, {} as ActivatedRoute,
      router as unknown as Router, alertas as unknown as AppAlertService,tenant as unknown as TenantContextService));
    sc.modoFormulario.set('nueva');
    sc.agregarLinea();
  });

  afterEach(() => { oc?.ngOnDestroy(); sc?.ngOnDestroy(); TestBed.resetTestingModule(); });

  it('orden: cancela la respuesta anterior, bloquea durante carga y filtra pertenencia', async () => {
    const vieja = new Subject<ReturnType<typeof respuesta>>(), nueva = new Subject<ReturnType<typeof respuesta>>();
    producto.getVariantes.mockReturnValueOnce(vieja).mockReturnValueOnce(nueva);
    const linea = oc.detalles.at(0);
    expect(linea.controls.productoVarianteId.disabled).toBe(true);
    linea.controls.productoId.setValue(1); oc.productoCambiado(0);
    linea.controls.productoId.setValue(2); oc.productoCambiado(0);
    vieja.next(respuesta(11, 1)); vieja.complete();
    expect(oc.cargandoVariantes()).toBe(true);
    expect(linea.controls.productoVarianteId.disabled).toBe(true);
    expect(oc.variantesPorLinea()[0]).toEqual([]);
    await oc.guardar(); expect(orden.create).not.toHaveBeenCalled();
    nueva.next({ success: true, data: [...respuesta(22, 2).data, ...respuesta(11, 1).data, ...respuesta(23, 2, false).data] });
    nueva.complete();
    expect(oc.cargandoVariantes()).toBe(false);
    expect(linea.controls.productoVarianteId.enabled).toBe(true);
    expect(oc.variantesPorLinea()[0].map(v => v.id)).toEqual([22]);
    linea.controls.productoVarianteId.setValue(11);
    await oc.guardar(); expect(orden.create).not.toHaveBeenCalled();
  });

  it('orden: eliminar una línea no traslada su respuesta a la siguiente', () => {
    const anterior = new Subject<ReturnType<typeof respuesta>>(), siguiente = new Subject<ReturnType<typeof respuesta>>();
    producto.getVariantes.mockReturnValueOnce(anterior).mockReturnValueOnce(siguiente);
    oc.detalles.at(0).controls.productoId.setValue(1); oc.productoCambiado(0);
    oc.agregarLinea();
    oc.detalles.at(1).controls.productoId.setValue(2); oc.productoCambiado(1);
    oc.eliminarLinea(0);
    anterior.next(respuesta(11, 1)); anterior.complete();
    siguiente.next(respuesta(22, 2)); siguiente.complete();
    expect(oc.detalles.length).toBe(1);
    expect(oc.variantesPorLinea().map(v => v.map(x => x.id))).toEqual([[22]]);
    expect(oc.cargandoVariantes()).toBe(false);
  });

  it('orden: rechazo de catálogo y recuperación sin opciones obsoletas', async () => {
    producto.getVariantes.mockReturnValueOnce(of(respuesta(11, 1)))
      .mockReturnValueOnce(of({ success: false, data: respuesta(11, 1).data }))
      .mockReturnValueOnce(of(respuesta(22, 2)));
    const linea = oc.detalles.at(0);
    linea.controls.productoId.setValue(1); oc.productoCambiado(0);
    linea.controls.productoVarianteId.setValue(11);
    linea.controls.productoId.setValue(2); oc.productoCambiado(0);
    expect(linea.controls.productoVarianteId.value).toBeNull();
    expect(oc.variantesPorLinea()[0]).toEqual([]);
    expect(oc.error()).toContain('No fue posible cargar');
    expect(oc.variantesFallidas()).toBe(true);
    expect(linea.controls.productoVarianteId.disabled).toBe(true);
    await oc.guardar(); expect(orden.create).not.toHaveBeenCalled();
    oc.reintentarVariantes(0);
    expect(oc.variantesPorLinea()[0].map(v => v.id)).toEqual([22]);
    expect(oc.error()).toBeNull();
    expect(oc.variantesFallidas()).toBe(false);
    expect(linea.controls.productoVarianteId.enabled).toBe(true);
    linea.controls.productoVarianteId.setValue(22);
    orden.create.mockReturnValue(of({ success: false, message: 'Prueba sin persistencia' }));
    await oc.guardar();
    expect(orden.create).toHaveBeenCalledWith(expect.objectContaining({ detalles: [expect.objectContaining({ productoId: 2, productoVarianteId: 22 })] }), expect.any(String));
  });

  it('solicitud: respuesta anterior no cambia opciones ni desbloquea la carga vigente', async () => {
    const vieja = new Subject<ReturnType<typeof respuesta>>(), nueva = new Subject<ReturnType<typeof respuesta>>();
    producto.getVariantes.mockReturnValueOnce(vieja).mockReturnValueOnce(nueva);
    const linea = sc.lineas[0];
    linea.productoId = 1; sc.productoCambiado(linea);
    linea.productoId = 2; sc.productoCambiado(linea);
    vieja.next(respuesta(11, 1)); vieja.complete();
    expect(linea.cargandoVariantes).toBe(true);
    expect(linea.variantes).toEqual([]);
    await sc.guardar(); expect(solicitud.create).not.toHaveBeenCalled();
    nueva.next({ success: true, data: [...respuesta(22, 2).data, ...respuesta(11, 1).data, ...respuesta(23, 2, false).data] });
    nueva.complete();
    expect(linea.cargandoVariantes).toBe(false);
    expect(linea.variantes.map(v => v.id)).toEqual([22]);
    linea.productoVarianteId = 11;
    await sc.guardar(); expect(solicitud.create).not.toHaveBeenCalled();
  });

  it('solicitud: cancelar línea y destruir impiden errores tardíos', () => {
    const anterior = new Subject<ReturnType<typeof respuesta>>(), siguiente = new Subject<ReturnType<typeof respuesta>>();
    producto.getVariantes.mockReturnValueOnce(anterior).mockReturnValueOnce(siguiente);
    const vieja = sc.lineas[0];
    vieja.productoId = 1; sc.productoCambiado(vieja);
    sc.agregarLinea();
    const nueva = sc.lineas[1];
    nueva.productoId = 2; sc.productoCambiado(nueva);
    sc.quitarLinea(0);
    anterior.error(new Error('tardía'));
    expect(sc.formError()).toBeNull();
    expect(nueva.cargandoVariantes).toBe(true);
    sc.ngOnDestroy();
    siguiente.next(respuesta(22, 2)); siguiente.complete();
    expect(nueva.variantes).toEqual([]);
    expect(nueva.cargandoVariantes).toBe(false);
  });

  it('solicitud: rechaza envoltorio inválido y admite recuperación vigente', async () => {
    const linea = sc.lineas[0];
    producto.getVariantes.mockReturnValueOnce(of({ success: false, data: respuesta(11, 1).data }))
      .mockReturnValueOnce(of(respuesta(22, 2)));
    linea.productoId = 2;
    sc.productoCambiado(linea);
    expect(linea.variantes).toEqual([]);
    expect(sc.formError()).toContain('No fue posible cargar');
    expect(linea.errorVariantes).toBe(true);
    expect(sc.variantesFallidas()).toBe(true);
    await sc.guardar(); expect(solicitud.create).not.toHaveBeenCalled();
    sc.reintentarVariantes(linea);
    expect(linea.variantes.map(v => v.id)).toEqual([22]);
    expect(sc.formError()).toBeNull();
    expect(linea.cargandoVariantes).toBe(false);
    expect(sc.variantesFallidas()).toBe(false);
    linea.productoVarianteId = 22;
    solicitud.create.mockReturnValue(of({ success: false, message: 'Prueba sin persistencia' }));
    await sc.guardar();
    expect(solicitud.create).toHaveBeenCalledWith(expect.objectContaining({ detalles: [expect.objectContaining({ productoId: 2, productoVarianteId: 22 })] }));
  });

  it('orden: un fallo de transporte no equivale a catálogo vacío y se recupera sin variante', async () => {
    const pendiente = new Subject<ReturnType<typeof respuesta>>();
    producto.getVariantes.mockReturnValueOnce(pendiente).mockReturnValueOnce(of({ success: true, data: [] }));
    const linea = oc.detalles.at(0);
    linea.controls.productoId.setValue(3); oc.productoCambiado(0);
    pendiente.error(new Error('transporte'));
    expect(oc.cargandoVariantes()).toBe(false);
    expect(oc.variantesFallidas()).toBe(true);
    await oc.guardar(); expect(orden.create).not.toHaveBeenCalled();
    oc.reintentarVariantes(0);
    expect(oc.variantesFallidas()).toBe(false);
    expect(linea.controls.productoVarianteId.enabled).toBe(true);
    expect(oc.variantesPorLinea()[0]).toEqual([]);
    orden.create.mockReturnValue(of({ success: false, message: 'Prueba sin persistencia' }));
    await oc.guardar();
    expect(orden.create).toHaveBeenCalledWith(expect.objectContaining({ detalles: [expect.objectContaining({ productoId: 3, productoVarianteId: null })] }), expect.any(String));
  });

  it('solicitud: conserva el fallo por línea hasta eliminarla o recuperar su consulta', async () => {
    const pendiente = new Subject<ReturnType<typeof respuesta>>();
    producto.getVariantes.mockReturnValueOnce(pendiente).mockReturnValueOnce(of({ success: true, data: [] }));
    const primera = sc.lineas[0];
    primera.productoId = 1; sc.productoCambiado(primera);
    pendiente.error(new Error('transporte'));
    expect(primera.errorVariantes).toBe(true);
    sc.agregarLinea();
    const segunda = sc.lineas[1];
    segunda.productoId = 2; sc.productoCambiado(segunda);
    expect(segunda.errorVariantes).toBe(false);
    expect(sc.variantesFallidas()).toBe(true);
    await sc.guardar(); expect(solicitud.create).not.toHaveBeenCalled();
    sc.quitarLinea(0);
    expect(sc.variantesFallidas()).toBe(false);
    solicitud.create.mockReturnValue(of({ success: false, message: 'Prueba sin persistencia' }));
    await sc.guardar();
    expect(solicitud.create).toHaveBeenCalledWith(expect.objectContaining({ detalles: [expect.objectContaining({ productoId: 2, productoVarianteId: null })] }));
  });
});
