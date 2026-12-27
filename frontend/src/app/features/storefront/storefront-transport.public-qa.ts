import {HttpErrorResponse,HttpInterceptorFn} from '@angular/common/http';
import {inject} from '@angular/core';
import {throwError} from 'rxjs';
import {StorefrontVerifiedScope} from './storefront-verified-scope';

/** The browser only sends operation-specific same-origin requests. The edge
 * recomputes tenant from URL, and the API revalidates the published registry. */
export const storefrontPublicTransport:HttpInterceptorFn=(req,next)=>{
  const scope=inject(StorefrontVerifiedScope);
  let ruta:string,ambito:string;
  try{({ruta,ambito}=scope.require());}catch{return throwError(()=>new HttpErrorResponse({status:403,statusText:'Empresa no verificada'}));}
  if(!req.url.startsWith('/api/tienda')||/[?#%\\]/.test(req.url)||req.url.includes('//')||
      req.headers.has('Authorization')||req.headers.has('X-Empresa-Id')||req.headers.has('X-Storefront-Scope'))return throwError(()=>new HttpErrorResponse({status:403,statusText:'Operación pública no permitida'}));
  const relative=req.url.slice('/api/tienda'.length);
  const recuperacionPermitida=req.method==='POST'&&/^\/cuenta\/recuperacion\/(?:canales|solicitar|confirmar|restablecer)$/.test(relative);
  const contactoPermitido=(req.method==='GET'&&relative==='/cuenta/contactos-recuperacion')||(req.method==='POST'&&/^\/cuenta\/contactos-recuperacion\/(?:solicitar|confirmar|revocar)$/.test(relative));
  if(recuperacionPermitida&&req.headers.has("X-Storefront-Session"))return throwError(()=>new HttpErrorResponse({status:403,statusText:"Operación pública no permitida"}));
  const allowed=recuperacionPermitida||contactoPermitido||relative==='/bootstrap'||(req.method==='GET'&&(relative==='/telefonia'||/^\/geografia\/(?:paises|divisiones|localidades|resumen)$/.test(relative)))||/^\/(?:productos|categorias)(?:\/[A-Za-z0-9-]{1,180})?$/.test(relative)||
    relative==='/checkout/validar'||/^\/cuenta(?:\/(?:registrar|login|acceso|logout|direcciones(?:\/[1-9][0-9]{0,9})?|favoritos(?:\/[1-9][0-9]{0,9})?|notificaciones|pedidos(?:\/(?:checkout(?:\/[1-9][0-9]{0,9})?|[1-9][0-9]{0,9}))?))?$/.test(relative);
  if(!allowed)return throwError(()=>new HttpErrorResponse({status:403,statusText:'Operación pública no permitida'}));
  const operation=relative.startsWith('/cuenta')?relative.slice(1):'catalogo'+relative;
  return next(req.clone({url:'/servicio-publico/'+operation,params:req.params.set('ruta',ruta),setHeaders:{'X-Storefront-Scope':ambito},withCredentials:false}));
};
