import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { environment } from '../../../environments/environment';
import { TiendaPublicacionCardComponent } from './tienda-publicacion-card.component';

describe('UX-03 publicación: confirmación, no reintento e identidad', () => {
  const ctx = signal<TenantContextoVerificado | null>(null), editar = signal(true);
  const alerts = { confirmar: vi.fn() };
  const endpoint = environment.apiUrl + '/empresa-configuracion/tenant/1/tienda-publicada';
  const registro = { slug: 'empresa-qa', publicada: false, subdominioHabilitado: false, dominioPropio: 'example.invalid',
    estadoDominio: 'pendiente', principal: 'slug', version: 'v1', desafioNombre: null, desafioValor: null };
  let http: HttpTestingController, c: TiendaPublicacionCardComponent;
  beforeEach(() => {
    ctx.set({ empresaId: 1, usuarioId: 2, rolId: 3, rolNombre: 'Operador', esAdministrador: false });
    editar.set(true); alerts.confirmar.mockReset().mockResolvedValue(true);
    TestBed.configureTestingModule({imports:[HttpClientTestingModule],providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide:PermisosRuntimeService,useValue:{puede:(_:string,a:string)=>a==='Ver'||editar()}},
      {provide:AppAlertService,useValue:alerts}
    ]});
    http=TestBed.inject(HttpTestingController);
    c=TestBed.runInInjectionContext(()=>new TiendaPublicacionCardComponent());
    TestBed.tick();
    http.expectOne(endpoint).flush({success:true,data:registro});
  });
  afterEach(()=>http.verify());

  it('rechaza guardar y verificar sin tráfico ni modificación del borrador',async()=>{
    c.slug='borrador-qa'; alerts.confirmar.mockResolvedValue(false);
    await c.guardar(); await c.verificar();
    http.expectNone(r=>r.method!=='GET');
    expect(c.slug).toBe('borrador-qa');
    expect(c.registro()).toEqual(registro);
    expect(alerts.confirmar).toHaveBeenCalledTimes(2);
  });
  it('envía una sola escritura tras aceptar y usa versión explícita',async()=>{
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    c.slug='cambio-qa'; const op=c.guardar(); await c.guardar(); http.expectNone(endpoint);
    aceptar(true); await Promise.resolve();
    const request=http.expectOne(endpoint); expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({slug:'cambio-qa',version:'v1',publicada:false});
    request.flush({success:true,data:{...registro,slug:'cambio-qa',version:'v2'}});
    await op; expect(c.registro()?.slug).toBe('cambio-qa');
  });
  it('no acepta confirmar con permisos revocados o borrador cambiado',async()=>{
    for(const cambiar of [()=>c.slug='otro-qa',()=>editar.set(false)]){
      let aceptar!:(v:boolean)=>void; alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
      const op=c.guardar(); cambiar(); aceptar(true); await op;
      http.expectNone(r=>r.method!=='GET');
    }
  });
  it('no ejecuta la verificación si cambia el contexto durante el diálogo',async()=>{
    let aceptar!:(v:boolean)=>void; alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=c.verificar();ctx.set({...ctx()!,empresaId:2});aceptar(true); await op;
    http.expectNone(r=>r.method!=='GET'); TestBed.tick();
    http.expectOne(environment.apiUrl+'/empresa-configuracion/tenant/2/tienda-publicada').flush({success:true,data:{...registro,slug:'otra-qa'}});
  });
  it('la verificación aceptada conserva versión y una respuesta incierta exige lectura',async()=>{
    const op=c.verificar();await Promise.resolve();
    const req=http.expectOne(endpoint+'/verificar');expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({version:'v1'});
    req.flush({}, {status:503,statusText:'No disponible'}); await op;
    expect(c.registro()).toBeNull(); await c.verificar(); http.expectNone(r=>r.method!=='GET');
    c.recargar(); http.expectOne(endpoint).flush({success:true,data:registro});
    expect(c.registro()?.version).toBe('v1');
  });
});
