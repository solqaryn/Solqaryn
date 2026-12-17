import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { RecepcionCompraService } from '../../services/recepcion-compra.service';
import { ConfirmarRecepcionDialogComponent, RecepcionCompraDetailComponent } from './recepcion-compra-detail.component';
import { AnularDialogComponent } from '../../shared/anular-dialog.component';

describe('QA-UI-04: textos de diálogo en recepción', () => {
  for(const [estado, accion, dialog, message] of [
    [1, 'confirmar', ConfirmarRecepcionDialogComponent, "Al confirmar, la cantidad aceptada se agregará al inventario. Esta acción quedará registrada."],
    [2, 'anular', AnularDialogComponent, "Al anular, se revertirá el ingreso al inventario. Indica el motivo obligatorio:"]
  ] as const){
    it('muestra la consecuencia de '+accion+' sin escribir al cancelar', () => {
      const record={id:81,numeroRecepcion:'QA-R-81',ordenCompraId:90,estado,cantidadRecibidaTotal:2,cantidadAceptadaTotal:2,cantidadDanadaTotal:0,cantidadFaltanteTotal:0,cantidadSobranteTotal:0,detalles:[]};
      const servicio={getById:vi.fn(()=>of({success:true,data:record})),confirmar:vi.fn(),anular:vi.fn()};
      const abrir=vi.fn(()=>({close:vi.fn(),afterClosed:()=>of(undefined)}));
      TestBed.configureTestingModule({providers:[
        {provide:ActivatedRoute,useValue:{paramMap:of(convertToParamMap({id:'81'}))}},
        {provide:Router,useValue:{navigate:vi.fn()}},
        {provide:RecepcionCompraService,useValue:servicio},
        {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
        {provide:MatDialog,useValue:{open:abrir}}
      ]});
      const component=TestBed.runInInjectionContext(()=>new RecepcionCompraDetailComponent());
      component.ngOnInit();
      component[accion]();
      expect(abrir).toHaveBeenCalledExactlyOnceWith(dialog,expect.objectContaining({data:expect.objectContaining({message})}));
      expect(servicio.confirmar).not.toHaveBeenCalled();
      expect(servicio.anular).not.toHaveBeenCalled();
      expect(component.procesando()).toBe(false);
    });
  }
});
