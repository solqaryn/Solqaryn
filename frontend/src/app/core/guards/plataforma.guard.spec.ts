import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { firstValueFrom, of, throwError, isObservable } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { TenantContextService } from '../auth/tenant-context.service';
import { PermisosRuntimeService } from '../auth/permisos-runtime.service';
import { plataformaGuard } from './plataforma.guard';

describe('QA acceso global independiente',()=>{
 const capacidades=vi.fn(()=>of({success:true,data:['RolesPlataforma:Ver']}));
 const auth={isAuthenticated:vi.fn(()=>true),sesionPlataforma:vi.fn(()=>true),generacionSesion:vi.fn(()=>1),logout:vi.fn(),capacidadesPlataforma:capacidades};
 const tenant={limpiar:vi.fn()}; const permisos={limpiar:vi.fn()};const parseUrl=vi.fn(()=>({denegado:true}));
 const run=(permiso?:string)=>TestBed.runInInjectionContext(()=>plataformaGuard({data:permiso?{permisoPlataforma:permiso}:{}} as ActivatedRouteSnapshot,{} as RouterStateSnapshot));
 beforeEach(()=>{vi.clearAllMocks();auth.isAuthenticated.mockReturnValue(true);auth.sesionPlataforma.mockReturnValue(true);auth.generacionSesion.mockReturnValue(1);capacidades.mockReturnValue(of({success:true,data:['RolesPlataforma:Ver']}));TestBed.configureTestingModule({providers:[
  {provide:AuthService,useValue:auth},{provide:TenantContextService,useValue:tenant},
  {provide:PermisosRuntimeService,useValue:permisos},{provide:Router,useValue:{parseUrl}}
 ]});});
 it('autoriza sólo el grant global confirmado sin empresa',async()=>{const r=run();expect(isObservable(r)).toBe(true);if(isObservable(r))expect(await firstValueFrom(r)).toBe(true);expect(tenant.limpiar).toHaveBeenCalledOnce();expect(permisos.limpiar).toHaveBeenCalledOnce();expect(capacidades).toHaveBeenCalledOnce();});
 it.each([false,true])('rechaza dirección global sin la identidad correcta (autenticada=%s)',autenticada=>{auth.isAuthenticated.mockReturnValue(autenticada);auth.sesionPlataforma.mockReturnValue(false);run();expect(parseUrl).toHaveBeenCalledWith('/login');expect(capacidades).not.toHaveBeenCalled();});
 it('revoca una sesión global sin el grant vigente',async()=>{capacidades.mockReturnValueOnce(of({success:true,data:[]}));const r=run();if(isObservable(r))await firstValueFrom(r);expect(auth.logout).toHaveBeenCalledOnce();expect(parseUrl).toHaveBeenCalledWith('/login');});
 it('no exige configuración para entrar, pero protege su ruta directa',async()=>{const r=run('ConfiguracionPlataforma:Ver');if(isObservable(r))await firstValueFrom(r);expect(parseUrl).toHaveBeenCalledWith('/plataforma');expect(auth.logout).not.toHaveBeenCalled();});
 it('un error de servidor falla cerrado',async()=>{capacidades.mockReturnValueOnce(throwError(()=>({status:403})));const r=run();if(isObservable(r))await firstValueFrom(r);expect(auth.logout).toHaveBeenCalledOnce();expect(parseUrl).toHaveBeenCalledWith('/login');});
});
