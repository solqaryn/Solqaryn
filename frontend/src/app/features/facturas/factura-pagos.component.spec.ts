import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { Factura, FacturaPago } from '../../core/models/factura.model';
import { CuentaBancariaService } from '../../core/services/cuenta-bancaria.service';
import { FacturaService } from '../../services/factura.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { PagoOnlineService } from '../../services/pago-online.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FacturaPagosComponent } from './factura-pagos.component';

describe('QA — pagos de factura: autorización, moneda y rechazo', () => {
  const pago = { id: 3, anulado: false } as FacturaPago;
  const factura = { id: 1, estado: 'Emitida', numeroFactura: 'QA-1', moneda: 'USD', saldoPendiente: 100, cobroIdempotente: true, pagos: [pago] } as Factura;
  const cuentaFx={cotizarDocumentoFx:vi.fn()};
  const service = { registrarPago: vi.fn(), recuperarPago: vi.fn(), anularPago: vi.fn() };
  const online = { iniciar: vi.fn(), listar: vi.fn() };
  const catalogos = { getActivos: vi.fn(), getBancosActivos: vi.fn() };
  const permisos = { puede: vi.fn(() => true) };
  const contexto = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'QA', esAdministrador: false };
  const tenant = { empresaIdVerificada: vi.fn(() => 1), contextoVerificado: vi.fn(() => contexto) };
  const snack = { open: vi.fn() };
  const alerts = { solicitarTexto: vi.fn(), confirmar: vi.fn(async () => true) };
  let component: FacturaPagosComponent;
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.removeItem('solqaryn.cobro-pendiente.v1:1:1');
    sessionStorage.removeItem('solqaryn.cobro-pendiente.v1:1:1:fx');
    permisos.puede.mockReturnValue(true);
    tenant.empresaIdVerificada.mockReturnValue(1);
    tenant.contextoVerificado.mockReturnValue(contexto);
    alerts.confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({ providers: [{ provide: PermisosRuntimeService, useValue: permisos },{provide:CuentaBancariaService,useValue:cuentaFx}] });
    component = TestBed.runInInjectionContext(() => new FacturaPagosComponent(
      {} as ActivatedRoute, service as unknown as FacturaService, catalogos as unknown as MetodoPagoService,
      online as unknown as PagoOnlineService, tenant as unknown as TenantContextService, snack as unknown as MatSnackBar,
      alerts as unknown as AppAlertService
    ));
    component.factura.set(factura);
    component.cargando.set(false);
    component.cargandoCatalogos.set(false);
    component.metodosPago.set([{ id: 1, codigo: 'EFECTIVO', nombre: 'Efectivo', tipo: 'Efectivo', activo: true, orden: 1, requiereBanco: false, requiereReferencia: false, permiteCambio: true }]);
    component.pago = { monto: 50, metodoPago: 'EFECTIVO' };
  });
  it('FX: bloquea cobro cruzado sin cotización exacta y no permite recotizar un importe distinto silenciosamente',async()=>{
    component.metodosPago.set([{ ...component.metodosPago()[0],codigo:'BANCO',tipo:'Transferencia',requiereBanco:true }]);
    component.bancos.set([{id:7,codigo:'QA',nombre:'Banco QA'}] as any);
    component.pago={monto:50,metodoPago:'BANCO',bancoId:7};
    component.seleccionarDestinoTesoreria({cuenta:12,monedaCuenta:'HNL'});
    expect(component.puedeRegistrar()).toBe(false);
    await component.registrarPago();expect(service.registrarPago).not.toHaveBeenCalled();
    cuentaFx.cotizarDocumentoFx.mockReturnValue(of({tasaId:4,revision:2,origenEspecificacionId:1,codigoOrigen:'USD',destinoEspecificacionId:2,codigoDestino:'HNL',importeOrigen:'50',importeDestino:'1250',importeBase:'50',tasa:'25',fuenteId:1,venceUtc:new Date(Date.now()+60000).toISOString()}));
    component.cotizarFx();expect(cuentaFx.cotizarDocumentoFx).toHaveBeenCalledWith(12,'50');
    expect(component.puedeRegistrar()).toBe(true);
    component.pago.monto=51;component.montoFxCambio();
    expect(component.puedeRegistrar()).toBe(false);
    await component.registrarPago();expect(service.registrarPago).not.toHaveBeenCalled();
  });
  it('FX: recuperación sólo confirma el ID individual del pago y no otro recibo idéntico',()=>{
    const clave='c1d2e3f4-1234-4234-8234-123456789012',slot='solqaryn.cobro-pendiente.v1:1:1';
    const conversion={tasaId:4,revision:2,importeDestinoEsperado:'1250'};
    const fx={clave,actor:1,huella:'a'.repeat(64),conversion};
    sessionStorage.setItem(slot,clave);sessionStorage.setItem(slot+':fx',JSON.stringify(fx));
    component.solicitudFxPendiente.set(fx);component.pagoPendiente.set(true);
    const recibo={pagoId:3,tasaId:4,revision:2,fuenteId:2,codigoOrigen:'USD',codigoDestino:'HNL',importeBase:'50',importeNativo:'1250',tasa:'25',fechaOperacionUtc:'2026-12-29T00:00:00Z'};
    const resultado={...factura,pagoConfirmadoId:7,pagos:[{...pago,liquidacionFx:recibo}]};
    (component as any).confirmarCobro(resultado,slot,clave);
    expect(component.pagoPendiente()).toBe(true);expect(sessionStorage.getItem(slot)).toBe(clave);
    (component as any).confirmarCobro({...resultado,pagoConfirmadoId:3},slot,clave);
    expect(component.pagoPendiente()).toBe(false);expect(sessionStorage.getItem(slot)).toBeNull();expect(sessionStorage.getItem(slot+':fx')).toBeNull();
  });
  it('no selecciona automáticamente aunque el catálogo tenga métodos activos', async () => {
    const efectivo = component.metodosPago()[0];
    catalogos.getActivos.mockReturnValue(of({ success: true, data: [efectivo, {
      ...efectivo, id: 2, codigo: 'OTRO', nombre: 'Otro modo', orden: 0
    }] }));
    catalogos.getBancosActivos.mockReturnValue(of({ success: true, data: [] }));
    component.pago = { monto: 50, metodoPago: '' };
    component.cargarCatalogos();
    expect(component.pago.metodoPago).toBe('');
    expect(component.puedeRegistrar()).toBe(false);
    await component.registrarPago();
    expect(service.registrarPago).not.toHaveBeenCalled();
    component.pago.metodoPago = 'EFECTIVO';
    component.onMetodoPagoChange();
    expect(component.puedeRegistrar()).toBe(true);
  });
  it('conserva elección vigente y borra la que dejó de estar activa sin sustituirla', async () => {
    const efectivo = component.metodosPago()[0];
    const otro = { ...efectivo, id: 2, codigo: 'OTRO', nombre: 'Otro modo', orden: 0 };
    catalogos.getBancosActivos.mockReturnValue(of({ success: true, data: [] }));
    catalogos.getActivos.mockReturnValueOnce(of({ success: true, data: [otro, efectivo] }));
    component.cargarCatalogos();
    expect(component.pago.metodoPago).toBe('EFECTIVO');
    catalogos.getActivos.mockReturnValueOnce(of({ success: true, data: [otro] }));
    component.cargarCatalogos();
    expect(component.pago.metodoPago).toBe('');
    expect(component.puedeRegistrar()).toBe(false);
    await component.registrarPago();
    expect(service.registrarPago).not.toHaveBeenCalled();
  });
  it('bloquea acciones de pago sin el permiso correspondiente', async () => {
    permisos.puede.mockReturnValue(false);
    await component.registrarPago();
    await component.anularPago(pago);
    expect(service.registrarPago).not.toHaveBeenCalled();
    expect(alerts.solicitarTexto).not.toHaveBeenCalled();
    expect(service.anularPago).not.toHaveBeenCalled();
  });
  it('preserva factura y monto cuando el registro es rechazado', async () => {
    service.registrarPago.mockReturnValue(of({ success: false, data: null, message: 'Pago rechazado.' }));
    await component.registrarPago();
    expect(component.factura()).toEqual(factura);
    expect(component.pago.monto).toBe(50);
    expect(component.guardando()).toBe(false);
    expect(snack.open).toHaveBeenCalledWith('Pago rechazado.', 'Cerrar', { duration: 5000 });
  });
  it('reutiliza la clave después de una respuesta perdida y solo la elimina al confirmar', async () => {
    service.registrarPago.mockReturnValueOnce(throwError(() => ({ status: 0 })));
    await component.registrarPago();
    const original = service.registrarPago.mock.calls[0][1];
    expect(original.claveIdempotencia).toMatch(/^[0-9a-f-]{36}$/i);
    expect(original.saldoEsperado).toBe(100);
    expect(component.pagoPendiente()).toBe(true);
    service.registrarPago.mockReturnValueOnce(of({ success: true, data: { ...factura, saldoPendiente: 50 } }));
    await component.registrarPago();
    expect(service.registrarPago.mock.calls[1][1].claveIdempotencia).toBe(original.claveIdempotencia);
    expect(component.pagoPendiente()).toBe(false);
    expect(sessionStorage.getItem('solqaryn.cobro-pendiente.v1:1:1')).toBeNull();
  });
  it('no envía cobros a un backend sin soporte idempotente', async () => {
    component.factura.set({ ...factura, cobroIdempotente: false });
    await component.registrarPago();
    expect(service.registrarPago).not.toHaveBeenCalled();
  });
  it('UX04: rechazo no crea marcador ni envía cobro y conserva el formulario', async () => {
    alerts.confirmar.mockResolvedValueOnce(false);
    await component.registrarPago();
    expect(alerts.confirmar).toHaveBeenCalledTimes(1);
    expect(service.registrarPago).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('solqaryn.cobro-pendiente.v1:1:1')).toBeNull();
    expect(component.pagoPendiente()).toBe(false);
    expect(component.pago.monto).toBe(50);
    expect(component.guardando()).toBe(false);
  });

  it('UX04: aceptación exacta permite un solo cobro y no escribe antes del diálogo', async () => {
    let responder!: (aceptado: boolean) => void;
    alerts.confirmar.mockReturnValueOnce(new Promise(resolve => { responder = resolve; }));
    service.registrarPago.mockReturnValue(of({ success: true, data: { ...factura, saldoPendiente: 50 } }));
    const primero = component.registrarPago();
    await component.registrarPago();
    expect(alerts.confirmar).toHaveBeenCalledTimes(1);
    expect(service.registrarPago).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('solqaryn.cobro-pendiente.v1:1:1')).toBeNull();
    responder(true);
    await primero;
    expect(service.registrarPago).toHaveBeenCalledTimes(1);
    expect(service.registrarPago.mock.calls[0][1]).toMatchObject({ monto: 50, metodoPago: 'EFECTIVO', saldoEsperado: 100 });
    expect(component.pagoPendiente()).toBe(false);
  });

  it.each(['monto','destino','permiso','contexto','factura'] as const)('UX04: invalida aceptación si cambia %s', async cambio => {
    let responder!: (aceptado: boolean) => void;
    alerts.confirmar.mockReturnValueOnce(new Promise(resolve => { responder = resolve; }));
    const pendiente = component.registrarPago();
    if (cambio === 'monto') component.pago.monto = 40;
    if (cambio === 'destino') component.pago.cajaSesionDestinoId = 17;
    if (cambio === 'permiso') permisos.puede.mockReturnValue(false);
    if (cambio === 'contexto') tenant.contextoVerificado.mockReturnValue({ ...contexto, rolId: 2 });
    if (cambio === 'factura') component.factura.set({ ...factura, id: 2 });
    responder(true);
    await pendiente;
    expect(service.registrarPago).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('solqaryn.cobro-pendiente.v1:1:1')).toBeNull();
  });

  it('rechaza anular un pago si cambia el actor mientras está abierta la confirmación', async () => {
    let responder!: (valor: string | null) => void;
    alerts.solicitarTexto.mockReturnValue(new Promise(resolve => { responder = resolve; }));
    const pendiente = component.anularPago(pago);
    tenant.contextoVerificado.mockReturnValue({...contexto, usuarioId: 2});
    responder('Motivo QA');
    await pendiente;
    expect(service.anularPago).not.toHaveBeenCalled();
    expect(component.anulandoId()).toBeNull();
  });
  it('no inicia pago online en una moneda distinta a la de la factura', () => {
    component.pagoOnline = { monto: 50, moneda: 'HNL', proveedor: 'demo' };
    expect(component.puedeIniciarPagoOnline()).toBe(false);
    component.pagoOnline.moneda = 'USD';
    expect(component.puedeIniciarPagoOnline()).toBe(true);
  });
  it('QA-UI-04 139: informa que falta el enlace HTTPS sin abrir proveedor', async () => {
    online.iniciar.mockReturnValue(of({success:true,data:{reutilizado:false,pago:{
      id:7,empresaId:1,facturaId:factura.id,moneda:'USD',monto:25,proveedor:'demo',estado:1,urlPago:null
    }}}));
    online.listar.mockReturnValue(of({success:true,data:{items:[],total:0,pagina:1,tamanoPagina:25}}));
    component.pagoOnline={monto:25,moneda:'USD',proveedor:'demo'};
    await component.iniciarPagoOnline();
    expect(online.iniciar).toHaveBeenCalledTimes(1);
    expect(component.iniciandoOnline()).toBe(false);
    expect(component.errorOnline()).toBe('El proveedor aún no devolvió un enlace HTTPS para continuar con el pago.');
    expect(service.registrarPago).not.toHaveBeenCalled();
  });
  it('expone solo los tres estados persistidos y rechaza fracciones inferiores al centavo', () => {
    expect(component.estadosOnline.map(item => item.value)).toEqual([1, 2, 3]);
    component.pagoOnline = { monto: 1.001, moneda: 'USD', proveedor: 'demo' };
    expect(component.puedeIniciarPagoOnline()).toBe(false);
    component.pagoOnline.monto = 1.01;
    expect(component.puedeIniciarPagoOnline()).toBe(true);
  });
  it('impide dos diálogos de anulación simultáneos y revalida permisos', async () => {
    let responder!: (valor: string | null) => void;
    alerts.solicitarTexto.mockReturnValue(new Promise(resolve => { responder = resolve; }));
    const primero = component.anularPago(pago);
    await component.anularPago(pago);
    expect(alerts.solicitarTexto).toHaveBeenCalledTimes(1);
    permisos.puede.mockReturnValue(false);
    responder('Motivo QA');
    await primero;
    expect(service.anularPago).not.toHaveBeenCalled();
    expect(component.anulandoId()).toBeNull();
  });
  it('no inicia pago online al rechazar ni cambiar el importe durante la confirmación',async()=>{
    component.pagoOnline={proveedor:'qa',monto:10,moneda:'USD'};
    alerts.confirmar.mockResolvedValueOnce(false);await component.iniciarPagoOnline();expect(online.iniciar).not.toHaveBeenCalled();
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const espera=component.iniciarPagoOnline();
    component.pagoOnline.monto=11;aceptar(true);await espera;expect(online.iniciar).not.toHaveBeenCalled();
  });
});
