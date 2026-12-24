import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { FacturaProveedorService } from '../../../services/factura-proveedor.service';
import { ProveedorService } from '../../../services/proveedor.service';
import { OrdenCompraService } from '../../../services/orden-compra.service';
import { FacturaProveedorFormComponent } from './facturas-proveedor.components';

function preparar(){
  const contexto=signal({empresaId:1,usuarioId:2,rolId:3});
  const permiso=signal(true);
  const confirmar=vi.fn().mockResolvedValue(true),create=vi.fn(()=>of({success:true,data:{id:17}})),update=vi.fn();
  const navegar=vi.fn(()=>Promise.resolve(true));
  TestBed.configureTestingModule({providers:[
    {provide:ActivatedRoute,useValue:{paramMap:of(convertToParamMap({}))}},
    {provide:Router,useValue:{navigate:navegar}},
    {provide:FacturaProveedorService,useValue:{create,update}},
    {provide:ProveedorService,useValue:{getActivos:()=>of({success:true,data:[]})}},
    {provide:OrdenCompraService,useValue:{}},
    {provide:PermisosRuntimeService,useValue:{puede:()=>permiso()}},
    {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
    {provide:AppAlertService,useValue:{confirmar}},
    {provide:MatSnackBar,useValue:{open:vi.fn()}}
  ]});
  const vm=TestBed.runInInjectionContext(()=>new FacturaProveedorFormComponent());vm.ngOnInit();
  vm.form.patchValue({proveedorId:1,ordenCompraId:2,numeroFactura:'FACT-QA',fechaEmisionUtc:'2026-12-24',moneda:'HNL'});
  vm.detallesOrden.set([{id:3} as any]);vm.agregar();
  vm.detalles.at(0).patchValue({ordenCompraDetalleId:3,cantidadFacturada:1,precioUnitario:10,descuento:0,impuesto:0});
  return {vm,confirmar,create,update,navegar,contexto,permiso};
}
describe('Confirmación institucional del borrador factura de proveedor',()=>{
  it('no envía ni navega si rechaza, y conserva los datos',async()=>{
    const {vm,confirmar,create,navegar}=preparar();confirmar.mockResolvedValueOnce(false);
    await vm.guardar();
    expect(confirmar).toHaveBeenCalledTimes(1);expect(create).not.toHaveBeenCalled();
    expect(navegar).not.toHaveBeenCalled();expect(vm.form.controls.numeroFactura.value).toBe('FACT-QA');
    expect(vm.guardando()).toBe(false);
  });
  it('acepta una sola operación, incluso con una segunda llamada mientras espera',async()=>{
    const {vm,confirmar,create,navegar}=preparar();
    let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=vm.guardar();await vm.guardar();expect(create).not.toHaveBeenCalled();expect(confirmar).toHaveBeenCalledTimes(1);
    aceptar(true);await pendiente;expect(create).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith(['/facturas-proveedor',17]);
  });
  it('rechaza una decisión obsoleta por permiso o borrador cambiado',async()=>{
    const {vm,confirmar,create,permiso}=preparar();
    let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=vm.guardar();permiso.set(false);aceptar(true);await pendiente;
    expect(create).not.toHaveBeenCalled();permiso.set(true);
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const segunda=vm.guardar();vm.form.controls.numeroFactura.setValue('OTRO');aceptar(true);await segunda;
    expect(create).not.toHaveBeenCalled();expect(vm.guardando()).toBe(false);
  });
  it('descarta solamente tras confirmación vigente y nunca escribe',async()=>{
    const p=preparar();p.vm.form.controls.observaciones.setValue('Borrador');
    p.confirmar.mockResolvedValueOnce(false);await p.vm.cancelar();
    expect(p.navegar).not.toHaveBeenCalled();expect(p.create).not.toHaveBeenCalled();expect(p.vm.form.controls.observaciones.value).toBe('Borrador');
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.vm.cancelar();await p.vm.cancelar();p.vm.form.controls.observaciones.setValue('Borrador nuevo');aceptar(true);await pendiente;
    expect(p.navegar).not.toHaveBeenCalled();expect(p.create).not.toHaveBeenCalled();
    await p.vm.cancelar();expect(p.navegar).toHaveBeenCalledTimes(1);expect(p.navegar).toHaveBeenCalledWith(['/facturas-proveedor']);expect(p.create).not.toHaveBeenCalled();
  });
});
