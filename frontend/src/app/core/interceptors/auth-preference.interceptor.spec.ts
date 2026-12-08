import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { SessionActivityService } from '../auth/session-activity.service';
import { authInterceptor } from './auth.interceptor';

const base = environment.apiUrl.replace(/\/$/, '');
describe('C03-01 personal preference interceptor boundaries', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let closed: number;
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'fixture-A');
    localStorage.setItem('solqaryn_empresa_solicitada_id', '7');
    closed = 0;
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      { provide: AuthService, useValue: { getToken: () => 'fixture-A', getSessionRevision: () => 0, isTokenExpired: () => false } },
      { provide: SessionActivityService, useValue: { cerrarPor401: () => closed++ } }
    ] });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  for (const action of ['resolver', 'recordar']) {
    it(`POST ${action} keeps only base identity, removing supplied tenant and branch hints`, () => {
      const url = `${base}/tenant-context/preferencia/${action}`;
      client.post(url, {}, { headers: { 'X-Empresa-Id': '99', 'X-Sucursal-Id': '55' } }).subscribe();
      const request = http.expectOne(url);
      expect(request.request.headers.get('Authorization')).toBe('Bearer fixture-A');
      expect(request.request.headers.has('X-Empresa-Id')).toBe(false);
      expect(request.request.headers.has('X-Sucursal-Id')).toBe(false);
      request.flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: null });
    });
  }

  for (const [method, suffix] of [
    ['GET', '/tenant-context/preferencia/resolver'],
    ['POST', '/tenant-context/preferencia/resolver?other=1'],
    ['POST', '/tenant-context/preferencia/recordar/otro'],
    ['GET', '/tenant-context/7']
  ]) {
    it(`does not broaden the personal exception: ${method} ${suffix}`, () => {
      const url = base + suffix;
      client.request(method, url).subscribe();
      const request = http.expectOne(url);
      expect(request.request.headers.get('Authorization')).toBe('Bearer fixture-A');
      expect(request.request.headers.get('X-Empresa-Id')).toBe('7');
      request.flush({});
    });
  }

  it('cannot dispatch a personal POST with a stale identity', () => {
    localStorage.setItem('solqaryn_token', 'fixture-B');
    let rejected = false;
    client.post(`${base}/tenant-context/preferencia/resolver`, {}).subscribe({ error: () => { rejected = true; } });
    expect(rejected).toBe(true);
    expect(closed).toBe(0);
    http.expectNone(`${base}/tenant-context/preferencia/resolver`);
  });

  it('a late 401 does not close a replacement login', () => {
    const url = `${base}/tenant-context/preferencia/resolver`;
    client.post(url, {}).subscribe({ error: () => undefined });
    const request = http.expectOne(url);
    localStorage.setItem('solqaryn_token', 'fixture-B');
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(closed).toBe(0);
  });
});
