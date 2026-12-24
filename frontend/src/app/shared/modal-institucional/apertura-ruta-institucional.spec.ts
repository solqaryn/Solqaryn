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
  it('bloquea doble apertura, rechazo y registro que dejó de ser elegible',async()=>{
    const p=setup();p.confirmar.mockResolvedValueOnce(false);await p.abrir();expect(p.navegar).not.toHaveBeenCalled();
    let decidir!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));
    const pendiente=p.abrir();await p.abrir();expect(p.confirmar).toHaveBeenCalledTimes(2);p.registro.set(false);decidir(true);await pendiente;
    expect(p.navegar).not.toHaveBeenCalled();p.registro.set(true);await p.abrir();expect(p.navegar).toHaveBeenCalledTimes(1);
  });
  it('no acepta decisión de empresa anterior ni permiso retirado',async()=>{
    const p=setup();let decidir!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));
    const pendiente=p.abrir();p.permiso.set(false);decidir(true);await pendiente;
    expect(p.navegar).not.toHaveBeenCalled();p.permiso.set(true);
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));const siguiente=p.abrir();
    p.contexto.set({empresaId:2,usuarioId:2,rolId:3});decidir(true);await siguiente;await p.abrir();
    expect(p.confirmar).toHaveBeenCalledTimes(2);expect(p.navegar).not.toHaveBeenCalled();
  });
});
