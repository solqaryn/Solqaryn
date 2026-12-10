import type { DestroyRef } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import { DetalleProveedorConsulta, idDetalleProveedor, aplicarTransicionProveedor, finalizarSinRespuestaProveedor, importeProveedor, fechaProveedor, lineasProveedor } from './detalle-proveedor-consulta';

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

describe('Transiciones documentales de proveedor', () => {
  interface Documento { id: number; estado: number | string; }
  function documento() {
    const destroyRef = { onDestroy: () => () => {} } as unknown as DestroyRef;
    const respuestas = new Subject<ApiResponse<Documento>>();
    const consulta = new DetalleProveedorConsulta(destroyRef, () => respuestas, d => typeof d.estado === 'number' || typeof d.estado === 'string',
      { invalido: 'Inválido', noDisponible: 'No disponible', error: 'Error' });
    const cargar = () => { consulta.cargar('1'); respuestas.next({ success: true, data: { id: 1, estado: 'Borrador' }, message: '', errors: [] }); };
    const respuesta = (estado: number | string): ApiResponse<Documento> => ({ success: true, data: { id: 1, estado }, message: '', errors: [] });
    cargar();
    return { consulta, cargar, respuesta };
  }

  it('no declara éxito con estado anterior ni con transición distinta', () => {
    for (const estado of [1, 'Borrador', 3, 'Anulada']) {
      const { consulta, respuesta } = documento();
      const v = consulta.iniciarAccion()!;
      expect(aplicarTransicionProveedor(consulta, v, respuesta(estado), 'Registrada', true)).toBe(false);
      consulta.terminarAccion(v);
      expect(consulta.registro()).toBeNull();
      expect(consulta.error()).toContain('No fue posible verificar el resultado');
      expect(consulta.iniciarAccion()).toBeNull();
    }
  });

  it('acepta el estado esperado y su código equivalente en registro, confirmación y anulación', () => {
    for (const [esperado, estado] of [['Registrada', 2], ['Confirmada', 'Confirmada'], ['Anulada', 3]] as const) {
      const { consulta, respuesta } = documento();
      const v = consulta.iniciarAccion()!;
      expect(aplicarTransicionProveedor(consulta, v, respuesta(estado), esperado, true)).toBe(true);
      consulta.terminarAccion(v);
      finalizarSinRespuestaProveedor(consulta, v);
      expect(consulta.registro()?.estado).toBe(estado);
      expect(consulta.error()).toBe('');
    }
  });

  it('descarta permiso revocado y una acción que termina sin respuesta', () => {
    const { consulta, cargar, respuesta } = documento();
    let v = consulta.iniciarAccion()!;
    expect(aplicarTransicionProveedor(consulta, v, respuesta(2), 'Registrada', false)).toBe(false);
    consulta.terminarAccion(v);
    expect(consulta.registro()).toBeNull();
    cargar();
    v = consulta.iniciarAccion()!;
    finalizarSinRespuestaProveedor(consulta, v);
    expect(consulta.ocupado()).toBe(false);
    expect(consulta.registro()).toBeNull();
    expect(consulta.error()).toContain('No fue posible verificar el resultado');
  });

  it('rechaza importes, fechas y líneas inválidas o duplicadas', () => {
    for (const n of [-1, Number.NaN, Infinity, '12', null]) expect(importeProveedor(n)).toBe(false);
    expect(importeProveedor(0)).toBe(true);
    expect(fechaProveedor('2026-12-10T00:00:00Z')).toBe(true);
    expect(fechaProveedor('sin fecha')).toBe(false);
    expect(lineasProveedor([{id:1},{id:1}], () => true)).toBe(false);
    expect(lineasProveedor([{id:0}], () => true)).toBe(false);
    expect(lineasProveedor([{id:1}], () => false)).toBe(false);
    expect(lineasProveedor([{id:1},{id:2}], () => true)).toBe(true);
  });
});
