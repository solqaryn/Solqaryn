import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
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
  let contexto: TenantContextoVerificado | null;
  const almacen = (id: number, sucursalId = 2) => ({
    id, codigo: 'ALM-' + id, nombre: 'Almacén ' + id, tipo: 'Bodega', activo: true,
    sucursalId, sucursalCodigo: 'S-' + sucursalId, sucursalNombre: 'Sucursal ' + sucursalId,
    fechaCreacion: '2026-12-08T00:00:00Z', fechaActualizacion: '2026-12-08T00:00:00Z'
  });
  const ubicacion = (id: number, almacenId = 2) => ({
    id, codigo: 'UB-' + id, nombre: 'Ubicación ' + id, tipo: 'Estante', activa: true,
    almacenId, almacenCodigo: 'ALM-' + almacenId, almacenNombre: 'Almacén ' + almacenId,
    ubicacionPadreId: null, fechaCreacion: '2026-12-08T00:00:00Z', fechaActualizacion: '2026-12-08T00:00:00Z'
  });
  const respuesta = <T>(data: T) => ({ success: true, message: '', errors: [], data });
  const pagina = (id: number, esUbicacion = false) => respuesta({
    items: [esUbicacion ? ubicacion(id) : almacen(id)], total: 1, totalPaginas: 1, pagina: 1, tamanoPagina: 10
  });

  beforeEach(() => {
    vi.resetAllMocks();
    // Igual que TenantContextService: una identidad estable hasta una nueva verificación.
    contexto = Object.freeze({ usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Administrador', esAdministrador: true });
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: () => contexto } }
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
      inicial.next(pagina(1, componente === ubicaciones));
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
      recuperado.next(pagina(2, componente === ubicaciones));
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
    padresActual.next(respuesta([ubicacion(22, 2)]));
    padresAnterior.next(respuesta([ubicacion(11, 1)]));
    listaActual.next(pagina(2, true));
    listaAnterior.next(pagina(1, true));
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
    padres.next(respuesta([ubicacion(11, 1)]));
    expect(ubicaciones.padresDisponibles()).toEqual([]);
    expect(ubicaciones.loadingPadres()).toBe(false);
    expect(ubicaciones.almacenId).toBeNull();
    expect(ubicaciones.padreFiltro).toBe('todos');
    expect(servicioUbicacion.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ almacenId: undefined, pagina: 1 }));
    ubicaciones.ngOnDestroy();
    expect(segunda.observed).toBe(false);
  });

  it('rechaza una fila inválida y una respuesta de una identidad sustituida', () => {
    const invalida = new Subject<unknown>();
    const obsoleta = new Subject<unknown>();
    servicioAlmacen.buscar.mockReturnValueOnce(invalida).mockReturnValueOnce(obsoleta);
    almacenes.cargar();
    invalida.next(respuesta({ items: [{ id: 1 }], total: 1, totalPaginas: 1, pagina: 1, tamanoPagina: 10 }));
    expect(almacenes.almacenes()).toEqual([]);
    expect(almacenes.errorMessage()).toBeTruthy();
    almacenes.cargar();
    contexto = Object.freeze({ ...contexto!, empresaId: 2 });
    obsoleta.next(pagina(2));
    expect(almacenes.almacenes()).toEqual([]);
    expect(almacenes.errorMessage()).toBeTruthy();
    expect(almacenes.loading()).toBe(false);
    almacenes.cargar();
    expect(servicioAlmacen.buscar).toHaveBeenCalledTimes(2);
  });

  it('rechaza padres de otro almacén y permite recuperar el catálogo correcto', () => {
    const lista = new Subject<unknown>();
    const invalido = new Subject<unknown>();
    const valido = new Subject<unknown>();
    servicioUbicacion.buscar.mockReturnValueOnce(lista);
    servicioUbicacion.getActivas.mockReturnValueOnce(invalido).mockReturnValueOnce(valido);
    ubicaciones.almacenId = 2;
    ubicaciones.onAlmacenChange();
    lista.next(pagina(2, true));
    invalido.next(respuesta([ubicacion(11, 1)]));
    expect(ubicaciones.padresDisponibles()).toEqual([]);
    expect(ubicaciones.padresError()).toBeTruthy();
    expect(ubicaciones.loadingPadres()).toBe(false);
    ubicaciones.reintentarPadres();
    expect(servicioUbicacion.getActivas).toHaveBeenLastCalledWith(2);
    valido.next(respuesta([ubicacion(22, 2)]));
    expect(ubicaciones.padresDisponibles().map(p => p.id)).toEqual([22]);
    expect(ubicaciones.padresError()).toBeNull();
    expect(ubicaciones.loadingPadres()).toBe(false);
  });
});
