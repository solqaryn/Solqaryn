import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ReservaInventarioService } from '../../services/reserva-inventario.service';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import { ReservaInventarioFormComponent } from './reserva-inventario-form.component';

describe('QA reserva: recuperación de catálogo y borrador verificado', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const permisos = { puede: vi.fn(() => true) };
  const stock = { id: 7, productoVarianteId: 2, almacenId: 3, ubicacionAlmacenId: null, stockDisponible: 5 };
  const page = (totalCount = 1) => ({ success: true, data: { items: [stock], page: 1, pageSize: 200, totalCount, totalPages: 1 } });
  const draft = { success: true, data: { id: 9, numero: 'RES-9', estado: 'Borrador', ventaId: null,
    fechaExpiracion: null, detalles: [{ id: 1, productoVarianteId: 2, almacenId: 3, ubicacionAlmacenId: null, cantidadReservada: 1 }] } };
  const existencias = { getPaged: vi.fn() };
  const reservas = { getById: vi.fn(), create: vi.fn(), update: vi.fn() };
  const router = { navigate: vi.fn() };
  beforeEach(() => {
    vi.resetAllMocks();
    permisos.puede.mockReturnValue(true);
    contexto.set(inicial);
    existencias.getPaged.mockReturnValue(of(page()));
    reservas.getById.mockReturnValue(of(draft));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: permisos }
    ] });
  });
  function create(id: string | null = '9') {
    const c = TestBed.runInInjectionContext(() => new ReservaInventarioFormComponent(
      new FormBuilder(), { snapshot: { paramMap: { get: () => id } } } as unknown as ActivatedRoute,
      router as unknown as Router, reservas as unknown as ReservaInventarioService,
      existencias as unknown as ExistenciaVarianteService));
    c.ngOnInit();
    return c;
  }

  it('rechaza el catálogo incoherente y recupera el borrador con la existencia original', async () => {
    existencias.getPaged.mockReturnValueOnce(of(page(2)));
    const c = create();
    expect(c.catalogosValidos).toBe(false);
    expect(c.registroListo).toBe(false);
    expect(c.error).toBeTruthy();
    expect(reservas.getById).not.toHaveBeenCalled();
    await c.guardar();
    expect(reservas.update).not.toHaveBeenCalled();
    c.recargar();
    expect(c.loading).toBe(false);
    expect(c.catalogosValidos && c.registroListo && c.form.valid).toBe(true);
    expect(c.detalles.at(0).getRawValue()).toEqual(expect.objectContaining({ existenciaVarianteId: 7, cantidad: 1 }));
  });

  it('bloquea el registro al fallar su lectura y recupera la misma identidad', async () => {
    reservas.getById.mockReturnValueOnce(throwError(() => new Error('transporte')));
    const c = create();
    expect(c.registroListo).toBe(false);
    expect(c.error).toContain('cargar la reserva');
    await c.guardar();
    expect(reservas.update).not.toHaveBeenCalled();
    c.recargar();
    expect(c.registroListo && c.form.valid).toBe(true);
    expect(reservas.getById).toHaveBeenCalledWith(9);
  });

  it('no permite lecturas simultáneas ni reintentos desde otra membresía', async () => {
    const pending = new Subject<unknown>();
    existencias.getPaged.mockReturnValueOnce(pending);
    const c = create();
    c.recargar();
    expect(existencias.getPaged).toHaveBeenCalledTimes(1);
    contexto.set({ ...inicial, empresaId: 2 });
    pending.next(page()); pending.complete();
    c.recargar();
    await c.guardar();
    expect(existencias.getPaged).toHaveBeenCalledTimes(1);
    expect(reservas.getById).not.toHaveBeenCalled();
    expect(reservas.update).not.toHaveBeenCalled();
  });

  it('una respuesta vacía no habilita un documento de edición ni un alta', async () => {
    reservas.getById.mockReturnValueOnce(EMPTY);
    const c = create();
    expect(c.registroListo).toBe(false);
    expect(c.error).toBeTruthy();
    c.recargar();
    expect(c.registroListo).toBe(true);
    existencias.getPaged.mockReturnValueOnce(EMPTY);
    const nuevo = create(null);
    expect(nuevo.catalogosValidos).toBe(false);
    await nuevo.guardar();
    expect(reservas.create).not.toHaveBeenCalled();
  });
});
