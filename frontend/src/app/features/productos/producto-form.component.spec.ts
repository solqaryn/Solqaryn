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

  function preparar(id: string | null = null): ProductoFormComponent {
    const component = TestBed.runInInjectionContext(() => new ProductoFormComponent(
      producto as unknown as ProductoService,
      { getActivas: () => of({ success: true, data: [] }) } as unknown as CategoriaService,
      { getActivos: () => of({ success: true, data: [] }), getAll: () => of({ success: true, data: [] }) } as unknown as CatalogoProductoService,
      { snapshot: { paramMap: { get: () => id } } } as unknown as ActivatedRoute,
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

  it.each([
    ['No puedes convertir el producto a variantes comerciales mientras la variante técnica tenga existencias. Ajusta primero su stock a cero.', 'No puedes convertir el producto a variantes comerciales mientras la variante técnica tenga existencias. Primero ajusta sus existencias a cero.'],
    ['La variante técnica requiere stock/umbral no negativos, costo no negativo y precio mayor que cero.', 'En la variante técnica, las existencias, el umbral y el costo no pueden ser negativos. El precio debe ser mayor que cero.'],
  ])('muestra la redacción de variantes ante un rechazo definitivo: %s', async (original, esperado) => {
    const component = preparar();
    producto.create.mockReturnValueOnce(throwError(() => ({ status: 400, error: { message: original } })));
    await component.submit();
    expect(producto.create).toHaveBeenCalledTimes(1);
    expect(component.errorMessage()).toBe(esperado);
    expect(component.resultadoIncierto()).toBe(false);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('conserva el aviso de autorización sin mostrar el mensaje del servidor', async () => {
    const component = preparar();
    producto.create.mockReturnValueOnce(throwError(() => ({ status: 403, error: { message: 'Denegado' } })));
    await component.submit();
    expect(component.errorMessage()).toBe('No tienes autorización vigente para guardar este producto.');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('bloquea edición cuando no se recupera el producto y nunca cambia a creación', async () => {
    const component = preparar('25');
    producto.getById.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    component.ngOnInit();
    expect(component.isEdit()).toBe(true);
    expect(component.cargaFallida()).toBe(true);
    expect(component.form.disabled).toBe(true);
    await component.submit();
    expect(producto.create).not.toHaveBeenCalled();
    expect(producto.update).not.toHaveBeenCalled();
  });

  it('rechaza identificador inválido antes de consultar o guardar', async () => {
    const component = preparar('0');
    component.ngOnInit();
    expect(component.cargaFallida()).toBe(true);
    expect(producto.getById).not.toHaveBeenCalled();
    await component.submit();
    expect(producto.create).not.toHaveBeenCalled();
  });

  it('rechaza nombre en blanco y umbral consolidado fuera de Int32', async () => {
    const component = preparar();
    component.form.controls.nombre.setValue('   ');
    await component.submit();
    expect(producto.create).not.toHaveBeenCalled();
    component.form.controls.nombre.setValue('Producto válido');
    component.variantes.at(0).patchValue({ umbralStockBajo: 2147483647 });
    component.agregarVariante();
    component.variantes.at(1).patchValue({ colorId: 2, cantidad: 0, umbralStockBajo: 1, costo: 10, precio: 25 });
    await component.submit();
    expect(component.errorMessage()).toContain('umbral consolidado');
    expect(producto.create).not.toHaveBeenCalled();
  });

  it('envía primero la foto principal elegida y conserva una sola creación', async () => {
    const component = preparar();
    const primera = new File(['a'], 'a.png', { type: 'image/png' });
    const principal = new File(['b'], 'b.png', { type: 'image/png' });
    component.imagenes.set([{ url: 'a', esPrincipal: true, archivo: primera }, { url: 'b', esPrincipal: false, archivo: principal }]);
    component.marcarComoPrincipal(1);
    await component.submit();
    expect(producto.create).toHaveBeenCalledTimes(1);
    expect(producto.create.mock.calls[0][0].imagenesNuevas).toEqual([principal, primera]);
  });
  it('administra variantes sólo tras confirmar, conserva los datos al rechazar y bloquea si cambia empresa', async()=>{
    const component=preparar('25');component.productoId=25;component.isEdit.set(true);
    const previo=component.form.getRawValue();
    alertas.confirmar.mockResolvedValueOnce(false);
    await component.administrarVariantes();
    expect(component.form.getRawValue()).toEqual(previo);expect(router.navigate).not.toHaveBeenCalled();
    alertas.confirmar.mockImplementationOnce(async()=>{contexto.set({empresaId:2});return true;});
    await component.administrarVariantes();expect(router.navigate).not.toHaveBeenCalled();
    expect(producto.update).not.toHaveBeenCalled();
  });
  it('navega una sola vez a variantes al aceptar sin modificar el producto',async()=>{
    const component=preparar('25');component.productoId=25;component.isEdit.set(true);
    await component.administrarVariantes();
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/productos',25,'variantes']);
    expect(producto.update).not.toHaveBeenCalled();
  });

});
