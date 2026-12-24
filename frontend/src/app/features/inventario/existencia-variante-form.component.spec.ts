import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, of, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Almacen } from '../../core/models/almacen.model';
import { ProductoVariante } from '../../core/models/producto.model';
import { AlmacenService } from '../../services/almacen.service';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { ProductoService } from '../../services/producto.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { ExistenciaVarianteFormComponent } from './existencia-variante-form.component';

describe('QA — existencia por variante: selección vigente', () => {
  const permisos = { puede: vi.fn(() => true) };
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const router = { navigate: vi.fn() };
  const existencia = { create: vi.fn(), updateConfiguracion: vi.fn() };
  const productos = { getVariantes: vi.fn() };
  const ubicaciones = { getActivas: vi.fn() };
  let component: ExistenciaVarianteFormComponent;
  const confirmar = vi.fn(async () => true);
  beforeEach(() => {
    vi.clearAllMocks();
    confirmar.mockResolvedValue(true);
    permisos.puede.mockReturnValue(true);
    contexto.set(inicial);
    TestBed.configureTestingModule({ providers: [{ provide: AppAlertService, useValue: { confirmar } }, { provide: PermisosRuntimeService, useValue: permisos }, { provide: TenantContextService, useValue: { contextoVerificado: contexto } }] });
    component = TestBed.runInInjectionContext(() => new ExistenciaVarianteFormComponent(
      {} as ActivatedRoute, router as unknown as Router, existencia as unknown as ExistenciaVarianteService,
      productos as unknown as ProductoService, {} as AlmacenService, ubicaciones as unknown as UbicacionAlmacenService
    ));
    component.loading.set(false);
    component.registroListo.set(true);
    component.catalogosValidos.set(true);
    component.almacenId = 1;
    component.almacenes.set([{ id: 1, activo: true } as Almacen]);
  });
  it('ignora variantes de un producto anterior y exige una combinación vigente', async () => {
    const anterior = new Subject<any>();
    const actual = new Subject<any>();
    productos.getVariantes.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    component.productoId = 1;
    component.onProductoChange();
    component.productoId = 2;
    component.onProductoChange();
    anterior.next({ success: true, data: [{ id: 11, productoId: 1, activo: true }] });
    anterior.complete();
    expect(component.variantes()).toEqual([]);
    expect(component.cargandoVariantes()).toBe(true);
    actual.next({ success: true, data: [{ id: 22, productoId: 2, activo: true }] });
    actual.complete();
    expect(component.variantes().map(v => v.id)).toEqual([22]);
    component.productoVarianteId = 11;
    expect(component.puedeGuardar()).toBe(false);
    component.productoVarianteId = 22;
    expect(component.puedeGuardar()).toBe(true);
  });
  it('bloquea guardado duplicado, sin permiso o con ubicación de otro almacén', async () => {
    component.productoId = 2;
    component.productoVarianteId = 22;
    component.variantes.set([{ id: 22, productoId: 2, activo: true } as ProductoVariante]);
    component.ubicacionAlmacenId = 9;
    expect(component.puedeGuardar()).toBe(false);
    component.ubicacionAlmacenId = null;
    permisos.puede.mockReturnValue(false);
    await component.guardar();
    permisos.puede.mockReturnValue(true);
    component.saving.set(true);
    await component.guardar();
    expect(existencia.create).not.toHaveBeenCalled();
  });
  it('no navega ni repite el alta cuando el servidor responde con una clave física ajena', async () => {
    component.productoId = 2;
    component.productoVarianteId = 22;
    component.variantes.set([{ id: 22, productoId: 2, activo: true } as ProductoVariante]);
    existencia.create.mockReturnValue(of({ success: true, data: {
      id: 8, productoVarianteId: 23, almacenId: 1, ubicacionAlmacenId: null,
      stockFisico: 0, stockReservado: 0, stockTransito: 0, stockDisponible: 0, stockMinimo: 0, stockMaximo: null
    } }));
    await component.guardar();
    expect(existencia.create).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.registroListo()).toBe(false);
    await component.guardar();
    expect(existencia.create).toHaveBeenCalledTimes(1);
  });
  it.each([false, true])('no repite un guardado que completa sin respuesta (%s)', async editar => {
    component.editando.set(editar);
    component.id = editar ? 8 : 0;
    component.productoId = 2;
    component.productoVarianteId = 22;
    component.variantes.set([{ id: 22, productoId: 2, activo: true } as ProductoVariante]);
    ubicaciones.getActivas.mockReturnValue(of({ success: true, data: [] }));
    component.onAlmacenChange();
    existencia.create.mockReturnValue(EMPTY);
    existencia.updateConfiguracion.mockReturnValue(EMPTY);
    expect(component.puedeGuardar()).toBe(true);
    await component.guardar();
    expect(component.saving()).toBe(false);
    expect(component.registroListo()).toBe(false);
    expect(component.error()).toContain('No se pudo verificar el guardado');
    expect(router.navigate).not.toHaveBeenCalled();
    await component.guardar();
    expect(existencia.create).toHaveBeenCalledTimes(editar ? 0 : 1);
    expect(existencia.updateConfiguracion).toHaveBeenCalledTimes(editar ? 1 : 0);
  });

  it.each([false, true])('no repite un guardado confirmado durante la navegación (%s)', async editar => {
    component.editando.set(editar);
    component.id = editar ? 8 : 0;
    component.productoId = 2;
    component.productoVarianteId = 22;
    component.variantes.set([{ id: 22, productoId: 2, activo: true } as ProductoVariante]);
    ubicaciones.getActivas.mockReturnValue(of({ success: true, data: [] }));
    component.onAlmacenChange();
    const respuesta = of({ success: true, data: { id: 8, productoVarianteId: 22, almacenId: 1,
      ubicacionAlmacenId: null, stockFisico: 0, stockReservado: 0, stockTransito: 0, stockDisponible: 0,
      stockMinimo: 0, stockMaximo: null } });
    existencia.create.mockReturnValue(respuesta);
    existencia.updateConfiguracion.mockReturnValue(respuesta);
    expect(component.puedeGuardar()).toBe(true);
    await component.guardar();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(component.registroListo()).toBe(false);
    await component.guardar();
    expect(existencia.create).toHaveBeenCalledTimes(editar ? 0 : 1);
    expect(existencia.updateConfiguracion).toHaveBeenCalledTimes(editar ? 1 : 0);
  });

  it('bloquea una escritura al cambiar de membresía', async () => {
    component.productoId = 2;
    component.productoVarianteId = 22;
    component.variantes.set([{ id: 22, productoId: 2, activo: true } as ProductoVariante]);
    expect(component.puedeGuardar()).toBe(true);
    contexto.set({ ...inicial, empresaId: 2 });
    expect(component.puedeGuardar()).toBe(false);
    await component.guardar();
    expect(existencia.create).not.toHaveBeenCalled();
  });

  it('rechaza y conserva los datos de alta; no escribe ante aceptación tardía de otro contexto', async () => {
    component.productoId = 2;
    component.productoVarianteId = 22;
    component.variantes.set([{ id: 22, productoId: 2, activo: true } as ProductoVariante]);
    component.stockMinimo = 3;
    confirmar.mockResolvedValueOnce(false);
    await component.guardar();
    expect(existencia.create).not.toHaveBeenCalled();
    expect(component.stockMinimo).toBe(3);
    let aceptar!: (value: boolean) => void;
    confirmar.mockImplementationOnce(() => new Promise<boolean>(r => aceptar = r));
    const pendiente = component.guardar();
    await component.guardar();
    expect(confirmar).toHaveBeenCalledTimes(2);
    contexto.set({...inicial, empresaId: 2});
    aceptar(true);
    await pendiente;
    expect(existencia.create).not.toHaveBeenCalled();
    expect(component.saving()).toBe(false);
  });
});
