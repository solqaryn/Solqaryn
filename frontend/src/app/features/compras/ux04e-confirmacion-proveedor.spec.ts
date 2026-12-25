import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { DevolucionProveedorService } from '../../services/devolucion-proveedor.service';
import { NotaCreditoProveedorService } from '../../services/nota-credito-proveedor.service';
import { DevolucionProveedorDetailComponent } from './devoluciones-proveedor/devoluciones-proveedor.components';
import { NotaCreditoProveedorDetailComponent } from './notas-credito-proveedor/notas-credito-proveedor.components';

describe('UX04E confirmación de documentos de proveedor',()=>{
  const ctx=(empresaId:number):TenantContextoVerificado=>({empresaId,usuarioId:9,rolId:1,rolNombre:'QA',esAdministrador:true});
  const base={id:1,proveedorId:2,proveedorNombreSnapshot:'QA',moneda:'HNL',subtotalCredito:10,impuestoCredito:0,totalCredito:10,motivo:'QA',facturaProveedorId:3,fechaEmisionUtc:'2026-12-24T00:00:00Z',numeroNotaCredito:'QA-NOTA',numeroDevolucion:'QA-DEV',ordenCompraId:4,recepcionCompraId:5,detalles:[{id:1,productoId:6,recepcionCompraDetalleId:7,productoNombreSnapshot:'QA',cantidad:1,costoUnitarioSnapshot:10,impuestoUnitarioSnapshot:0,totalCredito:10}]};
  for(const tipo of ['devolucion','nota'] as const){
    function entorno(estado:1|2){
      const contexto=signal<TenantContextoVerificado|null>(ctx(1)),permiso=signal(true);
      const modal=vi.fn(),ejecutar=vi.fn(),anular=vi.fn();
      const ok=(e:1|2|3)=>({success:true,data:{...base,estado:e},message:'',errors:[]});
      const service={getById:vi.fn(()=>of(ok(estado))),confirmar:ejecutar,registrar:ejecutar,anular};
      ejecutar.mockReturnValue(of(ok(2)));anular.mockReturnValue(of(ok(3)));
      const param=convertToParamMap({id:'1'});
      TestBed.configureTestingModule({providers:[
        {provide:ActivatedRoute,useValue:{paramMap:of(param),snapshot:{paramMap:param}}},
        {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
        {provide:PermisosRuntimeService,useValue:{puede:()=>permiso()}},
        {provide:AppAlertService,useValue:{confirmar:modal}},
        {provide:MatSnackBar,useValue:{open:vi.fn()}},FormBuilder,
        {provide:DevolucionProveedorService,useValue:service},
        {provide:NotaCreditoProveedorService,useValue:service}
      ]});
      if(tipo==='devolucion'){
        const c=TestBed.runInInjectionContext(()=>new DevolucionProveedorDetailComponent());c.ngOnInit();c.motivoAnulacion='Motivo inicial';
        return {contexto,permiso,modal,ejecutar,anular,accion:()=>estado===1?c.confirmar():c.anular(),cambiarMotivo:()=>{c.motivoAnulacion='Otro motivo';},ocupado:c.actionBusy};
      }
      const c=TestBed.runInInjectionContext(()=>new NotaCreditoProveedorDetailComponent());c.ngOnInit();c.motivoAnulacion.setValue('Motivo inicial');
      return {contexto,permiso,modal,ejecutar,anular,accion:()=>estado===1?c.registrar(1):c.anular(1),cambiarMotivo:()=>c.motivoAnulacion.setValue('Otro motivo'),ocupado:c.actionBusy};
    }
    for(const estado of [1,2] as const){
      it(tipo+' '+estado+' rechaza sin escribir y acepta una sola vez',async()=>{
        const e=entorno(estado),escribir=estado===1?e.ejecutar:e.anular;
        e.modal.mockResolvedValueOnce(false);await e.accion();expect(escribir).not.toHaveBeenCalled();expect(e.ocupado()).toBe(false);
        let aceptar!:(r:boolean)=>void;
        e.modal.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const pending=e.accion();await e.accion();
        expect(e.ocupado()).toBe(true);expect(escribir).not.toHaveBeenCalled();aceptar(true);await pending;
        expect(escribir).toHaveBeenCalledTimes(1);expect(e.ocupado()).toBe(false);
        expect(escribir).toHaveBeenCalledWith(...(estado===1?[1]:[1,'Motivo inicial']));
      });
      it(tipo+' '+estado+' rechaza empresa o permiso cambiados durante el modal',async()=>{
        const e=entorno(estado),escribir=estado===1?e.ejecutar:e.anular;
        let aceptar!:(r:boolean)=>void;
        e.modal.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let pending=e.accion();
        e.permiso.set(false);aceptar(true);await pending;expect(escribir).not.toHaveBeenCalled();
        e.permiso.set(true);e.modal.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));pending=e.accion();
        e.contexto.set(ctx(2));aceptar(true);await pending;expect(escribir).not.toHaveBeenCalled();
      });
    }
    it(tipo+' exige exactamente el motivo confirmado',async()=>{
      const e=entorno(2);let aceptar!:(r:boolean)=>void;
      e.modal.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const pending=e.accion();e.cambiarMotivo();aceptar(true);await pending;
      expect(e.anular).not.toHaveBeenCalled();expect(e.ocupado()).toBe(false);
    });
  }
});
