import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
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

  beforeEach(() => {
    vi.clearAllMocks(); generacionSesion.set(1);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        FormBuilder,
        { provide: AuthService, useValue: { generacionSesion } },
        { provide: PermisosRuntimeService, useValue: permisos },
        { provide: MatSnackBar, useValue: snackBar }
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

  it('loads the list and settles the loading state', () => {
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

  it('preserves an explicit inactive filter', () => {
    const component = createComponent();
    component.cambiarEstado('inactivas');

    const req = httpMock.expectOne(request => request.url === `${environment.apiUrl}/empresas/plataforma`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('activa')).toBe('false');
    req.flush({ success: true, data: [] });

    expect(component.loading()).toBe(false);
    expect(component.empresas()).toEqual([]);
  });

  it('keeps the newest filter result when responses arrive out of order', () => {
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

  it('rejects a whitespace-only company name without sending a write', () => {
    const component = createComponent();
    cargarValida(component, []);
    component.nueva();
    component.form.setValue({ nombre: '   ' });
    component.guardar();

    expect(component.form.controls.nombre.hasError('whitespace')).toBe(true);
    httpMock.expectNone(`${environment.apiUrl}/empresas/plataforma`);
  });

  it('uses the canonical state endpoint and updates the local row', () => {
    const component = createComponent();
    cargarValida(component, [fila(7)]);
    component.cambiarActivo(component.empresas()[0], false);

    const req = httpMock.expectOne(`${environment.apiUrl}/empresas/7/desactivar`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({});
    req.flush({ success: true, data: { id: 7, nombre: 'Empresa Siete', activa: false, fechaCreacion: '', fechaActualizacion: '' } });

    expect(component.empresas()[0].activa).toBe(false);
    expect(component.operandoId()).toBeNull();
  });
  const endpoint = `${environment.apiUrl}/empresas`;
  const fila = (id = 7, activa = true, nombre = 'Empresa Siete') => ({ id, nombre, activa, fechaCreacion: '', fechaActualizacion: '' });
  const ok = (data: unknown) => ({ success: true, data, message: '', errors: [] });
  function cargarValida(c: EmpresaAdministracionCardComponent, rows = [fila()]) {
    c.cargar(); httpMock.expectOne(r => r.url === endpoint+'/plataforma').flush(ok(rows));
  }

  it('bloquea consultas y mutaciones directas sin autorización de lectura de plataforma', () => {
    const c = createComponent(); c.capacidades = { ...caps, ver: false };
    c.ngOnInit(); c.cargar(); c.ver(7); c.nueva(); c.editar(fila()); c.guardar(); c.cambiarActivo(fila(), false);
    httpMock.expectNone(r => r.url.startsWith(endpoint));
    expect(c.empresas()).toEqual([]); expect(c.formVisible()).toBe(false);
  });

  it('no confunde permiso Crear con Editar o Desactivar', () => {
    const c = createComponent(); c.capacidades = { ...caps, editar: false, desactivar: false };
    cargarValida(c); c.editar(fila()); c.cambiarActivo(fila(), false);
    expect(c.formVisible()).toBe(false);
    httpMock.expectNone(r => r.method !== 'GET' && r.url.startsWith(endpoint));
    c.nueva(); expect(c.formVisible()).toBe(true);
  });

  it('rechaza un sobre fallido y no habilita operaciones con datos no verificados', () => {
    const c = createComponent(); c.cargar();
    httpMock.expectOne(endpoint+'/plataforma').flush({ ...ok([fila()]), success: false });
    expect(c.empresas()).toEqual([]); expect(c.directorioVerificado()).toBe(false);
    c.nueva(); c.cambiarActivo(fila(), false);
    expect(c.formVisible()).toBe(false); httpMock.expectNone(r => r.url.startsWith(endpoint));
  });

  it('sólo conserva el detalle de la última consulta y no acepta un ID discordante', () => {
    const c = createComponent(); cargarValida(c, [fila(7),fila(8)]);
    c.ver(7); const old = httpMock.expectOne(endpoint+'/plataforma/7');
    c.ver(8); const current = httpMock.expectOne(endpoint+'/plataforma/8');
    current.flush(ok(fila(8))); old.flush(ok(fila(7)));
    expect(c.detalle()?.id).toBe(8);
    c.ver(7); httpMock.expectOne(endpoint+'/plataforma/7').flush(ok(fila(8)));
    expect(c.detalle()).toBeNull();
  });

  it('serializa escrituras, exige respuesta exacta y bloquea un reintento incierto', () => {
    const c = createComponent(); cargarValida(c);
    c.nueva(); c.form.setValue({ nombre: 'Nueva' }); c.guardar(); c.guardar(); c.cambiarActivo(fila(), false);
    const request = httpMock.expectOne(endpoint);
    request.flush({ ...ok(fila(8,true,'Nueva')), success: false });
    expect(snackBar.open).not.toHaveBeenCalled();
    expect(c.directorioVerificado()).toBe(false);
    c.guardar(); c.cambiarActivo(fila(), false);
    httpMock.expectNone(r => r.url.startsWith(endpoint));
    expect(c.error()).toContain('Actualiza el directorio');
  });

  it('descarta la respuesta de escritura si la capacidad se revoca mientras está pendiente', () => {
    const c = createComponent(); cargarValida(c);
    c.editar(fila()); c.form.setValue({ nombre: 'Actualizada' }); c.guardar();
    const request = httpMock.expectOne(endpoint+'/7');
    c.capacidades = { ...caps, ver: false };
    request.flush(ok(fila(7,true,'Actualizada')));
    expect(snackBar.open).not.toHaveBeenCalled(); expect(c.empresas()).toEqual([]);
    expect(c.saving()).toBe(false); expect(c.formVisible()).toBe(false);
  });

  it('una nueva sesión no reutiliza las capacidades ni el directorio anterior', () => {
    const c = createComponent(); cargarValida(c);
    c.ver(7); const pending = httpMock.expectOne(endpoint+'/plataforma/7');
    generacionSesion.set(2);
    expect(c.empresas()).toEqual([]); expect(c.puedeEditar()).toBe(false);
    pending.flush(ok(fila(7))); c.cargar(); c.nueva(); c.cambiarActivo(fila(), false);
    expect(c.detalle()).toBeNull(); httpMock.expectNone(r => r.url.startsWith(endpoint));
  });

  it('actualiza correctamente el filtro después de desactivar y no procesa una segunda mutación', () => {
    const c = createComponent(); c.cambiarEstado('activas');
    httpMock.expectOne(r => r.url === endpoint+'/plataforma').flush(ok([fila(7),fila(8)]));
    c.cambiarActivo(fila(7), false); c.cambiarActivo(fila(8), false);
    httpMock.expectOne(endpoint+'/7/desactivar').flush(ok(fila(7,false)));
    httpMock.expectNone(endpoint+'/8/desactivar');
    expect(c.empresas().map(item=>item.id)).toEqual([8]);
    expect(c.operandoId()).toBeNull();
  });

});
