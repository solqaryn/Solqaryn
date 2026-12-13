import { NavigationEnd } from '@angular/router';
import { Subject, of } from 'rxjs';
import { AppComponent } from './app.component';

type ConstructorArgs = ConstructorParameters<typeof AppComponent>;
type RespuestaTienda = { tema: { colorPrimario: string } } | null;

function crearEscenario(respuestas: Array<Subject<RespuestaTienda>>, opciones: {
  autenticado?: boolean; tenantVerificado?: boolean; urlInicial?: string;
} = {}) {
  const navegacion = new Subject<NavigationEnd>();
  const temas: string[] = [];
  const seo: string[] = [];
  let consulta = 0;
  let consultasMenu = 0;
  let plataformas = 0;
  let temasTenant = 0;
  let identidadesPlataforma = 0;
  const identidadesTenant: number[] = [];

  const app = new AppComponent(
    { isAuthenticated: () => opciones.autenticado === true } as unknown as ConstructorArgs[0],
    { limpiar: () => undefined, cargar: () => of(null) } as unknown as ConstructorArgs[1],
    {
      usarPlataforma: () => { identidadesPlataforma += 1; },
      cargar: () => of(null),
      cargarTenant: (empresaId: number) => { identidadesTenant.push(empresaId); return of(null); }
    } as unknown as ConstructorArgs[2],
    { detener: () => undefined, iniciar: () => undefined } as unknown as ConstructorArgs[3],
    {
      tieneContextoVerificado: () => opciones.tenantVerificado === true,
      contextoVerificado: () => opciones.tenantVerificado ? { usuarioId: 11, empresaId: 7 } : null,
      puedeCambiarEmpresa: () => false,
      listarEmpresasSeleccionables: () => { consultasMenu += 1; return of([{ empresaId: 7, nombre: 'Empresa A' }]); },
      limpiar: () => undefined
    } as unknown as ConstructorArgs[4],
    { url: opciones.urlInicial ?? '/tienda', events: navegacion.asObservable() } as unknown as ConstructorArgs[5],
    {
      aplicar: (tema: { colorPrimario: string }) => temas.push(tema.colorPrimario),
      aplicarTemaGuardado: () => { temasTenant += 1; },
      aplicarTemaPlataforma: () => { plataformas += 1; }
    } as unknown as ConstructorArgs[6],
    {
      aplicarRuta: (url: string) => seo.push(url),
      aplicarNoIndex: () => seo.push('NO_INDEX'),
      aplicarPresentacionInstitucionalNoIndex: () => seo.push('PRESENTACION_NO_INDEX')
    } as unknown as ConstructorArgs[7],
    {
      cargar: () => {
        const respuesta = respuestas[consulta++];
        if (!respuesta) throw new Error('No hay respuesta de tienda para esta ruta.');
        return respuesta.asObservable();
      },
      config: () => ({ nombreComercial: 'Tienda de prueba' })
    } as unknown as ConstructorArgs[8],
    { start: () => undefined } as unknown as ConstructorArgs[9],
    document
  );

  return {
    app,
    temas,
    seo,
    contarPlataformas: () => plataformas,
    contarConsultasMenu: () => consultasMenu,
    contarTemasTenant: () => temasTenant,
    contarIdentidadesPlataforma: () => identidadesPlataforma,
    identidadesTenant: () => [...identidadesTenant],
    navegar: (url: string) => navegacion.next(new NavigationEnd(consulta, url, url))
  };
}

describe('V5 C00-01.M05.01 — contexto de ruta frente a respuestas tardías', () => {
  it('impide que tienda A reponga tema o SEO al entrar en /login', () => {
    const respuestaA = new Subject<RespuestaTienda>();
    const caso = crearEscenario([respuestaA]);

    caso.navegar('/login');
    expect(caso.contarPlataformas()).toBe(1);
    respuestaA.next({ tema: { colorPrimario: '#111111' } });

    expect(caso.temas).toEqual([]);
    expect(caso.seo).toEqual(['NO_INDEX']);
    caso.app.ngOnDestroy();
  });

  it('conserva el tema de la nueva ruta B frente a la respuesta antigua A', () => {
    const respuestaA = new Subject<RespuestaTienda>();
    const respuestaB = new Subject<RespuestaTienda>();
    const caso = crearEscenario([respuestaA, respuestaB]);

    caso.navegar('/tienda/productos');
    respuestaB.next({ tema: { colorPrimario: '#222222' } });
    respuestaA.next({ tema: { colorPrimario: '#111111' } });

    expect(caso.temas).toEqual(['#222222']);
    expect(caso.seo).toEqual(['/tienda/productos']);
    caso.app.ngOnDestroy();
  });

  it('descarta una respuesta que llega después de destruir el shell', () => {
    const respuestaA = new Subject<RespuestaTienda>();
    const caso = crearEscenario([respuestaA]);

    caso.app.ngOnDestroy();
    respuestaA.next({ tema: { colorPrimario: '#111111' } });

    expect(caso.temas).toEqual([]);
    expect(caso.seo).toEqual([]);
  });
});

describe('C06-01.M06.06 — metadatos y marca institucional', () => {
  it('descarta SEO de tienda tardío y limpia presentación al pasar a login', () => {
    const respuesta = new Subject<RespuestaTienda>();
    const caso = crearEscenario([respuesta]);

    caso.navegar('/conoce-solqaryn?origen=tienda');
    respuesta.next({ tema: { colorPrimario: '#111111' } });
    expect(caso.temas).toEqual([]);
    expect(caso.seo).toEqual(['PRESENTACION_NO_INDEX']);
    caso.navegar('/login');
    expect(caso.seo).toEqual(['PRESENTACION_NO_INDEX', 'NO_INDEX']);
    caso.app.ngOnDestroy();
  });

  it('usa marca institucional en ruta exacta con sesión y restaura marca en ERP', () => {
    const caso = crearEscenario([], { autenticado: true, tenantVerificado: true, urlInicial: '/conoce-solqaryn/' });
    expect(caso.contarPlataformas()).toBe(1);
    expect(caso.contarIdentidadesPlataforma()).toBe(1);
    expect(caso.identidadesTenant()).toEqual([]);
    expect(caso.seo).toEqual(['PRESENTACION_NO_INDEX']);
    expect(caso.app.mostrarShellPrivado()).toBe(false);
    expect(caso.contarConsultasMenu()).toBe(0);
    caso.navegar('/dashboard');
    expect(caso.app.mostrarShellPrivado()).toBe(true);
    expect(caso.contarConsultasMenu()).toBe(1);
    expect(caso.identidadesTenant()).toEqual([7]);
    expect(caso.seo).toEqual(['PRESENTACION_NO_INDEX', 'NO_INDEX']);
    caso.navegar('/conoce-solqaryn?origen=erp');
    expect(caso.app.mostrarShellPrivado()).toBe(false);
    expect(caso.contarConsultasMenu()).toBe(1);
    caso.navegar('/conoce-solqaryn-externa');
    expect(caso.app.mostrarShellPrivado()).toBe(true);
    expect(caso.contarConsultasMenu()).toBe(2);
    expect(caso.seo).toEqual(['PRESENTACION_NO_INDEX', 'NO_INDEX', 'PRESENTACION_NO_INDEX', 'NO_INDEX']);
    caso.app.ngOnDestroy();
  });
});

describe('C00-02.M04.03 — branding aislado del control plane V5', () => {
  it('al iniciar en /plataforma/flujo-v5 borra tema de empresa aunque exista contexto tenant verificado', () => {
    const caso = crearEscenario([], { autenticado: true, tenantVerificado: true, urlInicial: '/plataforma/flujo-v5' });
    expect(caso.contarPlataformas()).toBe(1);
    expect(caso.contarIdentidadesPlataforma()).toBe(1);
    expect(caso.contarTemasTenant()).toBe(0);
    expect(caso.seo).toEqual(['NO_INDEX']);
    caso.app.ngOnDestroy();
  });

  it('conserva branding dinamico en ruta empresarial y lo retira al volver a cobertura V5', () => {
    const caso = crearEscenario([], { autenticado: true, tenantVerificado: true, urlInicial: '/plataforma' });
    caso.navegar('/dashboard');
    expect(caso.contarTemasTenant()).toBe(1);
    expect(caso.identidadesTenant()).toEqual([7]);
    caso.navegar('/plataforma/cobertura-v5?from=erp');
    expect(caso.contarPlataformas()).toBe(2);
    expect(caso.contarTemasTenant()).toBe(1);
    expect(caso.contarIdentidadesPlataforma()).toBe(2);
    caso.app.ngOnDestroy();
  });

  it('no confunde prefijos ajenos con plataforma y conserva la politica empresarial normal', () => {
    const caso = crearEscenario([], { autenticado: true, tenantVerificado: true, urlInicial: '/plataforma-externa' });
    expect(caso.contarPlataformas()).toBe(0);
    expect(caso.contarTemasTenant()).toBe(1);
    expect(caso.identidadesTenant()).toEqual([7]);
    caso.navegar('/plataforma/');
    expect(caso.contarPlataformas()).toBe(1);
    caso.app.ngOnDestroy();
  });
});


describe('C15-04.M05.04 — foco al sincronizar filtros privados', () => {
  it('conserva el foco al cambiar y limpiar query, y enfoca main al cambiar de ruta', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    main.scrollIntoView = () => undefined;
    const heading = document.createElement('h1');
    heading.textContent = 'Compras';
    const input = document.createElement('input');
    main.append(heading, input);
    document.body.append(main);
    const caso = crearEscenario([], { autenticado: true, tenantVerificado: true, urlInicial: '/dashboard' });
    const settle = () => new Promise<void>(resolve => window.setTimeout(resolve, 0));
    try {
      caso.navegar('/compras');
      await settle();
      expect(document.activeElement).toBe(main);
      expect(caso.app.routeAnnouncement).toBe('Página cargada: Compras');
      input.focus();
      caso.navegar('/compras?search=sin-resultados');
      await settle();
      expect(document.activeElement).toBe(input);
      caso.navegar('/compras');
      await settle();
      expect(document.activeElement).toBe(input);
      expect(caso.app.routeAnnouncement).toBe('Página cargada: Compras');
      heading.textContent = 'Ventas';
      caso.navegar('/ventas');
      await settle();
      expect(document.activeElement).toBe(main);
      expect(caso.app.routeAnnouncement).toBe('Página cargada: Ventas');
    } finally {
      caso.app.ngOnDestroy();
      main.remove();
    }
  });
});
