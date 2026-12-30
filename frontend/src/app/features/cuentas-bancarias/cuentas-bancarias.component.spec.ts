import {FormatoRegionalService} from "../../shared/localizacion/formato-regional.service";
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ActivatedRoute } from '@angular/router';
import { of, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, type Mocked, vi } from 'vitest';
import { signal } from '@angular/core';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import {
  CuentaBancaria,
  EstadoCuentaBancaria
} from '../../core/models/cuenta-bancaria';
import { CuentaBancariaPage } from '../../core/models/cuenta-bancaria-page';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { CuentaBancariaService } from '../../core/services/cuenta-bancaria.service';
import { CuentasBancariasComponent } from './cuentas-bancarias.component';

type CuentaServiceMock = Mocked<
  Pick<CuentaBancariaService, 'getMonedaBase' | 'getMonedasOperativas' | 'getAll' | 'getActivas' | 'cotizarTransferenciaFx' | 'registrarTransferencia' | 'create' | 'update' | 'activar' | 'desactivar'>
>;
type PermisosMock = Mocked<Pick<PermisosRuntimeService, 'puede'>>;

interface NavigationSnapshot {
  search: string;
  estadoFilter: EstadoCuentaBancaria | null;
}

function createNavigationStateMock() {
  return {
    restore: vi.fn(
      (_scope: string, _route: ActivatedRoute, _defaults: NavigationSnapshot): NavigationSnapshot => ({
        search: '',
        estadoFilter: null
      })
    ),
    persist: vi.fn(
      (
        _scope: string,
        _route: ActivatedRoute,
        _state: NavigationSnapshot,
        _defaults: NavigationSnapshot
      ): void => undefined
    ),
    clear: vi.fn((_scope: string): void => undefined)
  };
}

describe('CuentasBancariasComponent', () => {
  let component: CuentasBancariasComponent;
  const contexto = signal<TenantContextoVerificado | null>(null);
  let fixture: ComponentFixture<CuentasBancariasComponent>;
  const confirmar = vi.fn(async () => true);
  let cuentaService: CuentaServiceMock;
  let permisos: PermisosMock;
  let navigationState: ReturnType<typeof createNavigationStateMock>;

  const cuentasPage: CuentaBancariaPage<CuentaBancaria> = {
    items: [
      {
        id: 1,
        bancoId: 1,
        nombre: 'Cuenta HNL',
        numeroCuenta: '123',
        moneda: 'HNL',
        saldoInicial: 100,
        estado: EstadoCuentaBancaria.Activa
      },
      {
        id: 2,
        bancoId: 1,
        nombre: 'Cuenta USD',
        numeroCuenta: '456',
        moneda: 'USD',
        saldoInicial: 200,
        estado: EstadoCuentaBancaria.Inactiva
      }
    ],
    page: 1,
    pageSize: 50,
    totalCount: 2,
    totalPages: 1
  };

  beforeEach(async () => {
    confirmar.mockReset(); confirmar.mockResolvedValue(true);
    contexto.set({ usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'QA', esAdministrador: false });
    cuentaService = {
      getMonedaBase: vi.fn().mockReturnValue(of({codigo:"HNL",decimales:2,simbolo:"L",legado:true})),
      getMonedasOperativas: vi.fn().mockReturnValue(of([])),
      getActivas:vi.fn(),cotizarTransferenciaFx:vi.fn(),registrarTransferencia:vi.fn(),
      getAll: vi.fn<CuentaBancariaService['getAll']>().mockReturnValue(of(cuentasPage)),
      create: vi.fn<CuentaBancariaService['create']>(),
      update: vi.fn<CuentaBancariaService['update']>(),
      activar: vi.fn<CuentaBancariaService['activar']>(),
      desactivar: vi.fn<CuentaBancariaService['desactivar']>()
    };

    permisos = {
      puede: vi.fn<PermisosRuntimeService['puede']>().mockImplementation((_modulo, accion) => accion === 'Ver')
    };

    navigationState = createNavigationStateMock();

    await TestBed.configureTestingModule({
      imports: [CuentasBancariasComponent, NoopAnimationsModule],
      providers: [
        { provide: CuentaBancariaService, useValue: cuentaService },
        { provide: AppAlertService, useValue: { confirmar } },
        { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
        { provide: PermisosRuntimeService, useValue: permisos },
        { provide: ListNavigationStateService, useValue: navigationState },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } }
        }
      ]
    }).compileComponents();

    TestBed.inject(FormatoRegionalService).activar("empresa:1","es-HN","America/Tegucigalpa","HNL",2);
    fixture = TestBed.createComponent(CuentasBancariasComponent);
    component = fixture.componentInstance;
  });

  it('FX transferencia: exige cotización dirigida y bloquea cuando cambia el importe',async()=>{
    sessionStorage.removeItem('solqaryn.transferencia.v1:1:1');permisos.puede.mockReturnValue(true);
    cuentaService.getMonedaBase.mockReturnValue(of({codigo:'HNL',decimales:2,simbolo:'L',legado:false}));
    cuentaService.getActivas.mockReturnValue(of(cuentasPage.items.map((c,i)=>({...c,estado:EstadoCuentaBancaria.Activa,monedaEspecificacionId:i+1}))));
    await component.abrirTransfer();expect(component.transferAbierta()).toBe(true);
    component.transfer={origen:1,destino:2,monto:100,referencia:'QA'};
    expect(component.puedeConfirmarTransfer()).toBe(false);
    cuentaService.cotizarTransferenciaFx.mockReturnValue(of({tasaId:7,revision:3,origenEspecificacionId:1,codigoOrigen:'HNL',destinoEspecificacionId:2,codigoDestino:'USD',importeOrigen:'100',importeDestino:'4',importeBase:'100',tasa:'0.04',fuenteId:1,venceUtc:new Date(Date.now()+60000).toISOString()}));
    component.cotizarTransfer();expect(cuentaService.cotizarTransferenciaFx).toHaveBeenCalledWith(1,2,'100');
    expect(component.puedeConfirmarTransfer()).toBe(true);
    component.transfer.monto=101;component.cambiarTransfer();
    await component.confirmarTransfer();expect(cuentaService.registrarTransferencia).not.toHaveBeenCalled();
  });
  it('representa estado binario con interruptores deshabilitados sin permiso', () => {
    fixture.detectChanges();
    const switches=Array.from(fixture.nativeElement.querySelectorAll('mat-slide-toggle button[role="switch"]')) as HTMLButtonElement[];
    expect(switches).toHaveLength(2);
    expect(switches.map(x=>x.getAttribute('aria-checked'))).toEqual(['true','false']);
    expect(switches.every(x=>x.disabled)).toBe(true);
    expect(cuentaService.activar).not.toHaveBeenCalled();expect(cuentaService.desactivar).not.toHaveBeenCalled();
  });

  it('crea el componente y carga la lista paginada con contrato canónico', () => {
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(cuentaService.getAll).toHaveBeenCalledWith({
      page: 1,
      pageSize: 50,
      searchTerm: undefined,
      estado: undefined
    });
    expect(component.cuentas()).toEqual(cuentasPage.items);
    expect(component.loading()).toBe(false);
  });

  it('inicializa RBAC usando permisos Finanzas exactos', () => {
    permisos.puede.mockImplementation(
      (_modulo: string, accion: string) => accion === 'Ver' || accion === 'Crear' || accion === 'Activar'
    );

    fixture.detectChanges();

    expect(permisos.puede).toHaveBeenCalledWith('Finanzas', 'Crear');
    expect(component.puedeCrear()).toBe(true);
    expect(component.puedeActivar()).toBe(true);
    expect(component.puedeDesactivar()).toBe(false);
  });

  it('restaura y persiste filtros de navegación al cargar', () => {
    navigationState.restore.mockReturnValue({
      search: 'usd',
      estadoFilter: EstadoCuentaBancaria.Activa
    });

    fixture.detectChanges();

    expect(cuentaService.getAll).toHaveBeenCalledWith({
      page: 1,
      pageSize: 50,
      searchTerm: 'usd',
      estado: EstadoCuentaBancaria.Activa
    });
    expect(navigationState.persist).toHaveBeenCalled();
  });

  it('limpia filtros y vuelve a cargar la lista', () => {
    fixture.detectChanges();
    cuentaService.getAll.mockClear();

    component.search = 'algo';
    component.estadoFilter = EstadoCuentaBancaria.Inactiva;
    component.limpiarFiltros();

    expect(navigationState.clear).toHaveBeenCalledWith('cuentas-bancarias');
    expect(component.search).toBe('');
    expect(component.estadoFilter).toBeNull();
    expect(cuentaService.getAll).toHaveBeenCalledWith({
      page: 1,
      pageSize: 50,
      searchTerm: undefined,
      estado: undefined
    });
  });

  it('no crea una cuenta y marca los controles como tocados cuando el formulario es inválido', async () => {
    fixture.detectChanges();

    component.formulario.controls.nombre.setValue('');
    await component.guardarCuenta();

    expect(component.formulario.touched).toBe(true);
    expect(cuentaService.create).not.toHaveBeenCalled();
  });

  it('no permite envíos duplicados mientras la creación está pendiente', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Crear');
    fixture.detectChanges();
    await component.alternarFormulario();
    cuentaService.getAll.mockClear();

    const dto = {
      bancoId: 1,
      nombre: 'Cuenta Lenta',
      numeroCuenta: '444',
      moneda: 'HNL',
      saldoInicial: 100
    };
    component.formulario.setValue(dto);

    const response$ = new Subject<any>();
    cuentaService.create.mockReturnValue(response$);

    await component.guardarCuenta();
    await component.guardarCuenta();

    expect(cuentaService.create).toHaveBeenCalledTimes(1);
    expect(component.submitting()).toBe(true);

    response$.next({ ...dto, id: 4, estado: EstadoCuentaBancaria.Activa });
    response$.complete();
  });

  it('restablece el estado submitting al completar la creación con éxito', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Crear');
    fixture.detectChanges();
    await component.alternarFormulario();

    const dto = {
      bancoId: 1,
      nombre: 'Nueva Cuenta',
      numeroCuenta: '999',
      moneda: 'HNL',
      saldoInicial: 500
    };
    component.formulario.setValue(dto);
    cuentaService.create.mockReturnValue(of({ ...dto, id: 3, estado: EstadoCuentaBancaria.Activa }));

    await component.guardarCuenta();

    expect(component.submitting()).toBe(false);
  });

  it('restablece el estado submitting cuando la creación falla', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Crear');
    fixture.detectChanges();
    await component.alternarFormulario();

    const dto = {
      bancoId: 1,
      nombre: 'Cuenta Error',
      numeroCuenta: '000',
      moneda: 'HNL',
      saldoInicial: 0
    };
    component.formulario.setValue(dto);

    const error$ = new Subject<any>();
    cuentaService.create.mockReturnValue(error$);

    await component.guardarCuenta();
    expect(component.submitting()).toBe(true);

    error$.error(new Error('Network Error'));

    expect(component.submitting()).toBe(false);
  });

  it('crea una cuenta válida, resetea el formulario y recarga', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Crear');
    fixture.detectChanges();
    await component.alternarFormulario();
    cuentaService.getAll.mockClear();

    const dto = {
      bancoId: 1,
      nombre: 'Nueva Cuenta',
      numeroCuenta: '999',
      moneda: 'HNL',
      saldoInicial: 500
    };

    component.formulario.setValue(dto);
    cuentaService.create.mockReturnValue(
      of({ ...dto, id: 3, estado: EstadoCuentaBancaria.Activa })
    );
    component.mostrarFormulario.set(true);

    await component.guardarCuenta();

    expect(cuentaService.create).toHaveBeenCalledWith(dto);
    expect(component.mostrarFormulario()).toBe(false);
    expect(component.formulario.getRawValue()).toEqual({
      bancoId: 0,
      nombre: '',
      numeroCuenta: '',
      moneda: 'HNL',
      saldoInicial: 0
    });
    expect(cuentaService.getAll).toHaveBeenCalledTimes(1);
  });

  it('no guarda directamente sin permiso de creación o con el editor cerrado', async () => {
    fixture.detectChanges();
    component.formulario.setValue({ bancoId: 1, nombre: 'Cuenta QA', numeroCuenta: '111', moneda: 'HNL', saldoInicial: 0 });
    component.mostrarFormulario.set(true);
    await component.guardarCuenta();
    expect(cuentaService.create).not.toHaveBeenCalled();
    permisos.puede.mockReturnValue(true);
    component.mostrarFormulario.set(false);
    await component.guardarCuenta();
    expect(cuentaService.create).not.toHaveBeenCalled();
  });

  it('una consulta anterior no reemplaza el resultado del filtro vigente', () => {
    fixture.detectChanges();
    const anterior = new Subject<CuentaBancariaPage<CuentaBancaria>>();
    const actual = new Subject<CuentaBancariaPage<CuentaBancaria>>();
    cuentaService.getAll.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    component.cargarCuentas();
    component.search = 'USD';
    component.cargarCuentas();
    anterior.next(cuentasPage);
    anterior.complete();
    expect(component.loading()).toBe(true);
    actual.next({ ...cuentasPage, items: [cuentasPage.items[1]], totalCount: 1 });
    actual.complete();
    expect(component.cuentas()).toEqual([cuentasPage.items[1]]);
    expect(component.loading()).toBe(false);
  });

  it('bloquea activar/desactivar cuando RBAC no lo permite', async () => {
    fixture.detectChanges();
    const cuenta = cuentasPage.items[0];

    await component.activar(cuenta);
    await component.desactivar(cuenta);

    expect(cuentaService.activar).not.toHaveBeenCalled();
    expect(cuentaService.desactivar).not.toHaveBeenCalled();
  });

  it('ejecuta activar y desactivar cuando RBAC lo permite y recarga', async () => {
    permisos.puede.mockReturnValue(true);
    fixture.detectChanges();
    cuentaService.getAll.mockClear();
    cuentaService.activar.mockReturnValue(of(undefined));
    cuentaService.desactivar.mockReturnValue(of(undefined));
    const cuenta = cuentasPage.items[0];

    await component.activar(cuentasPage.items[1]);
    await component.desactivar(cuenta);

    expect(cuentaService.activar).toHaveBeenCalledWith(cuentasPage.items[1].id);
    expect(cuentaService.desactivar).toHaveBeenCalledWith(cuenta.id);
    expect(cuentaService.getAll).toHaveBeenCalledTimes(2);
  });

  it('mantiene visible el estado de carga mientras getAll sigue pendiente', () => {
    const response$ = new Subject<CuentaBancariaPage<CuentaBancaria>>();
    cuentaService.getAll.mockReturnValue(response$);

    fixture.detectChanges();

    expect(component.loading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.loading-shade')).not.toBeNull();

    response$.next(cuentasPage);
    response$.complete();
    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.querySelector('.loading-shade')).toBeNull();
  });

  it('restablece loading cuando getAll termina con error', () => {
    const response$ = new Subject<CuentaBancariaPage<CuentaBancaria>>();
    cuentaService.getAll.mockReturnValue(response$);

    fixture.detectChanges();
    expect(component.loading()).toBe(true);

    response$.error(new Error('Network error'));
    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.querySelector('.loading-shade')).toBeNull();
  });

  it('muestra el estado vacío cuando la consulta no devuelve cuentas', () => {
    cuentaService.getAll.mockReturnValue(
      of({ items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0 })
    );

    fixture.detectChanges();

    expect(component.cuentas()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No se encontraron cuentas bancarias.');
  });

  it('abre el modo de edición y rellena el formulario si tiene permiso Editar', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Editar');
    fixture.detectChanges();
    const cuenta = cuentasPage.items[0];

    await component.editar(cuenta);

    expect(component.puedeEditar()).toBe(true);
    expect(component.cuentaEnEdicion()).toEqual(cuenta);
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.formulario.getRawValue()).toMatchObject({
      nombre: cuenta.nombre,
      numeroCuenta: cuenta.numeroCuenta,
      moneda: cuenta.moneda,
      saldoInicial: cuenta.saldoInicial,
      bancoId: cuenta.bancoId
    });
  });

  it('rechaza abrir el modo de edición si no tiene permiso Editar', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver');
    fixture.detectChanges();
    const cuenta = cuentasPage.items[0];

    await component.editar(cuenta);

    expect(component.cuentaEnEdicion()).toBeNull();
    expect(component.mostrarFormulario()).toBe(false);
  });

  it('actualiza una cuenta, resetea el formulario y cierra el modo de edición', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Editar');
    fixture.detectChanges();
    cuentaService.getAll.mockClear();
    const cuenta = cuentasPage.items[0];

    await component.editar(cuenta);

    const dto = { nombre: 'Nombre Editado' };
    component.formulario.patchValue(dto);
    cuentaService.update.mockReturnValue(of(undefined));

    await component.guardarCuenta();

    expect(cuentaService.update).toHaveBeenCalledWith(cuenta.id, dto);
    expect(component.mostrarFormulario()).toBe(false);
    expect(component.cuentaEnEdicion()).toBeNull();
    expect(component.formulario.getRawValue()).toEqual({
      bancoId: 0,
      nombre: '',
      numeroCuenta: '',
      moneda: 'HNL',
      saldoInicial: 0
    });
    expect(cuentaService.getAll).toHaveBeenCalledTimes(1);
  });

  it('limpia el estado de edición al cerrar o resetear el formulario (ocultar formulario)', async () => {
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver' || accion === 'Editar');
    fixture.detectChanges();
    const cuenta = cuentasPage.items[0];

    await component.editar(cuenta);
    expect(component.cuentaEnEdicion()).toEqual(cuenta);

    component.mostrarFormulario.set(false);
    fixture.detectChanges();

    expect(component.cuentaEnEdicion()).toBeNull();
    expect(component.formulario.getRawValue()).toEqual({
      bancoId: 0,
      nombre: '',
      numeroCuenta: '',
      moneda: 'HNL',
      saldoInicial: 0
    });
  });

  it('pagina en servidor y reinicia la página al filtrar', () => {
    const items = Array.from({ length: 50 }, (_, index) => ({ ...cuentasPage.items[0], id: index + 1 }));
    cuentaService.getAll.mockReturnValueOnce(of({ ...cuentasPage, items, totalCount: 51, totalPages: 2 }));
    fixture.detectChanges();
    cuentaService.getAll.mockReturnValueOnce(of({ ...cuentasPage, items: [{ ...cuentasPage.items[0], id: 51 }], page: 2, totalCount: 51, totalPages: 2 }));
    component.cambiarPagina({ pageIndex: 1, pageSize: 50, length: 51 });
    expect(cuentaService.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 50 }));
    expect(component.cuentas().map(c => c.id)).toEqual([51]);
    component.aplicarFiltros();
    expect(cuentaService.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
  });

  it('rechaza páginas incoherentes y no muestra registros anteriores', () => {
    fixture.detectChanges();
    cuentaService.getAll.mockReturnValueOnce(of({ ...cuentasPage, page: 2 }));
    component.cargarCuentas();
    expect(component.cuentas()).toEqual([]);
    expect(component.errorMessage()).toContain('página solicitada');
    expect(component.loading()).toBe(false);
  });

  it('rechaza operaciones simultáneas y permisos revocados', async () => {
    permisos.puede.mockReturnValue(true);
    fixture.detectChanges();
    const respuesta = new Subject<void>();
    cuentaService.activar.mockReturnValue(respuesta);
    await component.activar(cuentasPage.items[1]);
    await component.activar(cuentasPage.items[1]);
    await component.desactivar(cuentasPage.items[0]);
    expect(cuentaService.activar).toHaveBeenCalledTimes(1);
    expect(cuentaService.desactivar).not.toHaveBeenCalled();
    respuesta.complete();
    permisos.puede.mockImplementation((_modulo, accion) => accion === 'Ver');
    await component.activar(cuentasPage.items[1]);
    expect(cuentaService.activar).toHaveBeenCalledTimes(1);
    expect(component.submitting()).toBe(false);
  });

  it('descarta una respuesta pendiente al cambiar el contexto empresarial', () => {
    fixture.detectChanges();
    const pendiente = new Subject<CuentaBancariaPage<CuentaBancaria>>();
    cuentaService.getAll.mockReturnValueOnce(pendiente);
    component.cargarCuentas();
    contexto.set({ usuarioId: 1, empresaId: 2, rolId: 1, rolNombre: 'QA', esAdministrador: false });
    pendiente.next(cuentasPage);
    fixture.detectChanges();
    expect(component.contextoVigente()).toBe(false);
    expect(component.cuentas()).toEqual([]);
    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Cuenta HNL');
  });

  it('recupera la primera página si la página solicitada dejó de existir', () => {
    const items = Array.from({ length: 50 }, (_, index) => ({ ...cuentasPage.items[0], id: index + 1 }));
    cuentaService.getAll.mockReturnValueOnce(of({ ...cuentasPage, items, totalCount: 51, totalPages: 2 }));
    fixture.detectChanges();
    cuentaService.getAll.mockReturnValueOnce(of({ ...cuentasPage, items: [], page: 2 }))
      .mockReturnValueOnce(of(cuentasPage));
    component.cambiarPagina({ pageIndex: 1, pageSize: 50, length: 51 });
    expect(cuentaService.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(component.page()).toBe(1);
    expect(component.cuentas()).toEqual(cuentasPage.items);
    expect(component.loading()).toBe(false);
  });

  it('carga la moneda de la empresa y rechaza un código alterado antes de enviar',async()=>{
    permisos.puede.mockReturnValue(true);fixture.detectChanges();
    cuentaService.getMonedaBase.mockReturnValue(of({codigo:'JPY',simbolo:'¥',decimales:0,legado:false}));
    cuentaService.getMonedasOperativas.mockReturnValue(of([{especificacionId:2,monedaId:2,codigo:'JPY',nombre:'JPY QA',decimales:0,revision:1,esBase:true}]));
    await component.alternarFormulario();
    expect(component.formulario.controls.moneda.value).toBe('JPY');
    component.formulario.patchValue({bancoId:1,nombre:'QA',numeroCuenta:'123',moneda:'USD',saldoInicial:0});
    await component.guardarCuenta();
    expect(cuentaService.create).not.toHaveBeenCalled();
  });

  it('AUD06 registra moneda secundaria con identidad y versión exactas, saldo cero',async()=>{
    permisos.puede.mockReturnValue(true);fixture.detectChanges();
    cuentaService.getMonedaBase.mockReturnValue(of({codigo:'HNL',simbolo:'L',decimales:2,legado:false}));
    cuentaService.getMonedasOperativas.mockReturnValue(of([
      {especificacionId:1,monedaId:1,codigo:'HNL',nombre:'HNL QA',decimales:2,revision:3,esBase:true},
      {especificacionId:4,monedaId:4,codigo:'USD',nombre:'USD QA',decimales:2,revision:7,esBase:false}
    ]));
    await component.alternarFormulario();expect(component.mostrarFormulario()).toBe(true);
    component.formulario.patchValue({bancoId:1,nombre:'Cuenta QA USD',numeroCuenta:'QA-USD',saldoInicial:100});
    component.seleccionarMonedaOperativa('USD');
    expect(component.formulario.controls.saldoInicial.value).toBe(0);
    expect(component.esSecundaria()).toBe(true);
    cuentaService.create.mockReturnValue(of({id:55,bancoId:1,nombre:'Cuenta QA USD',numeroCuenta:'QA-USD',moneda:'USD',saldoInicial:0,estado:EstadoCuentaBancaria.Activa,monedaEspecificacionId:4}));
    await component.guardarCuenta();
    expect(cuentaService.create).toHaveBeenCalledTimes(1);
    expect(cuentaService.create).toHaveBeenLastCalledWith({bancoId:1,nombre:'Cuenta QA USD',numeroCuenta:'QA-USD',moneda:'USD',saldoInicial:0,monedaEspecificacionId:4,monedaRevision:7});
  });

  it('AUD06 bloquea saldo secundario positivo y catálogo ambiguo, sin envío',async()=>{
    permisos.puede.mockReturnValue(true);fixture.detectChanges();
    cuentaService.getMonedaBase.mockReturnValue(of({codigo:'HNL',simbolo:'L',decimales:2,legado:false}));
    const base={especificacionId:1,monedaId:1,codigo:'HNL',nombre:'HNL QA',decimales:2,revision:3,esBase:true};
    const usd={especificacionId:4,monedaId:4,codigo:'USD',nombre:'USD QA',decimales:2,revision:7,esBase:false};
    cuentaService.getMonedasOperativas.mockReturnValueOnce(of([base,usd,{...usd,especificacionId:5}])).mockReturnValue(of([base,usd]));
    await component.alternarFormulario();expect(component.mostrarFormulario()).toBe(false);
    await component.alternarFormulario();expect(component.mostrarFormulario()).toBe(true);
    component.formulario.patchValue({bancoId:1,nombre:'QA',numeroCuenta:'QA-USD',moneda:'USD',saldoInicial:1});
    await component.guardarCuenta();expect(cuentaService.create).not.toHaveBeenCalled();
  });

  it('abre directamente y permite rechazar el descarte bancario sin enviar información', async () => {
    permisos.puede.mockReturnValue(true);fixture.detectChanges();
    await component.alternarFormulario();
    expect(component.mostrarFormulario()).toBe(true);expect(confirmar).not.toHaveBeenCalled();
    component.formulario.setValue({bancoId:1,nombre:'QA Banco',numeroCuenta:'0000',moneda:'HNL',saldoInicial:0});
    confirmar.mockResolvedValueOnce(false);await component.guardarCuenta();expect(cuentaService.create).not.toHaveBeenCalled();
    confirmar.mockResolvedValueOnce(false);await component.alternarFormulario();
    expect(component.formulario.controls.nombre.value).toBe('QA Banco');
    await component.alternarFormulario();expect(component.mostrarFormulario()).toBe(false);expect(cuentaService.create).not.toHaveBeenCalled();
    expect(JSON.stringify(confirmar.mock.calls)).not.toContain('0000');
  });

  it('deniega confirmación de edición tardía tras revocar permisos', async () => {
    permisos.puede.mockReturnValue(true);fixture.detectChanges();
    await component.editar(cuentasPage.items[0]);component.formulario.patchValue({nombre:'Cambio QA'});
    let aceptar!: (v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=component.guardarCuenta();permisos.puede.mockImplementation((_m,a)=>a==='Ver');aceptar(true);await pendiente;
    expect(cuentaService.update).not.toHaveBeenCalled();
    expect(component.submitting()).toBe(false);
  });
  it('rechaza cambios de estado sin escribir y verifica el contexto después de aceptar', async () => {
    permisos.puede.mockReturnValue(true);
    fixture.detectChanges();
    confirmar.mockResolvedValueOnce(false);
    await component.activar(cuentasPage.items[1]);
    expect(cuentaService.activar).not.toHaveBeenCalled();
    confirmar.mockResolvedValueOnce(false);
    await component.desactivar(cuentasPage.items[0]);
    expect(cuentaService.desactivar).not.toHaveBeenCalled();
    let aceptar!: (v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente = component.activar(cuentasPage.items[1]);
    expect(cuentaService.activar).not.toHaveBeenCalled();
    contexto.set({ usuarioId: 1, empresaId: 2, rolId: 1, rolNombre: 'QA', esAdministrador: false });
    aceptar(true);
    await pendiente;
    expect(cuentaService.activar).not.toHaveBeenCalled();
    expect(component.ocupado()).toBe(false);
  });
});
