import { describe, expect, it } from 'vitest';
import { decimalFxValido } from './decimal-fx';

describe('decimal FX sin conversión implícita',()=>{
  it('conserva todas las cifras admitidas por DECIMAL(20,10)',()=>{
    const tasa='9999999999.1234567891';
    expect(decimalFxValido(tasa,10,10)).toBe(true);
  });
  it('rechaza cero, exponentes, agrupaciones, exceso y signos',()=>{
    for(const tasa of ['0.0','1e3','1,25',' 1','1.','.5','-1','12345678901','1.00000000001']){
      expect(decimalFxValido(tasa,10,10)).toBe(false);
    }
  });
  it('respeta la precisión de origen y no modifica el texto',()=>{
    expect(decimalFxValido('15',16,0)).toBe(true);
    expect(decimalFxValido('15.0',16,0)).toBe(false);
    expect(decimalFxValido('9999999999999999.99',16,2)).toBe(true);
  });
});
