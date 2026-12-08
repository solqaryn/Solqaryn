import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { guardadoComercialConfirmado, idsRespuestaValidos, parseIdsAlcance, validarIdsAlcance } from './alcance-comercial';

describe('Alcance comercial seguro', () => {
  it.each([null, undefined, '', '   '])('acepta alcance global explícito: %s', texto => {
    expect(parseIdsAlcance(texto)).toEqual([]);
  });
  it('conserva todos los IDs válidos y elimina duplicados', () => {
    expect(parseIdsAlcance('1, 2, 1, 2147483647')).toEqual([1, 2, 2147483647]);
  });
  it.each(['a', '1,a', '1,,2', ',1', '1,', '0', '-2', '1.5', '1e3', '0x10', '2147483648', '9007199254740993'])('rechaza el alcance completo: %s', texto => {
    expect(parseIdsAlcance(texto)).toBeNull();
    expect(validarIdsAlcance(new FormControl(texto))).toEqual({ idsInvalidos: true });
  });
  it('no confunde respuesta ausente, rechazada o ID distinto con guardado', () => {
    expect(guardadoComercialConfirmado(null, null)).toBe(false);
    expect(guardadoComercialConfirmado({ success: false, data: { id: 2 } }, 2)).toBe(false);
    expect(guardadoComercialConfirmado({ success: true, data: null }, null)).toBe(false);
    expect(guardadoComercialConfirmado({ success: true, data: { id: 3 } }, 2)).toBe(false);
    expect(guardadoComercialConfirmado({ success: true, data: { id: 0 } }, null)).toBe(false);
    expect(guardadoComercialConfirmado({ success: true, data: { id: 2 } }, 2)).toBe(true);
    expect(guardadoComercialConfirmado({ success: true, data: { id: 2 } }, null)).toBe(true);
  });
  it('rechaza alcances incompletos o corruptos de la API', () => {
    expect(idsRespuestaValidos([])).toBe(true);
    expect(idsRespuestaValidos([1, 2])).toBe(true);
    expect(idsRespuestaValidos(undefined)).toBe(false);
    expect(idsRespuestaValidos([1, '2'])).toBe(false);
    expect(idsRespuestaValidos([0])).toBe(false);
  });
});
