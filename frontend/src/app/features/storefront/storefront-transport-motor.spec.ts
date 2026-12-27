import {HttpHeaders,HttpRequest,HttpResponse} from '@angular/common/http';
import {TestBed} from '@angular/core/testing';
import {firstValueFrom,of} from 'rxjs';
import {StorefrontVerifiedScope} from './storefront-verified-scope';
import {storefrontPublicTransport} from './storefront-transport.public-qa';
describe('AUTH07 transporte anónimo de recuperación',()=>{
 const pref='/api/tienda/cuenta/recuperacion';
 beforeEach(()=>TestBed.configureTestingModule({providers:[{provide:StorefrontVerifiedScope,useValue:{require:()=>({ruta:'/empresa-qa/acceso',ambito:'a'.repeat(64)})}}]}));
 const probar=(method:string,url:string,headers:HttpHeaders=new HttpHeaders())=>{
  const req=new HttpRequest(method,url,method==='GET'?undefined:{},{headers});
  const next=vi.fn((_request:HttpRequest<unknown>)=>of(new HttpResponse({status:202})));
  return {next,resultado:firstValueFrom(TestBed.runInInjectionContext(()=>storefrontPublicTransport(req,next)))};
 };
 it('sólo cuatro POST exactos sin sesión ERP o de cliente',async()=>{
  for(const ruta of [pref+'/canales',pref+'/solicitar',pref+'/confirmar',pref+'/restablecer']){
   const x=probar('POST',ruta);await x.resultado;expect(x.next).toHaveBeenCalledTimes(1);
   const req=x.next.mock.calls[0][0];expect(req.url).toBe(ruta.replace('/api/tienda/','/servicio-publico/'));expect(req.headers.get('X-Storefront-Scope')).toBe('a'.repeat(64));expect(req.withCredentials).toBe(false);
   for(const h of ['Authorization','X-Empresa-Id','X-Storefront-Session']){
    const d=probar('POST',ruta,new HttpHeaders({[h]:'fixture'}));await expect(d.resultado).rejects.toMatchObject({status:403});expect(d.next).not.toHaveBeenCalled();
   }
  }
 });
 it('deniega ID, GET, DELETE, rutas arbitrarias y operaciones ajenas',async()=>{
  for(const [m,r] of [['GET',pref+'/solicitar'],['DELETE',pref+'/confirmar'],['POST',pref],['POST',pref+'/confirmar/1'],['POST',pref+'/restablecer/1'],['POST',pref+'/../perfil']]){
   const x=probar(m,r);await expect(x.resultado).rejects.toMatchObject({status:403});expect(x.next).not.toHaveBeenCalled();
  }
 });
});
