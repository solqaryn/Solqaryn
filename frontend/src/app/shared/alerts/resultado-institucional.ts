import { HttpErrorResponse } from '@angular/common/http';

export class RechazoOperacion extends Error {
  constructor(mensaje:string){super(mensaje);this.name='RechazoOperacion';}
}
/** Sólo errores de negocio de API reconocidos se presentan como rechazo.
 * Un timeout o 5xx puede ocurrir después del commit: nunca repetir escritura. */
function textoSeguro(v:unknown,fallback:string):string{
  if(typeof v!=='string')return fallback;
  const s=v.replace(/[\x00-\x1f\x7f]/g,' ').trim();
  return s&&s.length<=400&&!/<html|stack trace|exception:|select .* from|insert into|password\s*=|token\s*=/i.test(s)?s:fallback;
}
export function clasificarResultadoError(error:unknown):{rechazado:boolean;mensaje:string}{
  const generico='La operación no pudo ejecutarse. Verifica los datos y permisos.';
  if(error instanceof RechazoOperacion)return {rechazado:true,mensaje:textoSeguro(error.message,generico)};
  if(error instanceof HttpErrorResponse&&[400,401,403,404,409,422,429].includes(error.status)){
    const b=error.error;
    if(error.status===401||error.status===403)return {rechazado:true,mensaje:textoSeguro(b?.success===false?b.message:b?.status===error.status?b.detail:null,'No tienes autorización vigente para ejecutar esta acción.')};
    if(error.status===429)return {rechazado:true,mensaje:'Se alcanzó el límite de solicitudes. Espera un momento antes de intentar otra operación.'};
    if(b&&typeof b==='object'&&(b.success===false||b.status===error.status))
      return {rechazado:true,mensaje:textoSeguro(b.success===false?b.message:b.detail,generico)};
  }
  return {rechazado:false,mensaje:'No se pudo confirmar el resultado de la operación. Se consultará el estado actualizado antes de permitir otro intento.'};
}
export function mensajeConfirmado(mensaje:unknown,fallback:string):string{return textoSeguro(mensaje,fallback);}
