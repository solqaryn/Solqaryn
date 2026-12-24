import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { AppAlertService } from '../alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AperturaRutaInstitucionalDirective } from './apertura-ruta-institucional.directive';

@Component({standalone:true,imports:[AperturaRutaInstitucionalDirective],
  template:'<button type="button" [appAperturaRutaInstitucional]="ruta()" moduloApertura="Compras" accionApertura="Editar">Editar</button>'})
class PruebaApertura { readonly ruta=signal<readonly (string|number)[]>(['/ordenes-compra',7,'editar']); }

describe('Apertura institucional de ruta',()=>{
  function setup(){
    const contexto=signal({empresaId:1,usuarioId:2,rolId:3}),permiso=signal(true);
    const confirmar=vi.fn().mockResolvedValue(true),navigateByUrl=vi.fn().mockResolvedValue(true);
    const router={createUrlTree:(c:readonly (string|number)[])=>c.join('/') as unknown as UrlTree,
      serializeUrl:(tree:UrlTree)=>tree as unknown as string,navigateByUrl};
    TestBed.configureTestingModule({imports:[PruebaApertura],providers:[
      {provide:Router,useValue:router},{provide:AppAlertService,useValue:{confirmar}},
      {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>permiso()}}
    ]});
    const fixture=TestBed.createComponent(PruebaApertura);fixture.detectChanges();
    const button=fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    return {contexto,permiso,confirmar,navigateByUrl,fixture,button};
  }
  it('rechaza y luego abre una única ruta sin solicitudes duplicadas',async()=>{
    const p=setup();p.confirmar.mockResolvedValueOnce(false);p.button.click();await p.fixture.whenStable();
    expect(p.navigateByUrl).not.toHaveBeenCalled();
    let decidir!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));
    p.button.click();p.button.click();expect(p.confirmar).toHaveBeenCalledTimes(2);expect(p.navigateByUrl).not.toHaveBeenCalled();
    decidir(true);await p.fixture.whenStable();expect(p.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/ordenes-compra/7/editar');
  });
  it('descarta decisiones obsoletas si cambian destino, empresa o permiso',async()=>{
    const p=setup();let decidir!:(v:boolean)=>void;
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));p.button.click();
    p.fixture.componentInstance.ruta.set(['/ordenes-compra',8,'editar']);p.fixture.detectChanges();decidir(true);await p.fixture.whenStable();
    expect(p.navigateByUrl).not.toHaveBeenCalled();
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));p.button.click();p.permiso.set(false);decidir(true);await p.fixture.whenStable();
    expect(p.navigateByUrl).not.toHaveBeenCalled();p.permiso.set(true);
    p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));p.button.click();p.contexto.set({empresaId:2,usuarioId:2,rolId:3});decidir(true);await p.fixture.whenStable();
    expect(p.navigateByUrl).not.toHaveBeenCalled();p.button.click();await p.fixture.whenStable();
    expect(p.confirmar).toHaveBeenCalledTimes(3);expect(p.navigateByUrl).not.toHaveBeenCalled();
  });
});
