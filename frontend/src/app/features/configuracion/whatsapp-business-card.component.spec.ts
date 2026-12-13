import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { WhatsappBusinessCardComponent } from './whatsapp-business-card.component';

describe('N7.6.E WhatsApp Business UX', () => {
  let httpMock: HttpTestingController;
  const empresaVerificada = signal<number | null>(7);
  const usuarioVerificado = signal(3);
  const permisoEditar = signal(true);
  const contextoVerificado = computed<TenantContextoVerificado | null>(() => {
    const empresaId = empresaVerificada();
    const usuarioId = usuarioVerificado();
    return empresaId === null ? null : { empresaId, usuarioId, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  });
  const tenantContext = { empresaIdVerificada: empresaVerificada, contextoVerificado };
  const permisos = { puede: vi.fn(() => permisoEditar()) };

  beforeEach(() => {
    vi.clearAllMocks();
    empresaVerificada.set(7);
    usuarioVerificado.set(3);
    permisoEditar.set(true);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: TenantContextService, useValue: tenantContext },
        { provide: PermisosRuntimeService, useValue: permisos }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent(): WhatsappBusinessCardComponent {
    return TestBed.runInInjectionContext(() => new WhatsappBusinessCardComponent());
  }

  it('uses only the verified tenant context when consulting WhatsApp', () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '999');
    const component = createComponent();

    component.consultarEstado();

    const req = httpMock.expectOne(`${environment.apiUrl}/whatsapp/iniciar-whatsapp`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ empresaId: 7 });
    req.flush({
      status: 'CONFIGURADA_SIN_SESION',
      qr: null,
      numeroTelefonoE164: '+50499999999',
      requiereProveedorSesion: true
    });

    expect(component.empresaId()).toBe(7);
    expect(component.etiquetaProveedor()).toBe('Requerido');
    localStorage.removeItem('solqaryn_empresa_solicitada_id');
  });

  it('fails closed without a verified tenant and sends no request', () => {
    empresaVerificada.set(null);
    const component = createComponent();

    component.consultarEstado();

    httpMock.expectNone(`${environment.apiUrl}/whatsapp/iniciar-whatsapp`);
    expect(component.error()).toBe('No hay una empresa activa válida para consultar.');
    expect(component.estado()).toBeNull();
  });

  it('does not claim the provider is ready before the first verified response', () => {
    const component = createComponent();

    expect(component.etiquetaProveedor()).toBe('Pendiente de consulta');
  });

  it('reacts to permission changes instead of freezing the initial permission value', () => {
    const component = createComponent();
    expect(component.puedeEditar()).toBe(true);

    permisoEditar.set(false);

    expect(component.puedeEditar()).toBe(false);
    component.consultarEstado();
    httpMock.expectNone(`${environment.apiUrl}/whatsapp/iniciar-whatsapp`);
    expect(component.error()).toBe('No tienes permiso para iniciar o consultar la sesión de WhatsApp Business.');
  });

  const endpoint = `${environment.apiUrl}/whatsapp/iniciar-whatsapp`;
  const status = (phone: string) => ({
    status: 'CONFIGURADA_SIN_SESION', qr: 'data:image/png;base64,ZmFrZQ==',
    numeroTelefonoE164: phone, requiereProveedorSesion: true
  });

  it('discards a prior QR and phone immediately when the tenant or user changes', () => {
    const component = createComponent();
    component.consultarEstado();
    httpMock.expectOne(endpoint).flush(status('+50400000001'));
    expect(component.qrSeguro()).toBeTruthy();
    usuarioVerificado.set(4);
    expect(component.estado()).toBeNull();
    expect(component.qrSeguro()).toBeNull();
    TestBed.tick();
    component.consultarEstado();
    httpMock.expectOne(endpoint).flush(status('+50400000002'));
    expect(component.estado()?.numeroTelefonoE164).toBe('+50400000002');
    empresaVerificada.set(8);
    expect(component.estado()).toBeNull();
    expect(component.etiquetaProveedor()).toBe('Pendiente de consulta');
  });

  it('does not let an old response or finalizer replace the new request', () => {
    const component = createComponent();
    component.consultarEstado();
    const old = httpMock.expectOne(endpoint);
    empresaVerificada.set(8);
    TestBed.tick();
    component.consultarEstado();
    const fresh = httpMock.expectOne(endpoint);
    expect(fresh.request.body).toEqual({ empresaId: 8 });
    old.flush(status('+50400000001'));
    expect(component.loading()).toBe(true);
    expect(component.estado()).toBeNull();
    fresh.flush(status('+50400000002'));
    expect(component.estado()?.numeroTelefonoE164).toBe('+50400000002');
    expect(component.loading()).toBe(false);
  });

  it('hides a previous successful QR when permission is revoked and does not restore it on grant', () => {
    const component = createComponent();
    component.consultarEstado();
    httpMock.expectOne(endpoint).flush(status('+50400000001'));
    permisoEditar.set(false);
    expect(component.qrSeguro()).toBeNull();
    expect(component.estado()).toBeNull();
    TestBed.tick();
    permisoEditar.set(true);
    expect(component.estado()).toBeNull();
    expect(component.etiquetaEstado()).toBe('SIN CONSULTAR');
  });

  it('rejects a stale error after permission revocation', () => {
    const component = createComponent();
    component.consultarEstado();
    const old = httpMock.expectOne(endpoint);
    permisoEditar.set(false);
    TestBed.tick();
    old.flush({ detail: 'Error anterior' }, { status: 403, statusText: 'Forbidden' });
    expect(component.error()).toBeNull();
    expect(component.loading()).toBe(false);
  });

  it('serializes repeated clicks and fails closed on a malformed response', () => {
    const component = createComponent();
    component.consultarEstado();
    component.consultarEstado();
    httpMock.expectOne(endpoint).flush({ status: 'OK', qr: null });
    expect(component.estado()).toBeNull();
    expect(component.error()).toContain('estado válido');
    expect(component.loading()).toBe(false);
  });

  it('clears previous details on refresh and recovery after a server error', () => {
    const component = createComponent();
    component.consultarEstado();
    httpMock.expectOne(endpoint).flush(status('+50400000001'));
    component.consultarEstado();
    expect(component.estado()).toBeNull();
    httpMock.expectOne(endpoint).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(component.error()).toBeTruthy();
    expect(component.qrSeguro()).toBeNull();
    component.consultarEstado();
    httpMock.expectOne(endpoint).flush(status('+50400000002'));
    expect(component.error()).toBeNull();
    expect(component.estado()?.numeroTelefonoE164).toBe('+50400000002');
  });

});
