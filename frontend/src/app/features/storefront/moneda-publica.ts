/** Currency comes from the current verified publication, never another company. */
export interface UnidadPublica { moneda:string; simboloMoneda?:string|null; decimalesMoneda?:number|null }
export function monedaPublica(valor:number, unidad:UnidadPublica):string {
  const codigo=unidad.moneda;
  const precision=unidad.decimalesMoneda;
  if (typeof precision==='number' && Number.isInteger(precision) && precision>=0 && precision<=2 && unidad.simboloMoneda) {
    return unidad.simboloMoneda+' '+new Intl.NumberFormat('es-HN',{
      minimumFractionDigits:precision, maximumFractionDigits:precision
    }).format(valor)+' '+codigo;
  }
  try { return new Intl.NumberFormat('es-HN',{style:'currency',currency:codigo}).format(valor); }
  catch { return new Intl.NumberFormat('es-HN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(valor)+' '+codigo; }
}
