import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { EmailEmpresarialCardComponent } from './email-empresarial-card.component';

describe('N7.7.E correo empresarial UX', () => {
  let httpMock: HttpTestingController;
  const empresaVerificada = signal<number | null>(7);
  const permisoVer = signal(true);
  const permisoCrear = signal(true);
  const usuario = signal(1);
  const contextoVerificado = computed(() => {
    const empresaId = empresaVerificada();
    return empresaId === null ? null : { empresaId, usuarioId: usuario(), rolId: 2, rolNombre: 'Operador', esAdministrador: false };
  });
  const tenantContext = { empresaIdVerificada: empresaVerificada, contextoVerificado };
  const permisos = {
    puede: vi.fn((_modulo: string, accion: string) => accion === 'Ver' ? permisoVer() : permisoCrear())
  };

  const alerts={confirmar:vi.fn()};
  beforeEach(() => {
    vi.clearAllMocks();alerts.confirmar.mockResolvedValue(true);
    empresaVerificada.set(7); usuario.set(1);
    permisoVer.set(true);
    permisoCrear.set(true);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: TenantContextService, useValue: tenantContext },
        { provide: PermisosRuntimeService, useValue: permisos }, {provide:AppAlertService,useValue:alerts}
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent(): EmailEmpresarialCardComponent {
    return TestBed.runInInjectionContext(() => new EmailEmpresarialCardComponent());
  }

  it('queries only the verified tenant and ignores a requested tenant from localStorage', async () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '999');
    const component = createComponent();

    component.cargar();

    const req = httpMock.expectOne(request =>
      request.url === `${environment.apiUrl}/email-empresarial/tenants/7` &&
      request.params.get('pagina') === '1' &&
      request.params.get('tamano') === '25');
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: '', errors: [], data: { items: [], pagina: 1, tamano: 25, total: 0 } });

    expect(component.empresaId()).toBe(7);
    expect(component.total()).toBe(0);
    localStorage.removeItem('solqaryn_empresa_solicitada_id');
  });

  it('sends Idempotency-Key and preserves it after a failed retryable request', async () => {
    const component = createComponent();
    component.destinatario = 'cliente@example.com';
    component.asunto = 'Factura lista';
    component.cuerpoHtml = '<p>Su factura está disponible.</p>';
    component.cuerpoTexto = 'Su factura está disponible.';
    const originalKey = component.claveIdempotencia();

    await component.registrar();

    const req = httpMock.expectOne(`${environment.apiUrl}/email-empresarial/tenants/7`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Idempotency-Key')).toBe(originalKey);
    expect(req.request.body).toMatchObject({
      destinatario: 'cliente@example.com',
      asunto: 'Factura lista',
      cuerpoTexto: 'Su factura está disponible.'
    });
    req.flush(
      { title: 'Servicio no disponible', detail: 'Proveedor temporalmente no disponible.' },
      { status: 503, statusText: 'Service Unavailable' });

    expect(component.claveIdempotencia()).toBe(originalKey);
    expect(component.error()).toBe('Proveedor temporalmente no disponible.');
  });

  it.each([
    ['GET', 'EMAIL_TENANT_CONTEXT_MISMATCH', 'La empresa activa no coincide con la de la solicitud.'],
    ['GET', 'EMAIL_TENANT_FORBIDDEN', 'No tienes acceso a la empresa solicitada.'],
    ['POST', 'EMAIL_TENANT_CONTEXT_MISMATCH', 'La empresa activa no coincide con la de la solicitud.'],
    ['POST', 'EMAIL_TENANT_FORBIDDEN', 'No tienes acceso a la empresa solicitada.']
  ])('muestra el mensaje de empresa por código en %s / %s', async (metodo, code, mensaje) => {
    const component = createComponent();
    if (metodo === 'GET') component.cargar();
    else {
      component.destinatario = 'fixture@example.invalid';
      component.asunto = 'Fixture';
      component.cuerpoTexto = 'Fixture';
      component.cuerpoHtml = '<p>Fixture</p>';
      await component.registrar();
    }
    const req = httpMock.expectOne(r => r.url === `${environment.apiUrl}/email-empresarial/tenants/7` && r.method === metodo);
    const key = component.claveIdempotencia();
    req.flush({ code, title: 'Título anterior', detail: 'Texto anterior del contrato.' }, { status: 403, statusText: 'Forbidden' });
    expect(component.error()).toBe(mensaje);
    expect(component.claveIdempotencia()).toBe(key);
    expect(component.items()).toEqual([]);
  });

  it('rotates Idempotency-Key only after a successful durable registration', async () => {
    const component = createComponent();
    component.destinatario = 'cliente@example.com';
    component.asunto = 'Factura lista';
    component.cuerpoHtml = '<p>Lista</p>';
    const originalKey = component.claveIdempotencia();

    await component.registrar();

    const post = httpMock.expectOne(`${environment.apiUrl}/email-empresarial/tenants/7`);
    post.flush({
      success: true,
      message: '',
      errors: [],
      data: {
        mensajeId: '11111111-1111-1111-1111-111111111111',
        empresaId: 7,
        destinatario: 'cliente@example.com',
        asunto: 'Factura lista',
        plantillaCodigo: null,
        plantillaVersion: null,
        estado: 0,
        intentos: 0,
        correlationId: null,
        providerMessageId: null,
        creadoEnUtc: '2026-09-14T17:00:00Z',
        disponibleDesdeUtc: '2026-09-14T17:00:00Z',
        entregadoEnUtc: null,
        rebotadoEnUtc: null
      }
    });

    const refresh = httpMock.expectOne(request => request.url === `${environment.apiUrl}/email-empresarial/tenants/7`);
    refresh.flush({ success: true, message: '', errors: [], data: { items: [], pagina: 1, tamano: 25, total: 0 } });

    expect(component.claveIdempotencia()).not.toBe(originalKey);
    expect(component.success()).toContain('11111111-1111-1111-1111-111111111111');
  });

  it('fails closed without a verified tenant and emits no HTTP request', async () => {
    empresaVerificada.set(null);
    const component = createComponent();
    component.destinatario = 'cliente@example.com';
    component.asunto = 'Factura';
    component.cuerpoTexto = 'Contenido';

    await component.registrar();
    component.cargar();

    httpMock.expectNone(request => request.url.includes('/email-empresarial/'));
    expect(component.items()).toEqual([]);
    expect(component.total()).toBe(0);
    expect(component.error()).toBe('Verifica que estés en la empresa correcta, que tengas permiso y que el borrador sea válido.');
  });

  it('maps queue state labels and applies bounded filters', async () => {
    const component = createComponent();
    component.estadoFiltro = 2;
    component.correlationFiltro = ' corr-77 ';

    component.aplicarFiltros();

    const req = httpMock.expectOne(request =>
      request.url === `${environment.apiUrl}/email-empresarial/tenants/7` &&
      request.params.get('estado') === '2' &&
      request.params.get('correlationId') === 'corr-77');
    req.flush({ success: true, message: '', errors: [], data: { items: [], pagina: 1, tamano: 25, total: 0 } });

    expect(component.etiquetaEstado(2)).toBe('Reintento pendiente');
  });
  const row = (empresaId: number, mensajeId = '11111111-1111-1111-1111-111111111111') => ({
    mensajeId, empresaId, destinatario: 'fixture@example.invalid', asunto: 'Fixture',
    plantillaCodigo: null, plantillaVersion: null, estado: 0, intentos: 0,
    correlationId: null, providerMessageId: null, creadoEnUtc: '2026-12-13T00:00:00Z',
    disponibleDesdeUtc: '2026-12-13T00:00:00Z', entregadoEnUtc: null, rebotadoEnUtc: null
  });
  const envelope = (data: unknown) => ({ success: true, data, message: '', errors: [] });
  const page = (items: ReturnType<typeof row>[] = []) => envelope({ items, total: items.length, pagina: 1, tamano: 25 });
  const endpoint = (id: number) => `${environment.apiUrl}/email-empresarial/tenants/${id}`;
  const draft = (c: EmailEmpresarialCardComponent) => {
    c.destinatario = 'fixture@example.invalid'; c.asunto = 'Fixture'; c.cuerpoHtml = '<p>Fixture</p>';
  };

  it('oculta datos anteriores inmediatamente y descarta respuestas tardías al cambiar de empresa', async () => {
    const c = createComponent();
    c.cargar(); httpMock.expectOne(r => r.url === endpoint(7)).flush(page([row(7)]));
    expect(c.items()).toHaveLength(1);
    draft(c); c.cargar();
    const old = httpMock.expectOne(r => r.url === endpoint(7));
    empresaVerificada.set(8);
    expect(c.items()).toEqual([]);
    c.cargar();
    const latest = httpMock.expectOne(r => r.url === endpoint(8));
    latest.flush(page([row(8)])); old.flush(page([row(7)]));
    expect(c.items().map(item => item.empresaId)).toEqual([8]);
    expect(c.destinatario).toBe('');
  });

  it('no acepta una respuesta de la misma empresa cuando cambió el usuario', async () => {
    const c = createComponent();
    draft(c); await c.registrar();
    const post = httpMock.expectOne(endpoint(7));
    usuario.set(2);
    post.flush(envelope(row(7)));
    expect(c.success()).toBeNull();
    c.cargar(); httpMock.expectOne(r => r.url === endpoint(7)).flush(page());
    expect(c.destinatario).toBe('');
  });

  it('rechaza sobres fallidos, filas de otra empresa y consultas superadas', async () => {
    const c = createComponent();
    c.cargar(); const old = httpMock.expectOne(r => r.url === endpoint(7));
    c.cargar(); const latest = httpMock.expectOne(r => r.url === endpoint(7));
    latest.flush(page([row(8)])); old.flush(page([row(7)]));
    expect(c.items()).toEqual([]); expect(c.error()).toBeTruthy();
    c.cargar(); httpMock.expectOne(r => r.url === endpoint(7)).flush({ ...page([row(7)]), success: false });
    expect(c.items()).toEqual([]);
  });

  it('bloquea doble registro y conserva borrador y clave ante respuesta discordante', async () => {
    const c = createComponent(); draft(c);
    const key = c.claveIdempotencia();
    await c.registrar(); await c.registrar(); c.limpiarBorrador();
    const post = httpMock.expectOne(endpoint(7));
    post.flush(envelope(row(8)));
    expect(c.success()).toBeNull(); expect(c.error()).toBeTruthy();
    expect(c.claveIdempotencia()).toBe(key); expect(c.destinatario).toBe('fixture@example.invalid');
    await c.registrar(); const retry = httpMock.expectOne(endpoint(7));
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush({ title: 'Sin servicio' }, { status: 503, statusText: 'Unavailable' });
  });

  it('no reutiliza una clave para un payload modificado tras un error', async () => {
    const c = createComponent(); draft(c);
    await c.registrar(); const first = httpMock.expectOne(endpoint(7));
    const key = first.request.headers.get('Idempotency-Key');
    first.flush({ title: 'Sin servicio' }, { status: 503, statusText: 'Unavailable' });
    c.asunto = 'Otro fixture';
    await c.registrar(); const second = httpMock.expectOne(endpoint(7));
    expect(second.request.headers.get('Idempotency-Key')).not.toBe(key);
    second.flush({ title: 'Sin servicio' }, { status: 503, statusText: 'Unavailable' });
  });

  it('bloquea registro cuando se revoca lectura aunque se conserve Crear', async () => {
    const c = createComponent(); permisoVer.set(false);
    draft(c); await c.registrar();
    httpMock.expectNone(r => r.url.includes('/email-empresarial/'));
    expect(c.items()).toEqual([]); expect(c.error()).toBeTruthy();
  });


  it('rechaza registro sin enviar y revalida destinatario e identidad tras diálogo',async()=>{
    const c=createComponent();draft(c);const clave=c.claveIdempotencia();
    alerts.confirmar.mockResolvedValueOnce(false);await c.registrar();httpMock.expectNone(r=>r.method==='POST');expect(c.claveIdempotencia()).toBe(clave);
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));let op=c.registrar();
    c.destinatario='otro@example.invalid';aceptar(true);await op;httpMock.expectNone(r=>r.method==='POST');
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));op=c.registrar();
    usuario.set(2);aceptar(true);await op;httpMock.expectNone(r=>r.method==='POST');
  });
});
