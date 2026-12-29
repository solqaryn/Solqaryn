import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CatalogoGeograficoService, GeoPaisPlataforma } from '../../services/catalogo-geografico.service';
import { CatalogoGeograficoDialogComponent } from './catalogo-geografico-dialog.component';
import { ApiResponse } from '../../core/models/api-response.model';

const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
const pagina = <T>(items:T[]) => ({ items, total: items.length, pagina:1, tamano:25 });
const row: GeoPaisPlataforma = {
  pais:{id:1,isoAlfa2:'US',isoAlfa3:'USA',nombre:'País de prueba',region:{id:2,codigo:'029',nombre:'Región'},prefijos:[],idiomas:[],monedas:[],zonasHorarias:[]},
  activo:true,revision:1,fuenteId:3,prefijos:[],idiomas:[],monedas:[],zonasHorarias:[]
};
describe('GEO-01 catálogo geográfico: autoridad y confirmación',()=>{
  const generacion=signal(1), auth=signal(true), plataforma=signal(true), contexto=signal<null | {empresaId:number;esRevisionPlataforma:boolean}>(null);
  const api={paisesPlataforma:vi.fn(),paisesEmpresa:vi.fn(),fuentes:vi.fn(),referencias:vi.fn(),estadoPais:vi.fn()};
  const alerts={confirmar:vi.fn(),notificar:vi.fn()};
  const permisos=vi.fn();
  const close=vi.fn();
  let componente:CatalogoGeograficoDialogComponent;
  async function crear(global=true) {
    plataforma.set(global); contexto.set(global?null:{empresaId:10,esRevisionPlataforma:false});
    TestBed.configureTestingModule({providers:[
      {provide:AuthService,useValue:{generacionSesion:generacion,isAuthenticated:auth,sesionPlataforma:plataforma,capacidadesPlataforma:permisos}},
      {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
      {provide:CatalogoGeograficoService,useValue:api},{provide:AppAlertService,useValue:alerts},
      {provide:MatDialogRef,useValue:{close,keydownEvents:()=>of()}},{provide:MAT_DIALOG_DATA,useValue:{plataforma:global}}
    ]});
    const fixture=TestBed.createComponent(CatalogoGeograficoDialogComponent);
    componente=fixture.componentInstance; fixture.detectChanges(); await fixture.whenStable();
    return fixture;
  }
  beforeEach(()=>{
    vi.resetAllMocks();generacion.set(1);auth.set(true);plataforma.set(true);
    permisos.mockReturnValue(of(ok(['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','ConfiguracionPlataforma:Desactivar'])));
    api.paisesPlataforma.mockReturnValue(of(ok(pagina([row]))));api.paisesEmpresa.mockReturnValue(of(ok(pagina([row.pais]))));
    api.fuentes.mockReturnValue(of(ok(pagina([]))));api.referencias.mockReturnValue(of(ok(pagina([]))));
    api.estadoPais.mockReturnValue(of(ok({...row,activo:false,revision:2})));
    alerts.confirmar.mockResolvedValue(true);alerts.notificar.mockResolvedValue(undefined);
  });
  it('no ejecuta la baja si el usuario cancela',async()=>{
    await crear(); alerts.confirmar.mockResolvedValue(false);
    await componente.estadoPais(row);expect(api.estadoPais).not.toHaveBeenCalled();
  });
  it('revalida autoridad y ejecuta una sola baja con revisión exacta',async()=>{
    await crear();await componente.estadoPais(row);
    expect(api.estadoPais).toHaveBeenCalledExactlyOnceWith(1,false,1);
    expect(alerts.notificar).toHaveBeenCalled();
  });
  it('bloquea permiso revocado antes de enviar, aun con confirmación positiva',async()=>{
    await crear();permisos.mockReturnValue(of(ok(['ConfiguracionPlataforma:Ver'])));
    await componente.estadoPais(row);expect(api.estadoPais).not.toHaveBeenCalled();
  });
  it('lectura empresarial nunca consulta endpoints globales ni expone acciones',async()=>{
    const fixture=await crear(false);
    expect(api.paisesEmpresa).toHaveBeenCalled();expect(api.paisesPlataforma).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[aria-label="Crear registro geográfico"]')).toBeNull();
    expect(componente.puede('Crear')).toBe(false);
  });
  it('no recibe los datos de una sesión anterior',async()=>{
    await crear();
    const respuesta=new Subject<ApiResponse<ReturnType<typeof pagina<GeoPaisPlataforma>>>>();
    api.paisesPlataforma.mockReturnValue(respuesta);const carga=componente.cargar();await Promise.resolve();await Promise.resolve();
    generacion.set(2);respuesta.next(ok(pagina([row])));respuesta.complete();await carga;
    expect(componente.paises()).toEqual([]);
  });
  it('AUD01 búsqueda: no presenta ausencia de fuentes cuando la consulta falla',async()=>{
    const fixture=await crear();
    componente.alta();await fixture.whenStable();
    const respuesta=new Subject<unknown>();
    api.fuentes.mockReturnValue(respuesta);
    const carga=componente.cargarLookup();fixture.detectChanges();
    const el=fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Consultando referencias');
    expect(el.textContent).not.toContain('No hay fuentes para la búsqueda');
    respuesta.error(new Error('detalle privado'));
    await carga;fixture.detectChanges();
    expect(el.querySelector('[role=alert]')).not.toBeNull();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo consultar la referencia');
    expect(el.textContent).not.toContain('No hay fuentes para la búsqueda');
    expect(el.textContent).not.toContain('detalle privado');
    api.fuentes.mockReturnValue(of(ok(pagina([]))));
    await componente.cargarLookup();fixture.detectChanges();
    expect(el.textContent).toContain('No hay fuentes para la búsqueda');
    expect(el.querySelector('[role=alert]')).toBeNull();
  });
});
