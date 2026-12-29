import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ActivoCicloApi, EventoEntrada } from './activo-ciclo.service';
import { environment } from '../../../environments/environment';

describe('ActivoCicloApi',()=>{
  let api:ActivoCicloApi;let http:HttpTestingController;
  const base=environment.apiUrl+'/empresas/17/activos-fijos/42/ciclo';
  const dto:EventoEntrada={operacionId:'a'.repeat(32),version:2,tipo:5,fecha:'2026-12-29',motivo:'Reparación programada',sucursalId:null,almacenId:null,ubicacionAlmacenId:null,custodioUsuarioId:null,condicion:null,garantiaHasta:null,kilometros:null,horas:null,proximaFecha:null,proximosKilometros:null,proximasHoras:null,costo:null,documentoId:null};
  beforeEach(()=>{TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});api=TestBed.inject(ActivoCicloApi);http=TestBed.inject(HttpTestingController);});
  afterEach(()=>http.verify());
  it('consulta historial y estado sólo por empresa y activo',()=>{
    api.estado(17,42).subscribe();const s=http.expectOne(base);expect(s.request.method).toBe('GET');s.flush({success:true,data:{}});
    api.historial(17,42,2).subscribe();const h=http.expectOne(r=>r.url===base+'/historial'&&r.params.get('pagina')==='2');expect(h.request.method).toBe('GET');h.flush({success:true,data:{items:[]}});
  });
  it('separa la confirmación de disposición y conserva operación idempotente',()=>{
    api.registrar(17,42,dto).subscribe();const e=http.expectOne(base+'/eventos');expect(e.request.body).toEqual(dto);e.flush({success:true,data:{}});
    const baja={...dto,tipo:10,documentoId:'b'.repeat(32)};api.registrar(17,42,baja).subscribe();const b=http.expectOne(base+'/disposicion');expect(b.request.body).toEqual(baja);b.flush({success:true,data:{}});
  });
  it('rechaza identidades no válidas antes de red',()=>{expect(()=>api.estado(0,42)).toThrow();expect(()=>api.estado(17,-1)).toThrow();http.expectNone(()=>true);});
});
