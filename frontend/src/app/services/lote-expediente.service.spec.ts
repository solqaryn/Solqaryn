import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LoteExpedienteService, expedienteValido, archivoEvidenciaValido, ExpedienteLote } from './lote-expediente.service';
import { environment } from '../../environments/environment';

describe('LoteExpedienteService',()=>{
 let api:LoteExpedienteService,http:HttpTestingController;
 const evento={empresaId:2,varianteId:3,loteId:4,partidaId:5,eventoId:6,etapa:1,detalleOrigenId:7,recepcionId:8,recepcionDetalleId:7,numeroRecepcion:'QA',fechaEventoUtc:'2026-12-28T10:00:00Z'};
 const dto:ExpedienteLote={eventos:[evento],evidencias:[],puedeAnexar:true,puedeRetirar:true,siguienteDesdeEvento:null};
 beforeEach(()=>{TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});api=TestBed.inject(LoteExpedienteService);http=TestBed.inject(HttpTestingController);});
 afterEach(()=>http.verify());
 it('envía identidad de lote y empresa en ruta fechada, sin URL externa',()=>{
  api.consultar(2,3,4,0,6).subscribe();
  const req=http.expectOne(r=>r.url===`${environment.apiUrl}/trazabilidad-inventario/variantes/3/lotes/4/expediente/empresas/2`);
  expect(req.request.params.get('eventoId')).toBe('6');req.flush({success:true,data:dto,message:'',errors:[]});
 });
 it('rechaza identidad ajena y evento sin origen',()=>{
  expect(expedienteValido(dto,2,3,4,null)).toBe(true);
  expect(expedienteValido(dto,9,3,4,null)).toBe(false);
  expect(expedienteValido(dto,2,3,99,null)).toBe(false);
  expect(expedienteValido({...dto,eventos:[{...evento,detalleOrigenId:0}]},2,3,4,null)).toBe(false);
 });
 it('rechaza formatos y nombres no autorizados',()=>{
  expect(archivoEvidenciaValido(new File(['x'],'a.svg',{type:'image/svg+xml'}))).toBe(false);
  expect(archivoEvidenciaValido(new File(['x'],'a.exe',{type:'application/pdf'}))).toBe(false);
  expect(archivoEvidenciaValido(new File(['%PDF'],'a.pdf',{type:'application/pdf'}))).toBe(true);
 });
 it('no admite ruta o objeto de identidad inválida',()=>{
  expect(()=>api.archivo(2,3,4,6,'../ajeno')).toThrow();
  expect(()=>api.consultar(0,3,4)).toThrow();
 });
});
