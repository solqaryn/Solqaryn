import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SerieExpedienteService, expedienteValido, archivoEvidenciaValido, ExpedienteSerie } from './serie-expediente.service';
import { environment } from '../../environments/environment';

describe('SerieExpedienteService',()=>{
 let api:SerieExpedienteService,http:HttpTestingController;
 const evento={empresaId:2,varianteId:3,serieId:4,loteId:null,partidaId:5,eventoId:6,etapa:14,transferenciaId:13,movimientoId:18,detalleOrigenId:7,recepcionId:8,recepcionDetalleId:7,numeroRecepcion:'QA',fechaEventoUtc:'2026-12-28T10:00:00Z'};
 const dto:ExpedienteSerie={serieId:4,loteId:null,serieVisible:'•••• 1234',estado:1,eventos:[evento],evidencias:[],puedeAnexar:true,puedeRetirar:true,siguienteDesdeEvento:null};
 beforeEach(()=>{TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});api=TestBed.inject(SerieExpedienteService);http=TestBed.inject(HttpTestingController);});
 afterEach(()=>http.verify());
 it('envía identidad exacta de serie y empresa sin URL externa',()=>{
  api.consultar(2,3,4,0,6).subscribe();
  const req=http.expectOne(r=>r.url===`${environment.apiUrl}/trazabilidad-inventario/variantes/3/series/4/expediente/empresas/2`);
  expect(req.request.params.get('eventoId')).toBe('6');req.flush({success:true,data:dto,message:'',errors:[]});
 });
 it('acepta traslado real y lote opcional; rechaza serie hermana y serial sin máscara',()=>{
  expect(expedienteValido(dto,2,3,4,null)).toBe(true);
  expect(expedienteValido(dto,9,3,4,null)).toBe(false);
  expect(expedienteValido(dto,2,3,99,null)).toBe(false);
  expect(expedienteValido({...dto,serieVisible:'SERIAL PRIVADO'},2,3,4,null)).toBe(false);
  expect(expedienteValido({...dto,eventos:[{...evento,serieId:99}]},2,3,4,null)).toBe(false);
 });
 it('rechaza formato, extensión e identidad inválidos',()=>{
  expect(archivoEvidenciaValido(new File(['x'],'a.svg',{type:'image/svg+xml'}))).toBe(false);
  expect(archivoEvidenciaValido(new File(['x'],'a.exe',{type:'application/pdf'}))).toBe(false);
  expect(archivoEvidenciaValido(new File(['%PDF'],'a.pdf',{type:'application/pdf'}))).toBe(true);
  expect(()=>api.archivo(2,3,4,6,'../ajeno')).toThrow();expect(()=>api.consultar(0,3,4)).toThrow();
 });
});
