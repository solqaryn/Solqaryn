import {monedaRegional,numeroRegional} from '../../shared/localizacion/formato-regional';
export interface UnidadPublica {moneda:string;simboloMoneda?:string|null;decimalesMoneda?:number|null;locale?:string|null}
export function monedaPublica(valor:number,unidad:UnidadPublica):string{
 const codigo=unidad.moneda,p=unidad.decimalesMoneda;
 if(!/^[A-Z]{3}$/.test(codigo))return 'Precio no disponible';
 if(typeof p==='number'&&Number.isInteger(p)&&p>=0&&p<=2&&unidad.simboloMoneda)
  return unidad.simboloMoneda+' '+numeroRegional(valor,unidad.locale,`1.${p}-${p}`)+' '+codigo;
 return monedaRegional(valor,codigo,unidad.locale,p)??'Precio no disponible';
}
