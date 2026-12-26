/** Borrador separado GEO-04. No autentica titularidad ni reemplaza validación server-side. */
export interface TipoDocumentoPais {
  id:number; paisId:number; pais:string; isoAlfa2:string; codigo:string; nombre:string; fiscal:boolean; personal:boolean;
}
export interface ReglaDocumentoPais {
  tipo:TipoDocumentoPais; reglaId:number; version:number; revision:number;
  mascaraCanonica:string; separadores:string; longitudMin:number; longitudMax:number;
  algoritmoChecksum?:string|null; obligatorioEnTramiteFiscal:boolean;
}
export interface DocumentoEntrada { reglaId?:number; revision?:number; valor?:string; eliminar?:boolean; }
export interface DocumentoIdentidadResumen {
  tipoId:number; paisId:number; pais:string; tipo:string; valorEnmascarado:string; legado:boolean; verificacionTitularidad:boolean;
}
export type DocumentoValidacion = {valido:true; canonico:string|null} | {valido:false; motivo:string};
export function validarFormatoDocumento(valor:string|null|undefined,regla:ReglaDocumentoPais,requerido:boolean):DocumentoValidacion {
  const {longitudMin:min,longitudMax:max,mascaraCanonica:mascara,separadores}=regla;
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||max<min||max>50||
     !/^[ANX]*$/.test(mascara)||(mascara.length>0&&(min!==mascara.length||max!==mascara.length))||
     !/^[ .-]*$/.test(separadores)||new Set(separadores).size!==separadores.length)
    return {valido:false,motivo:'Regla no válida.'};
  if(regla.algoritmoChecksum&&regla.algoritmoChecksum!=='LUHN_DECIMAL')return {valido:false,motivo:'Checksum no admitido.'};
  if(!valor||!valor.trim())return requerido?{valido:false,motivo:'El documento es obligatorio.'}:{valido:true,canonico:null};
  if(valor.length>100||[...valor].some(c=>!/[A-Za-z0-9]/.test(c)&&!separadores.includes(c)))
    return {valido:false,motivo:'Formato de documento no válido.'};
  const canonico=[...valor].filter(c=>!separadores.includes(c)).join('').toUpperCase();
  if(canonico.length<min||canonico.length>max)return {valido:false,motivo:'Longitud no válida.'};
  if([...mascara].some((m,i)=>m==='A'?!/[A-Z]/.test(canonico[i]):m==='N'?!/[0-9]/.test(canonico[i]):!/[A-Z0-9]/.test(canonico[i])))
    return {valido:false,motivo:'Formato de documento no válido.'};
  if(regla.algoritmoChecksum==='LUHN_DECIMAL'&&!luhnDecimal(canonico))
    return {valido:false,motivo:'Dígito de comprobación no válido.'};
  return {valido:true,canonico};
}
export function enmascararDocumento(canonico:string|null|undefined):string {
  if(!canonico)return '';
  if(canonico.length<=4)return '****';
  return '*'.repeat(canonico.length-4)+canonico.slice(-4);
}

function luhnDecimal(valor:string):boolean {
  if(!/^[0-9]{2,}$/.test(valor))return false;
  let suma=0, duplicar=false;
  for(let i=valor.length-1;i>=0;i--){
    let n=Number(valor[i]);if(duplicar){n*=2;if(n>9)n-=9;}
    suma+=n;duplicar=!duplicar;
  }
  return suma%10===0;
}
