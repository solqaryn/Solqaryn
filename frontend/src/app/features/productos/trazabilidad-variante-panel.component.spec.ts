import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { EMPTY, of, Subject, BehaviorSubject } from 'rxjs';
import { FormatoRegionalService } from '../../shared/localizacion/formato-regional.service';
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

  const confirmar = vi.fn(async () => true);
  beforeEach(() => {
    vi.resetAllMocks();
    confirmar.mockResolvedValue(true);
    contexto.set(inicial);
    permisos.puede.mockReturnValue(true);
    service.getConfiguracion.mockImplementation((id: number) => of(ok(config(id))));
    service.getLotes.mockReturnValue(of(pagina([])));
    service.getSeries.mockReturnValue(of(pagina([])));
    TestBed.configureTestingModule({imports: [TrazabilidadVariantePanelComponent], providers: [
      {provide: TrazabilidadInventarioService, useValue: service},
      {provide: FormatoRegionalService, useValue: {estado: () => ({locale:'es-HN',zona:'America/Tegucigalpa',moneda:'USD',precision:2})}},
      {provide: TenantContextService, useValue: {contextoVerificado: contexto}},
      {provide: Router, useValue: {navigate:vi.fn().mockResolvedValue(true)}},
      {provide: AppAlertService, useValue: { confirmar }},
      {provide: PermisosRuntimeService, useValue: permisos}
    ]});
  });

  function crear(id = 7) {
    const c = TestBed.runInInjectionContext(() => new TrazabilidadVariantePanelComponent(service as unknown as TrazabilidadInventarioService));
    c.productoVarianteId = id;
    c.recargar();
    return c;
  }

  it.each(['ajena','vacia','paginacion'])('rechaza una lectura no verificable (%s)', async modo => {
    if (modo === 'ajena') service.getConfiguracion.mockReturnValue(of(ok(config(8))));
    if (modo === 'vacia') service.getConfiguracion.mockReturnValue(EMPTY);
    if (modo === 'paginacion') service.getLotes.mockReturnValue(of(pagina([],1,1)));
    const c = crear();
    expect(c.configuracion()).toBeNull();
    expect(c.error()).toBeTruthy();
    expect(c.loading()).toBe(false);
    await c.guardarPolitica();
    expect(service.configurar).not.toHaveBeenCalled();
  });

  it('reúne las páginas completas antes de habilitar operaciones', async () => {
    const lotes = Array.from({length: 101}, (_,i) => ({id: i+1, productoVarianteId: 7, codigo: 'L-'+(i+1), activo: true}));
    service.getLotes.mockImplementation((_id: number, page: number) => of(pagina(page===1?lotes.slice(0,100):lotes.slice(100),page,101)));
    const c = crear();
    expect(c.lotes().length).toBe(101);
    expect(service.getLotes.mock.calls).toEqual([[7,1],[7,2]]);
    expect(c.configuracion()?.productoVarianteId).toBe(7);
  });

  it('cancela la lectura anterior cuando cambia la variante', async () => {
    const pending = new Subject<unknown>();
    service.getConfiguracion.mockReturnValueOnce(pending);
    const c = crear();
    c.productoVarianteId = 8;
    c.recargar();
    pending.next(ok(config(7))); pending.complete();
    expect(c.configuracion()?.productoVarianteId).toBe(8);
  });

  it('descarta respuesta tardía tras el cambio de empresa y niega escrituras', async () => {
    const pending = new Subject<unknown>();
    service.getConfiguracion.mockReturnValueOnce(pending);
    const c = crear();
    contexto.set({...inicial, empresaId: 2});
    pending.next(ok(config(7))); pending.complete();
    expect(c.configuracion()).toBeNull();
    await c.guardarPolitica(); await c.crearLote(); await c.crearSerie();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
  });

  it('preserva lectura pero no ejecuta mutaciones sin permisos', async () => {
    permisos.puede.mockImplementation((_modulo: string, accion: string) => accion === 'Ver');
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.nuevoLoteCodigo = 'QA-LOTE'; c.nuevaSerieNumero = 'QA-SERIE';
    await c.guardarPolitica(); await c.crearLote(); await c.crearSerie();
    expect(c.configuracion()).not.toBeNull();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
  });

  it.each([false,true])('requiere relectura concordante de política (%s)', async persistida => {
    const c = crear();
    c.controlaLote = true; c.controlaNumeroSerie = true;
    service.configurar.mockReturnValue(of(ok(config(7,true))));
    service.getConfiguracion.mockReturnValue(of(ok(config(7,persistida))));
    await c.guardarPolitica();
    expect(service.configurar).toHaveBeenCalledTimes(1);
    expect(service.getConfiguracion).toHaveBeenCalledTimes(2);
    expect(!!c.success()).toBe(persistida);
    expect(c.configuracion() !== null).toBe(persistida);
  });

  it('un guardado vacío no habilita nuevas escrituras sin recarga', async () => {
    const c = crear();
    service.configurar.mockReturnValue(EMPTY);
    await c.guardarPolitica();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
    c.controlaLote = true;
    await c.guardarPolitica(); await c.guardarPolitica();
    expect(service.configurar).toHaveBeenCalledTimes(1);
    expect(c.configuracion()).toBeNull();
    expect(c.saving()).toBe(false);
    expect(c.success()).toBe('');
  });

  it('rechaza política de vencimiento sin lote y número de serie superior al dominio', async () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.controlaLote = false; c.controlaFechaVencimiento = true;
    expect(c.politicaValida()).toBe(false);
    await c.guardarPolitica();
    c.controlaLote = true; c.controlaFechaVencimiento = false;
    c.nuevaSerieNumero = 'X'.repeat(121);
    await c.crearSerie();
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
  });

  it('verifica el lote devuelto y su existencia persistida', async () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    const lote = {id: 21, productoVarianteId: 7, codigo: 'LOTE-QA', activo: true, fechaFabricacion: null, fechaVencimiento: null};
    c.nuevoLoteCodigo = 'lote-qa';
    service.crearLote.mockReturnValue(of(ok(lote)));
    service.getLotes.mockReturnValue(of(pagina([lote])));
    await c.crearLote();
    expect(c.success()).toContain('Lote registrado');
    expect(c.lotes()).toEqual([lote]);
    expect(service.crearLote).toHaveBeenCalledTimes(1);
  });

  it('no anuncia serie registrada si falta en la relectura', async () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.nuevaSerieNumero = 'serie-qa';
    service.crearSerie.mockReturnValue(of(ok({id:22, productoVarianteId:7, numeroSerie:'SERIE-QA', loteInventarioId:null, estado:1})));
    await c.crearSerie();
    expect(c.success()).toBe('');
    expect(c.configuracion()).toBeNull();
    expect(c.error()).toContain('verificar');
  });

  it('reacciona al parámetro de ruta y descarta IDs fuera del entero de API', async () => {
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

  it('cancela política, lote y serie sin escrituras y conserva los valores', async () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.nuevoLoteCodigo = 'QA-LOTE'; c.nuevaSerieNumero = 'QA-SERIE';
    confirmar.mockResolvedValue(false);
    c.controlaNumeroSerie = false;
    await c.guardarPolitica();
    expect(c.controlaNumeroSerie).toBe(false);
    c.controlaNumeroSerie = true;
    await c.crearLote(); await c.crearSerie();
    expect(confirmar).toHaveBeenCalledTimes(3);
    expect(service.configurar).not.toHaveBeenCalled();
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(service.crearSerie).not.toHaveBeenCalled();
    expect(c.nuevoLoteCodigo).toBe('QA-LOTE');
    expect(c.nuevaSerieNumero).toBe('QA-SERIE');
  });

  it('deniega la aceptación tardía si cambia la variante, la cuenta o el borrador', async () => {
    service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
    const c = crear();
    c.nuevoLoteCodigo = 'QA-LOTE';
    let aceptar!: (value: boolean) => void;
    confirmar.mockImplementationOnce(() => new Promise<boolean>(r => aceptar = r));
    const pendiente = c.crearLote();
    await c.crearSerie();
    c.nuevoLoteCodigo = 'OTRO';
    aceptar(true); await pendiente;
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(c.ocupado()).toBe(false);
    confirmar.mockImplementationOnce(() => new Promise<boolean>(r => aceptar = r));
    const segundo = c.crearLote();
    contexto.set({...inicial, empresaId: 2});
    aceptar(true); await segundo;
    expect(service.crearLote).not.toHaveBeenCalled();
    expect(c.ocupado()).toBe(false);
  });
  it('confirma descartes al recargar política local; rechazo conserva valores y no escribe',async()=>{
    const c=crear();c.controlaLote=true;
    confirmar.mockResolvedValueOnce(false);
    await c.recargar();expect(c.controlaLote).toBe(true);
    expect(service.getConfiguracion).toHaveBeenCalledTimes(1);
    await c.recargar();expect(c.controlaLote).toBe(false);
    expect(service.getConfiguracion).toHaveBeenCalledTimes(2);
    expect(service.configurar).not.toHaveBeenCalled();
  });
  it('deniega el cambio de variante al perder empresa durante la decisión',async()=>{
    const c=crear();c.controlaLote=true;
    confirmar.mockImplementationOnce(async()=>{contexto.set({...inicial,empresaId:2});return true;});
    expect(await c.confirmarDescarte()).toBe(false);
    expect(service.configurar).not.toHaveBeenCalled();
  });


  describe('AUD01 estados visibles del panel vigente', () => {
    function montar() {
      const fixture = TestBed.createComponent(TrazabilidadVariantePanelComponent);
      fixture.componentRef.setInput('productoVarianteId', 7);
      fixture.detectChanges();
      return {fixture, host: fixture.nativeElement as HTMLElement, componente: fixture.componentInstance};
    }
    function boton(host: HTMLElement, label: string): HTMLButtonElement {
      const found = host.querySelector<HTMLButtonElement>('button[aria-label="' + label + '"]');
      expect(found).not.toBeNull();
      return found!;
    }
    it('muestra carga real, bloquea interacción y distingue lotes/series vacíos', () => {
      const pending = new Subject<unknown>();
      service.getConfiguracion.mockReturnValueOnce(pending);
      const {fixture, host} = montar();
      expect(host.querySelector('.trace-card')?.getAttribute('aria-busy')).toBe('true');
      expect(host.querySelector('.loading')?.textContent).toContain('Cargando trazabilidad');
      expect(boton(host,'Actualizar').disabled).toBe(true);
      expect(host.querySelector('fieldset.policy')).toBeNull();
      pending.next(ok(config(7,true))); pending.complete(); fixture.detectChanges();
      expect(host.querySelector('.trace-card')?.getAttribute('aria-busy')).toBe('false');
      expect(host.querySelector('.loading')).toBeNull();
      expect(host.querySelector('fieldset.policy')).not.toBeNull();
      expect(host.textContent).toContain('Aún no hay lotes registrados');
      expect(host.textContent).toContain('Aún no hay números de serie registrados');
      expect(host.querySelector('[role="alert"]')).toBeNull();
      expect(boton(host,'Registrar lote').disabled).toBe(true);
    });

    it('muestra error controlado, oculta edición y recupera mediante actualizar', async () => {
      const pending = new Subject<unknown>();
      service.getConfiguracion.mockReturnValueOnce(pending);
      const {fixture, host} = montar();
      pending.error(new Error('detalle interno no visible')); fixture.detectChanges();
      expect(host.querySelector('[role="alert"]')?.textContent).toContain('No se pudo cargar la trazabilidad');
      expect(host.textContent).not.toContain('detalle interno no visible');
      expect(host.querySelector('fieldset.policy')).toBeNull();
      expect(host.querySelector('.trace-card')?.getAttribute('aria-busy')).toBe('false');
      service.getConfiguracion.mockReturnValue(of(ok(config(7,false))));
      boton(host,'Actualizar').click(); await fixture.whenStable(); fixture.detectChanges();
      expect(host.querySelector('[role="alert"]')).toBeNull();
      expect(host.querySelector('.policy-empty')?.textContent).toContain('La variante no exige captura');
      expect(host.querySelector('fieldset.policy')).not.toBeNull();
    });

    it('expone población propia y deshabilita controles al tener sólo Ver', () => {
      permisos.puede.mockImplementation((_modulo: string, accion: string) => accion === 'Ver');
      service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
      service.getLotes.mockReturnValue(of(pagina([{id:31,productoVarianteId:7,codigo:'QA-LOTE-VISIBLE',activo:true,fechaFabricacion:null,fechaVencimiento:null}])));
      service.getSeries.mockReturnValue(of(pagina([{id:32,productoVarianteId:7,numeroSerie:'QA-SERIE-VISIBLE',loteInventarioId:31,estado:1}])));
      const {fixture, host} = montar();
      expect(host.textContent).toContain('QA-LOTE-VISIBLE');
      expect(host.textContent).toContain('QA-SERIE-VISIBLE');
      expect(host.querySelectorAll('.records .record').length).toBe(2);
      expect(host.querySelector<HTMLFieldSetElement>('fieldset.policy')?.disabled).toBe(true);
      expect(boton(host,'Guardar política').disabled).toBe(true);
      expect(boton(host,'Registrar lote').disabled).toBe(true);
      expect(boton(host,'Registrar serie').disabled).toBe(true);
      boton(host,'Registrar lote').click(); fixture.detectChanges();
      expect(service.crearLote).not.toHaveBeenCalled();
      expect(confirmar).not.toHaveBeenCalled();
    });

    it('cancelar conserva el formulario y sólo muestra éxito tras relectura', async () => {
      service.getConfiguracion.mockReturnValue(of(ok(config(7,true))));
      const {fixture, host, componente} = montar();
      const lote={id:41,productoVarianteId:7,codigo:'QA-ESTADO-VISIBLE',activo:true,fechaFabricacion:null,fechaVencimiento:null};
      componente.nuevoLoteCodigo=lote.codigo; fixture.detectChanges();
      expect(boton(host,'Registrar lote').disabled).toBe(false);
      confirmar.mockResolvedValueOnce(false);
      boton(host,'Registrar lote').click(); await fixture.whenStable(); fixture.detectChanges();
      expect(service.crearLote).not.toHaveBeenCalled();
      expect(componente.nuevoLoteCodigo).toBe(lote.codigo);
      expect(host.querySelector('[role="status"]')).toBeNull();
      service.crearLote.mockReturnValue(of(ok(lote)));
      service.getLotes.mockReturnValue(of(pagina([lote])));
      boton(host,'Registrar lote').click(); await fixture.whenStable(); fixture.detectChanges();
      expect(service.crearLote).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[role="status"]')?.textContent).toContain('Lote registrado');
      expect(host.textContent).toContain(lote.codigo);
      expect(host.querySelector('[role="alert"]')).toBeNull();
    });
  });

});
