import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StorefrontCuentaService } from './storefront-cuenta.service';
import { STOREFRONT_ADMIN_ENTRY, entradaAdministrativaQaSegura } from './storefront.config';
import { StorefrontVerifiedScope } from './storefront-verified-scope';
import { environment } from '../../../environments/environment';

const destino='https://admin.solqarynqa.cloud/entrada-empresa';
describe('QA: entrada empresarial desde la vitrina',()=>{
 it('solo admite el destino administrativo fijado, nunca un host del cliente ni credenciales en URL',()=>{
  expect(entradaAdministrativaQaSegura(destino)).toBe(destino);
  for(const url of ['https://otro.example/entrada-empresa','https://admin.solqarynqa.cloud.evil.invalid/entrada-empresa','https://admin.solqarynqa.cloud/entrada-empresa?codigo=1','http://admin.solqarynqa.cloud/entrada-empresa','https://admin.solqarynqa.cloud/login',null]) expect(entradaAdministrativaQaSegura(url)).toBeNull();
 });
 it('envía únicamente el código de un uso mediante POST al administrativo de QA',()=>{
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),StorefrontVerifiedScope,{provide:STOREFRONT_ADMIN_ENTRY,useValue:destino}]});
  const scope=TestBed.inject(StorefrontVerifiedScope); scope.bind('empresa-qa','a'.repeat(64),'/empresa-qa','/empresa-qa/cuenta');
  const http=TestBed.inject(HttpTestingController), service=TestBed.inject(StorefrontCuentaService);
  const datos:Record<string,unknown>={};
  const submit=vi.spyOn(HTMLFormElement.prototype,'submit').mockImplementation(function(this:HTMLFormElement){datos['action']=this.action;datos['method']=this.method;datos['campos']=Array.from(new FormData(this).entries());});
  try {
   let tipo=''; service.acceso('sintetico','ClaveSinteticaQA').subscribe(t=>tipo=t);
   http.expectOne(environment.apiUrl+'/tienda/cuenta/acceso').flush({success:true,data:{tipo:'personal',codigo:'b'.repeat(64)}});
   expect(tipo).toBe('personal');expect(datos).toEqual({action:destino,method:'post',campos:[['codigo','b'.repeat(64)]]});
   http.verify();
  } finally {submit.mockRestore();}
 });
});
