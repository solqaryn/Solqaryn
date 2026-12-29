import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { HistorialComercialService, TIPOS_HISTORIAL, TipoHistorialComercial } from './historial-comercial.service';

describe('HistorialComercialService', () => {
  let service: HistorialComercialService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(HistorialComercialService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('consulta las ocho clases por ruta privada y no efectúa escrituras', () => {
    for (const tipo of TIPOS_HISTORIAL) {
      service.catalogo({ tipo, id: 4 }, 7).subscribe();
      const req = http.expectOne(`${environment.apiUrl}/historial-comercial/${tipo}/4/empresas/7`);
      expect(req.request.method).toBe('GET');
      req.flush({ success: true, data: { fuentes: [] } });
    }
  });
  it('envía únicamente filtros y límites válidos', () => {
    service.consultar({ tipo: 'proveedores', id: 4 }, 7, 'compras', 2, '2026-01-01', '2026-11-29').subscribe();
    const req = http.expectOne(r => r.url.endsWith('/historial-comercial/proveedores/4/empresas/7/compras'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('pagina')).toBe('2');
    expect(req.request.params.get('tamanoPagina')).toBe('20');
    expect(req.request.params.get('desde')).toBe('2026-01-01');
    expect(req.request.params.get('hasta')).toBe('2026-11-29');
    req.flush({ success: true, data: { pagina: 2, tamanoPagina: 20, hayMas: false, items: [] } });
    expect(() => service.catalogo({ tipo: '../usuarios' as TipoHistorialComercial, id: 4 }, 7)).toThrow();
    expect(() => service.catalogo({ tipo: 'proveedores', id: 4 }, 0)).toThrow();
    expect(() => service.consultar({ tipo: 'proveedores', id: 4 }, 7, 'compras', 0, '', '')).toThrow();
    expect(() => service.consultar({ tipo: 'proveedores', id: 4 }, 7, 'compras', 1, '2026-11-29', '2026-01-01')).toThrow();
  });
  it('distingue categoría original y no determinable sin alterar el modo actual', () => {
    const registro = { tipo: 'categorias' as const, id: 4 };
    for (const modo of ['origen', 'no-determinable'] as const) {
      service.consultar(registro, 7, 'compras', 1, '', '', 20, modo).subscribe();
      const req = http.expectOne(r => r.url.endsWith('/historial-comercial/categorias/4/empresas/7/compras'));
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('modoCategoria')).toBe(modo);
      req.flush({success:true,data:{pagina:1,tamanoPagina:20,hayMas:false,items:[],modoCategoria:modo}});
    }
    expect(() => service.consultar(registro, 7, 'existencias', 1, '', '', 20, 'origen')).toThrow();
    expect(() => service.consultar({tipo:'productos',id:4}, 7, 'compras', 1, '', '', 20, 'origen')).toThrow();
    http.expectNone(() => true);
  });
  it('conserva ubicación exacta y solicita descendientes sólo para ubicaciones', () => {
    const registro = {tipo:'ubicaciones-almacen' as const,id:4};
    service.consultar(registro,7,'movimientos',1,'','',20,'actual','exacto').subscribe();
    let req = http.expectOne(r=>r.url.endsWith('/historial-comercial/ubicaciones-almacen/4/empresas/7/movimientos'));
    expect(req.request.params.has('alcanceUbicacion')).toBe(false);
    req.flush({success:true,data:{pagina:1,tamanoPagina:20,hayMas:false,items:[],alcanceUbicacion:'exacto'}});
    service.consultar(registro,7,'movimientos',1,'','',20,'actual','descendientes').subscribe();
    req = http.expectOne(r=>r.url.endsWith('/historial-comercial/ubicaciones-almacen/4/empresas/7/movimientos'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('alcanceUbicacion')).toBe('descendientes');
    req.flush({success:true,data:{pagina:1,tamanoPagina:20,hayMas:false,items:[],alcanceUbicacion:'descendientes',jerarquiaConsultadaUtc:'2026-12-29T00:00:00Z'}});
    expect(()=>service.consultar({tipo:'almacenes',id:4},7,'movimientos',1,'','',20,'actual','descendientes')).toThrow();
    http.expectNone(()=>true);
  });
});
