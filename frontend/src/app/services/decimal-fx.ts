// Validación de ayuda. No convierte, redondea ni altera los importes.
export function decimalFxValido(valor:string,maxEnteros:number,maxDecimales:number):boolean{
  const m=/^([0-9]+)(?:\.([0-9]+))?$/.exec(valor);
  if(!m||m[1].length>maxEnteros||(m[2]?.length??0)>maxDecimales)return false;
  return /[1-9]/.test(m[1]+(m[2]??''));
}
