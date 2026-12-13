import { TestBed } from '@angular/core/testing';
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
  const ok = { success: true, data, message: '', errors: [] };

  beforeEach(() => {
    vi.resetAllMocks();
    api.getConfiguracion.mockReturnValue(of(ok));
    api.updateConfiguracion.mockReturnValue(of(ok));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: AutomatizacionService, useValue: api },
      { provide: MatSnackBar, useValue: snack }
    ] });
  });

  function create(edit = false): AutomatizacionConfiguracionCardComponent {
    const c = TestBed.runInInjectionContext(() => new AutomatizacionConfiguracionCardComponent(api as unknown as AutomatizacionService, snack as unknown as MatSnackBar));
    c.edicionAutorizada = edit; c.ngOnInit(); return c;
  }

  it('no concede escritura por defecto, incluso llamando al método directamente', () => {
    const c = create();
    expect(c.form.disabled).toBe(true);
    c.guardar();
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
  });

  it('permite edición explícita de plataforma después de una lectura válida', () => {
    const c = create(true);
    expect(c.form.enabled).toBe(true);
    c.guardar();
    expect(api.updateConfiguracion).toHaveBeenCalledTimes(1);
    expect(snack.open).toHaveBeenCalledTimes(1);
  });

  it('bloquea escritura al revocar la capacidad antes de guardar', () => {
    const c = create(true);
    c.edicionAutorizada = false;
    expect(c.form.disabled).toBe(true);
    c.guardar();
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
  });

  it('rechaza un sobre fallido o una respuesta vacía y permite recargar', () => {
    api.getConfiguracion.mockReturnValueOnce(of({ ...ok, success: false }));
    const c = create(true);
    expect(c.cargada()).toBe(false); c.guardar();
    api.getConfiguracion.mockReturnValueOnce(EMPTY);
    c.cargar();
    expect(c.loading()).toBe(false); c.guardar();
    expect(api.updateConfiguracion).not.toHaveBeenCalled();
    c.cargar();
    expect(c.form.enabled).toBe(true);
  });

  it('evita doble escritura y no anuncia éxito si la capacidad desaparece', () => {
    const pending = new Subject<typeof ok>();
    api.updateConfiguracion.mockReturnValueOnce(pending);
    const c = create(true);
    c.guardar(); c.guardar();
    expect(api.updateConfiguracion).toHaveBeenCalledTimes(1);
    c.edicionAutorizada = false;
    pending.next(ok); pending.complete();
    expect(snack.open).not.toHaveBeenCalled();
    expect(c.form.disabled).toBe(true);
  });
});
