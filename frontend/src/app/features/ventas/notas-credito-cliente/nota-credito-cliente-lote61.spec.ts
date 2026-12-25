import { NotaCreditoSolicitud } from './nota-credito-solicitud';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { NotaCreditoClienteService } from './nota-credito-cliente.service';
import { NotaCreditoClienteDetailComponent, NotaCreditoClienteFormComponent, NotasCreditoClienteHomeComponent } from './notas-credito-cliente.components';

describe('QA lote 61: nota de crédito de cliente', () => {
  beforeEach(()=>{
    sessionStorage.clear();
    const huellas=new Map<string,string>();
    vi.spyOn(NotaCreditoSolicitud,'huella').mockImplementation(async (factura,importe)=>{
      const carga=JSON.stringify([factura,importe]);
      if(!huellas.has(carga))huellas.set(carga,(huellas.size+1).toString(16).padStart(64,'0'));
      return huellas.get(carga)!;
    });
  });
  afterEach(()=>vi.restoreAllMocks());
  function setup(conPermisos = false) {
    const param = new BehaviorSubject(convertToParamMap({id: '14'}));
    const writes: Array<{body: unknown; answer: Subject<unknown>}> = [];
    const acciones: Array<{args: unknown[]; answer: Subject<unknown>}> = [];
    const registrar = (...args: unknown[]) => { const answer = new Subject<unknown>(); acciones.push({args, answer}); return answer; };
    const reads: Array<{id: number; answer: Subject<unknown>}> = [];
    const destinations: unknown[] = [];
    let contexto={empresaId:1,usuarioId:2,rolId:3};
    const tenant={contextoVerificado:()=>contexto},confirmar=vi.fn().mockResolvedValue(true);
    const cambiarEmpresa=()=>{contexto={...contexto,empresaId:2};};
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:tenant},{provide:AppAlertService,useValue:{confirmar}},
      {provide: ActivatedRoute, useValue: {paramMap: param}},
      {provide: Router, useValue: {navigate: (to: unknown) => { destinations.push(to); return Promise.resolve(true); }}},
      {provide: NotaCreditoClienteService, useValue: {
        create: (body: unknown) => { const answer = new Subject<unknown>(); writes.push({body, answer}); return answer; },
        emitir: (...args: unknown[]) => registrar('emitir', ...args),
        aplicar: (...args: unknown[]) => registrar('aplicar', ...args),
        revertir: (...args: unknown[]) => registrar('revertir', ...args),
        anular: (...args: unknown[]) => registrar('anular', ...args),
        getById: (id: number) => { const answer = new Subject<unknown>(); reads.push({id, answer}); return answer; }
      }},
      {provide: PermisosRuntimeService, useValue: {puede: () => conPermisos}}
    ]});
    const router = TestBed.inject(Router), service = TestBed.inject(NotaCreditoClienteService);
    const home = new NotasCreditoClienteHomeComponent(router, TestBed.inject(PermisosRuntimeService));
    const form = TestBed.runInInjectionContext(() => new NotaCreditoClienteFormComponent(service, router));
    const detail = TestBed.runInInjectionContext(() => new NotaCreditoClienteDetailComponent(TestBed.inject(ActivatedRoute), service));
    form.dto = {facturaId: 14, montoCredito: 3.1221, motivo: ' prueba ', observaciones: ' '};
    return {confirmar,cambiarEmpresa,param, home, form, detail, reads, writes, acciones, destinations};
  }
  const data = (id: number) => ({id, facturaId: 14, ventaId: 7, montoCredito: 3.1221});
  it('consulta únicamente identificadores Int32 positivos', () => {
    const t = setup();
    for (const id of [0, 1.1, 2_147_483_648]) { t.home.notaId = id; t.home.consultar(); }
    t.home.notaId = 14; t.home.consultar();
    expect(t.destinations).toEqual([['/notas-credito-cliente', 14]]);
  });
  it('retrasa navegación hasta confirmar el resultado y bloquea doble envío', async () => {
    const t = setup(true); await t.form.guardar(); await t.form.guardar();
    expect(t.writes.length).toBe(1);
    expect(t.writes[0].body).toEqual({facturaId: 14, montoCredito: 3.1221, motivo: 'prueba', observaciones: null});
    expect(t.destinations).toEqual([]);
    t.writes[0].answer.next({success: true, data: data(80)});
    expect(t.destinations).toEqual([['/notas-credito-cliente', 80]]);
  });
  it('rechaza datos inválidos y permite corregir sólo después de un rechazo definitivo', async () => {
    const t = setup(true); t.form.dto.montoCredito = Infinity; await t.form.guardar();
    t.form.dto.montoCredito = 1.00001; await t.form.guardar(); expect(t.writes.length).toBe(0);
    t.form.dto.montoCredito = 3.1221; await t.form.guardar();
    t.writes[0].answer.error(new HttpErrorResponse({status: 400}));
    expect(t.form.incierto).toBe(false); expect(t.form.dto.motivo).toBe(' prueba ');
    await t.form.guardar(); expect(t.writes.length).toBe(2);
  });
  it('no reenvía ni navega cuando no puede confirmar si se creó', async () => {
    const t = setup(true); await t.form.guardar();
    t.writes[0].answer.next({success: false, data: data(80)});
    await t.form.guardar();
    expect(t.form.incierto).toBe(true); expect(t.writes.length).toBe(1); expect(t.destinations).toEqual([]);
  });
  it('no conserva datos ni acepta respuestas anteriores al cambiar de ID', () => {
    const t = setup(); t.detail.ngOnInit();
    t.param.next(convertToParamMap({id: '15'}));
    t.reads[0].answer.next({success:true, data:data(14)});
    expect(t.detail.nota).toBeUndefined();
    t.reads[1].answer.next({success:true, data:data(15)});
    expect(t.detail.nota?.id).toBe(15);
    t.param.next(convertToParamMap({id: '2147483648'}));
    expect(t.reads.length).toBe(2); expect(t.detail.nota).toBeUndefined();
  });
  it('separa error transitorio de ausencia y vuelve a leer sólo el ID actual', () => {
    const t = setup(); t.detail.ngOnInit();
    t.reads[0].answer.error(new HttpErrorResponse({status: 503})); expect(t.detail.reintentable).toBe(true);
    t.detail.reintentar(); expect(t.reads[1].id).toBe(14);
    t.reads[1].answer.error(new HttpErrorResponse({status: 404})); expect(t.detail.reintentable).toBe(false);
    expect(t.detail.error).toBe('Nota de crédito no encontrada.');
  });
  it('bloquea otro POST si el transporte pierde la respuesta del alta', async () => {
    const t = setup(true); await t.form.guardar(); expect(t.writes.length).toBe(1);
    t.writes[0].answer.error(new HttpErrorResponse({status: 0}));
    expect(t.form.incierto).toBe(true);
    expect(t.form.error).toContain('No se pudo confirmar si la nota fue creada');
    expect(t.form.dto.facturaId).toBe(14);
    expect(t.form.dto.montoCredito).toBe(3.1221);
    await t.form.guardar(); expect(t.writes.length).toBe(1); expect(t.destinations).toEqual([]);
  });

  it('conserva la clave de aplicación en un reintento después de una respuesta incierta', async () => {
    const t = setup(true); t.detail.ngOnInit();
    t.reads[0].answer.next({success:true, data:{...data(14), estado:'Emitida', saldoAFavor:20}});
    t.detail.importeDestino = 12.50; const primera=t.detail.aplicar(); await t.detail.aplicar(); await primera;
    expect(t.acciones.length).toBe(1);
    expect(t.acciones[0].args.slice(0, 4)).toEqual(['aplicar',14,14,12.5]);
    t.acciones[0].answer.error(new HttpErrorResponse({status:0}));
    t.detail.facturaDestino = 27; t.detail.importeDestino = 5;
    await t.detail.aplicar();
    expect(t.acciones.length).toBe(1);
    await t.detail.reintentarOperacion();
    expect(t.acciones[1].args).toEqual(t.acciones[0].args);
    t.acciones[1].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:7.50,aplicaciones:[{claveOperacion:t.acciones[0].args[4]}]}});
    expect(t.detail.nota?.saldoAFavor).toBe(7.50);
    expect(t.detail.ocupada).toBe(false);
  });
  it('no aplica sin permiso, con más precisión de la moneda o por sobre el saldo', async () => {
    const a = setup(); a.detail.ngOnInit();
    a.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20}});
    a.detail.importeDestino = 10; await a.detail.aplicar();
    expect(a.acciones.length).toBe(0);
    TestBed.resetTestingModule();
    const b = setup(true); b.detail.ngOnInit();
    b.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20}});
    b.detail.importeDestino = 10.001; await b.detail.aplicar();
    b.detail.importeDestino = 20.01; await b.detail.aplicar();
    expect(b.acciones.length).toBe(0);
  });
  it('no toma una respuesta de otra nota y exige motivo para deshacer una aplicación', async () => {
    const t = setup(true); t.detail.ngOnInit();
    t.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:10,importeAplicado:4}});
    await t.detail.revertir(5); await t.detail.anular(); expect(t.acciones.length).toBe(0);
    t.detail.motivosReversion[5]='   motivo de QA   '; await t.detail.revertir(5);
    expect(t.acciones[0].args).toEqual(['revertir',14,5,'motivo de QA']);
    t.param.next(convertToParamMap({id:'15'}));
    t.reads[1].answer.next({success:true,data:{...data(15),estado:'Borrador'}});
    t.acciones[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:14}});
    expect(t.detail.nota?.id).toBe(15);
    expect(t.detail.resultado).toBe('');
  });

  it('rechaza antes de la escritura y no usa confirmación de una empresa anterior',async()=>{
    const p=setup(true);
    p.confirmar.mockResolvedValueOnce(false);
    await p.form.guardar();expect(p.writes).toHaveLength(0);expect(p.form.dto.facturaId).toBe(14);
    let aceptar!:(v:boolean)=>void;
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.form.guardar();await p.form.guardar();expect(p.writes).toHaveLength(0);
    p.cambiarEmpresa();aceptar(true);await pendiente;expect(p.writes).toHaveLength(0);expect(p.form.contextoVigente()).toBe(false);
  });

  it('no abre confirmación ni escribe si falta permiso Crear',async()=>{
    const p=setup(false);await p.form.guardar();
    expect(p.confirmar).not.toHaveBeenCalled();expect(p.writes).toHaveLength(0);
  });
  it('rechaza descarte, bloquea alta simultánea y confirma navegación sin escritura',async()=>{
    const p=setup(true);p.confirmar.mockResolvedValueOnce(false);await p.form.cancelar();
    expect(p.destinations).toEqual([]);expect(p.writes).toHaveLength(0);expect(p.form.dto.facturaId).toBe(14);
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.form.cancelar();await p.form.guardar();p.form.dto.motivo='Nuevo';aceptar(true);await pendiente;
    expect(p.destinations).toEqual([]);expect(p.writes).toHaveLength(0);
    await p.form.cancelar();expect(p.destinations).toEqual([['/notas-credito-cliente']]);expect(p.writes).toHaveLength(0);
  });
  it('no aplica al rechazar ni al cambiar importe o empresa mientras confirma',async()=>{
    const t=setup(true);t.detail.ngOnInit();t.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20}});
    t.detail.importeDestino=10;t.confirmar.mockResolvedValueOnce(false);await t.detail.aplicar();expect(t.acciones).toHaveLength(0);
    let aceptar!:(v:boolean)=>void;
    t.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let espera=t.detail.aplicar();
    t.detail.importeDestino=11;aceptar(true);await espera;expect(t.acciones).toHaveLength(0);
    t.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));espera=t.detail.aplicar();
    t.cambiarEmpresa();aceptar(true);await espera;expect(t.acciones).toHaveLength(0);
    expect(sessionStorage.length).toBe(0);
  });
  it('reconoce la misma aplicación revertida por otro actor sin informar un crédito vigente',async()=>{
    const t=setup(true);t.detail.ngOnInit();t.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20}});
    t.detail.importeDestino=10;await t.detail.aplicar();
    const original=t.acciones[0].args;t.acciones[0].answer.error(new HttpErrorResponse({status:0}));
    await t.detail.reintentarOperacion();expect(t.acciones[1].args).toEqual(original);
    t.acciones[1].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20,importeAplicado:0,aplicaciones:[{claveOperacion:original[4],revertidaUtc:'2026-12-25T00:00:00Z'}]}});
    expect(t.detail.resultado).toBe('Solicitud conciliada: la aplicación anterior ya fue revertida.');
    expect(t.detail.nota?.saldoAFavor).toBe(20);expect(t.detail.solicitudPendiente).toBe(false);expect(sessionStorage.length).toBe(0);
  });
});
