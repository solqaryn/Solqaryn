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
  it('abre una única ruta directamente sin confirmación',async()=>{
    const p=setup();
    let navegar!:(valor:boolean)=>void;p.navigateByUrl.mockReturnValueOnce(new Promise<boolean>(r=>navegar=r));
    p.button.click();p.button.click();
    await vi.waitFor(()=>expect(p.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/ordenes-compra/7/editar'));
    p.button.click();expect(p.navigateByUrl).toHaveBeenCalledTimes(1);navegar(true);await p.fixture.whenStable();
    expect(p.confirmar).not.toHaveBeenCalled();
  });
  it('descarta aperturas obsoletas si cambian destino, empresa o permiso',async()=>{
    const p=setup();p.button.click();
    p.fixture.componentInstance.ruta.set(['/ordenes-compra',8,'editar']);p.fixture.detectChanges();await new Promise(r=>setTimeout(r,5));await p.fixture.whenStable();
    expect(p.navigateByUrl).not.toHaveBeenCalled();
    p.button.click();p.permiso.set(false);await new Promise(r=>setTimeout(r,5));await p.fixture.whenStable();expect(p.navigateByUrl).not.toHaveBeenCalled();p.permiso.set(true);
    p.button.click();p.contexto.set({empresaId:2,usuarioId:2,rolId:3});await new Promise(r=>setTimeout(r,5));await p.fixture.whenStable();
    expect(p.navigateByUrl).not.toHaveBeenCalled();p.button.click();await p.fixture.whenStable();
    expect(p.confirmar).not.toHaveBeenCalled();expect(p.navigateByUrl).not.toHaveBeenCalled();
  });
});
