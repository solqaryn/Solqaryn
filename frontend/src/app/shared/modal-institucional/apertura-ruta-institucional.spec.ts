import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AppAlertService } from '../alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { crearAperturaRutaInstitucional } from './apertura-ruta-institucional';

describe('Apertura de editor desde una lista',()=>{
  function setup(){
    const contexto=signal({empresaId:1,usuarioId:2,rolId:3}), permiso=signal(true), registro=signal(true);
    const confirmar=vi.fn().mockResolvedValue(true),navegar=vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>permiso()}},
      {provide:AppAlertService,useValue:{confirmar}}
    ]});
    const apertura=TestBed.runInInjectionContext(()=>crearAperturaRutaInstitucional('Compras'));
    const abrir=()=>apertura.abrir('Editar',()=>registro(),navegar);
    return {contexto,permiso,registro,confirmar,navegar,apertura,abrir};
  }
  it('abre directamente con permiso y registro vigente, sin confirmación ni doble navegación',async()=>{
    const p=setup();let resolver!:(v:boolean)=>void;
    p.navegar.mockReturnValueOnce(new Promise<boolean>(r=>resolver=r));
    const pendiente=p.abrir();await p.abrir();expect(p.navegar).toHaveBeenCalledTimes(1);
    resolver(true);await pendiente;expect(p.confirmar).not.toHaveBeenCalled();
    p.registro.set(false);await p.abrir();expect(p.navegar).toHaveBeenCalledTimes(1);
  });
  it('rechaza contexto o permiso cambiado antes de navegar',async()=>{
    const p=setup();const pendiente=p.abrir();p.permiso.set(false);await pendiente;
    expect(p.navegar).not.toHaveBeenCalled();p.permiso.set(true);
    const siguiente=p.abrir();p.contexto.set({empresaId:2,usuarioId:2,rolId:3});await siguiente;await p.abrir();
    expect(p.confirmar).not.toHaveBeenCalled();expect(p.navegar).not.toHaveBeenCalled();
  });
});
