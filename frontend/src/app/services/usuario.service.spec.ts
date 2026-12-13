import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UsuarioService } from './usuario.service';

describe('UsuarioService paginacion', () => {
  let service: UsuarioService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(UsuarioService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function flush(request: ReturnType<HttpTestingController['expectOne']>): void {
    request.flush({
      success: true, data: { items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 },
      message: '', errors: []
    });
  }

  it('omite filtros opcionales indefinidos en la consulta inicial', () => {
    service.getPaged({ page: 1, pageSize: 100, search: undefined, sortBy: undefined, sortDirection: undefined }).subscribe();
    const req = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/usuarios/paginado'));
    expect(req.request.params.keys()).toEqual(['page', 'pageSize']);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('100');
    flush(req);
  });

  it('conserva el texto de busqueda y orden solicitado', () => {
    service.getPaged({ page: 2, pageSize: 25, search: 'A&B + usuario', sortBy: 'NombreUsuario', sortDirection: 'desc' }).subscribe();
    const req = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/usuarios/paginado'));
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('25');
    expect(req.request.params.get('search')).toBe('A&B + usuario');
    expect(req.request.params.get('sortBy')).toBe('NombreUsuario');
    expect(req.request.params.get('sortDirection')).toBe('desc');
    flush(req);
  });

  it('omite la busqueda vacia pero no altera un texto explicito', () => {
    service.getPaged({ search: '' }).subscribe();
    const empty = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/usuarios/paginado'));
    expect(empty.request.params.keys()).toEqual([]);
    flush(empty);
    service.getPaged({ search: 'undefined' }).subscribe();
    const explicit = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/usuarios/paginado'));
    expect(explicit.request.params.get('search')).toBe('undefined');
    flush(explicit);
  });
});
