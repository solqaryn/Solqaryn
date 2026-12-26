import {describe,it,expect} from 'vitest';
import {fechaRegional,monedaRegional,numeroRegional} from './formato-regional';
describe('GEO08 formato regional con unidad explícita',()=>{
 it('conserva código y precisión, no usa HNL implícito',()=>{
  expect(monedaRegional(1234.5,'HNL','en-US',2)).toBe('1,234.50 HNL');
  expect(monedaRegional(1234.5,'HNL','es-ES',2)).toMatch(/1234,50 HNL|1\.234,50 HNL/);
  expect(monedaRegional(1234,'JPY','en-US',0)).toBe('1,234 JPY');
  expect(monedaRegional(1,null,'en-US')).toBeNull();
  expect(numeroRegional(12.5,null,'1.2-2')).toBe('12.50');
 });
 it('fecha civil no cambia con zona, instante sí, UTC explícito',()=>{
  expect(fechaRegional('2026-01-01','en-US','America/Tegucigalpa','yyyy-MM-dd')).toBe('2026-01-01');
  expect(fechaRegional('2026-01-01T03:00:00Z','en-US','America/Tegucigalpa','yyyy-MM-dd')).toBe('2025-12-31');
  expect(fechaRegional('2026-01-01T03:00:00Z','en-US','America/Tegucigalpa','yyyy-MM-dd','UTC')).toBe('2026-01-01');
 });
});

import {campoInstanteUtc,instanteCampoUtc} from "./formato-regional";
it("conserva instantes técnicos UTC sin zona del navegador",()=>{expect(instanteCampoUtc("2026-03-08T01:30").toISOString()).toBe("2026-03-08T01:30:00.000Z");expect(campoInstanteUtc("2026-03-08T01:30:00-05:00")).toBe("2026-03-08T06:30");});
