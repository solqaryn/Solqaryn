import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { NotaCreditoProveedorService } from '../../../services/nota-credito-proveedor.service';
import { NotaCreditoProveedorFormComponent } from './notas-credito-proveedor.components';

const dto={id:7,numeroNotaCredito:'QA-54',estado:'Borrador',facturaProveedorId:3,devolucionProveedorId:null,
  fechaEmisionUtc:'2026-12-15T00:00:00Z',moneda:'HNL',subtotalCredito:25,impuestoCredito:0,motivo:'Ensayo'};
function registrar(id?:string){
  const params=new BehaviorSubject(convertToParamMap(id?{id}:{}));
  const contexto=signal({empresaId:1,usuarioId:2,rolId:3,rolNombre:'QA',esAdministrador:false});
  const create=vi.fn(),update=vi.fn(),getById=vi.fn(()=>of({success:true,data:dto}));
  const navigate=vi.fn(()=>Promise.resolve(true));
  const confirmar = vi.fn().mockResolvedValue(true);
  TestBed.configureTestingModule({providers:[
    {provide:AppAlertService,useValue:{confirmar}},
    {provide:ActivatedRoute,useValue:{paramMap:params,snapshot:{paramMap:params.value}}},
    {provide:Router,useValue:{navigate}},
    {provide:NotaCreditoProveedorService,useValue:{create,update,getById,consultarFacturaMoneda:vi.fn((id:number)=>of({success:true,data:{id,moneda:"HNL"}}))}},
    {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
    {provide:TenantContextService,useValue:{contextoVerificado:contexto}}
  ]});
  const vm=TestBed.runInInjectionContext(()=>new NotaCreditoProveedorFormComponent());
  vm.ngOnInit();TestBed.tick();
  return {confirmar,vm,create,update,getById,navigate,params,contexto};
}
function rellenar(vm:NotaCreditoProveedorFormComponent){
  vm.form.patchValue({numeroNotaCredito:'qa-54',facturaProveedorId:3,motivo:'Ensayo',subtotalCredito:25,fechaEmisionUtc:'2026-12-15'});
}
describe('QA lote 54 — nota de crédito de proveedor',()=>{
  it('rechaza fecha imposible, ID ajeno al contrato y crédito sin valor',async()=>{
    const {vm,create}=registrar();rellenar(vm);
    vm.form.controls.fechaEmisionUtc.setValue('2026-02-30');await vm.guardar();
    vm.form.controls.fechaEmisionUtc.setValue('2026-12-15');
    vm.form.controls.facturaProveedorId.setValue(3.5);await vm.guardar();
    vm.form.controls.facturaProveedorId.setValue(3);
    vm.form.controls.subtotalCredito.setValue(0);await vm.guardar();
    expect(create).not.toHaveBeenCalled();
    expect(vm.aviso()).toBe('Complete los datos requeridos.');
  });
  it('después de pérdida de respuesta, no admite cambiar los datos y sólo repite el mismo envío',async()=>{
    const {vm,create,navigate}=registrar();rellenar(vm);
    create.mockReturnValueOnce(throwError(()=>({status:503}))).mockReturnValueOnce(of({success:true,data:dto}));
    await vm.guardar();expect(navigate).not.toHaveBeenCalled();
    vm.form.controls.numeroNotaCredito.setValue('otro');await vm.guardar();
    expect(create).toHaveBeenCalledTimes(1);
    vm.form.controls.numeroNotaCredito.setValue('qa-54');await vm.guardar();
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
    expect(navigate).toHaveBeenLastCalledWith(['/notas-credito-proveedor',7]);
  });
  it('mantiene los datos y el aviso ante un rechazo del servidor',async()=>{
    const {vm,create,navigate}=registrar();rellenar(vm);
    create.mockReturnValueOnce(of({success:false,data:null}));await vm.guardar();
    expect(navigate).not.toHaveBeenCalled();
    expect(vm.form.controls.numeroNotaCredito.value).toBe('qa-54');
    expect(vm.aviso()).toBe('El servidor rechazó el guardado de la nota.');
  });
  it('verifica identidad tras PUT y exige relectura antes de un segundo envío incierto',async()=>{
    const {vm,update,getById,navigate}=registrar('7');
    update.mockReturnValueOnce(of({success:true,data:{...dto,id:99}}));
    await vm.guardar();expect(navigate).not.toHaveBeenCalled();
    expect(vm.requiereRelectura()).toBe(true);await vm.guardar();
    expect(update).toHaveBeenCalledTimes(1);
    vm.recargar();expect(getById).toHaveBeenCalledTimes(2);
    expect(vm.requiereRelectura()).toBe(false);
  });

  it('cancela sin escritura y no utiliza un borrador cambiado durante confirmación',async()=>{
    const {vm,create,confirmar}=registrar();rellenar(vm);
    confirmar.mockResolvedValueOnce(false);await vm.guardar();
    expect(create).not.toHaveBeenCalled();expect(vm.form.controls.numeroNotaCredito.value).toBe('qa-54');
    let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=vm.guardar();vm.form.controls.motivo.setValue('Borrador actualizado');aceptar(true);await pendiente;
    expect(create).not.toHaveBeenCalled();expect(vm.guardando()).toBe(false);
  });
  it('descarta solamente tras confirmación vigente y nunca escribe',async()=>{
    const p=registrar();p.vm.form.controls.motivo.setValue('Borrador');
    p.confirmar.mockResolvedValueOnce(false);await p.vm.cancelar();
    expect(p.navigate).not.toHaveBeenCalled();expect(p.create).not.toHaveBeenCalled();expect(p.vm.form.controls.motivo.value).toBe('Borrador');
    let aceptar!:(v:boolean)=>void;p.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=p.vm.cancelar();await p.vm.cancelar();p.vm.form.controls.motivo.setValue('Borrador nuevo');aceptar(true);await pendiente;
    expect(p.navigate).not.toHaveBeenCalled();expect(p.create).not.toHaveBeenCalled();
    await p.vm.cancelar();expect(p.navigate).toHaveBeenCalledTimes(1);expect(p.navigate).toHaveBeenCalledWith(['/notas-credito-proveedor']);expect(p.create).not.toHaveBeenCalled();
  });
});
