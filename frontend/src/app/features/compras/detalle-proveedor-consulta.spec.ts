import type { DestroyRef } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import { DetalleProveedorConsulta, idDetalleProveedor } from './detalle-proveedor-consulta';

interface Registro { id: number; numero: string; }
const exito = (data: Registro): ApiResponse<Registro> => ({ success: true, data, message: '', errors: [] });

function escenario() {
  let destruir = () => {};
  const destroyRef = { onDestroy: (callback: () => void) => { destruir = callback; return () => {}; } } as DestroyRef;
  const peticiones: { id: number; respuesta: Subject<ApiResponse<Registro>>; cancelada: boolean }[] = [];
  const leer = vi.fn((id: number) => new Observable<ApiResponse<Registro>>(suscriptor => {
    const peticion = { id, respuesta: new Subject<ApiResponse<Registro>>(), cancelada: false };
    peticiones.push(peticion);
    const subscription = peticion.respuesta.subscribe(suscriptor);
    return () => { peticion.cancelada = true; subscription.unsubscribe(); };
  }));
  const consulta = new DetalleProveedorConsulta(destroyRef, leer, d => typeof d.numero === 'string',
    { invalido: 'Inválido', noDisponible: 'No disponible', error: 'Error de consulta' });
  return { consulta, leer, peticiones, destruir: () => destruir() };
}

describe('Consulta de detalle documental de proveedor', () => {
  it('acepta identificadores del contrato int y no consulta parámetros inválidos', () => {
    expect(idDetalleProveedor('2147483647')).toBe(2147483647);
    const { consulta, leer } = escenario();
    for (const id of [null, '', '0', '-1', '1e2', '1.2', '2147483648', 'abc']) {
      consulta.cargar(id);
      expect(consulta.error()).toBe('Inválido');
      expect(consulta.registro()).toBeNull();
      expect(consulta.cargando()).toBe(false);
      expect(consulta.reintentable()).toBe(false);
    }
    expect(leer).not.toHaveBeenCalled();
  });

  it('distingue errores HTTP, envoltorio rechazado, respuesta incompleta e identidad incorrecta y recupera con una nueva consulta', () => {
    const { consulta, peticiones } = escenario();
    consulta.cargar('1');
    expect(consulta.cargando()).toBe(true);
    peticiones[0].respuesta.error({ status: 404 });
    expect(consulta.error()).toBe('No disponible');
    expect(consulta.reintentable()).toBe(true);
    consulta.cargar('1');
    peticiones[1].respuesta.error({ status: 503 });
    expect(consulta.error()).toBe('Error de consulta');
    consulta.cargar('1');
    peticiones[2].respuesta.next({ ...exito({ id: 1, numero: 'A' }), success: false });
    expect(consulta.error()).toBe('Error de consulta');
    consulta.cargar('1');
    peticiones[3].respuesta.next(exito({ id: 1 } as Registro));
    expect(consulta.error()).toBe('Error de consulta');
    consulta.cargar('1');
    peticiones[4].respuesta.next(exito({ id: 2, numero: 'B' }));
    expect(consulta.registro()).toBeNull();
    expect(consulta.error()).toBe('Error de consulta');
    consulta.cargar('1');
    peticiones[5].respuesta.next(exito({ id: 1, numero: 'A' }));
    expect(consulta.registro()).toEqual({ id: 1, numero: 'A' });
    expect(consulta.error()).toBe('');
    expect(consulta.cargando()).toBe(false);
  });

  it('cancela consultas anteriores y no muestra el registro previo al cambiar de parámetro', () => {
    const { consulta, peticiones, destruir } = escenario();
    consulta.cargar('1');
    consulta.cargar('2');
    expect(peticiones[0].cancelada).toBe(true);
    peticiones[0].respuesta.next(exito({ id: 1, numero: 'A' }));
    expect(consulta.registro()).toBeNull();
    expect(consulta.cargando()).toBe(true);
    peticiones[1].respuesta.next(exito({ id: 2, numero: 'B' }));
    expect(consulta.registro()?.id).toBe(2);
    destruir();
    expect(peticiones[1].cancelada).toBe(true);
    consulta.cargar('3');
    expect(peticiones).toHaveLength(2);
  });

  it('bloquea acciones concurrentes y descarta respuestas de una ruta que ya cambió', () => {
    const { consulta, peticiones } = escenario();
    consulta.cargar('1');
    peticiones[0].respuesta.next(exito({ id: 1, numero: 'A' }));
    const version = consulta.iniciarAccion();
    expect(version).not.toBeNull();
    expect(consulta.iniciarAccion()).toBeNull();
    consulta.cargar('2');
    peticiones[1].respuesta.next(exito({ id: 2, numero: 'B' }));
    expect(consulta.aplicarAccion(version!, exito({ id: 1, numero: 'A cambiado' }))).toBe(false);
    consulta.terminarAccion(version!);
    expect(consulta.registro()).toEqual({ id: 2, numero: 'B' });
    const actual = consulta.iniciarAccion()!;
    expect(consulta.aplicarAccion(actual, exito({ id: 1, numero: 'Otro' }))).toBe(false);
    consulta.terminarAccion(actual);
    expect(consulta.registro()).toBeNull();
    expect(consulta.error()).toContain('No fue posible verificar el resultado');
    expect(consulta.iniciarAccion()).toBeNull();
  });
});
