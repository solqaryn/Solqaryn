import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CosteoInventarioService } from '../../services/costeo-inventario.service';
import { CosteoInventarioComponent } from './costeo-inventario.component';
import { MetodoCosteoInventario as Metodo, type PoliticaCosteoInventario, type PoliticaCosteoInventarioQuery } from './costeo-inventario.model';

describe('QA lote 37: costeo, contexto, historial y relectura', () => {
  const inicial: TenantContextoVerificado = {usuarioId:1,empresaId:7,rolId:1,rolNombre:'Operador',esAdministrador:false};
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permisos = {puede: vi.fn((_modulo: string, _accion: string) => true)};
  const metodos = [{id:Metodo.PromedioPonderado,nombre:'Promedio ponderado'},
    {id:Metodo.FIFO,nombre:'FIFO'},{id:Metodo.Estandar,nombre:'Estándar'}];
  const inicio='2026-12-13T10:00:00Z', cambio='2026-12-14T10:00:00Z';
  const anterior: PoliticaCosteoInventario = {id:11,empresaId:7,metodo:Metodo.PromedioPonderado,
    metodoNombre:'Promedio ponderado',motivo:'Inicial',vigenteDesdeUtc:inicio,vigenteHastaUtc:null,
    estaVigente:true,fechaCreacion:inicio,fechaActualizacion:inicio};
  const nueva: PoliticaCosteoInventario = {...anterior,id:12,metodo:Metodo.FIFO,metodoNombre:'FIFO',
    motivo:'Motivo QA',vigenteDesdeUtc:cambio,fechaCreacion:cambio,fechaActualizacion:cambio};
  const cerrada: PoliticaCosteoInventario = {...anterior,estaVigente:false,vigenteHastaUtc:cambio,fechaActualizacion:cambio};
  const ok = <T>(data: T) => ({success:true,data,message:'',errors:[]});
  const pagina = (items: PoliticaCosteoInventario[], q: PoliticaCosteoInventarioQuery = {}, total = items.length) =>
    ok({items,page:q.page ?? 1,pageSize:q.pageSize ?? 20,totalCount:total,totalPages:Math.ceil(total/(q.pageSize ?? 20))});
  const service = {getPoliticaVigente:vi.fn(),getMetodos:vi.fn(),getHistorial:vi.fn(),cambiarPolitica:vi.fn()};
  const confirmar=vi.fn();
  let c: CosteoInventarioComponent;
  beforeEach(() => {
    TestBed.resetTestingModule();
    vi.resetAllMocks();confirmar.mockResolvedValue(true);
    contexto.set(inicial);
    permisos.puede.mockReturnValue(true);
    service.getPoliticaVigente.mockReturnValue(of(ok(anterior)));
    service.getMetodos.mockReturnValue(of(ok(metodos)));
    service.getHistorial.mockImplementation((q: PoliticaCosteoInventarioQuery) => of(pagina([anterior],q)));
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
      {provide:PermisosRuntimeService,useValue:permisos},{provide:AppAlertService,useValue:{confirmar}}
    ]});
    c=TestBed.runInInjectionContext(() => new CosteoInventarioComponent(service as unknown as CosteoInventarioService,
      permisos as unknown as PermisosRuntimeService));
  });
  function preparar() { c.recargar(); c.metodoSeleccionado=Metodo.FIFO; c.motivo='  Motivo QA  '; }
  function persistir(registros=[nueva,cerrada]) {
    service.cambiarPolitica.mockReturnValue(of(ok(nueva)));
    service.getPoliticaVigente.mockReturnValue(of(ok(nueva)));
    service.getHistorial.mockImplementation((q: PoliticaCosteoInventarioQuery) => of(pagina(registros,q)));
  }
  it('permite crear la primera política propia sin adoptar datos globales', async () => {
    service.getPoliticaVigente.mockReturnValue(of(ok(null)));
    c.recargar(); expect(c.politicaCargada).toBe(true); expect(c.vigente).toBeNull();
    c.metodoSeleccionado=Metodo.FIFO; c.motivo='Motivo QA';
    persistir([nueva]); await c.cambiarPolitica();
    expect(c.vigente).toEqual(nueva); expect(c.changeSuccess).toContain('verificada');
    expect(c.historial).toEqual([nueva]);
  });
  it('verifica catálogo, política y página inicial', async () => {
    c.recargar();
    expect(c.vigente).toEqual(anterior);
    expect(c.historial).toEqual([anterior]);
    expect(c.loading).toBe(false);
    expect(c.historyLoading).toBe(false);
  });
  it.each(['vacia','identidad','ajena','catalogo','vigencia'])('rechaza lectura inicial incoherente: %s', caso => {
    if(caso==='vacia') service.getPoliticaVigente.mockReturnValue(EMPTY);
    if(caso==='identidad') service.getPoliticaVigente.mockReturnValue(of(ok({...anterior,empresaId:0})));
    if(caso==='ajena') service.getPoliticaVigente.mockReturnValue(of(ok({...anterior,empresaId:8})));
    if(caso==='catalogo') service.getMetodos.mockReturnValue(of(ok([metodos[0],metodos[1],metodos[1]])));
    if(caso==='vigencia') service.getPoliticaVigente.mockReturnValue(of(ok(cerrada)));
    c.recargar();
    expect(c.vigente).toBeNull(); expect(c.error).toBeTruthy();
    expect(c.loading).toBe(false); expect(service.getHistorial).not.toHaveBeenCalled();
  });
  it.each(['otra configuración','paginación','ausencia vigente','estado incoherente'])('no muestra historial incorrecto: %s', caso => {
    if(caso==='otra configuración') service.getHistorial.mockReturnValue(of(pagina([{...anterior,empresaId:202}])));
    if(caso==='paginación') service.getHistorial.mockReturnValue(of(pagina([],{},1)));
    if(caso==='ausencia vigente') service.getHistorial.mockReturnValue(of(pagina([])));
    if(caso==='estado incoherente') service.getHistorial.mockReturnValue(of(pagina([{...anterior,vigenteHastaUtc:cambio}])));
    c.recargar();
    expect(c.historial).toEqual([]); expect(c.totalCount).toBe(0);
    expect(c.historyError).toBeTruthy();
  });
  it('acepta historia cerrada con intervalo positivo y rechaza cierre igual al inicio', async () => {
    const historica = {...cerrada,id:10,vigenteDesdeUtc:'2026-12-12T10:00:00Z',
      vigenteHastaUtc:inicio,fechaCreacion:'2026-12-12T10:00:00Z',fechaActualizacion:inicio};
    service.getHistorial.mockReturnValueOnce(of(pagina([anterior,historica])));
    c.recargar();
    expect(c.historial).toEqual([anterior,historica]);
    service.getHistorial.mockReturnValueOnce(of(pagina([anterior,{...historica,vigenteDesdeUtc:inicio}])));
    c.cargarHistorial();
    expect(c.historial).toEqual([]); expect(c.historyError).toBeTruthy();
  });
  it('cancela la petición anterior y no reemplaza la página más reciente', async () => {
    c.recargar();
    const antigua=new Subject<unknown>();
    service.getHistorial.mockReturnValueOnce(antigua);
    c.cargarHistorial();
    c.filtroVigente=false;
    service.getHistorial.mockReturnValueOnce(of(pagina([cerrada])));
    c.aplicarFiltros();
    antigua.next(pagina([anterior])); antigua.complete();
    expect(c.historial).toEqual([cerrada]); expect(c.historyLoading).toBe(false);
  });
  it('descarta una respuesta posterior al cambio de membresía', async () => {
    const pending=new Subject<unknown>();
    service.getPoliticaVigente.mockReturnValueOnce(pending);
    c.recargar(); contexto.set({...inicial,empresaId:8});
    pending.next(ok(anterior)); pending.complete();
    expect(c.contextoVigente).toBe(false); expect(c.vigente).toBeNull();
    await c.cambiarPolitica(); c.cargarHistorial();
    expect(service.cambiarPolitica).not.toHaveBeenCalled();
    expect(service.getHistorial).not.toHaveBeenCalled();
  });
  it('permite lectura pero no cambio sin permiso de edición', async () => {
    permisos.puede.mockImplementation((_modulo: string, accion: string) => accion==='Ver');
    preparar();
    expect(c.vigente).toEqual(anterior); expect(c.cambioValido).toBe(false);
    await c.cambiarPolitica();
    expect(service.cambiarPolitica).not.toHaveBeenCalled();
  });
  it('rechaza método no catalogado y rango de fechas invertido', async () => {
    preparar();
    c.metodoSeleccionado=99 as Metodo; await c.cambiarPolitica();
    expect(service.cambiarPolitica).not.toHaveBeenCalled();
    c.desdeUtc='2026-12-15T10:00'; c.hastaUtc='2026-12-14T10:00';
    c.aplicarFiltros();
    expect(c.filterError).toBeTruthy();
    expect(service.getHistorial).toHaveBeenCalledTimes(1);
  });
  it('confirma la nueva política y el cierre exacto de la anterior por relectura', async () => {
    preparar(); persistir();
    await c.cambiarPolitica();
    expect(service.cambiarPolitica).toHaveBeenCalledWith({metodo:Metodo.FIFO,motivo:'Motivo QA'});
    expect(service.getPoliticaVigente).toHaveBeenCalledTimes(2);
    expect(service.getHistorial).toHaveBeenCalledWith({page:1,pageSize:2});
    expect(c.vigente).toEqual(nueva); expect(c.changeSuccess).toContain('verificada');
    expect(c.historial).toEqual([nueva,cerrada]); expect(c.saving).toBe(false);
  });
  it.each(['vacia','ajena','método','sin relectura','cierre faltante','fecha cierre','red'])('no confirma ni reintenta un cambio ambiguo: %s', async caso => {
    preparar(); persistir();
    if(caso==='vacia') service.cambiarPolitica.mockReturnValue(EMPTY);
    if(caso==='ajena') service.cambiarPolitica.mockReturnValue(of(ok({...nueva,empresaId:202})));
    if(caso==='método') service.cambiarPolitica.mockReturnValue(of(ok({...nueva,metodo:Metodo.Estandar})));
    if(caso==='sin relectura') service.getPoliticaVigente.mockReturnValue(of(ok(anterior)));
    if(caso==='cierre faltante') persistir([nueva]);
    if(caso==='fecha cierre') persistir([nueva,{...cerrada,vigenteHastaUtc:'2026-12-14T09:00:00Z'}]);
    if(caso==='red') service.cambiarPolitica.mockReturnValue(throwError(()=>new Error('red')));
    await c.cambiarPolitica(); await c.cambiarPolitica();
    expect(service.cambiarPolitica).toHaveBeenCalledTimes(1);
    expect(c.vigente).toBeNull(); expect(c.changeSuccess).toBe('');
    expect(c.error).toContain('verificar el guardado'); expect(c.saving).toBe(false);
  });
  it('impide doble envío y recarga durante el cambio; descarta respuesta tras revocación', async () => {
    preparar();
    const pending=new Subject<unknown>();
    service.cambiarPolitica.mockReturnValue(pending);
    await c.cambiarPolitica(); await c.cambiarPolitica(); c.recargar();
    expect(service.cambiarPolitica).toHaveBeenCalledTimes(1);
    expect(service.getPoliticaVigente).toHaveBeenCalledTimes(1);
    permisos.puede.mockImplementation((_modulo: string, accion: string) => accion==='Ver');
    pending.next(ok(nueva)); pending.complete();
    expect(c.vigente).toBeNull(); expect(c.changeSuccess).toBe('');
    expect(c.saving).toBe(false);
  });
  it('no cambia la política al rechazar ni con motivo o contexto alterado',async()=>{
    preparar();confirmar.mockResolvedValueOnce(false);await c.cambiarPolitica();
    expect(service.cambiarPolitica).not.toHaveBeenCalled();expect(c.saving).toBe(false);
    let aceptar!:(v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let pending=c.cambiarPolitica();
    c.motivo='Otro motivo';aceptar(true);await pending;expect(service.cambiarPolitica).not.toHaveBeenCalled();
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));pending=c.cambiarPolitica();
    contexto.set({...inicial,empresaId:8});aceptar(true);await pending;expect(service.cambiarPolitica).not.toHaveBeenCalled();
  });
});
