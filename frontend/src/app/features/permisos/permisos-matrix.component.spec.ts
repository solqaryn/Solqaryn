import { of, EMPTY, Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { PermisoCatalogo, PermisoMatrizItem } from '../../core/models/permiso.model';
import { Rol } from '../../core/models/rol.model';
import { PermisoService } from '../../services/permiso.service';
import { RolService } from '../../services/rol.service';
import { PermisosMatrixComponent } from './permisos-matrix.component';

const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
const admin: Rol = { id: 1, nombre: 'Administrador', esSistema: true, esAdministrador: true, activo: true, cantidadUsuarios: 1, cantidadPermisos: 1, fechaCreacion: '' };
const vendedor: Rol = { ...admin, id: 2, nombre: 'Vendedor', esSistema: false, esAdministrador: false, cantidadUsuarios: 0 };
const permiso: PermisoCatalogo = { id: 1, codigo: 'Productos.Ver', nombre: 'Ver productos', modulo: 'Productos', accion: 'Ver', esSistema: true, activo: true, cantidadRolesAsignados: 1, fechaCreacion: '' };

describe('Catálogo y matriz de permisos', () => {
  function preparar(roles: Rol[], puedeVer = true) {
    const primera = new Subject<ApiResponse<PermisoMatrizItem[]>>();
    const segunda = new Subject<ApiResponse<PermisoMatrizItem[]>>();
    const contexto = signal<TenantContextoVerificado | null>({empresaId:1,usuarioId:7,rolId:1,rolNombre:'Administrador',esAdministrador:true});
    const administrar = signal(true);
    const getCatalogo = vi.fn(() => of(ok([permiso])));
    const getMatriz = vi.fn((_id: number) => _id === 2 ? primera.asObservable() : segunda.asObservable());
    const getAll = vi.fn(() => of(ok(roles)));
    const updateMatriz = vi.fn((_id: number, _items: PermisoMatrizItem[]) => of(ok([] as PermisoMatrizItem[])) as import('rxjs').Observable<ApiResponse<PermisoMatrizItem[]>>);
    const snack = {open:vi.fn()};
    const alertas = {confirmar:vi.fn().mockResolvedValue(true)};
    const permisos = {puede: (modulo:string,accion:string) => modulo === 'Permisos' && accion === 'Ver' ? puedeVer :
      modulo === 'Permisos' && accion === 'Administrar' ? administrar() : true};
    TestBed.configureTestingModule({providers:[{provide:TenantContextService,useValue:{contextoVerificado:contexto}}, {provide:AppAlertService,useValue:alertas}]});
    const componente = TestBed.runInInjectionContext(() => new PermisosMatrixComponent(
      { getCatalogo, getMatriz, updateMatriz } as unknown as PermisoService,
      { getAll } as unknown as RolService,
      snack as unknown as MatSnackBar,
      permisos as unknown as PermisosRuntimeService
    ));
    return { componente, primera, segunda, getCatalogo, getMatriz, getAll, updateMatriz, contexto, administrar, snack, alertas };
  }

  it('consulta el catálogo incluso si solamente existe el administrador protegido', async () => {
    const { componente, getCatalogo, getMatriz, updateMatriz } = preparar([admin]);
    componente.ngOnInit();
    expect(getCatalogo).toHaveBeenCalledOnce();
    expect(componente.catalogo()).toEqual([permiso]);
    expect(componente.roles()).toEqual([]);
    expect(getMatriz).not.toHaveBeenCalled();
    await componente.guardar();
    expect(updateMatriz).not.toHaveBeenCalled();
    componente.filtroCatalogo.set('PRODUCTOS');
    expect(componente.catalogoFiltrado()).toHaveLength(1);
  });

  it('no consulta el catálogo si falta Permisos.Ver', async () => {
    const { componente, getCatalogo } = preparar([admin], false);
    componente.ngOnInit();
    expect(getCatalogo).not.toHaveBeenCalled();
    expect(componente.errorCatalogo()).toContain('autorización');
  });

  it('descarta respuestas del rol anterior y no guarda matrices durante carga', async () => {
    const { componente, primera, segunda, updateMatriz } = preparar([admin, vendedor, { ...vendedor, id: 3, nombre: 'Cajero' }]);
    componente.ngOnInit();
    componente.seleccionarRol(3);
    primera.next(ok([{ rol: 'Vendedor', modulo: 'Productos', accion: 'Ver', permitido: true }]));
    expect(componente.items()).toEqual([]);
    await componente.guardar();
    expect(updateMatriz).not.toHaveBeenCalled();
    segunda.next(ok([{ rol: 'Cajero', modulo: 'Productos', accion: 'Ver', permitido: false }]));
    expect(componente.items()[0].rol).toBe('Cajero');
    expect(componente.permiteGuardar()).toBe(true);
  });
  it('mantiene los roles de sistema en consulta sin emitir escrituras', async () => {
    const { componente, primera, updateMatriz } = preparar([admin, {...vendedor,esSistema:true}]);
    componente.ngOnInit();
    primera.next(ok([{rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true}]));
    expect(componente.items()).toHaveLength(1);
    expect(componente.permiteGuardar()).toBe(false);
    componente.toggle(componente.items()[0]); await componente.guardar();
    expect(updateMatriz).not.toHaveBeenCalled();
    expect(componente.items()[0].permitido).toBe(true);
  });

  it('rechaza una matriz de otro rol o con claves duplicadas y permite reintentar', async () => {
    const { componente, primera, getMatriz } = preparar([vendedor]);
    componente.ngOnInit();
    primera.next(ok([{rol:'Otro',modulo:'Productos',accion:'Ver',permitido:true}]));
    expect(componente.errorMatriz()).toBeTruthy();
    const i = {rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true};
    getMatriz.mockReturnValueOnce(of(ok([i,i]))); componente.reintentarMatriz();
    expect(componente.items()).toEqual([]);
    getMatriz.mockReturnValueOnce(of(ok([i]))); componente.reintentarMatriz();
    expect(componente.permiteGuardar()).toBe(true);
  });

  it('invalida las respuestas tardías al volver al mismo identificador', async () => {
    const { componente, primera, segunda, getMatriz } = preparar([vendedor,{...vendedor,id:3,nombre:'Cajero'}]);
    const nueva = new Subject<ApiResponse<PermisoMatrizItem[]>>();
    componente.ngOnInit(); componente.seleccionarRol(3);
    getMatriz.mockReturnValueOnce(nueva); componente.seleccionarRol(2);
    primera.next(ok([{rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true}]));
    segunda.next(ok([{rol:'Cajero',modulo:'Productos',accion:'Ver',permitido:true}]));
    expect(componente.items()).toEqual([]);
    nueva.next(ok([{rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:false}]));
    expect(componente.items()[0].permitido).toBe(false);
  });

  it('impide reemplazar grants cuando la matriz no coincide con el catálogo activo', async () => {
    const { componente, primera, updateMatriz } = preparar([vendedor]);
    componente.ngOnInit();
    primera.next(ok([{rol:'Vendedor',modulo:'Ventas',accion:'Ver',permitido:true}]));
    expect(componente.catalogoCoincidente()).toBe(false);
    await componente.guardar(); expect(updateMatriz).not.toHaveBeenCalled();
  });

  it('recupera catálogo y roles con respuesta vacía sin dejar la carga activa', async () => {
    const { componente, getCatalogo, getAll } = preparar([vendedor]);
    getCatalogo.mockReturnValueOnce(EMPTY);getAll.mockReturnValueOnce(EMPTY);
    componente.ngOnInit();
    expect(componente.loadingRoles()).toBe(false);expect(componente.loadingCatalogo()).toBe(false);
    expect(componente.errorRoles()).toBeTruthy();expect(componente.errorCatalogo()).toBeTruthy();
    componente.cargarCatalogo();componente.cargarRoles();
    expect(componente.catalogo()).toEqual([permiso]);expect(componente.roles()).toEqual([vendedor]);
  });

  it('no anuncia éxito por una respuesta incompleta y reconcilia con una consulta real', async () => {
    const { componente, primera, getMatriz, updateMatriz, snack } = preparar([vendedor]);
    const i = {rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true};
    componente.ngOnInit();primera.next(ok([i]));
    componente.toggle(componente.items()[0]);
    getMatriz.mockReturnValueOnce(of(ok([i])));
    updateMatriz.mockReturnValueOnce(of(ok([])));
    await componente.guardar();
    expect(updateMatriz).toHaveBeenCalledWith(2,[{...i,permitido:false}]);
    expect(componente.items()).toEqual([i]);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'), 'Cerrar', expect.anything());
    expect(snack.open).not.toHaveBeenCalledWith(expect.stringContaining('Matriz actualizada y confirmada'), 'Cerrar', expect.anything());
  });

  it('acredita éxito únicamente tras comparar la lectura persistida', async () => {
    const { componente, primera, getMatriz, updateMatriz, snack } = preparar([vendedor]);
    const i = {rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true};
    const persistida = new Subject<ApiResponse<PermisoMatrizItem[]>>();
    componente.ngOnInit();primera.next(ok([i]));
    componente.toggle(componente.items()[0]);
    const esperada = {...i,permitido:false};
    getMatriz.mockReturnValueOnce(persistida);
    updateMatriz.mockReturnValueOnce(of(ok([esperada])));
    await componente.guardar();
    expect(snack.open).not.toHaveBeenCalled();expect(componente.permiteGuardar()).toBe(false);
    persistida.next(ok([esperada]));
    expect(snack.open).toHaveBeenCalledWith('Matriz actualizada y confirmada mediante consulta.', 'Cerrar', expect.anything());
    expect(componente.items()).toEqual([esperada]);
  });

  it('descarta respuestas de escritura si cambia la empresa y bloquea nuevos envíos', async () => {
    const { componente, primera, updateMatriz, getMatriz, contexto, snack } = preparar([vendedor]);
    const i = {rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true};
    const anterior = new Subject<ApiResponse<PermisoMatrizItem[]>>();
    componente.ngOnInit();primera.next(ok([i]));
    componente.toggle(componente.items()[0]);
    updateMatriz.mockReturnValueOnce(anterior);await componente.guardar();
    contexto.set({...contexto()!,empresaId:2});
    expect(componente.contextoAutorizado()).toBe(false);
    anterior.next(ok([i]));anterior.complete();await componente.guardar();
    expect(updateMatriz).toHaveBeenCalledTimes(1);
    expect(getMatriz).toHaveBeenCalledTimes(1);expect(snack.open).not.toHaveBeenCalled();
  });

  it('revoca el envío al perder la autorización de administración', async () => {
    const { componente, primera, updateMatriz, administrar } = preparar([vendedor]);
    componente.ngOnInit();
    primera.next(ok([{rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true}]));
    administrar.set(false);await componente.guardar();
    expect(componente.permiteGuardar()).toBe(false);expect(updateMatriz).not.toHaveBeenCalled();
  });

  it('conserva la matriz local y no escribe al cancelar la confirmación', async () => {
    const { componente, primera, updateMatriz, alertas } = preparar([vendedor]);
    const i = {rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true};
    componente.ngOnInit();primera.next(ok([i]));componente.toggle(componente.items()[0]);
    alertas.confirmar.mockResolvedValueOnce(false);
    await componente.guardar();
    expect(alertas.confirmar).toHaveBeenCalledWith(expect.objectContaining({titulo:'Confirmar asignación de permisos'}));
    expect(updateMatriz).not.toHaveBeenCalled();
    expect(componente.items()).toEqual([{...i,permitido:false}]);
    expect(componente.saving()).toBe(false);
  });

  it('serializa confirmaciones y no envía si se revoca la autoridad mientras el diálogo está abierto', async () => {
    const { componente, primera, updateMatriz, alertas, administrar } = preparar([vendedor]);
    componente.ngOnInit();primera.next(ok([{rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true}]));
    componente.toggle(componente.items()[0]);
    let resolver!: (valor:boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => resolver=r));
    const pendiente=componente.guardar();await componente.guardar();
    expect(alertas.confirmar).toHaveBeenCalledTimes(1);
    administrar.set(false);resolver(true);await pendiente;
    expect(updateMatriz).not.toHaveBeenCalled();
    expect(componente.saving()).toBe(false);
  });

  it('no confirma un reemplazo para una empresa distinta tras abrir el diálogo', async () => {
    const { componente, primera, updateMatriz, alertas, contexto } = preparar([vendedor]);
    componente.ngOnInit();primera.next(ok([{rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true}]));
    componente.toggle(componente.items()[0]);
    let resolver!: (valor:boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => resolver=r));
    const pendiente=componente.guardar();
    contexto.set({...contexto()!,empresaId:2});resolver(true);await pendiente;
    expect(updateMatriz).not.toHaveBeenCalled();
    expect(componente.contextoAutorizado()).toBe(false);
  });

  it('invalida un borrador alterado después de solicitar confirmación', async () => {
    const { componente, primera, updateMatriz, alertas } = preparar([vendedor]);
    const i = {rol:'Vendedor',modulo:'Productos',accion:'Ver',permitido:true};
    componente.ngOnInit();primera.next(ok([i]));componente.toggle(componente.items()[0]);
    let resolver!: (valor:boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => resolver=r));
    const pendiente=componente.guardar();
    componente.items.set([{...i,permitido:true}]);resolver(true);await pendiente;
    expect(updateMatriz).not.toHaveBeenCalled();
    expect(componente.saving()).toBe(false);
  });

});
