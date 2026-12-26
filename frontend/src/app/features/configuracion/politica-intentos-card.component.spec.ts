import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PoliticaIntentosCardComponent } from './politica-intentos-card.component';
const url=/\/seguridad\/politicas-intentos\//;
const valores={umbral:5,ventanaSegundos:600,bloqueoBaseSegundos:120,bloqueoMaximoSegundos:3600};
const filas=()=>['Login','SolicitudRecuperacion','ComprobanteRecuperacion','VerificacionContacto'].map(proposito=>({proposito,valores:{...valores},limitesPlataforma:{...valores},revisionGlobal:1,revisionEmpresa:null,heredada:true,ajustadaPorLimites:false,actualizadaUtc:'2026-12-26T00:00:00Z'}));
const ok=(data:unknown)=>({success:true,data,message:'',errors:[]});
describe('AUTH02 políticas privadas e independientes',()=>{
 function preparar(global=false){
  const empresa=signal({empresaId:9}),generacion=signal(1),editar=signal(true),confirmar=vi.fn().mockResolvedValue(true),notificar=vi.fn().mockResolvedValue(undefined);
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),
    {provide:AuthService,useValue:{isAuthenticated:()=>true,generacionSesion:generacion}},
    {provide:TenantContextService,useValue:{contextoVerificado:empresa}},
    {provide:PermisosRuntimeService,useValue:{puede:(_:string,a:string)=>a==='Ver'||editar(),esRevisionPlataforma:()=>false}},
    {provide:AppAlertService,useValue:{confirmar,notificar}}]});
  const f=TestBed.createComponent(PoliticaIntentosCardComponent);
  f.componentRef.setInput('plataforma',global);f.componentRef.setInput('globalVer',true);f.componentRef.setInput('globalEditar',true);
  f.detectChanges();
  const http=TestBed.inject(HttpTestingController);
  const first=http.expectOne(r=>url.test(r.url)&&r.url.endsWith(global?'/plataforma':'/empresa/9'));
  first.flush(ok(filas()));f.detectChanges();
  return {f,c:f.componentInstance,http,empresa,generacion,editar,confirmar,notificar};
 }
 it('sólo guarda la tarjeta confirmada, conserva borrador ajeno y limita empresa',async()=>{
  const {f,c,http,confirmar}=preparar();
  const [login,reset]=c.filas();
  expect(c.opciones(login)).toEqual([3,5]);expect(c.validaForma(login,{...valores,umbral:10})).toBe(false);
  c.editar('Login','umbral',3);c.editar('SolicitudRecuperacion','ventanaSegundos',900);
  confirmar.mockResolvedValueOnce(false);await c.guardar(login,false);http.expectNone(r=>r.method==='PUT');
  const save=c.guardar(login,false);await Promise.resolve();
  const req=http.expectOne(r=>r.method==='PUT'&&r.url.endsWith('/empresa/9/Login'));
  expect(req.request.body).toEqual({revisionGlobal:1,revisionEmpresa:null,valores:{...valores,umbral:3}});
  req.flush(ok({...login,valores:{...valores,umbral:3},revisionEmpresa:1,heredada:false}));await save;f.detectChanges();
  expect(c.borradores().SolicitudRecuperacion?.ventanaSegundos).toBe(900);
  expect(c.sucio(reset)).toBe(true);
  expect(c.filas()[0].valores.umbral).toBe(3);http.verify();
 });
 it('revocación de permiso o cambio de identidad durante confirmación nunca escribe',async()=>{
  const {f,c,http,editar,empresa,confirmar}=preparar();
  let aceptar!:(v:boolean)=>void;confirmar.mockImplementationOnce(()=>new Promise<boolean>(r=>aceptar=r));
  c.editar('Login','umbral',3);const save=c.guardar(c.filas()[0],false);editar.set(false);aceptar(true);await save;
  http.expectNone(r=>r.method==='PUT');f.detectChanges();
  expect((f.nativeElement.querySelector('[aria-label="Guardar Inicio de sesión"]') as HTMLButtonElement).disabled).toBe(true);
  empresa.set({empresaId:10});f.detectChanges();
  http.expectOne(r=>r.url.endsWith('/empresa/10')).flush(ok(filas()));f.detectChanges();
  expect(c.borradores().Login?.umbral).toBe(5);http.verify();
 });
 it('plataforma permite 10 y no lee un ámbito empresarial',async()=>{
  const {c,http}=preparar(true);expect(c.opciones(c.filas()[0])).toEqual([3,5,10]);
  c.editar('Login','umbral',10);const save=c.guardar(c.filas()[0],false);await Promise.resolve();
  const req=http.expectOne(r=>r.method==='PUT'&&r.url.endsWith('/plataforma/Login'));
  req.flush(ok({...c.filas()[0],revisionGlobal:2,valores:{...valores,umbral:10}}));await save;
  expect(c.filas()[0].revisionGlobal).toBe(2);http.verify();
 });
});
