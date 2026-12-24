import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { DevolucionProveedorService } from '../../../services/devolucion-proveedor.service';
import { RecepcionCompraService } from '../../../services/recepcion-compra.service';
import { FacturaProveedorService } from '../../../services/factura-proveedor.service';
import { DevolucionProveedorFormComponent } from './devoluciones-proveedor.components';

const envelope = <T>(data: T) => ({ success:true, data, message:'', errors:[] });
const page = <T>(items: T[]) => envelope({items,page:1,pageSize:100,totalCount:items.length,totalPages:items.length?1:0});
const recepcion = (id: number, ordenCompraId: number) => ({
  id, ordenCompraId, estado: 'Recibida', detalles: [{id:id+20,cantidadAceptada:4}]
});
const devolucion = {id:17, ordenCompraId:31, recepcionCompraId:1, facturaProveedorId:8,
  estado:'Borrador', motivo:'Motivo de ensayo', observaciones:null, detalles:[{recepcionCompraDetalleId:21,cantidad:1}]};
function crear(id?: string) {
  const params = new BehaviorSubject(convertToParamMap(id ? {id} : {}));
  const empresa = signal({empresaId:1,usuarioId:2,rolId:4,rolNombre:'QA',esAdministrador:false});
  const crearApi = vi.fn();
  const editarApi = vi.fn();
  const leer = vi.fn(() => of(envelope(devolucion)));
  const navega = vi.fn(() => Promise.resolve(true));
  const getRecepcion = vi.fn((n:number) => of(envelope(recepcion(n, n+30))));
  const getCatalogo = vi.fn(() => of(page([recepcion(1,31),recepcion(2,32)])));
  const confirmar = vi.fn().mockResolvedValue(true);
  TestBed.configureTestingModule({providers:[
    {provide:AppAlertService,useValue:{confirmar}},
    {provide:ActivatedRoute,useValue:{paramMap:params,snapshot:{paramMap:params.value}}},
    {provide:Router,useValue:{navigate:navega}},
    {provide:TenantContextService,useValue:{contextoVerificado:empresa}},
    {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
    {provide:DevolucionProveedorService,useValue:{create:crearApi,update:editarApi,getById:leer}},
    {provide:RecepcionCompraService,useValue:{getPaged:getCatalogo,getById:getRecepcion}},
    {provide:FacturaProveedorService,useValue:{getPaged:()=>of(page([{id:8,ordenCompraId:31,estado:'Registrada'},{id:9,ordenCompraId:32,estado:'Registrada'}]))}}
  ]});
  const vm = TestBed.runInInjectionContext(() => new DevolucionProveedorFormComponent());
  vm.ngOnInit(); TestBed.tick();
  return {confirmar,vm,crearApi,editarApi,leer,navega,getRecepcion,empresa};
}
function seleccionar(vm: DevolucionProveedorFormComponent,id: number) {
  vm.form.controls.recepcionCompraId.setValue(id);
  vm.seleccionarRecepcion(id);
}
describe('QA lote 53 — formulario de devolución a proveedor', () => {
  it('descarta una respuesta de recepción anterior y conserva sólo la factura de la orden vigente',()=>{
    const {vm,getRecepcion}=crear();
    const vieja = new Subject<ReturnType<typeof envelope<ReturnType<typeof recepcion>>>>();
    getRecepcion.mockReturnValueOnce(vieja);
    seleccionar(vm,1); expect(vieja.observed).toBe(true);
    seleccionar(vm,2); expect(vieja.observed).toBe(false);
    vieja.next(envelope(recepcion(1,31)));
    expect(vm.lineas().map(l=>l.id)).toEqual([22]);
    expect(vm.facturasFiltradas().map(f=>f.id)).toEqual([9]);
  });
  it('repite el alta incierta con clave y carga idénticas y no navega en un rechazo',async()=>{
    const {vm,crearApi,navega}=crear();
    seleccionar(vm,1);
    vm.form.patchValue({facturaProveedorId:8,motivo:'Motivo de ensayo'});
    vm.detalle(0).get('cantidad')?.setValue(1);
    crearApi.mockReturnValueOnce(throwError(()=>({status:503})));
    crearApi.mockReturnValueOnce(of(envelope(devolucion)));
    await vm.guardar();
    expect(navega).not.toHaveBeenCalled();
    expect(vm.error()).toContain('No se confirmó');
    vm.form.controls.motivo.setValue('Otro motivo');
    await vm.guardar(); expect(crearApi).toHaveBeenCalledTimes(1);
    vm.form.controls.motivo.setValue('Motivo de ensayo');
    await vm.guardar();expect(crearApi).toHaveBeenCalledTimes(2);
    expect(crearApi.mock.calls[1]).toEqual(crearApi.mock.calls[0]);
    expect(crearApi.mock.calls[0][1]).toMatch(/^devolucion-proveedor:/);
    expect(navega).toHaveBeenLastCalledWith(['/devoluciones-proveedor',17]);
  });
  it('un sobre rechazado mantiene el borrador y no navega',async()=>{
    const {vm,crearApi,navega}=crear();
    seleccionar(vm,1);vm.form.patchValue({facturaProveedorId:8,motivo:'Motivo de ensayo'});
    vm.detalle(0).get('cantidad')?.setValue(1);
    crearApi.mockReturnValueOnce(of({success:false,data:null}));
    await vm.guardar();expect(vm.form.controls.motivo.value).toBe('Motivo de ensayo');
    expect(vm.error()).toContain('rechazó');expect(navega).not.toHaveBeenCalled();
  });
  it('bloquea otro PUT incierto hasta volver a leer el borrador',async()=>{
    const {vm,editarApi,leer,navega}=crear('17');
    editarApi.mockReturnValueOnce(of(envelope({...devolucion,id:18})));
    await vm.guardar();
    expect(editarApi).toHaveBeenCalledTimes(1);expect(navega).not.toHaveBeenCalled();
    expect(vm.requiereRelectura()).toBe(true);
    await vm.guardar();expect(editarApi).toHaveBeenCalledTimes(1);
    vm.recargar();expect(leer).toHaveBeenCalledTimes(2);
    expect(vm.requiereRelectura()).toBe(false);
  });

  it('rechaza el guardado antes de crear clave o enviar datos, preserva borrador y bloquea concurrencia',async()=>{
    const {vm,crearApi,confirmar}=crear();
    seleccionar(vm,1);vm.form.patchValue({facturaProveedorId:8,motivo:'Motivo de ensayo'});
    vm.detalle(0).get('cantidad')?.setValue(1);
    let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=vm.guardar();expect(vm.saving()).toBe(true);
    await vm.guardar();expect(confirmar).toHaveBeenCalledTimes(1);expect(crearApi).not.toHaveBeenCalled();
    aceptar(false);await pendiente;
    expect(vm.saving()).toBe(false);expect(vm.form.controls.motivo.value).toBe('Motivo de ensayo');
    expect(crearApi).not.toHaveBeenCalled();
  });
  it('descarta solamente tras confirmación vigente y nunca escribe',async()=>{
    const p=crear();p.vm.form.controls.motivo.setValue('Borrador');
    p.confirmar.mockResolvedValueOnce(false);await p.vm.volver();
    expect(p.navega).not.toHaveBeenCalled();expect(p.crearApi).not.toHaveBeenCalled();expect(p.vm.form.controls.motivo.value).toBe('Borrador');
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.vm.volver();await p.vm.volver();p.vm.form.controls.motivo.setValue('Borrador nuevo');aceptar(true);await pendiente;
    expect(p.navega).not.toHaveBeenCalled();expect(p.crearApi).not.toHaveBeenCalled();
    await p.vm.volver();expect(p.navega).toHaveBeenCalledTimes(1);expect(p.navega).toHaveBeenCalledWith(['/devoluciones-proveedor']);expect(p.crearApi).not.toHaveBeenCalled();
  });
});
