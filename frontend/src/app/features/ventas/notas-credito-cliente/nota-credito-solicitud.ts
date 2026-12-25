import type { TenantContextoVerificado } from '../../../core/auth/tenant-context.service';

/** La clave no contiene datos comerciales. La carga exacta se conserva únicamente como huella. */
export type NotaCreditoSolicitudPendiente={clave:string;huella:string};
export class NotaCreditoSolicitud {
  private static slot(ctx:TenantContextoVerificado,id:number):string{
    if(![ctx.empresaId,ctx.usuarioId,id].every(x=>Number.isSafeInteger(x)&&x>0))throw new Error('Contexto inválido');
    return 'solqaryn.nc-cliente.v1:'+ctx.empresaId+':'+ctx.usuarioId+':'+id;
  }
  private static valida(x:unknown):x is NotaCreditoSolicitudPendiente{
    if(!x||typeof x!=='object')return false;
    const v=x as NotaCreditoSolicitudPendiente;
    return typeof v.clave==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.clave)&&typeof v.huella==='string'&&/^[0-9a-f]{64}$/.test(v.huella);
  }
  static leer(ctx:TenantContextoVerificado,id:number):NotaCreditoSolicitudPendiente|null{
    const raw=sessionStorage.getItem(this.slot(ctx,id));
    if(raw===null)return null;
    const valor:unknown=JSON.parse(raw);if(!this.valida(valor))throw new Error('Solicitud inválida');
    return valor;
  }
  static async huella(factura:number,importe:number):Promise<string>{
    const bytes=new TextEncoder().encode(JSON.stringify([factura,importe]));
    const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  static guardar(ctx:TenantContextoVerificado,id:number,v:NotaCreditoSolicitudPendiente,anterior:NotaCreditoSolicitudPendiente|null):void{
    if(!this.valida(v)||JSON.stringify(this.leer(ctx,id))!==JSON.stringify(anterior))throw new Error('Solicitud alterada');
    sessionStorage.setItem(this.slot(ctx,id),JSON.stringify(v));
    if(JSON.stringify(this.leer(ctx,id))!==JSON.stringify(v))throw new Error('No se conservó la solicitud');
  }
  static cerrar(ctx:TenantContextoVerificado,id:number,clave:string):void{
    if(this.leer(ctx,id)?.clave!==clave)throw new Error('Solicitud alterada');
    sessionStorage.removeItem(this.slot(ctx,id));if(this.leer(ctx,id)!==null)throw new Error('Solicitud no cerrada');
  }
}
