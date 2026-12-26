import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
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
    obtenerActual: vi.fn(), obtenerLimites: vi.fn(), obtenerModulos: vi.fn()
  };
  beforeEach(() => {
    vi.resetAllMocks();
    contextoVerificado.set(ctx(1));
    grants.set(['Ver', 'Crear']);
    service.obtenerActual.mockImplementation(() => of(ok(plan())));
    service.obtenerLimites.mockImplementation(() => of(limits()));
    service.obtenerModulos.mockReturnValue(of(ok(['VENTAS','COMPRAS','INVENTARIO','ROLES'].map(clave=>({clave,nombre:clave,habilitado:true})))));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: TenantContextService, useValue: { contextoVerificado, empresaIdVerificada } },
      { provide: PermisosRuntimeService, useValue: { puede: (_: string, accion: string) => grants().includes(accion) } },
      { provide: SuscripcionSaaSService, useValue: service }
    ] });
  });

  function create(): SuscripcionSaaSCardComponent {
    const c = TestBed.runInInjectionContext(() => new SuscripcionSaaSCardComponent());
    c.ngOnInit(); TestBed.tick(); return c;
  }


  it('loads a subscription, limits and all modules through the verified tenant', async () => {
    const c = create();
    expect(c.contextoCargado()).toBe(true);
    expect(c.suscripcion()?.id).toBe(1);
    expect(c.limites()[0].clave).toBe('USUARIOS');
    expect(c.modulos()).toHaveLength(4);
    expect(service.obtenerActual).toHaveBeenCalledTimes(1);
    expect(service.obtenerLimites).toHaveBeenCalledWith(1, '');
  });

  it('hides prior subscription and limits immediately on a different verified user', async () => {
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

  it('does not allow an old parent response or finalizer to clear a newer load', async () => {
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

  it('ignores stale limit errors and successes for overlapping filters of the same plan', async () => {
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

  it('does not announce enabled modules from an unsuccessful catalogue response',()=>{
    service.obtenerModulos.mockReturnValueOnce(of({...ok([{clave:'VENTAS',nombre:'Ventas',habilitado:true}]),success:false}));
    const c=create();expect(c.modulos()).toEqual([]);expect(c.error()).toBeTruthy();
  });
  it('renders only the module catalogue returned by the server',()=>{
    service.obtenerModulos.mockReturnValueOnce(of(ok([{clave:'ROLES',nombre:'Roles',habilitado:true},{clave:'CAJA',nombre:'Caja',habilitado:false}])));
    const c=create();expect(c.modulos().map(m=>m.clave)).toEqual(['ROLES','CAJA']);expect(c.modulos()[1].habilitado).toBe(false);
  });
  it('muestra disponibilidad como estado informativo sin controles de acción falsos',()=>{
    service.obtenerModulos.mockReturnValueOnce(of(ok([{clave:'ROLES',nombre:'Roles',habilitado:true},{clave:'CAJA',nombre:'Caja',habilitado:false}])));
    const fixture=TestBed.createComponent(SuscripcionSaaSCardComponent);
    fixture.detectChanges(); TestBed.tick(); fixture.detectChanges();
    const host=fixture.nativeElement as HTMLElement;
    const tiles=Array.from(host.querySelectorAll('.module-tile'));
    expect(tiles).toHaveLength(2);
    for(const tile of tiles){expect(tile.querySelector('button,a,[tabindex],[role="button"]')).toBeNull();
      expect(tile.querySelector('.module-status')?.getAttribute('role')).toBe('status');}
    expect(tiles[0].querySelector('.module-status')?.textContent?.trim()).toBe('Incluido');
    expect(tiles[1].querySelector('.module-status')?.textContent?.trim()).toBe('No incluido');
    expect(tiles[1].querySelector('.module-status')?.getAttribute('aria-label')).toContain('no está incluido');
    fixture.destroy();
  });
  it('la empresa sin plan sólo consulta; incluso Configuración.Crear no crea suscripciones',()=>{
    service.obtenerActual.mockImplementation(missing);
    const c=create();expect(c.contextoCargado()).toBe(true);expect(c.suscripcion()).toBeNull();
    expect('iniciarOnboarding' in c).toBe(false);expect('onboardingForm' in c).toBe(false);
    expect(service.obtenerLimites).not.toHaveBeenCalled();expect(service.obtenerModulos).not.toHaveBeenCalled();
  });
  it('no consulta ni muestra datos cuando falta autorización de lectura',()=>{
    grants.set(['Crear']);const c=create();expect(service.obtenerActual).not.toHaveBeenCalled();expect(c.suscripcion()).toBeNull();
  });
});
