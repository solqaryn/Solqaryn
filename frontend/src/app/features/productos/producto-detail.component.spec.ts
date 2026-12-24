import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ProductoService } from '../../services/producto.service';
import { Producto, ProductoImagen, ProductoVariante } from '../../core/models/producto.model';
import { ProductoDetailComponent } from './producto-detail.component';

describe('QA-UI-01 lote 11: identidad y recuperación del detalle de Productos', () => {
  const registro = (id: number) => ({ id, nombre: 'Producto ' + id, variantes: [], imagenes: [] }) as unknown as Producto;
  const respuesta = (id: number) => ({ success: true, data: registro(id) });
  const api = { getById: vi.fn(), descargarImagen: vi.fn(), descargarTodasLasImagenes: vi.fn(), ajustarStockProducto: vi.fn() };
  const router = { navigate: vi.fn(async (_commands: unknown[], _extras: unknown) => true) };
  let permisoAjuste = signal(true);
  const foto: ProductoImagen = { id: 11, url: 'https://qa.invalid/11.png', orden: 0, esPrincipal: true };
  const simple = () => ({ ...registro(1), cantidad: 5, usaVariantes: true, totalVariantes: 1, imagenes: [foto],
    variantes: [{ id: 17, productoId: 1, esTecnica: true, activo: true, cantidad: 5 } as ProductoVariante] });
  const snack = { open: vi.fn() };
  const confirmarApertura=vi.fn().mockResolvedValue(true);
  const crearUrl = vi.fn((_blob: Blob | MediaSource) => 'blob:qa-descarga');
  const revocarUrl = vi.fn((_url: string) => undefined);
  const nombresDescargados: string[] = [];
  let contexto = signal({ empresaId: 1 });
  let permisos = signal(true);
  let params = new BehaviorSubject(convertToParamMap({ id: '1' }));

  beforeEach(() => {
    vi.resetAllMocks();
    nombresDescargados.length = 0;
    crearUrl.mockReturnValue('blob:qa-descarga');
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = crearUrl;
      static override revokeObjectURL = revocarUrl;
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) {
      nombresDescargados.push(this.download);
    });
    router.navigate.mockResolvedValue(true);
    confirmarApertura.mockResolvedValue(true);
    permisoAjuste = signal(true);
    contexto = signal({ empresaId: 1 });
    permisos = signal(true);
    params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: { puede: (modulo: string) => modulo === 'Inventario' ? permisoAjuste() : permisos() } },
      { provide: Router, useValue: router },
      { provide: AppAlertService, useValue: { confirmar:confirmarApertura } }
    ] });
  });

  afterEach(() => {
    if (vi.isFakeTimers()) {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  it('descarga exclusivamente la imagen del producto y después la galería completa', () => {
    api.getById.mockReturnValueOnce(of({ success: true, data: simple() }));
    const png = new Blob(['imagen'], { type: 'image/png' });
    const zip = new Blob(['galería'], { type: 'application/zip' });
    api.descargarImagen.mockReturnValueOnce(of(png));
    api.descargarTodasLasImagenes.mockReturnValueOnce(of(zip));
    const component = preparar();
    component.descargarImagen({ ...foto, id: 99 });
    expect(api.descargarImagen).not.toHaveBeenCalled();
    vi.useFakeTimers();
    component.descargarImagen(foto);
    component.descargarTodas();
    expect(api.descargarImagen).toHaveBeenCalledWith(1, 11);
    expect(api.descargarTodasLasImagenes).toHaveBeenCalledWith(1);
    expect(crearUrl.mock.calls).toEqual([[png], [zip]]);
    expect(nombresDescargados).toEqual(['Producto 1-1.png', 'Producto 1-imagenes.zip']);
    vi.advanceTimersByTime(1000);
    expect(revocarUrl).toHaveBeenCalledTimes(2);
    expect(component.descargando()).toBeNull();
  });

  it('no entrega un archivo tardío después de cambiar de producto o revocar permisos', () => {
    const pendiente = new Subject<Blob>();
    api.getById.mockReturnValueOnce(of({ success: true, data: simple() })).mockReturnValueOnce(of(respuesta(2)));
    api.descargarImagen.mockReturnValueOnce(pendiente);
    const component = preparar();
    component.descargarImagen(foto);
    component.descargarTodas();
    expect(api.descargarTodasLasImagenes).not.toHaveBeenCalled();
    params.next(convertToParamMap({ id: '2' }));
    permisos.set(false);
    pendiente.next(new Blob(['imagen'], { type: 'image/png' }));
    expect(crearUrl).not.toHaveBeenCalled();
    expect(nombresDescargados).toEqual([]);
    expect(component.descargando()).toBeNull();
  });

  it('abre el ajuste formal con producto y variante técnica exactos sin usar el ajuste antiguo', async () => {
    api.getById.mockReturnValueOnce(of({ success: true, data: simple() }));
    const component = preparar();
    expect(component.puedeAjustarStock()).toBe(true);
    await component.ajustarStockProducto();
    expect(router.navigate).toHaveBeenCalledWith(['/inventario/ajustes/nuevo'], {
      queryParams: { productoId: 1, productoVarianteId: 17 }
    });
    expect(api.ajustarStockProducto).not.toHaveBeenCalled();
    expect(component.ajustandoStock()).toBe(false);
  });

  it('no confunde una combinación comercial con un producto simple', async () => {
    const componente = simple();
    api.getById.mockReturnValueOnce(of({ success: true, data: {
      ...componente, variantes: [...componente.variantes, { ...componente.variantes[0], id: 18, esTecnica: false }]
    } }));
    const component = preparar();
    expect(component.puedeAjustarStock()).toBe(false);
    await component.ajustarStockProducto();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('no abre un ajuste sin permiso de Inventario ni con una variante ajena al producto', async () => {
    api.getById.mockReturnValueOnce(of({ success: true, data: simple() }));
    const component = preparar();
    permisoAjuste.set(false);
    await component.ajustarStockProducto();
    expect(component.puedeAjustarStock()).toBe(false);
    permisoAjuste.set(true);
    api.getById.mockReturnValueOnce(of({ success: true, data: {
      ...simple(), variantes: [{ ...simple().variantes[0], productoId: 2 }]
    } }));
    component.reintentar();
    await component.ajustarStockProducto();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(api.ajustarStockProducto).not.toHaveBeenCalled();
  });
  it('rechaza apertura de ajuste y revocación durante la confirmación sin navegar ni escribir',async()=>{
    api.getById.mockReturnValueOnce(of({success:true,data:simple()}));
    const c=preparar();
    confirmarApertura.mockResolvedValueOnce(false);await c.ajustarStockProducto();expect(router.navigate).not.toHaveBeenCalled();
    confirmarApertura.mockImplementationOnce(async()=>{permisoAjuste.set(false);return true;});
    await c.ajustarStockProducto();expect(router.navigate).not.toHaveBeenCalled();expect(api.ajustarStockProducto).not.toHaveBeenCalled();
  });

});
