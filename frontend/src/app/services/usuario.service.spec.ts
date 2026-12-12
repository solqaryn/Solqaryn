import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UsuarioService } from './usuario.service';
import { environment } from '../../environments/environment';

describe('UsuarioService: parametros HTTP de paginacion', () => {
  let service: UsuarioService;
  let http: HttpTestingController;
  const url = environment.apiUrl + '/usuarios/paginado';
  const page = {success:true, message:'', errors:[],
    data:{items:[], page:1, pageSize:100, totalCount:0, totalPages:0}};
  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});
    service=TestBed.inject(UsuarioService); http=TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('omite busqueda undefined en la consulta inicial real de Angular', () => {
    service.getPaged({page:1,pageSize:100,search:undefined,sortBy:'NombreUsuario',sortDirection:'asc'})
      .subscribe(result=>expect(result).toEqual(page));
    const req=http.expectOne(r=>r.url===url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys().sort()).toEqual(['page','pageSize','sortBy','sortDirection']);
    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('100');
    expect(req.request.params.get('sortBy')).toBe('NombreUsuario');
    expect(req.request.params.get('sortDirection')).toBe('asc');
    expect(req.request.urlWithParams).not.toContain('undefined');
    req.flush(page);
  });
  it('omite parametros ausentes y busqueda compuesta solo por espacios', () => {
    service.getPaged({search:'   '}).subscribe();
    const req=http.expectOne(url);
    expect(req.request.params.keys()).toEqual([]);
    req.flush(page);
  });
  it('conserva la busqueda explicita y la segunda pagina sin alterarlas', () => {
    service.getPaged({page:2,pageSize:100,search:' QA + operador ',sortBy:'NombreUsuario',sortDirection:'desc'}).subscribe();
    const req=http.expectOne(r=>r.url===url);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('100');
    expect(req.request.params.get('search')).toBe('QA + operador');
    expect(req.request.params.get('sortDirection')).toBe('desc');
    req.flush({...page,data:{...page.data,page:2}});
  });
});
