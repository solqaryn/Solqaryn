/** El servidor confirma una versión y cantidades dirigidas; no se calcula una tasa local. */
export interface ConfirmacionFxTesoreria {
  tasaId: number;
  revision: number;
  importeDestinoEsperado: string;
}
export interface VistaLiquidacionFx {
  tasaId: number;
  revision: number;
  origenEspecificacionId: number;
  codigoOrigen: string;
  destinoEspecificacionId: number;
  codigoDestino: string;
  importeOrigen: string;
  importeDestino: string;
  importeBase: string;
  tasa: string;
  fuenteId: number;
  venceUtc: string;
}
const importe=/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/;
const codigo=/^[A-Z]{3}$/;
const id=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
export function importeFxExacto(valor:number):string|null {
  if(!Number.isFinite(valor)||valor<=0||valor>999999999999.99||!Number.isSafeInteger(Math.round(valor*100)))return null;
  const cents=Math.round(valor*100);
  if(Math.abs(valor*100-cents)>=0.000001)return null;
  return (cents/100).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1');
}
const canon=(s:string)=>s.includes('.')?s.replace(/0+$/,'').replace(/\.$/,''):s;
export function validarVistaFx(v:VistaLiquidacionFx|null|undefined,origen:string,destino:string,monto:string):v is VistaLiquidacionFx {
  return !!v&&id(v.tasaId)&&id(v.revision)&&id(v.origenEspecificacionId)&&id(v.destinoEspecificacionId)&&
    v.origenEspecificacionId!==v.destinoEspecificacionId&&id(v.fuenteId)&&codigo.test(v.codigoOrigen)&&codigo.test(v.codigoDestino)&&
    v.codigoOrigen===origen&&v.codigoDestino===destino&&origen!==destino&&
    [v.importeOrigen,v.importeDestino,v.importeBase].every(x=>typeof x==='string'&&importe.test(x)&&canon(x)!=='0')&&
    typeof v.tasa==='string'&&/^(?:0|[1-9]\d{0,9})(?:\.\d{1,10})?$/.test(v.tasa)&&canon(v.tasa)!=='0'&&
    canon(v.importeOrigen)===canon(monto)&&typeof v.venceUtc==='string'&&Number.isFinite(Date.parse(v.venceUtc))&&Date.parse(v.venceUtc)>Date.now();
}
export function confirmarVistaFx(v:VistaLiquidacionFx):ConfirmacionFxTesoreria{
  return {tasaId:v.tasaId,revision:v.revision,importeDestinoEsperado:v.importeDestino};
}

/** Evidencia histórica privada; nunca se usa para recotizar. */
export interface LiquidacionDocumentoVista{
  pagoId:number;tasaId:number;revision:number;fuenteId:number;codigoOrigen:string;codigoDestino:string;
  importeBase:string;importeNativo:string;tasa:string;fechaOperacionUtc:string;
}
export function validarReciboFx(v:LiquidacionDocumentoVista|null|undefined,pagoId:number,base:string):v is LiquidacionDocumentoVista{
  return !!v&&v.pagoId===pagoId&&id(v.tasaId)&&id(v.revision)&&id(v.fuenteId)&&v.codigoOrigen===base&&codigo.test(v.codigoDestino)&&v.codigoDestino!==base&&
    [v.importeBase,v.importeNativo].every(x=>typeof x==='string'&&importe.test(x)&&canon(x)!=='0')&&typeof v.tasa==='string'&&
    /^(?:0|[1-9]\d{0,9})(?:\.\d{1,10})?$/.test(v.tasa)&&canon(v.tasa)!=='0'&&typeof v.fechaOperacionUtc==='string'&&Number.isFinite(Date.parse(v.fechaOperacionUtc));
}

/** Coincidencia exacta del comprobante con la solicitud confirmada. */
export function coincideReciboFx(v:LiquidacionDocumentoVista|null|undefined,pagoId:number,base:string,esperada:ConfirmacionFxTesoreria,destino?:string):boolean {
  return validarReciboFx(v,pagoId,base)&&v.tasaId===esperada.tasaId&&v.revision===esperada.revision&&
    importe.test(esperada.importeDestinoEsperado)&&canon(v.importeNativo)===canon(esperada.importeDestinoEsperado)&&(!destino||v.codigoDestino===destino);
}
