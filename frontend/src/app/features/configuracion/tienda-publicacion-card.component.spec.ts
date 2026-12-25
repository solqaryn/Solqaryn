import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { environment } from '../../../environments/environment';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TiendaPublicacionCardComponent } from './tienda-publicacion-card.component';

describe('Publicación empresarial: información exclusivamente de lectura', () => {
  const ctx=signal<TenantContextoVerificado|null>(null), ver=signal(true);
  const endpoint=environment.apiUrl+'/empresa-configuracion/tenant/1/tienda-publicada';
  const registro={slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false,
    subdominioAutorizado:false,subdominioHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,
    dominioPropio:'example.invalid',estadoDominio:'pendiente',principal:'ninguna',principalConfigurada:'ninguna',
    version:'v1',desafioNombre:'verificacion',desafioValor:'solo-plataforma'};
  const alerts={notificar:vi.fn(async()=>undefined)};
  let http:HttpTestingController,c:TiendaPublicacionCardComponent;
  beforeEach(()=>{
    ctx.set({empresaId:1,usuarioId:2,rolId:3,rolNombre:'Operador',esAdministrador:false});ver.set(true);alerts.notificar.mockClear();
    TestBed.configureTestingModule({imports:[HttpClientTestingModule],providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide:PermisosRuntimeService,useValue:{puede:(_:string,a:string)=>a==='Ver'&&ver()}},
      {provide:AppAlertService,useValue:alerts}
    ]});
    http=TestBed.inject(HttpTestingController);c=TestBed.runInInjectionContext(()=>new TiendaPublicacionCardComponent());
    TestBed.tick();http.expectOne(endpoint).flush({success:true,data:registro});
  });
  afterEach(()=>http.verify());
  it('muestra contratado aunque no habilitado y elimina campos privados',()=>{
    expect(c.registro()?.slugAutorizado).toBe(true);expect(c.registro()?.slugHabilitado).toBe(false);
    expect(c.registro()?.dominioPropio).toBeNull();expect(c.registro()?.version).toBeNull();
    expect(c.registro()?.desafioNombre).toBeNull();expect(c.registro()?.desafioValor).toBeNull();
    expect((c as unknown as Record<string,unknown>)['guardar']).toBeUndefined();
    expect((c as unknown as Record<string,unknown>)['verificar']).toBeUndefined();
    http.expectNone(r=>r.method!=='GET');
  });
  it('invalida los datos de la empresa previa al cambiar el contexto',()=>{
    ctx.set({...ctx()!,empresaId:2});TestBed.tick();expect(c.registro()).toBeNull();
    http.expectOne(environment.apiUrl+'/empresa-configuracion/tenant/2/tienda-publicada')
      .flush({success:true,data:{...registro,slug:'otra-qa'}});
    expect(c.registro()?.slug).toBe('otra-qa');
  });
  it('revoca datos visibles y cancela una lectura al perder autorización',()=>{
    c.recargar();TestBed.tick();const req=http.expectOne(endpoint);
    ver.set(false);TestBed.tick();
    expect(req.cancelled).toBe(true);expect(c.registro()).toBeNull();http.expectNone(r=>r.method!=='GET');
  });
  it('falla cerrado cuando falta evidencia explícita del contrato',()=>{
    c.recargar();TestBed.tick();http.expectOne(endpoint).flush({success:true,data:{slug:'empresa',publicada:true}});
    expect(c.registro()).toBeNull();expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({tipo:'error'}));
  });
});