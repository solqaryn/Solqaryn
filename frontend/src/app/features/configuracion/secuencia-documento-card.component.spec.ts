import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormBuilder } from '@angular/forms';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { SecuenciaDocumentoCardComponent } from './secuencia-documento-card.component';

describe('N6.6.E Numeraciones frontend UX', () => {
  let httpMock: HttpTestingController;
  const empresaIdVerificada = signal<number | null>(7);
  const usuario = signal(1), lectura = signal(true), edicion = signal(true);
  const contextoVerificado = computed(() => {
    const empresaId = empresaIdVerificada();
    return empresaId === null ? null : { empresaId, usuarioId: usuario(), rolId: 2, rolNombre: 'Operador', esAdministrador: false };
  });
  const tenant = { empresaIdVerificada, contextoVerificado };
  const permisos = { puede: vi.fn((_modulo: string, accion: string) => accion === 'Ver' ? lectura() : edicion()) };
  const snackBar = { open: vi.fn() };

  const alerts={confirmar:vi.fn()};
  beforeEach(() => {
    vi.clearAllMocks();alerts.confirmar.mockResolvedValue(true);
    empresaIdVerificada.set(7); usuario.set(1); lectura.set(true); edicion.set(true);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        FormBuilder,
        { provide: TenantContextService, useValue: tenant },
        { provide: PermisosRuntimeService, useValue: permisos },
        { provide: MatSnackBar, useValue: snackBar }, {provide:AppAlertService,useValue:alerts}
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent(): SecuenciaDocumentoCardComponent {
    return TestBed.runInInjectionContext(() => new SecuenciaDocumentoCardComponent());
  }

  it('queries the sequence using the verified tenant and selected document scope', async () => {
    const component = createComponent();
    component.ngOnInit();
    component.form.setValue({ tipoDocumento: 'FACTURA', sucursalId: 3 });
    component.consultar();

    const req = httpMock.expectOne(request => request.url === `${environment.apiUrl}/secuencias-documento`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('empresaId')).toBe('7');
    expect(req.request.params.get('sucursalId')).toBe('3');
    expect(req.request.params.get('tipoDocumento')).toBe('FACTURA');
    req.flush({
      success: true,
      data: {
        empresaId: 7,
        sucursalId: 3,
        tipoDocumento: 'FACTURA',
        ultimoValor: 12,
        prefijo: 'FAC-',
        longitudNumero: 8,
        activa: true,
        ultimoNumeroFormateado: 'FAC-00000012'
      },
      message: '',
      errors: []
    });

    expect(component.loading()).toBe(false);
    expect(component.secuencia()?.empresaId).toBe(7);
    expect(component.secuencia()?.ultimoNumeroFormateado).toBe('FAC-00000012');
  });

  it('fails closed without a verified tenant and sends no request', async () => {
    empresaIdVerificada.set(null);
    const component = createComponent();
    component.consultar();

    expect(component.secuencia()).toBeNull();
    httpMock.expectNone(`${environment.apiUrl}/secuencias-documento`);
  });

  it('no utiliza una secuencia de otra empresa ni una consulta rechazada', async () => {
    const component = createComponent();
    component.ngOnInit();
    component.consultar();
    const req = httpMock.expectOne(request => request.url === `${environment.apiUrl}/secuencias-documento`);
    empresaIdVerificada.set(8);
    req.flush({ success: true, data: { empresaId: 7, sucursalId: null, tipoDocumento: 'FACTURA', activa: true } });
    expect(component.secuenciaVigente()).toBeNull();
    await component.reservarSiguiente();
    httpMock.expectNone(`${environment.apiUrl}/secuencias-documento/siguiente`);
    component.consultar();
    httpMock.expectOne(request => request.url === `${environment.apiUrl}/secuencias-documento`).flush({ success: false, message: 'Consulta rechazada.', data: null });
    expect(component.errorMessage()).toBe('Consulta rechazada.');
    expect(component.secuenciaVigente()).toBeNull();
  });

  it('reserves the next number inside the same verified scope and refreshes the query', async () => {
    const component = createComponent();
    component.ngOnInit();
    consultarValida(component);

    await component.reservarSiguiente();

    const reserve = httpMock.expectOne(`${environment.apiUrl}/secuencias-documento/siguiente`);
    expect(reserve.request.method).toBe('POST');
    expect(reserve.request.body).toEqual({ empresaId: 7, sucursalId: null, tipoDocumento: 'FACTURA' });
    reserve.flush({
      success: true,
      data: { empresaId: 7, sucursalId: null, tipoDocumento: 'FACTURA', valor: 13, numero: 'FAC-00000013' },
      message: 'Número reservado correctamente.',
      errors: []
    });

    expect(snackBar.open).toHaveBeenCalledWith('Número reservado: FAC-00000013', 'Cerrar', { duration: 5000 });

    const refresh = httpMock.expectOne(request => request.url === `${environment.apiUrl}/secuencias-documento`);
    expect(refresh.request.params.get('empresaId')).toBe('7');
    expect(refresh.request.params.get('tipoDocumento')).toBe('FACTURA');
    refresh.flush({
      success: true,
      data: {
        empresaId: 7,
        sucursalId: null,
        tipoDocumento: 'FACTURA',
        ultimoValor: 13,
        prefijo: 'FAC-',
        longitudNumero: 8,
        activa: true,
        ultimoNumeroFormateado: 'FAC-00000013'
      },
      message: '',
      errors: []
    });

    expect(component.secuencia()?.ultimoValor).toBe(13);
  });
  const endpoint = `${environment.apiUrl}/secuencias-documento`;
  const fila = (empresaId = 7, ultimoValor = 12) => ({
    empresaId, sucursalId: null, tipoDocumento: 'FACTURA', ultimoValor, prefijo: 'FAC-',
    longitudNumero: 8, activa: true, ultimoNumeroFormateado: 'FAC-' + String(ultimoValor).padStart(8, '0')
  });
  const ok = (data: unknown) => ({ success: true, data, message: '', errors: [] });
  function consultarValida(c: SecuenciaDocumentoCardComponent) {
    c.consultar(); httpMock.expectOne(r => r.url === endpoint).flush(ok(fila()));
  }

  it('muestra la serie fiscal interna como protegida y nunca intenta reservarla manualmente', async () => {
    const c = createComponent(); c.ngOnInit();
    c.form.controls.tipoDocumento.setValue(' fiscal_interno_factura ');
    c.consultar();
    const req = httpMock.expectOne(r => r.url === endpoint);
    expect(req.request.params.get('tipoDocumento')).toBe('FISCAL_INTERNO_FACTURA');
    req.flush(ok({ ...fila(), tipoDocumento: 'FISCAL_INTERNO_FACTURA', prefijo: 'INT-', ultimoNumeroFormateado: 'INT-00000012' }));
    expect(c.secuenciaVigente()?.ultimoValor).toBe(12);
    expect(c.serieFiscalInterna()).toBe(true);
    await c.reservarSiguiente();
    expect(alerts.confirmar).not.toHaveBeenCalled();
    httpMock.expectNone(endpoint+'/siguiente');
    expect(c.reserving()).toBe(false);
    expect(c.secuenciaVigente()?.ultimoValor).toBe(12);
    c.form.controls.tipoDocumento.setValue('FACTURA');
    consultarValida(c);
    expect(c.serieFiscalInterna()).toBe(false);
    await c.reservarSiguiente();
    expect(alerts.confirmar).toHaveBeenCalledTimes(1);
    httpMock.expectOne(endpoint+'/siguiente').flush(ok({empresaId: 7, sucursalId: null, tipoDocumento: 'FACTURA', valor: 13, numero: 'FAC-00000013'}));
    httpMock.expectOne(r => r.url === endpoint).flush(ok(fila(7,13)));
    expect(c.secuenciaVigente()?.ultimoValor).toBe(13);
  });

  it('una reserva incierta exige consulta nueva y nunca se reenvía automáticamente', async () => {
    const c = createComponent(); c.ngOnInit(); consultarValida(c);
    await c.reservarSiguiente(); await c.reservarSiguiente();
    const post = httpMock.expectOne(endpoint+'/siguiente');
    post.flush({ message: 'Sin servicio' }, { status: 503, statusText: 'Unavailable' });
    expect(c.secuencia()).toBeNull(); expect(c.errorMessage()).toContain('Consulta la numeración vigente');
    await c.reservarSiguiente(); httpMock.expectNone(endpoint+'/siguiente');
    consultarValida(c); expect(c.secuencia()?.ultimoValor).toBe(12);
  });

  it('rechaza una reserva con valor o formato discordante y no anuncia éxito', async () => {
    const c = createComponent(); c.ngOnInit(); consultarValida(c);
    await c.reservarSiguiente();
    httpMock.expectOne(endpoint+'/siguiente').flush(ok({ empresaId: 7, sucursalId: null, tipoDocumento: 'FACTURA', valor: 12, numero: 'FAC-00000012' }));
    expect(c.secuencia()).toBeNull(); expect(snackBar.open).not.toHaveBeenCalled();
    expect(c.errorMessage()).toContain('Consulta la numeración vigente');
    await c.reservarSiguiente(); httpMock.expectNone(endpoint+'/siguiente');
  });

  it('el cambio de usuario en la misma empresa oculta inmediatamente el contador y descarta respuestas tardías', async () => {
    const c = createComponent(); c.ngOnInit(); consultarValida(c);
    c.consultar(); const old = httpMock.expectOne(r => r.url === endpoint);
    usuario.set(2); expect(c.secuencia()).toBeNull();
    c.consultar(); const current = httpMock.expectOne(r => r.url === endpoint);
    current.flush(ok(fila(7, 30))); old.flush(ok(fila(7, 12)));
    expect(c.secuencia()?.ultimoValor).toBe(30);
  });

  it('ignora una reserva tardía de la sesión anterior incluso en la misma empresa', async () => {
    const c = createComponent(); c.ngOnInit(); consultarValida(c); await c.reservarSiguiente();
    const old = httpMock.expectOne(endpoint+'/siguiente');
    usuario.set(2);
    c.consultar(); httpMock.expectOne(r => r.url === endpoint).flush(ok(fila(7, 20)));
    old.flush(ok({ empresaId: 7, sucursalId: null, tipoDocumento: 'FACTURA', valor: 13, numero: 'FAC-00000013' }));
    expect(snackBar.open).not.toHaveBeenCalled(); expect(c.secuencia()?.ultimoValor).toBe(20);
    expect(c.reserving()).toBe(false);
  });

  it('revocar lectura oculta datos y bloquea tanto consulta como reserva', async () => {
    const c = createComponent(); c.ngOnInit(); consultarValida(c);
    lectura.set(false); expect(c.secuencia()).toBeNull();
    c.consultar(); await c.reservarSiguiente(); httpMock.expectNone(r => r.url.startsWith(endpoint));
    expect(c.puedeEditar()).toBe(false);
  });

  it('invalida el contador al cambiar el tipo e ignora la consulta del ámbito anterior', async () => {
    const c = createComponent(); c.ngOnInit(); consultarValida(c);
    c.consultar(); const old = httpMock.expectOne(r => r.url === endpoint);
    c.form.controls.tipoDocumento.setValue('RECIBO');
    expect(c.secuencia()).toBeNull(); old.flush(ok(fila()));
    await c.reservarSiguiente(); httpMock.expectNone(endpoint+'/siguiente');
    expect(c.secuencia()).toBeNull();
  });

  it('rechaza sobres incompletos y valores que no se pueden representar sin pérdida de precisión', async () => {
    const c = createComponent(); c.ngOnInit(); c.consultar();
    httpMock.expectOne(r => r.url === endpoint).flush(ok(null));
    expect(c.errorMessage()).toBeTruthy();
    c.consultar(); httpMock.expectOne(r => r.url === endpoint).flush(ok({ ...fila(), ultimoValor: Number.MAX_SAFE_INTEGER + 1 }));
    expect(c.secuencia()).toBeNull(); expect(c.errorMessage()).toBeTruthy();
  });


  it('rechaza reserva sin consumir secuencia y no usa autorización anterior tras cambiar ámbito',async()=>{
    const c=createComponent();c.ngOnInit();consultarValida(c);
    alerts.confirmar.mockResolvedValueOnce(false);await c.reservarSiguiente();httpMock.expectNone(endpoint+'/siguiente');
    expect(c.secuenciaVigente()).toBeTruthy();
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const pending=c.reservarSiguiente();
    c.form.controls.tipoDocumento.setValue('OTRO');aceptar(true);await pending;httpMock.expectNone(endpoint+'/siguiente');
  });
});
