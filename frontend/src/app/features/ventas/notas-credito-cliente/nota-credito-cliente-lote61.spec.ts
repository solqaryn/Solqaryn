import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { NotaCreditoClienteService } from './nota-credito-cliente.service';
import { NotaCreditoClienteDetailComponent, NotaCreditoClienteFormComponent, NotasCreditoClienteHomeComponent } from './notas-credito-cliente.components';

describe('QA lote 61: nota de crédito de cliente', () => {
  function setup(conPermisos = false) {
    const param = new BehaviorSubject(convertToParamMap({id: '14'}));
    const writes: Array<{body: unknown; answer: Subject<unknown>}> = [];
    const acciones: Array<{args: unknown[]; answer: Subject<unknown>}> = [];
    const registrar = (...args: unknown[]) => { const answer = new Subject<unknown>(); acciones.push({args, answer}); return answer; };
    const reads: Array<{id: number; answer: Subject<unknown>}> = [];
    const destinations: unknown[] = [];
    TestBed.configureTestingModule({providers:[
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
    return {param, home, form, detail, reads, writes, acciones, destinations};
  }
  const data = (id: number) => ({id, facturaId: 14, ventaId: 7, montoCredito: 3.1221});
  it('consulta únicamente identificadores Int32 positivos', () => {
    const t = setup();
    for (const id of [0, 1.1, 2_147_483_648]) { t.home.notaId = id; t.home.consultar(); }
    t.home.notaId = 14; t.home.consultar();
    expect(t.destinations).toEqual([['/notas-credito-cliente', 14]]);
  });
  it('retrasa navegación hasta confirmar el resultado y bloquea doble envío', () => {
    const t = setup(); t.form.guardar(); t.form.guardar();
    expect(t.writes.length).toBe(1);
    expect(t.writes[0].body).toEqual({facturaId: 14, montoCredito: 3.1221, motivo: 'prueba', observaciones: null});
    expect(t.destinations).toEqual([]);
    t.writes[0].answer.next({success: true, data: data(80)});
    expect(t.destinations).toEqual([['/notas-credito-cliente', 80]]);
  });
  it('rechaza datos inválidos y permite corregir sólo después de un rechazo definitivo', () => {
    const t = setup(); t.form.dto.montoCredito = Infinity; t.form.guardar();
    t.form.dto.montoCredito = 1.00001; t.form.guardar(); expect(t.writes.length).toBe(0);
    t.form.dto.montoCredito = 3.1221; t.form.guardar();
    t.writes[0].answer.error(new HttpErrorResponse({status: 400}));
    expect(t.form.incierto).toBe(false); expect(t.form.dto.motivo).toBe(' prueba ');
    t.form.guardar(); expect(t.writes.length).toBe(2);
  });
  it('no reenvía ni navega cuando no puede confirmar si se creó', () => {
    const t = setup(); t.form.guardar();
    t.writes[0].answer.next({success: false, data: data(80)});
    t.form.guardar();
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
  it('bloquea otro POST si el transporte pierde la respuesta del alta', () => {
    const t = setup(); t.form.guardar(); expect(t.writes.length).toBe(1);
    t.writes[0].answer.error(new HttpErrorResponse({status: 0}));
    expect(t.form.incierto).toBe(true);
    expect(t.form.error).toContain('No se pudo confirmar si la nota fue creada');
    expect(t.form.dto.facturaId).toBe(14);
    expect(t.form.dto.montoCredito).toBe(3.1221);
    t.form.guardar(); expect(t.writes.length).toBe(1); expect(t.destinations).toEqual([]);
  });

  it('conserva la clave de aplicación en un reintento después de una respuesta incierta', () => {
    const t = setup(true); t.detail.ngOnInit();
    t.reads[0].answer.next({success:true, data:{...data(14), estado:'Emitida', saldoAFavor:20}});
    t.detail.importeDestino = 12.50; t.detail.aplicar(); t.detail.aplicar();
    expect(t.acciones.length).toBe(1);
    expect(t.acciones[0].args.slice(0, 4)).toEqual(['aplicar',14,14,12.5]);
    t.acciones[0].answer.error(new HttpErrorResponse({status:0}));
    t.detail.facturaDestino = 27; t.detail.importeDestino = 5;
    t.detail.aplicar();
    expect(t.acciones.length).toBe(1);
    t.detail.reintentarOperacion();
    expect(t.acciones[1].args).toEqual(t.acciones[0].args);
    t.acciones[1].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:7.50}});
    expect(t.detail.nota?.saldoAFavor).toBe(7.50);
    expect(t.detail.ocupada).toBe(false);
  });
  it('no aplica sin permiso, con más precisión de la moneda o por sobre el saldo', () => {
    const a = setup(); a.detail.ngOnInit();
    a.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20}});
    a.detail.importeDestino = 10; a.detail.aplicar();
    expect(a.acciones.length).toBe(0);
    TestBed.resetTestingModule();
    const b = setup(true); b.detail.ngOnInit();
    b.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:20}});
    b.detail.importeDestino = 10.001; b.detail.aplicar();
    b.detail.importeDestino = 20.01; b.detail.aplicar();
    expect(b.acciones.length).toBe(0);
  });
  it('no toma una respuesta de otra nota y exige motivo para deshacer una aplicación', () => {
    const t = setup(true); t.detail.ngOnInit();
    t.reads[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:10,importeAplicado:4}});
    t.detail.revertir(5); t.detail.anular(); expect(t.acciones.length).toBe(0);
    t.detail.motivosReversion[5]='   motivo de QA   '; t.detail.revertir(5);
    expect(t.acciones[0].args).toEqual(['revertir',14,5,'motivo de QA']);
    t.param.next(convertToParamMap({id:'15'}));
    t.reads[1].answer.next({success:true,data:{...data(15),estado:'Borrador'}});
    t.acciones[0].answer.next({success:true,data:{...data(14),estado:'Emitida',saldoAFavor:14}});
    expect(t.detail.nota?.id).toBe(15);
    expect(t.detail.resultado).toBe('');
  });
});
