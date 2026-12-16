import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { NotaCreditoClienteService } from './nota-credito-cliente.service';
import { NotaCreditoClienteDetailComponent, NotaCreditoClienteFormComponent, NotasCreditoClienteHomeComponent } from './notas-credito-cliente.components';

describe('QA lote 61: nota de crédito de cliente', () => {
  function setup() {
    const param = new BehaviorSubject(convertToParamMap({id: '14'}));
    const writes: Array<{body: unknown; answer: Subject<unknown>}> = [];
    const reads: Array<{id: number; answer: Subject<unknown>}> = [];
    const destinations: unknown[] = [];
    TestBed.configureTestingModule({providers:[
      {provide: ActivatedRoute, useValue: {paramMap: param}},
      {provide: Router, useValue: {navigate: (to: unknown) => { destinations.push(to); return Promise.resolve(true); }}},
      {provide: NotaCreditoClienteService, useValue: {
        create: (body: unknown) => { const answer = new Subject<unknown>(); writes.push({body, answer}); return answer; },
        getById: (id: number) => { const answer = new Subject<unknown>(); reads.push({id, answer}); return answer; }
      }},
      {provide: PermisosRuntimeService, useValue: {puede: () => false}}
    ]});
    const router = TestBed.inject(Router), service = TestBed.inject(NotaCreditoClienteService);
    const home = new NotasCreditoClienteHomeComponent(router, TestBed.inject(PermisosRuntimeService));
    const form = TestBed.runInInjectionContext(() => new NotaCreditoClienteFormComponent(service, router));
    const detail = TestBed.runInInjectionContext(() => new NotaCreditoClienteDetailComponent(TestBed.inject(ActivatedRoute), service));
    form.dto = {facturaId: 14, montoCredito: 3.1221, motivo: ' prueba ', observaciones: ' '};
    return {param, home, form, detail, reads, writes, destinations};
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
});
