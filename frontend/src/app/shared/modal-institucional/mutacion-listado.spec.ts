import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ejecutarMutacionListado, estadoRegistroConfirmado, eliminacionRegistroConfirmada } from './mutacion-listado';

describe('QA-UI-01: mutaciones seguras de listados administrativos', () => {
  const actual = { empresaId: 1 } as TenantContextoVerificado;
  const otro = { empresaId: 2 } as TenantContextoVerificado;
  type Registro = { id: number; activo: boolean };
  const ok = (id = 7, activo = false): ApiResponse<Registro> => ({
    success: true, data: { id, activo }, message: '', errors: []
  });

  function escenario() {
    let contexto = actual;
    let permitido = true;
    const ocupado = signal(false);
    const confirmar = vi.fn(async () => true);
    const solicitud = vi.fn((): Observable<ApiResponse<Registro>> => of(ok()));
    const alConfirmar = vi.fn();
    const alFallar = vi.fn();
    const opciones = {
      acciones: {
        contexto: () => contexto,
        vigente: (inicial: TenantContextoVerificado | null) => inicial === contexto && permitido,
        confirmar
      },
      ocupado,
      accion: 'Desactivar' as const,
      confirmacion: { titulo: 'Desactivar', mensaje: 'Registro de prueba' },
      solicitud,
      validar: (datos: Registro) => estadoRegistroConfirmado(datos, 7, 'activo', false),
      alConfirmar, alFallar
    };
    return { opciones, ocupado, confirmar, solicitud, alConfirmar, alFallar,
      cambiarContexto: () => { contexto = otro; }, revocar: () => { permitido = false; } };
  }

  it('confirma exactamente el identificador y estado solicitados', async () => {
    const e = escenario();
    await ejecutarMutacionListado(e.opciones);
    expect(e.solicitud).toHaveBeenCalledTimes(1);
    expect(e.alConfirmar).toHaveBeenCalledTimes(1);
    expect(e.alFallar).not.toHaveBeenCalled();
    expect(e.ocupado()).toBe(false);
  });

  it.each([
    { ...ok(), success: false }, ok(8), ok(7, true),
    { ...ok(), data: null as unknown as Registro }
  ])('rechaza un envelope, identidad o estado inconsistente: %j', async respuesta => {
    const e = escenario();
    e.solicitud.mockReturnValue(of(respuesta));
    await ejecutarMutacionListado(e.opciones);
    expect(e.alConfirmar).not.toHaveBeenCalled();
    expect(e.alFallar).toHaveBeenCalledTimes(1);
    expect(e.ocupado()).toBe(false);
  });

  it('la cancelación y la revocación no originan escrituras', async () => {
    const cancelado = escenario();
    cancelado.confirmar.mockResolvedValue(false);
    await ejecutarMutacionListado(cancelado.opciones);
    expect(cancelado.solicitud).not.toHaveBeenCalled();
    const revocado = escenario();
    revocado.confirmar.mockImplementation(async () => { revocado.revocar(); return true; });
    await ejecutarMutacionListado(revocado.opciones);
    expect(revocado.solicitud).not.toHaveBeenCalled();
    expect(revocado.ocupado()).toBe(false);
  });

  it('conserva un único envío mientras se confirma y mientras responde la API', async () => {
    const e = escenario();
    let resolver!: (valor: boolean) => void;
    e.confirmar.mockImplementation(() => new Promise<boolean>(resolve => { resolver = resolve; }));
    const pendiente = new Subject<ApiResponse<Registro>>();
    e.solicitud.mockReturnValue(pendiente);
    const operacion = ejecutarMutacionListado(e.opciones);
    await ejecutarMutacionListado(e.opciones);
    expect(e.confirmar).toHaveBeenCalledTimes(1);
    resolver(true);
    await Promise.resolve();
    expect(e.solicitud).toHaveBeenCalledTimes(1);
    await ejecutarMutacionListado(e.opciones);
    expect(e.solicitud).toHaveBeenCalledTimes(1);
    pendiente.next(ok());
    await operacion;
    expect(e.alConfirmar).toHaveBeenCalledTimes(1);
    expect(e.ocupado()).toBe(false);
  });

  it('ignora respuestas tardías de otra empresa, sin informar éxito ni aplicar filas', async () => {
    const e = escenario();
    const pendiente = new Subject<ApiResponse<Registro>>();
    e.solicitud.mockReturnValue(pendiente);
    const operacion = ejecutarMutacionListado(e.opciones);
    await Promise.resolve();
    expect(e.solicitud).toHaveBeenCalledTimes(1);
    e.cambiarContexto();
    pendiente.next(ok());
    await operacion;
    expect(e.alConfirmar).not.toHaveBeenCalled();
    expect(e.alFallar).not.toHaveBeenCalled();
    expect(e.ocupado()).toBe(false);
  });

  it('transportes rechazados liberan el bloqueo sin reintentar la escritura', async () => {
    const e = escenario();
    e.solicitud.mockReturnValue(throwError(() => new Error('transporte')));
    await ejecutarMutacionListado(e.opciones);
    expect(e.alFallar).toHaveBeenCalledTimes(1);
    expect(e.solicitud).toHaveBeenCalledTimes(1);
    expect(e.alConfirmar).not.toHaveBeenCalled();
    expect(e.ocupado()).toBe(false);
  });

  it('valida ambos contratos de estado y el cuerpo vacío de la eliminación lógica', () => {
    expect(estadoRegistroConfirmado({ id: 7, activa: true }, 7, 'activa', true)).toBe(true);
    expect(estadoRegistroConfirmado({ id: 7, activo: 'false' }, 7, 'activo', false)).toBe(false);
    expect(eliminacionRegistroConfirmada({})).toBe(true);
    for (const valor of [null, [], true, { id: 7 }]) expect(eliminacionRegistroConfirmada(valor)).toBe(false);
  });
});
