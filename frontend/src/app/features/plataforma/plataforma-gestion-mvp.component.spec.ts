import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { signal } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PlataformaGestionMvpService, MembresiaEmpresaMvp, RolEmpresaMvp, UsuarioIdentidadMvp } from '../../core/auth/plataforma-gestion-mvp.service';
import { PlataformaSesionService } from '../../core/auth/plataforma-sesion.service';
import { PlataformaGestionMvpComponent } from './plataforma-gestion-mvp.component';
import { PlataformaComponent } from './plataforma.component';
import { DirectorioPlataforma, PlataformaEmpresasService } from '../../core/auth/plataforma-empresas.service';
import { plataformaGuard } from '../../core/guards/plataforma.guard';
import { routes } from '../../app.routes';

describe('P1-014.A — alta guiada empresarial', () => {
  const api = {
    altaControlada: vi.fn(() => of({ empresaId: 82, administradorUsuarioId: 7 })),
    crearBorradorEmpresa: vi.fn(() => of({ empresaId: 83, activa: false })),
    altaControladaConAdministradorNuevo: vi.fn(() => of({
      empresaId: 82, administradorUsuarioId: 7, operacionComercialHabilitada: false
    }))
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [PlataformaGestionMvpComponent, NoopAnimationsModule],
      providers: [
        { provide: PlataformaGestionMvpService, useValue: api },
        { provide: PlataformaSesionService, useValue: { limpiar: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
  });

  function vista(puedeCrear = false) {
    const fixture = TestBed.createComponent(PlataformaGestionMvpComponent);
    fixture.componentRef.setInput('directorio', { items: [], puedeCrear });
    fixture.detectChanges();
    return fixture;
  }

  it('P1014A no avanza con nombre inválido y no ejecuta altas', () => {
    const f = vista(true), c = f.componentInstance;
    c.avanzarAlta();
    c.empresaNueva.set('  A  ');
    c.avanzarAlta();
    expect(c.pasoAlta()).toBe(1);
    expect(c.nombreAltaValido()).toBe(false);
    expect(api.altaControlada).not.toHaveBeenCalled();
  });

  it('P1014A exige identidad verificada y conserva los datos al retroceder', () => {
    const f = vista(true), c = f.componentInstance;
    c.empresaNueva.set('Empresa A');
    c.avanzarAlta();
    c.avanzarAlta();
    expect(c.pasoAlta()).toBe(2);
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: false, bloqueado: true, pendienteAsignacion: false });
    expect(c.administradorAltaValido()).toBe(false);
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: false, bloqueado: false, pendienteAsignacion: true });
    c.avanzarAlta();
    f.detectChanges();
    expect(c.pasoAlta()).toBe(3);
    expect(f.nativeElement.textContent).toContain('Configuración inicial');
    c.retrocederAlta();
    c.retrocederAlta();
    expect(c.empresaNueva()).toBe('Empresa A');
  });

  it('P1014A no avanza con contraseña débil ni expone la contraseña en resumen', () => {
    const f = vista(true), c = f.componentInstance;
    c.empresaNueva.set('Empresa B');
    c.avanzarAlta();
    c.modoAlta.set('nuevo');
    c.adminEmpresaUsuarioNuevo.set('admin.b');
    c.adminEmpresaNombreNuevo.set('Administrador B');
    c.adminEmpresaClaveNueva.set('debil');
    c.avanzarAlta();
    expect(c.pasoAlta()).toBe(2);
    c.adminEmpresaClaveNueva.set('SecretaFuerte!42');
    c.avanzarAlta();
    f.detectChanges();
    expect(c.pasoAlta()).toBe(3);
    expect(f.nativeElement.querySelector('#admin-empresa-clave')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('SecretaFuerte!42');
  });

  it('P1014A bloquea confirmación sin flag de servidor, incluso con pasos válidos', () => {
    const f = vista(false), c = f.componentInstance;
    c.empresaNueva.set('Empresa C');
    c.avanzarAlta();
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    c.avanzarAlta();
    f.detectChanges();
    const button = Array.from((f.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(x => x.textContent?.includes('Confirmar alta empresarial'))!;
    expect(button.disabled).toBe(true);
    c.crearEmpresa();
    expect(api.altaControlada).not.toHaveBeenCalled();
  });

  it('P1014A confirma una sola petición original y reinicia el paso', () => {
    const f = vista(true), c = f.componentInstance;
    c.empresaNueva.set('Empresa D');
    c.avanzarAlta();
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    c.avanzarAlta();
    f.detectChanges();
    const button = Array.from((f.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(x => x.textContent?.includes('Confirmar alta empresarial'))!;
    expect(button.disabled).toBe(false);
    button.click();
    f.detectChanges();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    expect(api.altaControlada).toHaveBeenCalledWith('Empresa D', 7);
    expect(c.pasoAlta()).toBe(1);
    expect(c.empresaNueva()).toBe('');
  });

  it('P1014D revoca el alta guiada cuando el backend rechaza con HTTP 403', () => {
    api.altaControlada.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({
      status: 403, error: { message: 'Operacion no autorizada' }
    })));
    const f = vista(true), c = f.componentInstance;
    c.empresaNueva.set('Empresa Rechazada');
    c.avanzarAlta();
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    c.avanzarAlta();
    f.detectChanges();
    expect(c.pasoAlta()).toBe(3);
    c.crearEmpresa();
    f.detectChanges();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    expect(api.altaControlada).toHaveBeenCalledWith('Empresa Rechazada', 7);
    expect(api.altaControladaConAdministradorNuevo).not.toHaveBeenCalled();
    expect(c.revocada()).toBe(true);
    expect(c.empresaNueva()).toBe('');
    expect(c.buscado()).toBeNull();
    expect(c.ocupado()).toBe(false);
    c.crearEmpresa();
    c.crearBorrador();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    expect(api.crearBorradorEmpresa).not.toHaveBeenCalled();
  });

  it('P1014E flujo positivo crea empresa y administrador nuevo con una sola confirmación', () => {
    const f = vista(true), c = f.componentInstance;
    c.empresaNueva.set('Empresa Positiva');
    c.avanzarAlta();
    c.modoAlta.set('nuevo');
    c.adminEmpresaUsuarioNuevo.set('admin.positivo');
    c.adminEmpresaNombreNuevo.set('Administrador Positivo');
    c.adminEmpresaClaveNueva.set('ClaveSegura!2026');
    c.avanzarAlta();
    f.detectChanges();
    expect(c.pasoAlta()).toBe(3);

    const confirmar = Array.from((f.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(x => x.textContent?.includes('Confirmar alta empresarial'));
    expect(confirmar).toBeDefined();
    expect(confirmar!.disabled).toBe(false);
    confirmar!.click();
    f.detectChanges();

    expect(api.altaControladaConAdministradorNuevo).toHaveBeenCalledOnce();
    expect(api.altaControladaConAdministradorNuevo).toHaveBeenCalledWith('Empresa Positiva', {
      nombreUsuario: 'admin.positivo',
      nombreCompleto: 'Administrador Positivo',
      password: 'ClaveSegura!2026'
    });
    expect(api.altaControlada).not.toHaveBeenCalled();
    expect(c.pasoAlta()).toBe(1);
    expect(c.empresaNueva()).toBe('');
    expect(c.adminEmpresaClaveNueva()).toBe('');
    expect(c.buscado()?.nombreUsuario).toBe('admin.positivo');
    expect(c.exito()).toContain('creados de forma atómica');
    expect(c.directorioVigente()).toBeNull();
    c.empresaNueva.set('Otra empresa');
    c.crearBorrador();
    c.crearEmpresa();
    expect(api.altaControladaConAdministradorNuevo).toHaveBeenCalledOnce();
    expect(api.crearBorradorEmpresa).not.toHaveBeenCalled();
  });

  it('P1014B no anuncia éxito mientras la respuesta HTTP sigue pendiente y rechaza error tardío', () => {
    // El servidor solo puede responder OK después de confirmar su transacción.
    // Esta prueba de cliente NO pretende simular ni certificar un COMMIT MySQL.
    const respuesta = new Subject<{ empresaId: number; administradorUsuarioId: number }>();
    api.altaControlada.mockReturnValueOnce(respuesta.asObservable());
    const f = vista(true), c = f.componentInstance;
    const refrescos = vi.fn();
    const suscripcion = c.actualizarDirectorio.subscribe(refrescos);
    c.empresaNueva.set('Empresa Commit Pendiente');
    c.avanzarAlta();
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    c.avanzarAlta();
    expect(c.pasoAlta()).toBe(3);
    c.crearEmpresa();
    f.detectChanges();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    expect(c.ocupado()).toBe(true);
    expect(c.exito()).toBeNull();
    expect(c.pasoAlta()).toBe(3);
    expect(refrescos).not.toHaveBeenCalled();

    // Un error 500 no permite concluir que hubo rollback; se exige un readback nuevo.
    respuesta.error(new HttpErrorResponse({ status: 500, error: { message: 'Transacción no confirmada' } }));
    f.detectChanges();
    expect(c.ocupado()).toBe(false);
    expect(c.exito()).toBeNull();
    expect(c.error()).toBeTruthy();
    expect(c.pasoAlta()).toBe(1);
    expect(c.empresaNueva()).toBe('Empresa Commit Pendiente');
    expect(c.buscado()).toBeNull();
    expect(c.directorioVigente()).toBeNull();
    expect(refrescos).toHaveBeenCalledOnce();
    c.crearEmpresa();
    c.crearBorrador();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    expect(api.crearBorradorEmpresa).not.toHaveBeenCalled();
    suscripcion.unsubscribe();
  });

  it('C02-03.M04.01 bloquea otro borrador tras una respuesta ambigua hasta un directorio nuevo', () => {
    const respuesta = new Subject<{ empresaId: number; activa: boolean }>();
    api.crearBorradorEmpresa.mockReturnValueOnce(respuesta.asObservable());
    const f = vista(false), c = f.componentInstance;
    const anterior = c.directorio()!;
    const refrescos = vi.fn();
    c.actualizarDirectorio.subscribe(refrescos);
    c.empresaNueva.set('Borrador pendiente');
    c.crearBorrador();
    respuesta.error(new HttpErrorResponse({ status: 0 }));
    f.detectChanges();
    expect(c.directorioVigente()).toBeNull();
    expect(c.exito()).toBeNull();
    expect(c.error()).toContain('no se pudo confirmar');
    expect(refrescos).toHaveBeenCalledOnce();
    const boton = Array.from((f.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(x => x.textContent?.includes('Guardar borrador inactivo'))!;
    expect(boton.disabled).toBe(true);
    c.crearBorrador();
    expect(api.crearBorradorEmpresa).toHaveBeenCalledOnce();
    f.componentRef.setInput('directorio', { ...anterior });
    f.detectChanges();
    expect(boton.disabled).toBe(false);
    // No hay reenvío automático tras la lectura.
    expect(api.crearBorradorEmpresa).toHaveBeenCalledOnce();
  });

  it('C02-03.M04.01 exige lectura nueva también después de crear un borrador confirmado', () => {
    const f = vista(false), c = f.componentInstance;
    const anterior = c.directorio()!;
    const refrescos = vi.fn();
    c.actualizarDirectorio.subscribe(refrescos);
    c.empresaNueva.set('Primer borrador');
    c.crearBorrador();
    expect(c.exito()).toContain('Borrador empresarial inactivo creado');
    expect(c.directorioVigente()).toBeNull();
    expect(refrescos).toHaveBeenCalledOnce();
    c.empresaNueva.set('Segundo borrador');
    c.crearBorrador();
    expect(api.crearBorradorEmpresa).toHaveBeenCalledExactlyOnceWith('Primer borrador');
    f.componentRef.setInput('directorio', { ...anterior });
    f.detectChanges();
    expect(api.crearBorradorEmpresa).toHaveBeenCalledOnce();
    c.crearBorrador();
    expect(api.crearBorradorEmpresa.mock.calls).toEqual([['Primer borrador'], ['Segundo borrador']]);
  });

  it('P1014B emite éxito solo después de respuesta confirmada, exactamente una vez', () => {
    const respuesta = new Subject<{ empresaId: number; administradorUsuarioId: number }>();
    api.altaControlada.mockReturnValueOnce(respuesta.asObservable());
    const f = vista(true), c = f.componentInstance;
    const refrescos = vi.fn();
    const suscripcion = c.actualizarDirectorio.subscribe(refrescos);
    c.empresaNueva.set('Empresa Commit Confirmado');
    c.avanzarAlta();
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    c.avanzarAlta();
    c.crearEmpresa();
    expect(c.exito()).toBeNull();
    expect(refrescos).not.toHaveBeenCalled();
    respuesta.next({ empresaId: 91, administradorUsuarioId: 7 });
    respuesta.complete();
    f.detectChanges();
    expect(c.ocupado()).toBe(false);
    expect(c.exito()).toContain('Empresa creada con administrador existente. ID: 91');
    expect(c.pasoAlta()).toBe(1);
    expect(refrescos).toHaveBeenCalledOnce();
    expect(c.directorioVigente()).toBeNull();
    c.empresaNueva.set('Segunda empresa');
    c.crearEmpresa();
    c.crearBorrador();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    expect(api.crearBorradorEmpresa).not.toHaveBeenCalled();
    f.componentRef.setInput('directorio', { items: [], puedeCrear: false });
    f.detectChanges();
    c.crearEmpresa();
    expect(api.altaControlada).toHaveBeenCalledOnce();
    f.componentRef.setInput('directorio', { items: [], puedeCrear: true });
    f.detectChanges();
    c.crearEmpresa();
    expect(api.altaControlada).toHaveBeenCalledTimes(2);
    suscripcion.unsubscribe();
  });

});

describe('C00-02.M04.01 - ruta y pantalla contractual privada', () => {
  const ruta = routes.find((item) => item.path === 'plataforma/flujo-v5');

  it('mantiene la comprobacion global server-side y el componente lazy existente', async () => {
    expect(ruta?.canActivate).toEqual([plataformaGuard]);
    expect(ruta?.data?.['modulo']).toBeUndefined();
    const componente = await (ruta?.loadComponent as () => Promise<unknown>)();
    expect(componente).toBe(PlataformaComponent);
  });

  it('solo ofrece lectura y no solicita directorio ni privilegios del tenant', async () => {
    const listar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PlataformaComponent, NoopAnimationsModule],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'plataforma/flujo-v5' } } } },
        { provide: PlataformaSesionService, useValue: { sesion: signal({
          nombreUsuario: 'plataforma-test', rolNombre: 'Super Admin', ambito: 'Plataforma', esAdministrador: true
        }), obtener: vi.fn() } },
        { provide: PlataformaEmpresasService, useValue: { listar } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlataformaComponent);
    fixture.detectChanges();
    const texto = String(fixture.nativeElement.textContent);
    expect(texto).toContain('De la solicitud a la evidencia DEV');
    expect(texto).toContain('Sin operaciones');
    expect(texto).toContain('No consulta PLAN_MAESTRO');
    expect(texto).not.toContain('Directorio global de empresas');
    expect(listar).not.toHaveBeenCalled();
  });
});

describe('C00-03.M04.01 - estado vacio honesto de cobertura', () => {
  it('no consulta directorio ni inventa evidencia para la cadena requisito a prueba', async () => {
    const listar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PlataformaComponent, NoopAnimationsModule],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'plataforma/cobertura-v5' } } } },
        { provide: PlataformaSesionService, useValue: { sesion: signal({
          nombreUsuario: 'plataforma-test', rolNombre: 'Super Admin', ambito: 'Plataforma', esAdministrador: true
        }), obtener: vi.fn() } },
        { provide: PlataformaEmpresasService, useValue: { listar } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlataformaComponent);
    fixture.detectChanges();
    const texto = String(fixture.nativeElement.textContent);
    expect(texto).toContain('Cadena de trazabilidad');
    expect(texto).toContain('Sin datos de cobertura verificados');
    expect(texto).toContain('Sin escritura');
    expect(texto).not.toContain('Directorio global de empresas');
    expect(listar).not.toHaveBeenCalled();
  });
});


describe('C00-02.M04.02 - estados reales de autoridad en superficie V5', () => {
  const autorizada = {
    nombreUsuario: 'plataforma-test', rolNombre: 'Super Admin',
    ambito: 'Plataforma' as const, esAdministrador: true as const
  };

  async function montar(autenticado: boolean, respuesta?: Subject<typeof autorizada>) {
    const sesion = signal<typeof autorizada | null>(autenticado ? autorizada : null);
    const listar = vi.fn();
    const obtener = vi.fn(() => (respuesta ?? new Subject<typeof autorizada>()).asObservable());
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PlataformaComponent, NoopAnimationsModule],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'plataforma/flujo-v5' } } } },
        { provide: PlataformaSesionService, useValue: { sesion, obtener } },
        { provide: PlataformaEmpresasService, useValue: { listar } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlataformaComponent);
    fixture.detectChanges();
    return { fixture, sesion, listar, obtener };
  }

  it('distingue sesion verificada y falta de fuente institucional, sin atribuir LISTO', async () => {
    const { fixture, listar } = await montar(true);
    const texto = String(fixture.nativeElement.textContent);
    expect(texto).toContain('Sesión de plataforma verificada para consulta de solo lectura');
    expect(texto).toContain('Sin resultados institucionales conectados');
    expect(texto).not.toContain('Directorio global de empresas');
    expect(listar).not.toHaveBeenCalled();
  });

  it('deniega la vista sin permisos globales, sin consultar empresas', async () => {
    const { fixture, listar } = await montar(false);
    expect(String(fixture.nativeElement.textContent)).toContain('Permisos de plataforma no confirmados');
    expect(String(fixture.nativeElement.textContent)).not.toContain('De la solicitud a la evidencia DEV');
    expect(listar).not.toHaveBeenCalled();
  });

  it('muestra carga durante revalidacion y error seguro al recibir denegacion', async () => {
    const respuesta = new Subject<typeof autorizada>();
    const { fixture, obtener } = await montar(true, respuesta);
    fixture.componentInstance.revalidar();
    fixture.detectChanges();
    expect(obtener).toHaveBeenCalledOnce();
    expect(String(fixture.nativeElement.textContent)).toContain('Verificando permiso de plataforma');
    respuesta.error({ status: 403, error: { message: 'NO_EXHIBIR_DETALLE_PRIVADO' } });
    fixture.detectChanges();
    const texto = String(fixture.nativeElement.textContent);
    expect(texto).toContain('No se pudo verificar la sesión');
    expect(texto).not.toContain('NO_EXHIBIR_DETALLE_PRIVADO');
    expect(fixture.componentInstance.validando()).toBe(false);
  });

  it('anuncia exito solo al confirmar revalidacion, sin guardar claims locales', async () => {
    const respuesta = new Subject<typeof autorizada>();
    const { fixture, sesion } = await montar(false, respuesta);
    fixture.componentInstance.revalidar();
    fixture.detectChanges();
    expect(String(fixture.nativeElement.textContent)).toContain('Verificando permiso de plataforma');
    sesion.set(autorizada);
    respuesta.next(autorizada);
    respuesta.complete();
    fixture.detectChanges();
    expect(String(fixture.nativeElement.textContent)).toContain('Sesión de plataforma verificada');
    expect(fixture.componentInstance.validando()).toBe(false);
  });
});

describe('C00-02.M04.04 — navegacion, mensajes y accion unica de revalidacion V5', () => {
  const credencial = {
    nombreUsuario: 'revisor-v5', rolNombre: 'Super Admin',
    ambito: 'Plataforma' as const, esAdministrador: true as const
  };

  async function montar(obtener = vi.fn(() => of(credencial))) {
    const listar = vi.fn();
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PlataformaComponent, NoopAnimationsModule],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'plataforma/flujo-v5' } } } },
        { provide: PlataformaSesionService, useValue: { sesion: signal(credencial), obtener } },
        { provide: PlataformaEmpresasService, useValue: { listar } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlataformaComponent);
    fixture.detectChanges();
    return { fixture, obtener, listar };
  }

  it('muestra navegacion explicita y no introduce formularios ni escrituras comerciales', async () => {
    const { fixture, listar } = await montar();
    const ruta = routes.find(r => r.path === 'plataforma/flujo-v5');
    expect(ruta?.canActivate).toEqual([plataformaGuard]);
    const enlaces = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(enlaces.some(a => a.textContent?.includes('Administración'))).toBe(true);
    expect(enlaces.some(a => a.textContent?.includes('Acceder a una empresa'))).toBe(true);
    expect(fixture.nativeElement.querySelector('form, input, textarea, select')).toBeNull();
    expect(listar).not.toHaveBeenCalled();
  });

  it('serializa dos acciones repetidas mientras la validacion sigue en curso', async () => {
    const respuesta = new Subject<typeof credencial>();
    const obtener = vi.fn(() => respuesta.asObservable());
    const { fixture } = await montar(obtener);
    fixture.componentInstance.revalidar();
    fixture.componentInstance.revalidar();
    fixture.detectChanges();
    expect(obtener).toHaveBeenCalledOnce();
    const boton = (Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[])
      .find(b => b.textContent?.includes('Revalidar sesión'));
    expect(boton?.disabled).toBe(true);
    respuesta.next(credencial);
    respuesta.complete();
    fixture.detectChanges();
    expect(boton?.disabled).toBe(false);
    expect(obtener).toHaveBeenCalledOnce();
  });

  it('permite un reintento deliberado tras 403 sin mostrar el detalle interno', async () => {
    const primero = new Subject<typeof credencial>();
    const segundo = new Subject<typeof credencial>();
    const obtener = vi.fn().mockReturnValueOnce(primero.asObservable())
      .mockReturnValueOnce(segundo.asObservable());
    const { fixture } = await montar(obtener);
    fixture.componentInstance.revalidar();
    primero.error({ status: 403, error: { message: 'TOKEN_PRIVADO_NO_RENDERIZAR' } });
    fixture.detectChanges();
    const texto = String(fixture.nativeElement.textContent);
    expect(texto).toContain('No se pudo verificar la sesión');
    expect(texto).not.toContain('TOKEN_PRIVADO_NO_RENDERIZAR');
    expect(fixture.componentInstance.validando()).toBe(false);
    fixture.componentInstance.revalidar();
    expect(obtener).toHaveBeenCalledTimes(2);
    segundo.next(credencial);
    segundo.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.validando()).toBe(false);
  });
});


describe('C02-03.M04.01 — contexto de empresa en superficie operativa real', () => {
  const rol = (id: number): RolEmpresaMvp => ({ id, nombre: 'Rol ' + id, esAdministrador: false, empresaId: id });

  async function montar() {
    const a = new Subject<RolEmpresaMvp[]>(), b = new Subject<RolEmpresaMvp[]>();
    const estado = new Subject<unknown>();
    const identidad = new Subject<UsuarioIdentidadMvp | null>();
    const api = {
      roles: vi.fn((id: number) => id === 1 ? a.asObservable() : b.asObservable()),
      miembros: vi.fn((_id: number) => of<MembresiaEmpresaMvp[]>([])),
      tiendas: vi.fn(() => of([])),
      cambiarEstadoEmpresa: vi.fn(() => estado.asObservable()),
      cambiarMembresia: vi.fn(() => estado.asObservable()),
      cambiarNombreEmpresa: vi.fn(() => estado.asObservable()),
      altaControlada: vi.fn(() => of({ empresaId: 82, administradorUsuarioId: 7 })),
      buscarUsuario: vi.fn(() => identidad.asObservable())
    };
    await TestBed.configureTestingModule({
      imports: [PlataformaGestionMvpComponent, NoopAnimationsModule],
      providers: [
        { provide: PlataformaGestionMvpService, useValue: api },
        { provide: PlataformaSesionService, useValue: { limpiar: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
    const f = TestBed.createComponent(PlataformaGestionMvpComponent);
    f.componentRef.setInput('directorio', { items: [
      { id: 1, nombre: 'Empresa A', activa: true, usuariosActivos: 1 },
      { id: 2, nombre: 'Empresa B', activa: false, usuariosActivos: 0 }
    ], pagina: 1, tamano: 25, total: 2, puedeCrear: false });
    f.detectChanges();
    await f.whenStable();
    return { f, c: f.componentInstance, api, a, b, estado, identidad };
  }

  it('C02-03.M04.06 limita filas visibles y reinicia la página al cambiar empresa', async () => {
    const { f, c, api, a, b } = await montar();
    const lote = (empresa: number): MembresiaEmpresaMvp[] => Array.from({ length: 45 }, (_, i) => ({
      usuarioId: empresa * 100 + i + 1, nombreUsuario: 'cuenta-' + empresa + '-' + i,
      nombreCompleto: 'Cuenta ' + i, usuarioActivo: true, rolId: empresa,
      rolNombre: 'Rol ' + empresa, esAdministrador: false, activa: true
    }));
    api.miembros.mockImplementation(id => of(lote(id)));
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    f.detectChanges();
    const filas = () => f.nativeElement.querySelectorAll('.table-scroll tbody tr');
    expect(filas().length).toBe(20);
    expect(c.miembrosVisibles()[0].usuarioId).toBe(101);
    c.cambiarPaginaMembresias(1);
    f.detectChanges();
    expect(c.miembrosVisibles()[0].usuarioId).toBe(121);
    c.cambiarPaginaMembresias(1);
    f.detectChanges();
    expect(filas().length).toBe(5);
    c.cambiarPaginaMembresias(1);
    expect(c.paginaMembresiasActual()).toBe(2);
    expect(api.miembros.mock.calls).toEqual([[1]]);
    c.seleccionarEmpresa('2');
    expect(c.miembrosVisibles()).toEqual([]);
    b.next([rol(2)]); b.complete();
    f.detectChanges();
    expect(c.paginaMembresiasActual()).toBe(0);
    expect(filas().length).toBe(20);
    expect(c.miembrosVisibles()[0].usuarioId).toBe(201);
    expect(api.miembros.mock.calls).toEqual([[1], [2]]);
  });

  it('consulta B aunque A esté pendiente e ignora el resultado tardío de A', async () => {
    const { c, api, a, b } = await montar();
    c.seleccionarEmpresa('1');
    c.seleccionarEmpresa('2');
    expect(api.roles.mock.calls).toEqual([[1], [2]]);
    a.next([rol(1)]); a.complete();
    expect(c.cargandoEmpresa()).toBe(true);
    expect(c.roles()).toEqual([]);
    b.next([rol(2)]); b.complete();
    expect(c.empresaId()).toBe(2);
    expect(c.roles()).toEqual([rol(2)]);
    expect(c.cargandoEmpresa()).toBe(false);
  });

  it('identifica la empresa en la confirmación y bloquea cambio de contexto y doble envío', async () => {
    const { f, c, api, a, estado } = await montar();
    const anterior = c.directorio()!;
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    f.detectChanges();
    await f.whenStable();
    expect(c.confirmarEstado()).toBe(false);
    const confirmacion = f.nativeElement.querySelector('.confirm-box');
    expect(confirmacion).not.toBeNull();
    expect(confirmacion.textContent).toContain('Empresa A');
    c.actualizarEstadoEmpresa();
    f.detectChanges();
    await f.whenStable();
    expect(f.nativeElement.querySelector('#empresa-gestion').disabled).toBe(true);
    c.seleccionarEmpresa('2');
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa.mock.calls).toEqual([[1, false]]);
    expect(c.empresaId()).toBe(1);
    expect(c.empresaActiva()).toBe(true);
    estado.next({}); estado.complete();
    expect(c.empresaActiva()).toBe(false);
    expect(c.ocupado()).toBe(false);
    expect(c.exito()).toContain('Estado de empresa actualizado');
    expect(c.empresaId()).toBe(0);
    expect(c.roles()).toEqual([]);
    expect(c.directorioVigente()).toBeNull();
    expect(refrescar).toHaveBeenCalledOnce();
    c.seleccionarEmpresa('1');
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    c.seleccionarEmpresa('2');
    expect(c.empresaId()).toBe(0);
    expect(api.cambiarEstadoEmpresa.mock.calls).toEqual([[1, false]]);
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 1 ? { ...e, activa: false } : e) });
    f.detectChanges();
    c.seleccionarEmpresa('2');
    expect(c.empresaId()).toBe(2);
    c.seleccionarEmpresa('1');
    expect(c.empresaActiva()).toBe(false);
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(true);
    expect(api.cambiarEstadoEmpresa).toHaveBeenCalledOnce();
  });

  it('descarta la identidad y la confirmación previa al confirmar un nuevo nombre', async () => {
    const { f, c, api, a, estado } = await montar();
    const anterior = c.directorio()!;
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    c.nombreEmpresa.set('Empresa A actualizada');
    c.renombrarEmpresa();
    c.renombrarEmpresa();
    expect(api.cambiarNombreEmpresa.mock.calls).toEqual([[1, 'Empresa A actualizada']]);
    expect(c.exito()).toBeNull();
    estado.next({}); estado.complete();
    expect(c.directorioVigente()).toBeNull();
    expect(c.empresaId()).toBe(0);
    expect(c.confirmarEstado()).toBeNull();
    expect(c.roles()).toEqual([]);
    expect(refrescar).toHaveBeenCalledOnce();
    c.seleccionarEmpresa('1');
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa).not.toHaveBeenCalled();
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 1 ? { ...e, nombre: 'Empresa A actualizada' } : e) });
    await f.whenStable();
    c.seleccionarEmpresa('1');
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(false);
    expect(c.nombreEmpresa()).toBe('Empresa A actualizada');
  });

  it('reconcilia el nombre ambiguo sin repetir la escritura ni conservar una confirmación obsoleta', async () => {
    const { f, c, api, a, estado } = await montar();
    const anterior = c.directorio()!;
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    c.nombreEmpresa.set('Empresa A recuperada');
    c.renombrarEmpresa();
    estado.error(new HttpErrorResponse({ status: 503 }));
    expect(c.error()).toContain('no se pudo confirmar el resultado');
    expect(c.exito()).toBeNull();
    expect(c.directorioVigente()).toBeNull();
    expect(c.confirmarEstado()).toBeNull();
    c.seleccionarEmpresa('1');
    c.renombrarEmpresa();
    c.actualizarEstadoEmpresa();
    expect(api.cambiarNombreEmpresa.mock.calls).toEqual([[1, 'Empresa A recuperada']]);
    expect(api.cambiarEstadoEmpresa).not.toHaveBeenCalled();
    expect(refrescar).toHaveBeenCalledOnce();
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 1 ? { ...e, nombre: 'Empresa A recuperada' } : e) });
    await f.whenStable();
    c.seleccionarEmpresa('1');
    c.renombrarEmpresa(); // mismo nombre confirmado: no repetir la mutación
    expect(api.cambiarNombreEmpresa).toHaveBeenCalledOnce();
  });

  it('no renombra una empresa retirada del directorio concurrente', async () => {
    const { f, c, api, a } = await montar();
    const anterior = c.directorio()!;
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.nombreEmpresa.set('Nombre no autorizado');
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.filter(e => e.id !== 1) });
    await f.whenStable();
    c.renombrarEmpresa();
    expect(api.cambiarNombreEmpresa).not.toHaveBeenCalled();
    expect(c.empresaId()).toBe(0);
    expect(c.roles()).toEqual([]);
  });

  it('revoca la sesión si el backend deniega el cambio de nombre y no intenta readback', async () => {
    const { c, api, a, estado } = await montar();
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.nombreEmpresa.set('Nombre denegado');
    c.renombrarEmpresa();
    estado.error(new HttpErrorResponse({ status: 403 }));
    expect(api.cambiarNombreEmpresa).toHaveBeenCalledOnce();
    expect(c.revocada()).toBe(true);
    expect(c.empresaId()).toBe(0);
    expect(c.roles()).toEqual([]);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('invalida una confirmación si el estado cambia en el directorio antes del PUT', async () => {
    const { f, c, api, a } = await montar();
    const anterior = c.directorio()!;
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(false);
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 1 ? { ...e, activa: false } : e) });
    f.detectChanges();
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa).not.toHaveBeenCalled();
    expect(c.confirmarEstado()).toBeNull();
    expect(c.empresaId()).toBe(0);
    expect(c.roles()).toEqual([]);
    expect(c.error()).toContain('Selecciónala');
    c.seleccionarEmpresa('1');
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(true);
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa.mock.calls).toEqual([[1, true]]);
  });

  it('rechaza la confirmación de una selección cuyo estado ya cambió antes de abrirla', async () => {
    const { f, c, api, b } = await montar();
    const anterior = c.directorio()!;
    c.seleccionarEmpresa('2');
    b.next([rol(2)]); b.complete();
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 2 ? { ...e, activa: true } : e) });
    f.detectChanges();
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    expect(c.confirmarEstado()).toBeNull();
    expect(c.empresaId()).toBe(0);
    expect(api.cambiarEstadoEmpresa).not.toHaveBeenCalled();
    c.seleccionarEmpresa('2');
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(false);
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa.mock.calls).toEqual([[2, false]]);
  });

  it('descarta una confirmación si la empresa deja de estar visible en el directorio', async () => {
    const { f, c, api, a } = await montar();
    const anterior = c.directorio()!;
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.filter(e => e.id !== 1) });
    f.detectChanges();
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa).not.toHaveBeenCalled();
    expect(c.empresaId()).toBe(0);
    expect(c.confirmarEstado()).toBeNull();
    expect(c.roles()).toEqual([]);
    expect(c.error()).toContain('directorio');
  });

  it('exige readback nuevo también después de reactivar una empresa', async () => {
    const { f, c, api, b, estado } = await montar();
    const anterior = c.directorio()!;
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('2');
    b.next([rol(2)]); b.complete();
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(true);
    c.actualizarEstadoEmpresa();
    estado.next({}); estado.complete();
    expect(c.exito()).toContain('Estado de empresa actualizado');
    expect(c.directorioVigente()).toBeNull();
    expect(c.empresaId()).toBe(0);
    c.seleccionarEmpresa('2');
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa.mock.calls).toEqual([[2, true]]);
    expect(refrescar).toHaveBeenCalledOnce();
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 2 ? { ...e, activa: true } : e) });
    f.detectChanges();
    c.seleccionarEmpresa('2');
    expect(c.empresaActiva()).toBe(true);
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(false);
    expect(api.cambiarEstadoEmpresa).toHaveBeenCalledOnce();
  });

  it('revoca la superficie y descarta una identidad tardía tras 403 de la empresa', async () => {
    const { f, c, api, a, identidad } = await montar();
    c.seleccionarEmpresa('1');
    c.busqueda.set('cuenta');
    c.buscar();
    expect(api.buscarUsuario).toHaveBeenCalledOnce();
    expect(c.ocupado()).toBe(true);
    c.claveNueva.set('NoDebeQuedar1!');
    a.error(new HttpErrorResponse({ status: 403 }));
    identidad.next({ id: 17, nombreUsuario: 'cuenta', nombreCompleto: 'Identidad tardía',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    identidad.complete();
    f.detectChanges();
    expect(c.revocada()).toBe(true);
    expect(c.buscado()).toBeNull();
    expect(c.claveNueva()).toBe('');
    expect(c.ocupado()).toBe(false);
    expect(c.exito()).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('Identidad tardía');
    expect(f.nativeElement.querySelector('#empresa-gestion')).toBeNull();
    c.seleccionarEmpresa('2');
    c.busqueda.set('otra');
    c.buscar();
    expect(api.roles.mock.calls).toEqual([[1]]);
    expect(api.buscarUsuario).toHaveBeenCalledOnce();
  });

  it('reconcilia una respuesta ambigua sin repetir el PUT ni confiar en el directorio anterior', async () => {
    const { f, c, api, a, estado } = await montar();
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    const anterior = c.directorio()!;
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    estado.error(new HttpErrorResponse({ status: 0 }));
    expect(c.empresaId()).toBe(0);
    expect(c.empresaSeleccionada()).toBeUndefined();
    expect(c.roles()).toEqual([]);
    expect(c.exito()).toBeNull();
    expect(c.error()).toContain('no se pudo confirmar');
    expect(c.ocupado()).toBe(false);
    expect(refrescar).toHaveBeenCalledOnce();
    c.seleccionarEmpresa('1');
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    expect(api.cambiarEstadoEmpresa.mock.calls).toEqual([[1, false]]);
    expect(c.empresaId()).toBe(0);
    f.detectChanges();
    expect(c.directorioVigente()).toBeNull();
    expect(f.nativeElement.querySelector('#empresa-gestion').disabled).toBe(true);
    f.componentRef.setInput('directorio', null);
    f.detectChanges();
    await f.whenStable();
    expect(c.directorioVigente()).toBeNull();
    expect(f.nativeElement.querySelector('#empresa-gestion').disabled).toBe(true);
    f.componentRef.setInput('directorio', { ...anterior, items: anterior.items.map(e => e.id === 1 ? { ...e, activa: false } : e) });
    f.detectChanges();
    await f.whenStable();
    expect(c.directorioVigente()?.items.find(e => e.id === 1)?.activa).toBe(false);
    expect(f.nativeElement.querySelector('#empresa-gestion').disabled).toBe(false);
    c.seleccionarEmpresa('1');
    expect(c.empresaActiva()).toBe(false);
    c.pedirConfirmacionEstado();
    expect(c.confirmarEstado()).toBe(true);
    expect(api.cambiarEstadoEmpresa).toHaveBeenCalledOnce();
  });

  it('bloquea el alta usando un grant de directorio descartado hasta recibir un listado nuevo', async () => {
    const { f, c, api, a, estado } = await montar();
    const anterior = { ...c.directorio()!, puedeCrear: true };
    f.componentRef.setInput('directorio', anterior);
    f.detectChanges();
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    estado.error(new HttpErrorResponse({ status: 0 }));
    c.empresaNueva.set('Empresa nueva');
    c.buscado.set({ id: 7, nombreUsuario: 'admin', nombreCompleto: 'Admin',
      activo: true, bloqueado: false, pendienteAsignacion: false });
    c.crearEmpresa();
    expect(api.altaControlada).not.toHaveBeenCalled();
    f.componentRef.setInput('directorio', { ...anterior, puedeCrear: false });
    f.detectChanges();
    c.crearEmpresa();
    expect(api.altaControlada).not.toHaveBeenCalled();
    f.componentRef.setInput('directorio', { ...anterior });
    f.detectChanges();
    c.crearEmpresa();
    expect(api.altaControlada).toHaveBeenCalledExactlyOnceWith('Empresa nueva', 7);
  });

  it('descarta el contexto de membresía ante un fallo parcial sin repetir el cambio', async () => {
    const { c, api, a, estado } = await montar();
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    const miembro = { usuarioId: 17, nombreUsuario: 'cuenta', nombreCompleto: 'Cuenta',
      usuarioActivo: true, rolId: 1, rolNombre: 'Rol 1', esAdministrador: false, activa: true };
    c.miembros.set([miembro]);
    c.pedirCambioMembresia(miembro);
    c.cambiarEstadoMembresia(miembro);
    estado.error(new HttpErrorResponse({ status: 500 }));
    expect(c.empresaId()).toBe(0);
    expect(c.miembros()).toEqual([]);
    expect(c.confirmarMembresia()).toBeNull();
    expect(c.exito()).toBeNull();
    expect(refrescar).toHaveBeenCalledOnce();
    c.cambiarEstadoMembresia(miembro);
    expect(api.cambiarMembresia.mock.calls).toEqual([[1, 17, false]]);
  });

  it('no consulta el directorio tras denegación del PUT empresarial', async () => {
    const { c, a, estado } = await montar();
    const refrescar = vi.fn();
    c.actualizarDirectorio.subscribe(refrescar);
    c.seleccionarEmpresa('1');
    a.next([rol(1)]); a.complete();
    c.pedirConfirmacionEstado();
    c.actualizarEstadoEmpresa();
    estado.error(new HttpErrorResponse({ status: 403 }));
    expect(c.revocada()).toBe(true);
    expect(c.empresaId()).toBe(0);
    expect(refrescar).not.toHaveBeenCalled();
  });
});

describe('C02-03.M04.01 — readback posterior a una mutación', () => {
  const listado = (activa: boolean): DirectorioPlataforma => ({
    items: [{ id: 1, nombre: 'Empresa A', activa, usuariosActivos: 1 }],
    pagina: 1, tamano: 25, total: 1, puedeCrear: false
  });

  async function montar() {
    const anterior = new Subject<DirectorioPlataforma>();
    const posterior = new Subject<DirectorioPlataforma>();
    const listar = vi.fn()
      .mockReturnValueOnce(anterior.asObservable())
      .mockReturnValueOnce(posterior.asObservable());
    await TestBed.configureTestingModule({
      imports: [PlataformaComponent, NoopAnimationsModule],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'plataforma' } } } },
        { provide: PlataformaSesionService, useValue: { sesion: signal(null), obtener: vi.fn() } },
        { provide: PlataformaEmpresasService, useValue: { listar } },
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlataformaComponent);
    return { c: fixture.componentInstance, anterior, posterior, listar };
  }

  it('no pierde el readback posterior ni publica una respuesta anterior a la mutación', async () => {
    const { c, anterior, posterior, listar } = await montar();
    expect(c.cargandoEmpresas()).toBe(true);
    c.cargarEmpresas();
    expect(listar).toHaveBeenCalledTimes(1);
    c.refrescarDirectorioTrasMutacion();
    expect(listar.mock.calls).toEqual([[1], [1]]);
    anterior.next(listado(true)); anterior.complete();
    expect(c.directorio()).toBeNull();
    expect(c.cargandoEmpresas()).toBe(true);
    posterior.next(listado(false)); posterior.complete();
    expect(c.directorio()?.items[0].activa).toBe(false);
    expect(c.cargandoEmpresas()).toBe(false);
    expect(c.errorEmpresas()).toBeNull();
  });

  it('mantiene la denegación del readback aunque llegue después una respuesta vieja exitosa', async () => {
    const { c, anterior, posterior } = await montar();
    c.refrescarDirectorioTrasMutacion();
    posterior.error(new HttpErrorResponse({ status: 403 }));
    anterior.next(listado(true)); anterior.complete();
    expect(c.directorio()).toBeNull();
    expect(c.directorioSinPermiso()).toBe(true);
    expect(c.errorEmpresas()).toBeTruthy();
    expect(c.cargandoEmpresas()).toBe(false);
  });
});
