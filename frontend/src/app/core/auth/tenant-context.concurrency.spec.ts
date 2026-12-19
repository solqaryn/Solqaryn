import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { combineLatest, isObservable, take } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { TenantContextService } from './tenant-context.service';
import { PermisosRuntimeService } from './permisos-runtime.service';
import { SessionActivityService } from './session-activity.service';
import { authGuard } from '../guards/auth.guard';
import { permisoGuard } from '../guards/permiso.guard';

/** Exercise the two real guards together, not two isolated service snapshots. */
describe('QA concurrent tenant verification and protected navigation', () => {
  const base = environment.apiUrl;
  const url = `${base}/tenant-context/7`;
  let http: HttpTestingController;
  let tenant: TenantContextService;
  let auth: AuthService;
  const context = (empresaId = 7, usuarioId = 3) => ({
    success: true, message: '', errors: [],
    data: { empresaId, usuarioId, rolId: 4, rolNombre: 'Operador', esAdministrador: false }
  });
  const permissionReply = (permisos = ['Productos:Ver']) => ({
    success: true, message: '', errors: [], data: { permisos, esAdministrador: false }
  });
  const guards = () => {
    const route = { data: { modulo: 'Productos', accion: 'Ver' } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/productos' } as RouterStateSnapshot;
    const authentication = TestBed.runInInjectionContext(() => authGuard(route, state));
    const permission = TestBed.runInInjectionContext(() => permisoGuard(route, state));
    if (!isObservable(authentication) || !isObservable(permission)) {
      throw new Error('The restored session must verify its tenant asynchronously.');
    }
    return combineLatest([authentication.pipe(take(1)), permission.pipe(take(1))]);
  };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'fixture-initial');
    localStorage.setItem('solqaryn_expira_en', new Date(Date.now() + 3600000).toISOString());
    localStorage.setItem('solqaryn_empresa_solicitada_id', '7');
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [provideRouter([]), { provide: SessionActivityService, useValue: { cerrarPor401: vi.fn() } }]
    });
    http = TestBed.inject(HttpTestingController);
    tenant = TestBed.inject(TenantContextService);
    auth = TestBed.inject(AuthService);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  it('both real guards share one verification and retain the requested route', () => {
    const decisions = vi.fn();
    guards().subscribe(decisions);
    const verification = http.expectOne(url);
    expect(decisions).not.toHaveBeenCalled();
    http.expectNone(`${base}/permisos/mis-permisos/empresa/7`);
    verification.flush(context());
    http.expectOne(`${base}/permisos/mis-permisos/empresa/7`).flush(permissionReply());
    expect(decisions).toHaveBeenCalledTimes(1);
    expect(decisions).toHaveBeenCalledWith([true, true]);
    expect(TestBed.inject(PermisosRuntimeService).puede('Productos', 'Ver')).toBe(true);
  });

  it('verified membership still cannot grant a permission the backend denies', () => {
    const decisions = vi.fn();
    guards().subscribe(decisions);
    http.expectOne(url).flush(context());
    http.expectOne(`${base}/permisos/mis-permisos/empresa/7`).flush(permissionReply([]));
    expect(decisions).toHaveBeenCalledTimes(1);
    const [authenticated, permitted] = decisions.mock.calls[0][0];
    expect(authenticated).toBe(true);
    expect(permitted).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(permitted)).toBe('/login');
    expect(TestBed.inject(PermisosRuntimeService).puede('Productos', 'Ver')).toBe(false);
  });

  it.each([false, true])('both guards deny malformed/failed verification: %s', transport => {
    const decisions = vi.fn();
    guards().subscribe(decisions);
    const verification = http.expectOne(url);
    if (transport) verification.flush({}, { status: 403, statusText: 'Forbidden' });
    else verification.flush(context(8));
    expect(decisions).toHaveBeenCalledTimes(1);
    for (const decision of decisions.mock.calls[0][0]) {
      expect(decision).toBeInstanceOf(UrlTree);
      expect(TestBed.inject(Router).serializeUrl(decision)).toBe('/login');
    }
    http.expectNone(`${base}/permisos/mis-permisos/empresa/7`);
    expect(tenant.contextoVerificado()).toBeNull();
  });

  it('keeps authorized menu items during same-tenant reload while guards await the server', () => {
    guards().subscribe();
    http.expectOne(url).flush(context());
    const permisoUrl = `${base}/permisos/mis-permisos/empresa/7`;
    http.expectOne(permisoUrl).flush(permissionReply());
    const permisos = TestBed.inject(PermisosRuntimeService);
    const first = vi.fn(), second = vi.fn();
    permisos.cargar(true).subscribe(first);
    permisos.cargar(true).subscribe(second);
    const request = http.expectOne(permisoUrl);
    expect(permisos.puede('Productos', 'Ver')).toBe(true);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    request.flush(permissionReply());
    expect(first).toHaveBeenCalledWith(true);
    expect(second).toHaveBeenCalledWith(true);
    expect(permisos.puede('Productos', 'Ver')).toBe(true);
  });

  it.each([false, true])('revokes old navigation permissions after invalid or failed refresh (%s)', failure => {
    guards().subscribe();
    http.expectOne(url).flush(context());
    const permisoUrl = `${base}/permisos/mis-permisos/empresa/7`;
    http.expectOne(permisoUrl).flush(permissionReply());
    const permisos = TestBed.inject(PermisosRuntimeService);
    const result = vi.fn();
    permisos.cargar(true).subscribe(result);
    expect(permisos.puede('Productos', 'Ver')).toBe(true);
    const request = http.expectOne(permisoUrl);
    if (failure) request.flush({}, { status: 403, statusText: 'Forbidden' });
    else request.flush({ success: true, data: { permisos: ['invalid'], esAdministrador: true } });
    expect(result).toHaveBeenCalledWith(false);
    expect(permisos.puede('Productos', 'Ver')).toBe(false);
    expect(permisos.esAdministrador()).toBe(false);
  });

  it('never restores a response from an obsolete tenant or clears its replacement', () => {
    guards().subscribe();
    http.expectOne(url).flush(context());
    const permisoA = `${base}/permisos/mis-permisos/empresa/7`;
    http.expectOne(permisoA).flush(permissionReply());
    const permisos = TestBed.inject(PermisosRuntimeService);
    const old = vi.fn();
    permisos.cargar(true).subscribe(old);
    const oldHttp = http.expectOne(permisoA);
    tenant.seleccionarEmpresa(8).subscribe();
    expect(permisos.puede('Productos', 'Ver')).toBe(false);
    http.expectOne(`${base}/tenant-context/8`).flush(context(8));
    const next = vi.fn();
    permisos.cargar(true).subscribe(next);
    const newHttp = http.expectOne(`${base}/permisos/mis-permisos/empresa/8`);
    oldHttp.flush(permissionReply(['Compras:Ver']));
    expect(old).toHaveBeenCalledWith(false);
    expect(next).not.toHaveBeenCalled();
    newHttp.flush(permissionReply(['Ventas:Ver']));
    expect(next).toHaveBeenCalledWith(true);
    expect(permisos.puede('Compras', 'Ver')).toBe(false);
    expect(permisos.puede('Ventas', 'Ver')).toBe(true);
  });

  it('one subscriber leaving does not cancel another subscriber verification', () => {
    const first = tenant.seleccionarEmpresa(7).subscribe();
    const received = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(received);
    const request = http.expectOne(url);
    first.unsubscribe();
    expect(request.cancelled).toBe(false);
    request.flush(context());
    expect(received).toHaveBeenCalledTimes(1);
    expect(tenant.empresaIdVerificada()).toBe(7);
  });

  it('all subscribers leaving cancels HTTP and allows a fresh verification', () => {
    const first = tenant.seleccionarEmpresa(7).subscribe();
    const second = tenant.seleccionarEmpresa(7).subscribe();
    const request = http.expectOne(url);
    first.unsubscribe(); second.unsubscribe();
    expect(request.cancelled).toBe(true);
    expect(tenant.contextoVerificado()).toBeNull();
    const received = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(received);
    http.expectOne(url).flush(context());
    expect(received).toHaveBeenCalledTimes(1);
  });

  it('a completed verification is never reused as a cached server response', () => {
    tenant.seleccionarEmpresa(7).subscribe();
    http.expectOne(url).flush(context());
    const previous = tenant.contextoVerificado();
    tenant.seleccionarEmpresa(7).subscribe();
    expect(tenant.contextoVerificado()).toBeNull();
    http.expectOne(url).flush(context(7, 99));
    expect(tenant.contextoVerificado()).not.toBe(previous);
    expect(tenant.contextoVerificado()?.usuarioId).toBe(99);
  });

  it('a shared failure releases the request so a retry reaches the server', () => {
    const first = vi.fn(); const second = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe({ error: first });
    tenant.seleccionarEmpresa(7).subscribe({ error: second });
    http.expectOne(url).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(first).toHaveBeenCalledTimes(1); expect(second).toHaveBeenCalledTimes(1);
    expect(tenant.contextoVerificado()).toBeNull();
    tenant.seleccionarEmpresa(7).subscribe();
    http.expectOne(url).flush(context());
    expect(tenant.empresaIdVerificada()).toBe(7);
  });

  it('A-B-A and an obsolete finalizer cannot replace the current shared request', () => {
    const obsolete = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(obsolete);
    tenant.seleccionarEmpresa(7).subscribe(obsolete);
    const first = http.expectOne(url);
    tenant.seleccionarEmpresa(8).subscribe();
    const middle = http.expectOne(`${base}/tenant-context/8`);
    const current = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(current);
    const latest = http.expectOne(url);
    first.flush(context());
    middle.flush(context(8));
    tenant.seleccionarEmpresa(7).subscribe(current);
    http.expectNone(url);
    latest.flush(context(7, 99));
    expect(obsolete).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledTimes(2);
    expect(tenant.contextoVerificado()?.usuarioId).toBe(99);
  });

  it('clearing the context invalidates every subscriber of a shared request', () => {
    const received = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(received);
    tenant.seleccionarEmpresa(7).subscribe(received);
    const old = http.expectOne(url);
    tenant.limpiar();
    tenant.seleccionarEmpresa(7).subscribe();
    const current = http.expectOne(url);
    old.flush(context());
    expect(received).not.toHaveBeenCalled();
    current.flush(context(7, 99));
    expect(tenant.contextoVerificado()?.usuarioId).toBe(99);
  });

  it('a new login never joins a pending request from an earlier session', () => {
    const obsolete = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(obsolete);
    tenant.seleccionarEmpresa(7).subscribe(obsolete);
    const old = http.expectOne(url);
    auth.logout();
    auth.login({ nombreUsuario: 'new-user', password: 'fixture-only' }).subscribe();
    http.expectOne(`${base}/auth/login`).flush({ success: true, message: '', errors: [], data: {
      token: 'fixture-new', nombreUsuario: 'new-user', nombreCompleto: 'QA', rol: 'Operador',
      expiraEn: new Date(Date.now() + 3600000).toISOString()
    } });
    tenant.seleccionarEmpresa(7).subscribe();
    const current = http.expectOne(url);
    old.flush(context());
    current.flush(context(7, 99));
    expect(obsolete).not.toHaveBeenCalled();
    expect(tenant.contextoVerificado()?.usuarioId).toBe(99);
  });
});
