import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { TipoInventario } from '../../core/models/producto.model';
import { ClienteService } from '../../services/cliente.service';
import { CotizacionFormComponent } from './cotizaciones.components';
describe('C07-01.M06.06 - cotización comercial desde catálogo de servicios',()=>{
  let http: HttpTestingController;
  const snack=vi.fn();
  beforeEach(async()=>{
    snack.mockClear();
    TestBed.configureTestingModule({
      imports:[CotizacionFormComponent],
      providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),
        {provide:ClienteService,useValue:{getActivos:()=>of({data:[{id:1,nombre:'Cliente'}]})}},
        {provide:MatSnackBar,useValue:{open:snack}}]
    });
    // Override providers imported by the standalone component as well as the test injector.
    TestBed.overrideProvider(MatSnackBar,{useValue:{open:snack}});
    await TestBed.compileComponents();
    http=TestBed.inject(HttpTestingController);
  });
  afterEach(()=>http.verify());
  function cargar(){
    const f=TestBed.createComponent(CotizacionFormComponent);
    expect(f.debugElement.injector.get(MatSnackBar).open).toBe(snack);
    f.detectChanges();
    http.expectOne(q=>q.method==='GET'&&q.url.endsWith('/productos')).flush({data:{items:[
      {id:10,nombre:'Instalación',tipoInventario:TipoInventario.ServicioNoInventariable,cantidad:0,precio:75,activo:true},
      {id:11,nombre:'Insumo',tipoInventario:TipoInventario.InsumoAdministrativo,cantidad:1,precio:10,activo:true}
    ],totalCount:2}});
    f.detectChanges();
    const c=f.componentInstance;
    c.form.controls.clienteId.setValue(1);
    return c;
  }
  it('limpia la variante física previa y envía el servicio por el consumidor HTTP real',()=>{
    const c=cargar();
    c.detalles.at(0).patchValue({productoId:10,productoVarianteId:91,cantidad:2});
    c.producto(0,10);
    expect(c.detalles.at(0).get('productoVarianteId')?.value).toBeNull();
    expect(c.detalles.at(0).get('precioUnitario')?.value).toBe(75);
    c.guardar();
    const req=http.expectOne(q=>q.method==='POST'&&q.url.endsWith('/cotizaciones'));
    expect(req.request.body.detalles[0]).toMatchObject({productoId:10,productoVarianteId:null,cantidad:2,precioUnitario:75});
    req.flush({message:'Prueba de respuesta'},{status:400,statusText:'Bad Request'});
  });
  it('rechaza insumo y servicio con variante introducida fuera del selector',()=>{
    const c=cargar();
    c.detalles.at(0).patchValue({productoId:11,cantidad:1,precioUnitario:10});
    expect(c.form.valid).toBe(true);
    c.guardar();
    http.expectNone(q=>q.method==='POST');
    const mensaje='Hay un detalle no habilitado para cotización comercial. Revisa producto o servicio.';
    expect(snack).toHaveBeenNthCalledWith(1,mensaje,'Cerrar',{duration:5000});
    c.detalles.at(0).patchValue({productoId:10,productoVarianteId:91,cantidad:1,precioUnitario:75});
    expect(c.form.valid).toBe(true);
    c.guardar();
    http.expectNone(q=>q.method==='POST');
    expect(snack).toHaveBeenNthCalledWith(2,mensaje,'Cerrar',{duration:5000});
    expect(snack).toHaveBeenCalledTimes(2);
  });
});
