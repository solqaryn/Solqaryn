import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsuariosComponent } from './usuarios.component';
import { UsuarioService, UsuarioEmpresa } from '../../services/usuario.service';
import { RolService } from '../../services/rol.service';
import { EmpresaService, EmpresaResumen } from '../../services/empresa.service';
import { MatSelectChange } from '@angular/material/select';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { AuthService } from '../../core/auth/auth.service';
import { Usuario } from '../../core/models/usuario.model';
import { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Rol } from '../../core/models/rol.model';

const ctx = signal<TenantContextoVerificado | null>(null);
const read = signal(true);
const edit = signal(true);
const admin = signal(true);
const empresa = (empresaId: number): TenantContextoVerificado =>
  ({empresaId, usuarioId: 7, rolId: 2, rolNombre: 'Operador', esAdministrador: false});
const row = (id: number): Usuario => ({id, nombreUsuario: 'fixture.'+id, nombreCompleto: 'Cuenta QA '+id,
  rol: 'Operador', activo: true, bloqueado: false, fechaCreacion: '2026-12-11T00:00:00Z'});
const page = (items: Usuario[], totalCount = items.length, pageNumber = 1): ApiResponse<PagedResult<Usuario>> =>
  ({success: true, message: '', errors: [], data: {items, totalCount, page: pageNumber, pageSize: 100,
    totalPages: Math.ceil(totalCount / 100)}});

describe('Usuarios: listado autorizado, paginacion y recuperacion', () => {
  let c: UsuariosComponent;
  const api = {getPaged: vi.fn(), getAll: vi.fn(), updateEstado: vi.fn(), create: vi.fn(),
    getEmpresas: vi.fn(), asignarEmpresa: vi.fn(), cambiarRolEmpresa: vi.fn(), cambiarEstadoEmpresa: vi.fn(),
    bloquear: vi.fn(), desbloquear: vi.fn(), eliminar: vi.fn()};
  const roles = {getAll: vi.fn()};
  const empresas = {getAll: vi.fn()};
  const permisos = {esAdministrador: admin, puede: (modulo: string, accion: string) =>
    (modulo === 'Usuarios' && (accion === 'Ver' ? read() : edit())) ||
    (['Roles','Configuracion'].includes(modulo) && accion === 'Ver' && read())};
  const auth = {isAuthenticated: () => true};
  const snack = {open: vi.fn()};
  const dialog = {open: vi.fn()};
  const alertas = {confirmar: vi.fn(), solicitarTexto: vi.fn()};
  const rol: Rol = {id:2,nombre:'Operador',esSistema:false,esAdministrador:false,activo:true,
    cantidadUsuarios:1,cantidadPermisos:2,fechaCreacion:'2026-12-12T00:00:00Z'};
  const otroRol: Rol = {...rol,id:3,nombre:'Lector'};
  const propia: EmpresaResumen = {id:1,nombre:'Empresa QA A',activa:true,fechaCreacion:'2026-12-12T00:00:00Z',fechaActualizacion:'2026-12-12T00:00:00Z'};
  const ajena: EmpresaResumen = {...propia,id:2,nombre:'Empresa QA B'};
  const membresia: UsuarioEmpresa = {id:91,usuarioId:8,empresaId:1,rolId:2,activa:false};
  const respuestaMembresia = <T>(data:T): ApiResponse<T> => ({success:true,data,message:'',errors:[]});
  const creado = {...row(9),nombreUsuario:'fixture.new',nombreCompleto:'Cuenta Nueva',rolId:2};
  const respuestaAlta = (data: Usuario = creado): ApiResponse<Usuario> =>
    ({success:true,message:'',errors:[],data});
  beforeEach(() => {
    vi.resetAllMocks();
    ctx.set(empresa(1)); read.set(true); edit.set(true); admin.set(true);
    api.getPaged.mockReturnValue(of(page([row(7),row(8)])));
    roles.getAll.mockReturnValue(of({success:true,data:[rol,otroRol]}));
    empresas.getAll.mockReturnValue(of(respuestaMembresia([propia,ajena])));
    alertas.confirmar.mockResolvedValue(true);
    alertas.solicitarTexto.mockResolvedValue('Validacion QA');
    TestBed.configureTestingModule({providers: [
      {provide: UsuarioService,useValue:api},{provide: RolService,useValue:roles},
      {provide: EmpresaService,useValue:empresas},{provide: PermisosRuntimeService,useValue:permisos},
      {provide: TenantContextService,useValue:{contextoVerificado:ctx}},
      {provide: AuthService,useValue:auth},{provide: MatSnackBar,useValue:snack},
      {provide: MatDialog,useValue:dialog},{provide: AppAlertService,useValue:alertas}
    ]});
    c = TestBed.runInInjectionContext(() => new UsuariosComponent(
      api as unknown as UsuarioService, roles as unknown as RolService, empresas as unknown as EmpresaService,
      permisos as unknown as PermisosRuntimeService, auth as unknown as AuthService, snack as unknown as MatSnackBar));
    c.ngOnInit();
  });
  it('conserva un resultado vacio real sin consultar el listado general', () => {
    api.getPaged.mockReturnValueOnce(of(page([])));
    c.cargar();
    expect(c.usuarios()).toEqual([]);
    expect(c.datosVigentes()).toBe(true);
    expect(c.errorListado()).toBeNull();
    expect(api.getAll).not.toHaveBeenCalled();
  });
  it('distingue error, envoltura fallida y respuesta vacia de una lista vacia valida', () => {
    api.getPaged.mockReturnValueOnce(throwError(() => ({status:403})));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
    expect(c.datosVigentes()).toBe(false);
    api.getPaged.mockReturnValueOnce(of({...page([]),success:false}));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
    api.getPaged.mockReturnValueOnce(EMPTY);
    c.cargar();
    expect(c.loading()).toBe(false);
    expect(c.errorListado()).toBeTruthy();
    expect(api.getAll).not.toHaveBeenCalled();
    c.cargar();
    expect(c.usuarios()).toHaveLength(2);
    expect(c.errorListado()).toBeNull();
  });
  it('rechaza paginas incompatibles y filas duplicadas', () => {
    api.getPaged.mockReturnValueOnce(of(page([row(8),row(8)])));
    c.cargar();
    expect(c.usuarios()).toEqual([]);
    expect(c.errorListado()).toBeTruthy();
    api.getPaged.mockReturnValueOnce(of(page([row(8)],1,2)));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
  });
  it('permite recorrer mas de cien registros sin truncar el total', () => {
    api.getPaged.mockReturnValueOnce(of(page(Array.from({length:100},(_,i)=>row(i+1)),101)));
    c.cargar();
    expect(c.total()).toBe(101);
    expect(c.paginas()).toBe(2);
    api.getPaged.mockReturnValueOnce(of(page([row(101)],101,2)));
    c.cambiarPagina(1);
    expect(c.pagina()).toBe(2);
    expect(c.usuarios()).toEqual([row(101)]);
    expect(api.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:2,pageSize:100}));
  });
  it('ignora una respuesta anterior que llega despues de una consulta nueva', () => {
    const late = new Subject<ApiResponse<PagedResult<Usuario>>>();
    api.getPaged.mockReturnValueOnce(late);
    c.cargar();
    api.getPaged.mockReturnValueOnce(of(page([row(42)])));
    c.cargar();
    late.next(page([row(99)]));late.complete();
    expect(c.usuarios()).toEqual([row(42)]);
  });
  it('revoca visibilidad ante cambio de empresa y denegacion de permiso', () => {
    const late = new Subject<ApiResponse<PagedResult<Usuario>>>();
    api.getPaged.mockReturnValueOnce(late);
    c.cargar();
    ctx.set(empresa(2));
    late.next(page([row(99)]));late.complete();
    expect(c.usuarios()).toEqual([]);
    c.cargar();
    read.set(false);
    expect(c.usuarios()).toEqual([]);
    const previous = api.getPaged.mock.calls.length;
    c.cargar();
    expect(api.getPaged).toHaveBeenCalledTimes(previous);
  });

  it('limpia el filtro y restablece la primera pagina', () => {
    c.pagina.set(2);
    c.estadoFiltro.set('bloqueados');
    c.buscador.setValue('fixture', {emitEvent:false});
    c.limpiarFiltros();
    expect(c.pagina()).toBe(1);
    expect(c.buscador.value).toBe('');
    expect(c.estadoFiltro()).toBe('todos');
    expect(c.usuarios()).toHaveLength(2);
    expect(api.getPaged).toHaveBeenLastCalledWith(expect.objectContaining({page:1,search:undefined}));
  });
  it('rechaza una pagina truncada incluso cuando contiene algunas filas', () => {
    api.getPaged.mockReturnValueOnce(of(page([row(8)], 2)));
    c.cargar();
    expect(c.errorListado()).toBeTruthy();
    expect(c.usuarios()).toEqual([]);
    expect(c.total()).toBe(0);
  });
  it('recupera una pagina desaparecida sin aceptar filas incompatibles', () => {
    api.getPaged.mockReturnValueOnce(of(page(Array.from({length:100},(_,i)=>row(i+1)),101)));
    c.cargar();
    api.getPaged.mockReturnValueOnce(of(page([],1,2)));
    api.getPaged.mockReturnValueOnce(of(page([row(7)],1,1)));
    c.cambiarPagina(1);
    expect(c.pagina()).toBe(1);
    expect(c.usuarios()).toEqual([row(7)]);
    expect(c.errorListado()).toBeNull();
  });
  it('limpiar filtros invalida la consulta diferida sin duplicarla', () => {
    vi.useFakeTimers();
    try {
      c.buscador.setValue('otra consulta');
      const anteriores = api.getPaged.mock.calls.length;
      c.limpiarFiltros();
      expect(api.getPaged).toHaveBeenCalledTimes(anteriores+1);
      vi.advanceTimersByTime(400);
      expect(api.getPaged).toHaveBeenCalledTimes(anteriores+1);
      expect(c.usuarios()).toHaveLength(2);
    } finally { vi.useRealTimers(); }
  });
  it('mantiene lectura pero oculta operaciones cuando faltan permisos efectivos', () => {
    edit.set(false);
    expect(c.usuarios()).toHaveLength(2);
    expect(c.puedeCrear()).toBe(false);
    expect(c.puedeEditar()).toBe(false);
    expect(c.puedeCambiarEstado(row(8))).toBe(false);
    expect(c.puedeBloquearUsuario(row(8))).toBe(false);
    expect(c.puedeGestionarEmpresas()).toBe(false);
    expect(c.puedeEliminar()).toBe(false);
  });
  it('permite controles delegados sin depender de la etiqueta de administrador', () => {
    admin.set(false);
    expect(c.puedeCrear()).toBe(true);
    expect(c.puedeEditar()).toBe(true);
    expect(c.puedeGestionarEmpresas()).toBe(true);
    edit.set(false);
    expect(c.puedeCrear()).toBe(false);
    expect(c.puedeEditar()).toBe(false);
    expect(c.puedeGestionarEmpresas()).toBe(false);
  });
  it('identifica la propia cuenta por id y revoca controles al retirar permisos', () => {
    expect(c.esUsuarioActual({...row(7),nombreUsuario:'renombrado'})).toBe(true);
    expect(c.puedeCambiarEstado(row(7))).toBe(false);
    expect(c.puedeCambiarEstado(row(8))).toBe(true);
    edit.set(false);
    expect(c.puedeCambiarEstado(row(8))).toBe(false);
    expect(c.puedeEditar()).toBe(false);
  });

  async function abrirAlta() {
    const cerrado = new Subject<boolean>();
    const ref = {afterClosed: () => cerrado.asObservable(), close: vi.fn()};
    dialog.open.mockReturnValueOnce(ref);
    Object.defineProperty(c, 'crearUsuarioModal', {value: {}, configurable: true});
    await c.abrirCreacion();
    c.form.setValue({nombreUsuario:'fixture.new',nombreCompleto:'Cuenta  Nueva',
      password:'Aa1234567!',rolId:2});
    return {ref,cerrado};
  }

  it('confirma el alta solo con la identidad, rol y estado esperados', async () => {
    const {ref} = await abrirAlta();
    api.create.mockReturnValueOnce(of(respuestaAlta()));
    await c.crear();
    expect(api.create).toHaveBeenCalledWith({nombreUsuario:'fixture.new',nombreCompleto:'Cuenta Nueva',
      password:'Aa1234567!',rol:'Vendedor',rolId:2});
    expect(ref.close).toHaveBeenCalledWith(true);
    expect(c.creacionIncierta()).toBe(false);
    expect(c.saving()).toBe(false);
  });

  it.each([
    {...respuestaAlta(),success:false},
    respuestaAlta({...creado,rolId:3}),
    respuestaAlta({...creado,id:0}),
    respuestaAlta({...creado,activo:false})
  ])('no confirma un alta con respuesta incompatible', async respuesta => {
    const {ref} = await abrirAlta();
    api.create.mockReturnValueOnce(of(respuesta));
    const antes = api.getPaged.mock.calls.length;
    await c.crear();
    expect(ref.close).not.toHaveBeenCalled();
    expect(c.errorMessage()).toBeTruthy();
    expect(c.creacionIncierta()).toBe(true);
    expect(c.form.controls.password.value).toBe('');
    expect(api.getPaged).toHaveBeenCalledTimes(antes+1);
    await c.crear();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('reconcilia una respuesta vacia sin reenviar el alta', async () => {
    const {ref} = await abrirAlta();
    api.create.mockReturnValueOnce(EMPTY);
    await c.crear();
    expect(ref.close).not.toHaveBeenCalled();
    expect(c.creacionIncierta()).toBe(true);
    expect(c.saving()).toBe(false);
    await c.crear();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('no envia el alta si se revoca el permiso efectivo durante confirmacion', async () => {
    await abrirAlta();
    let confirmar!: (valor: boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => confirmar = r));
    const pendiente = c.crear();
    edit.set(false);
    confirmar(true);
    await pendiente;
    expect(api.create).not.toHaveBeenCalled();
    expect(c.saving()).toBe(false);
  });

  it('descarta una respuesta de un modal de alta cerrado', async () => {
    const anterior = await abrirAlta();
    const tarde = new Subject<ApiResponse<Usuario>>();
    api.create.mockReturnValueOnce(tarde);
    await c.crear();
    expect(c.saving()).toBe(true);
    anterior.cerrado.next(false);
    anterior.cerrado.complete();
    const nuevo = await abrirAlta();
    tarde.next(respuestaAlta());
    tarde.complete();
    expect(nuevo.ref.close).not.toHaveBeenCalled();
    expect(anterior.ref.close).not.toHaveBeenCalled();
    expect(c.form.controls.nombreUsuario.value).toBe('fixture.new');
    expect(c.creacionIncierta()).toBe(false);
  });


  async function abrirMembresia(m: UsuarioEmpresa = membresia) {
    const cerrado = new Subject<boolean>();
    const ref = {afterClosed: () => cerrado.asObservable(), close: vi.fn()};
    dialog.open.mockReturnValueOnce(ref);
    Object.defineProperty(c, 'gestionEmpresasModal', {value:{},configurable:true});
    api.getEmpresas.mockReturnValue(of(respuestaMembresia([m])));
    const objetivo = {...row(8),activo:m.activa};
    api.getPaged.mockReturnValue(of(page([row(7),objetivo])));
    c.cargar();
    await c.abrirGestionEmpresas(objetivo);
    return {ref,cerrado};
  }

  it('restaura solo la membresia inactiva de la empresa autorizada con rol vigente', async () => {
    await abrirMembresia();
    expect(c.empresasRestaurables()).toEqual([propia]);
    c.empresaForm.setValue({empresaId:1,rolId:3});
    const restaurada = {...membresia,rolId:3,activa:true};
    api.asignarEmpresa.mockReturnValueOnce(of(respuestaMembresia(restaurada)));
    api.getEmpresas.mockReturnValue(of(respuestaMembresia([restaurada])));
    await c.asignarEmpresa();
    expect(api.asignarEmpresa).toHaveBeenCalledWith(8,1,3);
    expect(c.membresias()).toEqual([restaurada]);
    expect(c.empresasRestaurables()).toEqual([]);
    expect(c.mensajeMembresias()).toBe('Membresía restaurada correctamente.');
  });

  it('no solicita una membresia ajena ni un rol ausente del catalogo', async () => {
    await abrirMembresia();
    expect(c.empresas()).toEqual([propia]);
    c.empresaForm.setValue({empresaId:2,rolId:3});
    await c.asignarEmpresa();
    c.empresaForm.setValue({empresaId:1,rolId:99});
    await c.asignarEmpresa();
    expect(api.asignarEmpresa).not.toHaveBeenCalled();
  });

  it('no restaura mediante alta una membresia que ya esta activa', async () => {
    await abrirMembresia({...membresia,activa:true});
    c.empresaForm.setValue({empresaId:1,rolId:3});
    await c.asignarEmpresa();
    expect(c.empresasRestaurables()).toEqual([]);
    expect(api.asignarEmpresa).not.toHaveBeenCalled();
  });

  it('no confirma un cambio de rol con una respuesta de otro usuario', async () => {
    await abrirMembresia();
    api.cambiarRolEmpresa.mockReturnValueOnce(of(respuestaMembresia({...membresia,usuarioId:99,rolId:3})));
    const evento = {value:3,source:{value:3}} as unknown as MatSelectChange;
    const antes = api.getEmpresas.mock.calls.length;
    await c.cambiarRolMembresia(membresia,evento);
    expect(api.cambiarRolEmpresa).toHaveBeenCalledWith(8,1,3);
    expect(c.mensajeMembresias()).toContain('No se pudo confirmar');
    expect(api.getEmpresas).toHaveBeenCalledTimes(antes+1);
    expect(c.membresias()).toEqual([membresia]);
  });

  it('reconsulta una mutacion de estado sin respuesta y no anuncia exito', async () => {
    await abrirMembresia();
    api.cambiarEstadoEmpresa.mockReturnValueOnce(EMPTY);
    const antes = api.getEmpresas.mock.calls.length;
    await c.toggleMembresia(membresia);
    expect(api.cambiarEstadoEmpresa).toHaveBeenCalledWith(8,1,true);
    expect(c.mensajeMembresias()).toContain('No se pudo confirmar');
    expect(api.getEmpresas).toHaveBeenCalledTimes(antes+1);
    expect(c.savingMembresia()).toBe(false);
  });

  it('no escribe si se revoca la autoridad de membresia durante la confirmacion', async () => {
    await abrirMembresia();
    let confirmar!: (valor:boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => confirmar=r));
    const pendiente = c.toggleMembresia(membresia);
    edit.set(false);
    confirmar(true);
    await pendiente;
    expect(api.cambiarEstadoEmpresa).not.toHaveBeenCalled();
    expect(c.savingMembresia()).toBe(false);
  });

  it('ignora la respuesta de una gestion cerrada sin modificar el nuevo dialogo', async () => {
    const anterior = await abrirMembresia();
    const tarde = new Subject<ApiResponse<UsuarioEmpresa>>();
    api.cambiarEstadoEmpresa.mockReturnValueOnce(tarde);
    await c.toggleMembresia(membresia);
    anterior.cerrado.next(false); anterior.cerrado.complete();
    const nuevo = await abrirMembresia();
    const antes = api.getEmpresas.mock.calls.length;
    tarde.next(respuestaMembresia({...membresia,activa:true})); tarde.complete();
    expect(nuevo.ref.close).not.toHaveBeenCalled();
    expect(c.membresias()).toEqual([membresia]);
    expect(c.mensajeMembresias()).toBeNull();
    expect(api.getEmpresas).toHaveBeenCalledTimes(antes);
  });


  const respuestaFila = (data: Usuario): ApiResponse<Usuario> =>
    ({success:true,data,message:'',errors:[]});
  const cambioEstado = () => ({checked:false,source:{checked:false}} as unknown as MatSlideToggleChange);

  it('reconsulta el estado de usuario cuando la respuesta no acredita el cambio', async () => {
    api.updateEstado.mockReturnValueOnce(of(respuestaFila(row(8))));
    const antes = api.getPaged.mock.calls.length;
    await c.toggleEstado(row(8),cambioEstado());
    expect(api.updateEstado).toHaveBeenCalledWith(8,false);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'), 'Cerrar', expect.anything());
    expect(api.getPaged).toHaveBeenCalledTimes(antes+1);
    expect(c.cambiandoEstado()).toBe(false);
  });

  it('reconsulta el estado confirmado sin aplicar cambios optimistas', async () => {
    const desactivado = {...row(8),activo:false};
    api.updateEstado.mockReturnValueOnce(of(respuestaFila(desactivado)));
    api.getPaged.mockReturnValueOnce(of(page([row(7),desactivado])));
    await c.toggleEstado(row(8),cambioEstado());
    expect(c.usuarios()).toEqual([row(7),desactivado]);
    expect(snack.open).not.toHaveBeenCalled();
    expect(c.cambiandoEstado()).toBe(false);
  });

  it('serializa las mutaciones de fila durante una respuesta de bloqueo pendiente', async () => {
    const tarde = new Subject<ApiResponse<Usuario>>();
    api.bloquear.mockReturnValueOnce(tarde);
    await c.bloquear(row(8));
    expect(c.cambiandoEstado()).toBe(true);
    await c.eliminar(row(8));
    await c.bloquear(row(8));
    expect(api.bloquear).toHaveBeenCalledTimes(1);
    expect(api.eliminar).not.toHaveBeenCalled();
    tarde.next(respuestaFila({...row(8),bloqueado:true}));
    tarde.complete();
    expect(c.cambiandoEstado()).toBe(false);
    expect(snack.open).not.toHaveBeenCalled();
  });

  it('rechaza un motivo de bloqueo fuera del contrato sin enviar la mutacion', async () => {
    alertas.solicitarTexto.mockResolvedValueOnce('a'.repeat(301));
    await c.bloquear(row(8));
    expect(api.bloquear).not.toHaveBeenCalled();
    expect(c.cambiandoEstado()).toBe(false);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('300 caracteres'), 'Cerrar', expect.anything());
  });

  it('no acepta como desbloqueo una respuesta de otra identidad', async () => {
    const bloqueado = {...row(8),bloqueado:true};
    api.getPaged.mockReturnValue(of(page([row(7),bloqueado])));
    c.cargar();
    api.desbloquear.mockReturnValueOnce(of(respuestaFila(row(9))));
    const antes = api.getPaged.mock.calls.length;
    await c.desbloquear(bloqueado);
    expect(api.desbloquear).toHaveBeenCalledWith(8);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'), 'Cerrar', expect.anything());
    expect(api.getPaged).toHaveBeenCalledTimes(antes+1);
  });

  it('reconsulta una eliminacion no confirmada sin retirar la fila de forma optimista', async () => {
    api.eliminar.mockReturnValueOnce(of({success:false,data:{},message:'',errors:[]}));
    const antes = api.getPaged.mock.calls.length;
    await c.eliminar(row(8));
    expect(api.eliminar).toHaveBeenCalledWith(8);
    expect(c.usuarios()).toContainEqual(row(8));
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'), 'Cerrar', expect.anything());
    expect(api.getPaged).toHaveBeenCalledTimes(antes+1);
  });

  it('no envia un cambio de estado cuando se revoca la autoridad durante la confirmacion', async () => {
    let confirmar!: (valor:boolean) => void;
    alertas.confirmar.mockReturnValueOnce(new Promise<boolean>(r => confirmar=r));
    const pendiente = c.toggleEstado(row(8),cambioEstado());
    edit.set(false);
    confirmar(true);
    await pendiente;
    expect(api.updateEstado).not.toHaveBeenCalled();
    expect(c.cambiandoEstado()).toBe(false);
  });


  it('abre directamente el alta y preserva el borrador al rechazar el descarte',async()=>{
    const {ref}=await abrirAlta();
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(alertas.confirmar).not.toHaveBeenCalled();
    alertas.confirmar.mockResolvedValueOnce(false);
    await c.cancelarCreacion();expect(ref.close).not.toHaveBeenCalled();
    expect(c.form.controls.nombreUsuario.value).toBe('fixture.new');
    expect(api.create).not.toHaveBeenCalled();
    await c.cancelarCreacion();expect(ref.close).toHaveBeenCalledTimes(1);
    expect(api.create).not.toHaveBeenCalled();
  });
  it('abre la gestión de membresías sin confirmación y no muta datos',async()=>{
    await abrirMembresia();
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(api.getEmpresas).toHaveBeenCalledTimes(1);
    expect(alertas.confirmar).not.toHaveBeenCalled();
    expect(api.asignarEmpresa).not.toHaveBeenCalled();
    expect(api.cambiarRolEmpresa).not.toHaveBeenCalled();
  });
  it('no abre ni consulta membresías sin autorización vigente',async()=>{
    Object.defineProperty(c,'gestionEmpresasModal',{value:{},configurable:true});
    const objetivo=c.usuarios().find(u=>u.id===8)!;
    read.set(false);edit.set(false);admin.set(false);
    await c.abrirGestionEmpresas(objetivo);
    expect(dialog.open).not.toHaveBeenCalled();expect(api.getEmpresas).not.toHaveBeenCalled();
  });

  it('restaura al botón original de alta tras cerrar el borrador sin guardarlo',async()=>{
    const origen=document.createElement('button'),otro=document.createElement('button');
    document.body.append(origen,otro);origen.focus();
    try {
      const {ref,cerrado}=await abrirAlta();
      otro.focus();
      await c.cancelarCreacion();
      expect(ref.close).toHaveBeenCalledTimes(1);
      cerrado.next(false);cerrado.complete();
      await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      expect(document.activeElement).toBe(origen);expect(api.create).not.toHaveBeenCalled();
    } finally {origen.remove();otro.remove();}
  });
});
