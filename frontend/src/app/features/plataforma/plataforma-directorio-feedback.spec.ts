import { describe, expect, it } from 'vitest';
import { feedbackDirectorio } from './plataforma-directorio-feedback';

describe('C02-03.M04.02 directorio: estados HTTP (unidad de presentacion)', () => {
  it.each([401, 403])('distingue denegacion %s de vacio o indisponibilidad', status => {
    expect(feedbackDirectorio(status)).toEqual({
      sinPermiso: true,
      mensaje: 'No tienes permiso de plataforma vigente. No se muestran datos de empresas.'
    });
  });
  it.each([
    [404, 'El directorio no está disponible en este momento. Reintenta la consulta.'],
    [429, 'Se alcanzó el límite de consultas. Espera un momento antes de reintentar.'],
    [500, 'El servicio del directorio no está disponible temporalmente. Reintenta más tarde.'],
    [503, 'El servicio del directorio no está disponible temporalmente. Reintenta más tarde.']
  ] as const)('presenta recuperacion para HTTP %s sin convertirlo en permiso', (status, mensaje) => {
    expect(feedbackDirectorio(status)).toEqual({ sinPermiso: false, mensaje });
  });
  it.each([0, null, 400, 409])('mantiene fallo generico seguro para %s', status => {
    expect(feedbackDirectorio(status)).toEqual({
      sinPermiso: false,
      mensaje: 'No se pudo consultar el directorio global. No se mostrará información de empresas sin autorización verificada.'
    });
  });
});
