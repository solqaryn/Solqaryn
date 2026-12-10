import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AlmacenService } from '../../services/almacen.service';
import { SucursalService } from '../../services/sucursal.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AlmacenFormComponent } from './almacen-form.component';
import { UbicacionAlmacenFormComponent } from '../ubicaciones-almacen/ubicacion-almacen-form.component';

describe('Formularios de topología: identidad y autorización', () => {
  const contexto = { empresaId: 1, usuarioId: 1, rolId: 1 };
  const contextoActual = signal(contexto);
  const permisosListos = signal(true);
  const autorizado = signal(true);
  let params = new BehaviorSubject(convertToParamMap({ id: '9' }));
  const almacen = (id: number) => ({
    id, sucursalId: 3, sucursalCodigo: 'S3', sucursalNombre: 'Sucursal 3',
    codigo: 'A' + id, nombre: 'Almacén ' + id, tipo: 'Bodega', activo: true
  });
  const ubicacion = (id: number, almacenId = 9) => ({
    id, almacenId, almacenCodigo: 'A' + almacenId, almacenNombre: 'Almacén ' + almacenId,
    codigo: 'U' + id, nombre: 'Ubicación ' + id, tipo: 'Pasillo', activa: true,
    ubicacionPadreId: null
  });
  const envelope = <T>(data: T) => ({ success: true, data });
  const sucursales = { getActivas: vi.fn(() => of(envelope([{ id: 3, codigo: 'S3', nombre: 'Sucursal 3', activa: true }]))) };
  const almacenes = {
    getById: vi.fn((id: number) => of(envelope(almacen(id)))),
    getActivos: vi.fn(() => of(envelope([almacen(9), almacen(10)]))),
    getTipos: vi.fn(() => of(envelope([{ codigo: 'Bodega', nombre: 'Bodega' }]))),
    create: vi.fn(), update: vi.fn()
  };
  const ubicaciones = {
    getById: vi.fn((id: number) => of(envelope(ubicacion(id)))),
    getActivas: vi.fn((id: number) => of(envelope([ubicacion(12, id)]))),
    getTipos: vi.fn(() => of(envelope([{ codigo: 'Pasillo', nombre: 'Pasillo' }]))),
    create: vi.fn(), update: vi.fn()
  };
  const confirmar = vi.fn(async () => true);

  beforeEach(() => {
    vi.clearAllMocks();
    contextoActual.set(contexto);
    permisosListos.set(true);
    autorizado.set(true);
    params = new BehaviorSubject(convertToParamMap({ id: '9' }));
    almacenes.getById.mockImplementation(id => of(envelope(almacen(id))));
    ubicaciones.getById.mockImplementation(id => of(envelope(ubicacion(id))));
    ubicaciones.getActivas.mockImplementation(id => of(envelope([ubicacion(12, id)])));
    TestBed.configureTestingModule({ providers: [
      FormBuilder,
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: Router, useValue: { navigate: vi.fn(async () => true) } },
      { provide: TenantContextService, useValue: { contextoVerificado: contextoActual } },
      { provide: PermisosRuntimeService, useValue: { cargado: permisosListos, puede: () => permisosListos() && autorizado() } },
      { provide: AppAlertService, useValue: { confirmar } },
      { provide: AlmacenService, useValue: almacenes },
      { provide: SucursalService, useValue: sucursales },
      { provide: UbicacionAlmacenService, useValue: ubicaciones }
    ] });
  });

  function crearAlmacen(): AlmacenFormComponent {
    const c = TestBed.runInInjectionContext(() => new AlmacenFormComponent(
      TestBed.inject(AlmacenService), TestBed.inject(SucursalService), TestBed.inject(ActivatedRoute), TestBed.inject(Router)));
    c.ngOnInit();
    TestBed.tick();
    return c;
  }

  function crearUbicacion(): UbicacionAlmacenFormComponent {
    const c = TestBed.runInInjectionContext(() => new UbicacionAlmacenFormComponent(
      TestBed.inject(UbicacionAlmacenService), TestBed.inject(AlmacenService), TestBed.inject(ActivatedRoute), TestBed.inject(Router)));
    c.ngOnInit();
    TestBed.tick();
    return c;
  }

  it('oculta el almacén anterior durante la revalidación y recupera solo la nueva identidad', async () => {
    const c = crearAlmacen();
    expect(c.form.controls.nombre.value).toBe('Almacén 9');
    permisosListos.set(false);
    TestBed.tick();
    expect(c.form.controls.nombre.value).toBeNull();
    expect(c.form.disabled).toBe(true);
    expect(c.galeriaId()).toBeNull();
    expect(c.sucursales()).toEqual([]);
    await c.submit();
    expect(almacenes.update).not.toHaveBeenCalled();
    permisosListos.set(true);
    params.next(convertToParamMap({ id: '10' }));
    TestBed.tick();
    expect(c.form.controls.nombre.value).toBe('Almacén 10');
    expect(c.galeriaId()).toBe(10);
    expect(c.form.enabled).toBe(true);
  });

  it('no recupera datos del almacén tras una revocación definitiva', async () => {
    const c = crearAlmacen();
    autorizado.set(false);
    TestBed.tick();
    expect(c.form.disabled).toBe(true);
    expect(c.form.controls.nombre.value).toBeNull();
    expect(c.galeriaId()).toBeNull();
    autorizado.set(true);
    params.next(convertToParamMap({ id: '10' }));
    TestBed.tick();
    expect(c.form.disabled).toBe(true);
    expect(almacenes.getById).not.toHaveBeenCalledWith(10);
    await c.submit();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('limpia ubicación, galería y padres de otra empresa aunque llegue una respuesta tardía', () => {
    const tardia = new Subject<{ success: boolean; data: ReturnType<typeof ubicacion>[] }>();
    ubicaciones.getActivas.mockReturnValueOnce(tardia as unknown as ReturnType<typeof ubicaciones.getActivas>);
    const c = crearUbicacion();
    expect(c.form.controls.nombre.value).toBe('Ubicación 9');
    contextoActual.set({ ...contexto, empresaId: 2 });
    TestBed.tick();
    tardia.next(envelope([ubicacion(12)]));
    tardia.complete();
    expect(c.form.disabled).toBe(true);
    expect(c.form.controls.nombre.value).toBeNull();
    expect(c.galeriaId()).toBeNull();
    expect(c.padres()).toEqual([]);
    expect(c.almacenes()).toEqual([]);
    expect(c.puedeGuardar()).toBe(false);
  });

  it('exige catálogo de padres de la identidad exacta del almacén incluso al cambiar el formulario por código', () => {
    params.next(convertToParamMap({}));
    const c = crearUbicacion();
    c.form.patchValue({ almacenId: 9, codigo: 'U1', nombre: 'Nueva', tipo: 'Pasillo' });
    expect(c.puedeGuardar()).toBe(false);
    c.onAlmacenSeleccionado();
    expect(c.puedeGuardar()).toBe(true);
    c.form.patchValue({ almacenId: 10, ubicacionPadreId: 12 });
    expect(c.puedeGuardar()).toBe(false);
    c.onAlmacenSeleccionado();
    expect(c.form.controls.ubicacionPadreId.value).toBeNull();
    expect(ubicaciones.getActivas).toHaveBeenLastCalledWith(10);
    expect(c.puedeGuardar()).toBe(true);
  });

  it('bloquea el padre hasta cargar su catálogo exacto y permite recuperar un fallo', () => {
    params.next(convertToParamMap({}));
    const c = crearUbicacion();
    const padre = c.form.controls.ubicacionPadreId;
    expect(padre.disabled).toBe(true);
    const pendiente = new Subject<{ success: boolean; data: ReturnType<typeof ubicacion>[] }>();
    ubicaciones.getActivas.mockReturnValueOnce(pendiente as unknown as ReturnType<typeof ubicaciones.getActivas>);
    c.form.patchValue({ almacenId: 9, codigo: 'U1', nombre: 'Nueva', tipo: 'Pasillo' });
    c.onAlmacenSeleccionado();
    expect(padre.disabled).toBe(true);
    expect(c.puedeGuardar()).toBe(false);
    pendiente.error(new Error('Catálogo temporalmente no disponible'));
    expect(padre.disabled).toBe(true);
    expect(c.padresError()).not.toBeNull();
    c.reintentarPadres();
    expect(padre.enabled).toBe(true);
    expect(c.padresError()).toBeNull();
    expect(c.puedeGuardar()).toBe(true);
    c.form.controls.almacenId.setValue(null);
    c.onAlmacenSeleccionado();
    expect(padre.disabled).toBe(true);
    expect(padre.value).toBeNull();
    expect(c.puedeGuardar()).toBe(false);
  });

  it('rechaza identificadores fuera de Int32 antes de consultar en ambas rutas', () => {
    params.next(convertToParamMap({ id: '2147483648' }));
    const a = crearAlmacen();
    const u = crearUbicacion();
    expect(a.form.disabled).toBe(true);
    expect(u.form.disabled).toBe(true);
    expect(almacenes.getById).not.toHaveBeenCalled();
    expect(ubicaciones.getById).not.toHaveBeenCalled();
  });
});
