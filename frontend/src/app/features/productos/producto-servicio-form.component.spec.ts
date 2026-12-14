import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import { TipoInventario } from '../../core/models/producto.model';
import { CategoriaService } from '../../services/categoria.service';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { ProductoFormComponent } from './producto-form.component';
describe('C07-01.M06.06 - alta privada de servicio sin inventario',()=>{
  let http: HttpTestingController;
  beforeEach(async()=>{
    await TestBed.configureTestingModule({
      imports:[ProductoFormComponent],
      providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),
        {provide:CategoriaService,useValue:{getActivas:()=>of({data:[]})}},
        {provide:CatalogoProductoService,useValue:{getActivos:()=>of({data:[]}),getAll:()=>of({data:[]})}}]
    }).compileComponents();
    http=TestBed.inject(HttpTestingController);
  });
  afterEach(()=>http.verify());
  it('envía servicio por ProductoService con precio/costo y sin variantes ni stock',()=>{
    const fixture=TestBed.createComponent(ProductoFormComponent);
    fixture.detectChanges();
    const c=fixture.componentInstance;
    c.form.controls.tipoInventario.setValue(TipoInventario.ServicioNoInventariable);
    c.form.patchValue({nombre:'Instalación',costoServicio:20,precioServicio:45});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#servicio-precios-title')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#producto-variantes-title')).toBeNull();
    c.submit();
    const req=http.expectOne(q=>q.method==='POST'&&q.url.endsWith('/productos'));
    const data=req.request.body as FormData;
    expect(data.get('TipoInventario')).toBe('3');
    expect(data.get('Cantidad')).toBe('0');
    expect(data.get('UmbralStockBajo')).toBe('0');
    expect(data.get('EsDestacado')).toBe('false');
    expect(data.get('Costo')).toBe('20');
    expect(data.get('Precio')).toBe('45');
    expect(data.get('Variantes[0].Cantidad')).toBeNull();
    req.flush({data:{}});
  });
  it('rechaza precio cero y mantiene validación física al regresar al tipo original',()=>{
    const fixture=TestBed.createComponent(ProductoFormComponent);
    fixture.detectChanges();
    const c=fixture.componentInstance;
    c.form.controls.tipoInventario.setValue(TipoInventario.ServicioNoInventariable);
    c.form.patchValue({nombre:'Servicio',costoServicio:0,precioServicio:0});
    c.submit();
    http.expectNone(q=>q.method==='POST');
    c.form.controls.tipoInventario.setValue(TipoInventario.MercaderiaVenta);
    expect(c.variantes.enabled).toBe(true);
    expect(c.form.invalid).toBe(true);
    c.submit();
    http.expectNone(q=>q.method==='POST');
  });
});
