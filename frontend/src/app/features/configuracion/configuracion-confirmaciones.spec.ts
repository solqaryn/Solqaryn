import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { ConfiguracionComponent } from './configuracion.component';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';
import { TemaVisualService } from '../../services/tema-visual.service';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { EmpresaConfiguracion } from '../../core/models/empresa-configuracion.model';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';
import { ApiResponse } from '../../core/models/api-response.model';

const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
const datos: EmpresaConfiguracion = {
  id: 1, nombreComercial: 'Plataforma QA', eslogan: '', nombreVisibleSistema: 'QA',
  descripcionSistema: '', mensajeLogin: '', copyright: 'QA', mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true, encabezadoActivo: true, piePaginaActivo: true,
  moneda: 'HNL', zonaHoraria: 'America/Tegucigalpa', formatoFecha: 'dd/MM/yyyy'
};
const tema = Object.fromEntries(CAMPOS_TEMA.map(c => [c.clave, '#123456'])) as unknown as TemaVisual;

describe('UX-03 confirmaciones de configuración global', () => {
  let c: ConfiguracionComponent;
  const generacion = signal(0), autenticada = signal(true);
  const empresa = { capacidadesPlataforma: vi.fn(), get: vi.fn(), update: vi.fn(), updateLogo: vi.fn(), restaurarLogo: vi.fn() };
  const colores = { get: vi.fn(), update: vi.fn(), restaurar: vi.fn() };
  const temaApplier = { previsualizarEn: vi.fn(), aplicarTemaGuardado: vi.fn() };
  const identidad = { refrescarDespuesDeGuardar: vi.fn() };
  const alerts = { confirmar: vi.fn() };
  const snack = { open: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    generacion.set(0); autenticada.set(true);
    empresa.capacidadesPlataforma.mockReturnValue(of(ok({ ver: true, editar: true, crear: false, activar: false, desactivar: false })));
    empresa.get.mockReturnValue(of(ok(datos))); colores.get.mockReturnValue(of(ok(tema)));
    empresa.update.mockReturnValue(of(ok(datos))); empresa.updateLogo.mockReturnValue(of(ok(datos)));
    empresa.restaurarLogo.mockReturnValue(of(ok(datos)));
    colores.update.mockReturnValue(of(ok(tema))); colores.restaurar.mockReturnValue(of(ok(tema)));
    alerts.confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({providers: [
      {provide: AuthService, useValue: { generacionSesion: generacion, isAuthenticated: autenticada }},
      {provide: TenantContextService, useValue: { empresaIdVerificada: () => 1 }}
    ]});
    c = TestBed.runInInjectionContext(() => new ConfiguracionComponent(
      empresa as unknown as EmpresaConfiguracionService, colores as unknown as TemaVisualService,
      temaApplier as unknown as ThemeApplierService, identidad as unknown as EmpresaIdentidadService,
      alerts as unknown as AppAlertService, snack as unknown as MatSnackBar));
    c.ngOnInit(); TestBed.tick();
  });

  it('rechaza guardar, restaurar, descartar y cargar logo sin construir peticiones', async () => {
    c.form.controls.nombreComercial.setValue('Borrador QA');
    c.tema.colorPrimario = '#234567';
    c.seleccionarLogo({target: {files: [new File(['foto'], 'logo.png', {type: 'image/png'})]}} as unknown as Event);
    const preview = c.logoPreview();
    alerts.confirmar.mockResolvedValue(false);
    await c.guardar(); await c.subirLogo(); await c.restaurarLogo();
    await c.guardarTema(); await c.restaurarTema(); await c.cancelarTema();
    expect(alerts.confirmar).toHaveBeenCalledTimes(6);
    for (const api of [empresa.update, empresa.updateLogo, empresa.restaurarLogo, colores.update, colores.restaurar]) expect(api).not.toHaveBeenCalled();
    expect(c.form.controls.nombreComercial.value).toBe('Borrador QA');
    expect(c.tema.colorPrimario).toBe('#234567');
    expect(c.logoPreview()).toBe(preview);
  });

  it('no permite dos solicitudes, espera aceptación y conserva el contexto de plataforma', async () => {
    const pending = new Subject<ApiResponse<EmpresaConfiguracion>>();
    empresa.update.mockReturnValueOnce(pending);
    let aceptar!: (v: boolean) => void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
    const guardar = c.guardar();
    await c.guardarTema();
    expect(empresa.update).not.toHaveBeenCalled();
    expect(colores.update).not.toHaveBeenCalled();
    aceptar(true); await Promise.resolve();
    expect(empresa.update).toHaveBeenCalledTimes(1);
    expect(c.confirmando()).toBe(true);
    pending.next(ok(datos)); pending.complete();
    await guardar;
    expect(identidad.refrescarDespuesDeGuardar).toHaveBeenCalledTimes(1);
    expect(c.confirmando()).toBe(false);
  });

  it('si cambia la sesión o el borrador antes de aceptar no envía ninguna escritura', async () => {
    for (const cambiar of [() => c.form.controls.nombreComercial.setValue('Otro'), () => generacion.set(1)]) {
      let aceptar!: (v: boolean) => void;
      alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
      const guardar = c.guardar();
      cambiar(); aceptar(true); await guardar;
    }
    expect(empresa.update).not.toHaveBeenCalled();
  });

  it('ante un resultado incierto bloquea otra mutación hasta recargar', async () => {
    empresa.update.mockReturnValueOnce(throwError(() => ({status: 503})));
    await c.guardar();
    expect(c.requiereRecarga()).toBe(true);
    expect(c.errorMessage()).toContain('Recarga');
    await c.guardar(); await c.restaurarLogo(); await c.guardarTema();
    expect(empresa.update).toHaveBeenCalledTimes(1);
    expect(empresa.restaurarLogo).not.toHaveBeenCalled();
    expect(colores.update).not.toHaveBeenCalled();
  });

  it('aceptar descarte del tema es solo local y no llama al servidor', async () => {
    c.tema.colorPrimario = '#234567';
    await c.cancelarTema();
    expect(c.tema.colorPrimario).toBe(tema.colorPrimario);
    expect(colores.update).not.toHaveBeenCalled();
    expect(colores.restaurar).not.toHaveBeenCalled();
  });
});
