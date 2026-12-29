import { signal, type EmbeddedViewRef, type TemplateRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { NEVER, of, Subject } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { TenantContextService } from '../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../core/auth/permisos-runtime.service';
import { AppAlertService } from '../shared/alerts/app-alert.service';
import { RolService } from '../services/rol.service';
import { UsuarioService } from '../services/usuario.service';
import { PermisoService } from '../services/permiso.service';
import { EmpresaService } from '../services/empresa.service';
import { SuscripcionSaaSService } from '../services/suscripcion-saas.service';
import { AuditoriaService } from '../services/auditoria.service';
import { PlataformaComponent } from '../features/plataforma/plataforma.component';

const ok=<T>(data:T)=>({success:true,data,message:'',errors:[]});

describe('AUD01 estados de modal de plataforma',()=>{
  it('no muestra tabla vacía ni acciones obsoletas mientras carga o falla; reintenta y respeta revocación',async()=>{
    const lectura=signal(true);
    const roles=vi.fn().mockReturnValue(of(ok([])));
    const cerrar=vi.fn();
    let view:EmbeddedViewRef<unknown>|null=null;
    const dialogo={open:(template:TemplateRef<unknown>)=>{
      view=template.createEmbeddedView({});return {afterClosed:()=>NEVER,close:cerrar};
    }};
    TestBed.configureTestingModule({providers:[
      provideRouter([]),
      {provide:AuthService,useValue:{generacionSesion:signal(1),isAuthenticated:signal(true),sesionPlataforma:signal(true),capacidadesPlataforma:()=>of(ok([])),puedePlataforma:(m:string,a:string)=>m==='RolesPlataforma'&&a==='Ver'&&lectura()}},
      {provide:TenantContextService,useValue:{contextoVerificado:signal(null)}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>false}},
      {provide:AppAlertService,useValue:{confirmar:vi.fn(async()=>false),notificar:vi.fn(async()=>undefined)}},
      {provide:RolService,useValue:{getAllPlataforma:roles}},
      {provide:UsuarioService,useValue:{}},{provide:PermisoService,useValue:{}},{provide:EmpresaService,useValue:{}},
      {provide:SuscripcionSaaSService,useValue:{}},{provide:AuditoriaService,useValue:{}}
    ]});
    TestBed.overrideComponent(PlataformaComponent,{add:{providers:[{provide:MatDialog,useValue:dialogo}]}});
    const f=TestBed.createComponent(PlataformaComponent);f.detectChanges();await f.whenStable();f.detectChanges();
    const pendiente=new Subject<unknown>();roles.mockReturnValue(pendiente);
    f.componentInstance.abrirSeccion('roles');f.detectChanges();
    const modal=view as EmbeddedViewRef<unknown>|null;
    if(!modal)throw new Error('No se abrió el modal de sección');
    const el=modal.rootNodes.find(n=>n instanceof HTMLElement) as HTMLElement;
    modal.detectChanges();
    try{
      expect(el.textContent).toContain('Cargando información de plataforma');
      expect(el.textContent).not.toContain('No hay roles globales');
      expect(el.querySelector('[aria-label="Tabla de roles globales"]')).toBeNull();
      pendiente.error(new Error('detalle privado'));
      for(let i=0;i<20&&f.componentInstance.loading();i++)await Promise.resolve();
      await f.whenStable();f.detectChanges();modal.detectChanges();
      expect(el.querySelector('[role=alert]')).not.toBeNull();
      expect(el.querySelector('[role=alert]')?.textContent).toContain('No se confirmó la consulta');
      expect(el.querySelector('[aria-label="Reintentar consulta de plataforma"]')).not.toBeNull();
      expect(el.textContent).not.toContain('No hay roles globales');
      expect(el.textContent).not.toContain('detalle privado');
      roles.mockReturnValue(of(ok([])));
      await f.componentInstance.recargar();f.detectChanges();modal.detectChanges();
      expect(el.textContent).toContain('No hay roles globales');
      expect(el.querySelector('[role=alert]')).toBeNull();
      lectura.set(false);f.detectChanges();await f.whenStable();modal.detectChanges();
      expect(cerrar).toHaveBeenCalled();
      expect(el.querySelector('[aria-label="Tabla de roles globales"]')).toBeNull();
    }finally{modal.destroy();}
  });
});
