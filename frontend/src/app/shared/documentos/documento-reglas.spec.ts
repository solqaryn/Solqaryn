import { describe, expect, it } from 'vitest';
import { ReglaDocumentoPais, validarFormatoDocumento } from './documento-reglas';
const regla:ReglaDocumentoPais={tipo:{id:1,paisId:1,pais:'País de prueba',isoAlfa2:'ZZ',codigo:'TEST',nombre:'Documento de prueba',fiscal:true,personal:false},reglaId:2,version:1,revision:1,mascaraCanonica:'AANNN',separadores:'- ',longitudMin:5,longitudMax:5,algoritmoChecksum:null,obligatorioEnTramiteFiscal:false};
describe('documentos por país',()=>{
 it('normaliza regla explícita sin inferir país',()=>expect(validarFormatoDocumento('ab-123',regla,true)).toEqual({valido:true,canonico:'AB123'}));
 it('no convierte Unicode ni admite caracteres ajenos',()=>{
   for(const valor of ['ÁB123','ＡB123','AB1/23','AB12','AB1234'])expect(validarFormatoDocumento(valor,regla,true).valido).toBe(false);
 });
 it('distingue documento ausente opcional de requerido',()=>{
   expect(validarFormatoDocumento('',regla,false)).toEqual({valido:true,canonico:null});expect(validarFormatoDocumento('',regla,true).valido).toBe(false);
 });
 it('aplica sólo el checksum seleccionado y conocido',()=>{
   const r={...regla,mascaraCanonica:'',longitudMin:11,longitudMax:11,algoritmoChecksum:'LUHN_DECIMAL'};
   expect(validarFormatoDocumento('79927398713',r,true).valido).toBe(true);expect(validarFormatoDocumento('79927398714',r,true).valido).toBe(false);
   expect(validarFormatoDocumento('79927398713',{...r,algoritmoChecksum:'otro'},true).valido).toBe(false);
 });
});
