import { cambioIdentidadEditorGuard } from '../../core/guards/identidad-editor.guard';
import { IdentidadEditorReuseStrategy } from '../../core/navigation/identidad-editor-reuse.strategy';
import { TestBed } from '@angular/core/testing';
import { Router, RouteReuseStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import { CompraFormComponent } from './compra-form.component';
import { CompraService } from '../../services/compra.service';
import { ProductoService } from '../../services/producto.service';
import { ProveedorService } from '../../services/proveedor.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { AlmacenService } from '../../services/almacen.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

describe('Identidad de borrador en navegación SPA de compras',()=>{
  const ok=(data:unknown)=>({success:true,data});
  const contexto={empresaId:1,usuarioId:2,rolId:3};
  const getById=vi.fn((id:number)=>of(ok({id,estado:'Borrador',proveedorId:3,proveedorNombre:'Proveedor QA',metodoPago:'EFECTIVO',estadoPago:'Pendiente',notas:'Borrador '+id,detalles:[{productoId:4,cantidad:1,costoUnitario:10}]})));
  const update=vi.fn(()=>of({success:false,data:null,message:'Ensayo de respuesta rechazada'})),create=vi.fn(),confirmar=vi.fn().mockResolvedValue(true);
  beforeEach(()=>{
    vi.clearAllMocks();confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[
      provideRouter([{path:'compras/:id/editar',component:CompraFormComponent,canDeactivate:[cambioIdentidadEditorGuard],data:{recrearPorIdentidad:true}}]),
      {provide:RouteReuseStrategy,useClass:IdentidadEditorReuseStrategy},
      {provide:CompraService,useValue:{getById,create,update,calcular:()=>of(ok({total:10,impuestosAplicados:[]})),buscarProductos:()=>of(ok([]))}},
      {provide:ProductoService,useValue:{getById:(id:number)=>of(ok({id,nombre:'Producto QA',activo:true,usaVariantes:false,variantes:[]}))}},
      {provide:ProveedorService,useValue:{buscar:()=>of(ok([]))}},
      {provide:MetodoPagoService,useValue:{getActivos:()=>of(ok([{codigo:'EFECTIVO',nombre:'Efectivo',activo:true,orden:1}]))}},
      {provide:AlmacenService,useValue:{getActivos:()=>of(ok([]))}},
      {provide:UbicacionAlmacenService,useValue:{getActivas:()=>of(ok([]))}},
      {provide:TenantContextService,useValue:{contextoVerificado:()=>contexto}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
      {provide:AppAlertService,useValue:{confirmar}}
    ]});
    TestBed.overrideComponent(CompraFormComponent,{set:{template:'<h1>Compra</h1>'}});
  });
  it('la URL B carga sólo el borrador B mediante Router real, sin persistir A',async()=>{
    const h=await RouterTestingHarness.create();
    const a=await h.navigateByUrl('/compras/7/editar',CompraFormComponent);
    expect(a.form.controls.notas.value).toBe('Borrador 7');
    a.form.controls.notas.setValue('A sin guardar');
    confirmar.mockResolvedValueOnce(false);
    expect(await TestBed.inject(Router).navigateByUrl('/compras/8/editar')).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/compras/7/editar');
    expect(a.form.controls.notas.value).toBe('A sin guardar');expect(getById.mock.calls.map(c=>c[0])).toEqual([7]);
    const b=await h.navigateByUrl('/compras/8/editar',CompraFormComponent);
    expect(b).not.toBe(a);
    expect(TestBed.inject(Router).url).toBe('/compras/8/editar');
    expect(b.form.controls.notas.value).toBe('Borrador 8');
    expect(getById.mock.calls.map(c=>c[0])).toEqual([7,8]);
    expect(update).not.toHaveBeenCalled();expect(create).not.toHaveBeenCalled();
    b.form.controls.notas.setValue('B autorizado');b.recalcular();await b.submit();
    expect(update).toHaveBeenCalledExactlyOnceWith(8,expect.objectContaining({notas:'B autorizado'}));expect(create).not.toHaveBeenCalled();
  });
  it('destruye la suscripción del borrador anterior; no muestra una respuesta tardía',async()=>{
    const h=await RouterTestingHarness.create();
    const pendiente=new Subject<ReturnType<typeof ok>>();getById.mockReturnValueOnce(pendiente as any);
    const a=await h.navigateByUrl('/compras/7/editar',CompraFormComponent);
    expect(a.loading()).toBe(true);expect(pendiente.observed).toBe(true);
    const b=await h.navigateByUrl('/compras/8/editar',CompraFormComponent);
    expect(pendiente.observed).toBe(false);
    pendiente.next(ok({id:7,notas:'Respuesta antigua'}));pendiente.complete();
    expect(b.form.controls.notas.value).toBe('Borrador 8');expect(update).not.toHaveBeenCalled();
  });

});
