import { HttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { SucursalService } from '../../services/sucursal.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { SucursalesListComponent } from './sucursales-list.component';

describe('SucursalesListComponent N6.3.G regression', () => {
  let fixture: ComponentFixture<SucursalesListComponent>;
  let component: SucursalesListComponent;

  const sucursalService = {
    buscar: vi.fn(),
    activar: vi.fn(),
    desactivar: vi.fn(),
    delete: vi.fn()
  };

  const http = {
    get: vi.fn()
  };

  const permisosRuntime = {
    puede: vi.fn(() => true)
  };

  const snackBar = {
    open: vi.fn()
  };

  const alerts = {
    confirmar: vi.fn()
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    sucursalService.buscar.mockImplementation(() => of({
      success: true,
      data: {
        items: [],
        total: 0,
        totalPaginas: 0,
        pagina: 1,
        tamanoPagina: 10
      }
    }));
    http.get.mockImplementation(() => of({
      success: true,
      data: [
        { id: 7, nombre: 'Empresa Siete', activa: true },
        { id: 8, nombre: 'Empresa Ocho', activa: true }
      ]
    }));

    await TestBed.configureTestingModule({
      imports: [SucursalesListComponent],
      providers: [
        { provide: SucursalService, useValue: sucursalService },
        { provide: HttpClient, useValue: http },
        { provide: PermisosRuntimeService, useValue: permisosRuntime },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: AppAlertService, useValue: alerts }
      ]
    })
      .overrideComponent(SucursalesListComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(SucursalesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads real Empresa options and keeps legacy ownership visible', () => {
    expect(component.empresas()).toEqual([
      { id: 7, nombre: 'Empresa Siete', activa: true },
      { id: 8, nombre: 'Empresa Ocho', activa: true }
    ]);
    expect(component.nombreEmpresa(7)).toBe('Empresa Siete');
    expect(component.nombreEmpresa(99)).toBe('Empresa #99');
    expect(component.nombreEmpresa(null)).toBe('Sin asignar (legado)');
  });

  it('forwards Empresa filter together with status, search and pagination', () => {
    component.buscar = 'centro';
    component.estado = 'activas';
    component.empresaId = 8;
    component.pagina = 2;
    component.tamanoPagina = 25;

    component.cargar();

    expect(sucursalService.buscar).toHaveBeenLastCalledWith({
      buscar: 'centro',
      activa: true,
      empresaId: 8,
      pagina: 2,
      tamanoPagina: 25
    });
  });

  it('does not fabricate an Empresa filter from null or non-positive values', () => {
    component.empresaId = 0;
    component.cargar();

    expect(sucursalService.buscar).toHaveBeenLastCalledWith(expect.objectContaining({
      empresaId: undefined
    }));

    component.empresaId = null;
    component.cargar();

    expect(sucursalService.buscar).toHaveBeenLastCalledWith(expect.objectContaining({
      empresaId: undefined
    }));
  });

  it('reset clears tenant selection and restores first-page defaults', () => {
    component.buscar = 'norte';
    component.estado = 'inactivas';
    component.empresaId = 7;
    component.pagina = 4;
    component.tamanoPagina = 50;

    component.limpiarFiltros();

    expect(component.buscar).toBe('');
    expect(component.estado).toBe('todas');
    expect(component.empresaId).toBeNull();
    expect(component.pagina).toBe(1);
    expect(component.tamanoPagina).toBe(10);
    expect(sucursalService.buscar).toHaveBeenLastCalledWith({
      buscar: '',
      activa: undefined,
      empresaId: undefined,
      pagina: 1,
      tamanoPagina: 10
    });
  });

  it('descarta una consulta anterior, bloquea paginación en error y recupera con filtros vigentes', () => {
    const anterior = new Subject<unknown>();
    const actual = new Subject<unknown>();
    sucursalService.buscar.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    component.cargar();
    component.buscar = 'centro';
    component.aplicarFiltros();
    expect(anterior.observed).toBe(false);
    expect(component.loading()).toBe(true);
    expect(component.total()).toBe(0);
    actual.next({ success: false, data: null });
    expect(component.errorMessage()).toBeTruthy();
    expect(component.loading()).toBe(false);
    expect(component.sucursales()).toEqual([]);
    const llamadas = sucursalService.buscar.mock.calls.length;
    component.onPageChange({ pageIndex: 1, pageSize: 25, length: 100 });
    expect(sucursalService.buscar).toHaveBeenCalledTimes(llamadas);
    sucursalService.buscar.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.cargar();
    expect(component.errorMessage()).toBeTruthy();
    sucursalService.buscar.mockReturnValueOnce(of({ success: true, data: {
      items: [{ id: 8, codigo: 'CENTRO', nombre: 'Centro', activa: true }],
      total: 1, totalPaginas: 1, pagina: 1, tamanoPagina: 10
    } }));
    component.cargar();
    expect(component.errorMessage()).toBeNull();
    expect(component.sucursales().map(item => item.id)).toEqual([8]);
    expect(component.buscar).toBe('centro');
    expect(sucursalService.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ buscar: 'centro', pagina: 1 }));
  });

  it('distingue el rechazo del catálogo de empresas y conserva el filtro al reintentar', () => {
    component.empresaId = 8;
    http.get.mockReturnValueOnce(of({ success: false, data: null }));
    component.cargarEmpresas();
    expect(component.empresas()).toEqual([]);
    expect(component.empresasError()).toBeTruthy();
    expect(component.empresasLoading()).toBe(false);
    component.cargarEmpresas();
    expect(component.empresasError()).toBeNull();
    expect(component.empresas().map(item => item.id)).toEqual([7, 8]);
    expect(component.empresaId).toBe(8);
  });
});
