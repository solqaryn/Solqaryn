import { FormBuilder } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ClienteFormComponent } from './cliente-form.component';
import { CreditoCliente } from './credito-cliente.service';

const politica: CreditoCliente = {
  id: 7, clienteId: 1, moneda: 'HNL', limiteCredito: 100, diasCredito: 30,
  umbralAlertaPorcentaje: 80, bloqueadoAutomaticamente: false, motivoBloqueo: null,
  bloqueadoUtc: null, montoExcepcion: null, excepcionVigenteHastaUtc: null,
  excepcionAutorizadaPor: null, excepcionAutorizadaUtc: null
};
const ok = (data: unknown) => ({ success: true, data, message: '', errors: [] });
const fallo = () => throwError(() => new Error('synthetic GET failure'));

function setup(permitir = true, initial = true) {
  const service = {
    getByCliente: vi.fn(() => initial ? of(ok([politica])) : fallo()),
    crear: vi.fn(() => of(ok(politica))),
    actualizar: vi.fn(() => of(ok(politica))),
    bloquear: vi.fn(() => of(ok(politica))),
    liberarBloqueo: vi.fn(() => of(ok(politica))),
    autorizarExcepcion: vi.fn(() => of(ok(politica))),
    revocarExcepcion: vi.fn(() => of(ok(politica)))
  };
  const args = [
    new FormBuilder(), { getById: () => of(ok({ nombre: 'Cliente sintético' })) },
    { getActivos: () => of(ok([])) }, service, { puede: () => permitir },
    { open: vi.fn() }, { snapshot: { paramMap: { get: () => '1' } } }, {}
  ] as unknown as ConstructorParameters<typeof ClienteFormComponent>;
  const component = new ClienteFormComponent(...args);
  component.ngOnInit();
  const intentar = () => {
    component.guardarCredito();
    component.aplicarBloqueo();
    component.liberarBloqueo();
    component.autorizarExcepcion();
    component.revocarExcepcion();
  };
  const sinMutaciones = () => {
    for (const fn of [service.crear, service.actualizar, service.bloquear,
      service.liberarBloqueo, service.autorizarExcepcion, service.revocarExcepcion]) {
      expect(fn).not.toHaveBeenCalled();
    }
  };
  return { component, service, intentar, sinMutaciones };
}

describe('Crédito del cliente: lectura verificada antes de mutar', () => {
  it('no crea una política cuando el GET inicial falla aunque haya permiso', () => {
    const { component, intentar, sinMutaciones } = setup(true, false);
    expect(component.creditoLecturaValida()).toBe(false);
    expect(component.creditoForm.disabled).toBe(true);
    expect(component.creditoForm.invalid).toBe(false);
    intentar();
    sinMutaciones();
  });

  it('bloquea las acciones al recargar y después de un error con política previa', () => {
    const { component, service, intentar, sinMutaciones } = setup();
    expect(component.creditoLecturaValida()).toBe(true);
    component.bloqueoForm.patchValue({ motivo: 'Sintético' });
    component.excepcionForm.patchValue({ monto: 10, vigenteHastaLocal: '2026-12-31T12:00' });
    const lectura = new Subject<ReturnType<typeof ok>>();
    service.getByCliente.mockReturnValueOnce(lectura);
    component.cargarCredito();
    expect(component.creditoLoading()).toBe(true);
    expect(component.creditoForm.disabled).toBe(true);
    intentar();
    sinMutaciones();
    lectura.error(new Error('synthetic reload failure'));
    expect(component.creditoLoading()).toBe(false);
    expect(component.creditoLecturaValida()).toBe(false);
    expect(component.credito()).toEqual(politica);
    intentar();
    sinMutaciones();
    component.cargarCredito();
    expect(component.creditoLecturaValida()).toBe(true);
    expect(component.creditoForm.valid).toBe(true);
    component.guardarCredito();
    expect(service.actualizar).toHaveBeenCalledOnce();
  });

  it('permite crear después de una lectura vacía exitosa con permiso y valores válidos', () => {
    const { component, service } = setup(true, false);
    service.getByCliente.mockReturnValueOnce(of(ok([])));
    component.cargarCredito();
    component.creditoForm.patchValue({ moneda: 'HNL', limiteCredito: 100, diasCredito: 30 });
    expect(component.creditoLecturaValida()).toBe(true);
    component.guardarCredito();
    expect(service.crear).toHaveBeenCalledOnce();
    expect(service.actualizar).not.toHaveBeenCalled();
  });

  it('una lectura exitosa no concede permisos de escritura', () => {
    const { component, intentar, sinMutaciones } = setup(false);
    expect(component.creditoLecturaValida()).toBe(true);
    expect(component.creditoForm.disabled).toBe(true);
    intentar();
    sinMutaciones();
  });
});

describe('Crédito del cliente: exclusión de mutaciones concurrentes', () => {
  it.each([0, 1, 2, 3, 4])('serializa la acción %i hasta completar la solicitud', (index) => {
    const { component, service, intentar } = setup();
    component.bloqueoForm.patchValue({ motivo: 'Sintético' });
    component.excepcionForm.patchValue({ monto: 10, vigenteHastaLocal: '2026-12-31T12:00' });
    const pending = new Subject<ReturnType<typeof ok>>();
    const calls = [service.actualizar, service.bloquear, service.liberarBloqueo,
      service.autorizarExcepcion, service.revocarExcepcion];
    const start = [() => component.guardarCredito(), () => component.aplicarBloqueo(),
      () => component.liberarBloqueo(), () => component.autorizarExcepcion(),
      () => component.revocarExcepcion()];
    calls[index].mockReturnValueOnce(pending);
    start[index]();
    expect(component.creditoSaving()).toBe(true);
    intentar();
    component.cargarCredito();
    calls.forEach((fn, i) => expect(fn).toHaveBeenCalledTimes(i === index ? 1 : 0));
    expect(service.crear).not.toHaveBeenCalled();
    expect(service.getByCliente).toHaveBeenCalledTimes(1);
    pending.next(ok(politica));
    expect(component.creditoSaving()).toBe(true);
    pending.complete();
    expect(component.creditoSaving()).toBe(false);
    component.cargarCredito();
    expect(service.getByCliente).toHaveBeenCalledTimes(2);
    component.guardarCredito();
    expect(service.actualizar).toHaveBeenCalledTimes(index === 0 ? 2 : 1);
  });

  it('libera la exclusión tras error y permite refrescar antes de reintentar', () => {
    const { component, service } = setup();
    const pending = new Subject<ReturnType<typeof ok>>();
    component.bloqueoForm.patchValue({ motivo: 'Sintético' });
    service.bloquear.mockReturnValueOnce(pending);
    component.aplicarBloqueo();
    expect(component.creditoSaving()).toBe(true);
    pending.error(new Error('synthetic mutation failure'));
    expect(component.creditoSaving()).toBe(false);
    component.cargarCredito();
    expect(service.getByCliente).toHaveBeenCalledTimes(2);
    component.aplicarBloqueo();
    expect(service.bloquear).toHaveBeenCalledTimes(2);
  });
});

describe('Crédito del cliente: reconciliación tras error de mutación', () => {
  it.each([0, 1, 2, 3, 4])('exige GET válido antes de repetir la acción %i o cualquier otra', (index) => {
    const { component, service, intentar } = setup();
    component.bloqueoForm.patchValue({ motivo: 'Sintético' });
    component.excepcionForm.patchValue({ monto: 10, vigenteHastaLocal: '2026-12-31T12:00' });
    const calls = [service.actualizar, service.bloquear, service.liberarBloqueo,
      service.autorizarExcepcion, service.revocarExcepcion];
    const start = [() => component.guardarCredito(), () => component.aplicarBloqueo(),
      () => component.liberarBloqueo(), () => component.autorizarExcepcion(),
      () => component.revocarExcepcion()];
    const pending = new Subject<ReturnType<typeof ok>>();
    calls[index].mockReturnValueOnce(pending);
    start[index]();
    pending.error(new Error('synthetic ambiguous acknowledgement'));
    expect(component.creditoSaving()).toBe(false);
    expect(component.creditoLecturaValida()).toBe(false);
    expect(component.credito()).toEqual(politica);
    expect(component.creditoForm.disabled).toBe(true);
    expect(component.bloqueoForm.disabled).toBe(true);
    expect(component.excepcionForm.disabled).toBe(true);
    intentar();
    service.getByCliente.mockReturnValueOnce(fallo());
    component.cargarCredito();
    intentar();
    calls.forEach((fn, i) => expect(fn).toHaveBeenCalledTimes(i === index ? 1 : 0));
    expect(service.crear).not.toHaveBeenCalled();
    component.cargarCredito();
    expect(component.creditoLecturaValida()).toBe(true);
    expect(component.creditoForm.valid).toBe(true);
    start[index]();
    expect(calls[index]).toHaveBeenCalledTimes(2);
  });

  it('no repite la creación si el GET posterior confirma que ya existe la política', () => {
    const { component, service } = setup(true, false);
    service.getByCliente.mockReturnValueOnce(of(ok([])));
    component.cargarCredito();
    component.creditoForm.patchValue({ moneda: 'HNL', limiteCredito: 100, diasCredito: 30 });
    service.crear.mockReturnValueOnce(fallo());
    component.guardarCredito();
    expect(component.creditoLecturaValida()).toBe(false);
    component.guardarCredito();
    expect(service.crear).toHaveBeenCalledOnce();
    service.getByCliente.mockReturnValueOnce(of(ok([politica])));
    component.cargarCredito();
    expect(component.creditoLecturaValida()).toBe(true);
    component.guardarCredito();
    expect(service.crear).toHaveBeenCalledOnce();
    expect(service.actualizar).toHaveBeenCalledOnce();
  });
});
