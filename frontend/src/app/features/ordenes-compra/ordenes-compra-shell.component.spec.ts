import { TestBed } from '@angular/core/testing';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Observable, of, Subject, throwError } from 'rxjs';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import type { OrdenCompra } from '../../core/models/orden-compra.model';
import type { Proveedor } from '../../core/models/proveedor.model';
import { OrdenesCompraShellComponent } from './ordenes-compra-shell.component';

const orden: OrdenCompra = { id: 9, numeroOrden: 'OC-009', estado: 'Borrador', proveedorId: 3, proveedorNombre: 'Proveedor QA', moneda: 'HNL', subtotal: 100, descuento: 0, impuesto: 0, total: 100, detalles: [] };
const paged = (items: OrdenCompra[]): ApiResponse<PagedResult<OrdenCompra>> => ({ success: true, message: '', errors: [], data: { items, totalCount: items.length, page: 1, pageSize: 10, totalPages: items.length ? 1 : 0 } });
const catalogo = (data: Proveedor[]): ApiResponse<Proveedor[]> => ({ success: true, message: '', errors: [], data });

function crear() {
  const service = {
    getPaged: vi.fn<() => Observable<ApiResponse<PagedResult<OrdenCompra>>>>(() => of(paged([orden]))),
    getById: vi.fn<(id: number) => Observable<ApiResponse<OrdenCompra>>>(() => of({ success: true, message: '', errors: [], data: orden })),
    enviarAprobacion: vi.fn<(id: number) => Observable<ApiResponse<OrdenCompra>>>(() => of({ success: true, message: '', errors: [], data: { ...orden, estado: 'PendienteAprobacion' } }))
  };
  const proveedores = { getActivos: vi.fn<() => Observable<ApiResponse<Proveedor[]>>>(() => of(catalogo([]))) };
  const contexto={empresaId:1,usuarioId:2,rolId:3},confirmar=vi.fn().mockResolvedValue(true),router={navigate:vi.fn().mockResolvedValue(true)};
  const permisos={puede:vi.fn((_modulo:string,_accion:string)=>true)};
  TestBed.configureTestingModule({providers:[{provide:TenantContextService,useValue:{contextoVerificado:()=>contexto}},{provide:PermisosRuntimeService,useValue:permisos},{provide:AppAlertService,useValue:{confirmar}}]});
  const component = TestBed.runInInjectionContext(()=>new OrdenesCompraShellComponent(
    service as unknown as ConstructorParameters<typeof OrdenesCompraShellComponent>[0],
    proveedores as unknown as ConstructorParameters<typeof OrdenesCompraShellComponent>[1],
    router as unknown as ConstructorParameters<typeof OrdenesCompraShellComponent>[2],
    permisos as unknown as ConstructorParameters<typeof OrdenesCompraShellComponent>[3],
    { confirmar: async () => true } as unknown as ConstructorParameters<typeof OrdenesCompraShellComponent>[4]
  ));
  return { component, service, proveedores, confirmar, router, permisos };
}

describe('QA — Órdenes de compra: estados internos de consulta', () => {
  it('retira datos anteriores, rechaza respuestas incompletas y conserva el filtro al recuperar', () => {
    const { component, service } = crear();
    component.ngOnInit();
    expect(component.ordenes()).toEqual([orden]);
    const pendiente = new Subject<ApiResponse<PagedResult<OrdenCompra>>>();
    service.getPaged.mockReturnValueOnce(pendiente);
    component.cargar();
    expect(component.loading()).toBe(true);
    expect(component.ordenes()).toEqual([]);
    expect(component.totalCount()).toBe(0);
    component.numero = orden.numeroOrden;
    service.getPaged.mockReturnValueOnce(of({ ...paged([orden]), success: false }));
    component.aplicarFiltros();
    expect(pendiente.observed).toBe(false);
    expect(component.error()).toBeTruthy();
    expect(component.loading()).toBe(false);
    const malformada = { ...paged([]), data: { ...paged([]).data, items: {} } };
    service.getPaged.mockReturnValueOnce(of(malformada as unknown as ApiResponse<PagedResult<OrdenCompra>>));
    component.cargar();
    expect(component.error()).toBeTruthy();
    expect(component.ordenes()).toEqual([]);
    service.getPaged.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.cargar();
    expect(component.error()).toBeTruthy();
    service.getPaged.mockReturnValueOnce(of(paged([])));
    component.cargar();
    expect(component.error()).toBeNull();
    expect(component.ordenes()).toEqual([]);
    expect(component.loading()).toBe(false);
    component.cargar();
    expect(component.error()).toBeNull();
    expect(component.ordenes()).toEqual([orden]);
    expect(component.totalCount()).toBe(1);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ numero: orden.numeroOrden }));
    component.ngOnDestroy();
  });

  it('separa catálogo de proveedores, preserva selección y cancela al destruir', () => {
    const { component, service, proveedores } = crear();
    const pendiente = new Subject<ApiResponse<Proveedor[]>>();
    proveedores.getActivos.mockReturnValueOnce(pendiente);
    component.ngOnInit();
    expect(component.proveedoresLoading()).toBe(true);
    expect(component.ordenes()).toEqual([orden]);
    component.proveedorId = 3;
    proveedores.getActivos.mockReturnValueOnce(of({ ...catalogo([]), success: false }));
    component.cargarProveedores();
    expect(pendiente.observed).toBe(false);
    expect(component.proveedoresError()).toBeTruthy();
    expect(component.proveedores()).toEqual([]);
    expect(component.error()).toBeNull();
    expect(component.ordenes()).toEqual([orden]);
    proveedores.getActivos.mockReturnValueOnce(of({ ...catalogo([]), data: {} } as unknown as ApiResponse<Proveedor[]>));
    component.cargarProveedores();
    expect(component.proveedoresError()).toBeTruthy();
    proveedores.getActivos.mockReturnValueOnce(of(catalogo([])));
    component.cargarProveedores();
    expect(component.proveedoresError()).toBeNull();
    expect(component.proveedores()).toEqual([]);
    const proveedor = { id: 3, nombre: 'Proveedor QA', activo: true } as Proveedor;
    proveedores.getActivos.mockReturnValueOnce(of(catalogo([proveedor])));
    component.cargarProveedores();
    expect(component.proveedores()).toEqual([proveedor]);
    expect(component.proveedoresLoading()).toBe(false);
    expect(component.proveedorId).toBe(3);
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    const final = new Subject<ApiResponse<Proveedor[]>>();
    proveedores.getActivos.mockReturnValueOnce(final);
    component.cargarProveedores();
    component.ngOnDestroy();
    expect(final.observed).toBe(false);
  });
});

describe('QA — Órdenes de compra: recuperación de detalle y reconciliación tras acciones', () => {
  it('rechaza un detalle ajeno a la identidad pedida, recupera el mismo id y limpia al cerrar', () => {
    const { component, service } = crear();
    service.getById.mockReturnValueOnce(of({ success: true, message: '', errors: [], data: { ...orden, id: 10 } }));
    component.verDetalle(9);
    expect(component.detalle()).toBeNull();
    expect(component.detalleError()).toBeTruthy();
    expect(component.detalleId()).toBe(9);
    service.getById.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.reintentarDetalle();
    expect(component.detalle()).toBeNull();
    expect(component.detalleError()).toBeTruthy();
    component.reintentarDetalle();
    expect(service.getById.mock.calls).toEqual([[9], [9], [9]]);
    expect(component.detalle()).toEqual(orden);
    expect(component.detalleError()).toBeNull();
    component.cerrarDetalle();
    component.reintentarDetalle();
    expect(service.getById).toHaveBeenCalledTimes(3);
    expect(component.detalleId()).toBeNull();
    component.ngOnDestroy();
  });

  it('reconsulta filtros, total y página tras enviar, preservando el detalle actualizado', async () => {
    const { component, service } = crear();
    component.estado = 'Borrador';
    component.proveedorId = 3;
    component.page = 2;
    component.verDetalle(9);
    service.getPaged.mockReturnValueOnce(of(paged([])));
    await component.enviarAprobacion(orden);
    expect(service.enviarAprobacion).toHaveBeenCalledExactlyOnceWith(9);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, estado: 'Borrador', proveedorId: 3 }));
    expect(component.ordenes()).toEqual([]);
    expect(component.totalCount()).toBe(0);
    expect(component.detalle()?.estado).toBe('PendienteAprobacion');
    expect(component.accionLoading()).toBe(false);
    component.ngOnDestroy();
  });
  it('rechaza una página con registros duplicados o identidad de página ajena', () => {
    const { component, service } = crear();
    component.ngOnInit();
    service.getPaged.mockReturnValueOnce(of(paged([orden, orden])));
    component.cargar();
    expect(component.error()).toBeTruthy();
    expect(component.ordenes()).toEqual([]);
    service.getPaged.mockReturnValueOnce(of({ ...paged([orden]), data: { ...paged([orden]).data, page: 2 } }));
    component.cargar();
    expect(component.error()).toBeTruthy();
    component.cargar();
    expect(component.error()).toBeNull();
    expect(component.ordenes()).toEqual([orden]);
    component.ngOnDestroy();
  });

  it('conserva el detalle mientras una acción está pendiente y exige lectura ante respuesta ajena', async () => {
    const { component, service } = crear();
    component.verDetalle(9);
    const pendiente = new Subject<ApiResponse<OrdenCompra>>();
    service.enviarAprobacion.mockReturnValueOnce(pendiente);
    await component.enviarAprobacion(orden);
    component.aplicarFiltros();
    component.cerrarDetalle();
    expect(component.detalleId()).toBe(9);
    expect(component.detalle()).toEqual(orden);
    expect(pendiente.observed).toBe(true);
    pendiente.next({ success: true, message: '', errors: [], data: { ...orden, id: 10, estado: 'PendienteAprobacion' } });
    pendiente.complete();
    expect(component.detalle()).toBeNull();
    expect(component.detalleError()).toContain('verificar el resultado');
    await component.enviarAprobacion(orden);
    expect(service.enviarAprobacion).toHaveBeenCalledTimes(1);
    component.reintentarDetalle();
    expect(component.detalle()).toEqual(orden);
    component.ngOnDestroy();
  });

  it('abre alta o edición vigente directamente sin confirmación y rechaza registro ajeno o permiso revocado',async()=>{
    const {component,confirmar,router,permisos}=crear();component.ngOnInit();
    await component.nuevaOrden();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/ordenes-compra/nueva']);
    router.navigate.mockClear();
    await component.editarOrden(999);
    expect(router.navigate).not.toHaveBeenCalled();
    permisos.puede.mockReturnValue(false);
    await component.nuevaOrden();
    await component.editarOrden(orden.id);
    expect(router.navigate).not.toHaveBeenCalled();
    permisos.puede.mockReturnValue(true);
    await component.editarOrden(orden.id);
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/ordenes-compra',orden.id,'editar']);
    expect(confirmar).not.toHaveBeenCalled();
    component.ngOnDestroy();
  });

});
