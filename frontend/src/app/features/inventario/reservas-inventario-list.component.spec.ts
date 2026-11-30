import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AlmacenService } from '../../services/almacen.service';
import { ReservaInventarioService } from '../../services/reserva-inventario.service';
import { ReservasInventarioListComponent } from './reservas-inventario-list.component';

describe('QA — reservas: vigencia de filtros y paginación', () => {
  let componente: ReservasInventarioListComponent;
  const service = { getPaged: vi.fn() };
  const almacenes = { getActivos: vi.fn() };
  const permisos = { puede: vi.fn(() => true) };
  beforeEach(() => {
    vi.resetAllMocks();
    permisos.puede.mockReturnValue(true);
    TestBed.configureTestingModule({});
    componente = TestBed.runInInjectionContext(() => new ReservasInventarioListComponent(
      service as unknown as ReservaInventarioService,
      almacenes as unknown as AlmacenService,
      permisos as unknown as PermisosRuntimeService
    ));
  });
  afterEach(() => componente.ngOnDestroy());

  it('cancela la consulta anterior y solo muestra el resultado del filtro vigente', () => {
    const anterior = new Subject<unknown>();
    const actual = new Subject<unknown>();
    service.getPaged.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    componente.cargar();
    componente.busqueda = 'RES-2';
    componente.aplicarFiltros();
    expect(anterior.observed).toBe(false);
    expect(componente.loading).toBe(true);
    expect(service.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, busqueda: 'RES-2' }));
    anterior.next({ success: true, data: { items: [{ id: 1 }], totalCount: 10 } });
    expect(componente.items).toEqual([]);
    actual.next({ success: true, data: { items: [{ id: 2 }], totalCount: 1 } });
    actual.complete();
    expect(componente.items.map(item => item.id)).toEqual([2]);
    expect(componente.totalCount).toBe(1);
    expect(componente.loading).toBe(false);
  });

  it('cancela la carga al rechazar fechas invertidas y no pagina con el filtro inválido', () => {
    const anterior = new Subject<unknown>();
    service.getPaged.mockReturnValueOnce(anterior);
    componente.cargar();
    componente.expiraDesde = '2026-11-30T18:00';
    componente.expiraHasta = '2026-11-29T08:00';
    componente.aplicarFiltros();
    expect(anterior.observed).toBe(false);
    expect(componente.loading).toBe(false);
    expect(componente.errorFiltros).toBe(true);
    expect(componente.error).toContain('no puede ser posterior');
    componente.cambiarPagina({ pageIndex: 1, pageSize: 20, length: 30 });
    expect(service.getPaged).toHaveBeenCalledTimes(1);
  });

  it('cancela la carga del listado y del catálogo al destruir el componente', () => {
    const consulta = new Subject<unknown>();
    const catalogo = new Subject<unknown>();
    service.getPaged.mockReturnValueOnce(consulta);
    almacenes.getActivos.mockReturnValueOnce(catalogo);
    componente.ngOnInit();
    expect(consulta.observed).toBe(true);
    expect(catalogo.observed).toBe(true);
    componente.ngOnDestroy();
    expect(consulta.observed).toBe(false);
    expect(catalogo.observed).toBe(false);
  });
});
