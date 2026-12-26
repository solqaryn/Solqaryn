import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef,MAT_DIALOG_DATA } from '@angular/material/dialog';
import { of,Subject } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CatalogoGeograficoService,GeoTerritorioGlobal } from '../../services/catalogo-geografico.service';
import { CatalogoTerritorialDialogComponent } from './catalogo-territorial-dialog.component';
import { ApiResponse } from '../../core/models/api-response.model';
const ok=<T>(data:T):ApiResponse<T>=>({success:true,data,message:'',errors:[]});
const page=<T>(items:T[])=>({items,total:items.length,pagina:1,tamano:25});
const country={id:1,nombre:'QA',isoAlfa2:'XX',isoAlfa3:'XXX'};
const row:GeoTerritorioGlobal={registro:{id:22,paisId:1,nivelId:null,padreId:null,divisionId:null,orden:1,codigo:'DEP',nombre:'Departamento',nombrePlural:'Departamentos'},activo:true,revision:1,fuenteId:7};
describe('GEO-02 catálogo territorial',()=>{
 const gen=signal(1),auth=signal(true),platform=signal(true),context=signal<null|{empresaId:number;esRevisionPlataforma:boolean}>(null);
 const api={paisesPlataforma:vi.fn(),paisesEmpresa:vi.fn(),territorioGlobal:vi.fn(),territorioEmpresa:vi.fn(),fuentes:vi.fn(),guardarTerritorio:vi.fn(),estadoTerritorio:vi.fn()};
 const perm=vi.fn(),close=vi.fn(),alerts={confirmar:vi.fn(),notificar:vi.fn()};
 let c:CatalogoTerritorialDialogComponent;
 async function crear(global=true){
  platform.set(global);context.set(global?null:{empresaId:7,esRevisionPlataforma:false});
  TestBed.configureTestingModule({providers:[
   {provide:AuthService,useValue:{generacionSesion:gen,isAuthenticated:auth,sesionPlataforma:platform,capacidadesPlataforma:perm}},
   {provide:TenantContextService,useValue:{contextoVerificado:context}},{provide:CatalogoGeograficoService,useValue:api},
   {provide:AppAlertService,useValue:alerts},{provide:MatDialogRef,useValue:{close,keydownEvents:()=>of()}},{provide:MAT_DIALOG_DATA,useValue:{plataforma:global}}
  ]});
  const fixture=TestBed.createComponent(CatalogoTerritorialDialogComponent);c=fixture.componentInstance;fixture.detectChanges();await fixture.whenStable();
  await c.elegir({id:1,nombre:'QA'});fixture.detectChanges();return fixture;
 }
 beforeEach(()=>{
  vi.resetAllMocks();gen.set(1);auth.set(true);platform.set(true);
  perm.mockReturnValue(of(ok(['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','ConfiguracionPlataforma:Desactivar'])));
  api.paisesPlataforma.mockReturnValue(of(ok(page([{pais:country}]))));api.paisesEmpresa.mockReturnValue(of(ok(page([country]))));
  api.territorioGlobal.mockReturnValue(of(ok(page([row]))));api.territorioEmpresa.mockReturnValue(of(ok(page([row.registro]))));
  api.fuentes.mockReturnValue(of(ok(page([{id:7,proveedor:'QA',version:'1',documento:'sintético'}]))));
  api.estadoTerritorio.mockReturnValue(of(ok({...row,activo:false,revision:2})));alerts.confirmar.mockResolvedValue(true);alerts.notificar.mockResolvedValue(undefined);
 });
 it('consulta empresarial no usa endpoints de plataforma ni permite escribir',async()=>{
  const fixture=await crear(false);expect(api.territorioEmpresa).toHaveBeenCalled();expect(api.territorioGlobal).not.toHaveBeenCalled();
  expect(c.puede('Crear')).toBe(false);expect(fixture.nativeElement.querySelector('[aria-label="Crear registro territorial"]')).toBeNull();
 });
 it('cancelar confirmación no modifica registro',async()=>{await crear();alerts.confirmar.mockResolvedValue(false);await c.estado(row);expect(api.estadoTerritorio).not.toHaveBeenCalled();});
 it('revalida permisos antes de una escritura',async()=>{await crear();perm.mockReturnValue(of(ok(['ConfiguracionPlataforma:Ver'])));await c.estado(row);expect(api.estadoTerritorio).not.toHaveBeenCalled();});
 it('estado con revisión exacta y una sola escritura',async()=>{await crear();await c.estado(row);expect(api.estadoTerritorio).toHaveBeenCalledExactlyOnceWith('Nivel',22,false,1);});
 it('descarta resultados tardíos de una sesión anterior',async()=>{
  const fixture=await crear();const pending=new Subject<ApiResponse<ReturnType<typeof page<GeoTerritorioGlobal>>>>();api.territorioGlobal.mockReturnValue(pending);
  const reading=c.cargar();await Promise.resolve();await Promise.resolve();gen.set(2);fixture.detectChanges();pending.next(ok(page([row])));pending.complete();await reading;
  expect(c.filas()).toEqual([]);
 });
});
