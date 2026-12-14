import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { EMPTY, of, Subject, BehaviorSubject } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TrazabilidadInventarioService } from '../../services/trazabilidad-inventario.service';
import { TrazabilidadVariantePanelComponent } from './trazabilidad-variante-panel.component';
import { TrazabilidadVariantePageComponent } from '../inventario/trazabilidad-variante-page.component';

describe('QA trazabilidad: identidad, contexto y persistencia', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permisos = { puede: vi.fn((_modulo: string, _accion: string) => true) };
  const config = (id = 7, activa = false) => ({ productoVarianteId: id, controlaLote: activa,
    controlaNumeroSerie: activa, controlaFechaVencimiento: false, diasAlertaVencimiento: null });
  const ok = <T>(data: T) => ({success: true, data, message: '', errors: []});
  const pagina = <T>(items: T[], page = 1, totalCount = items.length) =>
    ok({items, page, pageSize: 100, totalCount, totalPages: Math.ceil(totalCount / 100)});
  const service = { getConfiguracion: vi.fn(), getLotes: vi.fn(), getSeries: vi.fn(),
    configurar: vi.fn(), crearLote: vi.fn(), crearSerie: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    contexto.set(inicial);
    permisos.puede.mockReturnValue(true);
    service.getConfiguracion.mockImplementation((id: number) => of(ok(config(id))));
    service.getLotes.mockReturnValue(of(pagina([])));
    service.getSeries.mockReturnValue(of(pagina([])));
    TestBed.configureTestingModule({providers: [
      {provide: TenantContextService, useValue: {contextoVerificado: contexto}},
      {provide: PermisosRuntimeService, useValue: permisos}
    ]});
  });

  function crear(id = 7) {
    const c = TestBed.runInInjectionContext(() => new TrazabilidadVariantePanelComponent(service as unknown as TrazabilidadInventarioService));
    c.productoVarianteId = id;
    c.recargar();
    return c;
  }

  it.each(['ajena','vacia','paginacion'])('rechaza una lectura no verificable (%s)', modo => {
    if (modo === 'ajena') service.getConfiguracion.mockReturnValue(of(ok(config(8))));
    if (modo === 'vacia') service.getConfiguracion.mockReturnValue(EMPTY);
    if (modo === 'paginacion') service.getLotes.mockReturnValue(of(pagina([],1,1)));
    const c = crear();
    expect(c.configuracion()).toBeNull();
    expect(c.error()).toBeTruthy();
    expect(c.loading()).toBe(false);
    c.guardarPolitica();
    expect(service.configurar).not.toHaveBeenCalled();
  });

  it('reúne las páginas completas antes de habilitar operaciones', () => {
    const lotes = Array.from({length: 101}, (_,i) => ({id: i+1, productoVarianteId: 7, codigo: 'L-'+(i+1), activo: true}));
    service.getLotes.mockImplementation((_id: number, page: number) => of(pagina(page===1?lotes.slice(0,100):lotes.slice(100),page,101)));
    const c = crear();
    expect(c.lotes().length).toBe(101);
    expect(service.getLotes.mock.calls).toEqual([[7,1],[7,2]]);
    expect(c.configuracion()?.productoVarianteId).toBe(7);
  });

  it('cancela la lectura anterior cuando cambia la variante', () => {
    const pending = new Subject<unknown>();
    service.getConfiguracion.mockReturnValueOnce(pending);
    const c = crear();
    c.productoVarianteId = 8;
    c.recargar();
    pending.next(ok(config(7))); pending.complete();
    expect(c.configuracion()?.productoVarianteId).toBe(8);
  });

  it('descarta respuesta tardía tras el cambio de empresa y niega escrituras', () => {
    const pending = new Subject<unknown>();
    service.getConfiguracion.mockReturnValueOnce(pending);
    const c = crear();
    contexto.set({...inicial, empresaId: 2});
    pending.next(ok(config(7))); pending.complete();
    expect(c.configuracion()).toBeNull();
    c.guardarPolitica(); c.crearLote(); c.crearSerie();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
  });

  it('preserva lectura pero no ejecuta mutaciones sin permisos', () => {
    permisos.puede.mockImplementation((_modulo: string, accion: string) => accion === 'Ver');
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.nuevoLoteCodigo = 'QA-LOTE'; c.nuevaSerieNumero = 'QA-SERIE';
    c.guardarPolitica(); c.crearLote(); c.crearSerie();
    expect(c.configuracion()).not.toBeNull();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
  });

  it.each([false,true])('requiere relectura concordante de política (%s)', persistida => {
    const c = crear();
    c.controlaLote = true; c.controlaNumeroSerie = true;
    service.configurar.mockReturnValue(of(ok(config(7,true))));
    service.getConfiguracion.mockReturnValue(of(ok(config(7,persistida))));
    c.guardarPolitica();
    expect(service.configurar).toHaveBeenCalledTimes(1);
    expect(service.getConfiguracion).toHaveBeenCalledTimes(2);
    expect(!!c.success()).toBe(persistida);
    expect(c.configuracion() !== null).toBe(persistida);
  });

  it('un guardado vacío no habilita nuevas escrituras sin recarga', () => {
    const c = crear();
    service.configurar.mockReturnValue(EMPTY);
    c.guardarPolitica(); c.guardarPolitica();
    expect(service.configurar).toHaveBeenCalledTimes(1);
    expect(c.configuracion()).toBeNull();
    expect(c.saving()).toBe(false);
    expect(c.success()).toBe('');
  });

  it('rechaza política de vencimiento sin lote y número de serie superior al dominio', () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.controlaLote = false; c.controlaFechaVencimiento = true;
    expect(c.politicaValida()).toBe(false);
    c.guardarPolitica();
    c.controlaLote = true; c.controlaFechaVencimiento = false;
    c.nuevaSerieNumero = 'X'.repeat(121);
    c.crearSerie();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
  });

  it('verifica el lote devuelto y su existencia persistida', () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    const lote = {id: 21, productoVarianteId: 7, codigo: 'LOTE-QA', activo: true, fechaFabricacion: null, fechaVencimiento: null};
    c.nuevoLoteCodigo = 'lote-qa';
    service.crearLote.mockReturnValue(of(ok(lote)));
    service.getLotes.mockReturnValue(of(pagina([lote])));
    c.crearLote();
    expect(c.success()).toContain('Lote registrado');
    expect(c.lotes()).toEqual([lote]);
    expect(service.crearLote).toHaveBeenCalledTimes(1);
  });

  it('no anuncia serie registrada si falta en la relectura', () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.nuevaSerieNumero = 'serie-qa';
    service.crearSerie.mockReturnValue(of(ok({id:22, productoVarianteId:7, numeroSerie:'SERIE-QA', loteInventarioId:null, estado:1})));
    c.crearSerie();
    expect(c.success()).toBe('');
    expect(c.configuracion()).toBeNull();
    expect(c.error()).toContain('verificar');
  });

  it('reacciona al parámetro de ruta y descarta IDs fuera del entero de API', () => {
    const params = new BehaviorSubject(convertToParamMap({varianteId:'7'}));
    const c = TestBed.runInInjectionContext(() => new TrazabilidadVariantePageComponent({paramMap:params} as unknown as ActivatedRoute));
    c.ngOnInit();
    expect(c.productoVarianteId()).toBe(7);
    params.next(convertToParamMap({varianteId:'2147483648'}));
    expect(c.productoVarianteId()).toBe(0);
    expect(c.error()).toBeTruthy();
    params.next(convertToParamMap({varianteId:'8'}));
    expect(c.productoVarianteId()).toBe(8);
    expect(c.error()).toBe('');
  });
});
