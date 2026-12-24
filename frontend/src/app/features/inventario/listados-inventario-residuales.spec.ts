import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, firstValueFrom, of, Subject } from 'rxjs';
import { FormBuilder, UntypedFormBuilder } from '@angular/forms';
import { AjusteFormComponent } from './ajuste-form.component';
import { AjusteDetailComponent } from './ajuste-detail.component';
import { CategoriaService } from '../../services/categoria.service';
import { catalogoPaginadoInventario } from './contexto-listado-inventario';
import { TransferenciaFormComponent } from './transferencia-form.component';
import { ConteoInventarioFormComponent } from './conteo-inventario-form.component';
import { ReservaInventarioFormComponent } from './reserva-inventario-form.component';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import type { AjusteInventario } from '../../core/models/ajuste-inventario.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { AlmacenService } from '../../services/almacen.service';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { MovimientoInventarioService } from '../../services/movimiento-inventario.service';
import { ProductoService } from '../../services/producto.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { AjustesListComponent } from './ajustes-list.component';
import { ExistenciasVarianteListComponent } from './existencias-variante-list.component';
import { MovimientosListComponent } from './movimientos-list.component';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TransferenciaInventarioService } from '../../services/transferencia-inventario.service';
import { ConteoInventarioService } from '../../services/conteo-inventario.service';
import { ReservaInventarioService } from '../../services/reserva-inventario.service';
import { EstadoConteoInventario } from '../../core/models/conteo-inventario.model';
import { TransferenciasListComponent } from './transferencias-list.component';
import { ConteosInventarioListComponent } from './conteos-inventario-list.component';
import { ReservasInventarioListComponent } from './reservas-inventario-list.component';
import { TransferenciaDetailComponent } from './transferencia-detail.component';
import { ConteoInventarioDetailComponent } from './conteo-inventario-detail.component';
import { ReservaInventarioDetailComponent } from './reserva-inventario-detail.component';

const ok = (data: unknown) => ({ success: true, message: 'OK', errors: [], data });
const pagina = (items: unknown[], pageSize: number) => ok({
  items, totalCount: items.length, page: 1, pageSize, totalPages: Math.ceil(items.length / pageSize)
});

describe('QA — inventario: operaciones y dependencias vigentes', () => {
  const contexto = signal<TenantContextoVerificado | null>({
    usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false
  });
  const permisos = { puede: vi.fn(() => true) };
  const router = { navigate: vi.fn() };
  const confirmarApertura=vi.fn().mockResolvedValue(true);
  beforeEach(() => {
    vi.clearAllMocks();
    permisos.puede.mockReturnValue(true);
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: permisos },
      { provide: AppAlertService, useValue: {confirmar:confirmarApertura} }
    ] });
  });

  it('Kardex cancela la consulta anterior cuando falla una dependencia y recupera ambos catálogos', () => {
    const anterior = new Subject<unknown>();
    const variantes = new Subject<unknown>();
    const movimientos = { getPaged: vi.fn().mockReturnValueOnce(anterior).mockReturnValueOnce(of(pagina([], 25))) };
    const productos = {
      getPaged: vi.fn(() => of(pagina([{ id: 1, nombre: 'Producto QA' }], 100))),
      getVariantes: vi.fn().mockReturnValueOnce(variantes).mockReturnValueOnce(of(ok([])))
    };
    const almacenes = { getActivos: vi.fn(() => of(ok([]))) };
    const navigation = { restore: vi.fn((_scope: string, _route: unknown, defaults: unknown) => defaults), persist: vi.fn(), clear: vi.fn() };
    const componente = TestBed.runInInjectionContext(() => new MovimientosListComponent(
      movimientos as unknown as MovimientoInventarioService,
      productos as unknown as ProductoService,
      almacenes as unknown as AlmacenService,
      {} as UbicacionAlmacenService,
      {} as ActivatedRoute,
      navigation as unknown as ListNavigationStateService
    ));
    componente.ngOnInit();
    expect(anterior.observed).toBe(true);
    componente.productoId = 1;
    componente.onProductoChange();
    variantes.error(new Error('Catálogo no disponible'));
    expect(anterior.observed).toBe(false);
    anterior.next(pagina([{ id: 1, productoNombre: 'Anterior', fecha: '2026-12-08T00:00:00Z', cantidad: 1, stockAnterior: 1, stockNuevo: 2 }], 25));
    expect(componente.movimientos()).toEqual([]);
    expect(componente.error()).toContain('variantes');
    expect(componente.totalCount()).toBe(0);
    componente.cargar();
    expect(productos.getPaged).toHaveBeenCalledTimes(2);
    expect(productos.getVariantes).toHaveBeenCalledTimes(2);
    expect(movimientos.getPaged).toHaveBeenCalledTimes(2);
    expect(componente.error()).toBe('');
    expect(componente.loading()).toBe(false);
  });

  it('Kardex ofrece todos los orígenes tipados y rechaza un filtro restaurado inválido sin consultar movimientos', () => {
    const service = { getPaged: vi.fn(() => of(pagina([], 25))) };
    const productos = { getPaged: vi.fn(() => of(pagina([], 100))) };
    const almacenes = { getActivos: vi.fn(() => of(ok([]))) };
    const navigation = {
      restore: vi.fn((_scope: string, _route: unknown, defaults: object) => ({ ...defaults, origenId: -1, filtroCausa: 'TransferenciaDespacho' })),
      persist: vi.fn(), clear: vi.fn()
    };
    const c = TestBed.runInInjectionContext(() => new MovimientosListComponent(
      service as unknown as MovimientoInventarioService, productos as unknown as ProductoService,
      almacenes as unknown as AlmacenService, {} as UbicacionAlmacenService, {} as ActivatedRoute,
      navigation as unknown as ListNavigationStateService));
    c.ngOnInit();
    expect(c.causas.map(x => x.valor)).toContain('TransferenciaDespacho');
    expect(c.causas.map(x => x.valor)).toContain('AnulacionRecepcionCompra');
    expect(c.origenes.map(x => x.valor)).toContain('TransferenciaInventario');
    expect(c.origenes.map(x => x.valor)).toContain('RecepcionCompra');
    expect(c.error()).toContain('enteros positivos');
    expect(service.getPaged).not.toHaveBeenCalled();
    c.origenId = null;
    c.filtroCausa = 'NoExiste';
    c.aplicarFiltros();
    expect(service.getPaged).not.toHaveBeenCalled();
    expect(navigation.persist).not.toHaveBeenCalled();
    c.limpiarFiltros();
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(c.error()).toBe('');
  });

  it('Transferencias no convierte almacenes inválidos en una consulta sin filtro', () => {
    const service = { getPaged: vi.fn(() => of(pagina([], 20))) };
    const c = TestBed.runInInjectionContext(() => new TransferenciasListComponent(
      service as unknown as TransferenciaInventarioService, permisos as unknown as PermisosRuntimeService));
    for (const id of [0, -1, 1.5, 2147483648]) {
      c.almacenOrigenId = id;
      c.aplicarFiltros();
      expect(c.error).toContain('enteros positivos');
      expect(c.items).toEqual([]);
      expect(c.loading).toBe(false);
    }
    expect(service.getPaged).not.toHaveBeenCalled();
    c.limpiar();
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(c.error).toBe('');
    c.ngOnDestroy();
  });

  it('Conteos y reservas exigen almacén vigente y no amplían la consulta', () => {
    const conteos = { getPaged: vi.fn(() => of(pagina([], 20))) };
    const reservas = { getPaged: vi.fn(() => of(pagina([], 20))) };
    const almacenes = { getActivos: vi.fn(() => of(ok([{ id: 7, codigo: 'ALM-7', nombre: 'QA' }]))) };
    const c = TestBed.runInInjectionContext(() => new ConteosInventarioListComponent(
      conteos as unknown as ConteoInventarioService, almacenes as unknown as AlmacenService, permisos as unknown as PermisosRuntimeService));
    const r = TestBed.runInInjectionContext(() => new ReservasInventarioListComponent(
      reservas as unknown as ReservaInventarioService, almacenes as unknown as AlmacenService, permisos as unknown as PermisosRuntimeService));
    c.cargarAlmacenes();
    r.cargarAlmacenes();
    c.almacenId = 99;
    r.almacenId = 99;
    c.aplicarFiltros();
    r.aplicarFiltros();
    expect(c.error).toContain('filtros vigentes');
    expect(r.error).toContain('filtros vigentes');
    expect(conteos.getPaged).not.toHaveBeenCalled();
    expect(reservas.getPaged).not.toHaveBeenCalled();
    r.almacenId = 7;
    r.ventaId = 0;
    r.aplicarFiltros();
    expect(r.error).toContain('enteros positivos');
    expect(reservas.getPaged).not.toHaveBeenCalled();
    c.almacenId = 7;
    c.aplicarFiltros();
    r.ventaId = null;
    r.aplicarFiltros();
    expect(conteos.getPaged).toHaveBeenCalledWith(expect.objectContaining({ almacenId: 7 }));
    expect(reservas.getPaged).toHaveBeenCalledWith(expect.objectContaining({ almacenId: 7 }));
    expect(c.error).toBe('');
    expect(r.error).toBe('');
    c.ngOnDestroy();
    r.ngOnDestroy();
  });

  it('Existencias rechaza identificadores inválidos sin emitir una consulta más amplia', () => {
    const service = { getPaged: vi.fn(() => of(pagina([], 25))) };
    const componente = TestBed.runInInjectionContext(() => new ExistenciasVarianteListComponent(
      service as unknown as ExistenciaVarianteService,
      permisos as unknown as PermisosRuntimeService,
      router as unknown as Router
    ));
    for (const id of [0, -1, 1.5, Number.NaN, 2147483648]) {
      componente.productoVarianteId = id;
      componente.aplicarFiltros();
      expect(componente.error()).toContain('enteros positivos');
      expect(componente.existencias()).toEqual([]);
      expect(componente.loading()).toBe(false);
    }
    expect(service.getPaged).not.toHaveBeenCalled();
    componente.limpiarFiltros();
    expect(service.getPaged).toHaveBeenCalledTimes(1);
    expect(componente.error()).toBe('');
    componente.ngOnDestroy();
  });

  it('Existencias rechaza un saldo incoherente y recupera el físico persistido', () => {
    const registro = { id: 9, productoVarianteId: 4, almacenId: 2, ubicacionAlmacenId: null,
      varianteSku: 'SKU-QA', productoNombre: 'Producto QA', stockFisico: 5, stockReservado: 2,
      stockDisponible: 3, stockTransito: 0, stockMinimo: 0, stockMaximo: null };
    const service = { getPaged: vi.fn().mockReturnValueOnce(of(pagina([{ ...registro, stockDisponible: 5 }], 25)))
      .mockReturnValueOnce(of(pagina([registro], 25))) };
    const c = TestBed.runInInjectionContext(() => new ExistenciasVarianteListComponent(
      service as unknown as ExistenciaVarianteService, permisos as unknown as PermisosRuntimeService, router as unknown as Router));
    c.cargar();
    expect(c.existencias()).toEqual([]);
    expect(c.error()).toContain('No se pudieron cargar');
    c.nueva();
    expect(router.navigate).not.toHaveBeenCalled();
    c.cargar();
    expect(c.existencias()).toEqual([registro]);
    expect(c.error()).toBe('');
    c.ngOnDestroy();
  });

  it('Ajustes rechaza filas obsoletas y no repite una confirmación de resultado incierto', () => {
    const ajuste: AjusteInventario = {
      id: 1, numeroAjuste: 'AJ-QA-1', estado: 'Borrador', fechaAjuste: '2026-12-08T00:00:00Z',
      motivo: 'Prueba', detalles: []
    };
    const respuesta = new Subject<unknown>();
    const service = {
      getPaged: vi.fn().mockReturnValueOnce(of(pagina([ajuste], 10))).mockReturnValueOnce(of(pagina([{ ...ajuste, estado: 'Confirmado' }], 10))),
      confirmar: vi.fn(() => respuesta), anular: vi.fn()
    };
    const componente = TestBed.runInInjectionContext(() => new AjustesListComponent(
      service as unknown as AjusteInventarioService,
      permisos as unknown as PermisosRuntimeService,
      router as unknown as Router
    ));
    componente.ngOnInit();
    componente.confirmar({ ...ajuste, id: 999 });
    expect(componente.dialogAjuste()).toBeNull();
    componente.confirmar(ajuste);
    expect(componente.dialogAjuste()?.id).toBe(1);
    componente.ejecutarAccionModal();
    respuesta.next(ok({ ...ajuste, id: 999, estado: 'Confirmado' }));
    respuesta.complete();
    expect(componente.requiereReconsulta()).toBe(true);
    expect(componente.success()).toBe('');
    componente.ejecutarAccionModal();
    expect(service.confirmar).toHaveBeenCalledTimes(1);
    componente.nuevo();
    componente.ver(ajuste);
    componente.editar(ajuste);
    expect(router.navigate).not.toHaveBeenCalled();
    componente.cerrarModal();
    expect(service.getPaged).toHaveBeenCalledTimes(2);
    expect(componente.dialogAjuste()).toBeNull();
    expect(componente.requiereReconsulta()).toBe(false);
    expect(componente.ajustes()[0]?.estado).toBe('Confirmado');
    componente.confirmar(ajuste);
    expect(componente.dialogAjuste()).toBeNull();
    componente.ngOnDestroy();
  });
  it('exige confirmación de nueva existencia y no abre una fila obsoleta',async()=>{
    const registro={id:9,productoVarianteId:4,almacenId:2,ubicacionAlmacenId:null,varianteSku:'SKU-QA',productoNombre:'Producto QA',stockFisico:5,stockReservado:2,stockDisponible:3,stockTransito:0,stockMinimo:0,stockMaximo:null};
    const service={getPaged:vi.fn(()=>of(pagina([registro],25)))};
    const c=TestBed.runInInjectionContext(()=>new ExistenciasVarianteListComponent(service as unknown as ExistenciaVarianteService,permisos as unknown as PermisosRuntimeService,router as unknown as Router));c.cargar();
    confirmarApertura.mockResolvedValueOnce(false);await c.nueva();expect(router.navigate).not.toHaveBeenCalled();
    await c.editar({...c.existencias()[0],id:999});expect(router.navigate).not.toHaveBeenCalled();expect(confirmarApertura).toHaveBeenCalledTimes(1);
    await c.editar(c.existencias()[0]);expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/inventario/existencias',9,'editar']);
    c.ngOnDestroy();
  });

});

describe('QA — operaciones de documentos: identidad y estado confirmados', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permisos = { puede: vi.fn(() => true) };
  const alertas = { confirmar: vi.fn(async () => true), solicitarTexto: vi.fn(async () => 'Motivo QA') };
  const route = { snapshot: { paramMap: { get: () => '1' } } } as unknown as ActivatedRoute;
  const router = { navigate: vi.fn() } as unknown as Router;
  beforeEach(() => {
    vi.clearAllMocks();
    permisos.puede.mockReturnValue(true);
    contexto.set(inicial);
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: permisos },
      { provide: AppAlertService, useValue: alertas }
    ] });
  });

  it.each(['conteos', 'reservas', 'transferencias'] as const)('UX03E edición directa %s exige aceptación y contexto vigente', async ruta => {
    const documento = { id: 1, numero: 'QA', estado: ruta === 'conteos' ? EstadoConteoInventario.Borrador : 'Borrador', detalles: [] };
    const servicio = { getById: vi.fn(() => of(ok(documento))) };
    const c = TestBed.runInInjectionContext(() => ruta === 'conteos'
      ? new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService)
      : ruta === 'reservas'
        ? new ReservaInventarioDetailComponent(route, router, servicio as unknown as ReservaInventarioService, permisos as unknown as PermisosRuntimeService)
        : new TransferenciaDetailComponent(route, router, servicio as unknown as TransferenciaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    alertas.confirmar.mockResolvedValueOnce(false);
    await c.editar();
    expect(router.navigate).not.toHaveBeenCalled();
    alertas.confirmar.mockImplementationOnce(async () => { permisos.puede.mockReturnValue(false); return true; });
    await c.editar();
    expect(router.navigate).not.toHaveBeenCalled();
    permisos.puede.mockReturnValue(true);
    await c.editar();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/inventario/' + ruta, 1, 'editar']);
  });

  it('Transferencia descarta la respuesta ajena y exige lectura antes de otra solicitud', async () => {
    const documento = { id: 1, numero: 'TR-QA', estado: 'Borrador', detalles: [] };
    const servicio = {
      getById: vi.fn().mockReturnValueOnce(of(ok({ ...documento, id: 2 }))).mockReturnValueOnce(of(ok(documento))).mockReturnValueOnce(of(ok({ ...documento, estado: 'Solicitada' }))),
      solicitar: vi.fn(() => of(ok({ ...documento, id: 2, estado: 'Solicitada' })))
    };
    const c = TestBed.runInInjectionContext(() => new TransferenciaDetailComponent(route, router, servicio as unknown as TransferenciaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.item).toBeNull();
    expect(c.error).toContain('verificar');
    c.cargar();
    expect(c.item?.id).toBe(1);
    await c.solicitar();
    expect(c.item).toBeNull();
    expect(c.error).toContain('Consulta nuevamente');
    await c.solicitar();
    expect(servicio.solicitar).toHaveBeenCalledTimes(1);
    c.cargar();
    expect(c.item?.estado).toBe('Solicitada');
    contexto.set({ ...inicial, empresaId: 2 });
    expect(c.item).toBeNull();
  });

  it('Transferencia recupera una lectura vacía y bloquea una mutación sin emisión', async () => {
    const documento = { id: 1, numero: 'TR-QA', estado: 'Borrador', detalles: [] };
    const servicio = {
      getById: vi.fn().mockReturnValueOnce(EMPTY).mockReturnValueOnce(of(ok(documento)))
        .mockReturnValueOnce(of(ok({ ...documento, estado: 'Solicitada' }))),
      solicitar: vi.fn(() => EMPTY)
    };
    const c = TestBed.runInInjectionContext(() => new TransferenciaDetailComponent(route, router,
      servicio as unknown as TransferenciaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.loading).toBe(false);
    expect(c.item).toBeNull();
    expect(c.error).toContain('verificar');
    c.cargar();
    expect(c.item?.estado).toBe('Borrador');
    await c.solicitar();
    expect(c.busy).toBe(false);
    expect(c.item).toBeNull();
    expect(c.error).toContain('Consulta nuevamente');
    await c.solicitar();
    expect(servicio.solicitar).toHaveBeenCalledTimes(1);
    c.cargar();
    expect(c.item?.estado).toBe('Solicitada');
  });

  it('Transferencia valida cantidades enteras y confirma el detalle físico exacto', async () => {
    const linea = { id: 9, cantidadSolicitada: 3, cantidadAprobada: 3, cantidadDespachada: 3,
      cantidadRecibida: 0, cantidadFaltante: 0, cantidadDanada: 0, cantidadSobrante: 0 };
    const documento = { id: 1, numero: 'TR-QA', estado: 'EnTransito', detalles: [linea] };
    const servicio = {
      getById: vi.fn(() => of(ok(documento))),
      recibir: vi.fn(() => of(ok({ ...documento, estado: 'Recibida',
        detalles: [{ ...linea, cantidadRecibida: 1, cantidadFaltante: 1, cantidadDanada: 1, cantidadSobrante: 2 }] })))
    };
    const c = TestBed.runInInjectionContext(() => new TransferenciaDetailComponent(
      route, router, servicio as unknown as TransferenciaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.recepcion[9].recibida).toBe(3);
    expect(c.recepcionValida).toBe(true);
    c.recepcion[9] = { recibida: 1.5, faltante: 1.5, danada: 0, sobrante: 0 };
    expect(c.recepcionValida).toBe(false);
    await c.recibir();
    expect(servicio.recibir).not.toHaveBeenCalled();
    c.recepcion[9] = { recibida: 1, faltante: 1, danada: 1, sobrante: 2147483648 };
    expect(c.recepcionValida).toBe(false);
    await c.recibir();
    expect(servicio.recibir).not.toHaveBeenCalled();
    c.recepcion[9] = { recibida: 1, faltante: 1, danada: 1, sobrante: 2 };
    expect(c.recepcionValida).toBe(true);
    await c.recibir();
    expect(servicio.recibir).toHaveBeenCalledTimes(1);
    expect(servicio.recibir).toHaveBeenCalledWith(1, { detalles: [{ detalleId: 9,
      cantidadRecibida: 1, cantidadFaltante: 1, cantidadDanada: 1, cantidadSobrante: 2 }] });
    expect(c.item?.estado).toBe('Recibida');
  });

  it('Conteo rechaza estado de respuesta incorrecto y no duplica el inicio', async () => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.Borrador, detalles: [] };
    const servicio = {
      getById: vi.fn().mockReturnValueOnce(of(ok(documento))).mockReturnValueOnce(of(ok({ ...documento, estado: EstadoConteoInventario.EnProceso }))),
      iniciar: vi.fn(() => of(ok(documento)))
    };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.conteo?.estado).toBe(EstadoConteoInventario.Borrador);
    await c.iniciar();
    expect(c.conteo).toBeNull();
    expect(c.error).toContain('Consulta nuevamente');
    await c.iniciar();
    expect(servicio.iniciar).toHaveBeenCalledTimes(1);
    c.cargar();
    expect(c.conteo?.estado).toBe(EstadoConteoInventario.EnProceso);
  });

  it('Conteo no cierra mientras haya capturas modificadas o borradas sin guardar', async () => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.EnProceso,
      cantidadCapturadas: 1, cantidadLineas: 1,
      detalles: [{ id: 9, conteoInventarioId: 1, cantidadContada: 4 }] };
    const servicio = { getById: vi.fn(() => of(ok(documento))), cerrar: vi.fn(), capturarLote: vi.fn() };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(
      servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.hayCapturasPendientes).toBe(false);
    c.capturas[9] = 5;
    expect(c.hayCapturasPendientes).toBe(true);
    await c.cerrar();
    expect(servicio.cerrar).not.toHaveBeenCalled();
    c.capturas[9] = null;
    expect(c.hayCapturasPendientes).toBe(true);
    await c.guardarCapturas();
    expect(servicio.capturarLote).not.toHaveBeenCalled();
    await c.cerrar();
    expect(servicio.cerrar).not.toHaveBeenCalled();
    c.capturas[9] = 4;
    expect(c.hayCapturasPendientes).toBe(false);
  });

  it('Conteo conserva el ajuste idempotente confirmado y exige comprobar su vínculo persistido', async () => {
    const detalle = { id: 9, conteoInventarioId: 1, diferencia: 2, ajusteInventarioId: 17 };
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.Aprobado, cantidadConDiferencia: 1, detalles: [detalle] };
    const ajuste = { id: 17, numeroAjuste: 'AJ-QA', estado: 'Confirmado', detalles: [] };
    const servicio = {
      getById: vi.fn().mockReturnValueOnce(of(ok(documento))).mockReturnValueOnce(of(ok({ ...documento, detalles: [{ ...detalle, ajusteInventarioId: 99 }] }))).mockReturnValueOnce(of(ok(documento))).mockReturnValueOnce(of(ok(documento))),
      generarAjuste: vi.fn(() => of(ok(ajuste)))
    };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    await c.generarAjuste();
    expect(c.conteo).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
    c.cargar();
    await c.generarAjuste();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/inventario/ajustes', 17]);
  });


  it('Conteo recupera una lectura vacía y no repite un inicio sin respuesta', async () => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.Borrador, detalles: [] };
    const servicio = { getById: vi.fn().mockReturnValueOnce(EMPTY).mockReturnValueOnce(of(ok(documento))),
      iniciar: vi.fn(() => EMPTY) };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.loading).toBe(false);
    expect(c.error).toContain('verificar');
    c.cargar();
    expect(c.conteo?.estado).toBe(EstadoConteoInventario.Borrador);
    await c.iniciar();
    expect(c.conteo).toBeNull();
    expect(c.error).toContain('Consulta nuevamente');
    await c.iniciar();
    expect(servicio.iniciar).toHaveBeenCalledTimes(1);
  });

  it('Conteo exige relectura del estado confirmado y no vuelve a iniciar desde un borrador obsoleto', async () => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.Borrador, detalles: [] };
    const servicio = { getById: vi.fn(() => of(ok(documento))),
      iniciar: vi.fn(() => of(ok({ ...documento, estado: EstadoConteoInventario.EnProceso }))) };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    await c.iniciar();
    expect(servicio.getById).toHaveBeenCalledTimes(2);
    expect(c.conteo).toBeNull();
    await c.iniciar();
    expect(servicio.iniciar).toHaveBeenCalledTimes(1);
  });

  it('Conteo no envía una cantidad que excede el entero de la API ni cierra sin líneas', async () => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.EnProceso, cantidadLineas: 1,
      cantidadCapturadas: 1, detalles: [{ id: 9, conteoInventarioId: 1, cantidadContada: 4 }] };
    const servicio = { getById: vi.fn().mockReturnValueOnce(of(ok(documento)))
      .mockReturnValueOnce(of(ok({ ...documento, cantidadLineas: 0, cantidadCapturadas: 0, detalles: [] }))),
      capturarLote: vi.fn(), cerrar: vi.fn() };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    c.capturas[9] = 2147483648;
    await c.guardarCapturas();
    expect(c.error).toContain('2147483647');
    expect(servicio.capturarLote).not.toHaveBeenCalled();
    c.cargar();
    await c.cerrar();
    expect(servicio.cerrar).not.toHaveBeenCalled();
  });

  it.each([false, true])('Conteo rechaza cantidades discrepantes en respuesta o relectura (%s)', async enRelectura => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.EnProceso, cantidadLineas: 1,
      cantidadCapturadas: 1, detalles: [{ id: 9, conteoInventarioId: 1, cantidadContada: 4 }] };
    const confirmado = { ...documento, detalles: [{ ...documento.detalles[0], cantidadContada: 5 }] };
    const servicio = { getById: vi.fn(() => of(ok(documento))),
      capturarLote: vi.fn(() => of(ok(enRelectura ? confirmado : documento))) };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    c.capturas[9] = 5;
    await c.guardarCapturas();
    expect(c.conteo).toBeNull();
    expect(c.error).toContain('verificar');
    await c.guardarCapturas();
    expect(servicio.capturarLote).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('Conteo bloquea ajuste si la generación o su relectura no emite (%s)', async enRelectura => {
    const documento = { id: 1, numero: 'CT-QA', estado: EstadoConteoInventario.Aprobado, cantidadConDiferencia: 1,
      detalles: [{ id: 9, conteoInventarioId: 1, diferencia: 2, ajusteInventarioId: 17 }] };
    const ajuste = { id: 17, numeroAjuste: 'AJ-QA', estado: 'Borrador', detalles: [] };
    const servicio = { getById: vi.fn().mockReturnValueOnce(of(ok(documento))).mockReturnValueOnce(EMPTY),
      generarAjuste: vi.fn(() => enRelectura ? of(ok(ajuste)) : EMPTY) };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioDetailComponent(servicio as unknown as ConteoInventarioService, route, router, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    await c.generarAjuste();
    expect(c.conteo).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
    await c.generarAjuste();
    expect(servicio.generarAjuste).toHaveBeenCalledTimes(1);
  });


  it('Reserva no conserva una lectura vacía ni repite una activación sin emisión', async () => {
    const documento = { id: 1, numero: 'RS-QA', estado: 'Borrador', detalles: [] };
    const servicio = { getById: vi.fn().mockReturnValueOnce(EMPTY).mockReturnValueOnce(of(ok(documento))),
      activar: vi.fn(() => EMPTY) };
    const c = TestBed.runInInjectionContext(() => new ReservaInventarioDetailComponent(route, router,
      servicio as unknown as ReservaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.loading).toBe(false);
    expect(c.error).toContain('verificar');
    c.cargar();
    expect(c.reserva?.estado).toBe('Borrador');
    await c.activar();
    expect(c.reserva).toBeNull();
    expect(c.mensaje).toBe('');
    await c.activar();
    expect(servicio.activar).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('Reserva exige conservar la línea física al activar (%s)', async alterado => {
    const linea = { id: 8, productoVarianteId: 2, almacenId: 3, ubicacionAlmacenId: null, cantidadReservada: 2, cantidadConsumida: 0 };
    const documento = { id: 1, numero: 'RS-QA', estado: 'Borrador', detalles: [linea] };
    const activo = { ...documento, estado: 'Activa' };
    const servicio = { getById: vi.fn().mockReturnValueOnce(of(ok(documento))).mockReturnValue(of(ok(activo))),
      activar: vi.fn(() => of(ok({ ...activo,
        detalles: [{ ...linea, cantidadReservada: alterado ? 3 : 2 }] }))) };
    const c = TestBed.runInInjectionContext(() => new ReservaInventarioDetailComponent(route, router,
      servicio as unknown as ReservaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    await c.activar();
    if (alterado) { expect(c.reserva).toBeNull(); expect(c.mensaje).toBe(''); }
    else { expect(c.reserva?.estado).toBe('Activa'); expect(c.mensaje).toBe('Reserva activada.'); }
    await c.activar();
    expect(servicio.activar).toHaveBeenCalledTimes(1);
  });

  it.each(['empty', 'stale', 'altered'])('Reserva invalida una relectura no concordante (%s)', async modo => {
    const linea = { id: 8, productoVarianteId: 2, almacenId: 3, ubicacionAlmacenId: null, cantidadReservada: 2, cantidadConsumida: 0 };
    const documento = { id: 1, numero: 'RS-QA', estado: 'Borrador', detalles: [linea] };
    const activo = { ...documento, estado: 'Activa' };
    const lectura = modo === 'empty' ? EMPTY : of(ok(modo === 'stale' ? documento :
      { ...activo, detalles: [{ ...linea, cantidadReservada: 3 }] }));
    const servicio = { getById: vi.fn().mockReturnValueOnce(of(ok(documento))).mockReturnValueOnce(lectura),
      activar: vi.fn(() => of(ok(activo))) };
    const c = TestBed.runInInjectionContext(() => new ReservaInventarioDetailComponent(route, router,
      servicio as unknown as ReservaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    await c.activar();
    expect(servicio.getById).toHaveBeenCalledTimes(2);
    expect(c.reserva).toBeNull();
    expect(c.mensaje).toBe('');
    expect(c.procesando).toBe(false);
    await c.activar();
    expect(servicio.activar).toHaveBeenCalledTimes(1);
  });

  it('Reserva descarta una respuesta tardía tras cambiar de empresa y no anuncia éxito', async () => {
    const documento = { id: 1, numero: 'RS-QA', estado: 'Borrador', detalles: [] };
    const respuesta = new Subject<unknown>();
    const servicio = {
      getById: vi.fn(() => of(ok(documento))),
      activar: vi.fn(() => respuesta)
    };
    const c = TestBed.runInInjectionContext(() => new ReservaInventarioDetailComponent(route, router, servicio as unknown as ReservaInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.reserva?.estado).toBe('Borrador');
    await c.activar();
    expect(servicio.activar).toHaveBeenCalledTimes(1);
    contexto.set({ ...inicial, empresaId: 2 });
    respuesta.next(ok({ ...documento, estado: 'Activa' }));
    respuesta.complete();
    expect(c.reserva).toBeNull();
    expect(c.mensaje).toBe('');
    await c.activar();
    expect(servicio.activar).toHaveBeenCalledTimes(1);
  });
});

describe('QA — catálogos completos y borradores verificables', () => {
  const contexto = signal<TenantContextoVerificado | null>({ usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false });
  const permisos = { puede: vi.fn(() => true) };
  const alertas = { confirmar: vi.fn(async () => true) };
  const router = { navigate: vi.fn() } as unknown as Router;
  const ruta = (id: string | null) => ({ snapshot: { paramMap: { get: () => id } } }) as unknown as ActivatedRoute;
  const almacen = { id: 1, codigo: 'ALM-1', nombre: 'Origen' };
  const almacenes = { getActivos: vi.fn(() => of(ok([almacen, { id: 2, codigo: 'ALM-2', nombre: 'Destino' }]))) };
  const ubicaciones = { getActivas: vi.fn(() => of(ok([]))) };
  const productos = { getPaged: vi.fn(() => of(pagina([{ id: 1, nombre: 'Producto', variantes: [{ id: 1, productoId: 1, activo: true }] }], 200))) };
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: permisos },
      { provide: AppAlertService, useValue: alertas }
    ] });
  });

  it('recupera el producto posterior a la primera página sin truncar ni duplicar', async () => {
    const cargar = vi.fn((page: number) => of({ success: true, message: '', errors: [], data: {
      items: page === 1 ? Array.from({ length: 100 }, (_, i) => ({ id: i + 1 })) : [{ id: 101 }],
      totalCount: 101, page, pageSize: 100, totalPages: 2
    } }));
    const items = await firstValueFrom(catalogoPaginadoInventario(cargar, 100, () => true));
    expect(cargar.mock.calls).toEqual([[1], [2]]);
    expect(items).toHaveLength(101);
    expect(items[100].id).toBe(101);
  });

  it('rechaza el catálogo completo cuando una página posterior repite un registro', async () => {
    const cargar = (page: number) => of({ success: true, message: '', errors: [], data: {
      items: [{ id: 1 }], totalCount: 2, page, pageSize: 1, totalPages: 2
    } });
    await expect(firstValueFrom(catalogoPaginadoInventario(cargar, 1, () => true))).rejects.toThrow('duplicado');
  });

  it.each([1, 2])('rechaza una página de catálogo sin emisión (%s)', async paginaSinRespuesta => {
    const cargar = (numero: number) => numero === paginaSinRespuesta ? EMPTY : of({
      success: true, message: '', errors: [], data: {
        items: [{ id: numero }], totalCount: 2, page: numero, pageSize: 1, totalPages: 2
      }
    });
    await expect(firstValueFrom(catalogoPaginadoInventario(cargar, 1, () => true)))
      .rejects.toThrow('Catálogo paginado incoherente');
  });


  it.each([null, '1'])('Conteo no reenvía un alta o edición sin respuesta (%s)', async id => {
    const documento = { id: 1, numero: 'CT-QA', tipo: 1, estado: EstadoConteoInventario.Borrador, almacenId: 1,
      esCiego: false, observaciones: 'QA', cantidadLineas: 1,
      detalles: [{ id: 9, conteoInventarioId: 1, productoVarianteId: 2, almacenId: 1 }] };
    const servicio = { getById: vi.fn(() => of(ok(documento))), create: vi.fn(() => EMPTY), update: vi.fn(() => EMPTY) };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioFormComponent(servicio as unknown as ConteoInventarioService,
      almacenes as unknown as AlmacenService, ubicaciones as unknown as UbicacionAlmacenService,
      { getActivas: () => of(ok([])) } as unknown as CategoriaService, ruta(id), router));
    c.ngOnInit();
    if (!id) { c.model.almacenId = 1; c.variantesTexto = '2'; c.model.observaciones = 'QA'; }
    await c.guardar();
    expect(c.registroListo).toBe(false);
    expect(c.error).toContain('verificar el guardado');
    await c.guardar();
    expect(id ? servicio.update : servicio.create).toHaveBeenCalledTimes(1);
    expect(id ? servicio.create : servicio.update).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it.each([false, true])('Conteo reconcilia el alcance persistido y bloquea reenvío tras el guardado (%s)', async alterado => {
    const documento = { id: 1, numero: 'CT-QA', tipo: 1, estado: EstadoConteoInventario.Borrador, almacenId: alterado ? 2 : 1,
      esCiego: false, observaciones: 'QA', cantidadLineas: 1,
      detalles: [{ id: 9, conteoInventarioId: 1, productoVarianteId: 2, almacenId: 1 }] };
    const servicio = { create: vi.fn(() => of(ok(documento))) };
    const c = TestBed.runInInjectionContext(() => new ConteoInventarioFormComponent(servicio as unknown as ConteoInventarioService,
      almacenes as unknown as AlmacenService, ubicaciones as unknown as UbicacionAlmacenService,
      { getActivas: () => of(ok([])) } as unknown as CategoriaService, ruta(null), router));
    c.ngOnInit();
    c.model.almacenId = 1; c.variantesTexto = '2'; c.model.observaciones = ' QA ';
    await c.guardar();
    expect(c.registroListo).toBe(false);
    if (alterado) { expect(c.error).toContain('verificar'); expect(router.navigate).not.toHaveBeenCalled(); }
    else { expect(router.navigate).toHaveBeenCalledWith(['/inventario/conteos', 1]); }
    await c.guardar();
    expect(servicio.create).toHaveBeenCalledTimes(1);
  });

  it.each([null, '1'])('Transferencia bloquea guardado sin emisión en alta o edición (%s)', async id => {
    const documento = { id: 1, numero: 'TR-QA', estado: 'Borrador',
      almacenOrigenId: 1, almacenDestinoId: 2, observaciones: null,
      detalles: [{ id: 5, productoVarianteId: 1, ubicacionOrigenId: null, ubicacionDestinoId: null, cantidadSolicitada: 1 }] };
    const servicio = { getById: vi.fn(() => of(ok(documento))), create: vi.fn(() => EMPTY), update: vi.fn(() => EMPTY) };
    const c = TestBed.runInInjectionContext(() => new TransferenciaFormComponent(ruta(id), router,
      servicio as unknown as TransferenciaInventarioService, almacenes as unknown as AlmacenService,
      ubicaciones as unknown as UbicacionAlmacenService, productos as unknown as ProductoService));
    c.ngOnInit();
    if (id === null) {
      c.model.almacenOrigenId = 1;
      c.model.almacenDestinoId = 2;
      c.model.detalles[0].productoVarianteId = 1;
    }
    expect(c.registroListo).toBe(true);
    await c.guardar();
    expect(c.saving).toBe(false);
    expect(c.registroListo).toBe(false);
    expect(c.error).toContain('verificar el guardado');
    await c.guardar();
    expect(servicio.create).toHaveBeenCalledTimes(id === null ? 1 : 0);
    expect(servicio.update).toHaveBeenCalledTimes(id === null ? 0 : 1);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it.each([false, true])('Transferencia comprueba el contenido persistido y evita un reenvío (%s)', async alterado => {
    const servicio = { create: vi.fn(() => of(ok({ id: 1, numero: 'TR-QA', estado: 'Borrador',
      almacenOrigenId: 1, almacenDestinoId: 2, observaciones: null,
      detalles: [{ id: 5, productoVarianteId: 1, ubicacionOrigenId: null, ubicacionDestinoId: null,
        cantidadSolicitada: alterado ? 2 : 1 }] }))), update: vi.fn() };
    const c = TestBed.runInInjectionContext(() => new TransferenciaFormComponent(ruta(null), router,
      servicio as unknown as TransferenciaInventarioService, almacenes as unknown as AlmacenService,
      ubicaciones as unknown as UbicacionAlmacenService, productos as unknown as ProductoService));
    c.ngOnInit();
    c.model.almacenOrigenId = 1;
    c.model.almacenDestinoId = 2;
    c.model.detalles[0].productoVarianteId = 1;
    await c.guardar();
    expect(c.registroListo).toBe(false);
    expect(c.saving).toBe(false);
    if (alterado) {
      expect(c.error).toContain('verificar el guardado');
      expect(router.navigate).not.toHaveBeenCalled();
    } else {
      expect(c.error).toBe('');
      expect(router.navigate).toHaveBeenCalledWith(['/inventario/transferencias', 1]);
    }
    await c.guardar();
    expect(servicio.create).toHaveBeenCalledTimes(1);
  });

  it('Transferencia exige una lectura efectiva de almacenes y del borrador', async () => {
    const servicio = { getById: vi.fn(() => EMPTY), update: vi.fn(), create: vi.fn() };
    const almacenesSinRespuesta = { getActivos: vi.fn(() => EMPTY) };
    const c = TestBed.runInInjectionContext(() => new TransferenciaFormComponent(ruta('1'), router,
      servicio as unknown as TransferenciaInventarioService, almacenesSinRespuesta as unknown as AlmacenService,
      ubicaciones as unknown as UbicacionAlmacenService, productos as unknown as ProductoService));
    c.ngOnInit();
    expect(c.catalogLoading).toBe(false);
    expect(c.loading).toBe(false);
    expect(c.catalogosValidos).toBe(false);
    expect(c.registroListo).toBe(false);
    expect(c.error).toContain('verificar');
    await c.guardar();
    expect(servicio.update).not.toHaveBeenCalled();
  });

  it('Transferencia rechaza edición de identidad ajena y bloquea el reenvío de un alta incierta', async () => {
    const servicio = {
      getById: vi.fn(() => of(ok({ id: 2, numero: 'TR-QA', estado: 'Borrador', detalles: [] }))),
      create: vi.fn(() => of(ok({ id: 0, numero: '', estado: 'Borrador', detalles: [] }))),
      update: vi.fn()
    };
    const construir = (id: string | null) => TestBed.runInInjectionContext(() => new TransferenciaFormComponent(ruta(id), router,
      servicio as unknown as TransferenciaInventarioService, almacenes as unknown as AlmacenService,
      ubicaciones as unknown as UbicacionAlmacenService, productos as unknown as ProductoService));
    const editar = construir('1');
    editar.ngOnInit();
    expect(editar.registroListo).toBe(false);
    await editar.guardar();
    expect(servicio.update).not.toHaveBeenCalled();
    const crear = construir(null);
    crear.ngOnInit();
    crear.model.almacenOrigenId = 1;
    crear.model.almacenDestinoId = 2;
    crear.model.detalles[0].productoVarianteId = 1;
    await crear.guardar();
    expect(servicio.create).toHaveBeenCalledTimes(1);
    expect(crear.registroListo).toBe(false);
    expect(router.navigate).not.toHaveBeenCalled();
    await crear.guardar();
    expect(servicio.create).toHaveBeenCalledTimes(1);
  });

  it('Transferencia rechaza líneas físicas duplicadas y una captura modificada durante la confirmación', async () => {
    const servicio = { create: vi.fn(), update: vi.fn() };
    const c = TestBed.runInInjectionContext(() => new TransferenciaFormComponent(ruta(null), router,
      servicio as unknown as TransferenciaInventarioService, almacenes as unknown as AlmacenService,
      ubicaciones as unknown as UbicacionAlmacenService, productos as unknown as ProductoService));
    c.ngOnInit();
    c.model.almacenOrigenId = 1;
    c.model.almacenDestinoId = 2;
    c.model.detalles[0].productoVarianteId = 1;
    c.model.detalles.push({ ...c.model.detalles[0] });
    await c.guardar();
    expect(c.error).toContain('No puede repetirse');
    expect(alertas.confirmar).not.toHaveBeenCalled();
    expect(servicio.create).not.toHaveBeenCalled();
    c.model.detalles.pop();
    let resolver!: (value: boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => { resolver = resolve; }));
    const pendiente = c.guardar();
    c.model.detalles[0].cantidadSolicitada = 2;
    resolver(true);
    await pendiente;
    expect(c.error).toContain('cambió durante la confirmación');
    expect(c.saving).toBe(false);
    expect(servicio.create).not.toHaveBeenCalled();
  });

  it('Conteo no convierte un identificador inválido o ajeno en un alta', async () => {
    const servicio = {
      getById: vi.fn(() => of(ok({ id: 2, numero: 'CT-QA', estado: EstadoConteoInventario.Borrador, detalles: [] }))),
      create: vi.fn(), update: vi.fn()
    };
    const categorias = { getActivas: vi.fn(() => of(ok([]))) };
    const construir = (id: string) => TestBed.runInInjectionContext(() => new ConteoInventarioFormComponent(
      servicio as unknown as ConteoInventarioService, almacenes as unknown as AlmacenService,
      ubicaciones as unknown as UbicacionAlmacenService, categorias as unknown as CategoriaService, ruta(id), router));
    const invalido = construir('0');
    invalido.ngOnInit();
    expect(invalido.error).toContain('inválido');
    await invalido.guardar();
    expect(servicio.create).not.toHaveBeenCalled();
    const ajeno = construir('1');
    ajeno.ngOnInit();
    expect(ajeno.registroListo).toBe(false);
    await ajeno.guardar();
    expect(servicio.update).not.toHaveBeenCalled();
  });

  it('Reserva rechaza el borrador ajeno y no emite una escritura', async () => {
    const servicio = {
      getById: vi.fn(() => of(ok({ id: 2, numero: 'RS-QA', estado: 'Borrador', detalles: [] }))),
      create: vi.fn(), update: vi.fn()
    };
    const existencias = { getPaged: vi.fn(() => of(pagina([], 200))) };
    const c = TestBed.runInInjectionContext(() => new ReservaInventarioFormComponent(new FormBuilder(), ruta('1'), router,
      servicio as unknown as ReservaInventarioService, existencias as unknown as ExistenciaVarianteService));
    c.ngOnInit();
    expect(c.registroListo).toBe(false);
    expect(c.error).toContain('verificar');
    await c.guardar();
    expect(servicio.update).not.toHaveBeenCalled();
    expect(servicio.create).not.toHaveBeenCalled();
  });
});

describe('QA — ajustes: identidad del borrador y del detalle', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permisos = { puede: vi.fn(() => true) };
  const router = { navigate: vi.fn() } as unknown as Router;
  const ruta = { snapshot: { paramMap: { get: () => '1' } } } as unknown as ActivatedRoute;
  const ajeno = { id: 2, numeroAjuste: 'AJ-QA', estado: 'Borrador', fechaAjuste: '2026-12-08T00:00:00Z', motivo: 'QA', detalles: [] };
  const confirmar = vi.fn(async () => true);
  beforeEach(() => {
    vi.clearAllMocks();
    confirmar.mockResolvedValue(true);
    contexto.set(inicial);
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: AppAlertService, useValue: { confirmar } },
      { provide: PermisosRuntimeService, useValue: permisos }
    ] });
  });

  it('rechaza un borrador con otra identidad aunque la API indique éxito', async () => {
    const servicio = { getById: vi.fn(() => of(ok(ajeno))), create: vi.fn(), update: vi.fn() };
    const productos = { getPaged: vi.fn(() => of(pagina([], 50))) };
    const c = TestBed.runInInjectionContext(() => new AjusteFormComponent(new UntypedFormBuilder(),
      servicio as unknown as AjusteInventarioService, productos as unknown as ProductoService,
      {} as ExistenciaVarianteService, ruta, router));
    c.ngOnInit();
    expect(c.registroListo()).toBe(false);
    expect(c.form.disabled).toBe(true);
    await c.guardar();
    expect(servicio.update).not.toHaveBeenCalled();
    expect(servicio.create).not.toHaveBeenCalled();
  });

  it.each([null, '1'])('bloquea un guardado sin respuesta en alta o edición (%s)', async id => {
    const existencia = {
      id: 7, productoVarianteId: 2, almacenId: 3, ubicacionAlmacenId: null,
      stockFisico: 3, stockReservado: 0, stockTransito: 0, stockMinimo: 0,
      stockDisponible: 3, stockMaximo: null
    };
    const servicio = {
      getById: vi.fn(() => of(ok({
        ...ajeno, id: 1, detalles: [{ id: 4, productoId: 1, productoVarianteId: 2,
          almacenId: 3, ubicacionAlmacenId: null, cantidadObjetivo: 4 }]
      }))),
      create: vi.fn(() => EMPTY), update: vi.fn(() => EMPTY)
    };
    const productos = { getPaged: vi.fn(() => of(pagina([{
      id: 1, variantes: [{ id: 2, productoId: 1, activo: true, eliminado: false }]
    }], 50))) };
    const existencias = { getPaged: vi.fn(() => of(pagina([existencia], 200))) };
    const rutaActual = { snapshot: { paramMap: { get: () => id } } } as unknown as ActivatedRoute;
    const c = TestBed.runInInjectionContext(() => new AjusteFormComponent(new UntypedFormBuilder(),
      servicio as unknown as AjusteInventarioService, productos as unknown as ProductoService,
      existencias as unknown as ExistenciaVarianteService, rutaActual, router));
    c.ngOnInit();
    if (id === null) {
      c.form.patchValue({ motivo: 'QA alta' });
      const detalle = c.detalles.at(0);
      detalle.patchValue({ productoId: 1, productoVarianteId: 2 });
      c.onVarianteChange(0, 2);
      detalle.patchValue({ existenciaId: 7, cantidadObjetivo: 4 });
      c.onExistenciaChange(0, 7);
    }
    expect(c.catalogosValidos()).toBe(true);
    expect(c.registroListo()).toBe(true);
    expect(c.form.valid).toBe(true);
    confirmar.mockResolvedValueOnce(false);
    const datos = c.form.getRawValue();
    await c.guardar();
    expect(c.form.getRawValue()).toEqual(datos);
    expect(servicio.create).not.toHaveBeenCalled();
    expect(servicio.update).not.toHaveBeenCalled();
    await c.guardar();
    expect(c.saving()).toBe(false);
    expect(c.registroListo()).toBe(false);
    expect(c.error()).toContain('No se pudo verificar el guardado');
    await c.guardar();
    expect(servicio.create).toHaveBeenCalledTimes(id === null ? 1 : 0);
    expect(servicio.update).toHaveBeenCalledTimes(id === null ? 0 : 1);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it.each([false, true])('comparte la consulta de existencias sin restaurar una selección obsoleta (%s)', async reseleccion => {
    const pendiente = new Subject<any>();
    const base = { productoVarianteId: 2, ubicacionAlmacenId: null, stockFisico: 3,
      stockReservado: 0, stockTransito: 0, stockMinimo: 0, stockDisponible: 3, stockMaximo: null };
    const servicio = { getById: vi.fn(() => of(ok({ ...ajeno, id: 1, detalles: [
      { id: 4, productoId: 1, productoVarianteId: 2, almacenId: 3, ubicacionAlmacenId: null, cantidadObjetivo: 4 },
      { id: 5, productoId: 1, productoVarianteId: 2, almacenId: 6, ubicacionAlmacenId: null, cantidadObjetivo: 5 }
    ] }))), create: vi.fn(), update: vi.fn() };
    const productos = { getPaged: vi.fn(() => of(pagina([{
      id: 1, variantes: [{ id: 2, productoId: 1, activo: true, eliminado: false }]
    }], 50))) };
    const existencias = { getPaged: vi.fn(() => pendiente) };
    const c = TestBed.runInInjectionContext(() => new AjusteFormComponent(new UntypedFormBuilder(),
      servicio as unknown as AjusteInventarioService, productos as unknown as ProductoService,
      existencias as unknown as ExistenciaVarianteService, ruta, router));
    c.ngOnInit();
    expect(c.detalles.length).toBe(2);
    expect(existencias.getPaged).toHaveBeenCalledTimes(1);
    expect(c.cargandoExistenciasVariante(2)).toBe(true);
    if (reseleccion) c.onVarianteChange(0, 2);
    expect(existencias.getPaged).toHaveBeenCalledTimes(1);
    pendiente.next(pagina([{ ...base, id: 7, almacenId: 3 }, { ...base, id: 8, almacenId: 6 }], 200));
    pendiente.complete();
    expect(c.cargandoExistenciasVariante(2)).toBe(false);
    expect(c.detalles.at(0).get('existenciaId')?.value).toBe(reseleccion ? null : 7);
    expect(c.detalles.at(1).get('existenciaId')?.value).toBe(8);
    if (reseleccion) {
      await c.guardar();
      expect(servicio.update).not.toHaveBeenCalled();
    } else {
      expect(c.form.valid).toBe(true);
    }
  });

  it('muestra error recuperable cuando una lectura del detalle completa sin respuesta', () => {
    const servicio = { getById: vi.fn().mockReturnValueOnce(EMPTY).mockReturnValueOnce(of(ok({ ...ajeno, id: 1 }))) };
    const c = TestBed.runInInjectionContext(() => new AjusteDetailComponent(ruta,
      servicio as unknown as AjusteInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.loading()).toBe(false);
    expect(c.ajuste()).toBeNull();
    expect(c.error()).toContain('verificar');
    c.cargar();
    expect(c.ajuste()?.id).toBe(1);
    expect(c.error()).toBe('');
  });

  it('el detalle rechaza otro ID, recupera el correcto y lo oculta al cambiar de empresa', () => {
    const servicio = { getById: vi.fn().mockReturnValueOnce(of(ok(ajeno))).mockReturnValueOnce(of(ok({ ...ajeno, id: 1 }))) };
    const c = TestBed.runInInjectionContext(() => new AjusteDetailComponent(ruta,
      servicio as unknown as AjusteInventarioService, permisos as unknown as PermisosRuntimeService));
    c.ngOnInit();
    expect(c.ajuste()).toBeNull();
    expect(c.error()).toContain('verificar');
    c.cargar();
    expect(c.ajuste()?.id).toBe(1);
    contexto.set({ ...inicial, empresaId: 2 });
    expect(c.ajuste()).toBeNull();
    expect(c.puedeEditar()).toBe(false);
  });
});
