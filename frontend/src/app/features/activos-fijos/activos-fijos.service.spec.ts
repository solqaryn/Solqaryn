import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivosFijosService } from './activos-fijos.service';
import { environment } from '../../../environments/environment';

describe('ActivosFijosService',()=>{
  let api:ActivosFijosService,http:HttpTestingController;
  beforeEach(()=>{TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});api=TestBed.inject(ActivosFijosService);http=TestBed.inject(HttpTestingController);});
  afterEach(()=>http.verify());
  it('pagina solo registros de empresa por ruta fija',()=>{
    api.pagina(2,1,20,'AF').subscribe();const r=http.expectOne(x=>x.url===environment.apiUrl+'/empresas/2/activos-fijos');
    expect(r.request.params.get('termino')).toBe('AF');expect(r.request.method).toBe('GET');r.flush({success:true,data:{items:[],page:1,pageSize:20,totalCount:0,totalPages:0}});
    expect(()=>api.pagina(0,1,20,'')).toThrow();
  });
  it('referencias por padre y seleccion exacta',()=>{
    api.referencias(3,'ubicaciones',7,9,'bodega').subscribe();const r=http.expectOne(x=>x.url===environment.apiUrl+'/empresas/3/activos-fijos/referencias/ubicaciones');
    expect(r.request.params.get('padre')).toBe('7');expect(r.request.params.get('seleccionado')).toBe('9');r.flush({success:true,data:{}});
  });
  it('archivo privado sin URL externa y sin identidad arbitraria',()=>{
    expect(()=>api.descargar(2,7,'../otro')).toThrow();
    const id='1'.repeat(32);api.descargar(2,7,id).subscribe();const r=http.expectOne(environment.apiUrl+'/activos-fijos/7/documentos/empresas/2/'+id+'/archivo');
    expect(r.request.responseType).toBe('blob');r.flush(new Blob(['test']));
  });
});
