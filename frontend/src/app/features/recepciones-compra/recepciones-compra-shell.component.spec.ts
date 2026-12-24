import { TestBed } from '@angular/core/testing';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Observable, of, Subject, throwError } from 'rxjs';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import type { RecepcionCompra } from '../../core/models/recepcion-compra.model';
import { describe, expect, it, vi } from 'vitest';
import { RecepcionesCompraShellComponent } from './recepciones-compra-shell.component';

const recepcion: RecepcionCompra = { id: 41, numeroRecepcion: 'RC-041', ordenCompraId: 8, estado: 'Recibida', cantidadRecibidaTotal: 2, cantidadAceptadaTotal: 2, cantidadDanadaTotal: 0, cantidadFaltanteTotal: 0, cantidadSobranteTotal: 0, detalles: [] };
const respuesta = (items: RecepcionCompra[]): ApiResponse<PagedResult<RecepcionCompra>> => ({ success: true, message: '', errors: [], data: { items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0 } });

describe('RecepcionesCompraShellComponent RBAC y estados de consulta', () => {
  function crear(permisos: string[]) {
    const service = {
      getPaged: vi.fn<() => Observable<ApiResponse<PagedResult<RecepcionCompra>>>>(() => of(respuesta([])))
    };
    const router = { navigate: vi.fn(() => Promise.resolve(true)) };
    const runtime = {
      puede: vi.fn((modulo: string, accion: string) => permisos.includes(`${modulo}:${accion}`))
    };

    const contexto={empresaId:1,usuarioId:2,rolId:3},confirmar=vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[{provide:TenantContextService,useValue:{contextoVerificado:()=>contexto}},{provide:PermisosRuntimeService,useValue:runtime},{provide:AppAlertService,useValue:{confirmar}}]});
    const component = TestBed.runInInjectionContext(()=>new RecepcionesCompraShellComponent(service as any, router as any, runtime as any));
    return { component, service, router, runtime, confirmar };
  }

  it('no consulta ni navega cuando falta Compras:Ver', () => {
    const { component, service, router } = crear(['Compras:Crear']);

    component.ngOnInit();
    component.verDetalle(41);

    expect(component.puedeVer()).toBe(false);
    expect(component.puedeCrear()).toBe(true);
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('oculta Crear pero permite consultar cuando sólo existe Compras:Ver', () => {
    const { component, service, router } = crear(['Compras:Ver']);

    component.ngOnInit();
    component.nuevaRecepcion();

    expect(component.puedeVer()).toBe(true);
    expect(component.puedeCrear()).toBe(false);
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('pagina de forma explícita sin perder el tamaño solicitado', () => {
    const { component, service } = crear(['Compras:Ver']);
    component.ngOnInit();
    service.getPaged.mockClear();

    service.getPaged.mockReturnValueOnce(of({ ...respuesta([recepcion]), data: { items: [recepcion], page: 3, pageSize: 50, totalCount: 101, totalPages: 3 } }));
    component.cambiarPagina({ pageIndex: 2, pageSize: 50, length: 101, previousPageIndex: 1 });

    expect(component.page).toBe(3);
    expect(component.pageSize).toBe(50);
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(service.getPaged).toHaveBeenCalledWith(expect.objectContaining({ page: 3, pageSize: 50 }));
  });

  it('cancela la lectura anterior y separa error, vacío y recuperación de registros', () => {
    const { component, service } = crear(['Compras:Ver']);
    service.getPaged.mockReturnValueOnce(of(respuesta([recepcion])));
    component.ngOnInit();
    expect(component.recepciones()).toEqual([recepcion]);
    const pendiente = new Subject<ApiResponse<PagedResult<RecepcionCompra>>>();
    service.getPaged.mockReturnValueOnce(pendiente);
    component.cargar();
    expect(component.loading()).toBe(true);
    expect(component.recepciones()).toEqual([]);
    expect(component.totalCount()).toBe(0);
    component.ordenCompraId = recepcion.ordenCompraId;
    service.getPaged.mockReturnValueOnce(of({ ...respuesta([recepcion]), success: false }));
    component.aplicarFiltros();
    expect(pendiente.observed).toBe(false);
    expect(component.error()).toBeTruthy();
    expect(component.recepciones()).toEqual([]);
    expect(component.loading()).toBe(false);
    const malformada = { ...respuesta([]), data: { ...respuesta([]).data, items: {} } };
    service.getPaged.mockReturnValueOnce(of(malformada as unknown as ApiResponse<PagedResult<RecepcionCompra>>));
    component.cargar();
    expect(component.error()).toBeTruthy();
    const llamadas = service.getPaged.mock.calls.length;
    component.cambiarPagina({ pageIndex: 1, pageSize: 20, length: 20 });
    expect(service.getPaged).toHaveBeenCalledTimes(llamadas);
    service.getPaged.mockReturnValueOnce(of(respuesta([])));
    component.cargar();
    expect(component.error()).toBe('');
    expect(component.recepciones()).toEqual([]);
    expect(component.loading()).toBe(false);
    service.getPaged.mockReturnValueOnce(of(respuesta([recepcion])));
    component.cargar();
    expect(component.recepciones()).toEqual([recepcion]);
    expect(component.totalCount()).toBe(1);
    expect(component.ordenCompraId).toBe(8);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ ordenCompraId: 8 }));
    const final = new Subject<ApiResponse<PagedResult<RecepcionCompra>>>();
    service.getPaged.mockReturnValueOnce(final);
    component.cargar();
    component.ngOnDestroy();
    expect(final.observed).toBe(false);
  });

  it('rechaza páginas incorrectas, metadatos inconsistentes y registros duplicados', () => {
    const { component, service } = crear(['Compras:Ver']);
    component.ngOnInit();
    const valida = respuesta([recepcion]);
    for (const error of [
      { ...valida, data: { ...valida.data, page: 2 } },
      { ...valida, data: { ...valida.data, pageSize: 10 } },
      { ...valida, data: { ...valida.data, totalPages: 2 } },
      { ...valida, data: { ...valida.data, totalCount: 2 } },
      respuesta([recepcion, recepcion])
    ]) {
      service.getPaged.mockReturnValueOnce(of(error));
      component.cargar();
      expect(component.error()).toBeTruthy();
      expect(component.recepciones()).toEqual([]);
      expect(component.totalCount()).toBe(0);
      expect(component.loading()).toBe(false);
    }
    service.getPaged.mockReturnValueOnce(of(valida));
    component.cargar();
    expect(component.error()).toBe('');
    expect(component.recepciones()).toEqual([recepcion]);
  });

  it('no amplía la búsqueda con un ID de orden inválido', () => {
    const { component, service } = crear(['Compras:Ver']);
    component.ngOnInit();
    service.getPaged.mockClear();
    for (const id of [0, -1, 1.5, 2147483648]) {
      component.ordenCompraId = id;
      component.aplicarFiltros();
      expect(component.error()).toContain('ID de orden');
      expect(component.recepciones()).toEqual([]);
      expect(component.loading()).toBe(false);
    }
    expect(service.getPaged).not.toHaveBeenCalled();
    component.limpiarFiltros();
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(component.ordenCompraId).toBeNull();
    expect(component.error()).toBe('');
  });

  it('sanitiza el error del backend y no expone detail/message sensibles', () => {
    const { component, service } = crear(['Compras:Ver']);
    service.getPaged.mockImplementation(() => throwError(() => ({
      error: { detail: 'SQLSTATE 23000 tabla_secreta', message: 'stack interno' }
    })) as any);

    component.ngOnInit();

    expect(component.error()).toBe('No fue posible cargar las recepciones de compra.');
    expect(component.error()).not.toContain('SQLSTATE');
    expect(component.error()).not.toContain('stack interno');
  });
  it('rechaza filas fuera de la orden o estado solicitados y conserva la consulta al reintentar', () => {
    const { component, service } = crear(['Compras:Ver']);
    component.ngOnInit();
    component.ordenCompraId = 8;
    component.estado = 'Recibida';
    for (const item of [{ ...recepcion, ordenCompraId: 9 }, { ...recepcion, estado: 'Borrador' as const }, { ...recepcion, cantidadAceptadaTotal: -1 }]) {
      service.getPaged.mockReturnValueOnce(of(respuesta([item])));
      component.aplicarFiltros();
      expect(component.error()).toBeTruthy();
      expect(component.recepciones()).toEqual([]);
    }
    service.getPaged.mockReturnValueOnce(of(respuesta([recepcion])));
    component.cargar();
    expect(component.error()).toBe('');
    expect(component.recepciones()).toEqual([recepcion]);
  });

  it('recupera una página desaparecida sin perder la suscripción nueva', () => {
    const { component, service } = crear(['Compras:Ver']);
    component.ngOnInit();
    const pendiente = new Subject<ApiResponse<PagedResult<RecepcionCompra>>>();
    service.getPaged.mockReturnValueOnce(of({ ...respuesta([]), data: { ...respuesta([]).data, page: 2 } }))
      .mockReturnValueOnce(pendiente);
    component.cambiarPagina({ pageIndex: 1, pageSize: 20, length: 21 });
    expect(component.page).toBe(1);
    expect(component.loading()).toBe(true);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 20 }));
    expect(pendiente.observed).toBe(true);
    pendiente.next(respuesta([recepcion]));
    expect(component.recepciones()).toEqual([recepcion]);
    component.ngOnDestroy();
    expect(pendiente.observed).toBe(false);
  });

  it('no envía fechas imposibles, tamaños, estados o destinos inválidos', () => {
    const { component, service, router } = crear(['Compras:Ver', 'Compras:Crear']);
    component.ngOnInit();
    service.getPaged.mockClear();
    for (const event of [{ pageIndex: -1, pageSize: 20, length: 21 }, { pageIndex: 0.5, pageSize: 20, length: 21 }, { pageIndex: 0, pageSize: 0, length: 21 }]) component.cambiarPagina(event);
    component.desde = '2026-02-30';
    component.aplicarFiltros();
    expect(component.error()).toContain('fechas válidas');
    component.desde = '';
    component.estado = 'Otro';
    component.aplicarFiltros();
    expect(component.error()).toContain('estado');
    expect(service.getPaged).not.toHaveBeenCalled();
    for (const id of [0, -1, 1.5, 2147483648]) component.verDetalle(id);
    expect(router.navigate).not.toHaveBeenCalled();
    component.limpiarFiltros();
    expect(component.error()).toBe('');
    component.verDetalle(41);
    expect(router.navigate).toHaveBeenCalledWith(['/recepciones-compra', 41]);
  });

  it('confirma apertura explícita de recepción y no navega al rechazar',async()=>{
    const {component,router,confirmar}=crear(['Compras:Ver','Compras:Crear']);component.ngOnInit();
    confirmar.mockResolvedValueOnce(false);await component.nuevaRecepcion();expect(router.navigate).not.toHaveBeenCalled();
    await component.nuevaRecepcion();expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/recepciones-compra/nueva']);
  });

});
