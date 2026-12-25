import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { Factura } from '../../core/models/factura.model';
import { FacturaFiscalEmisionComponent } from './factura-fiscal-emision.component';

describe('N7.10.E fiscal issuance UX', () => {
  let httpMock: HttpTestingController;
  const empresaVerificada = signal<number | null>(7);
  const permisoCrear = signal(true);
  const usuarioVerificado = signal(17);
  const tenantContext = {
    empresaIdVerificada: empresaVerificada,
    contextoVerificado: computed(() => empresaVerificada() === null ? null : { empresaId: empresaVerificada(), usuarioId: usuarioVerificado() })
  };
  const alerts={confirmar:vi.fn()};
  const permisos = { puede: vi.fn(() => permisoCrear()) };

  const factura = {
    id: 41,
    numeroFactura: 'FAC-000041',
    fechaEmision: '2026-09-14T18:00:00Z',
    estado: 'Emitida',
    moneda: 'HNL',
    empresaRTN: '08011999123456',
    clienteIdentidadORTN: '0801199912345',
    subtotal: 100,
    descuento: 0,
    impuesto: 15,
    total: 115,
    detalles: [{
      productoId: 9,
      productoVarianteId: 15,
      cantidad: 1,
      precioUnitario: 100,
      descuento: 0,
      impuesto: 15,
      totalLinea: 115
    }]
  } as unknown as Factura;

  beforeEach(() => {
    vi.clearAllMocks();alerts.confirmar.mockResolvedValue(true);
    Object.keys(sessionStorage).filter(key => key.startsWith('solqaryn.emision-fiscal.v1:'))
      .forEach(key => sessionStorage.removeItem(key));
    empresaVerificada.set(7);
    permisoCrear.set(true);
    usuarioVerificado.set(17);
    localStorage.removeItem('solqaryn_empresa_solicitada_id');

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: TenantContextService, useValue: tenantContext },
        { provide: PermisosRuntimeService, useValue: permisos }, {provide:AppAlertService,useValue:alerts}
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.removeItem('solqaryn_empresa_solicitada_id');
    httpMock.verify();
  });

  function createComponent(): FacturaFiscalEmisionComponent {
    const component = TestBed.runInInjectionContext(() => new FacturaFiscalEmisionComponent());
    component.factura = factura;
    component.jurisdiccion = 'jurisdiction-configured';
    component.proveedor = 'provider-adapter';
    component.tipoDocumento = 'invoice-type';
    return component;
  }

  it('uses only the server-verified tenant in the provider-neutral emission contract', async () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '999');
    const component = createComponent();

    await component.emitir();

    const req = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.empresaId).toBe(7);
    expect(req.request.body.jurisdiccion).toBe('jurisdiction-configured');
    expect(req.request.body.proveedor).toBe('provider-adapter');
    expect(req.request.body.tipoDocumento).toBe('invoice-type');
    expect(req.request.body.claveIdempotencia).toBeTruthy();
    expect(req.request.body.hashSnapshot).toBeTruthy();
    req.flush({
      registroId: 1,
      estado: 'Confirmado',
      referenciaExterna: 'external-reference',
      codigoProveedor: 'OK',
      mensaje: 'Confirmado',
      esTransitorio: false,
      idempotente: false,
      reintentoAceptado: false
    });
  });

  it('fails closed when the verified tenant disappears and sends no request', async () => {
    empresaVerificada.set(null);
    const component = createComponent();

    expect(component.formularioValido()).toBe(false);
    await component.emitir();

    httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
  });

  it('reacts to permission revocation and blocks emission without a request', async () => {
    const component = createComponent();
    expect(component.puedeEmitir()).toBe(true);
    expect(component.formularioValido()).toBe(true);

    permisoCrear.set(false);

    expect(component.puedeEmitir()).toBe(false);
    expect(component.formularioValido()).toBe(false);
    await component.emitir();
    httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
  });

  it('reuses the same idempotency key after a transient provider failure', async () => {
    const component = createComponent();

    await component.emitir();
    const first = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    const firstKey = first.request.body.claveIdempotencia as string;
    first.flush(
      { message: 'Proveedor temporalmente no disponible.' },
      { status: 503, statusText: 'Service Unavailable' }
    );

    await component.emitir();
    const retry = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    expect(retry.request.body.claveIdempotencia).toBe(firstKey);
    retry.flush({
      registroId: 2,
      estado: 'Pendiente',
      referenciaExterna: null,
      codigoProveedor: null,
      mensaje: 'Pendiente',
      esTransitorio: true,
      idempotente: true,
      reintentoAceptado: true
    });
  });

  const confirmado = {
    registroId: 3, estado: 'Confirmado', esTransitorio: false,
    idempotente: false, reintentoAceptado: false
  };

  it('rejects a late fiscal result after a user change within the same company', async () => {
    const component = createComponent();
    await component.emitir();
    const req = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    usuarioVerificado.set(18);
    req.flush(confirmado);
    expect(component.resultado()).toBeNull();
    expect(component.emitiendo()).toBe(false);
    expect(component.mostrarFormulario()).toBe(false);
    expect(component.error()).toBe('');
  });

  it('does not expose a late rejection after permission revocation', async () => {
    const component = createComponent();
    await component.emitir();
    const req = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    permisoCrear.set(false);
    req.flush({ ...confirmado, estado: 'Rechazado', mensaje: 'Prior actor details' },
      { status: 422, statusText: 'Unprocessable Entity' });
    expect(component.resultado()).toBeNull();
    expect(component.error()).toBe('');
    expect(component.recuperacionPendiente()).toBe(false);
  });

  it('cancels the old subscription and clears state when the invoice input changes', async () => {
    const component = createComponent();
    await component.emitir();
    const old = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    const oldKey = old.request.body.claveIdempotencia;
    component.factura = { ...factura, id: 42, numeroFactura: 'FAC-000042' };
    expect(old.cancelled).toBe(true);
    expect(component.resultado()).toBeNull();
    expect(component.emitiendo()).toBe(false);
    expect(Object.keys(sessionStorage).some(key => sessionStorage.getItem(key) === oldKey)).toBe(true);
    component.jurisdiccion = 'jurisdiction-configured';
    component.proveedor = 'provider-adapter';
    component.tipoDocumento = 'invoice-type';
    await component.emitir();
    const current = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    expect(current.request.body.facturaId).toBe(42);
    expect(current.request.body.claveIdempotencia).not.toBe(oldKey);
    current.flush(confirmado);
    expect(component.resultado()?.registroId).toBe(3);
  });

  for (const completion of ['resolve', 'reject'] as const) {
    it(`ignores an old snapshot ${completion} while the new invoice is sending`, async () => {
      const component = createComponent();
      let finish!: (value: string) => void;
      let fail!: (reason: Error) => void;
      const delayed = new Promise<string>((resolve, reject) => { finish = resolve; fail = reject; });
      const hashing = component as unknown as { crearHashSnapshot(value: Factura): Promise<string> };
      vi.spyOn(hashing, 'crearHashSnapshot').mockReturnValueOnce(delayed).mockResolvedValue('sha256:current');
      const first = component.emitir();
      await vi.waitFor(()=>expect(hashing.crearHashSnapshot).toHaveBeenCalledTimes(1));
      component.factura = { ...factura, id: 42 };
      component.jurisdiccion = 'jurisdiction-configured';
      component.proveedor = 'provider-adapter';
      component.tipoDocumento = 'invoice-type';
      await component.emitir();
      const current = httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
      if (completion === 'resolve') finish('sha256:previous');
      else fail(new Error('Previous snapshot failed'));
      await first;
      expect(component.emitiendo()).toBe(true);
      expect(component.error()).toBe('');
      httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
      current.flush(confirmado);
    });
  }

  it('does not reopen a confirmed emission through a configuration change', async () => {
    const component = createComponent();
    await component.emitir();
    httpMock.expectOne(`${environment.apiUrl}/facturacion-fiscal/emisiones`).flush(confirmado);
    component.configuracionCambio();
    expect(component.resultado()?.estado).toBe('Confirmado');
    expect(component.formularioValido()).toBe(false);
    await component.emitir();
    httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
  });

  it('rejects out-of-contract branch identifiers without sending a request', async () => {
    const component = createComponent();
    component.ambitoSucursal = 'sucursal';
    for (const invalid of [0, -1, 1.5, 2147483648, Number.NaN, Number.POSITIVE_INFINITY]) {
      component.sucursalId = invalid;
      expect(component.formularioValido()).toBe(false);
      await component.emitir();
    }
    component.sucursalId = 1;
    expect(component.formularioValido()).toBe(true);
    httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
  });
  it('rechaza emisión sin clave ni POST y revalida perfil fiscal tras confirmar',async()=>{
    const c=createComponent();alerts.confirmar.mockResolvedValueOnce(false);await c.emitir();
    httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
    expect(Object.keys(sessionStorage).filter(k=>k.startsWith('solqaryn.emision-fiscal.v1:'))).toEqual([]);
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const espera=c.emitir();
    c.proveedor='modificado';aceptar(true);await espera;httpMock.expectNone(`${environment.apiUrl}/facturacion-fiscal/emisiones`);
  });
});
