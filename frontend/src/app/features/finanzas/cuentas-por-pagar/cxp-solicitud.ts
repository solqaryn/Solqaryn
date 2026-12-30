import type { TenantContextoVerificado } from '../../../core/auth/tenant-context.service';
import type { AplicarCuentaPorPagarDto } from '../../../core/models/cuenta-por-pagar.model';

import type { ConfirmacionFxTesoreria } from '../../../core/models/liquidacion-fx';
export type CxpSolicitudPendiente = { clave:string; fecha:string; huella:string; conversion?:ConfirmacionFxTesoreria; monedaCuenta?:string };
/** Guarda identidad, huella y, sólo para FX, cotización técnica de reintento. Nunca referencia, importe contable ni credenciales. */
export class CxpSolicitud {
  private static slot(ctx:TenantContextoVerificado,id:number):string {
    if (![ctx.empresaId,ctx.usuarioId,id].every(x=>Number.isSafeInteger(x)&&x>0)) throw new Error('Contexto inválido');
    return 'solqaryn.cxp.v1:'+ctx.empresaId+':'+ctx.usuarioId+':'+id;
  }
  private static valida(x:unknown):x is CxpSolicitudPendiente {
    if(!x||typeof x!=='object')return false;
    const v=x as CxpSolicitudPendiente;
    return typeof v.clave==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.clave)&&
      typeof v.fecha==='string'&&Number.isFinite(Date.parse(v.fecha))&&typeof v.huella==='string'&&/^[0-9a-f]{64}$/.test(v.huella)&&
      (v.conversion===undefined||(Number.isSafeInteger(v.conversion.tasaId)&&v.conversion.tasaId>0&&Number.isSafeInteger(v.conversion.revision)&&v.conversion.revision>0&&
        typeof v.conversion.importeDestinoEsperado==='string'&&/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(v.conversion.importeDestinoEsperado)&&
        typeof v.monedaCuenta==='string'&&/^[A-Z]{3}$/.test(v.monedaCuenta)));
  }
  static leer(ctx:TenantContextoVerificado,id:number):CxpSolicitudPendiente|null {
    const raw=sessionStorage.getItem(this.slot(ctx,id));
    if(raw===null)return null;
    const x:unknown=JSON.parse(raw);
    if(!this.valida(x))throw new Error('Solicitud inválida');
    return x;
  }
  static async huella(dto:AplicarCuentaPorPagarDto):Promise<string>{
    const base=[dto.tipo,dto.monto,dto.referenciaExterna??null,dto.cuentaBancariaOrigenId??null,dto.cajaSesionOrigenId??null];
    const raw=JSON.stringify(dto.conversion?[...base,dto.conversion.tasaId,dto.conversion.revision,dto.conversion.importeDestinoEsperado]:base);
    const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  static guardar(ctx:TenantContextoVerificado,id:number,x:CxpSolicitudPendiente,anterior:CxpSolicitudPendiente|null):void {
    if(!this.valida(x)||JSON.stringify(this.leer(ctx,id))!==JSON.stringify(anterior))throw new Error('Solicitud alterada');
    const slot=this.slot(ctx,id);sessionStorage.setItem(slot,JSON.stringify(x));
    if(JSON.stringify(this.leer(ctx,id))!==JSON.stringify(x))throw new Error('Solicitud no conservada');
  }
  static cerrar(ctx:TenantContextoVerificado,id:number,clave:string):void {
    const actual=this.leer(ctx,id);if(!actual||actual.clave!==clave)throw new Error('Solicitud alterada');
    sessionStorage.removeItem(this.slot(ctx,id));if(this.leer(ctx,id)!==null)throw new Error('Solicitud no cerrada');
  }
}
