import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { CargasMasivasComponent } from './cargas-masivas.component';
import { CargaMasivaService } from '../../services/carga-masiva.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CargaMasivaConfiguracion, CargaMasivaDetalle, CargaMasivaProgreso } from '../../core/models/carga-masiva.model';

const ok = <T>(data: T) => ({success:true,data,message:'',errors:[]});
const ctx = (empresaId: number): TenantContextoVerificado => ({empresaId,usuarioId:7,rolId:1,rolNombre:'Operador',esAdministrador:false});
const config: CargaMasivaConfiguracion = {
  maximoBytes:5242880,maximoFilas:1000,extensionesPermitidas:['.csv','.xlsx'],
  tipos:[{tipo:'Clientes',nombre:'Clientes',descripcion:'Clientes',columnas:['Nombre'],versionPlantilla:'M9.1'}],
  versionPlantillaActual:'M9.1',tamanoLoteProcesamiento:250,maximoFilasVistaPrevia:200,
  etapasProceso:['Carga','Lectura','Validacion','VistaPrevia','Confirmacion']
};
const detalle = (id=7, estado: CargaMasivaDetalle['estado']='Validada'): CargaMasivaDetalle => ({
  id,tipo:'Clientes',estado,nombreArchivo:'qa.csv',tamanoBytes:10,totalFilas:1,filasValidas:1,filasConError:0,
  filasConAdvertencia:0,filasProcesadas:estado==='Confirmada'?1:0,registrosCreados:estado==='Confirmada'?1:0,
  registrosActualizados:0,fechaCreacion:'2026-12-13T00:00:00Z',puedeConfirmarse:estado==='Validada',archivoReutilizado:false,
  filas:[{numeroFila:2,accion:'Crear',esValida:true,datos:{Nombre:'QA'},mensajes:[]}],errores:[]
});
const page = (...items: CargaMasivaDetalle[]) => ok({items,page:1,pageSize:20,totalCount:items.length,totalPages:items.length?1:0});
const progress = (id:number): CargaMasivaProgreso => ({
  id,estado:'Validada',etapaActual:'VistaPrevia',porcentaje:75,totalFilas:1,filasCorrectas:1,filasConError:0,
  filasOmitidas:0,filasProcesadas:0,registrosCreados:0,registrosActualizados:0,versionPlantilla:'M9.1',etapas:[]
});

describe('Cargas masivas: contexto y confirmación',()=>{
  let c: CargasMasivasComponent;
  const tenant = signal<TenantContextoVerificado | null>(null);
  const grants = signal<string[]>([]);
  const api={getConfiguracion:vi.fn(),getPaged:vi.fn(),getById:vi.fn(),getProgreso:vi.fn(),
    validar:vi.fn(),confirmar:vi.fn(),descargarPlantilla:vi.fn(),descargarErrores:vi.fn()};
  const alerts={confirmar:vi.fn()};
  beforeEach(()=>{
    vi.resetAllMocks();
    tenant.set(ctx(1));grants.set(['Ver','ConsultarHistorial','Importar','Confirmar','Exportar']);
    api.getConfiguracion.mockReturnValue(of(ok(config)));api.getPaged.mockReturnValue(of(page()));
    api.getById.mockImplementation((id:number)=>of(ok(detalle(id))));
    api.getProgreso.mockImplementation((id:number)=>of(ok(progress(id))));
    api.validar.mockReturnValue(of(ok(detalle())));api.confirmar.mockReturnValue(of(ok(detalle(7,'Confirmada'))));
    alerts.confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:tenant}},
      {provide:PermisosRuntimeService,useValue:{puede:(_m:string,a:string)=>grants().includes(a)}}
    ]});
    c=TestBed.runInInjectionContext(()=>new CargasMasivasComponent(api as unknown as CargaMasivaService,alerts as unknown as AppAlertService));
    TestBed.tick();
  });
  it('carga configuración e historial autorizados',()=>{
    expect(c.configuracion()).toEqual(config);expect(c.loading()).toBe(false);
    expect(api.getPaged).toHaveBeenCalledWith(1,20,'');
  });
  it('rechaza el sobre fallido y permite recuperar la configuración',()=>{
    api.getConfiguracion.mockReturnValueOnce(of({...ok(config),success:false,message:'rechazada'}));
    c.cargarConfiguracion();expect(c.configuracion()).toBeNull();expect(c.error()).toBe('rechazada');expect(c.loading()).toBe(false);
    c.cargarConfiguracion();expect(c.configuracion()).toEqual(config);
  });
  it('finaliza una respuesta vacía sin habilitar una configuración inválida',()=>{
    api.getConfiguracion.mockReturnValueOnce(EMPTY);c.cargarConfiguracion();
    expect(c.loading()).toBe(false);expect(c.configuracion()).toBeNull();expect(c.error()).toBeTruthy();
  });
  it('bloquea el segundo diálogo y ejecuta una sola confirmación',async()=>{
    let decidir!: (v:boolean)=>void;
    alerts.confirmar.mockReturnValue(new Promise<boolean>(r=>decidir=r));c.detalle.set(detalle());
    const first=c.confirmar();await c.confirmar();
    expect(alerts.confirmar).toHaveBeenCalledTimes(1);expect(api.confirmar).not.toHaveBeenCalled();
    decidir(true);await first;
    expect(api.confirmar).toHaveBeenCalledTimes(1);expect(api.confirmar).toHaveBeenCalledWith(7);
    expect(c.detalle()?.estado).toBe('Confirmada');expect(c.confirmando()).toBe(false);
  });
  it('cancela sin mutar y libera el bloqueo',async()=>{
    alerts.confirmar.mockResolvedValue(false);c.detalle.set(detalle());await c.confirmar();
    expect(api.confirmar).not.toHaveBeenCalled();expect(c.confirmando()).toBe(false);expect(c.detalle()?.id).toBe(7);
  });
  it('invalida el diálogo si cambia empresa incluso antes del siguiente ciclo',async()=>{
    let decidir!: (v:boolean)=>void;
    alerts.confirmar.mockReturnValue(new Promise<boolean>(r=>decidir=r));c.detalle.set(detalle());
    const first=c.confirmar();tenant.set(ctx(2));decidir(true);await first;
    expect(api.confirmar).not.toHaveBeenCalled();TestBed.tick();
    expect(c.detalle()).toBeNull();expect(c.confirmando()).toBe(false);
  });
  it('rechaza confirmación de otro ID y exige relectura explícita si queda validada',async()=>{
    c.detalle.set(detalle());api.confirmar.mockReturnValueOnce(of(ok(detalle(99,'Confirmada'))));
    await c.confirmar();expect(api.getById).toHaveBeenCalledWith(7);expect(c.detalle()?.id).toBe(7);
    expect(c.confirmacionIncierta()).toBe(true);expect(c.mensaje()).toBeNull();
    await c.confirmar();expect(api.confirmar).toHaveBeenCalledTimes(1);
    c.consultarEstado();expect(c.confirmacionIncierta()).toBe(false);
  });
  it('reconcilia transporte perdido con estado persistido sin afirmar respuesta positiva',async()=>{
    c.detalle.set(detalle());api.confirmar.mockReturnValueOnce(throwError(()=>({status:0})));
    api.getById.mockReturnValueOnce(of(ok(detalle(7,'Confirmada'))));await c.confirmar();
    expect(c.detalle()?.estado).toBe('Confirmada');expect(c.confirmacionIncierta()).toBe(false);expect(c.mensaje()).toBeNull();
    expect(api.getById).toHaveBeenCalledWith(7);
  });
  it('permite recuperar una confirmación incierta aunque falle la primera relectura',async()=>{
    c.detalle.set(detalle());api.confirmar.mockReturnValueOnce(throwError(()=>({status:0})));
    api.getById.mockReturnValueOnce(throwError(()=>({status:503})));await c.confirmar();
    expect(c.detalle()).toBeNull();expect(c.confirmacionIncierta()).toBe(true);
    api.getById.mockReturnValueOnce(of(ok(detalle(7,'Confirmada'))));c.consultarEstado();
    expect(c.detalle()?.estado).toBe('Confirmada');expect(c.confirmacionIncierta()).toBe(false);
    expect(api.getById).toHaveBeenNthCalledWith(2,7);expect(api.confirmar).toHaveBeenCalledTimes(1);
  });
  it('no acepta un detalle ajeno a la identidad solicitada',()=>{
    api.getById.mockReturnValueOnce(of(ok(detalle(99))));c.verCarga(detalle(7));
    expect(c.detalle()).toBeNull();expect(c.abriendo()).toBe(false);expect(c.error()).toBeTruthy();
  });
  it('ignora el historial tardío de otra búsqueda',()=>{
    const older=new Subject<ReturnType<typeof page>>();const newer=new Subject<ReturnType<typeof page>>();
    api.getPaged.mockReturnValueOnce(older).mockReturnValueOnce(newer);
    c.busqueda='a';c.cargarHistorial();c.busqueda='b';c.cargarHistorial();
    newer.next(page(detalle(8)));older.next(page(detalle(7)));
    expect(c.historial().map(x=>x.id)).toEqual([8]);
  });
  it('ignora el progreso después de reiniciar el borrador',()=>{
    const late=new Subject<ReturnType<typeof ok<CargaMasivaProgreso>>>();
    api.getProgreso.mockReturnValueOnce(late);c.detalle.set(detalle());c.cargarProgreso(7);
    c.reiniciar();late.next(ok(progress(7)));expect(c.progreso()).toBeNull();expect(c.detalle()).toBeNull();
  });
  it('rechaza etapas de progreso incompatibles sin romper la vista previa',()=>{
    c.detalle.set(detalle());api.getProgreso.mockReturnValueOnce(of(ok({...progress(7),etapas:[null]})));
    c.cargarProgreso(7);expect(c.progreso()).toBeNull();expect(c.detalle()?.id).toBe(7);
  });
  it('no publica respuestas de validación después de cambiar empresa',async()=>{
    const late=new Subject<ReturnType<typeof ok<CargaMasivaDetalle>>>();
    api.validar.mockReturnValueOnce(late);c.archivo.set(new File(['Nombre\\nQA'],'qa.csv'));await c.validar();
    tenant.set(ctx(2));late.next(ok(detalle()));TestBed.tick();
    expect(c.detalle()).toBeNull();expect(c.archivo()).toBeNull();expect(c.validando()).toBe(false);
  });
  it('rechaza una fila de vista previa incompatible',async()=>{
    c.archivo.set(new File(['Nombre\\nQA'],'qa.csv'));
    api.validar.mockReturnValueOnce(of(ok({...detalle(),filas:[null]})));await c.validar();
    expect(c.detalle()).toBeNull();expect(c.error()).toBeTruthy();expect(c.validando()).toBe(false);
  });
  it('no consulta ni muta con autorización revocada',async()=>{
    grants.set(['Ver']);TestBed.tick();c.detalle.set(detalle());c.archivo.set(new File(['QA'],'qa.csv'));
    await c.validar();await c.confirmar();c.descargarPlantilla('csv');c.descargarErrores('csv');c.verCarga(detalle());
    expect(api.validar).not.toHaveBeenCalled();expect(api.confirmar).not.toHaveBeenCalled();
    expect(api.descargarPlantilla).not.toHaveBeenCalled();expect(api.descargarErrores).not.toHaveBeenCalled();expect(api.getById).not.toHaveBeenCalled();
  });
  it('rechaza la validación sin expediente y no acepta otro archivo ni empresa',async()=>{
    const file=new File(['Nombre,Activo\nQA,Si'],'qa.csv');
    c.archivo.set(file);alerts.confirmar.mockResolvedValueOnce(false);await c.validar();
    expect(api.validar).not.toHaveBeenCalled();expect(c.validando()).toBe(false);
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let pending=c.validar();
    c.archivo.set(new File(['otro'],'otro.csv'));aceptar(true);await pending;expect(api.validar).not.toHaveBeenCalled();
    c.archivo.set(file);alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));pending=c.validar();
    tenant.set(ctx(2));aceptar(true);await pending;expect(api.validar).not.toHaveBeenCalled();
  });
});
