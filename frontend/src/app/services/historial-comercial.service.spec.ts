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
});
