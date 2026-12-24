import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TipoCatalogoProducto } from '../../core/models/catalogo-producto.model';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CatalogoProductoListComponent } from './catalogo-producto-list.component';

describe('CatalogoProductoListComponent: longitud del nombre', () => {
  const route = { snapshot: { data: { tipo: 'Talla' as TipoCatalogoProducto, singular: 'Talla', titulo: 'Tallas' } } };
  const confirmar = vi.fn(async () => true);
  const contextoOriginal = { empresaId: 1, usuarioId: 1, rolId: 1 };
  let contexto = contextoOriginal;
  const service = {
    create: vi.fn((tipo: TipoCatalogoProducto, value: { nombre: string }) => of({ success: true, data: { id: 41, tipo, nombre: value.nombre, activo: true } })),
    update: vi.fn((tipo: TipoCatalogoProducto, id: number, value: { nombre: string }) => of({ success: true, data: { id, tipo, nombre: value.nombre, activo: true } })),
    getAll: vi.fn(),
    getActivos: vi.fn()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service.create.mockReset().mockImplementation((tipo, value) => of({ success: true, data: { id: 41, tipo, nombre: value.nombre, activo: true } }));
    service.update.mockReset().mockImplementation((tipo, id, value) => of({ success: true, data: { id, tipo, nombre: value.nombre, activo: true } }));
    service.getAll.mockReset().mockImplementation(() => of({ success: true, data: [] }));
    service.getActivos.mockReset().mockImplementation(() => of({ success: true, data: [] }));
    confirmar.mockResolvedValue(true);
    contexto = contextoOriginal;
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: ActivatedRoute, useValue: route },
        { provide: CatalogoProductoService, useValue: service },
        { provide: PermisosRuntimeService, useValue: { puede: () => true } },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: AppAlertService, useValue: { confirmar } },
        { provide: TenantContextService, useValue: { contextoVerificado: () => contexto } }
      ]
    });
  });

  function componentFor(tipo: TipoCatalogoProducto): CatalogoProductoListComponent {
    route.snapshot.data.tipo = tipo;
    return TestBed.runInInjectionContext(() => new CatalogoProductoListComponent());
  }

  it.each(['S', 'M', 'L', '0', 'XL', ' M '])('acepta y envía la talla %s', async nombre => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue(nombre);
    expect(component.form.valid).toBe(true);
    await component.guardar();
    expect(service.create).toHaveBeenCalledWith('Talla', expect.objectContaining({ nombre: nombre.trim() }));
  });

  it('permite editar una talla a un solo carácter', async () => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.editandoId.set(41);
    component.form.controls.nombre.setValue('M');
    await component.guardar();
    expect(service.update).toHaveBeenCalledWith('Talla', 41, expect.objectContaining({ nombre: 'M' }));
  });

  it.each(['', '   ', 'A'.repeat(121)])('rechaza una talla inválida: %s', async nombre => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue(nombre);
    expect(component.form.invalid).toBe(true);
    await component.guardar();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('no crea ni pierde el formulario si se cancela la confirmación', async () => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue('M');
    confirmar.mockResolvedValue(false);
    await component.guardar();
    expect(service.create).not.toHaveBeenCalled();
    expect(component.mostrandoFormulario()).toBe(true);
    expect(component.form.controls.nombre.value).toBe('M');
    expect(component.saving()).toBe(false);
  });

  it('no guarda un formulario abierto bajo otra empresa', async () => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue('M');
    contexto = { empresaId: 2, usuarioId: 1, rolId: 1 };
    await component.guardar();
    expect(service.create).not.toHaveBeenCalled();
  });

  it.each<TipoCatalogoProducto>(['Color', 'Marca', 'Modelo'])('conserva el mínimo de dos caracteres en %s', tipo => {
    const component = componentFor(tipo);
    component.form.controls.nombre.setValue('A');
    expect(component.form.controls.nombre.hasError('minlength')).toBe(true);
    component.form.controls.nombre.setValue('AB');
    expect(component.form.controls.nombre.valid).toBe(true);
  });

  it.each<TipoCatalogoProducto>(['Color', 'Talla', 'Marca', 'Modelo'])('distingue error y vacío y conserva la búsqueda de %s', tipo => {
    const component = componentFor(tipo);
    const anterior = new Subject<unknown>();
    service.getAll.mockReturnValueOnce(anterior);
    component.cargar();
    component.buscar.set('Actual');
    service.getAll.mockReturnValueOnce(of({ success: false, data: null }));
    component.cargar();
    expect(anterior.observed).toBe(false);
    expect(component.errorMessage()).toBeTruthy();
    expect(component.elementos()).toEqual([]);
    service.getAll.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.cargar();
    expect(component.errorMessage()).toBeTruthy();
    service.getAll.mockReturnValueOnce(of({ success: true, data: [{ id: 2, tipo, nombre: 'Actual', activo: true }] }));
    component.cargar();
    expect(component.errorMessage()).toBeNull();
    expect(component.loading()).toBe(false);
    expect(component.elementos().map(item => item.id)).toEqual([2]);
    expect(service.getAll).toHaveBeenLastCalledWith(tipo, 'Actual');
    anterior.next({ success: true, data: [{ id: 99, tipo, nombre: 'Obsoleto', activo: true }] });
    expect(component.elementos().map(item => item.id)).toEqual([2]);
    expect(component.loading()).toBe(false);
    component.ngOnDestroy();
  });

  it('recupera el catálogo de marcas del editor de modelos sin perder la selección', () => {
    const component = componentFor('Modelo');
    component.form.controls.catalogoPadreId.setValue(3);
    service.getActivos.mockReturnValueOnce(of({ success: false, data: null }));
    component.cargarMarcas();
    expect(component.marcasError()).toBeTruthy();
    expect(component.marcas()).toEqual([]);
    service.getActivos.mockReturnValueOnce(of({ success: true, data: [{ id: 3, tipo: 'Marca', nombre: 'Marca vigente', activo: true }] }));
    component.cargarMarcas();
    expect(component.marcasError()).toBeNull();
    expect(component.marcas().map(item => item.id)).toEqual([3]);
    expect(component.form.controls.catalogoPadreId.value).toBe(3);
    component.ngOnDestroy();
  });
  it.each<TipoCatalogoProducto>(['Color','Marca','Modelo'])('rechaza nombres que quedan demasiado cortos al recortar espacios en %s', tipo => {
    const component = componentFor(tipo);
    component.form.controls.nombre.setValue(' A ');
    expect(component.form.controls.nombre.hasError('minlength')).toBe(true);
    component.form.controls.nombre.setValue('   ');
    expect(component.form.controls.nombre.invalid).toBe(true);
  });

  it('conserva el editor y no anuncia éxito cuando el servidor rechaza el envoltorio', async () => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue('QA-TEST');
    service.create.mockReturnValueOnce(of({ success: false, data: { id: 41, tipo: 'Talla', nombre: 'QA-TEST', activo: true } }));
    await component.guardar();
    expect(component.mostrandoFormulario()).toBe(true);
    expect(component.form.controls.nombre.value).toBe('QA-TEST');
    expect(component.saving()).toBe(false);
    expect(service.getAll).not.toHaveBeenCalled();
  });

  it('rechaza orden fraccionario o fuera del contrato int', () => {
    const component = componentFor('Talla');
    component.form.controls.orden.setValue(1.5);
    expect(component.form.controls.orden.invalid).toBe(true);
    component.form.controls.orden.setValue(2147483648);
    expect(component.form.controls.orden.invalid).toBe(true);
  });

  it('no permite otra escritura mientras el guardado está en vuelo', async () => {
    const component = componentFor('Talla');
    const pendiente = new Subject<{ success: boolean; data: { id: number; tipo: TipoCatalogoProducto; nombre: string; activo: boolean } }>();
    service.create.mockReturnValueOnce(pendiente);
    await component.nuevo();
    component.form.controls.nombre.setValue('QA-TEST');
    const guardado = component.guardar();
    await vi.waitFor(() => expect(service.create).toHaveBeenCalledTimes(1));
    await component.guardar();
    expect(service.create).toHaveBeenCalledTimes(1);
    pendiente.next({ success: true, data: { id: 41, tipo: 'Talla', nombre: 'QA-TEST', activo: true } });
    await guardado;
    expect(component.saving()).toBe(false);
    expect(component.mostrandoFormulario()).toBe(false);
  });

  it('no envía cambios distintos del nombre presentado en la confirmación', async () => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue('Nombre confirmado');
    let resolver!: (value: boolean) => void;
    confirmar.mockImplementationOnce(() => new Promise<boolean>(resolve => { resolver = resolve; }));
    const guardado = component.guardar();
    await vi.waitFor(() => expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ detalle: 'Nombre: Nombre confirmado' })));
    component.form.controls.nombre.setValue('Nombre modificado');
    resolver(true);
    await guardado;
    expect(service.create).not.toHaveBeenCalled();
    expect(component.mostrandoFormulario()).toBe(true);
    expect(component.form.controls.nombre.value).toBe('Nombre modificado');
    expect(component.saving()).toBe(false);
    await component.guardar();
    expect(service.create).toHaveBeenCalledWith('Talla', expect.objectContaining({ nombre: 'Nombre modificado' }));
  });

  it('restablece el editor al abrir otro registro y confirma el nombre de ese registro', async () => {
    const component = componentFor('Talla');
    await component.nuevo();
    component.form.controls.nombre.setValue('Registro anterior');
    component.form.controls.nombre.markAsTouched();
    await component.cancelar();
    const actual = { id: 82, tipo: 'Talla' as const, nombre: 'Registro actual', orden: 0, activo: true,
      totalProductos: 0, totalModelos: 0, fechaCreacion: '', fechaActualizacion: '' };
    component.elementos.set([actual]);
    await component.editar(actual);
    expect(component.form.controls.nombre.value).toBe('Registro actual');
    expect(component.form.controls.nombre.touched).toBe(false);
    component.form.controls.nombre.setValue('Actualizado');
    await component.guardar();
    expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ detalle: 'Nombre: Actualizado' }));
    expect(service.update).toHaveBeenCalledWith('Talla', 82, expect.objectContaining({ nombre: 'Actualizado' }));
  });

  it('rechaza marcas inactivas de un endpoint de activos y conserva la última recuperación', () => {
    const component = componentFor('Modelo');
    const anterior = new Subject<unknown>();
    service.getActivos.mockReturnValueOnce(anterior);
    component.cargarMarcas();
    expect(component.marcasLoading()).toBe(true);
    service.getActivos.mockReturnValueOnce(of({ success: true, data: [{ id: 31, tipo: 'Marca', nombre: 'Inactiva', activo: false }] }));
    component.cargarMarcas();
    expect(anterior.observed).toBe(false);
    expect(component.marcasError()).toBeTruthy();
    expect(component.marcas()).toEqual([]);
    service.getActivos.mockReturnValueOnce(of({ success: true, data: [] }));
    component.cargarMarcas();
    expect(component.marcasError()).toBeNull();
    expect(component.marcasLoading()).toBe(false);
    expect(component.marcas()).toEqual([]);
    service.getActivos.mockReturnValueOnce(of({ success: true, data: [{ id: 32, tipo: 'Marca', nombre: 'Vigente', activo: true }] }));
    component.cargarMarcas();
    anterior.next({ success: true, data: [{ id: 99, tipo: 'Marca', nombre: 'Obsoleta', activo: true }] });
    expect(component.marcas().map(m => m.id)).toEqual([32]);
    expect(component.marcasError()).toBeNull();
    component.ngOnDestroy();
  });

  it('rechazo de apertura y descarte conserva el borrador y no emite escrituras',async()=>{
    const c=componentFor('Talla');confirmar.mockResolvedValueOnce(false);
    await c.nuevo();expect(c.mostrandoFormulario()).toBe(false);
    await c.nuevo();c.form.controls.nombre.setValue('Borrador');
    confirmar.mockResolvedValueOnce(false);await c.cancelar();
    expect(c.mostrandoFormulario()).toBe(true);expect(c.form.controls.nombre.value).toBe('Borrador');
    expect(service.create).not.toHaveBeenCalled();expect(service.update).not.toHaveBeenCalled();
    await c.cancelar();expect(c.mostrandoFormulario()).toBe(false);
  });
  it('no abre un editor obsoleto si la empresa cambia durante la decisión',async()=>{
    const c=componentFor('Talla');let aceptar!:(v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=c.nuevo();contexto={empresaId:2,usuarioId:1,rolId:1};aceptar(true);await op;
    expect(c.mostrandoFormulario()).toBe(false);
  });

});
