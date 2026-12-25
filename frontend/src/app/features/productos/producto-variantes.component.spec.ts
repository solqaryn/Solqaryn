import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, NEVER, Observable, Subject, of } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { Producto, ProductoImagen, ProductoVariante } from '../../core/models/producto.model';
import { AlmacenService } from '../../services/almacen.service';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { ProductoService } from '../../services/producto.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ProductoVariantesComponent } from './producto-variantes.component';

describe('ProductoVariantesComponent: ciclo de stock inicial', () => {
  const variante: ProductoVariante = {
    id: 12, productoId: 9, productoNombre: 'Camisa', tallaId: 4,
    sku: 'CAM-M', cantidad: 5, umbralStockBajo: 2, costo: 10, precio: 20,
    activo: true, tieneStockBajo: false, estaAgotada: false,
    estadoInventario: 'Disponible', fechaCreacion: '', fechaActualizacion: ''
  };
  const segunda: ProductoVariante = { ...variante, id: 13, sku: 'CAM-L', tallaId: 5 };
  const producto = (id: number) => ({ id, nombre: 'Producto ' + id,
    variantes: id === 9 ? [variante, segunda] : [], imagenes: [] }) as unknown as Producto;
  const service = {
    actualizarVariante: vi.fn((_id: number, _variante: number, _value: unknown) => NEVER),
    crearVariante: vi.fn(() => NEVER),
    getById: vi.fn((id: number): Observable<{ success: boolean; data: Producto }> => of({ success: true, data: producto(id) })),
    getImagenesVariante: vi.fn(),
    eliminarImagenVariante: vi.fn(),
    eliminarVariante: vi.fn(() => NEVER),
    descargarImagen: vi.fn(() => NEVER),
    descargarImagenVariante: vi.fn((_p: number, _v: number, _i: number) => NEVER)
  };
  let params = new BehaviorSubject(convertToParamMap({ id: '9' }));

  const contexto = { empresaId: 1, usuarioId: 1, rolId: 1 };
  const contextoActual = signal(contexto);
  const permisosListos = signal(true);
  const editarPermitido = signal(true);
  const crearPermitido = signal(true);
  const eliminarPermitido = signal(true);
  const exportarPermitido = signal(true);
  const confirmar = vi.fn(async () => true);

  beforeEach(() => {
    confirmar.mockResolvedValue(true);
    vi.clearAllMocks();
    contextoActual.set(contexto);
    permisosListos.set(true);
    editarPermitido.set(true);
    crearPermitido.set(true);
    eliminarPermitido.set(true);
    exportarPermitido.set(true);
    params = new BehaviorSubject(convertToParamMap({ id: '9' }));
    service.getById.mockImplementation(id => of({ success: true, data: producto(id) }));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: Router, useValue: { navigate: vi.fn(async () => true) } },
        { provide: CatalogoProductoService, useValue: {
          getActivos: () => of({ success: true, data: [] }), getAll: () => of({ success: true, data: [] })
        } },
        { provide: ProductoService, useValue: service },
        { provide: AlmacenService, useValue: { getActivos: () => of({ success: true, data: [] }) } },
        { provide: PermisosRuntimeService, useValue: {
          puede: (modulo: string, accion: string) => permisosListos() && editarPermitido() &&
            (modulo !== 'Productos' || ((accion !== 'Crear' || crearPermitido()) &&
              (accion !== 'EliminarLogico' || eliminarPermitido()) && (accion !== 'Exportar' || exportarPermitido()))),
          cargado: permisosListos
        } },
        { provide: MatSnackBar, useValue: {} },
        { provide: AppAlertService, useValue: { confirmar } },
        { provide: TenantContextService, useValue: { contextoVerificado: contextoActual } }
      ]
    });
  });

  afterEach(() => vi.restoreAllMocks());

  function crearComponente(): ProductoVariantesComponent {
    const component = TestBed.runInInjectionContext(() => new ProductoVariantesComponent());
    component.ngOnInit();
    return component;
  }

  it('devuelve el switch al estado persistido antes de la confirmación de variante',()=>{
    const component=crearComponente();
    const source={checked:false};
    const cambio=vi.spyOn(component,'cambiarEstado').mockImplementation(async()=>{expect(source.checked).toBe(true);});
    component.cambiarEstadoSwitch(variante,{source,checked:false} as unknown as import('@angular/material/slide-toggle').MatSlideToggleChange);
    expect(cambio).toHaveBeenCalledExactlyOnceWith(variante);
  });

  it('edita una variante existente sin reutilizar el almacén inicial ni habilitar cambios de stock', async () => {
    const component = crearComponente();
    component.form.controls.almacenInicialId.setValue(3);
    await component.editar(variante);
    expect(component.form.controls.almacenInicialId.value).toBeNull();
    expect(component.form.controls.cantidad.disabled).toBe(true);
    expect(component.form.getRawValue().cantidad).toBe(5);
    component.form.controls.precio.setValue(21);
    await component.guardar();
    expect(service.actualizarVariante).toHaveBeenCalledWith(9, 12,
      expect.objectContaining({ almacenInicialId: null, cantidad: 5, tallaId: 4 }));
    expect(service.crearVariante).not.toHaveBeenCalled();
  });

  it('rechaza una edición si se cancela la confirmación', async () => {
    const component = crearComponente();
    await component.editar(variante);
    component.form.controls.precio.setValue(22);
    confirmar.mockResolvedValue(false);
    await component.guardar();
    expect(service.actualizarVariante).not.toHaveBeenCalled();
    expect(component.editandoId()).toBe(12);
    expect(component.saving()).toBe(false);
  });

  it('al cancelar limpia el almacén y recupera el formulario de alta', async () => {
    const component = crearComponente();
    await component.editar(variante);
    component.form.controls.almacenInicialId.setValue(3);
    await component.cancelar();
    expect(component.editandoId()).toBeNull();
    expect(component.form.controls.almacenInicialId.value).toBeNull();
    expect(component.form.controls.cantidad.enabled).toBe(true);
    expect(component.form.controls.cantidad.value).toBe(0);
  });

  it('no permite crear stock positivo sin seleccionar un almacén operativo', async () => {
    const component = crearComponente();
    component.form.patchValue({ tallaId: 4, cantidad: 5, costo: 10, precio: 20 });
    component.mensajeAlmacen.set('');
    await component.guardar();
    expect(component.errorMessage()).toBe('Selecciona el almacén donde se registrarán las existencias iniciales.');
    expect(service.crearVariante).not.toHaveBeenCalled();
  });

  it('limpia el producto previo al cambiar de URL y rechaza la respuesta de identidad incorrecta', async () => {
    const pendiente = new Subject<{ success: boolean; data: Producto }>();
    service.getById.mockReturnValueOnce(of({ success: true, data: producto(9) }));
    const component = crearComponente();
    await component.editar(variante);
    service.getById.mockReturnValueOnce(pendiente);
    params.next(convertToParamMap({ id: '10' }));
    expect(component.producto()).toBeNull();
    expect(component.variantes()).toEqual([]);
    expect(component.editandoId()).toBeNull();
    pendiente.next({ success: true, data: producto(9) });
    expect(component.producto()).toBeNull();
    expect(component.puedeOperar()).toBe(false);
    expect(component.errorMessage()).toContain('consistente');
    component.reintentar();
    expect(component.producto()?.id).toBe(10);
  });

  it('recupera la ruta en la misma empresa tras revalidar permisos sin exponer el registro durante la espera', async () => {
    const component = crearComponente();
    TestBed.tick();
    await component.editar(variante);
    permisosListos.set(false);
    TestBed.tick();
    expect(component.producto()).toBeNull();
    expect(component.variantes()).toEqual([]);
    expect(component.puedeOperar()).toBe(false);
    expect(component.contextoBloqueado()).toBe(false);
    await component.guardar();
    expect(service.actualizarVariante).not.toHaveBeenCalled();
    permisosListos.set(true);
    params.next(convertToParamMap({ id: '10' }));
    TestBed.tick();
    expect(component.producto()?.id).toBe(10);
    expect(component.puedeOperar()).toBe(true);
    expect(component.contextoBloqueado()).toBe(false);
  });

  it('mantiene el bloqueo al confirmar una revocación o cambiar de empresa', () => {
    const component = crearComponente();
    TestBed.tick();
    permisosListos.set(false);
    TestBed.tick();
    editarPermitido.set(false);
    permisosListos.set(true);
    TestBed.tick();
    expect(component.contextoBloqueado()).toBe(true);
    expect(component.producto()).toBeNull();
    editarPermitido.set(true);
    contextoActual.set({ ...contexto, empresaId: 2 });
    params.next(convertToParamMap({ id: '10' }));
    TestBed.tick();
    expect(component.puedeOperar()).toBe(false);
    expect(component.producto()).toBeNull();
    expect(service.getById).not.toHaveBeenCalledWith(10);
  });

  it('no aplica una galería tardía a otra variante seleccionada', () => {
    const pendiente = new Subject<{ success: boolean; data: ProductoImagen[] }>();
    const imagen = { id: 21, url: 'https://qa.invalid/21.png', orden: 0, esPrincipal: true, productoVarianteId: 13 };
    service.getImagenesVariante.mockReturnValueOnce(pendiente).mockReturnValueOnce(of({ success: true, data: [imagen] }));
    const component = crearComponente();
    component.gestionarImagenes(variante);
    component.gestionarImagenes(segunda);
    pendiente.next({ success: true, data: [{ ...imagen, id: 20, productoVarianteId: 12 }] });
    expect(component.imagenVariante()?.id).toBe(13);
    expect(component.imagenesVariante()).toEqual([imagen]);
    component.cerrarImagenesVariante();
    expect(component.imagenesVariante()).toEqual([]);
  });

  it('rechaza imágenes que pertenecen a otra variante sin permitir su eliminación', async () => {
    const imagen = { id: 21, url: 'https://qa.invalid/21.png', orden: 0, esPrincipal: true, productoVarianteId: 13 };
    service.getImagenesVariante.mockReturnValueOnce(of({ success: true, data: [imagen] }));
    const component = crearComponente();
    component.gestionarImagenes(variante);
    expect(component.imagenesVariante()).toEqual([]);
    expect(component.errorMessage()).toContain('verificar la galería');
    await component.eliminarImagenVariante(imagen);
    expect(service.eliminarImagenVariante).not.toHaveBeenCalled();
  });

  it('no envía la edición al nuevo producto si la URL cambia durante la confirmación', async () => {
    let resolver!: (valor: boolean) => void;
    const component = crearComponente();
    await component.editar(variante);
    confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => { resolver = resolve; }));
    const pendiente = component.guardar();
    params.next(convertToParamMap({ id: '10' }));
    resolver(true);
    await pendiente;
    expect(service.actualizarVariante).not.toHaveBeenCalled();
    expect(service.crearVariante).not.toHaveBeenCalled();
    expect(component.producto()?.id).toBe(10);
    expect(component.saving()).toBe(false);
  });

  it('no confirma ni solicita alta sin el permiso Crear y mantiene la edición autorizada', async () => {
    const component = crearComponente();
    crearPermitido.set(false);
    component.form.patchValue({ tallaId: 6, cantidad: 0, costo: 10, precio: 20 });
    expect(component.puedeGuardar()).toBe(false);
    await component.guardar();
    expect(confirmar).not.toHaveBeenCalled();
    expect(service.crearVariante).not.toHaveBeenCalled();
    await component.editar(variante);
    expect(component.puedeGuardar()).toBe(true);
  });

  it('no confirma ni solicita una baja sin EliminarLogico aunque permita editar', async () => {
    const sinExistencia = { ...segunda, cantidad: 0 };
    service.getById.mockReturnValueOnce(of({ success: true, data: {
      ...producto(9), variantes: [variante, sinExistencia]
    } }));
    const component = crearComponente();
    eliminarPermitido.set(false);
    expect(component.puedeEliminarVariante(sinExistencia)).toBe(false);
    await component.eliminar(sinExistencia);
    expect(confirmar).not.toHaveBeenCalled();
    expect(service.eliminarVariante).not.toHaveBeenCalled();
    eliminarPermitido.set(true);
    expect(component.puedeEliminarVariante(sinExistencia)).toBe(true);
    confirmar.mockResolvedValueOnce(false);
    await component.eliminar(sinExistencia);
    expect(confirmar).toHaveBeenCalledOnce();
    expect(service.eliminarVariante).not.toHaveBeenCalled();
    expect(component.mutando()).toBe(false);
  });

  it('descarga la imagen propia y el respaldo por la identidad exacta de la variante', () => {
    const foto = { id: 21, url: 'https://example.invalid/propia.png', orden: 0,
      esPrincipal: true, productoVarianteId: 12 };
    const respaldo = { id: 11, url: 'https://example.invalid/general.png', orden: 0, esPrincipal: true };
    service.getImagenesVariante.mockReturnValueOnce(of({ success: true, data: [foto] }))
      .mockReturnValueOnce(of({ success: true, data: [respaldo] }));
    const component = crearComponente();
    component.gestionarImagenes(variante);
    component.descargarImagenVariante(foto);
    expect(service.descargarImagenVariante).toHaveBeenCalledWith(9, 12, 21);
    component.cerrarImagenesVariante();
    component.gestionarImagenes(segunda);
    component.descargarImagenVariante(foto);
    expect(service.descargarImagenVariante).toHaveBeenCalledTimes(1);
    exportarPermitido.set(false);
    component.descargarImagenVariante(respaldo);
    expect(service.descargarImagenVariante).toHaveBeenCalledTimes(1);
    exportarPermitido.set(true);
    component.descargarImagenVariante(respaldo);
    expect(service.descargarImagenVariante).toHaveBeenCalledWith(9, 13, 11);
    expect(service.descargarImagen).not.toHaveBeenCalled();
  });


  it('abre edición directa y conserva el borrador al cancelar el descarte', async () => {
    const c = crearComponente();
    await c.editar(variante);
    expect(c.editandoId()).toBe(variante.id);
    expect(confirmar).not.toHaveBeenCalled();
    c.form.controls.precio.setValue(23);
    confirmar.mockResolvedValueOnce(false);
    await c.cancelar();
    expect(c.editandoId()).toBe(variante.id);
    expect(c.form.controls.precio.value).toBe(23);
    expect(service.actualizarVariante).not.toHaveBeenCalled();
    await c.cancelar();
    expect(c.editandoId()).toBeNull();
    expect(service.actualizarVariante).not.toHaveBeenCalled();
  });

  it('no guarda una edición modificada durante el diálogo', async () => {
    const c = crearComponente();
    await c.editar(variante);
    c.form.controls.precio.setValue(23);
    let resolver!: (valor:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r => resolver=r));
    const pendiente=c.guardar();
    c.form.controls.precio.setValue(24);
    resolver(true);
    await pendiente;
    expect(service.actualizarVariante).not.toHaveBeenCalled();
    expect(c.saving()).toBe(false);
    expect(c.form.controls.precio.value).toBe(24);
  });
  it('confirma abrir inventario por variante vigente; rechazar no navega ni altera el borrador',async()=>{
    const c=crearComponente(),router=TestBed.inject(Router);
    c.form.controls.sku.setValue('Borrador');confirmar.mockResolvedValueOnce(false);await c.configurarExistencia(variante);
    expect(router.navigate).not.toHaveBeenCalled();expect(c.form.controls.sku.value).toBe('Borrador');
    let decidir!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>decidir=r));
    const pendiente=c.ajustarStock(variante);await c.configurarExistencia(variante);c.form.controls.sku.setValue('Cambio');decidir(true);await pendiente;
    expect(router.navigate).not.toHaveBeenCalled();await c.ajustarStock(variante);
    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/inventario/ajustes/nuevo'],{queryParams:{productoId:9,productoVarianteId:12}});
    expect(service.actualizarVariante).not.toHaveBeenCalled();expect(service.crearVariante).not.toHaveBeenCalled();
  });

});
