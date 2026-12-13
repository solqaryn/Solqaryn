import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { ConfigEmpresaTenant, EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';
import { EmpresaConfiguracionTenantCardComponent } from './empresa-configuracion-tenant-card.component';
import { EmpresaConfiguracionPlantillasTenantCardComponent } from './empresa-configuracion-plantillas-tenant-card.component';

const ctx = (empresaId: number): TenantContextoVerificado => ({
  empresaId, usuarioId: 7, rolId: 2, rolNombre: 'Operador', esAdministrador: false
});
const data = (empresaId: number, version = 3): ConfigEmpresaTenant => ({
  empresaId, version, nombre: 'Empresa ' + empresaId, moneda: 'HNL',
  zonaHoraria: 'America/Tegucigalpa', impuestosJson: '{}', emisionJson: '{}',
  correoConfigurado: true, logoUrl: 'https://example.invalid/logo-' + empresaId,
  plantillasCorreo: [{ tipoPlantilla: 'FACTURA', asunto: 'Asunto ' + empresaId, cuerpo: 'Texto ' + empresaId, activa: true }]
});
const ok = (empresaId: number, version = 3): ApiResponse<ConfigEmpresaTenant> => ({
  success: true, data: data(empresaId, version), message: '', errors: []
});
const rejected = (empresaId: number): ApiResponse<ConfigEmpresaTenant> => ({
  ...ok(empresaId), success: false, message: 'Rechazado'
});

describe('QA lote 30: identidad de configuración y plantillas', () => {
  const contextoVerificado = signal<TenantContextoVerificado | null>(null);
  const empresaIdVerificada = computed(() => contextoVerificado()?.empresaId ?? null);
  const grants = signal<string[]>([]);
  const api = {
    getTenant: vi.fn(), updateTenant: vi.fn(), updateTenantLogo: vi.fn(),
    restaurarTenantLogo: vi.fn(), upsertTenantPlantilla: vi.fn(), desactivarTenantPlantilla: vi.fn()
  };
  const snack = { open: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    contextoVerificado.set(ctx(1));
    grants.set(['Ver', 'Editar']);
    api.getTenant.mockImplementation((id: number) => of(ok(id)));
    api.updateTenant.mockReturnValue(of(ok(1, 4)));
    api.upsertTenantPlantilla.mockReturnValue(of(ok(1, 4)));
    api.desactivarTenantPlantilla.mockReturnValue(of(ok(1, 4)));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: TenantContextService, useValue: { contextoVerificado, empresaIdVerificada } },
      { provide: PermisosRuntimeService, useValue: { puede: (_: string, accion: string) => grants().includes(accion) } },
      { provide: EmpresaConfiguracionService, useValue: api },
      { provide: MatSnackBar, useValue: snack }
    ] });
  });

  function config(): EmpresaConfiguracionTenantCardComponent {
    const c = TestBed.runInInjectionContext(() => new EmpresaConfiguracionTenantCardComponent());
    c.ngOnInit(); TestBed.tick(); return c;
  }

  function plantillas(): EmpresaConfiguracionPlantillasTenantCardComponent {
    const c = TestBed.runInInjectionContext(() => new EmpresaConfiguracionPlantillasTenantCardComponent());
    c.ngOnInit(); TestBed.tick(); return c;
  }

  it('carga configuración y versión verificadas y envía la escritura al tenant correcto', () => {
    const c = config();
    expect(c.contextoCargado()).toBe(true);
    expect(c.form.controls.nombre.value).toBe('Empresa 1');
    c.form.controls.nombre.setValue('Edición');
    c.guardar();
    expect(api.updateTenant).toHaveBeenCalledWith(1, expect.objectContaining({ nombre: 'Edición', version: 3 }));
    expect(snack.open).toHaveBeenCalledTimes(1);
  });

  it('bloquea una segunda escritura mientras está pendiente la primera', () => {
    const pending = new Subject<ApiResponse<ConfigEmpresaTenant>>();
    api.updateTenant.mockReturnValueOnce(pending);
    const c = config();
    c.guardar(); c.guardar(); c.eliminarLogo();
    expect(api.updateTenant).toHaveBeenCalledTimes(1);
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
    pending.next(ok(1, 4)); pending.complete();
    expect(c.saving()).toBe(false);
  });

  it('rechaza un sobre fallido aunque traiga datos de la empresa', () => {
    api.getTenant.mockReturnValueOnce(of(rejected(1)));
    const c = config();
    expect(c.contextoCargado()).toBe(false);
    expect(c.error()).toBe('Rechazado');
    c.guardar(); expect(api.updateTenant).not.toHaveBeenCalled();
  });

  it('no habilita una lectura sin respuesta y permite recuperar', () => {
    api.getTenant.mockReturnValueOnce(EMPTY);
    const c = config();
    expect(c.loading()).toBe(false);
    expect(c.contextoCargado()).toBe(false);
    expect(c.error()).toBeTruthy();
    c.cargar(); expect(c.contextoCargado()).toBe(true);
  });

  it('ignora una lectura tardía de otra identidad con el mismo ID empresarial', () => {
    const old = new Subject<ApiResponse<ConfigEmpresaTenant>>();
    api.getTenant.mockReturnValueOnce(old);
    const c = config();
    contextoVerificado.set({ ...ctx(1), usuarioId: 8 });
    TestBed.tick();
    old.next(ok(1, 99)); old.complete();
    c.guardar();
    expect(api.getTenant).toHaveBeenCalledTimes(2);
    expect(api.updateTenant).toHaveBeenCalledWith(1, expect.objectContaining({ version: 3 }));
  });

  it('no anuncia éxito por una mutación que devuelve otra empresa y exige recarga', () => {
    api.updateTenant.mockReturnValueOnce(of(ok(2, 4)));
    const c = config();
    c.guardar(); c.guardar(); c.eliminarLogo();
    expect(c.conflict()).toBe(true);
    expect(c.form.controls.nombre.value).toBe('Empresa 1');
    expect(snack.open).not.toHaveBeenCalled();
    expect(api.updateTenant).toHaveBeenCalledTimes(1);
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
  });

  it('bloquea escritura al revocar permisos sin depender de la vista', () => {
    const c = config();
    grants.set(['Ver']);
    c.guardar(); c.eliminarLogo();
    expect(api.updateTenant).not.toHaveBeenCalled();
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
    TestBed.tick();
    expect(c.form.disabled).toBe(true);
  });

  it('vacía plantillas y borradores anteriores ante cambio de empresa y error HTTP', () => {
    const c = plantillas();
    c.editar(c.plantillas()[0]);
    expect(c.form.controls.asunto.value).toBe('Asunto 1');
    api.getTenant.mockReturnValueOnce(throwError(() => ({ status: 503 })));
    contextoVerificado.set(ctx(2)); TestBed.tick();
    expect(c.contextoCargado()).toBe(false);
    expect(c.plantillas()).toEqual([]);
    expect(c.form.controls.asunto.value).toBe('');
    expect(c.tipoEditando()).toBeNull();
    c.guardar(); expect(api.upsertTenantPlantilla).not.toHaveBeenCalled();
  });

  it('rechaza plantillas de otra empresa aun cuando el sobre sea exitoso', () => {
    api.getTenant.mockReturnValueOnce(of(ok(2)));
    const c = plantillas();
    expect(c.contextoCargado()).toBe(false);
    expect(c.plantillas()).toEqual([]);
    expect(c.error()).toBeTruthy();
  });

  it('conserva el bloqueo de conflicto al seleccionar una plantilla o intentar otra escritura', () => {
    const c = plantillas();
    c.editar(c.plantillas()[0]);
    api.upsertTenantPlantilla.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    c.guardar(); c.nueva(); c.editar(c.plantillas()[0]); c.desactivar();
    expect(c.conflict()).toBe(true);
    expect(api.desactivarTenantPlantilla).not.toHaveBeenCalled();
    expect(snack.open).not.toHaveBeenCalled();
    c.cargar();
    expect(c.conflict()).toBe(false);
  });

  it('ignora una respuesta de mutación del tenant anterior, incluida una selección posterior de ese ID', () => {
    const c = plantillas();
    const pending = new Subject<ApiResponse<ConfigEmpresaTenant>>();
    api.upsertTenantPlantilla.mockReturnValueOnce(pending);
    c.editar(c.plantillas()[0]); c.guardar();
    contextoVerificado.set(ctx(2)); TestBed.tick();
    contextoVerificado.set(ctx(1)); TestBed.tick();
    pending.next(ok(1, 99)); pending.complete();
    expect(snack.open).not.toHaveBeenCalled();
    c.editar(c.plantillas()[0]); c.guardar();
    expect(api.upsertTenantPlantilla).toHaveBeenLastCalledWith(1, 'FACTURA', expect.objectContaining({ version: 3 }));
  });

  it('no consulta ni escribe sin autorización de lectura', () => {
    grants.set([]);
    const c = plantillas();
    c.guardar(); c.desactivar();
    expect(c.contextoCargado()).toBe(false);
    expect(api.getTenant).not.toHaveBeenCalled();
    expect(api.upsertTenantPlantilla).not.toHaveBeenCalled();
    expect(api.desactivarTenantPlantilla).not.toHaveBeenCalled();
  });
});
