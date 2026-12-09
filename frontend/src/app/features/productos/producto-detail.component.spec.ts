import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ProductoService } from '../../services/producto.service';
import { Producto } from '../../core/models/producto.model';
import { ProductoDetailComponent } from './producto-detail.component';

describe('QA-UI-01 lote 11: identidad y recuperación del detalle de Productos', () => {
  const registro = (id: number) => ({ id, nombre: 'Producto ' + id, variantes: [], imagenes: [] }) as unknown as Producto;
  const respuesta = (id: number) => ({ success: true, data: registro(id) });
  const api = { getById: vi.fn(), descargarImagen: vi.fn(), descargarTodasLasImagenes: vi.fn() };
  const snack = { open: vi.fn() };
  let contexto = signal({ empresaId: 1 });
  let permisos = signal(true);
  let params = new BehaviorSubject(convertToParamMap({ id: '1' }));

  beforeEach(() => {
    vi.resetAllMocks();
    contexto = signal({ empresaId: 1 });
    permisos = signal(true);
    params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: { puede: () => permisos() } }
    ] });
  });

  function preparar(): ProductoDetailComponent {
    const component = TestBed.runInInjectionContext(() => new ProductoDetailComponent(
      api as unknown as ProductoService, { paramMap: params } as unknown as ActivatedRoute,
      TestBed.inject(PermisosRuntimeService), snack as unknown as MatSnackBar
    ));
    component.ngOnInit();
    return component;
  }

  it('cancela la lectura anterior y muestra exclusivamente el producto de la nueva URL', () => {
    const anterior = new Subject<ReturnType<typeof respuesta>>();
    api.getById.mockReturnValueOnce(anterior).mockReturnValueOnce(of(respuesta(2)));
    const component = preparar();
    params.next(convertToParamMap({ id: '2' }));
    anterior.next(respuesta(1));
    expect(component.producto()?.id).toBe(2);
    expect(component.loading()).toBe(false);
    expect(api.getById.mock.calls.map(call => call[0])).toEqual([1, 2]);
  });

  it('rechaza respuesta de identidad distinta y permite recuperar la lectura', () => {
    api.getById.mockReturnValueOnce(of(respuesta(9))).mockReturnValueOnce(of(respuesta(1)));
    const component = preparar();
    expect(component.producto()).toBeNull();
    expect(component.errorMessage()).toContain('solicitado');
    component.reintentar();
    expect(component.producto()?.id).toBe(1);
    expect(component.errorMessage()).toBeNull();
  });

  it('distingue errores temporales de un registro inexistente', () => {
    api.getById.mockReturnValueOnce(throwError(() => ({ status: 503 })))
      .mockReturnValueOnce(throwError(() => ({ status: 404 })));
    const component = preparar();
    expect(component.notFound()).toBe(false);
    expect(component.errorMessage()).toContain('Intenta');
    component.reintentar();
    expect(component.notFound()).toBe(true);
    expect(component.producto()).toBeNull();
  });

  it('no muestra ni exporta datos tras cambiar de empresa mientras se recibe la respuesta', () => {
    const pendiente = new Subject<ReturnType<typeof respuesta>>();
    api.getById.mockReturnValueOnce(pendiente);
    const component = preparar();
    contexto.set({ empresaId: 2 });
    pendiente.next(respuesta(1));
    expect(component.producto()).toBeNull();
    expect(component.puedeEditar()).toBe(false);
    expect(component.puedeExportar()).toBe(false);
    component.descargarTodas();
    expect(api.descargarTodasLasImagenes).not.toHaveBeenCalled();
  });

  it('rechaza identificadores inválidos antes de consultar el servidor', () => {
    params.next(convertToParamMap({ id: '2147483648' }));
    const component = preparar();
    expect(component.notFound()).toBe(true);
    expect(api.getById).not.toHaveBeenCalled();
    api.getById.mockReturnValueOnce(of(respuesta(1)));
    params.next(convertToParamMap({ id: '1' }));
    expect(component.producto()?.id).toBe(1);
    params.next(convertToParamMap({ id: 'invalido' }));
    expect(component.notFound()).toBe(true);
    expect(component.producto()).toBeNull();
    expect(api.getById).toHaveBeenCalledTimes(1);
  });
});
