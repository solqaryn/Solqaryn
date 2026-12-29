import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../core/auth/permisos-runtime.service';
import { AppAlertService } from '../shared/alerts/app-alert.service';
import { FormatoRegionalService } from '../shared/localizacion/formato-regional.service';
import { LoteExpedienteService } from '../services/lote-expediente.service';
import { SerieExpedienteService } from '../services/serie-expediente.service';
import { LoteExpedienteComponent } from '../features/inventario/lote-expediente.component';
import { SerieExpedienteComponent } from '../features/inventario/serie-expediente.component';
import { ActivosFijosComponent } from '../features/activos-fijos/activos-fijos.component';
import { ActivosFijosService } from '../features/activos-fijos/activos-fijos.service';

const ok=<T>(data:T)=>({success:true,data,message:'',errors:[]});
const ctx:TenantContextoVerificado={usuarioId:1,empresaId:1,rolId:1,rolNombre:'Lectura',esAdministrador:false};
const lectura=signal(true);
const permisos={puede:vi.fn((_m:string,a:string)=>a==='Ver'&&lectura())};
const consultar=vi.fn(), pagina=vi.fn(), tipos=vi.fn(), guardar=vi.fn(), anexar=vi.fn();
const expediente=(serie:boolean,paginado=false)=>({
  ...(serie?{serieId:9,loteId:null,serieVisible:'•••• 1234',estado:1}:{}),
  eventos:paginado?[{empresaId:1,varianteId:7,loteId:serie?null:9,...(serie?{serieId:9}:{}),
    partidaId:1,eventoId:2,etapa:1,detalleOrigenId:1,recepcionId:3,recepcionDetalleId:4,
    numeroRecepcion:'QA-3',fechaEventoUtc:'2026-12-29T00:00:00Z'}]:[],
  evidencias:[],puedeAnexar:false,puedeRetirar:false,siguienteDesdeEvento:paginado?2:null
});
const paginacion=()=>ok({items:[],page:1,pageSize:20,totalCount:0,totalPages:0});

beforeEach(()=>{
  vi.clearAllMocks();lectura.set(true);
  TestBed.configureTestingModule({imports:[LoteExpedienteComponent,SerieExpedienteComponent,ActivosFijosComponent],providers:[
    {provide:TenantContextService,useValue:{contextoVerificado:()=>ctx}},
    {provide:PermisosRuntimeService,useValue:permisos},
    {provide:AppAlertService,useValue:{confirmar:vi.fn(async()=>false)}},
    {provide:FormatoRegionalService,useValue:{estado:()=>({locale:'es-HN',zona:'America/Tegucigalpa',moneda:'HNL',precision:2})}},
    {provide:LoteExpedienteService,useValue:{consultar,anexar}},
    {provide:SerieExpedienteService,useValue:{consultar,anexar}},
    {provide:ActivosFijosService,useValue:{pagina,tipos,guardar}}
  ]});
});

describe('AUD01 estados residuales visibles',()=>{
  it.each([false,true])('expediente (%s): carga, error sin falso vacío y recuperación',async serie=>{
    const pendiente=new Subject<unknown>();consultar.mockReturnValue(pendiente);
    const f=serie?TestBed.createComponent(SerieExpedienteComponent):TestBed.createComponent(LoteExpedienteComponent);
    f.componentRef.setInput('varianteId',7);f.componentRef.setInput(serie?'serieId':'loteId',9);
    f.detectChanges();
    const el=f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Consultando eventos acreditados');
    expect(el.textContent).not.toContain('No hay eventos de custodia');
    pendiente.error(new Error('detalle privado'));
    await f.whenStable(); f.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo consultar el expediente');
    expect(el.textContent).not.toContain('detalle privado');
    expect(el.textContent).not.toContain('No hay eventos de custodia');
    consultar.mockReturnValue(of(ok(expediente(serie))));
    await f.componentInstance.recargar();f.detectChanges();
    expect(el.querySelector('[role=alert]')).toBeNull();
    expect(el.textContent).toContain('No hay eventos de custodia');
    expect(anexar).not.toHaveBeenCalled();
  });

  it.each([false,true])('expediente (%s): error invalida página anterior y permiso revocado',async serie=>{
    consultar.mockReturnValue(of(ok(expediente(serie,true))));
    const f=serie?TestBed.createComponent(SerieExpedienteComponent):TestBed.createComponent(LoteExpedienteComponent);
    f.componentRef.setInput('varianteId',7);f.componentRef.setInput(serie?'serieId':'loteId',9);
    f.detectChanges();await f.whenStable();f.detectChanges();
    const el=f.nativeElement as HTMLElement;
    expect(el.querySelector('[aria-label="Siguiente página de eventos"]')).not.toBeNull();
    consultar.mockReturnValue(throwError(()=>new Error('fallo')));
    await f.componentInstance.masEventos(); f.detectChanges();
    expect(el.querySelector('[aria-label="Siguiente página de eventos"]')).toBeNull();
    expect(el.textContent).not.toContain('No hay eventos de custodia');
    if(serie)expect(el.textContent).not.toContain('1234');
    lectura.set(false);f.detectChanges();await f.whenStable();f.detectChanges();
    expect(el.textContent).toContain('No tienes permiso');
    expect(el.querySelector('[aria-label="Actualizar expediente"]')).toBeNull();
    expect(el.querySelector('[aria-label="Registrar evidencia"]')).toBeNull();
    expect(anexar).not.toHaveBeenCalled();
  });

  it('activos: carga y error excluyen vacío, después recuperación y denegación',async()=>{
    const pendiente=new Subject<unknown>();pagina.mockReturnValue(pendiente);tipos.mockReturnValue(of(paginacion()));
    const f=TestBed.createComponent(ActivosFijosComponent);f.detectChanges();
    const el=f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Cargando registros');
    expect(el.textContent).not.toContain('No hay activos registrados');
    pendiente.error(new Error('detalle privado'));
    await f.whenStable();f.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo cargar el registro patrimonial');
    expect(el.textContent).not.toContain('No hay activos registrados');
    expect(el.textContent).not.toContain('detalle privado');
    pagina.mockReturnValue(of(paginacion()));
    await f.componentInstance.cargar();f.detectChanges();
    expect(el.querySelector('[role=alert]')).toBeNull();
    expect(el.textContent).toContain('No hay activos registrados');
    lectura.set(false);f.detectChanges();await f.whenStable();f.detectChanges();
    expect(el.textContent).toContain('No tienes permiso para consultar el registro patrimonial');
    expect(el.querySelector('[aria-label="Listado patrimonial"]')).toBeNull();
    expect(guardar).not.toHaveBeenCalled();
  });
});
