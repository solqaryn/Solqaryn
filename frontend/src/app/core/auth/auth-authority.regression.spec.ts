import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpRequest } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Subject, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { TenantContextService } from './tenant-context.service';
import { PermisosRuntimeService } from './permisos-runtime.service';
import { SessionActivityService } from './session-activity.service';
import { authInterceptor } from '../interceptors/auth.interceptor';

describe('QA session, tenant and permissions: current authority only', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let tenant: TenantContextService;
  let permissions: PermisosRuntimeService;
  const activity = { cerrarPor401: vi.fn() };
  const base = environment.apiUrl;
  const session = (token: string) => ({ success: true, message: '', errors: [], data: {
    token, nombreUsuario: token, nombreCompleto: 'QA usuario', rol: 'Operador',
    expiraEn: new Date(Date.now() + 3600000).toISOString()
  } });
  const context = (empresaId: number, usuarioId = 3) => ({ success: true, message: '', errors: [],
    data: { empresaId, usuarioId, rolId: 4, rolNombre: 'Operador', esAdministrador: false } });
  const permissionReply = (permisos = ['Finanzas:Ver'], esAdministrador = false) =>
    ({ success: true, message: '', errors: [], data: { permisos, esAdministrador } });
  const login = (token: string) => {
    auth.login({ nombreUsuario: token, password: 'fixture-only' }).subscribe();
    http.expectOne(`${base}/auth/login`).flush(session(token));
  };
  const verify = (empresaId = 7, usuarioId = 3) => {
    tenant.seleccionarEmpresa(empresaId).subscribe();
    http.expectOne(`${base}/tenant-context/${empresaId}`).flush(context(empresaId, usuarioId));
  };
  const load = (keys = ['Finanzas:Ver'], admin = false) => {
    permissions.cargar().subscribe();
    http.expectOne(`${base}/permisos/mis-permisos/empresa/${tenant.empresaIdVerificada()}`).flush(permissionReply(keys, admin));
  };
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'initial');
    localStorage.setItem('solqaryn_expira_en', new Date(Date.now() + 3600000).toISOString());
    vi.clearAllMocks();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule],
      providers: [{ provide: SessionActivityService, useValue: activity }] });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    tenant = TestBed.inject(TenantContextService);
    permissions = TestBed.inject(PermisosRuntimeService);
  });
  afterEach(() => { http.verify(); localStorage.clear(); vi.restoreAllMocks(); });

  it('an older login cannot replace a newer successful login', () => {
    const received = vi.fn();
    auth.login({ nombreUsuario: 'old', password: 'fixture-only' }).subscribe(received);
    const old = http.expectOne(`${base}/auth/login`);
    login('new');
    old.flush(session('old'));
    expect(auth.getToken()).toBe('new');
    expect(localStorage.getItem('solqaryn_user')).toBe('new');
    expect(received).not.toHaveBeenCalled();
  });

  it('a login response after logout does not resurrect the session', () => {
    auth.login({ nombreUsuario: 'old', password: 'fixture-only' }).subscribe();
    const old = http.expectOne(`${base}/auth/login`);
    auth.logout();
    old.flush(session('old'));
    expect(auth.getToken()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it.each([false, true])('obsolete renewal success/error is discarded: %s', fail => {
    const error = vi.fn();
    const received = vi.fn();
    auth.renovarSesion().subscribe({ next: received, error });
    const old = http.expectOne(`${base}/auth/renovar`);
    login('new');
    if (fail) old.flush({}, { status: 401, statusText: 'Unauthorized' });
    else old.flush(session('old-renewed'));
    expect(auth.getToken()).toBe('new');
    expect(received).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('current renewal preserves the verified context but logout revokes it immediately', () => {
    verify(); load([], true);
    const current = tenant.contextoVerificado();
    auth.renovarSesion().subscribe();
    http.expectOne(`${base}/auth/renovar`).flush(session('renewed'));
    expect(tenant.contextoVerificado()).toBe(current);
    expect(permissions.esAdministrador()).toBe(true);
    auth.logout();
    expect(tenant.contextoVerificado()).toBeNull();
    expect(permissions.esAdministrador()).toBe(false);
    expect(permissions.puede('Finanzas', 'Ver')).toBe(false);
    expect(permissions.rutaInicialPermitida()).toBeNull();
  });

  it('a rejected login never inherits old tenant authority', () => {
    verify(); load([], true);
    const error = vi.fn();
    auth.login({ nombreUsuario: 'new', password: 'fixture-only' }).subscribe({ error });
    expect(tenant.contextoVerificado()).toBeNull();
    http.expectOne(`${base}/auth/login`).flush({ success: false, data: null, message: 'Rejected', errors: [] });
    expect(auth.getToken()).toBeNull();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 401 }));
    expect(permissions.esAdministrador()).toBe(false);
  });

  it.each([
    { token: '' }, { nombreUsuario: ' ' }, { rol: null }, { nombreCompleto: 1 },
    { fotoPerfilUrl: 1 }, { expiraEn: '' }, { expiraEn: 'invalid' }, { expiraEn: '2000-01-01T00:00:00Z' }
  ])('rejects a malformed login without persisting identity: %s', change => {
    const error = vi.fn(); const next = vi.fn();
    auth.login({ nombreUsuario: 'new', password: 'fixture-only' }).subscribe({ next, error });
    const response = session('new');
    http.expectOne(`${base}/auth/login`).flush({ ...response, data: { ...response.data, ...change } });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 502 }));
    expect(next).not.toHaveBeenCalled();
    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('solqaryn_token')).toBeNull();
    expect(localStorage.getItem('solqaryn_rol')).toBeNull();
  });

  it.each([null, { success: 'true', data: null }, { success: true, data: null }])('rejects an invalid login envelope: %s', response => {
    const error = vi.fn();
    auth.login({ nombreUsuario: 'new', password: 'fixture-only' }).subscribe({ error });
    http.expectOne(`${base}/auth/login`).flush(response);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 502 }));
    expect(auth.getToken()).toBeNull();
  });

  it.each([null, '', 'invalid', '2000-01-01T00:00:00Z'])('rejects a persisted token without valid future expiry: %s', expiry => {
    if (expiry === null) localStorage.removeItem('solqaryn_expira_en');
    else localStorage.setItem('solqaryn_expira_en', expiry);
    const restored = new AuthService(TestBed.inject(HttpClient));
    expect(restored.isAuthenticated()).toBe(false);
    expect(restored.isTokenExpired()).toBe(true);
  });

  it('accepts a persisted token with a valid future expiry as a session candidate', () => {
    const restored = new AuthService(TestBed.inject(HttpClient));
    expect(restored.isAuthenticated()).toBe(true);
    expect(restored.isTokenExpired()).toBe(false);
  });

  it('a malformed renewal cannot overwrite the existing valid session', () => {
    const error = vi.fn();
    const originalExpiry = auth.expiraEn();
    auth.renovarSesion().subscribe({ error });
    const response = session('renewed');
    http.expectOne(`${base}/auth/renovar`).flush({ ...response, data: { ...response.data, expiraEn: 'invalid' } });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 502 }));
    expect(auth.getToken()).toBe('initial');
    expect(auth.expiraEn()).toBe(originalExpiry);
  });

  it('does not make a renewal request without a token', () => {
    auth.logout();
    const completed = vi.fn();
    auth.renovarSesion().subscribe({ complete: completed });
    http.expectNone(`${base}/auth/renovar`);
    expect(completed).toHaveBeenCalledTimes(1);
  });

  it('a pending tenant response cannot restore authority after logout', () => {
    const received = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe(received);
    const old = http.expectOne(`${base}/tenant-context/7`);
    auth.logout();
    old.flush(context(7));
    expect(tenant.contextoVerificado()).toBeNull();
    expect(received).not.toHaveBeenCalled();
  });

  it.each([false, true])('A-B-A selection rejects obsolete context success/error: %s', fail => {
    const oldError = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe({ error: oldError });
    const first = http.expectOne(`${base}/tenant-context/7`);
    tenant.seleccionarEmpresa(8).subscribe();
    const middle = http.expectOne(`${base}/tenant-context/8`);
    verify(7, 99);
    if (fail) first.flush({}, { status: 403, statusText: 'Forbidden' });
    else first.flush(context(7, 3));
    middle.flush(context(8));
    expect(tenant.contextoVerificado()?.usuarioId).toBe(99);
    expect(tenant.empresaIdVerificada()).toBe(7);
    expect(oldError).not.toHaveBeenCalled();
  });

  it('an explicit context clear invalidates pending selection', () => {
    tenant.seleccionarEmpresa(7).subscribe();
    const old = http.expectOne(`${base}/tenant-context/7`);
    tenant.limpiar(); old.flush(context(7));
    expect(tenant.contextoVerificado()).toBeNull();
    expect(localStorage.getItem('solqaryn_empresa_solicitada_id')).toBeNull();
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2147483648])('rejects invalid company id %s without HTTP', id => {
    const error = vi.fn();
    tenant.seleccionarEmpresa(id).subscribe({ error });
    expect(error).toHaveBeenCalledTimes(1);
    http.expectNone(() => true);
    expect(tenant.tieneContextoVerificado()).toBe(false);
  });

  it.each([{ esAdministrador: 'false' }, { usuarioId: 2147483648 }, { rolId: 0 },
    { empresaId: 8 }, { rolNombre: ' ' }])('rejects malformed verified contexts: %s', change => {
    const error = vi.fn();
    tenant.seleccionarEmpresa(7).subscribe({ error });
    const response = context(7);
    http.expectOne(`${base}/tenant-context/7`).flush({ ...response, data: { ...response.data, ...change } });
    expect(error).toHaveBeenCalledTimes(1);
    expect(tenant.tieneContextoVerificado()).toBe(false);
  });

  it('publishes an immutable context detached from the response object', () => {
    const response = context(7);
    tenant.seleccionarEmpresa(7).subscribe();
    http.expectOne(`${base}/tenant-context/7`).flush(response);
    response.data.usuarioId = 77;
    expect(Object.isFrozen(tenant.contextoVerificado())).toBe(true);
    expect(tenant.contextoVerificado()?.usuarioId).toBe(3);
  });

  it('a new verification of the same company requires new permissions', () => {
    verify(); load([], true); verify(7, 99);
    expect(permissions.esAdministrador()).toBe(false);
    expect(permissions.cargado()).toBe(false);
    load(['Compras:Ver']);
    expect(permissions.puede('Compras', 'Ver')).toBe(true);
    expect(permissions.puede('Finanzas', 'Ver')).toBe(false);
  });

  it.each([false, true])('older permission success/error cannot replace a newer set: %s', fail => {
    verify();
    permissions.cargar().subscribe();
    const old = http.expectOne(`${base}/permisos/mis-permisos/empresa/7`);
    load(['Productos:Ver']);
    if (fail) old.flush({}, { status: 503, statusText: 'Unavailable' });
    else old.flush(permissionReply([], true));
    expect(permissions.esAdministrador()).toBe(false);
    expect(permissions.puede('Productos', 'Ver')).toBe(true);
  });

  it.each([
    { success: false, data: { permisos: ['Finanzas:Ver'], esAdministrador: true } },
    { success: 'true', data: { permisos: ['Finanzas:Ver'], esAdministrador: true } },
    { success: true, data: { permisos: 'Finanzas:Ver', esAdministrador: false } },
    { success: true, data: { permisos: [1], esAdministrador: false } },
    { success: true, data: { permisos: ['Finanzas:Ver:Editar'], esAdministrador: false } },
    { success: true, data: { permisos: [], esAdministrador: 'false' } },
    { success: true, data: null }
  ])('fails closed on malformed permission envelopes: %s', response => {
    verify(); load([], true);
    const received = vi.fn(); permissions.cargar().subscribe(received);
    expect(permissions.esAdministrador()).toBe(false);
    http.expectOne(`${base}/permisos/mis-permisos/empresa/7`).flush(response);
    expect(received).toHaveBeenCalledWith(false);
    expect(permissions.esAdministrador()).toBe(false);
    expect(permissions.puede('Finanzas', 'Ver')).toBe(false);
    expect(permissions.rutaInicialPermitida()).toBeNull();
  });

  it('revokes operations across accounting, purchases, billing and catalogs together', () => {
    const keys = ['Finanzas:Ver', 'Configuracion:Cerrar', 'Compras:Crear', 'Facturacion:Aplicar', 'Categorias:Editar', 'Productos:Ver'];
    verify(); load(keys);
    for (const key of keys) { const [module, action] = key.split(':'); expect(permissions.puede(module, action)).toBe(true); }
    auth.logout();
    for (const key of keys) { const [module, action] = key.split(':'); expect(permissions.puede(module, action)).toBe(false); }
  });

  it('preserves the initial route priority and denies access until permissions load', () => {
    verify(); expect(permissions.rutaInicialPermitida()).toBeNull();
    load(['Finanzas:Ver']); expect(permissions.rutaInicialPermitida()).toBe('/finanzas');
    tenant.limpiar(); permissions.cargar().subscribe();
    http.expectNone(`${base}/permisos/mis-permisos/empresa/7`);
    expect(permissions.cargado()).toBe(false);
  });

  it('an obsolete HTTP 401 cannot close the new login, even if token text is reused', () => {
    const pending = new Subject<never>();
    TestBed.runInInjectionContext(() => authInterceptor(new HttpRequest('GET', '/fixture'), () => pending))
      .subscribe({ error: () => undefined });
    login('initial');
    pending.error({ status: 401 });
    expect(activity.cerrarPor401).not.toHaveBeenCalled();
  });

  it('a current authenticated HTTP 401 still closes the session', () => {
    TestBed.runInInjectionContext(() => authInterceptor(new HttpRequest('GET', '/fixture'), () => throwError(() => ({ status: 401 }))))
      .subscribe({ error: () => undefined });
    expect(activity.cerrarPor401).toHaveBeenCalledTimes(1);
  });

  it('an anonymous HTTP 401 cannot close a subsequently authenticated session', () => {
    auth.logout(); const pending = new Subject<never>();
    TestBed.runInInjectionContext(() => authInterceptor(new HttpRequest('GET', '/fixture'), () => pending))
      .subscribe({ error: () => undefined });
    login('new'); pending.error({ status: 401 });
    expect(activity.cerrarPor401).not.toHaveBeenCalled();
  });
  it('no permite a un administrador acciones excluidas de su plan', () => {
    verify();
    load(['Finanzas:Ver'], true);
    expect(permissions.esAdministrador()).toBe(true);
    expect(permissions.puede('Finanzas','Ver')).toBe(true);
    expect(permissions.puede('Finanzas','Crear')).toBe(false);
    expect(permissions.puede('Productos','Ver')).toBe(false);
    expect(permissions.rutaInicialPermitida()).toBe('/finanzas');
  });
  it('abre revisión con empresa vinculada y vuelve al ámbito neutral sin reutilizar el token anterior',()=>{
    const jwt=(claims:object)=>'h.'+btoa(JSON.stringify(claims))+'.s';
    const global=jwt({id:'7',sesionPlataforma:'true'}),revision='ab'.repeat(16);
    auth.login({nombreUsuario:'admin',password:'fixture'},true).subscribe();
    http.expectOne(`${base}/auth/login`).flush({...session(global),data:{...session(global).data,nombreUsuario:'admin',sesionPlataforma:true}});
    const version=auth.generacionSesion();
    auth.abrirRevision(9,'QA revisión').subscribe();
    const solicitud=http.expectOne(`${base}/auth/plataforma/revision/abrir`);expect(solicitud.request.body).toEqual({empresaId:9,motivo:'QA revisión'});
    const rev=jwt({id:'7',empresaEntrada:'9',revisionPlataforma:revision});
    solicitud.flush({...session(rev),data:{...session(rev).data,nombreUsuario:'admin',empresaEntradaId:9,revisionPlataformaId:revision,sesionPlataforma:false}});
    expect(auth.esRevisionPlataforma()).toBe(true);expect(auth.empresaEntradaId()).toBe(9);expect(auth.generacionSesion()).toBeGreaterThan(version);
    auth.finalizarCambioAmbito();auth.cerrarRevision().subscribe();
    http.expectOne(`${base}/auth/plataforma/revision/cerrar`).flush({...session(global),data:{...session(global).data,nombreUsuario:'admin',sesionPlataforma:true}});
    expect(auth.sesionPlataforma()).toBe(true);expect(auth.revisionPlataformaId()).toBeNull();expect(auth.empresaEntradaId()).toBeNull();
    auth.finalizarCambioAmbito();
  });
  it('rechaza una respuesta de revisión ligada a una empresa distinta',()=>{
    const jwt=(claims:object)=>'h.'+btoa(JSON.stringify(claims))+'.s';
    const global=jwt({id:'7',sesionPlataforma:'true'}),revision='cd'.repeat(16);
    auth.login({nombreUsuario:'admin',password:'fixture'},true).subscribe();
    http.expectOne(`${base}/auth/login`).flush({...session(global),data:{...session(global).data,nombreUsuario:'admin',sesionPlataforma:true}});
    const error=vi.fn();auth.abrirRevision(9,'QA revisión').subscribe({error});
    const rev=jwt({id:'7',empresaEntrada:'10',revisionPlataforma:revision});
    http.expectOne(`${base}/auth/plataforma/revision/abrir`).flush({...session(rev),data:{...session(rev).data,nombreUsuario:'admin',empresaEntradaId:10,revisionPlataformaId:revision,sesionPlataforma:false}});
    expect(error).toHaveBeenCalled();expect(auth.sesionPlataforma()).toBe(true);expect(auth.empresaEntradaId()).toBeNull();expect(auth.cambioAmbitoEnCurso()).toBe(false);
  });
});
