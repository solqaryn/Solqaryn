import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CatalogoGeograficoService, ReglaTelefonicaGlobal } from '../../services/catalogo-geografico.service';
import { CatalogoTelefoniaDialogComponent } from './catalogo-telefonia-dialog.component';
import { ApiResponse } from '../../core/models/api-response.model';
const ok=<T>(data:T):ApiResponse<T>=>({success:true,data,message:'',errors:[]});
const row:ReglaTelefonicaGlobal={regla:{id:31,paisId:1,pais:'QA',isoAlfa2:'XX',prefijoId:2,prefijo:'1',version:1,revision:1,rangos:[{prefijoNacional:'202',longitudMin:10,longitudMax:10,troncal:null}]},activa:false,fuenteId:3,fechaRegistroUtc:'2026-12-25T00:00:00Z'};

describe('GEO-03 confirmación telefónica',()=>{
 it('bloquea el botón durante decisión pendiente; cancelar y reintentar confirma una sola escritura',async()=>{
  const api={telefoniaGlobal:vi.fn().mockReturnValue(of(ok({items:[],total:0,pagina:1,tamano:25}))),registrarTelefonia:vi.fn().mockReturnValue(of(ok(row)))};
  let release:(value:boolean)=>void=()=>{};
  const alerts={confirmar:vi.fn().mockImplementationOnce(()=>new Promise<boolean>(r=>{release=r;})).mockResolvedValueOnce(true),notificar:vi.fn().mockResolvedValue(undefined)};
  TestBed.configureTestingModule({providers:[
    {provide:AuthService,useValue:{generacionSesion:signal(1),isAuthenticated:signal(true),sesionPlataforma:signal(true),capacidadesPlataforma:()=>of(ok(['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear']))}},
    {provide:TenantContextService,useValue:{contextoVerificado:signal(null)}},
    {provide:CatalogoGeograficoService,useValue:api},{provide:AppAlertService,useValue:alerts},{provide:MatDialogRef,useValue:{close:vi.fn(),keydownEvents:()=>of()}}
  ]});
  const fixture=TestBed.createComponent(CatalogoTelefoniaDialogComponent), c=fixture.componentInstance;
  fixture.detectChanges();await fixture.whenStable();
  c.editor.set({paisId:1,prefijoId:2,fuenteId:3,rangos:[{prefijoNacional:'202',longitudMin:10,longitudMax:10,troncal:null}]});
  fixture.detectChanges();
  const guardar=()=>fixture.nativeElement.querySelector('[aria-label="Guardar regla"]') as HTMLButtonElement;
  expect(guardar().disabled).toBe(false);
  const primero=c.guardar();fixture.detectChanges();
  expect(c.confirmando()).toBe(true);expect(guardar().disabled).toBe(true);
  await c.guardar();expect(alerts.confirmar).toHaveBeenCalledTimes(1);expect(api.registrarTelefonia).not.toHaveBeenCalled();
  release(false);await primero;fixture.detectChanges();
  expect(c.confirmando()).toBe(false);expect(guardar().disabled).toBe(false);expect(api.registrarTelefonia).not.toHaveBeenCalled();
  await c.guardar();expect(alerts.confirmar).toHaveBeenCalledTimes(2);
  expect(api.registrarTelefonia).toHaveBeenCalledExactlyOnceWith({paisId:1,prefijoId:2,fuenteId:3,rangos:[{prefijoNacional:'202',longitudMin:10,longitudMax:10,troncal:null}]});
  expect(alerts.notificar).toHaveBeenCalledTimes(1);
 });
});
