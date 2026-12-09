import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AlmacenService } from '../../services/almacen.service';
import { CategoriaService } from '../../services/categoria.service';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { ProductoService } from '../../services/producto.service';
import { ProductoFormComponent } from './producto-form.component';

describe('QA-UI-01 lote 11: seguridad del formulario de Productos', () => {
  let contexto = signal({ empresaId: 1 });
  const producto = { create: vi.fn(), update: vi.fn(), getById: vi.fn() };
  const alertas = { confirmar: vi.fn() };
  const router = { navigate: vi.fn() };
  const permisos = { puede: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    contexto = signal({ empresaId: 1 });
    alertas.confirmar.mockResolvedValue(true);
    router.navigate.mockResolvedValue(true);
    permisos.puede.mockReturnValue(true);
    producto.create.mockReturnValue(of({ success: true, data: { id: 25 } }));
    TestBed.configureTestingModule({
      providers: [
        { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
        { provide: PermisosRuntimeService, useValue: permisos },
        { provide: AppAlertService, useValue: alertas },
        { provide: AlmacenService, useValue: { getActivos: vi.fn(() => of({ success: true, data: [] })) } }
      ]
    });
  });

  function preparar(): ProductoFormComponent {
    const component = TestBed.runInInjectionContext(() => new ProductoFormComponent(
      producto as unknown as ProductoService,
      {} as CategoriaService,
      {} as CatalogoProductoService,
      { snapshot: { paramMap: { get: () => null } } } as unknown as ActivatedRoute,
      router as unknown as Router
    ));
    component.form.controls.nombre.setValue('Producto QA de seguridad');
    component.agregarVariante();
    component.variantes.at(0).patchValue({ colorId: 1, cantidad: 0, umbralStockBajo: 2, costo: 10, precio: 25 });
    return component;
  }

  it('no envía POST al cambiar de empresa después de abrir el formulario', async () => {
    const component = preparar();
    contexto.set({ empresaId: 2 });
    await component.submit();
    expect(producto.create).not.toHaveBeenCalled();
    expect(alertas.confirmar).not.toHaveBeenCalled();
    expect(component.form.disabled).toBe(true);
    expect(component.errorMessage()).toContain('empresa');
  });

  it('bloquea un segundo POST cuando se pierde la respuesta tras una creación', async () => {
    const component = preparar();
    producto.create.mockReturnValueOnce(throwError(() => ({ status: 502 })));
    await component.submit();
    expect(producto.create).toHaveBeenCalledTimes(1);
    expect(component.resultadoIncierto()).toBe(true);
    expect(component.errorMessage()).toContain('No vuelvas a enviarlo');
    await component.submit();
    expect(producto.create).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('no anuncia éxito si el servidor devuelve un envelope inconsistente', async () => {
    const component = preparar();
    producto.create.mockReturnValueOnce(of({ success: false, data: null }));
    await component.submit();
    expect(component.resultadoIncierto()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('rechaza unidades fraccionarias sin invocar la API comercial', async () => {
    const component = preparar();
    component.variantes.at(0).get('cantidad')?.setValue(1.5);
    await component.submit();
    expect(component.form.invalid).toBe(true);
    expect(producto.create).not.toHaveBeenCalled();
  });

  it('conserva el reintento de errores de validación que no persistieron', async () => {
    const component = preparar();
    producto.create.mockReturnValueOnce(throwError(() => ({ status: 400, error: { message: 'Dato inválido' } })));
    await component.submit();
    expect(component.resultadoIncierto()).toBe(false);
    expect(component.errorMessage()).toContain('Dato inválido');
    await component.submit();
    expect(producto.create).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenCalledWith(['/productos']);
  });
});
