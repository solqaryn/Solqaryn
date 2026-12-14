import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { SuscripcionSaaSCardComponent } from './suscripcion-saas-card.component';

describe('C04-02.M04.02 Subscription card state integrity', () => {
  const ctx = (usuarioId = 5): TenantContextoVerificado =>
    ({ usuarioId, empresaId: 3, rolId: 1, rolNombre: 'Operador', esAdministrador: false });
  const current = signal<TenantContextoVerificado | null>(ctx());
  const canRead = signal(true);
  const canCreate = signal(true);
  let http: HttpTestingController;
  let component: SuscripcionSaaSCardComponent;
  const url = `${environment.apiUrl}/saas/tenants/3`;
  const data = (id = 7) => ({ id, planCodigo: 'BASE', planNombre: 'Plan Base', estado: 1, inicioUtc: '2026-01-01T00:00:00Z', finUtc: null });
  const ok = (value: unknown) => ({ success: true, data: value, message: '', errors: [] });
  const missing = { detail: 'SAAS_SUSCRIPCION_NO_ENCONTRADA: el tenant no posee una suscripción vigente.' };
  const missingStatus = { status: 404, statusText: 'Not Found' };
  beforeEach(() => {
    current.set(ctx());
    canRead.set(true);
    canCreate.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()), provideHttpClientTesting(), FormBuilder,
        { provide: TenantContextService, useValue: {
          contextoVerificado: current, empresaIdVerificada: computed(() => current()?.empresaId ?? null),
          contextoParaPermisos: () => current()
        } },
        { provide: PermisosRuntimeService, useValue: {
          puede: (_: string, action: string) => action === 'Ver' ? canRead() : canCreate(),
          puedeOnboardingSaas: () => canRead() && canCreate()
        } },
        { provide: MatSnackBar, useValue: { open: vi.fn() } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    component = TestBed.runInInjectionContext(() => new SuscripcionSaaSCardComponent());
  });
  afterEach(() => http.verify());
  const subscription = () => http.expectOne(`${url}/suscripcion`);
  const limits = () => http.expectOne(req => req.url === `${url}/limites`);
  const modules = () => http.match(req => req.url.startsWith(`${url}/modulos/`));
  function settleDetails() {
    limits().flush(ok({ items: [], total: 0 }));
    const requests = modules();
    expect(requests).toHaveLength(4);
    requests.forEach(req => req.flush(ok({ habilitado: true, motivo: 'INCLUIDO' })));
  }
  const labelCases: Array<[number | string, string]> = [
    [1, 'Activa'], ['1', 'Activa'], ['ACTIVA', 'Activa'],
    [2, 'Suspendida'], ['2', 'Suspendida'], ['Suspendida', 'Suspendida'],
    [3, 'Cancelada'], ['3', 'Cancelada'], ['cancelada', 'Cancelada'],
    [4, 'Expirada'], ['4', 'Expirada'], ['Expirada', 'Expirada'],
    [0, 'Estado no reconocido'], [99, 'Estado no reconocido'], ['desconocido', 'Estado no reconocido']
  ];
  it.each(labelCases)('renders subscription state %s as %s without changing the backend state', (state, label) => {
    component.ngOnInit();
    subscription().flush(ok({ ...data(), estado: state }));
    settleDetails();
    expect(component.suscripcion()?.estado).toBe(state);
    expect(component.estadoLegible(state)).toBe(label);
    http.expectNone(req => req.method === 'POST');
  });
  it('does not query or expose onboarding without current read permission', () => {
    canRead.set(false);
    component.ngOnInit();
    expect(component.loading()).toBe(false);
    expect(component.puedeCrear()).toBe(false);
    component.iniciarOnboarding();
    http.expectNone(() => true);
  });
  it('only the stable backend missing-subscription code permits the empty state', () => {
    component.ngOnInit();
    subscription().flush(missing, missingStatus);
    expect(component.loading()).toBe(false);
    expect(component.error()).toBeNull();
    expect(component.suscripcion()).toBeNull();
    component.cargar();
    subscription().flush({ detail: 'SAAS_PLAN_NO_ENCONTRADO: plan inexistente' }, missingStatus);
    expect(component.error()).toContain('No se pudo localizar');
    component.onboardingForm.controls.planCodigo.setValue('BASE');
    component.iniciarOnboarding();
    http.expectNone(req => req.method === 'POST');
  });
  const errorCases: Array<[number, string]> = [
    [401, 'La sesión ya no es válida'], [403, 'No tienes permiso vigente'],
    [404, 'No se pudo localizar'], [429, 'Se alcanzó el límite'],
    [500, 'No se pudo cargar la suscripción']
  ];
  it.each(errorCases)('reports HTTP %s without exposing internal server detail', (status, message) => {
    component.ngOnInit();
    subscription().flush({ detail: 'PRIVATE_DIAGNOSTIC' }, { status, statusText: 'Error' });
    expect(component.loading()).toBe(false);
    expect(component.error()).toContain(message);
    expect(component.error()).not.toContain('PRIVATE_DIAGNOSTIC');
    expect(component.suscripcion()).toBeNull();
  });
  it('does not interpret an invalid success envelope as a real empty state', () => {
    component.ngOnInit();
    subscription().flush({ success: false, data: null });
    expect(component.error()).toContain('no confirmó');
    expect(component.suscripcion()).toBeNull();
    http.expectNone(req => req.url.includes('/limites'));
  });
  it('rejects an old result even when a new verified actor uses the same tenant', () => {
    component.ngOnInit();
    const stale = subscription();
    current.set(ctx(6));
    component.cargar();
    subscription().flush(ok(data(8)));
    settleDetails();
    stale.flush(ok(data(7)));
    expect(component.suscripcion()?.id).toBe(8);
    expect(component.loading()).toBe(false);
    expect(component.contextoVisible()).toBe(true);
  });
  it('ignores a superseded filter error and settles only the newest request', () => {
    component.ngOnInit();
    subscription().flush(ok(data()));
    const stale = limits();
    modules().forEach(req => req.flush(ok({ habilitado: true, motivo: 'INCLUIDO' })));
    component.filtroForm.controls.clave.setValue('USUARIOS');
    component.cargarLimites();
    const newest = limits();
    stale.flush({ detail: 'PRIVATE_OLD' }, { status: 503, statusText: 'Unavailable' });
    expect(component.loadingLimites()).toBe(true);
    expect(component.error()).toBeNull();
    newest.flush(ok({ items: [{ clave: 'USUARIOS', valorMaximo: 7 }], total: 1 }));
    expect(component.loadingLimites()).toBe(false);
    expect(component.limites()).toEqual([{ clave: 'USUARIOS', valorMaximo: 7 }]);
  });
  it('does not let old module requests stop the newer spinner or grant access', () => {
    component.ngOnInit();
    subscription().flush(ok(data()));
    limits().flush(ok({ items: [], total: 0 }));
    const stale = modules();
    component.cargarModulos();
    const latest = modules();
    expect(stale).toHaveLength(4);
    expect(latest).toHaveLength(4);
    stale.forEach(req => req.flush(ok({ habilitado: true, motivo: 'INCLUIDO' })));
    expect(component.loadingModulos()).toBe(true);
    expect(component.modulos()).toEqual([]);
    latest.forEach(req => req.flush({ success: false, data: { habilitado: true } }));
    expect(component.loadingModulos()).toBe(false);
    expect(component.modulos().every(item => !item.habilitado && item.motivo === 'NO_DISPONIBLE')).toBe(true);
  });
  it('distinguishes unavailable entitlement from a confirmed exclusion without enabling either', () => {
    component.ngOnInit();
    subscription().flush(ok(data()));
    limits().flush(ok({ items: [], total: 0 }));
    const requests = modules();
    expect(requests).toHaveLength(4);
    requests[0].flush(ok({ habilitado: true, motivo: 'INCLUIDO' }));
    requests[1].flush(ok({ habilitado: false, motivo: 'NO_INCLUIDO' }));
    requests[2].flush({ detail: 'PRIVATE_DIAGNOSTIC' }, { status: 503, statusText: 'Unavailable' });
    requests[3].flush({ success: false, data: { habilitado: true } });
    expect(component.loadingModulos()).toBe(false);
    const results = component.modulos();
    expect(results.map(item => component.etiquetaModulo(item))).toEqual([
      'Incluido', 'No incluido', 'No disponible', 'No disponible'
    ]);
    expect(results.map(item => item.habilitado)).toEqual([true, false, false, false]);
    expect(component.mensajeModulo(results[2])).not.toContain('PRIVATE_DIAGNOSTIC');
    expect(component.mensajeModulo(results[2])).toContain('no pudo validarse');
    http.expectNone(req => req.method === 'POST');
  });
  it('suppresses a stale response after live read permission is revoked', () => {
    component.ngOnInit();
    const request = subscription();
    canRead.set(false);
    request.flush(ok(data()));
    expect(component.suscripcion()).toBeNull();
    expect(component.puedeVer()).toBe(false);
    http.expectNone(req => req.url.includes('/limites'));
  });
  it('reconciles a completed onboarding by authorized read if Create is revoked in flight', () => {
    component.ngOnInit();
    subscription().flush(missing, missingStatus);
    component.onboardingForm.controls.planCodigo.setValue('BASE');
    component.iniciarOnboarding();
    const post = http.expectOne(req => req.method === 'POST');
    canCreate.set(false);
    post.flush(ok(data(99)));
    expect(component.suscripcion()).toBeNull();
    expect(component.puedeCrear()).toBe(false);
    expect(component.loading()).toBe(true);
    subscription().flush(ok(data(8)));
    settleDetails();
    expect(component.suscripcion()?.id).toBe(8);
    expect(component.loading()).toBe(false);
    expect(component.onboarding()).toBe(false);
  });
  it.each([0, 403, 503])('reconciles HTTP %s after Create is revoked, using only a current authorized read', status => {
    component.ngOnInit();
    subscription().flush(missing, missingStatus);
    component.onboardingForm.controls.planCodigo.setValue('BASE');
    component.iniciarOnboarding();
    const post = http.expectOne(req => req.method === 'POST');
    canCreate.set(false);
    if (status === 0) post.error(new ProgressEvent('error'));
    else post.flush({ detail: 'PRIVATE_MUTATION_DIAGNOSTIC' }, { status, statusText: 'Error' });
    expect(component.suscripcion()).toBeNull();
    expect(component.error()).toBeNull();
    expect(component.puedeCrear()).toBe(false);
    expect(component.loading()).toBe(true);
    subscription().flush(ok(data(8)));
    settleDetails();
    expect(component.suscripcion()?.id).toBe(8);
    expect(component.loading()).toBe(false);
    expect(component.onboarding()).toBe(false);
    http.expectNone(req => req.method === 'POST');
  });
  it('retains the same idempotency key if the authorized reconciliation confirms absence', () => {
    component.ngOnInit();
    subscription().flush(missing, missingStatus);
    component.onboardingForm.controls.planCodigo.setValue('BASE');
    component.iniciarOnboarding();
    const post = http.expectOne(req => req.method === 'POST');
    const key = post.request.headers.get('Idempotency-Key');
    expect(key).toBeTruthy();
    canCreate.set(false);
    post.error(new ProgressEvent('error'));
    subscription().flush(missing, missingStatus);
    expect(component.error()).toBeNull();
    component.iniciarOnboarding();
    http.expectNone(req => req.method === 'POST');
    canCreate.set(true);
    component.iniciarOnboarding();
    const retry = http.expectOne(req => req.method === 'POST');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush(ok(data(8)));
    settleDetails();
  });
  it('does not reconcile a mutation error after Read is revoked', () => {
    component.ngOnInit();
    subscription().flush(missing, missingStatus);
    component.onboardingForm.controls.planCodigo.setValue('BASE');
    component.iniciarOnboarding();
    const post = http.expectOne(req => req.method === 'POST');
    canCreate.set(false);
    canRead.set(false);
    post.error(new ProgressEvent('error'));
    expect(component.suscripcion()).toBeNull();
    http.expectNone(req => req.method === 'GET');
  });
  it('prevents direct duplicate submits and preserves retry key only in the same verified context', () => {
    component.ngOnInit();
    subscription().flush(missing, missingStatus);
    component.onboardingForm.controls.planCodigo.setValue('BASE');
    component.iniciarOnboarding();
    component.iniciarOnboarding();
    const first = http.expectOne(req => req.method === 'POST' && req.url === `${url}/onboarding`);
    const key = first.request.headers.get('Idempotency-Key');
    expect(key).toBeTruthy();
    first.flush({}, { status: 500, statusText: 'Error' });
    component.cargar();
    subscription().flush(missing, missingStatus);
    component.iniciarOnboarding();
    const retry = http.expectOne(req => req.method === 'POST');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush({}, { status: 500, statusText: 'Error' });
    current.set(ctx(6));
    component.cargar();
    subscription().flush(missing, missingStatus);
    component.iniciarOnboarding();
    const different = http.expectOne(req => req.method === 'POST');
    expect(different.request.headers.get('Idempotency-Key')).not.toBe(key);
    different.flush({}, { status: 403, statusText: 'Forbidden' });
  });
});
