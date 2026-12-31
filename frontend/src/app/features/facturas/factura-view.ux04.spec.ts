import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { Factura } from '../../core/models/factura.model';
import { WhatsAppShareService } from '../../core/services/whatsapp-share.service';
import { FacturaService } from '../../services/factura.service';
import { FacturaViewComponent } from './factura-view.component';

// Runs against the real component. Network, SMTP and external handoffs are mocked.
describe('UX04 invoice continuity and confirmation', () => {
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let requests: Map<string, Subject<unknown>[]>;
  let company: number | null;
  let user: number;
  let allowed: boolean;
  const alerts={confirmar:vi.fn()};
  let stableContext:{empresaId:number;usuarioId:number}|null;
  function contextoVerificado(){if(company===null)return null;if(!stableContext||stableContext.empresaId!==company||stableContext.usuarioId!==user)stableContext={empresaId:company,usuarioId:user};return stableContext;}
  const snack = { open: vi.fn() };
  const whatsapp = { construirEnlace: vi.fn(), abrir: vi.fn() };
  function stub(name: string) {
    return vi.fn((..._args: unknown[]) => {
      const response = new Subject<unknown>();
      const queue = requests.get(name) ?? [];
      queue.push(response);
      requests.set(name, queue);
      return response;
    });
  }
  let service: {
    getFormatosPdf: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof stub>;
    getHistorialEnvios: ReturnType<typeof stub>;
    getEstadoCorreo: ReturnType<typeof stub>;
    probarConexionCorreo: ReturnType<typeof stub>;
    enviarPorCorreo: ReturnType<typeof stub>;
    prepararWhatsApp: ReturnType<typeof stub>;
    revocarEnlaces: ReturnType<typeof stub>;
    descargarPdf: ReturnType<typeof stub>;
  };
  function response(name: string): Subject<unknown> {
    const queue = requests.get(name);
    if (!queue?.length) throw new Error('Missing request: ' + name);
    return queue[queue.length - 1];
  }
  function invoice(id = 41): Factura {
    return {
      id, numeroFactura: 'FAC-' + id, moneda: 'USD', estado: 'Emitida',
      empresaNombre: 'Empresa QA', clienteNombre: 'Cliente QA', clienteCorreo: 'qa@example.invalid',
      fechaEmision: '2026-12-06T12:00:00Z', importeBruto: 100, subtotal: 100,
      descuento: 0, impuesto: 15, impuestoIncluido: 0, impuestoAdicional: 15,
      costoEnvio: 0, total: 115, totalPagado: 0, saldoPendiente: 115, envioExonerado: false,
      detalles: [{ productoNombre: 'Producto QA', cantidad: 1, precioUnitario: 100, subtotal: 100 }],
      pagos: [], descuentosAplicados: [], impuestosAplicados: []
    } as unknown as Factura;
  }
  function success(data: unknown) { return { success: true, data }; }
  function create(load = true): FacturaViewComponent {
    const route = {
      paramMap: params.asObservable(),
      get snapshot() { return { paramMap: params.value }; }
    };
    const c = TestBed.runInInjectionContext(() => new FacturaViewComponent(
      service as unknown as FacturaService, route as unknown as ActivatedRoute,
      snack as unknown as MatSnackBar
    ));
    c.ngOnInit();
    if (load) response('detail').next(success(invoice()));
    return c;
  }
  function readyEmail(c: FacturaViewComponent) {
    c.toggleCorreo();
    response('smtp').next(success({ configurado: true, mensaje: 'Configurado' }));
    response('diagnostic').next(success({ exito: true, mensaje: 'Conexion comprobada' }));
    expect(c.puedeEnviarCorreo()).toBe(true);
  }
  function link(url = 'https://qa.example.invalid/factura/token') {
    return { urlPdfPublica: url, fechaExpiracion: new Date(Date.now() + 600000).toISOString(),
      telefonoSugerido: '+50499999999', mensajeWhatsApp: 'Factura QA' };
  }
  beforeEach(() => {
    requests = new Map();
    params = new BehaviorSubject(convertToParamMap({ id: '41' }));
    company = 1; user = 17; allowed = true;
    vi.clearAllMocks();stableContext=null;alerts.confirmar.mockResolvedValue(true);
    localStorage.removeItem('solqaryn_factura_formato_pdf');
    service = {
      getFormatosPdf: vi.fn(() => of(success([]))), getById: stub('detail'),
      getHistorialEnvios: stub('history'), getEstadoCorreo: stub('smtp'),
      probarConexionCorreo: stub('diagnostic'), enviarPorCorreo: stub('email'),
      prepararWhatsApp: stub('prepare'), revocarEnlaces: stub('revoke'), descargarPdf: stub('pdf')
    };
    TestBed.configureTestingModule({ providers: [
      { provide: PermisosRuntimeService, useValue: { puede: () => allowed } },
      { provide: TenantContextService, useValue: {
        empresaIdVerificada: () => company,
        contextoVerificado
      } },
      { provide: WhatsAppShareService, useValue: whatsapp },{provide:AppAlertService,useValue:alerts}
    ] });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    localStorage.removeItem('solqaryn_factura_formato_pdf');
  });

  it.each(['0', '-1', '1.5', '2147483648', 'abc'])('rejects invalid route id %s without HTTP', id => {
    params.next(convertToParamMap({ id }));
    const c = create(false);
    expect(service.getById).not.toHaveBeenCalled();
    expect(c.factura()).toBeNull();
    expect(c.errorCarga()).toBe('no-disponible');
    expect(c.loading()).toBe(false);
  });
  it('cancels the old document and ignores its late response on a reused route', async () => {
    const c = create(false), old = response('detail');
    params.next(convertToParamMap({ id: '42' }));
    expect(old.observed).toBe(false);
    old.next(success(invoice(41)));
    expect(c.factura()).toBeNull();
    expect(c.loading()).toBe(true);
    response('detail').next(success(invoice(42)));
    expect(c.factura()?.id).toBe(42);
    expect(service.getById.mock.calls.map(call => call[0])).toEqual([41, 42]);
  });
  it('does not repeat HTTP for an unchanged route parameter', async () => {
    create(); params.next(convertToParamMap({ id: '41' }));
    expect(service.getById).toHaveBeenCalledTimes(1);
  });
  it('rejects a document with the wrong identity and recovers through the public retry', async () => {
    const c = create(false);
    response('detail').next(success(invoice(99)));
    expect(c.factura()).toBeNull(); expect(c.errorCarga()).toBe('invalida');
    c.reintentarCarga();
    response('detail').next(success(invoice()));
    expect(c.factura()?.id).toBe(41); expect(c.errorCarga()).toBeNull();
  });
  it('rejects a read completed after the verified company changes', async () => {
    const c = create(false); company = 2;
    response('detail').next(success(invoice()));
    expect(c.factura()).toBeNull(); expect(c.errorCarga()).toBe('invalida');
  });
  it.each([403, 404])('does not disclose existence on HTTP %s', status => {
    const c = create(false);
    response('detail').error(new HttpErrorResponse({ status }));
    expect(c.errorCarga()).toBe('no-disponible'); expect(c.factura()).toBeNull();
  });
  it('recovers a transport failure without duplicating an active retry', async () => {
    const c = create(false);
    response('detail').error(new HttpErrorResponse({ status: 503 }));
    expect(c.errorCarga()).toBe('temporal');
    c.reintentarCarga(); c.reintentarCarga();
    expect(service.getById).toHaveBeenCalledTimes(2);
    response('detail').next(success(invoice()));
    expect(c.factura()?.id).toBe(41); expect(c.loading()).toBe(false);
  });
  it('cancels dependent reads and clears panels when the invoice changes', async () => {
    const c = create(); c.cargarHistorial(true); c.toggleCorreo();
    c.toggleWhatsApp(); expect(c.mostrarPanelWhatsApp()).toBe(false);
    c.cerrarDialogo(); c.toggleWhatsApp(); await c.prepararEnlaceWhatsApp();
    const old = ['history', 'smtp', 'prepare'].map(response);
    expect(old.every(r => r.observed)).toBe(true);
    params.next(convertToParamMap({ id: '42' }));
    expect(old.every(r => !r.observed)).toBe(true);
    expect(c.historial()).toEqual([]); expect(c.estadoSmtp()).toBeNull();
    expect(c.enlaceCompartir()).toBeNull(); expect(c.mostrarHistorial()).toBe(false);
    expect(c.mostrarPanelCorreo()).toBe(false); expect(c.mostrarPanelWhatsApp()).toBe(false);
    expect(c.cargandoHistorial()).toBe(false); expect(c.cargandoEstadoSmtp()).toBe(false);
    expect(c.preparandoWhatsApp()).toBe(false); expect(c.correoEditable).toBe('');
  });
  it('cancels an old email and prevents its success from closing the new invoice panel', async () => {
    const c = create(); readyEmail(c); await c.enviarCorreo(); const old = response('email');
    params.next(convertToParamMap({ id: '42' })); response('detail').next(success(invoice(42)));
    c.toggleCorreo(); expect(c.mostrarPanelCorreo()).toBe(true);
    old.next(success({ exito: true, mensaje: 'OLD_SUCCESS' }));
    expect(old.observed).toBe(false); expect(c.mostrarPanelCorreo()).toBe(true);
    expect(snack.open).not.toHaveBeenCalled();
  });
  it('closes the pending print window and cancels its request on route change', async () => {
    const close = vi.fn();
    vi.spyOn(window, 'open').mockReturnValue({ close, closed: false, opener: null,
      document: { title: '', body: { textContent: '' } } } as unknown as Window);
    const c = create(); c.imprimir(); expect(service.descargarPdf).not.toHaveBeenCalled();
    c.abrirConfiguracionImpresion(); c.imprimir(); const old = response('pdf');
    expect(c.imprimiendoPdf()).toBe(true);
    params.next(convertToParamMap({ id: '42' }));
    expect(close).toHaveBeenCalledTimes(1); expect(old.observed).toBe(false);
    expect(c.imprimiendoPdf()).toBe(false);
  });
  it('preserves the invoice currency and the 58 mm thermal profile', async () => {
    const c = create();
    expect(c.prefijoMoneda('HNL')).toBe('L.'); expect(c.prefijoMoneda('USD')).toBe('USD');
    expect(c.prefijoMoneda('EUR')).toBe('EUR'); expect(c.factura()?.total).toBe(115);
    c.onFormatoChange('pos58');
    expect(c.formatoActual().anchoMm).toBe(58); expect(c.esTermico()).toBe(true);
    expect(localStorage.getItem('solqaryn_factura_formato_pdf')).toBe('pos58');
  });
  it.each([{ payload: null }, { payload: {} }, { payload: [null] },
    { payload: [{ id: 1, fecha: 'invalid', destinatario: 'x', resultado: 'x', canal: 'Correo' }] }])(
    'rejects malformed delivery history %j instead of treating it as empty', ({ payload }) => {
      const c = create(); c.cargarHistorial(true); response('history').next(success(payload));
      expect(c.errorHistorial()).toBe(true); expect(c.cargandoHistorial()).toBe(false);
      expect(c.historial()).toEqual([]);
    });
  it('accepts a populated and structurally valid delivery history', async () => {
    const c = create(); c.cargarHistorial(true);
    const row = { id: 3, fecha: '2026-12-06T12:00:00Z', destinatario: 'qa@example.invalid', resultado: 'Enviado', canal: 'Correo' };
    response('history').next(success([row]));
    expect(c.errorHistorial()).toBe(false); expect(c.historial()).toEqual([row]);
  });
  it('retries failed history and accepts a genuine empty response', async () => {
    const c = create(); c.cargarHistorial(true); c.cargarHistorial(true);
    expect(service.getHistorialEnvios).toHaveBeenCalledTimes(1);
    response('history').error(new Error('offline')); expect(c.errorHistorial()).toBe(true);
    c.cargarHistorial(false); response('history').next(success([]));
    expect(c.errorHistorial()).toBe(false); expect(c.historial()).toEqual([]);
    expect(c.mostrarHistorial()).toBe(true);
  });
  it.each(['http://qa.example.invalid/f', 'javascript:alert(1)', 'https://u:p@qa.example.invalid/f', 'not a URL'])(
    'rejects unsafe invoice share URL %s', async url => {
      const c = create(); c.toggleWhatsApp(); expect(service.prepararWhatsApp).not.toHaveBeenCalled();
      await c.prepararEnlaceWhatsApp(); response('prepare').next(success(link(url)));
      expect(c.enlaceCompartir()).toBeNull(); expect(c.enlaceWhatsAppListo()).toBe(false);
      expect(c.mostrarPanelWhatsApp()).toBe(true); expect(whatsapp.abrir).not.toHaveBeenCalled();
    });
  it('rejects expired links even when the URL is HTTPS', async () => {
    const c = create(); c.toggleWhatsApp(); await c.prepararEnlaceWhatsApp();
    response('prepare').next(success({ ...link(), fechaExpiracion: '2000-01-01T00:00:00Z' }));
    expect(c.enlaceCompartir()).toBeNull(); expect(c.enlaceWhatsAppListo()).toBe(false);
    expect(c.mostrarPanelWhatsApp()).toBe(true);
  });
  it('serializes link preparation and revocation without duplicate operations', async () => {
    const c = create(); c.toggleWhatsApp(); await c.prepararEnlaceWhatsApp(); await c.prepararEnlaceWhatsApp(); await c.revocarEnlaces();
    expect(service.prepararWhatsApp).toHaveBeenCalledTimes(1);
    expect(service.revocarEnlaces).not.toHaveBeenCalled();
    response('prepare').next(success(link())); expect(c.mostrarPanelWhatsApp()).toBe(true);
    await c.revocarEnlaces(); c.toggleWhatsApp(); await c.prepararEnlaceWhatsApp(); await c.revocarEnlaces();
    expect(service.revocarEnlaces).toHaveBeenCalledTimes(1);
    expect(service.prepararWhatsApp).toHaveBeenCalledTimes(1);
    expect(c.enlaceCompartir()).toBeNull(); expect(c.mostrarPanelWhatsApp()).toBe(false);
    response('revoke').next(success({ enlacesRevocados: 1 }));
    expect(c.revocandoEnlaces()).toBe(false);
  });
  it('does not enable email when SMTP configuration is rejected', async () => {
    const c = create(); c.toggleCorreo(); response('smtp').next({ success: false, data: { configurado: true } });
    expect(c.estadoSmtp()).toBeNull(); expect(c.puedeEnviarCorreo()).toBe(false);
    expect(service.probarConexionCorreo).not.toHaveBeenCalled();
    await c.enviarCorreo(); expect(service.enviarPorCorreo).not.toHaveBeenCalled();
  });
  it('keeps the email key after rejection and rotates it only after confirmed success', async () => {
    const c = create(); readyEmail(c); await c.enviarCorreo(); await c.enviarCorreo();
    expect(service.enviarPorCorreo).toHaveBeenCalledTimes(1);
    const key = service.enviarPorCorreo.mock.calls[0][2];
    expect(typeof key).toBe('string'); expect(String(key).length).toBeGreaterThan(0);
    response('email').next({ success: false, data: { exito: false, mensaje: 'REJECTED' } });
    expect(c.correoUltimoError()).toBe('REJECTED'); expect(c.mostrarPanelCorreo()).toBe(true);
    expect(snack.open).not.toHaveBeenCalled();
    await c.enviarCorreo(); expect(service.enviarPorCorreo.mock.calls[1][2]).toBe(key);
    response('email').next(success({ exito: true, mensaje: 'CONFIRMED' }));
    expect(c.mostrarPanelCorreo()).toBe(false); expect(snack.open).toHaveBeenCalledTimes(1);
    readyEmail(c); await c.enviarCorreo(); expect(service.enviarPorCorreo.mock.calls[2][2]).not.toBe(key);
  });
  it('separates retry keys by recipient and authenticated user', async () => {
    const c = create(); readyEmail(c); await c.enviarCorreo();
    const first = service.enviarPorCorreo.mock.calls[0][2]; response('email').error(new Error('offline'));
    c.onCorreoChange('other@example.invalid'); await c.enviarCorreo();
    const second = service.enviarPorCorreo.mock.calls[1][2]; response('email').error(new Error('offline'));
    c.onCorreoChange('qa@example.invalid'); user = 18; await c.enviarCorreo();
    expect(service.enviarPorCorreo).toHaveBeenCalledTimes(2);
    const nuevo=create();readyEmail(nuevo);await nuevo.enviarCorreo();
    const third = service.enviarPorCorreo.mock.calls[2][2];
    expect(new Set([first, second, third]).size).toBe(3);
  });
  it('blocks all sharing and export mutations after permission revocation', async () => {
    const c = create(); readyEmail(c); allowed = false;
    await c.enviarCorreo(); c.toggleWhatsApp(); await c.prepararEnlaceWhatsApp(); await c.revocarEnlaces(); c.descargarPdf(); c.abrirConfiguracionImpresion(); c.imprimir(); c.cargarHistorial(true);
    expect(service.enviarPorCorreo).not.toHaveBeenCalled(); expect(service.prepararWhatsApp).not.toHaveBeenCalled();
    expect(service.revocarEnlaces).not.toHaveBeenCalled(); expect(service.descargarPdf).not.toHaveBeenCalled();
    expect(service.getHistorialEnvios).not.toHaveBeenCalled();
  });
  it('blocks email when the verified company context disappears', async () => {
    const c = create(); readyEmail(c); company = null; await c.enviarCorreo();
    expect(service.enviarPorCorreo).not.toHaveBeenCalled(); expect(c.enviandoCorreo()).toBe(false);
  });
  it('cancels outstanding subscriptions when the component injector is destroyed', async () => {
    create(false); const old = response('detail'); TestBed.resetTestingModule();
    expect(old.observed).toBe(false);
  });
  it('no crea ni revoca enlaces ni envía correo si se rechaza el diálogo',async()=>{
    const c=create();c.toggleWhatsApp();expect(service.prepararWhatsApp).not.toHaveBeenCalled();
    alerts.confirmar.mockResolvedValueOnce(false);await c.prepararEnlaceWhatsApp();expect(service.prepararWhatsApp).not.toHaveBeenCalled();c.cerrarDialogo();
    alerts.confirmar.mockResolvedValueOnce(false);await c.revocarEnlaces();expect(service.revocarEnlaces).not.toHaveBeenCalled();
    readyEmail(c);alerts.confirmar.mockResolvedValueOnce(false);await c.enviarCorreo();expect(service.enviarPorCorreo).not.toHaveBeenCalled();
  });
  it('no envía correo de una identidad anterior ni con destinatario modificado',async()=>{
    const c=create();readyEmail(c);
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let espera=c.enviarCorreo();
    c.onCorreoChange('another@example.invalid');aceptar(true);await espera;expect(service.enviarPorCorreo).not.toHaveBeenCalled();
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));espera=c.enviarCorreo();
    user=18;aceptar(true);await espera;expect(service.enviarPorCorreo).not.toHaveBeenCalled();
  });
});
