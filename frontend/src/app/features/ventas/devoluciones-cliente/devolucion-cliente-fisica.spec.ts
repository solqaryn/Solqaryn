import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import type { ConfirmarDevolucionFisica } from '../../../core/models/devolucion-cliente.model';
import { DevolucionClienteService } from '../../../services/devolucion-cliente.service';
import { DevolucionClienteDetailComponent } from './devoluciones-cliente.components';

describe('Devolución física de cliente', () => {
  function preparar(modo: 'fisico' | 'documental' | 'sin-opciones') {
    const d={id:34,ventaId:18,estado:'Borrador',montoReferencia:200,fechaCreacion:'2026-01-01',
      detalles:[{id:7,ventaDetalleId:1,cantidad:2,montoReferencia:200,resolucion:'Cambio'}]};
    const lineas=[{detalleId:7,cantidad:2,almacenOrigen:'Bodega',ubicacionOrigen:'A-1',requiereTraza:true,
      partidas:[{partidaId:93,lote:'LOTE-ORIGEN',serie:null,cantidadRestante:2}]}];
    const envios: (ConfirmarDevolucionFisica | undefined)[]=[];
    TestBed.configureTestingModule({providers:[
      {provide:ActivatedRoute,useValue:{paramMap:of(convertToParamMap({id:34})),
        snapshot:{paramMap:convertToParamMap({id:34})}}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
      {provide:DevolucionClienteService,useValue:{
        getById:()=>of({success:true,data:d}),
        opcionesFisicas:()=>modo==='sin-opciones' ? throwError(()=>new Error('offline')) :
          of({success:true,data:{habilitada:modo==='fisico',lineas,cuarentenas:[{almacenId:77,nombre:'Cuarentena',ubicaciones:[]}]}}),
        confirmar:(_id:number,payload?:ConfirmarDevolucionFisica)=>{
          envios.push(payload);return of({success:true,data:{...d,estado:'Confirmada'}});
        }
      }}
    ]});
    const c=TestBed.runInInjectionContext(()=>new DevolucionClienteDetailComponent());
    c.ngOnInit();
    return {c,envios};
  }

  it('envía la misma partida repartida en apta y Cuarentena, solo tras cuadrar la cantidad',()=>{
    const {c,envios}=preparar('fisico');
    c.confirmar();
    expect(envios).toEqual([]);
    const l=c.opciones()!.lineas[0];
    c.agregarDestino(l);
    const [apta,cuarentena]=c.filasDetalle(l.detalleId);
    c.cambiarDisposicion(apta,'1');
    c.cambiarDisposicion(cuarentena,'2');
    apta.cantidad=1; cuarentena.cantidad=1; cuarentena.almacen=77;
    apta.partidas[93]=1;
    expect(c.payloadFisico()).toBeNull();
    cuarentena.partidas[93]=1;
    c.confirmarFisica();
    expect(envios).toEqual([{lineas:[
      {devolucionDetalleId:7,disposicion:1,cantidad:1,almacenCuarentenaId:null,ubicacionCuarentenaId:null,
        partidas:[{partidaSalidaId:93,cantidad:1}]},
      {devolucionDetalleId:7,disposicion:2,cantidad:1,almacenCuarentenaId:77,ubicacionCuarentenaId:null,
        partidas:[{partidaSalidaId:93,cantidad:1}]}
    ]}]);
  });

  it('conserva la confirmación documental solo cuando el servidor devuelve módulo deshabilitado',()=>{
    const {c,envios}=preparar('documental'); c.confirmar(); expect(envios).toEqual([undefined]);
  });

  it('no intenta confirmar si no puede leer las opciones',()=>{
    const {c,envios}=preparar('sin-opciones'); c.confirmar();
    expect(envios).toEqual([]); expect(c.opcionesError()).toContain('No se envió la confirmación');
  });
});
