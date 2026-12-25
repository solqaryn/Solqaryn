import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ThemeApplierService } from '../../services/theme-applier.service';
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
  const alerts = { confirmar: vi.fn(), notificar: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    contextoVerificado.set(ctx(1));
    grants.set(['Ver', 'Editar']);
    alerts.confirmar.mockResolvedValue(true); alerts.notificar.mockResolvedValue(undefined);
    api.getTenant.mockImplementation((id: number) => of(ok(id)));
    api.updateTenant.mockReturnValue(of(ok(1, 4)));
    api.upsertTenantPlantilla.mockReturnValue(of(ok(1, 4)));
    api.desactivarTenantPlantilla.mockReturnValue(of(ok(1, 4)));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: TenantContextService, useValue: { contextoVerificado, empresaIdVerificada } },
      { provide: PermisosRuntimeService, useValue: { puede: (_: string, accion: string) => grants().includes(accion) } },
      { provide: EmpresaConfiguracionService, useValue: api },
      { provide: MatSnackBar, useValue: snack },
      { provide: ThemeApplierService, useValue: { aplicarTemaGuardado: vi.fn() } },
      { provide: AppAlertService, useValue: alerts }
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

  it('carga configuración y versión verificadas y envía la escritura al tenant correcto', async () => {
    const c = config();
    expect(c.contextoCargado()).toBe(true);
    expect(c.form.controls.nombre.value).toBe('Empresa 1');
    c.form.controls.nombre.setValue('Edición');
    await c.guardar('datos');
    expect(api.updateTenant).toHaveBeenCalledWith(1, expect.objectContaining({ nombre: 'Edición', version: 3 }));
    expect(alerts.notificar).toHaveBeenCalledTimes(1);
  });

  it('bloquea una segunda escritura mientras está pendiente la primera', async () => {
    const pending = new Subject<ApiResponse<ConfigEmpresaTenant>>();
    api.updateTenant.mockReturnValueOnce(pending);
    const c = config();
    c.form.controls.nombre.setValue('Cambio real');
    const escritura = c.guardar('datos'); c.guardar('datos'); c.eliminarLogo();
    expect(api.updateTenant).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(api.updateTenant).toHaveBeenCalledTimes(1);
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
    pending.next(ok(1, 4)); pending.complete(); await escritura;
    expect(c.saving()).toBe(false);
  });

  it('no construye escrituras ni pierde el borrador o logo al rechazar las tres acciones', async () => {
    const c = config();
    c.form.controls.nombre.setValue('Borrador');
    alerts.confirmar.mockResolvedValue(false);
    const logo = c.logoUrl();
    const event = { target: { files: [new File(['imagen'], 'logo.png', { type: 'image/png' })], value: 'logo.png' } } as unknown as Event;
    for (const accion of [() => c.guardar('datos'), () => c.subirLogo(event), () => c.eliminarLogo()]) {
      await accion();
    }
    expect(alerts.confirmar).toHaveBeenCalledTimes(3);
    expect(api.updateTenant).not.toHaveBeenCalled();
    expect(api.updateTenantLogo).not.toHaveBeenCalled();
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
    expect(c.form.controls.nombre.value).toBe('Borrador');
    expect(c.logoUrl()).toBe(logo);
  });

  it('solo construye la carga y eliminación de logo después de aceptación explícita', async () => {
    const c = config();
    api.updateTenantLogo.mockReturnValue(of(ok(1, 4)));
    api.restaurarTenantLogo.mockReturnValue(of(ok(1, 5)));
    const file = new File(['imagen'], 'logo.png', { type: 'image/png' });
    const event = { target: { files: [file], value: 'logo.png' } } as unknown as Event;
    let aceptar!: (value: boolean) => void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
    const carga = c.subirLogo(event);
    expect(api.updateTenantLogo).not.toHaveBeenCalled();
    aceptar(true);
    await carga;
    expect(api.updateTenantLogo).toHaveBeenCalledExactlyOnceWith(1, file);
    await c.eliminarLogo();
    expect(api.restaurarTenantLogo).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('rechaza aceptar después de cambiar empresa, permisos o borrador', async () => {
    const c = config();
    for (const cambiar of [
      () => c.form.controls.nombre.setValue('Otro borrador'),
      () => grants.set(['Ver']),
      () => contextoVerificado.set(ctx(2))
    ]) {
      let aceptar!: (value: boolean) => void;
      alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
      c.form.controls.nombre.setValue('Cambio real');
      const guardar = c.guardar('datos');
      cambiar();
      aceptar(true);
      await guardar;
      grants.set(['Ver', 'Editar']); TestBed.tick();
    }
    expect(alerts.confirmar).toHaveBeenCalledTimes(3);
    expect(api.updateTenant).not.toHaveBeenCalled();
  });

  it('rechaza un sobre fallido aunque traiga datos de la empresa', () => {
    api.getTenant.mockReturnValueOnce(of(rejected(1)));
    const c = config();
    expect(c.contextoCargado()).toBe(false);
    expect(c.error()).toBe('Rechazado');
    c.guardar('datos'); expect(api.updateTenant).not.toHaveBeenCalled();
  });

  it('no habilita una lectura sin respuesta y permite recuperar', () => {
    api.getTenant.mockReturnValueOnce(EMPTY);
    const c = config();
    expect(c.loading()).toBe(false);
    expect(c.contextoCargado()).toBe(false);
    expect(c.error()).toBeTruthy();
    c.cargar(); expect(c.contextoCargado()).toBe(true);
  });

  it('ignora una lectura tardía de otra identidad con el mismo ID empresarial', async () => {
    const old = new Subject<ApiResponse<ConfigEmpresaTenant>>();
    api.getTenant.mockReturnValueOnce(old);
    const c = config();
    contextoVerificado.set({ ...ctx(1), usuarioId: 8 });
    TestBed.tick();
    old.next(ok(1, 99)); old.complete();
    c.form.controls.nombre.setValue('Cambio real');
    await c.guardar('datos');
    expect(api.getTenant).toHaveBeenCalledTimes(2);
    expect(api.updateTenant).toHaveBeenCalledWith(1, expect.objectContaining({ version: 3 }));
  });

  it('no anuncia éxito por una mutación que devuelve otra empresa y exige recarga', async () => {
    api.updateTenant.mockReturnValueOnce(of(ok(2, 4)));
    const c = config();
    api.getTenant.mockReturnValueOnce(EMPTY);
    c.form.controls.nombre.setValue('Cambio real');c.form.controls.tikTok.setValue('https://www.tiktok.com/@pendiente');
    await c.guardar('datos'); await c.guardar('datos'); await c.eliminarLogo();
    expect(c.conflict()).toBe(true);
    expect(c.form.controls.nombre.value).toBe('Cambio real');
    expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({tipo:'warning'}));
    expect(api.updateTenant).toHaveBeenCalledTimes(1);
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
    api.getTenant.mockReturnValueOnce(of(ok(1,5)));await c.recargarConflicto();
    expect(c.conflict()).toBe(false);expect(c.form.controls.nombre.value).toBe('Empresa 1');
    expect(c.form.controls.tikTok.value).toBe('https://www.tiktok.com/@pendiente');
    expect(api.updateTenant).toHaveBeenCalledTimes(1);
  });

  it('bloquea escritura al revocar permisos sin depender de la vista', () => {
    const c = config();
    grants.set(['Ver']);
    c.guardar('datos'); c.eliminarLogo();
    expect(api.updateTenant).not.toHaveBeenCalled();
    expect(api.restaurarTenantLogo).not.toHaveBeenCalled();
    TestBed.tick();
    expect(c.form.disabled).toBe(true);
  });

  it('preserva redes pendientes al guardar datos y descarta solo la tarjeta elegida',async()=>{
    const c=config();
    c.form.controls.nombre.setValue('Empresa modificada');
    c.form.controls.tikTok.setValue('https://www.tiktok.com/@empresa');
    api.updateTenant.mockReturnValueOnce(of({...ok(1,4),data:{...data(1,4),nombre:'Empresa modificada'}}));
    await c.guardar('datos');
    expect(api.updateTenant).toHaveBeenCalledWith(1,expect.objectContaining({seccion:'datos',nombre:'Empresa modificada',version:3}));
    expect(c.form.controls.tikTok.value).toBe('https://www.tiktok.com/@empresa');
    expect(c.seccionModificada('redes')).toBe(true);
    await c.cancelarSeccion('redes');
    expect(c.form.controls.tikTok.value).toBe('');
    expect(api.updateTenant).toHaveBeenCalledTimes(1);
  });

  it('vacía plantillas y borradores anteriores ante cambio de empresa y error HTTP', async () => {
    const c = plantillas();
    await c.editar(c.plantillas()[0]);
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

  it('conserva el bloqueo de conflicto al seleccionar una plantilla o intentar otra escritura', async () => {
    const c = plantillas();
    await c.editar(c.plantillas()[0]);
    api.upsertTenantPlantilla.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    await c.guardar(); await c.nueva(); await c.editar(c.plantillas()[0]); await c.desactivar();
    expect(c.conflict()).toBe(true);
    expect(api.desactivarTenantPlantilla).not.toHaveBeenCalled();
    expect(snack.open).not.toHaveBeenCalled();
    c.cargar();
    expect(c.conflict()).toBe(false);
  });

  it('ignora una respuesta de mutación del tenant anterior, incluida una selección posterior de ese ID', async () => {
    const c = plantillas();
    const pending = new Subject<ApiResponse<ConfigEmpresaTenant>>();
    api.upsertTenantPlantilla.mockReturnValueOnce(pending);
    await c.editar(c.plantillas()[0]); const escritura = c.guardar(); await Promise.resolve();
    contextoVerificado.set(ctx(2)); TestBed.tick();
    contextoVerificado.set(ctx(1)); TestBed.tick();
    pending.next(ok(1, 99)); pending.complete(); await escritura;
    expect(snack.open).not.toHaveBeenCalled();
    await c.editar(c.plantillas()[0]); await c.guardar();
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
  it('plantillas: rechazar alta, edición, guardado, descarte o desactivación no escribe ni borra el borrador', async () => {
    const c = plantillas();
    await c.editar(c.plantillas()[0]);
    c.form.controls.asunto.setValue('Borrador');
    alerts.confirmar.mockResolvedValue(false);
    await c.nueva(); await c.editar(c.plantillas()[0]); await c.guardar(); await c.cancelar(); await c.desactivar();
    expect(api.upsertTenantPlantilla).not.toHaveBeenCalled();
    expect(api.desactivarTenantPlantilla).not.toHaveBeenCalled();
    expect(c.form.controls.asunto.value).toBe('Borrador');
    alerts.confirmar.mockResolvedValue(true);
    await c.desactivar();
    expect(api.desactivarTenantPlantilla).toHaveBeenCalledExactlyOnceWith(1, 'FACTURA', 3);
  });

});
