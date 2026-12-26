import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom,of } from 'rxjs';
import { StorefrontVerifiedScope } from './storefront-verified-scope';
import { storefrontPublicTransport } from './storefront-transport.public-qa';
describe('AUTH01 transporte storefront privado y métodos exactos',()=>{
 const pref='/api/tienda/cuenta/contactos-recuperacion';
 beforeEach(()=>{TestBed.configureTestingModule({providers:[{provide:StorefrontVerifiedScope,useValue:{require:()=>({ruta:'/empresa-qa/cuenta',ambito:'a'.repeat(64)})}}]});});
 const probar=(method:string,url:string)=>{
   const req=new HttpRequest(method,url,['GET','DELETE'].includes(method)?undefined:{});const next=vi.fn((_request:HttpRequest<unknown>)=>of(new HttpResponse({status:200})));
   return {next,resultado:firstValueFrom(TestBed.runInInjectionContext(()=>storefrontPublicTransport(req,next)))};
 };
 it('permite únicamente GET propio y POST de tres acciones exactas',async()=>{
   for(const [metodo,ruta] of [['GET',pref],...['solicitar','confirmar','revocar'].map(x=>['POST',pref+'/'+x])]){
     const x=probar(metodo,ruta);await x.resultado;expect(x.next).toHaveBeenCalledTimes(1);
     const req=x.next.mock.calls[0][0] as unknown as HttpRequest<unknown>;
     expect(req.url).toBe(ruta.replace('/api/tienda/','/servicio-publico/'));expect(req.headers.get('X-Storefront-Scope')).toBe('a'.repeat(64));
   }
 });
 it('deniega verbos, ids, rutas administrativas y segmentos inyectados',async()=>{
   for(const [metodo,ruta] of [['POST',pref],['DELETE',pref],['PUT',pref+'/revocar'],['GET',pref+'/confirmar'],['POST',pref+'/confirmar/1'],['GET',pref+'/../perfil'],['GET','/api/perfil/contactos-recuperacion']]){
     const x=probar(metodo,ruta);await expect(x.resultado).rejects.toMatchObject({status:403} satisfies Partial<HttpErrorResponse>);expect(x.next).not.toHaveBeenCalled();
   }
 });
});
