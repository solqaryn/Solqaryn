import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ActivoContableApi, ContratoContableEntrada, MovimientoContableEntrada } from './activo-contable.service';
import { environment } from '../../../environments/environment';

describe('ActivoContableApi',()=>{
  let api:ActivoContableApi;let http:HttpTestingController;
  const base=environment.apiUrl+'/empresas/17/activos-fijos/42/contabilidad';
  const contrato:ContratoContableEntrada={asientoAdquisicionId:11,cuentaActivoId:1,cuentaAcumuladaId:2,cuentaGastoDepreciacionId:3,cuentaPerdidaBajaId:4,metodo:1,inicio:'2026-01-01',vidaMeses:24,vidaUnidades:null,residual:200,perfilFiscalEsperadoId:7,referenciaRegla:'Regla autorizada',operacionId:'a'.repeat(32),versionActivo:1};
  const mov:MovimientoContableEntrada={fecha:'2026-12-29',motivo:'Movimiento QA',version:2,operacionId:'b'.repeat(32)};
  beforeEach(()=>{TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});api=TestBed.inject(ActivoContableApi);http=TestBed.inject(HttpTestingController);});
  afterEach(()=>http.verify());
  it('consulta contrato, opciones e historial delimitados por empresa y activo',()=>{
    api.obtener(17,42).subscribe();const c=http.expectOne(base);expect(c.request.method).toBe('GET');c.flush({success:true,data:null});
    api.opciones(17,42).subscribe();http.expectOne(base+'/opciones').flush({success:true,data:{}});
    api.historial(17,42,2).subscribe();const h=http.expectOne(r=>r.url===base+'/historial'&&r.params.get('pagina')==='2'&&r.params.get('tamano')==='20');expect(h.request.method).toBe('GET');h.flush({success:true,data:{items:[]}});
  });
  it('consulta cuentas y asientos mediante búsqueda acotada',()=>{
    api.referencias(17,42,'adquisicion','x'.repeat(120),3).subscribe();
    const r=http.expectOne(r=>r.url===base+'/referencias'&&r.params.get('clase')==='adquisicion'&&r.params.get('q')?.length===80&&r.params.get('pagina')==='3');
    expect(r.request.method).toBe('GET');r.flush({success:true,data:{items:[]}});
  });
  it('preserva la clave de operación, el método y el vínculo previo',()=>{
    api.contrato(17,42,contrato).subscribe();const c=http.expectOne(base+'/contrato');expect(c.request.method).toBe('POST');expect(c.request.body).toEqual(contrato);c.flush({success:true,data:{}});
    api.depreciar(17,42,{...mov,unidades:null}).subscribe();const d=http.expectOne(base+'/depreciacion');expect(d.request.body).toEqual({...mov,unidades:null});d.flush({success:true,data:{}});
  });
  it('separa baja y reversión sin pago o reactivación automática',()=>{
    api.baja(17,42,{...mov,eventoDisposicionId:81}).subscribe();const b=http.expectOne(base+'/baja');expect(b.request.body).toEqual({...mov,eventoDisposicionId:81});b.flush({success:true,data:{}});
    api.revertir(17,42,{...mov,eventoId:82}).subscribe();const r=http.expectOne(base+'/reversion');expect(r.request.body).toEqual({...mov,eventoId:82});r.flush({success:true,data:{}});
  });
  it('rechaza identidades inválidas antes de red',()=>{expect(()=>api.obtener(0,42)).toThrow();expect(()=>api.opciones(17,-1)).toThrow();expect(()=>api.contrato(17,1.5,contrato)).toThrow();http.expectNone(()=>true);});
});
