import { TenantContextService } from '../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ProductoService } from '../../services/producto.service';
import { OrdenCompraService } from '../../services/orden-compra.service';
import { SolicitudCompraService } from '../../services/solicitud-compra.service';
import { ProveedorService } from '../../services/proveedor.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { OrdenCompraFormComponent } from './orden-compra-form.component';
import { SolicitudesCompraShellComponent } from '../solicitudes-compra/solicitudes-compra-shell.component';

describe('QA: recuperación de carga de editores de compra', () => {
  const contexto = {empresaId:1,usuarioId:2,rolId:3};
  const tenant = {contextoVerificado:()=>contexto};
  const ok = <T>(data:T) => ({ success:true, data, message:'', errors:[] });
  const rejected = <T>(data:T) => ({ success:false, data, message:'Rechazado', errors:[] });
  const product = { id:21, nombre:'Producto' };
  const provider = { id:11, nombre:'Proveedor' };
  const products = { getPaged:vi.fn(), getVariantes:vi.fn() };
  const providers = { getActivos:vi.fn() };
  const requests = { getPaged:vi.fn(), getById:vi.fn(), create:vi.fn(), update:vi.fn() };
  const orders = { getMonedaBase:vi.fn(), getById:vi.fn(), create:vi.fn(), update:vi.fn() };
  const confirmar=vi.fn().mockResolvedValue(true);
  const alertas={confirmar};
  const router = { navigate:vi.fn(async()=>true) };
  const permits = { puede:vi.fn(()=>true) };
  const route = {
    snapshot:{paramMap:convertToParamMap({})},
    queryParamMap:new BehaviorSubject(convertToParamMap({}))
  };
  const draft = {id:77,estado:'Borrador',proveedorId:11,moneda:'HNL',detalles:[]};
  let oc:OrdenCompraFormComponent;
  let sc:SolicitudesCompraShellComponent;
  beforeEach(()=>{
    TestBed.resetTestingModule();
    vi.resetAllMocks();confirmar.mockResolvedValue(true);
    permits.puede.mockReturnValue(true);
    route.snapshot.paramMap=convertToParamMap({});
    route.queryParamMap.next(convertToParamMap({}));
    products.getPaged.mockReturnValue(of(ok({items:[product],totalCount:1})));
    products.getVariantes.mockReturnValue(of(ok([])));
    providers.getActivos.mockReturnValue(of(ok([provider])));
    orders.getMonedaBase.mockReturnValue(of(ok({codigo:"HNL",decimales:2,legado:true})));
    requests.getPaged.mockReturnValue(of(ok({items:[],totalCount:0})));
    TestBed.configureTestingModule({providers:[FormBuilder,{provide:TenantContextService,useValue:tenant},{provide:PermisosRuntimeService,useValue:permits},{provide:AppAlertService,useValue:alertas}]});
    oc=TestBed.runInInjectionContext(()=>new OrdenCompraFormComponent(
      route as unknown as ActivatedRoute,router as unknown as Router,orders as unknown as OrdenCompraService,
      providers as unknown as ProveedorService,requests as unknown as SolicitudCompraService,products as unknown as ProductoService));
    sc=TestBed.runInInjectionContext(()=>new SolicitudesCompraShellComponent(requests as unknown as SolicitudCompraService,
      providers as unknown as ProveedorService,products as unknown as ProductoService,
      permits as unknown as PermisosRuntimeService,route as unknown as ActivatedRoute,
      router as unknown as Router,alertas as unknown as AppAlertService,tenant as unknown as TenantContextService));
  });
  afterEach(()=>{oc?.ngOnDestroy();sc?.ngOnDestroy(); TestBed.resetTestingModule();});

  it('orden: diferencia transporte, respuesta rechazada y recuperación de catálogos',async()=>{
    products.getPaged.mockReturnValueOnce(throwError(()=>new Error('transporte')))
      .mockReturnValueOnce(of(rejected({items:[product]})));
    oc.ngOnInit();
    expect(oc.loading()).toBe(false);
    expect(oc.editorError()).toBeTruthy();
    expect(oc.productos()).toEqual([]);
    await oc.guardar();expect(orders.create).not.toHaveBeenCalled();
    oc.recargarEditor();
    expect(oc.editorError()).toBeTruthy();
    expect(oc.proveedores()).toEqual([]);
    oc.recargarEditor();
    expect(oc.editorError()).toBeNull();
    expect(oc.productos()).toEqual([product]);
    expect(oc.proveedores()).toEqual([provider]);
    expect(oc.detalles.length).toBe(1);
  });

  it('orden: identidad de edición obligatoria y reintento sin convertirla en alta',async()=>{
    route.snapshot.paramMap=convertToParamMap({id:'77'});
    orders.getById.mockReturnValueOnce(of(ok({...draft,id:78}))).mockReturnValueOnce(of(ok(draft)));
    oc.ngOnInit();
    expect(oc.editando()).toBe(true);
    expect(oc.editorError()).toBeTruthy();
    await oc.guardar();expect(orders.update).not.toHaveBeenCalled();
    oc.recargarEditor();
    expect(oc.editorError()).toBeNull();
    expect(oc.ordenId()).toBe(77);
    expect(oc.form.controls.proveedorId.value).toBe(11);
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('orden: protege el intento pendiente y recupera el editor sin perder la clave',async()=>{
    oc.ngOnInit();
    oc.form.controls.proveedorId.setValue(provider.id);
    oc.detalles.at(0).controls.productoId.setValue(product.id);
    oc.productoCambiado(0);
    oc.agregarLinea();
    oc.detalles.at(1).controls.productoId.setValue(product.id);
    oc.productoCambiado(1);
    const before=oc.form.getRawValue();
    const pending=new Subject<ReturnType<typeof rejected>>();
    orders.create.mockReturnValueOnce(pending).mockReturnValueOnce(of(rejected(null)));
    await oc.guardar();
    expect(oc.saving()).toBe(true);
    expect(orders.create).toHaveBeenCalledTimes(1);
    const [payload,key]=orders.create.mock.calls[0];
    expect(key).toBeTruthy();
    oc.agregarLinea();oc.eliminarLinea(0);oc.productoCambiado(0);
    oc.reintentarVariantes(0);oc.recargarEditor();oc.volver();await oc.guardar();
    expect(oc.form.getRawValue()).toEqual(before);
    expect(oc.detalles.length).toBe(2);
    expect(products.getVariantes).toHaveBeenCalledTimes(2);
    expect(products.getPaged).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(orders.create).toHaveBeenCalledTimes(1);
    pending.next(rejected(null));pending.complete();
    expect(oc.saving()).toBe(false);
    expect(oc.error()).toBeTruthy();
    await oc.guardar();
    expect(orders.create).toHaveBeenCalledTimes(2);
    expect(orders.create.mock.calls[1]).toEqual([payload,key]);
    expect(oc.saving()).toBe(false);
    oc.eliminarLinea(1);
    expect(oc.detalles.length).toBe(1);
    await oc.volver();
    expect(router.navigate).toHaveBeenCalledWith(['/ordenes-compra']);
  });

  it('orden: un identificador inválido no abre ni guarda un documento nuevo',async()=>{
    route.snapshot.paramMap=convertToParamMap({id:'abc'});
    oc.ngOnInit();
    expect(oc.rutaInvalida).toBe(true);
    expect(oc.editorError()).toBeTruthy();
    oc.recargarEditor();await oc.guardar();
    expect(products.getPaged).not.toHaveBeenCalled();
    expect(orders.create).not.toHaveBeenCalled();
  });

  it('solicitud: fallo persistente de catálogo bloquea guardar y conserva borrador tras reintento',async()=>{
    providers.getActivos.mockReturnValueOnce(of(rejected([provider])))
      .mockReturnValueOnce(throwError(()=>new Error('transporte')));
    route.queryParamMap.next(convertToParamMap({modo:'nueva'}));
    sc.ngOnInit();
    expect(sc.modoFormulario()).toBe('nueva');
    expect(sc.catalogosError()).toBeTruthy();
    expect(sc.proveedores()).toEqual([]);
    sc.formNotas='Borrador conservado';
    await sc.guardar();expect(requests.create).not.toHaveBeenCalled();
    sc.cargarCatalogos();expect(sc.catalogosError()).toBeTruthy();
    sc.cargarCatalogos();
    expect(sc.catalogosError()).toBeNull();
    expect(sc.productos()).toEqual([product]);
    expect(sc.formNotas).toBe('Borrador conservado');
  });

  it('solicitud: recuperación del detalle conserva la intención de editar y verifica el id',()=>{
    const solicitud={id:77,numeroSolicitud:'SC-QA-77',estado:'Borrador',detalles:[],notas:'Original'};
    requests.getById.mockReturnValueOnce(of(ok({...solicitud,id:78}))).mockReturnValueOnce(of(ok(solicitud)));
    route.queryParamMap.next(convertToParamMap({detalle:'77',modo:'editar'}));
    sc.ngOnInit();
    expect(sc.detalle()).toBeNull();
    expect(sc.modoFormulario()).toBeNull();
    expect(sc.detalleError()).toBeTruthy();
    sc.recargarDetalle();
    expect(sc.modoFormulario()).toBe('editar');
    expect(sc.detalle()?.id).toBe(77);
    expect(sc.formNotas).toBe('Original');
  });

  it('solicitud: la respuesta cancelada no sustituye el catálogo recuperado',()=>{
    const previous=new Subject<{success:boolean;data:{items:typeof product[]};message:string;errors:unknown[]}>();
    products.getPaged.mockReturnValueOnce(previous);
    sc.cargarCatalogos();
    expect(sc.catalogosLoading()).toBe(true);
    sc.cargarCatalogos();
    previous.next(ok({items:[]}));previous.complete();
    expect(sc.catalogosLoading()).toBe(false);
    expect(sc.productos()).toEqual([product]);
  });

  it('orden: rechaza sin escritura y bloquea permiso revocado mientras decide',async()=>{
    oc.ngOnInit();oc.form.controls.proveedorId.setValue(provider.id);
    oc.detalles.at(0).controls.productoId.setValue(product.id);oc.productoCambiado(0);
    confirmar.mockResolvedValueOnce(false);await oc.guardar();
    expect(orders.create).not.toHaveBeenCalled();expect(oc.form.controls.proveedorId.value).toBe(provider.id);
    let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=oc.guardar();await oc.guardar();expect(orders.create).not.toHaveBeenCalled();
    permits.puede.mockReturnValue(false);aceptar(true);await pendiente;expect(orders.create).not.toHaveBeenCalled();
  });
});
