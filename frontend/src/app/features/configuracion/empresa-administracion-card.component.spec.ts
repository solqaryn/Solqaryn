import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FormBuilder } from '@angular/forms';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EmpresaAdministracionCardComponent } from './empresa-administracion-card.component';

describe('N6.1.E Empresa administration UX', () => {
  let httpMock: HttpTestingController;
  const permisos = { puede: vi.fn(() => true) };
  const generacionSesion = signal(1);
  const caps = { ver: true, crear: true, editar: true, activar: true, desactivar: true };
  const snackBar = { open: vi.fn() };
  const alerts = { confirmar: vi.fn(), notificar: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks(); generacionSesion.set(1);alerts.confirmar.mockResolvedValue(true);alerts.notificar.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        FormBuilder,
        { provide: AuthService, useValue: { generacionSesion } },
        { provide: PermisosRuntimeService, useValue: permisos },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: AppAlertService, useValue: alerts }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent(): EmpresaAdministracionCardComponent {
    const component = TestBed.runInInjectionContext(() => new EmpresaAdministracionCardComponent());
    component.capacidades = caps;
    return component;
  }

  it('loads the list and settles the loading state', async () => {
    const component = createComponent();
    component.ngOnInit();

    const req = httpMock.expectOne(`${environment.apiUrl}/empresas/plataforma`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, data: [{ id: 1, nombre: 'Empresa Uno', activa: true, fechaCreacion: '', fechaActualizacion: '' }] });

    expect(component.loading()).toBe(false);
    expect(component.empresas()).toHaveLength(1);
    expect(component.puedeCrear()).toBe(true);
    expect(component.puedeDesactivar()).toBe(true);
  });

  it('preserves an explicit inactive filter', async () => {
    const component = createComponent();
    component.cambiarEstado('inactivas');

    const req = httpMock.expectOne(request => request.url === `${environment.apiUrl}/empresas/plataforma`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('activa')).toBe('false');
    req.flush({ success: true, data: [] });

    expect(component.loading()).toBe(false);
    expect(component.empresas()).toEqual([]);
  });

  it('keeps the newest filter result when responses arrive out of order', async () => {
    const component = createComponent();
    component.cargar();
    const older = httpMock.expectOne(request => request.url === `${environment.apiUrl}/empresas/plataforma` && !request.params.has('activa'));

    component.cambiarEstado('inactivas');
    const newest = httpMock.expectOne(request => request.url === `${environment.apiUrl}/empresas/plataforma` && request.params.get('activa') === 'false');

    newest.flush({ success: true, data: [{ id: 2, nombre: 'Empresa Inactiva', activa: false, fechaCreacion: '', fechaActualizacion: '' }] });
    expect(component.empresas().map(item => item.id)).toEqual([2]);
    expect(component.loading()).toBe(false);

    older.flush({ success: true, data: [{ id: 1, nombre: 'Respuesta Obsoleta', activa: true, fechaCreacion: '', fechaActualizacion: '' }] });

    expect(component.empresas().map(item => item.id)).toEqual([2]);
    expect(component.estado()).toBe('inactivas');
    expect(component.loading()).toBe(false);
  });

  it('rejects a whitespace-only company name without sending a write', async () => {
    const component = createComponent();
    cargarValida(component, []);
    await component.nueva();
    component.form.patchValue({ nombre: '   ' });
    component.guardar();

    expect(component.form.controls.nombre.hasError('whitespace')).toBe(true);
    httpMock.expectNone(`${environment.apiUrl}/empresas/plataforma`);
  });

  it('uses the canonical state endpoint and updates the local row', async () => {
    const component = createComponent();
    cargarValida(component, [fila(7)]);
    await component.cambiarActivo(component.empresas()[0], false);

    const req = httpMock.expectOne(`${environment.apiUrl}/empresas/7/desactivar`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({});
    req.flush({ success: true, data: { id: 7, nombre: 'Empresa Siete', activa: false, fechaCreacion: '', fechaActualizacion: '' } });

    expect(component.empresas()[0].activa).toBe(false);
    expect(component.operandoId()).toBeNull();
    expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({tipo:'success',titulo:'Estado actualizado'}));
  });
  const endpoint = `${environment.apiUrl}/empresas`;
  const fila = (id = 7, activa = true, nombre = 'Empresa Siete') => ({ id, nombre, activa, fechaCreacion: '', fechaActualizacion: '' });
  const ok = (data: unknown) => ({ success: true, data, message: '', errors: [] });
  function cargarValida(c: EmpresaAdministracionCardComponent, rows = [fila()]) {
    c.cargar(); httpMock.expectOne(r => r.url === endpoint+'/plataforma').flush(ok(rows));
  }

  it('bloquea consultas y mutaciones directas sin autorización de lectura de plataforma', async () => {
    const c = createComponent(); c.capacidades = { ...caps, ver: false };
    c.ngOnInit(); c.cargar(); c.ver(7); c.nueva(); c.editar(fila()); c.guardar(); await c.cambiarActivo(fila(), false);
    httpMock.expectNone(r => r.url.startsWith(endpoint));
    expect(c.empresas()).toEqual([]); expect(c.formVisible()).toBe(false);
  });

  it('no confunde permiso Crear con Editar o Desactivar', async () => {
    const c = createComponent(); c.capacidades = { ...caps, editar: false, desactivar: false };
    cargarValida(c); c.editar(fila()); await c.cambiarActivo(fila(), false);
    expect(c.formVisible()).toBe(false);
    httpMock.expectNone(r => r.method !== 'GET' && r.url.startsWith(endpoint));
    await c.nueva(); expect(c.formVisible()).toBe(true);
  });

  it('rechaza un sobre fallido y no habilita operaciones con datos no verificados', async () => {
    const c = createComponent(); c.cargar();
    httpMock.expectOne(endpoint+'/plataforma').flush({ ...ok([fila()]), success: false });
    expect(c.empresas()).toEqual([]); expect(c.directorioVerificado()).toBe(false);
    c.nueva(); await c.cambiarActivo(fila(), false);
    expect(c.formVisible()).toBe(false); httpMock.expectNone(r => r.url.startsWith(endpoint));
  });

  it('sólo conserva el detalle de la última consulta y no acepta un ID discordante', async () => {
    const c = createComponent(); cargarValida(c, [fila(7),fila(8)]);
    c.ver(7); const old = httpMock.expectOne(endpoint+'/plataforma/7');
    c.ver(8); const current = httpMock.expectOne(endpoint+'/plataforma/8');
    current.flush(ok(fila(8))); old.flush(ok(fila(7)));
    expect(c.detalle()?.id).toBe(8);
    c.ver(7); httpMock.expectOne(endpoint+'/plataforma/7').flush(ok(fila(8)));
    expect(c.detalle()).toBeNull();
  });

  it('serializa escrituras, exige respuesta exacta y bloquea un reintento incierto', async () => {
    const c = createComponent(); cargarValida(c);
    await c.nueva(); c.form.patchValue({ nombre: 'Nueva' }); const op=c.guardar(); c.guardar(); await c.cambiarActivo(fila(), false);
    await Promise.resolve();
    const request = httpMock.expectOne(endpoint);
    request.flush(ok(fila(8,true,'Nombre discordante'))); await op;
    expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({tipo:'warning',titulo:'Resultado no confirmado'}));
    expect(c.directorioVerificado()).toBe(false);
    c.guardar(); await c.cambiarActivo(fila(), false);
    const consulta=httpMock.expectOne(endpoint+'/plataforma');expect(consulta.request.method).toBe('GET');
    httpMock.expectNone(r => r.method!=='GET'&&r.url.startsWith(endpoint));
    consulta.flush(ok([fila()]));expect(c.directorioVerificado()).toBe(true);expect(c.error()).toBeNull();
  });

  it('descarta la respuesta de escritura si la capacidad se revoca mientras está pendiente', async () => {
    const c = createComponent(); cargarValida(c);
    await c.editar(fila()); c.form.patchValue({ nombre: 'Actualizada' }); const op=c.guardar(); await Promise.resolve();
    const request = httpMock.expectOne(endpoint+'/7');
    c.capacidades = { ...caps, ver: false };
    request.flush(ok(fila(7,true,'Actualizada'))); await op;
    expect(alerts.notificar).not.toHaveBeenCalledWith(expect.objectContaining({tipo:'success'})); expect(c.empresas()).toEqual([]);
    expect(c.saving()).toBe(false); expect(c.formVisible()).toBe(false);
  });

  it('una nueva sesión no reutiliza las capacidades ni el directorio anterior', async () => {
    const c = createComponent(); cargarValida(c);
    c.ver(7); const pending = httpMock.expectOne(endpoint+'/plataforma/7');
    generacionSesion.set(2);
    expect(c.empresas()).toEqual([]); expect(c.puedeEditar()).toBe(false);
    pending.flush(ok(fila(7))); c.cargar(); c.nueva(); await c.cambiarActivo(fila(), false);
    expect(c.detalle()).toBeNull(); httpMock.expectNone(r => r.url.startsWith(endpoint));
  });

  it('actualiza correctamente el filtro después de desactivar y no procesa una segunda mutación', async () => {
    const c = createComponent(); c.cambiarEstado('activas');
    httpMock.expectOne(r => r.url === endpoint+'/plataforma').flush(ok([fila(7),fila(8)]));
    await c.cambiarActivo(fila(7), false); await c.cambiarActivo(fila(8), false);
    httpMock.expectOne(endpoint+'/7/desactivar').flush(ok(fila(7,false)));
    httpMock.expectNone(endpoint+'/8/desactivar');
    expect(c.empresas().map(item=>item.id)).toEqual([8]);
    expect(c.operandoId()).toBeNull();
  });

  it('abre creación/edición directamente y confirma solo guardar o descartar cambios',async()=>{
    const c=createComponent();cargarValida(c);
    alerts.confirmar.mockResolvedValue(false);
    await c.nueva();expect(c.formVisible()).toBe(true);await c.cancelarEdicion();
    await c.editar(fila());expect(c.formVisible()).toBe(true);expect(alerts.confirmar).not.toHaveBeenCalled();
    c.form.patchValue({nombre:'Borrador QA'});alerts.confirmar.mockResolvedValue(false);
    await c.guardar();await c.cancelarEdicion();
    expect(c.formVisible()).toBe(true);expect(c.form.controls.nombre.value).toBe('Borrador QA');
    httpMock.expectNone(r=>r.method!=='GET');
  });
  it('no envía cambios si se revoca la sesión durante la confirmación',async()=>{
    const c=createComponent();cargarValida(c);await c.editar(fila());c.form.controls.nombre.setValue('Cambio real');
    let aceptar!:(v:boolean)=>void;alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=c.guardar();generacionSesion.set(2);aceptar(true);await op;
    httpMock.expectNone(r=>r.method!=='GET');
  });


  it('rechaza cambio de estado de empresa y descarta confirmación de sesión anterior',async()=>{
    const c=createComponent();cargarValida(c);
    alerts.confirmar.mockResolvedValueOnce(false);await c.cambiarActivo(fila(),false);
    httpMock.expectNone(r=>r.method==='PATCH');
    let aceptar!:(v:boolean)=>void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const pending=c.cambiarActivo(fila(),false);
    generacionSesion.set(2);aceptar(true);await pending;httpMock.expectNone(r=>r.method==='PATCH');
  });
});
