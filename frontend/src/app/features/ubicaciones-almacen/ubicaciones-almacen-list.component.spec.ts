import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AlmacenService } from '../../services/almacen.service';
import { SucursalService } from '../../services/sucursal.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { AlmacenesListComponent } from '../almacenes/almacenes-list.component';
import { UbicacionesAlmacenListComponent } from './ubicaciones-almacen-list.component';

describe('QA — filtros físicos: vigencia del listado y catálogo dependiente', () => {
  const servicioAlmacen = { buscar: vi.fn() };
  const servicioUbicacion = { buscar: vi.fn(), getActivas: vi.fn() };
  const permisos = { puede: () => true };
  const aviso = { open: vi.fn() };
  let almacenes: AlmacenesListComponent;
  let ubicaciones: UbicacionesAlmacenListComponent;
  const pagina = (id: number) => ({ success: true, message: '', errors: [], data: { items: [{ id }], total: 1, totalPaginas: 1, pagina: 1, tamanoPagina: 10 } });

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: () => ({ empresaId: 1 }) } }
    ] });
    almacenes = TestBed.runInInjectionContext(() => new AlmacenesListComponent(
      servicioAlmacen as unknown as AlmacenService, {} as SucursalService,
      permisos as unknown as PermisosRuntimeService, aviso as unknown as MatSnackBar
    ));
    ubicaciones = TestBed.runInInjectionContext(() => new UbicacionesAlmacenListComponent(
      servicioUbicacion as unknown as UbicacionAlmacenService, servicioAlmacen as unknown as AlmacenService,
      permisos as unknown as PermisosRuntimeService, aviso as unknown as MatSnackBar
    ));
  });
  afterEach(() => { almacenes.ngOnDestroy(); ubicaciones.ngOnDestroy(); });

  it('impide que el listado anterior sobrescriba los almacenes filtrados', () => {
    const anterior = new Subject<unknown>();
    const actual = new Subject<unknown>();
    servicioAlmacen.buscar.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    almacenes.cargar();
    almacenes.sucursalId = 2;
    almacenes.aplicarFiltros();
    expect(anterior.observed).toBe(false);
    expect(servicioAlmacen.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ sucursalId: 2, pagina: 1 }));
    actual.next(pagina(2));
    anterior.next(pagina(1));
    expect(almacenes.almacenes().map(item => item.id)).toEqual([2]);
    expect(almacenes.loading()).toBe(false);
  });

  it('distingue carga, rechazo lógico, error de transporte y recuperación en ambos listados', () => {
    for (const [componente, service, filas] of [
      [almacenes, servicioAlmacen, () => almacenes.almacenes()],
      [ubicaciones, servicioUbicacion, () => ubicaciones.ubicaciones()]
    ] as const) {
      const inicial = new Subject<unknown>();
      const rechazado = new Subject<unknown>();
      const transporte = new Subject<unknown>();
      const recuperado = new Subject<unknown>();
      service.buscar.mockReturnValueOnce(inicial).mockReturnValueOnce(rechazado)
        .mockReturnValueOnce(transporte).mockReturnValueOnce(recuperado);
      componente.cargar();
      inicial.next(pagina(1));
      expect(filas().map(item => item.id)).toEqual([1]);
      componente.cargar();
      expect(componente.loading()).toBe(true);
      expect(filas()).toEqual([]);
      expect(componente.total()).toBe(0);
      rechazado.next({ success: false, message: 'Consulta rechazada.', data: null });
      expect(componente.loading()).toBe(false);
      expect(componente.errorMessage()).toBe('Consulta rechazada.');
      expect(filas()).toEqual([]);
      componente.onPageChange({ pageIndex: 1, pageSize: 25, length: 50 });
      expect(service.buscar).toHaveBeenCalledTimes(2);
      componente.cargar();
      transporte.error(new Error('Transporte'));
      expect(componente.errorMessage()).toBeTruthy();
      expect(componente.loading()).toBe(false);
      expect(componente.totalPaginas()).toBe(0);
      componente.cargar();
      recuperado.next(pagina(2));
      expect(componente.errorMessage()).toBeNull();
      expect(filas().map(item => item.id)).toEqual([2]);
      expect(componente.loading()).toBe(false);
      expect(componente.total()).toBe(1);
    }
  });

  it('cancela listado y opciones de padres del almacén anterior', () => {
    const listaAnterior = new Subject<unknown>();
    const listaActual = new Subject<unknown>();
    const padresAnterior = new Subject<unknown>();
    const padresActual = new Subject<unknown>();
    servicioUbicacion.buscar.mockReturnValueOnce(listaAnterior).mockReturnValueOnce(listaActual);
    servicioUbicacion.getActivas.mockReturnValueOnce(padresAnterior).mockReturnValueOnce(padresActual);
    ubicaciones.almacenId = 1;
    ubicaciones.onAlmacenChange();
    ubicaciones.almacenId = 2;
    ubicaciones.onAlmacenChange();
    expect(listaAnterior.observed).toBe(false);
    expect(padresAnterior.observed).toBe(false);
    expect(ubicaciones.loadingPadres()).toBe(true);
    padresActual.next({ data: [{ id: 22 }] });
    padresAnterior.next({ data: [{ id: 11 }] });
    listaActual.next(pagina(2));
    listaAnterior.next(pagina(1));
    expect(ubicaciones.padresDisponibles().map(item => item.id)).toEqual([22]);
    expect(ubicaciones.ubicaciones().map(item => item.id)).toEqual([2]);
    expect(ubicaciones.loadingPadres()).toBe(false);
    expect(ubicaciones.padreFiltro).toBe('todos');
  });

  it('limpia el catálogo dependiente y cancela su carga al restablecer filtros', () => {
    const padres = new Subject<unknown>();
    const primera = new Subject<unknown>();
    const segunda = new Subject<unknown>();
    servicioUbicacion.getActivas.mockReturnValueOnce(padres);
    servicioUbicacion.buscar.mockReturnValueOnce(primera).mockReturnValueOnce(segunda);
    ubicaciones.almacenId = 1;
    ubicaciones.onAlmacenChange();
    ubicaciones.limpiarFiltros();
    expect(padres.observed).toBe(false);
    expect(primera.observed).toBe(false);
    padres.next({ data: [{ id: 11 }] });
    expect(ubicaciones.padresDisponibles()).toEqual([]);
    expect(ubicaciones.loadingPadres()).toBe(false);
    expect(ubicaciones.almacenId).toBeNull();
    expect(ubicaciones.padreFiltro).toBe('todos');
    expect(servicioUbicacion.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ almacenId: undefined, pagina: 1 }));
    ubicaciones.ngOnDestroy();
    expect(segunda.observed).toBe(false);
  });
});
