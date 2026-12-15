import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { of, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiAvailabilityService } from './api-availability.service';
import { AuthService } from './auth.service';

describe('C02-01.M05.04: JWT renewal cannot revive an obsolete session', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let disponibilidad: ApiAvailabilityService;

  const sesion = (token: string, nombreUsuario: string) => ({
    token,
    nombreUsuario,
    nombreCompleto: nombreUsuario,
    rol: 'Operador',
    expiraEn: '2035-01-01T00:00:00Z'
  });

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'jwt-A');
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{
        provide: ApiAvailabilityService,
        useValue: { esperarAntesDeAutenticar: () => of(undefined) }
      }]
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    disponibilidad = TestBed.inject(ApiAvailabilityService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });


  it('rejects duplicate login subscriptions and competing attempts', () => {
    const login = auth.login({ nombreUsuario: 'actorB', password: 'fixture' });
    let rejected = 0;
    login.subscribe();
    login.subscribe({ error: () => { rejected++; } });
    auth.login({ nombreUsuario: 'actorC', password: 'fixture' }).subscribe({ error: () => { rejected++; } });
    const req = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(rejected).toBe(2);
    req.flush({ success: true, data: sesion('jwt-B', 'actorB') });
    login.subscribe({ error: () => { rejected++; } });
    expect(rejected).toBe(3);
    http.expectNone(`${environment.apiUrl}/auth/login`);
    expect(auth.getToken()).toBe('jwt-B');
  });

  it('does not send a pending login after logout during readiness', () => {
    const ready = new Subject<void>();
    disponibilidad.esperarAntesDeAutenticar = () => ready;
    let rejected = false;
    auth.login({ nombreUsuario: 'actorA', password: 'fixture' }).subscribe({ error: () => { rejected = true; } });
    auth.logout();
    ready.next();
    ready.complete();
    expect(rejected).toBe(true);
    http.expectNone(`${environment.apiUrl}/auth/login`);
    expect(auth.getToken()).toBeNull();
  });

  it('rejects a late login after logout without releasing the newer attempt', () => {
    let rejected = 0;
    auth.login({ nombreUsuario: 'actorA', password: 'fixture' }).subscribe({ error: () => { rejected++; } });
    const old = http.expectOne(`${environment.apiUrl}/auth/login`);
    auth.logout();
    auth.login({ nombreUsuario: 'actorB', password: 'fixture' }).subscribe();
    const current = http.expectOne(`${environment.apiUrl}/auth/login`);
    old.flush({ success: true, data: sesion('jwt-A-late', 'actorA') });
    expect(auth.getToken()).toBeNull();
    auth.login({ nombreUsuario: 'actorC', password: 'fixture' }).subscribe({ error: () => { rejected++; } });
    expect(rejected).toBe(2);
    http.expectNone(`${environment.apiUrl}/auth/login`);
    current.flush({ success: true, data: sesion('jwt-B', 'actorB') });
    expect(auth.getToken()).toBe('jwt-B');
  });

  it('allows an explicit new login after an HTTP failure', () => {
    let rejected = false;
    auth.login({ nombreUsuario: 'actorA', password: 'fixture' }).subscribe({ error: () => { rejected = true; } });
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(rejected).toBe(true);
    auth.login({ nombreUsuario: 'actorB', password: 'fixture' }).subscribe();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({ success: true, data: sesion('jwt-B', 'actorB') });
    expect(auth.getToken()).toBe('jwt-B');
  });

  it('accepts a renewed JWT only while the original session remains current', () => {
    let completed = false;
    auth.renovarSesion().subscribe({ next: () => { completed = true; } });
    http.expectOne(`${environment.apiUrl}/auth/renovar`).flush({
      success: true, data: sesion('jwt-A-renewed', 'actorA')
    });
    expect(completed).toBe(true);
    expect(auth.getToken()).toBe('jwt-A-renewed');
    expect(localStorage.getItem('solqaryn_token')).toBe('jwt-A-renewed');
  });

  it('shares one POST across concurrent calls and subscriptions for one session', () => {
    const replies: string[] = [];
    const renewal = auth.renovarSesion();
    renewal.subscribe(res => replies.push(res.data.token));
    renewal.subscribe(res => replies.push(res.data.token));
    auth.renovarSesion().subscribe(res => replies.push(res.data.token));
    const req = http.expectOne(`${environment.apiUrl}/auth/renovar`);
    req.flush({ success: true, data: sesion('jwt-A-renewed', 'actorA') });
    expect(replies).toEqual(['jwt-A-renewed', 'jwt-A-renewed', 'jwt-A-renewed']);
    expect(auth.getToken()).toBe('jwt-A-renewed');
    let staleRejected = false;
    renewal.subscribe({ error: () => { staleRejected = true; } });
    expect(staleRejected).toBe(true);
    http.expectNone(`${environment.apiUrl}/auth/renovar`);
  });

  it('does not cancel the shared POST when only one observer leaves', () => {
    const first = auth.renovarSesion().subscribe();
    let accepted = false;
    auth.renovarSesion().subscribe(() => { accepted = true; });
    const req = http.expectOne(`${environment.apiUrl}/auth/renovar`);
    first.unsubscribe();
    expect(req.cancelled).toBe(false);
    req.flush({ success: true, data: sesion('jwt-fresh', 'actorA') });
    expect(accepted).toBe(true);
    expect(auth.getToken()).toBe('jwt-fresh');
  });

  it('does not send an obsolete cold renewal after a replacement login', () => {
    const renewal = auth.renovarSesion();
    auth.login({ nombreUsuario: 'actorB', password: 'fixture' }).subscribe();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({
      success: true, data: sesion('jwt-B', 'actorB')
    });
    let rejected = false;
    renewal.subscribe({ error: () => { rejected = true; } });
    expect(rejected).toBe(true);
    http.expectNone(`${environment.apiUrl}/auth/renovar`);
    expect(auth.getToken()).toBe('jwt-B');
  });

  it('never restores an old actor after logout while POST /renovar is pending', () => {
    let failed = false;
    auth.renovarSesion().subscribe({ error: () => { failed = true; } });
    const request = http.expectOne(`${environment.apiUrl}/auth/renovar`);
    auth.logout();
    request.flush({ success: true, data: sesion('jwt-A-renewed', 'actorA') });
    expect(failed).toBe(true);
    expect(auth.getToken()).toBeNull();
    expect(localStorage.getItem('solqaryn_token')).toBeNull();
  });

  it('cannot overwrite a newer actor B login with a delayed actor A refresh', () => {
    let failed = false;
    auth.renovarSesion().subscribe({ error: () => { failed = true; } });
    const pendingOld = http.expectOne(`${environment.apiUrl}/auth/renovar`);

    auth.login({ nombreUsuario: 'actorB', password: 'test-password' }).subscribe();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({
      success: true, data: sesion('jwt-B', 'actorB')
    });
    pendingOld.flush({ success: true, data: sesion('jwt-A-renewed', 'actorA') });

    expect(failed).toBe(true);
    expect(auth.getToken()).toBe('jwt-B');
    expect(auth.nombreUsuario()).toBe('actorB');
    expect(localStorage.getItem('solqaryn_token')).toBe('jwt-B');
  });

  it('refuses a stale refresh if another tab replaced the persisted JWT', () => {
    let failed = false;
    auth.renovarSesion().subscribe({ error: () => { failed = true; } });
    const pendingOld = http.expectOne(`${environment.apiUrl}/auth/renovar`);
    localStorage.setItem('solqaryn_token', 'jwt-from-another-tab');
    pendingOld.flush({ success: true, data: sesion('jwt-A-renewed', 'actorA') });
    expect(failed).toBe(true);
    expect(localStorage.getItem('solqaryn_token')).toBe('jwt-from-another-tab');
    expect(auth.getToken()).toBe('jwt-A');
  });

  it('rejects a delayed renewal after observed cross-tab A-B-A and permits a fresh renewal', () => {
    let failed = false;
    auth.renovarSesion().subscribe({ error: () => { failed = true; } });
    const pending = http.expectOne(`${environment.apiUrl}/auth/renovar`);
    for (const [oldValue, newValue] of [['jwt-A', 'jwt-B'], ['jwt-B', 'jwt-A']]) {
      localStorage.setItem('solqaryn_token', newValue);
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'solqaryn_token', oldValue, newValue, storageArea: localStorage
      }));
    }
    pending.flush({ success: true, data: sesion('jwt-obsolete', 'actorA') });
    expect(failed).toBe(true);
    expect(auth.getToken()).toBe('jwt-A');
    expect(localStorage.getItem('solqaryn_token')).toBe('jwt-A');
    auth.renovarSesion().subscribe();
    http.expectOne(`${environment.apiUrl}/auth/renovar`).flush({
      success: true, data: sesion('jwt-fresh', 'actorA')
    });
    expect(auth.getToken()).toBe('jwt-fresh');
  });

  it('does not invalidate renewal on unrelated cross-tab storage changes', () => {
    auth.renovarSesion().subscribe();
    const pending = http.expectOne(`${environment.apiUrl}/auth/renovar`);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'solqaryn_last_activity', oldValue: '1', newValue: '2', storageArea: localStorage
    }));
    pending.flush({ success: true, data: sesion('jwt-fresh', 'actorA') });
    expect(auth.getToken()).toBe('jwt-fresh');
  });
});
