import {describe,it,expect} from "vitest";
import { fiscalCheckoutValido } from './storefront-checkout.rules';
import { monedaPublica } from './moneda-publica';
describe('Moneda pública GEO05',()=>{
  it('respeta símbolo, código y precisión de cada empresa sin heredar otra marca',()=>{
    expect(monedaPublica(1250,{moneda:'JPY',simboloMoneda:'¥',decimalesMoneda:0,locale:'en-US'})).toMatch(/^¥ 1[,.\s]250 JPY$/);
    expect(monedaPublica(1250.5,{moneda:'HNL',simboloMoneda:'L',decimalesMoneda:2,locale:'en-US'})).toMatch(/^L 1[,.\s]250[,.]50 HNL$/);
    expect(monedaPublica(1250,{moneda:'JPY',simboloMoneda:'¥',decimalesMoneda:0})).toBe('¥ 1250 JPY');
  });
  it('no presenta moneda inválida como lempiras',()=>expect(monedaPublica(11,{moneda:'?'})).not.toContain('L'));
});

describe('Snapshot histórico v2',()=>{
 const fiscal={version:2,decimalesMoneda:0,codigoMoneda:'JPY',especificacionMonedaId:8,
  importeProductos:101,subtotal:101,totalDescuento:0,impuestoIncluido:0,impuestoAdicional:15,
  impuestos:[{nombre:'QA',codigo:'T',monto:15,incluidoEnPrecio:false}]};
 it('concilia una moneda sin decimales, pero no acepta fracciones ni otra unidad',()=>{
   expect(fiscalCheckoutValido(fiscal,101,0,116,'JPY')).toBe(true);
   expect(fiscalCheckoutValido(fiscal,101,0.5,116.5,'JPY')).toBe(false);
   expect(fiscalCheckoutValido(fiscal,101,0,116,'USD')).toBe(false);
 });
});
