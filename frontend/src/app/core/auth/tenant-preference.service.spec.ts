import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { TenantSelectorComponent } from './tenant-selector.component';
import { TenantContextService } from './tenant-context.service';
import { TenantPreferenceService } from './tenant-preference.service';

const api = environment.apiUrl.replace(/\/$/, '') + '/tenant-context';
const members = [{ empresaId: 7, nombre: 'Empresa A' }, { empresaId: 8, nombre: 'Empresa B' }];

describe('C03-01 preference consumer - HTTP contract and selector integration', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'fixture-actor-A');
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule, TenantSelectorComponent] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  function start(list = members) {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    const component = fixture.componentInstance;
    component.ngOnInit();
    http.expectOne(`${api}/empresas`).flush({ success: true, data: list });
    const resolver = http.expectOne(`${api}/preferencia/resolver`);
    expect(resolver.request.method).toBe('POST');
    expect(resolver.request.body).toEqual({});
    return { fixture, component, resolver };
  }
  function confirm(empresaId = 7) {
    http.expectOne(`${api}/${empresaId}`).flush({ success: true, data: {
      usuarioId: 3, empresaId, rolId: 4, rolNombre: 'Operador', esAdministrador: false
    } });
  }

  it('uses B personal preference instead of A browser hint even with overlapping memberships', () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '7');
    localStorage.setItem('solqaryn_token', 'fixture-actor-B');
    const { component, resolver } = start();
    let count = 0;
    component.confirmado.subscribe(() => count++);
    expect(localStorage.getItem('solqaryn_empresa_solicitada_id')).toBeNull();
    resolver.flush({ codigo: 'OK', empresaId: 8, version: 4 });
    expect(component.empresaId).toBe(8);
    expect(count).toBe(0);
    expect(TestBed.inject(TenantContextService).tieneContextoVerificado()).toBe(false);
    http.expectNone(`${api}/7`);
    confirm(8);
    expect(count).toBe(1);
    http.expectNone(`${api}/preferencia/recordar`);
  });

  it('saves only after GET confirmation using tombstone version and one operation UUID', () => {
    const { component, resolver } = start();
    resolver.flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: 5 });
    let count = 0;
    component.confirmado.subscribe(() => count++);
    component.empresaId = 7;
    component.activarEmpresa();
    component.activarEmpresa();
    http.expectNone(`${api}/preferencia/recordar`);
    expect(count).toBe(0);
    confirm();
    const save = http.expectOne(`${api}/preferencia/recordar`);
    expect(save.request.method).toBe('POST');
    expect(save.request.body.empresaId).toBe(7);
    expect(save.request.body.versionEsperada).toBe(5);
    expect(save.request.body.operacionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(count).toBe(0);
    save.flush({ codigo: 'OK', empresaId: 7, version: 6 });
    expect(count).toBe(1);
  });

  it('a single current membership still requires GET and records the initial preference', () => {
    const { component, resolver } = start([members[0]]);
    let count = 0;
    component.confirmado.subscribe(() => count++);
    resolver.flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: null });
    expect(component.empresaId).toBe(7);
    expect(count).toBe(0);
    confirm();
    const save = http.expectOne(`${api}/preferencia/recordar`);
    expect(save.request.body.versionEsperada).toBeNull();
    save.flush({ codigo: 'OK', empresaId: 7, version: 1 });
    expect(count).toBe(1);
  });

  for (const invalid of [
    { codigo: 'OK', empresaId: 999, version: 1 },
    { codigo: 'OK', empresaId: 7, version: Number.MAX_SAFE_INTEGER + 1 },
    { codigo: 'SIN_PREFERENCIA', empresaId: 7, version: 1 },
    { success: true, data: { codigo: 'OK', empresaId: 7, version: 1 } }
  ]) {
    it(`malformed or unauthorized preference stays manual: ${JSON.stringify(invalid)}`, () => {
      localStorage.setItem('solqaryn_empresa_solicitada_id', '7');
      const { component, resolver } = start();
      resolver.flush(invalid);
      expect(component.empresaId).toBeNull();
      expect(component.cargandoEmpresas).toBe(false);
      http.expectNone(`${api}/7`);
      http.expectNone(`${api}/999`);
      expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
    });
  }

  it('a failed preference lookup keeps manual choice, without trusting the browser hint', () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '8');
    const { component, resolver } = start();
    resolver.flush({}, { status: 503, statusText: 'Unavailable' });
    expect(component.empresaId).toBeNull();
    component.empresaId = 7;
    component.activarEmpresa();
    confirm();
    http.expectNone(`${api}/preferencia/recordar`);
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(7);
  });

  it('a revoked preference (SIN_PREFERENCIA with version) requires manual selection', () => {
    const { component, resolver } = start();
    resolver.flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: 9 });
    expect(component.empresaId).toBeNull();
    http.expectNone(`${api}/7`);
    http.expectNone(`${api}/8`);
  });

  it('an account change while resolving cannot auto-select even a single company', () => {
    const { component, resolver } = start([members[0]]);
    let count = 0;
    component.confirmado.subscribe(() => count++);
    localStorage.setItem('solqaryn_token', 'fixture-actor-B');
    resolver.flush({ codigo: 'OK', empresaId: 7, version: 1 });
    expect(count).toBe(0);
    expect(component.empresaId).toBeNull();
    http.expectNone(`${api}/7`);
  });

  it('GET 403 cannot write a preference or emit confirmation', () => {
    const { component, resolver } = start();
    let count = 0;
    component.confirmado.subscribe(() => count++);
    resolver.flush({ codigo: 'OK', empresaId: 7, version: 1 });
    http.expectOne(`${api}/7`).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(count).toBe(0);
    http.expectNone(`${api}/preferencia/recordar`);
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
  });

  it('409 saving a hint is not an authorization failure and is never retried', () => {
    const { component, resolver } = start();
    resolver.flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: 4 });
    let count = 0;
    component.confirmado.subscribe(() => count++);
    component.empresaId = 7;
    component.activarEmpresa();
    confirm();
    http.expectOne(`${api}/preferencia/recordar`).flush(
      { codigo: 'CONFLICTO' }, { status: 409, statusText: 'Conflict' });
    expect(count).toBe(1);
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(7);
    TestBed.inject(TenantPreferenceService).recordar(7).subscribe(saved => expect(saved).toBe(false));
    http.expectNone(`${api}/preferencia/recordar`);
  });

  it('a late save response after account replacement cannot confirm the new account', () => {
    const { component, resolver } = start();
    resolver.flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: null });
    let count = 0;
    component.confirmado.subscribe(() => count++);
    component.empresaId = 7;
    component.activarEmpresa();
    confirm();
    const save = http.expectOne(`${api}/preferencia/recordar`);
    localStorage.setItem('solqaryn_token', 'fixture-actor-B');
    save.flush({ codigo: 'OK', empresaId: 7, version: 1 });
    expect(count).toBe(0);
    expect(TestBed.inject(TenantContextService).contextoParaPermisos()).toBeNull();
  });

  it('the service refuses persistence without a verified context', () => {
    const service = TestBed.inject(TenantPreferenceService);
    service.resolver(members).subscribe();
    http.expectOne(`${api}/preferencia/resolver`).flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: null });
    let rejected = false;
    service.recordar(7).subscribe({ error: () => { rejected = true; } });
    expect(rejected).toBe(true);
    http.expectNone(`${api}/preferencia/recordar`);
  });
});
