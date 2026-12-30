import { CxpSolicitud } from './cxp-solicitud';
import { TenantContextService, type TenantContextoVerificado } from '../../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CuentasPorPagarComponent } from './cuentas-por-pagar.component';
import { CuentaBancariaService } from '../../../core/services/cuenta-bancaria.service';
import { CuentasPorPagarService } from '../../../core/services/cuentas-por-pagar.service';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import type { ApiResponse, PagedResult } from '../../../core/models/api-response.model';
import type { AplicarCuentaPorPagarDto, CuentaPorPagarDto } from '../../../core/models/cuenta-por-pagar.model';

const fecha='2026-12-03T00:00:00Z';
const row=(id=1,overrides:Partial<CuentaPorPagarDto>={}):CuentaPorPagarDto=>({
  id,facturaProveedorId:id+10,proveedorId:3,moneda:'HNL',condicionPago:2,fechaEmisionUtc:fecha,
  fechaVencimientoUtc:'2027-01-03T00:00:00Z',montoOriginal:100,montoAplicado:0,saldo:100,estado:1,aplicaciones:[],...overrides
});
const ok=<T>(data:T):ApiResponse<T>=>({success:true,data,message:'',errors:[]});
const pag=(items:CuentaPorPagarDto[],page=1,pageSize=20,totalCount=items.length):ApiResponse<PagedResult<CuentaPorPagarDto>>=>
  ok({items,page,pageSize,totalCount,totalPages:Math.ceil(totalCount/pageSize)});
const applied=(dto:AplicarCuentaPorPagarDto):CuentaPorPagarDto=>row(1,{
  estado:2,montoAplicado:dto.monto,saldo:100-dto.monto,aplicaciones:[{id:4,tipo:dto.tipo,monto:dto.monto,
    idempotencyKey:dto.idempotencyKey,referenciaExterna:dto.referenciaExterna,
    fechaAplicacionUtc:dto.fechaAplicacionUtc,revertida:false}]
});

describe('CuentasPorPagar: integridad de lectura y recuperación de operaciones',()=>{
  let c:CuentasPorPagarComponent;
  const cuentaFx={cotizarDocumentoFx:vi.fn()};
  const service={buscar:vi.fn(),getById:vi.fn(),generar:vi.fn(),aplicar:vi.fn(),revertirAplicacion:vi.fn(),anular:vi.fn()};
  const grant=signal(true);
  const contexto=signal<TenantContextoVerificado|null>(null);
  const tenant=(empresaId:number):TenantContextoVerificado=>({empresaId,usuarioId:9,rolId:1,rolNombre:'QA',esAdministrador:true});
  const permissions={puede:vi.fn()};
  const alerts={confirmar:vi.fn(),solicitarTexto:vi.fn()};
  beforeEach(()=>{
    vi.resetAllMocks();
    // El contrato criptográfico real se verifica en Chromium. En esta unidad aislamos
    // la dependencia WebCrypto sin colapsar cargas diferentes en una misma huella.
    const huellas = new Map<string,string>();
    vi.spyOn(CxpSolicitud,'huella').mockImplementation(async dto=>{
      const carga=JSON.stringify([dto.tipo,dto.monto,dto.referenciaExterna??null,dto.cuentaBancariaOrigenId??null,dto.cajaSesionOrigenId??null,dto.conversion??null]);
      if(!huellas.has(carga))huellas.set(carga,(huellas.size+1).toString(16).padStart(64,'0'));
      return huellas.get(carga)!;
    });
    sessionStorage.clear();
    grant.set(true);
    contexto.set(tenant(1));
    permissions.puede.mockImplementation(()=>grant());
    alerts.confirmar.mockResolvedValue(true);
    alerts.solicitarTexto.mockResolvedValue('Motivo QA');
    service.buscar.mockReturnValue(of(pag([row(1),row(2)])));
    service.getById.mockImplementation((id:number)=>of(ok(row(id))));
    TestBed.configureTestingModule({providers:[
      {provide:CuentasPorPagarService,useValue:service},{provide:CuentaBancariaService,useValue:cuentaFx},
      {provide:PermisosRuntimeService,useValue:permissions},
      {provide:AppAlertService,useValue:alerts},{provide:TenantContextService,useValue:{contextoVerificado:contexto}}
    ]});
    c=TestBed.runInInjectionContext(()=>new CuentasPorPagarComponent());
    c.ngOnInit();
  });

  afterEach(()=>vi.restoreAllMocks());

  it('FX: no aplica sin cotización y rechaza recotización implícita tras alterar importe',async()=>{
    c.seleccionar(1);c.aplicacion={tipo:1,monto:50,referenciaExterna:'QA'};
    c.seleccionarDestino({cuenta:7,monedaCuenta:'USD'});
    await c.registrarAplicacion();expect(service.aplicar).not.toHaveBeenCalled();
    cuentaFx.cotizarDocumentoFx.mockReturnValue(of({tasaId:4,revision:2,origenEspecificacionId:1,codigoOrigen:'HNL',destinoEspecificacionId:2,codigoDestino:'USD',importeOrigen:'50',importeDestino:'2',importeBase:'50',tasa:'0.04',fuenteId:1,venceUtc:new Date(Date.now()+60000).toISOString()}));
    c.cotizarFx();expect(c.vistaFxVigente()).toBe(true);
    c.aplicacion.monto=51;c.invalidarFx();
    await c.registrarAplicacion();expect(service.aplicar).not.toHaveBeenCalled();
  });
  it('FX: recuperación de aplicación pendiente exige recibo nativo de esa clave',()=>{
    const clave='c1d2e3f4-1234-4234-8234-123456789012';
    const conversion={tasaId:4,revision:2,importeDestinoEsperado:'2'};
    CxpSolicitud.guardar(contexto()!,1,{clave,fecha:'0001-01-01T00:00:00Z',huella:'a'.repeat(64),conversion,monedaCuenta:'USD'},null);
    const dto:AplicarCuentaPorPagarDto={tipo:1,monto:50,idempotencyKey:clave,fechaAplicacionUtc:fecha,conversion};
    const pendiente=applied(dto);
    service.getById.mockReturnValueOnce(of(ok(pendiente)));c.seleccionar(1);
    expect(c.aplicacionPendiente(1)).toBe(true);
    const recibo={pagoId:4,tasaId:4,revision:2,fuenteId:3,codigoOrigen:'HNL',codigoDestino:'USD',importeBase:'50',importeNativo:'2',tasa:'0.04',fechaOperacionUtc:fecha};
    service.getById.mockReturnValueOnce(of(ok({...pendiente,aplicaciones:[{...pendiente.aplicaciones[0],liquidacionFx:recibo}]})));
    c.seleccionar(1);expect(c.aplicacionPendiente(1)).toBe(false);
  });
  it('rechaza metadatos, duplicados, saldos y filas inválidos sin exponer datos y recupera',()=>{
    const valid=pag([row()]);
    for(const response of [
      {...valid,success:false},pag([row()],2),pag([row()],1,10),pag([row()],1,20,2),
      pag([row(),row()]),pag([row(0)]),pag([row(1,{saldo:101})]),
      pag([row(1,{saldo:Number.NaN})]),pag([row(1,{proveedorId:0})]),
      {...valid,data:{...valid.data,totalPages:2}},pag([row(1,{aplicaciones:null!})])
    ]){
      service.buscar.mockReturnValueOnce(of(response));c.cargar();
      expect(c.listError()).toBe(true);expect(c.items()).toEqual([]);expect(c.total()).toBe(0);
      expect(c.seleccionada()).toBeNull();expect(c.loading()).toBe(false);
    }
    c.cargar();expect(c.listError()).toBe(false);expect(c.items()).toEqual([row(1),row(2)]);
  });

  it('normaliza los filtros enviados y bloquea filtros inválidos antes del GET',()=>{
    service.buscar.mockClear();
    for(const proveedorId of [0,-1,1.5,2147483648]){
      c.filtro.proveedorId=proveedorId;c.aplicarFiltros();expect(c.listError()).toBe(true);
    }
    c.filtro.proveedorId=null;c.filtro.moneda='HN';c.aplicarFiltros();
    expect(service.buscar).not.toHaveBeenCalled();
    c.filtro.moneda=' hnl ';c.filtro.proveedorId=3;c.aplicarFiltros();
    expect(service.buscar).toHaveBeenLastCalledWith(expect.objectContaining({page:1,moneda:'HNL',proveedorId:3}));
    expect(c.items()).toHaveLength(2);
    service.buscar.mockReturnValueOnce(of(pag([row(1,{proveedorId:4})])));c.cargar();
    expect(c.listError()).toBe(true);
    c.limpiarFiltros();expect(c.items()).toHaveLength(2);expect(c.filtro.proveedorId).toBeUndefined();
  });

  it('pagina usando filtros aplicados, no el borrador, y cancela respuestas antiguas',()=>{
    service.buscar.mockReturnValueOnce(of(pag(Array.from({length:20},(_,i)=>row(i+1)),1,20,21)));
    c.cargar();service.buscar.mockClear();
    for(const pageIndex of [-1,0.5,2,NaN])c.cambiarPagina({pageIndex,pageSize:20,length:21});
    expect(service.buscar).not.toHaveBeenCalled();
    c.filtro.proveedorId=99;
    const previous=new Subject<ApiResponse<PagedResult<CuentaPorPagarDto>>>();
    service.buscar.mockReturnValueOnce(previous);
    c.cambiarPagina({pageIndex:1,pageSize:20,length:21});
    expect(service.buscar).toHaveBeenLastCalledWith(expect.objectContaining({page:2,moneda:null}));
    expect(service.buscar.mock.lastCall![0].proveedorId).toBeUndefined();
    expect(c.loading()).toBe(true);
    c.limpiarFiltros();expect(previous.observed).toBe(false);
    previous.next(pag([row(21)],2,20,21));previous.complete();
    expect(c.items()).toEqual([row(1),row(2)]);
  });

  it('limpia el detalle anterior, cancela lecturas y exige identidad exacta',()=>{
    const previous=new Subject<ApiResponse<CuentaPorPagarDto>>();
    service.getById.mockReturnValueOnce(previous);c.seleccionar(1);
    expect(c.detalleLoading()).toBe(true);
    c.seleccionar(2);expect(previous.observed).toBe(false);
    previous.next(ok(row(1)));previous.complete();expect(c.seleccionada()?.id).toBe(2);
    service.getById.mockReturnValueOnce(of(ok(row(2))));c.seleccionar(1);
    expect(c.seleccionada()).toBeNull();expect(c.detalleError()).toContain('No fue posible');
    service.getById.mockReturnValueOnce(of(ok(row(1,{facturaProveedorId:999}))));c.reintentarDetalle();
    expect(c.seleccionada()).toBeNull();
    service.getById.mockReturnValueOnce(throwError(()=>({status:503})));c.reintentarDetalle();
    expect(c.detalleError()).toBeTruthy();c.reintentarDetalle();
    expect(c.seleccionada()?.id).toBe(1);expect(c.detalleError()).toBe('');
    c.cargar();expect(c.seleccionada()).toBeNull();
  });

  it('revoca la información y bloquea lecturas y operaciones sin permiso',async()=>{
    c.seleccionar(1);permissions.puede.mockReturnValue(false);
    service.buscar.mockClear();service.getById.mockClear();c.cargar();
    expect(c.items()).toEqual([]);expect(c.seleccionada()).toBeNull();expect(c.listError()).toBe(true);
    c.seleccionar(1);await c.generar();await c.registrarAplicacion();
    expect(service.buscar).not.toHaveBeenCalled();expect(service.getById).not.toHaveBeenCalled();
    expect(service.generar).not.toHaveBeenCalled();expect(service.aplicar).not.toHaveBeenCalled();
  });

  it('valida generación y bloquea nuevas operaciones y navegación durante la solicitud',async()=>{
    c.generacion={facturaProveedorId:1.5,condicionPago:2,fechaVencimiento:'2027-01-03'};
    await c.generar();c.generacion.facturaProveedorId=11;c.generacion.fechaVencimiento='2027-02-31';
    await c.generar();expect(service.generar).not.toHaveBeenCalled();
    c.generacion.fechaVencimiento='2027-01-03';
    const pending=new Subject<ApiResponse<CuentaPorPagarDto>>();
    service.generar.mockReturnValueOnce(pending);await c.generar();await c.generar();
    service.getById.mockClear();service.buscar.mockClear();c.seleccionar(2);c.cargar();
    expect(service.generar).toHaveBeenCalledTimes(1);
    expect(service.getById).not.toHaveBeenCalled();expect(service.buscar).not.toHaveBeenCalled();
    pending.next(ok(row(2)));pending.complete();
    expect(c.generating()).toBe(false);expect(c.seleccionada()).toBeNull();
    expect(alerts.confirmar).toHaveBeenCalled();
  });

  it('reintenta una aplicación no confirmada con exactamente la misma clave y carga',async()=>{
    c.seleccionar(1);c.aplicacion={tipo:1,monto:10,referenciaExterna:' QA '};
    service.aplicar.mockReturnValueOnce(throwError(()=>({status:503})));
    await c.registrarAplicacion();
    const original=service.aplicar.mock.calls[0][1] as AplicarCuentaPorPagarDto;
    expect(c.seleccionada()).toBeNull();expect(c.detalleError()).toContain('No se pudo confirmar');
    expect(c.listaDesactualizada()).toBe(true);expect(c.items()).toEqual([]);
    c.reintentarDetalle();expect(c.aplicacion.monto).toBe(10);expect(c.listaDesactualizada()).toBe(false);
    c.aplicacion.monto=11;await c.registrarAplicacion();expect(service.aplicar).toHaveBeenCalledTimes(1);
    c.aplicacion.monto=10;
    const pending=new Subject<ApiResponse<CuentaPorPagarDto>>();
    service.aplicar.mockReturnValueOnce(pending);await c.registrarAplicacion();await c.registrarAplicacion();c.seleccionar(2);
    expect(service.aplicar).toHaveBeenCalledTimes(2);
    expect(service.aplicar.mock.calls[1]).toEqual([1,original]);expect(c.seleccionada()?.id).toBe(1);
    const result=applied(original);
    service.buscar.mockReturnValueOnce(of(pag([result,row(2)])));service.getById.mockReturnValueOnce(of(ok(result)));
    pending.next(ok(result));pending.complete();expect(c.seleccionada()?.saldo).toBe(90);
    expect(c.aplicacion.monto).toBeNull();
  });

  it('reconcilia una respuesta perdida mediante el detalle sin reenviar una aplicación persistida',async()=>{
    c.seleccionar(1);c.aplicacion={tipo:1,monto:5,referenciaExterna:'QA'};
    service.aplicar.mockReturnValueOnce(throwError(()=>({status:503})));await c.registrarAplicacion();
    const sent=service.aplicar.mock.calls[0][1] as AplicarCuentaPorPagarDto;
    const persisted=applied(sent);
    service.buscar.mockReturnValueOnce(of(pag([persisted,row(2)])));
    service.getById.mockReturnValueOnce(of(ok(persisted)));c.reintentarDetalle();
    expect(c.items()[0].saldo).toBe(95);expect(c.seleccionada()?.saldo).toBe(95);expect(c.aplicacion.monto).toBeNull();
    expect(service.aplicar).toHaveBeenCalledTimes(1);
  });

  it('bloquea aplicaciones superiores al saldo y respuestas de otra cuenta',async()=>{
    c.seleccionar(1);c.aplicacion={tipo:1,monto:101,referenciaExterna:''};
    await c.registrarAplicacion();expect(service.aplicar).not.toHaveBeenCalled();
    c.aplicacion.monto=1;service.aplicar.mockReturnValueOnce(of(ok(row(2))));await c.registrarAplicacion();
    expect(c.seleccionada()).toBeNull();expect(c.detalleError()).toContain('No se pudo confirmar');
  });

  it('reserva la selección durante la confirmación modal y respeta cancelación',async()=>{
    c.seleccionar(1);
    let resolve!:(v:string|null)=>void;
    alerts.solicitarTexto.mockReturnValueOnce(new Promise<string|null>(r=>{resolve=r;}));
    const pending=c.anular();expect(c.operando()).toBe(true);
    c.seleccionar(2);void c.anular();expect(alerts.solicitarTexto).toHaveBeenCalledTimes(1);
    expect(c.seleccionada()?.id).toBe(1);
    resolve(null);await pending;expect(service.anular).not.toHaveBeenCalled();expect(c.operando()).toBe(false);
  });

  it('recarga el listado y el detalle auténtico tras una generación válida',async()=>{
    c.generacion={facturaProveedorId:13,condicionPago:2,fechaVencimiento:'2027-01-03'};
    const created=row(3);
    service.generar.mockReturnValueOnce(of(ok(created)));
    service.buscar.mockReturnValueOnce(of(pag([row(1),row(2),created])));
    service.getById.mockReturnValueOnce(of(ok(created)));
    await c.generar();
    expect(service.generar).toHaveBeenCalledWith({facturaProveedorId:13,condicionPago:2,fechaVencimientoUtc:'2027-01-03T00:00:00.000Z'});
    expect(service.getById).toHaveBeenLastCalledWith(3);
    expect(c.seleccionada()).toEqual(created);expect(c.operando()).toBe(false);
  });

  it('revierte la aplicación autorizada y recupera el saldo por nueva lectura',async()=>{
    const original=applied({tipo:1,monto:10,idempotencyKey:'key-revert',referenciaExterna:null,fechaAplicacionUtc:fecha});
    const reverted=row(1,{aplicaciones:original.aplicaciones.map(a=>({...a,revertida:true}))});
    service.getById.mockReturnValueOnce(of(ok(original)));c.seleccionar(1);
    service.revertirAplicacion.mockReturnValueOnce(of(ok(reverted)));
    service.buscar.mockReturnValueOnce(of(pag([reverted,row(2)])));
    service.getById.mockReturnValueOnce(of(ok(reverted)));
    await c.revertir('key-revert');
    expect(service.revertirAplicacion).toHaveBeenCalledWith(1,expect.objectContaining({idempotencyKey:'key-revert',motivo:'Motivo QA'}));
    expect(c.seleccionada()?.saldo).toBe(100);expect(c.seleccionada()?.aplicaciones[0].revertida).toBe(true);
    expect(c.operando()).toBe(false);
  });

  it('exige la identidad y el estado anulados antes de volver a mostrar una cuenta',async()=>{
    c.seleccionar(1);
    service.anular.mockReturnValueOnce(of(ok(row(2,{estado:4}))));
    await c.anular();
    expect(c.seleccionada()).toBeNull();expect(c.listaDesactualizada()).toBe(true);
    c.reintentarDetalle();expect(c.seleccionada()?.id).toBe(1);
    const canceled=row(1,{estado:4,motivoAnulacion:'Motivo QA'});
    service.anular.mockReturnValueOnce(of(ok(canceled)));
    service.buscar.mockReturnValueOnce(of(pag([canceled,row(2)])));
    service.getById.mockReturnValueOnce(of(ok(canceled)));
    await c.anular();
    expect(c.seleccionada()?.estado).toBe(4);expect(c.listaDesactualizada()).toBe(false);
    await c.anular();expect(service.anular).toHaveBeenCalledTimes(2);
  });
  it('recupera una página desaparecida sin cancelar la lectura nueva y conserva filtros',()=>{
    c.filtro.proveedorId=3;
    service.buscar.mockReturnValueOnce(of(pag(Array.from({length:20},(_,i)=>row(i+1)),1,20,21)));
    c.aplicarFiltros();
    const recovered=new Subject<ApiResponse<PagedResult<CuentaPorPagarDto>>>();
    service.buscar.mockReturnValueOnce(of(pag([],2,20,20))).mockReturnValueOnce(recovered);
    c.cambiarPagina({pageIndex:1,pageSize:20,length:21});
    expect(c.filtroAplicado.page).toBe(1);expect(c.loading()).toBe(true);expect(recovered.observed).toBe(true);
    expect(service.buscar).toHaveBeenLastCalledWith(expect.objectContaining({page:1,pageSize:20,proveedorId:3}));
    recovered.next(pag([row(1)]));expect(c.items()).toEqual([row(1)]);expect(c.loading()).toBe(false);
    recovered.complete();
  });

  it('trata finalizaciones vacías como error recuperable en listado y detalle',()=>{
    service.buscar.mockReturnValueOnce(EMPTY);c.cargar();
    expect(c.listError()).toBe(true);expect(c.loading()).toBe(false);expect(c.items()).toEqual([]);
    c.cargar();expect(c.items()).toHaveLength(2);
    service.getById.mockReturnValueOnce(EMPTY);c.seleccionar(1);
    expect(c.detalleError()).toBeTruthy();expect(c.detalleLoading()).toBe(false);expect(c.seleccionada()).toBeNull();
    c.reintentarDetalle();expect(c.seleccionada()?.id).toBe(1);
  });

  it('no acepta una aplicación revertida como confirmación de pago',async()=>{
    c.seleccionar(1);c.aplicacion={tipo:1,monto:10,referenciaExterna:'QA'};
    const pending=new Subject<ApiResponse<CuentaPorPagarDto>>();service.aplicar.mockReturnValueOnce(pending);
    await c.registrarAplicacion();
    const dto=service.aplicar.mock.calls[0][1] as AplicarCuentaPorPagarDto;
    const reversed=row(1,{aplicaciones:applied(dto).aplicaciones.map(a=>({...a,revertida:true}))});
    pending.next(ok(reversed));pending.complete();
    expect(c.listaDesactualizada()).toBe(true);expect(c.seleccionada()).toBeNull();expect(c.aplicacionPendiente(1)).toBe(true);
    service.getById.mockReturnValueOnce(of(ok(reversed)));c.reintentarDetalle();
    expect(c.seleccionada()?.saldo).toBe(100);expect(c.aplicacionPendiente(1)).toBe(false);
    expect(service.aplicar).toHaveBeenCalledTimes(1);
  });

  it('conserva la clave y exige reconciliación si una aplicación finaliza sin respuesta',async()=>{
    c.seleccionar(1);c.aplicacion={tipo:1,monto:10,referenciaExterna:'QA'};
    service.aplicar.mockReturnValueOnce(EMPTY);await c.registrarAplicacion();
    expect(c.operando()).toBe(false);expect(c.listaDesactualizada()).toBe(true);expect(c.seleccionada()).toBeNull();
    expect(c.aplicacionPendiente(1)).toBe(true);c.reintentarDetalle();expect(c.aplicacion.monto).toBe(10);
    expect(service.aplicar).toHaveBeenCalledTimes(1);
  });

  it('no muestra un éxito ni reenvía generación, reversión o anulación sin respuesta',async()=>{
    c.generacion={facturaProveedorId:11,condicionPago:2,fechaVencimiento:'2027-01-03'};
    service.generar.mockReturnValueOnce(EMPTY);await c.generar();
    expect(c.operando()).toBe(false);expect(alerts.confirmar).toHaveBeenCalled();expect(service.generar).toHaveBeenCalledTimes(1);
    const original=applied({tipo:1,monto:10,idempotencyKey:'key-empty',referenciaExterna:null,fechaAplicacionUtc:fecha});
    service.getById.mockReturnValueOnce(of(ok(original)));c.seleccionar(1);
    service.revertirAplicacion.mockReturnValueOnce(EMPTY);await c.revertir('key-empty');
    expect(c.listaDesactualizada()).toBe(true);expect(c.operando()).toBe(false);
    c.reintentarDetalle();
    service.anular.mockReturnValueOnce(EMPTY);await c.anular();
    expect(c.listaDesactualizada()).toBe(true);expect(c.operando()).toBe(false);
    expect(service.revertirAplicacion).toHaveBeenCalledTimes(1);expect(service.anular).toHaveBeenCalledTimes(1);
  });

  it('retira los datos ya mostrados al revocar el permiso sin recargar la pantalla',()=>{
    TestBed.tick();
    c.seleccionar(1);expect(c.seleccionada()?.id).toBe(1);expect(c.items()).toHaveLength(2);
    grant.set(false);TestBed.tick();
    expect(c.items()).toEqual([]);expect(c.seleccionada()).toBeNull();expect(c.total()).toBe(0);
    expect(c.puedeCrear()).toBe(false);expect(c.puedeEditar()).toBe(false);expect(c.puedeAnular()).toBe(false);
    grant.set(true);TestBed.tick();expect(c.items()).toEqual([]);expect(c.seleccionada()).toBeNull();
    c.cargar();expect(c.items()).toHaveLength(2);
  });

  it('no genera ni aplica al rechazar; revalida empresa y payload tras aceptar',async()=>{
    c.generacion={facturaProveedorId:11,condicionPago:2,fechaVencimiento:'2027-01-03'};
    alerts.confirmar.mockResolvedValueOnce(false);
    await c.generar();expect(service.generar).not.toHaveBeenCalled();
    c.seleccionar(1);c.aplicacion={tipo:1,monto:10,referenciaExterna:'QA'};
    alerts.confirmar.mockResolvedValueOnce(false);
    await c.registrarAplicacion();expect(service.aplicar).not.toHaveBeenCalled();
    expect(c.aplicacionPendiente(1)).toBe(false);
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const espera=c.registrarAplicacion();
    expect(c.operando()).toBe(true);expect(service.aplicar).not.toHaveBeenCalled();
    contexto.set(tenant(2));aceptar(true);await espera;
    expect(service.aplicar).not.toHaveBeenCalled();
    expect(c.puedeVer()).toBe(false);
    expect(c.aplicacionPendiente(1)).toBe(false);
  });
});
