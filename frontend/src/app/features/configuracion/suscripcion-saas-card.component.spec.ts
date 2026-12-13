import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { SuscripcionSaaS, LimiteSuscripcionSaaS, PaginaSuscripcionSaaS } from '../../core/models/suscripcion-saas.model';
import { SuscripcionSaaSService } from '../../services/suscripcion-saas.service';
import { SuscripcionSaaSCardComponent } from './suscripcion-saas-card.component';

const ctx = (empresaId: number, usuarioId = 7): TenantContextoVerificado => ({
  empresaId, usuarioId, rolId: 2, rolNombre: 'Operador', esAdministrador: false
});
const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
const plan = (id = 1): SuscripcionSaaS => ({
  id, planCodigo: 'PLAN', planNombre: 'Plan ' + id, estado: 1, inicioUtc: '2026-01-01T00:00:00Z'
});
const limits = (clave = 'USUARIOS') => ok<PaginaSuscripcionSaaS<LimiteSuscripcionSaaS>>({
  items: [{ clave, valorMaximo: 10 }], pagina: 1, tamanoPagina: 50, total: 1
});
const missing = () => throwError(() => ({ status: 404 }));

describe('QA lote 30: suscripción aislada por contexto verificado', () => {
  const contextoVerificado = signal<TenantContextoVerificado | null>(null);
  const empresaIdVerificada = computed(() => contextoVerificado()?.empresaId ?? null);
  const grants = signal<string[]>([]);
  const service = {
    obtenerActual: vi.fn(), obtenerLimites: vi.fn(), obtenerEntitlementModulo: vi.fn(), onboarding: vi.fn()
  };
  const snack = { open: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    contextoVerificado.set(ctx(1));
    grants.set(['Ver', 'Crear']);
    service.obtenerActual.mockImplementation(() => of(ok(plan())));
    service.obtenerLimites.mockImplementation(() => of(limits()));
    service.obtenerEntitlementModulo.mockImplementation((_id: number, moduloClave: string) =>
      of(ok({ moduloClave, habilitado: true, motivo: 'INCLUIDO' })));
    service.onboarding.mockImplementation((_id: number, request: { planCodigo: string; inicioUtc: string }) =>
      of(ok({ ...plan(9), planCodigo: request.planCodigo, inicioUtc: request.inicioUtc })));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: TenantContextService, useValue: { contextoVerificado, empresaIdVerificada } },
      { provide: PermisosRuntimeService, useValue: { puede: (_: string, accion: string) => grants().includes(accion) } },
      { provide: SuscripcionSaaSService, useValue: service },
      { provide: MatSnackBar, useValue: snack }
    ] });
  });

  function create(): SuscripcionSaaSCardComponent {
    const c = TestBed.runInInjectionContext(() => new SuscripcionSaaSCardComponent());
    c.ngOnInit(); TestBed.tick(); return c;
  }

  function draft(c: SuscripcionSaaSCardComponent) {
    c.onboardingForm.setValue({ planCodigo: ' plan ', inicioLocal: '2026-12-13T09:00' });
  }

  it('loads a subscription, limits and all modules through the verified tenant', () => {
    const c = create();
    expect(c.contextoCargado()).toBe(true);
    expect(c.suscripcion()?.id).toBe(1);
    expect(c.limites()[0].clave).toBe('USUARIOS');
    expect(c.modulos()).toHaveLength(4);
    expect(service.obtenerActual).toHaveBeenCalledTimes(1);
    expect(service.obtenerLimites).toHaveBeenCalledWith(1, '');
  });

  it('hides prior subscription and limits immediately on a different verified user', () => {
    const c = create();
    service.obtenerActual.mockReturnValueOnce(missing());
    contextoVerificado.set(ctx(1, 8));
    expect(c.suscripcion()).toBeNull();
    expect(c.limites()).toEqual([]);
    expect(c.modulos()).toEqual([]);
    TestBed.tick();
    expect(c.contextoCargado()).toBe(true);
    expect(c.suscripcion()).toBeNull();
  });

  it('does not allow an old parent response or finalizer to clear a newer load', () => {
    const a = new Subject<ApiResponse<SuscripcionSaaS>>();
    const b = new Subject<ApiResponse<SuscripcionSaaS>>();
    service.obtenerActual.mockReturnValueOnce(a).mockReturnValueOnce(b);
    const c = create();
    contextoVerificado.set(ctx(2)); TestBed.tick();
    a.next(ok(plan(99))); a.complete();
    expect(c.loading()).toBe(true);
    expect(c.suscripcion()).toBeNull();
    b.next(ok(plan(2))); b.complete();
    expect(c.loading()).toBe(false);
    expect(c.suscripcion()?.id).toBe(2);
  });

  it('ignores stale limit errors and successes for overlapping filters of the same plan', () => {
    const old = new Subject<ApiResponse<PaginaSuscripcionSaaS<LimiteSuscripcionSaaS>>>();
    const c = create();
    service.obtenerLimites.mockReturnValueOnce(old).mockReturnValueOnce(of(limits('VENTAS')));
    c.filtroForm.controls.clave.setValue('CLIENTES'); c.cargarLimites();
    c.filtroForm.controls.clave.setValue('VENTAS'); c.cargarLimites();
    old.error({ status: 503 });
    expect(c.limites()[0].clave).toBe('VENTAS');
    expect(c.error()).toBeNull();
    expect(c.loadingLimites()).toBe(false);
  });

  it('treats rejected entitlement envelopes as disabled, never enabled', () => {
    service.obtenerEntitlementModulo.mockImplementation((_id: number, moduloClave: string) =>
      of({ ...ok({ moduloClave, habilitado: true, motivo: 'INCLUIDO' }), success: false }));
    const c = create();
    expect(c.modulos()).toHaveLength(4);
    expect(c.modulos().every(m => !m.habilitado && m.motivo === 'NO_DISPONIBLE')).toBe(true);
  });

  it('blocks onboarding on invalid or empty read and after permission revocation', () => {
    service.obtenerActual.mockReturnValueOnce(EMPTY);
    const c = create(); draft(c); c.iniciarOnboarding();
    expect(c.contextoCargado()).toBe(false);
    expect(c.error()).toBeTruthy();
    expect(service.onboarding).not.toHaveBeenCalled();
    service.obtenerActual.mockReturnValueOnce(missing());
    c.cargar(); draft(c);
    grants.set(['Ver']); c.iniciarOnboarding();
    expect(service.onboarding).not.toHaveBeenCalled();
  });

  it('does not query a tenant or show data without read permission', () => {
    grants.set(['Crear']);
    const c = create();
    draft(c); c.iniciarOnboarding();
    expect(service.obtenerActual).not.toHaveBeenCalled();
    expect(service.onboarding).not.toHaveBeenCalled();
    expect(c.suscripcion()).toBeNull();
  });

  it('allows one onboarding after confirmed absence and reuses its key for the same retry', () => {
    const pending = new Subject<ApiResponse<SuscripcionSaaS>>();
    service.obtenerActual.mockImplementation(missing);
    service.onboarding.mockReturnValueOnce(pending);
    const c = create(); draft(c); c.iniciarOnboarding(); c.iniciarOnboarding();
    expect(service.onboarding).toHaveBeenCalledTimes(1);
    const key = service.onboarding.mock.calls[0][2];
    pending.error({ status: 503 });
    c.cargar(); c.iniciarOnboarding();
    expect(service.onboarding).toHaveBeenCalledTimes(2);
    expect(service.onboarding.mock.calls[1][2]).toBe(key);
    expect(c.suscripcion()?.id).toBe(9);
    expect(snack.open).toHaveBeenCalledTimes(1);
  });

  it('isolates onboarding retries by tenant and discards late results from the previous identity', () => {
    const pending = new Subject<ApiResponse<SuscripcionSaaS>>();
    service.obtenerActual.mockImplementation(missing);
    service.onboarding.mockReturnValueOnce(pending);
    const c = create(); draft(c); c.iniciarOnboarding();
    const oldKey = service.onboarding.mock.calls[0][2];
    contextoVerificado.set(ctx(2)); TestBed.tick();
    expect(c.onboardingForm.controls.planCodigo.value).toBe('');
    pending.next(ok(plan(99))); pending.complete();
    expect(snack.open).not.toHaveBeenCalled();
    expect(c.suscripcion()).toBeNull();
    draft(c); c.iniciarOnboarding();
    expect(service.onboarding.mock.calls[1][0]).toBe(2);
    expect(service.onboarding.mock.calls[1][2]).not.toBe(oldKey);
    expect(c.suscripcion()?.id).toBe(9);
  });


  it('rejects an onboarding response for a different plan and requires a fresh read before retry', () => {
    service.obtenerActual.mockImplementation(missing);
    service.onboarding.mockImplementationOnce((_id: number, request: { inicioUtc: string }) =>
      of(ok({ ...plan(9), planCodigo: 'OTRO', inicioUtc: request.inicioUtc })));
    const c = create(); draft(c); c.iniciarOnboarding();
    expect(c.suscripcion()).toBeNull();
    expect(c.error()).toBeTruthy();
    expect(snack.open).not.toHaveBeenCalled();
    const key = service.onboarding.mock.calls[0][2];
    c.iniciarOnboarding();
    expect(service.onboarding).toHaveBeenCalledTimes(1);
    c.cargar(); c.iniciarOnboarding();
    expect(service.onboarding.mock.calls[1][2]).toBe(key);
    expect(c.suscripcion()?.id).toBe(9);
  });

  it('rejects a different UTC start even when the returned plan matches', () => {
    service.obtenerActual.mockImplementation(missing);
    service.onboarding.mockReturnValueOnce(of(ok(plan(9))));
    const c = create(); draft(c); c.iniciarOnboarding();
    expect(c.suscripcion()).toBeNull();
    expect(c.error()).toBeTruthy();
    expect(snack.open).not.toHaveBeenCalled();
    expect(service.obtenerLimites).not.toHaveBeenCalled();
  });

  it('accepts the matching persisted UTC start without a serialized zone suffix', () => {
    service.obtenerActual.mockImplementation(missing);
    service.onboarding.mockImplementationOnce((_id: number, request: { planCodigo: string; inicioUtc: string }) =>
      of(ok({ ...plan(9), planCodigo: request.planCodigo, inicioUtc: request.inicioUtc.slice(0, -1) })));
    const c = create(); draft(c); c.iniciarOnboarding();
    expect(c.suscripcion()?.id).toBe(9);
    expect(c.error()).toBeNull();
    expect(snack.open).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid dates and prevents new onboarding when a plan already exists', () => {
    service.obtenerActual.mockReturnValueOnce(missing());
    const c = create();
    c.onboardingForm.setValue({ planCodigo: 'PLAN', inicioLocal: 'invalid' });
    c.iniciarOnboarding();
    expect(service.onboarding).not.toHaveBeenCalled();
    c.cargar(); draft(c); c.iniciarOnboarding();
    expect(c.suscripcion()?.id).toBe(1);
    expect(service.onboarding).not.toHaveBeenCalled();
  });
});
