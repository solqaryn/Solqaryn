import { describe, expect, it } from 'vitest';
import { ReglaTelefonica, normalizarPorRegla, resolverEdicionTelefono } from './telefono-reglas';
const regla=(id:number,prefijo:string,inicio:string,len:number,troncal?:string):ReglaTelefonica=>({id,paisId:id,pais:'Prueba',isoAlfa2:'ZZ',prefijoId:1,prefijo,version:1,revision:2,rangos:[{prefijoNacional:inicio,longitudMin:len,longitudMax:len,troncal}]});
describe('Telefonía internacional explícita',()=>{
 it('no infiere países con prefijo compartido',()=>{
  const a=regla(1,'1','202',10), b=regla(2,'1','416',10);
  expect(normalizarPorRegla('+1 202 555 0100',a)).toBe('+12025550100');
  expect(normalizarPorRegla('+1 202 555 0100',b)).toBe('');
 });
 it('rechaza un prefijo duplicado, Unicode, extensiones y paréntesis inválidos',()=>{
  const r=regla(1,'504','9',8);
  for(const n of ['+50450499999999','٩٩٩٩٩٩٩٩','99999999 ext 4','(99999999','+52099999999'])expect(normalizarPorRegla(n,r)).toBe('');
 });
 it('distingue troncal y cero significativo sin inferencia',()=>{
  const r=regla(1,'44','20',10,'0');
  expect(normalizarPorRegla('020 5555 0100',r)).toBe('+442055550100');
  expect(normalizarPorRegla('02 5555 0100',regla(2,'39','0',10))).toBe('+390255550100');
 });
 it('conserva legado exacto, obliga selector en nuevos y borra explícitamente',()=>{
  expect(resolverEdicionTelefono('antiguo','antiguo',undefined)).toEqual({valido:true});
  expect(resolverEdicionTelefono('99999999','',undefined)).toEqual({valido:false});
  expect(resolverEdicionTelefono('','antiguo',undefined)).toEqual({valido:true,entrada:{reglaId:0,revision:0,valor:null}});
  expect(resolverEdicionTelefono('99999999','',regla(1,'504','9',8),true)).toEqual({valido:true,e164:'+50499999999',entrada:{reglaId:1,revision:2,valor:'99999999'}});
 });
});
