import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormBuilder } from '@angular/forms';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LoginComponent } from '../../features/login/login.component';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { AuthService } from './auth.service';
import { PermisosRuntimeService } from './permisos-runtime.service';
import { SessionActivityService } from './session-activity.service';
import { TenantContextService } from './tenant-context.service';

describe('QA login: una redirección por membresía verificada', () => {
  const base = environment.apiUrl;
  const url = (id: number) => base + '/permisos/mis-permisos/empresa/' + id;
  const respuesta = <T>(data: T) => ({ success: true, message: '', errors: [], data });
  const contexto = (empresaId: number) => respuesta({
    empresaId, usuarioId: 3, rolId: 4, rolNombre: 'Operador', esAdministrador: false
  });
  const tokenEmpresa = (id: number) => 'e30.'+btoa(JSON.stringify({empresaEntrada:String(id)}))+'.fixture';
  const tokenPlataforma = 'e30.'+btoa(JSON.stringify({sesionPlataforma:'true'}))+'.fixture';
  const permisos = (keys: string[]) => respuesta({ permisos: keys, esAdministrador: false });
  const navegar = vi.fn(async () => true);
  let http: HttpTestingController;
  let tenant: TenantContextService;
  let auth: AuthService;
  let runtime: PermisosRuntimeService;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'fixture-login');
    localStorage.setItem('solqaryn_expira_en', new Date(Date.now() + 3600000).toISOString());
    localStorage.setItem('solqaryn_empresa_solicitada_id', '7');
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        FormBuilder,
        { provide: Router, useValue: { navigateByUrl: navegar } },
        { provide: EmpresaIdentidadService, useValue: { usarPlataforma: vi.fn() } },
        { provide: SessionActivityService, useValue: {
          iniciar: vi.fn(), limpiarMensajePendiente: vi.fn(), tomarMensajePendiente: () => null,
          cerrarPor401: vi.fn()
        } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    tenant = TestBed.inject(TenantContextService);
    auth = TestBed.inject(AuthService);
    runtime = TestBed.inject(PermisosRuntimeService);
  });
  afterEach(() => { http.verify(); sessionStorage.clear(); localStorage.clear(); vi.restoreAllMocks(); });
  function verificar(id = 7): void {
    tenant.seleccionarEmpresa(id).subscribe();
    http.expectOne(base + '/tenant-context/' + id).flush(contexto(id));
  }
  function componente(): LoginComponent {
    return TestBed.runInInjectionContext(() => new LoginComponent());
  }

  it('P5 canjea la entrada de empresa y nunca usa la preferencia anterior', () => {
    window.history.replaceState({},'', '/login?acceso=empresa');
    sessionStorage.setItem('solqaryn_entrada_empresa_pendiente','prueba_sintetica');
    try {
      const login = componente();
      const ticket = http.expectOne('/entrada-empresa');
      expect(ticket.request.body).toEqual({canjear:true,prueba:'prueba_sintetica'});
      expect(sessionStorage.getItem('solqaryn_entrada_empresa_pendiente')).toBeNull();
      const token = 'e30.' + btoa(JSON.stringify({empresaEntrada:'9'})) + '.fixture';
      ticket.flush(respuesta({token,nombreUsuario:'empleado',nombreCompleto:'QA',rol:'Operador',empresaEntradaId:9,expiraEn:new Date(Date.now()+3600000).toISOString()}));
      http.expectNone(base+'/tenant-context/7');
      http.expectOne(base+'/tenant-context/9').flush(contexto(9));
      http.expectOne(url(9)).flush(permisos(['Dashboard:Ver']));
      expect(tenant.empresaIdVerificada()).toBe(9);expect(navegar).toHaveBeenCalledWith('/dashboard',{replaceUrl:true});
      const rechazado=vi.fn();tenant.seleccionarEmpresa(7).subscribe({error:rechazado});expect(rechazado).toHaveBeenCalled();http.expectNone(base+'/tenant-context/7');
      expect(login.loading()).toBe(false);
    } finally {window.history.replaceState({},'','/');}
  });

  it('P5 comparte un único canje concurrente y no reutiliza la prueba eliminada', () => {
    sessionStorage.setItem('solqaryn_entrada_empresa_pendiente','prueba_sintetica');
    const resultados:number[]=[];
    auth.loginDesdeEmpresa().subscribe(r=>resultados.push(r.data.empresaEntradaId!));
    auth.loginDesdeEmpresa().subscribe(r=>resultados.push(r.data.empresaEntradaId!));
    const ticket=http.expectOne('/entrada-empresa');
    expect(sessionStorage.getItem('solqaryn_entrada_empresa_pendiente')).toBeNull();
    const token='e30.'+btoa(JSON.stringify({empresaEntrada:'9'}))+'.fixture';
    ticket.flush(respuesta({token,nombreUsuario:'empleado',nombreCompleto:'QA',rol:'Operador',empresaEntradaId:9,expiraEn:new Date(Date.now()+3600000).toISOString()}));
    expect(resultados).toEqual([9,9]);
    const rechazado=vi.fn();auth.loginDesdeEmpresa().subscribe({error:rechazado});
    expect(rechazado).toHaveBeenCalled();http.expectNone('/entrada-empresa');
  });

  it('la confirmación automática del contexto no duplica Dashboard:Ver', () => {
    auth.logout();
    const login = componente();
    login.form.setValue({ nombreUsuario: 'operador-qa', password: 'fixture-only' });
    login.submit();
    const solicitud=http.expectOne(base + '/auth/login');
    expect(solicitud.request.body).toEqual({nombreUsuario:'operador-qa',password:'fixture-only',accesoDirecto:true});
    solicitud.flush(respuesta({
      token: tokenEmpresa(7), empresaEntradaId:7, nombreUsuario: 'operador-qa', nombreCompleto: 'QA',
      rol: 'Operador', expiraEn: new Date(Date.now() + 3600000).toISOString()
    }));
    const verificacion = http.expectOne(base + '/tenant-context/7');
    tenant.seleccionarEmpresa(7).subscribe(() => login.tenantConfirmado());
    verificacion.flush(contexto(7));
    login.tenantConfirmado();
    const consulta = http.expectOne(url(7));
    expect(navegar).not.toHaveBeenCalled();
    consulta.flush(permisos(['Dashboard:Ver']));
    login.tenantConfirmado();
    http.expectNone(url(7));
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('/dashboard', { replaceUrl: true });
    expect(runtime.puede('Dashboard', 'Ver')).toBe(true);
    expect(runtime.puede('Colores', 'Ver')).toBe(false);
    expect(login.loading()).toBe(false);
  });

  it('una respuesta de login inválida libera el formulario y permite reintentar', () => {
    auth.logout();
    const login = componente();
    login.form.setValue({ nombreUsuario: 'operador-qa', password: 'fixture-only' });
    login.submit();
    http.expectOne(base + '/auth/login').flush({ success: true, data: null, message: '', errors: [] });
    expect(login.loading()).toBe(false);
    expect(login.errorMessage()).toBeTruthy();
    expect(auth.isAuthenticated()).toBe(false);
    http.expectNone(base + '/tenant-context/7');
    expect(navegar).not.toHaveBeenCalled();

    login.submit();
    http.expectOne(base + '/auth/login').flush(respuesta({
      token: tokenEmpresa(7), empresaEntradaId:7, nombreUsuario: 'operador-qa', nombreCompleto: 'QA',
      rol: 'Operador', expiraEn: new Date(Date.now() + 3600000).toISOString()
    }));
    http.expectOne(base + '/tenant-context/7').flush(contexto(7));
    http.expectOne(url(7)).flush(permisos(['Dashboard:Ver']));
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(login.errorMessage()).toBeNull();
    expect(login.loading()).toBe(false);
  });

  it('una respuesta obsoleta tras logout no deja el formulario ocupado', () => {
    auth.logout();
    const login = componente();
    login.form.setValue({ nombreUsuario: 'operador-qa', password: 'fixture-only' });
    login.submit();
    const anterior = http.expectOne(base + '/auth/login');
    auth.logout();
    anterior.flush(respuesta({
      token: 'fixture-old', nombreUsuario: 'operador-qa', nombreCompleto: 'QA',
      rol: 'Operador', expiraEn: new Date(Date.now() + 3600000).toISOString()
    }));
    expect(login.loading()).toBe(false);
    expect(auth.isAuthenticated()).toBe(false);
    http.expectNone(base + '/tenant-context/7');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('un contexto previamente verificado conserva el acceso y no duplica consultas', () => {
    verificar();
    const login = componente();
    login.tenantConfirmado();
    login.tenantConfirmado();
    http.expectOne(url(7)).flush(permisos(['Dashboard:Ver']));
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('/dashboard', { replaceUrl: true });
  });

  it('la plataforma entra sin empresa aunque exista una preferencia anterior', async () => {
    auth.logout();
    const login=componente();
    login.form.setValue({nombreUsuario:'global-qa',password:'fixture-only'});login.submit();
    http.expectOne(base+'/auth/login').flush(respuesta({token:tokenPlataforma, nombreUsuario:'global-qa', nombreCompleto:'QA',rol:'Plataforma',sesionPlataforma:true,expiraEn:new Date(Date.now()+3600000).toISOString()}));
    await Promise.resolve();
    expect(auth.sesionPlataforma()).toBe(true);expect(tenant.empresaSolicitadaId()).toBeNull();
    expect(navegar).toHaveBeenCalledOnce();expect(navegar).toHaveBeenCalledWith('/plataforma',{replaceUrl:true});
    http.expectNone(base+'/tenant-context/7');
    const rechazo=vi.fn();tenant.seleccionarEmpresa(7).subscribe({error:rechazo});expect(rechazo).toHaveBeenCalled();
  });

  it('un acceso ambiguo no conserva ni solicita empresa', () => {
    auth.logout();const login=componente();login.form.setValue({nombreUsuario:'multi-qa',password:'fixture-only'});login.submit();
    http.expectOne(base+'/auth/login').flush({message:'Ingresa desde la dirección de tu empresa.'},{status:403,statusText:'Forbidden'});
    expect(auth.isAuthenticated()).toBe(false);expect(tenant.empresaSolicitadaId()).toBeNull();expect(navegar).not.toHaveBeenCalled();
    expect(login.errorMessage()).toBeTruthy();expect(login.loading()).toBe(false);
  });

  it('la respuesta de una empresa sustituida no navega ni concede permisos', () => {
    verificar();
    const login = componente();
    const anterior = http.expectOne(url(7));
    verificar(8);
    login.tenantConfirmado();
    const actual = http.expectOne(url(8));
    anterior.flush(permisos(['Dashboard:Ver', 'Colores:Ver']));
    expect(navegar).not.toHaveBeenCalled();
    expect(runtime.puede('Colores', 'Ver')).toBe(false);
    actual.flush(permisos(['Productos:Ver']));
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('/productos', { replaceUrl: true });
    expect(runtime.puede('Colores', 'Ver')).toBe(false);
  });

  it('la expiración durante la consulta revoca contexto y permisos sin navegar', () => {
    verificar();
    const login = componente();
    const pendiente = http.expectOne(url(7));
    const cierre = TestBed.inject(SessionActivityService).cerrarPor401;
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(auth.expiraEn()!) + 1);
    pendiente.flush(permisos(['Dashboard:Ver']));
    expect(navegar).not.toHaveBeenCalled();
    expect(tenant.contextoVerificado()).toBeNull();
    expect(runtime.puede('Dashboard', 'Ver')).toBe(false);
    expect(runtime.esAdministrador()).toBe(false);
    expect(cierre).toHaveBeenCalledTimes(1);
    expect(login.loading()).toBe(false);
  });

  it('un rechazo de permisos mantiene la salida segura', () => {
    verificar();
    componente();
    http.expectOne(url(7)).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('/perfil', { replaceUrl: true });
    expect(runtime.puede('Dashboard', 'Ver')).toBe(false);
    expect(runtime.puede('Colores', 'Ver')).toBe(false);
  });
});
