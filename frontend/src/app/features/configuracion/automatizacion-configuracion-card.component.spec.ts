import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY, of, Subject } from 'rxjs';
import { AutomatizacionService } from '../../services/automatizacion.service';
import { AutomatizacionConfiguracionCardComponent } from './automatizacion-configuracion-card.component';

describe('QA lote 30: automatización global y autorización de plataforma', () => {
  const data = {
    diasBorradorVentaAlerta: 2, diasBorradorCompraAlerta: 7, diasCargaPendienteAlerta: 1,
    diasMovimientoFinancieroPendienteAlerta: 7, limiteSugerencias: 20, limiteAutocompletado: 10,
    mostrarRecordatoriosDashboard: true, versionReglas: 'M12.1'
  };
  const api = { getConfiguracion: vi.fn(), updateConfiguracion: vi.fn() };
  const snack = { open: vi.fn() };
  const alerts={confirmar:vi.fn(),notificar:vi.fn()};
  const sesion=signal(0);
  const ok = { success: true, data, message: '', errors: [] };

  beforeEach(() => {
    vi.resetAllMocks();
    sesion.set(0);alerts.confirmar.mockResolvedValue(true);alerts.notificar.mockResolvedValue(undefined);
    api.getConfiguracion.mockReturnValue(of(ok));
    api.updateConfiguracion.mockReturnValue(of(ok));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: AutomatizacionService, useValue: api },
      { provide: MatSnackBar, useValue: snack },
      { provide: AppAlertService, useValue: alerts },
      { provide: AuthService, useValue: { generacionSesion:sesion, isAuthenticated:()=>true } }
    ] });
  });

  function create(edit = false): AutomatizacionConfiguracionCardComponent {
    const c = TestBed.runInInjectionContext(() => new AutomatizacionConfiguracionCardComponent(api as unknown as AutomatizacionService, snack as unknown as MatSnackBar));
    c.edicionAutorizada = edit; c.ngOnInit(); return c;
  }

  it('no concede escritura por defecto, incluso llamando al método directamente', () => {
    const c = create();
    expect(c.form.disabled).toBe(true);
    c.guardar('sugerencias');
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
  });

  it('permite edición explícita de plataforma después de una lectura válida', async () => {
    const c = create(true);
    expect(c.form.enabled).toBe(true);
    c.form.controls.limiteSugerencias.setValue(25);
    await c.guardar('sugerencias');
    expect(api.updateConfiguracion).toHaveBeenCalledTimes(1);
    expect(alerts.notificar).toHaveBeenCalledTimes(1);
  });

  it('bloquea escritura al revocar la capacidad antes de guardar', () => {
    const c = create(true);
    c.edicionAutorizada = false;
    expect(c.form.disabled).toBe(true);
    c.guardar('sugerencias');
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
  });

  it('rechaza un sobre fallido o una respuesta vacía y permite recargar', () => {
    api.getConfiguracion.mockReturnValueOnce(of({ ...ok, success: false }));
    const c = create(true);
    expect(c.cargada()).toBe(false); c.guardar('sugerencias');
    api.getConfiguracion.mockReturnValueOnce(EMPTY);
    c.cargar();
    expect(c.loading()).toBe(false); c.guardar('sugerencias');
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
    c.cargar();
    expect(c.form.enabled).toBe(true);
  });

  it('evita doble escritura y no anuncia éxito si la capacidad desaparece', async () => {
    const pending = new Subject<typeof ok>();
    api.updateConfiguracion.mockReturnValueOnce(pending);
    const c = create(true);
    c.form.controls.limiteSugerencias.setValue(25);
    const op=c.guardar('sugerencias'); c.guardar('sugerencias');
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(api.updateConfiguracion).toHaveBeenCalledTimes(1);
    c.edicionAutorizada = false;
    pending.next(ok); pending.complete(); await op;
    expect(alerts.notificar).not.toHaveBeenCalled();
    expect(c.form.disabled).toBe(true);
  });
  it('rechaza sin enviar cambios y conserva el borrador',async()=>{
    const c=create(true);c.form.controls.limiteSugerencias.setValue(25);
    alerts.confirmar.mockResolvedValue(false);await c.guardar('sugerencias');
    expect(api.updateConfiguracion).not.toHaveBeenCalled();expect(c.form.controls.limiteSugerencias.value).toBe(25);
  });
  it('solo guarda sugerencias sin arrastrar un recordatorio no guardado',async()=>{
    const c=create(true);
    c.form.controls.limiteSugerencias.setValue(25);
    c.form.controls.diasBorradorVentaAlerta.setValue(5);
    api.updateConfiguracion.mockReturnValueOnce(of({...ok,data:{...data,limiteSugerencias:25}}));
    await c.guardar('sugerencias');
    expect(api.updateConfiguracion).toHaveBeenCalledWith(expect.objectContaining({seccion:'sugerencias',limiteSugerencias:25,diasBorradorVentaAlerta:2}));
    expect(c.form.controls.diasBorradorVentaAlerta.value).toBe(5);
    expect(c.modificada('recordatorios')).toBe(true);
    await c.cancelar('recordatorios');
    expect(c.form.controls.diasBorradorVentaAlerta.value).toBe(2);
    expect(api.updateConfiguracion).toHaveBeenCalledTimes(1);
  });
  it('rechaza la aceptación tardía si se cambió de sesión',async()=>{
    const c=create(true);let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    c.form.controls.limiteSugerencias.setValue(25);
    const op=c.guardar('sugerencias');sesion.set(1);aceptar(true);await op;
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
  });

});
