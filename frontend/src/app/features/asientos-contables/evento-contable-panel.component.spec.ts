import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EventoContablePanelComponent } from './evento-contable-panel.component';

describe('UX04 confirmación de evento contable',()=>{
 const contexto=signal({empresaId:1,usuarioId:2,rolId:1,rolNombre:'QA',esAdministrador:true});
 const permitido=signal(true),post=vi.fn(),confirmar=vi.fn(),open=vi.fn();
 let c:EventoContablePanelComponent;
 beforeEach(()=>{
  vi.resetAllMocks();contexto.set({empresaId:1,usuarioId:2,rolId:1,rolNombre:'QA',esAdministrador:true});permitido.set(true);
  confirmar.mockResolvedValue(true);post.mockReturnValue(of({success:true,data:{id:9}}));
  TestBed.configureTestingModule({providers:[FormBuilder,{provide:HttpClient,useValue:{post}},{provide:MatSnackBar,useValue:{open}},{provide:AppAlertService,useValue:{confirmar}},{provide:TenantContextService,useValue:{contextoVerificado:contexto}},{provide:PermisosRuntimeService,useValue:{puede:()=>permitido()}}]});
  c=TestBed.runInInjectionContext(()=>new EventoContablePanelComponent());
  c.form.setValue({tipo:1,documentoOrigenId:7,fecha:'2026-12-24T03:00',monto:12,costo:null,referencia:'QA'});
 });
 it('rechazar no contabiliza ni pierde el borrador',async()=>{
  confirmar.mockResolvedValueOnce(false);await c.contabilizar();expect(post).not.toHaveBeenCalled();expect(c.form.getRawValue().monto).toBe(12);expect(c.guardando()).toBe(false);
 });
 it('acepta una sola vez y no envía antes del diálogo',async()=>{
  let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const p=c.contabilizar();
  await c.contabilizar();expect(post).not.toHaveBeenCalled();aceptar(true);await p;
  expect(post).toHaveBeenCalledTimes(1);expect(post.mock.calls[0][1]).toMatchObject({tipo:1,documentoOrigenId:7,monto:12,referencia:'QA'});
 });
 it('revalida contexto e importe tras aceptar',async()=>{
  let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let p=c.contabilizar();
  c.form.controls.monto.setValue(13);aceptar(true);await p;expect(post).not.toHaveBeenCalled();
  confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));p=c.contabilizar();
  contexto.set({...contexto(),empresaId:2});aceptar(true);await p;expect(post).not.toHaveBeenCalled();
 });
 it('no muestra éxito con resultado no verificado',async()=>{
  post.mockReturnValueOnce(of({success:false,data:null}));await c.contabilizar();
  expect(c.form.getRawValue().monto).toBe(12);expect(open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'),'Cerrar',expect.anything());
 });
});
