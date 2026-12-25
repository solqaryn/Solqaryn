import { HttpClientTestingModule,HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService,TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { environment } from '../../../environments/environment';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { RespaldoEmpresaCardComponent } from './respaldo-empresa-card.component';
describe('Respaldos: alcance empresarial',()=>{
 const ctx=signal<TenantContextoVerificado|null>(null),ver=signal(true),revision=signal(false);
 const url=environment.apiUrl+'/respaldos-empresa';
 const datos={empresaId:11,contratado:true,operativo:true,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]};
 const alerts={confirmar:vi.fn(async()=>false),notificar:vi.fn(async()=>undefined)};let http:HttpTestingController,c:RespaldoEmpresaCardComponent;
 beforeEach(()=>{
  ctx.set({empresaId:11,usuarioId:2,rolId:3,rolNombre:'Admin',esAdministrador:true});ver.set(true);revision.set(false);alerts.confirmar.mockClear();alerts.notificar.mockClear();
  TestBed.configureTestingModule({imports:[HttpClientTestingModule],providers:[
    {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
    {provide:PermisosRuntimeService,useValue:{puede:(_:string,a:string)=>ver()&&['VerRespaldos','GestionarRespaldos','DescargarRespaldo'].includes(a),esRevisionPlataforma:revision}},
    {provide:AppAlertService,useValue:alerts}
  ]});
  http=TestBed.inject(HttpTestingController);c=TestBed.runInInjectionContext(()=>new RespaldoEmpresaCardComponent());
  TestBed.tick();http.expectOne(url).flush({success:true,data:datos});
 });
 afterEach(()=>http.verify());
 it('un contexto diferente borra la información antes de consultar',()=>{
   expect(c.vista()?.empresaId).toBe(11);ctx.set({...ctx()!,empresaId:12});TestBed.tick();expect(c.vista()).toBeNull();
   http.expectOne(url).flush({success:true,data:datos});expect(c.vista()).toBeNull();expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({tipo:'error'}));
 });
 it('revoca y cancela lectura si el administrador está en revisión global',()=>{
   c.recargar();TestBed.tick();const req=http.expectOne(url);
   revision.set(true);TestBed.tick();expect(req.cancelled).toBe(true);expect(c.vista()).toBeNull();
   http.expectNone(r=>r.method!=='GET');
 });
 it('no guarda sin cambio ni con rechazo de confirmación',async()=>{
   await c.guardar();expect(alerts.confirmar).not.toHaveBeenCalled();http.expectNone(r=>r.method!=='GET');
   c.editar({activa:true});expect(c.sucio()).toBe(true);await c.guardar();expect(alerts.confirmar).toHaveBeenCalledTimes(1);http.expectNone(r=>r.method!=='GET');
 });
 it('guarda agenda con notificación institucional y actualización inmediata',async()=>{
   c.editar({activa:true});alerts.confirmar.mockResolvedValueOnce(true);const op=c.guardar();await Promise.resolve();
   const req=http.expectOne(url+'/agenda');expect(req.request.method).toBe('PUT');req.flush({success:true,data:{...datos.agenda,activa:true,version:'v2'}});await op;
   expect(c.agenda().activa).toBe(true);expect(c.sucio()).toBe(false);
   expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({tipo:'success',mensaje:'Agenda actualizada.'}));
 });
 it('no solicita una copia si se perdió la autorización',async()=>{
   ver.set(false);TestBed.tick();await c.solicitar();expect(c.vista()).toBeNull();http.expectNone(r=>r.method!=='GET');
 });
});
