import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { SuscripcionSaaSService } from './suscripcion-saas.service';

describe('SuscripcionSaaSService', () => {
  let service: SuscripcionSaaSService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
    service = TestBed.inject(SuscripcionSaaSService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the verified tenant route to read subscription and filtered limits', () => {
    service.obtenerActual(7).subscribe();
    const current = http.expectOne(`${environment.apiUrl}/saas/tenants/7/suscripcion`);
    expect(current.request.method).toBe('GET');
    current.flush({ success: true, data: {}, message: '', errors: [] });

    service.obtenerLimites(7, ' USUARIOS ', 2, 25).subscribe();
    const limits = http.expectOne(req => req.url === `${environment.apiUrl}/saas/tenants/7/limites`);
    expect(limits.request.method).toBe('GET');
    expect(limits.request.params.get('clave')).toBe('USUARIOS');
    expect(limits.request.params.get('pagina')).toBe('2');
    expect(limits.request.params.get('tamanoPagina')).toBe('25');
    limits.flush({ success: true, data: { items: [], pagina: 2, tamanoPagina: 25, total: 0 }, message: '', errors: [] });
  });

  it('assigns plans only through the platform route with optimistic assignment verification',()=>{
    service.asignarPlanPlataforma(11,7).subscribe();
    const request=http.expectOne(`${environment.apiUrl}/saas/plataforma/empresas/11/plan`);
    expect(request.request.method).toBe('PUT');expect(request.request.body).toEqual({planId:7,suscripcionEsperadaId:null,verificarAsignacion:true});
    request.flush({success:true,data:{},message:'',errors:[]});
    service.obtenerModulos(11).subscribe();const modules=http.expectOne(`${environment.apiUrl}/saas/tenants/11/modulos`);
    expect(modules.request.method).toBe('GET');modules.flush({success:true,data:[],message:'',errors:[]});
  });

  it('gets a normalized module entitlement inside the verified tenant route', () => {
    const response = {
      success: true,
      data: {
        moduloClave: 'INVENTARIO',
        habilitado: true,
        motivo: 1,
        planId: 10,
        planCodigo: 'PRO'
      },
      message: '',
      errors: []
    };

    service.obtenerEntitlementModulo(17, ' inventario ').subscribe(res => expect(res).toEqual(response as any));

    const request = http.expectOne(`${environment.apiUrl}/saas/tenants/17/modulos/INVENTARIO/entitlement`);
    expect(request.request.method).toBe('GET');
    request.flush(response);
  });

  it('fails closed before HTTP when module key is empty', () => {
    expect(() => service.obtenerEntitlementModulo(17, '   ')).toThrowError('La clave del módulo es obligatoria.');
    http.expectNone(() => true);
  });

  it('fails closed before HTTP when tenant is invalid', () => {
    expect(() => service.obtenerActual(0)).toThrowError('Se requiere una empresa verificada.');
    expect(() => service.obtenerEntitlementModulo(0, 'VENTAS')).toThrowError('Se requiere una empresa verificada.');
    http.expectNone(() => true);
  });
});
