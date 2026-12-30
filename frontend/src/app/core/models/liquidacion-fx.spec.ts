import { coincideReciboFx, validarReciboFx, confirmarVistaFx, importeFxExacto, validarVistaFx, VistaLiquidacionFx } from './liquidacion-fx';
describe('contrato FX dirigido de interfaz',()=>{
  const vista=():VistaLiquidacionFx=>({tasaId:1,revision:3,origenEspecificacionId:10,codigoOrigen:'HNL',
    destinoEspecificacionId:20,codigoDestino:'USD',importeOrigen:'100',importeDestino:'4',importeBase:'100',
    tasa:'0.04',fuenteId:2,venceUtc:new Date(Date.now()+60000).toISOString()});
  it('mantiene decimal exacto y rechaza overflows, cero y fracciones no acreditadas',()=>{
    expect(importeFxExacto(100.01)).toBe('100.01');
    expect(importeFxExacto(100)).toBe('100');
    for(const n of [0,-1,Infinity,NaN,0.001,Number.MAX_SAFE_INTEGER])expect(importeFxExacto(n)).toBeNull();
  });
  it('no acepta dirección, importe, vigencia o identidad alterada',()=>{
    const v=vista();expect(validarVistaFx(v,'HNL','USD','100.00')).toBe(true);
    for(const x of [{...v,codigoDestino:'GTQ'},{...v,importeOrigen:'101'},{...v,importeDestino:'4e0'},{...v,tasaId:0},{...v,venceUtc:'2020-01-01T00:00:00Z'}])
      expect(validarVistaFx(x,'HNL','USD','100')).toBe(false);
    expect(confirmarVistaFx(v)).toEqual({tasaId:1,revision:3,importeDestinoEsperado:'4'});
  });
  it('el recibo histórico acredita el pago individual, moneda, tasa y monto nativo exactos',()=>{
    const r={pagoId:8,tasaId:1,revision:3,fuenteId:2,codigoOrigen:'HNL',codigoDestino:'USD',importeBase:'100',importeNativo:'4',tasa:'0.04',fechaOperacionUtc:'2026-12-29T00:00:00Z'};
    expect(validarReciboFx(r,8,'HNL')).toBe(true);
    expect(coincideReciboFx(r,8,'HNL',{tasaId:1,revision:3,importeDestinoEsperado:'4.00'},'USD')).toBe(true);
    expect(coincideReciboFx(r,9,'HNL',{tasaId:1,revision:3,importeDestinoEsperado:'4'},'USD')).toBe(false);
    expect(coincideReciboFx(r,8,'HNL',{tasaId:1,revision:4,importeDestinoEsperado:'4'},'USD')).toBe(false);
    expect(coincideReciboFx(r,8,'HNL',{tasaId:1,revision:3,importeDestinoEsperado:'4'},'GTQ')).toBe(false);
    expect(validarReciboFx({...r,importeNativo:'4e0'},8,'HNL')).toBe(false);
  });
});
