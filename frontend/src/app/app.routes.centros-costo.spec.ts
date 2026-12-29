import { cambioIdentidadEditorGuard, cambioIdentidadSolicitudGuard } from './core/guards/identidad-editor.guard';
import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { RouterTestingHarness } from '@angular/router/testing';
import { Router, Routes, NavigationEnd, NavigationSkipped, NavigationSkippedCode, ActivatedRoute, UrlTree, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { AppComponent } from './app.component';
import { AppNavigationMenuComponent } from './shared/navigation/app-navigation-menu.component';
import { PermisosRuntimeService } from './core/auth/permisos-runtime.service';
import { ListNavigationStateService } from './core/navigation/list-navigation-state.service';
import type { AuthService } from './core/auth/auth.service';
import type { TenantContextService } from './core/auth/tenant-context.service';
import { authGuard } from './core/guards/auth.guard';
import { plataformaGuard } from './core/guards/plataforma.guard';
import { permisoGuard } from './core/guards/permiso.guard';
import { appConfig } from './app.config';
import { GRUPOS_NAVEGACION, coincideEnlace, rutaSinParametros } from './shared/navigation/app-navigation-menu.config';
import { canonicalRoute, REQUIRED_QA_WIDTHS, RESPONSIVE_ROUTES, COM02_RESPONSIVE_ROUTES, PHY05_RESPONSIVE_ROUTES, RESPONSIVE_VIEWPORTS } from './testing/qa-responsive-catalog';
import { rutaHostTiendaPublicada, rutaSlugTiendaPublicada } from './features/storefront/storefront-publicacion-route';

function segmentoRuta(route: Routes[number]): string {
  if (route.matcher === rutaHostTiendaPublicada) return '{host-publicado}';
  if (route.matcher === rutaSlugTiendaPublicada) return '{slug-publicado}';
  if (route.matcher) throw new Error('Matcher no inventariado');
  return route.path ?? '';
}

describe('N4.11.G CentroCosto application route registration', () => {
  it('registers the protected centros-costo route in the application router', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });

    const router = TestBed.inject(Router);
    const route = router.config.find(candidate => candidate.path === 'centros-costo');

    expect(route).toBeDefined();
    expect(route?.canActivate).toHaveLength(2);
    expect(route?.data).toEqual({ modulo: 'Finanzas', accion: 'Ver' });
    expect(route?.loadComponent).toBeTypeOf('function');
  });
});

// Comprueba la configuración efectiva, incluidos los arrays agregados en appConfig.
describe('QA — Registro único de rutas institucionales', () => {
  it('limita la protección de cambio de identidad a los 27 editores directos acreditados',()=>{
    TestBed.configureTestingModule({providers:appConfig.providers});
    const router=TestBed.inject(Router);
    const marcadas=router.config.filter(r=>r.data?.['recrearPorIdentidad']);
    const esperadas=['compras','ventas','productos','categorias','roles','almacenes','clientes','impuestos','proveedores','sucursales','tipo-clientes','ubicaciones-almacen','usuarios','ordenes-compra','inventario/existencias','inventario/ajustes','cotizaciones','pedidos-venta','facturas-proveedor','devoluciones-proveedor','notas-credito-proveedor','inventario/conteos','inventario/reservas','inventario/transferencias','descuentos'].map(r=>r+'/:id/editar').concat('productos/:id/variantes','inventario/trazabilidad/:varianteId').sort();
    expect(marcadas.map(r=>r.path).sort()).toEqual(esperadas);
    for(const ruta of marcadas){expect(ruta.canActivate).toEqual([authGuard,permisoGuard]);expect(ruta.canDeactivate).toEqual([cambioIdentidadEditorGuard]);}
    expect(router.config.find(r=>r.path==='inventario/trazabilidad/:varianteId')?.data?.['parametroIdentidad']).toBe('varianteId');
    const solicitud=router.config.find(r=>r.path==='solicitudes-compra');
    expect(solicitud?.canActivate).toEqual([authGuard,permisoGuard]);
    expect(solicitud?.canDeactivate).toEqual([cambioIdentidadSolicitudGuard]);
    expect(solicitud?.runGuardsAndResolvers).toBe('paramsOrQueryParamsChange');
  });

  function flatten(routes: Routes, prefix = ''): string[] {
    return routes.flatMap(route => {
      const fullPath = [prefix, segmentoRuta(route)].filter(Boolean).join('/');
      return [fullPath, ...flatten(route.children ?? [], fullPath)];
    });
  }

  it('registra cada ruta una sola vez, incluidas las rutas hijas de reportes', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const router = TestBed.inject(Router);
    const paths = flatten(router.config);
    const duplicates = paths.filter((path, index) => paths.indexOf(path) !== index);
    expect(duplicates).toEqual([]);
    const dinamicas = router.config.filter(route => route.matcher);
    expect(dinamicas.map(route => route.matcher)).toEqual([rutaHostTiendaPublicada, rutaSlugTiendaPublicada]);
    expect(dinamicas.every(route => route.data?.['tiendaPublicada'] === true && !route.canActivate && typeof route.loadComponent === 'function')).toBe(true);
    expect(router.config[0].matcher).toBe(rutaHostTiendaPublicada);
    expect(router.config.at(-2)?.matcher).toBe(rutaSlugTiendaPublicada);
    expect(router.config.at(-1)?.path).toBe('**');
    expect(paths).toContain('centro-reportes/ventas');
    expect(paths).toContain('centro-reportes/compras');
    expect(paths.filter(path => path.endsWith('/three-way-match'))).toEqual(['ordenes-compra/:ordenCompraId/three-way-match']);
  });

  it('conserva los permisos de los documentos, transferencias y cuentas por cobrar', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const routes = TestBed.inject(Router).config;
    const contracts = [
      ['inventario/transferencias', 'MovimientosInventario', 'Ver'],
      ['inventario/transferencias/nueva', 'MovimientosInventario', 'Crear'],
      ['inventario/transferencias/:id/editar', 'MovimientosInventario', 'Editar'],
      ['inventario/transferencias/:id', 'MovimientosInventario', 'Ver'],
      ['facturas-proveedor', 'Compras', 'Ver'],
      ['facturas-proveedor/nueva', 'Compras', 'Crear'],
      ['facturas-proveedor/:id/editar', 'Compras', 'Editar'],
      ['facturas-proveedor/:id', 'Compras', 'Ver'],
      ['cuentas-por-cobrar', 'Facturacion', 'Ver'],
      ['cuentas-por-pagar', 'Finanzas', 'Ver'],
      ['ordenes-compra/:ordenCompraId/three-way-match', 'Compras', 'Ver']
    ];
    for (const [path, modulo, accion] of contracts) {
      const matching = routes.filter(route => route.path === path);
      expect(matching).toHaveLength(1);
      expect(matching[0].canActivate).toEqual([authGuard, permisoGuard]);
      expect(matching[0].data).toMatchObject({ modulo, accion });
      expect(matching[0].loadComponent).toBeTypeOf('function');
    }
  });

  it('mantiene el componente activo de cuentas por cobrar y su acceso a facturas', async () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const route = TestBed.inject(Router).config.find(item => item.path === 'cuentas-por-cobrar');
    const { CuentasPorCobrarComponent } = await import('./features/cuentas-por-cobrar/cuentas-por-cobrar.component');
    expect(await route?.loadComponent?.()).toBe(CuentasPorCobrarComponent);
  });
});

// Informe de alcance de QA derivado del Router real, no de una lista manual de módulos.
describe('QA — Inventario de pantallas y permisos', () => {
  function recorrer(routes: Routes, prefix = '', authPadre = false, permisoPadre = false): {
    ruta: string; tipo: 'pantalla' | 'redireccion' | 'contenedor' | 'selector-publico'; modulo: string | null; accion: string | null;
    autenticacion: boolean; permiso: boolean; parametros: string[];
  }[] {
    return routes.flatMap(route => {
      const fullPath = [prefix, segmentoRuta(route)].filter(Boolean).join('/');
      const auth = authPadre || Boolean(route.canActivate?.includes(authGuard) || route.canActivate?.includes(plataformaGuard));
      const permiso = permisoPadre || Boolean(route.canActivate?.includes(permisoGuard) || route.canActivate?.includes(plataformaGuard));
      const tipo = route.matcher ? 'selector-publico' : route.redirectTo !== undefined ? 'redireccion' : route.component || route.loadComponent ? 'pantalla' : 'contenedor';
      const entrada = {
        ruta: '/' + fullPath,
        tipo,
        modulo: typeof route.data?.['modulo'] === 'string' ? route.data['modulo'] as string : null,
        accion: typeof route.data?.['accion'] === 'string' ? route.data['accion'] as string : null,
        autenticacion: auth,
        permiso,
        parametros: fullPath.split('/').filter(segment => segment.startsWith(':')).map(segment => segment.slice(1))
      } as const;
      return [{ ...entrada, parametros: [...entrada.parametros] }, ...recorrer(route.children ?? [], fullPath, auth, permiso)];
    });
  }

  it('enumera las 157 inscripciones (155 fijas y dos matchers públicos) y conserva autenticación y permiso en pantallas con contrato RBAC', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const inventario = recorrer(TestBed.inject(Router).config);
    expect(inventario).toHaveLength(157);
    const global = TestBed.inject(Router).config.find(item=>item.path==='plataforma');
    expect(global?.canActivate).toEqual([plataformaGuard]);
    expect(global?.loadComponent).toBeTypeOf('function');
    expect(inventario.filter(item=>item.ruta==='/plataforma')).toEqual([expect.objectContaining({tipo:'pantalla',autenticacion:true,permiso:true})]);
    expect(inventario.filter(item => item.tipo === 'selector-publico').map(item=>item.ruta)).toEqual(['/{host-publicado}', '/{slug-publicado}']);
    expect(inventario.filter(item => item.tipo === 'pantalla')).toHaveLength(153);
    expect(inventario.filter(item => item.tipo === 'redireccion')).toHaveLength(2);
    expect(new Set(inventario.map(item => item.ruta)).size).toBe(inventario.length);
    expect(inventario.filter(item => item.modulo !== null && (!item.autenticacion || !item.permiso || !item.accion))).toEqual([]);
    // El barrido de navegador comparte el catálogo con esta prueba; no se
    // aceptan omisiones ni URLs inventadas por un escaneo regex de fuentes.
    const esperadas = inventario
      .filter(item => (item.tipo === 'pantalla' || item.ruta === '/') && !item.ruta.startsWith('/plataforma'))
      .map(item => canonicalRoute(item.ruta)).sort();
    expect(new Set(esperadas).size).toBe(esperadas.length);
    expect([...RESPONSIVE_ROUTES, ...COM02_RESPONSIVE_ROUTES, ...PHY05_RESPONSIVE_ROUTES].sort()).toEqual(esperadas);
    // La ruta nueva tiene un fixture de plan/rol explícito y un barrido de 16
    // anchos dedicado. Mantener las 150 rutas históricas y su evidencia intactas.
    expect(RESPONSIVE_ROUTES).toHaveLength(150);
    expect(COM02_RESPONSIVE_ROUTES).toEqual(['/admin/vitrina-comercial']);
    expect(PHY05_RESPONSIVE_ROUTES).toEqual(['/activos-fijos']);
    expect(new Set([...RESPONSIVE_ROUTES, ...COM02_RESPONSIVE_ROUTES, ...PHY05_RESPONSIVE_ROUTES]).size).toBe(152);
    expect(esperadas).toHaveLength(152);
    const patrimonio=TestBed.inject(Router).config.find(item=>item.path==='activos-fijos');
    expect(patrimonio?.canActivate).toEqual([authGuard,permisoGuard]);
    expect(patrimonio?.data).toMatchObject({modulo:'ActivosFijos',accion:'Ver'});
    expect(patrimonio?.loadComponent).toBeTypeOf('function');
    const vitrina=TestBed.inject(Router).config.find(item=>item.path==='admin/vitrina-comercial');
    expect(vitrina?.canActivate).toEqual([authGuard,permisoGuard]);
    expect(vitrina?.data).toMatchObject({modulo:'VitrinaComercial',accion:'Ver'});
    expect(vitrina?.loadComponent).toBeTypeOf('function');
    expect(RESPONSIVE_ROUTES).not.toContain('/plataforma');
    expect(RESPONSIVE_ROUTES).not.toContain('/plataforma/configuracion');
    const configGlobal=TestBed.inject(Router).config.find(item=>item.path==='plataforma/configuracion');
    expect(configGlobal?.canActivate).toEqual([plataformaGuard]);
    expect(configGlobal?.data?.['permisoPlataforma']).toBe('ConfiguracionPlataforma:Ver');
    const anchos = RESPONSIVE_VIEWPORTS.map(viewport => Number(viewport.width));
    expect(new Set(anchos).size).toBe(anchos.length);
    expect(REQUIRED_QA_WIDTHS.filter(ancho => !anchos.includes(ancho))).toEqual([]);
    for (const item of inventario) {
      console.info('[QA-RUTA] ' + JSON.stringify(item));
    }
    console.info('[QA-RUTAS] 153 pantallas fijas (149 históricas del barrido empresarial, COM02 y PHY05 con fixtures dedicados, dos de plataforma con guard independiente), 2 redirecciones y 2 matchers públicos. El inventario no certifica renderizado ni API real.');
  });
});

describe('QA — Menú institucional: cobertura de módulos y permisos', () => {
  it('ofrece exactamente un enlace para cada módulo ERP registrado sin cambiar sus permisos', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const routes = TestBed.inject(Router).config;
    const links = GRUPOS_NAVEGACION.flatMap(grupo => grupo.enlaces);
    const expected = routes.filter(route => route.path &&
      !route.path.includes(':') && (route.path === 'centro-reportes' ||
        ['Ver', 'Administrar'].includes(route.data?.['accion']))).map(route => '/' + route.path).sort();
    expect(new Set(links.map(link => link.ruta)).size).toBe(links.length);
    expect(links.map(link => link.ruta).sort()).toEqual(expected);
    for (const link of links) {
      const route = routes.find(item => '/' + item.path === link.ruta);
      expect(route, link.ruta).toBeDefined();
      expect(route?.canActivate).toContain(authGuard);
      if (link.ruta === '/centro-reportes') {
        // El contenedor no tiene permiso propio; cada hijo conserva su guard.
        for (const rule of link.permisos) {
          expect(route?.children?.some(child => child.canActivate?.includes(permisoGuard) &&
            child.data?.['modulo'] === rule.modulo && child.data?.['accion'] === rule.accion)).toBe(true);
        }
        continue;
      }
      expect(route?.canActivate).toContain(permisoGuard);
      expect(link.permisos).toHaveLength(1);
      expect(link.permisos[0].modulo).toBe(route?.data?.['modulo']);
      expect(link.permisos[0].accion).toBe(route?.data?.['accion']);
      expect(Boolean(link.permisos[0].soloAdministrador)).toBe(route?.data?.['soloAdministrador'] === true);
    }
  });

  it('identifica el padre de subrutas, consulta y fragmento sin coincidencias parciales falsas', () => {
    const links = GRUPOS_NAVEGACION.flatMap(grupo => grupo.enlaces);
    const product = links.find(link => link.ruta === '/productos')!;
    const cobrar = links.find(link => link.ruta === '/cuentas-por-cobrar')!;
    const existencia = links.find(link => link.ruta === '/inventario/existencias')!;
    expect(coincideEnlace(product, rutaSinParametros('/productos/1/editar?search=QA#detalle'))).toBe(true);
    expect(coincideEnlace(product, '/productos-extra')).toBe(false);
    expect(coincideEnlace(cobrar, '/facturas/1/pagos')).toBe(true);
    expect(coincideEnlace(existencia, '/inventario/trazabilidad/1')).toBe(true);
    expect(links.filter(link => coincideEnlace(link, '/centro-reportes/ventas')).map(link => link.ruta)).toEqual(['/centro-reportes']);
  });
});


describe('QA — El menú y los filtros no cancelan la selección de módulos', () => {
  it('no cierra el panel por navegación de filtros ni por una navegación omitida', () => {
    const events = new Subject<NavigationEnd | NavigationSkipped>();
    const temaGuardado = vi.fn();
    const dependencias = [
      { isAuthenticated: () => false },
      {},
      { usarPlataforma: vi.fn(), cargar: vi.fn(() => of({})), identidadVigente: vi.fn(() => false) },
      { detener: vi.fn() },
      {},
      { url: '/productos', events, routerState: { snapshot: { root: { firstChild: null } } } },
      { aplicarTemaPlataforma: vi.fn(), aplicarTemaGuardado: temaGuardado },
      { aplicarNoIndex: vi.fn() },
      { start: vi.fn() },
      document
    ] as unknown as ConstructorParameters<typeof AppComponent>;
    const shell = new AppComponent(...dependencias);
    expect(temaGuardado).toHaveBeenCalledWith();
    const cerrar = vi.spyOn(shell, 'cerrarSidebar');
    try {
      shell.sidebarAbierto = true;
      events.next(new NavigationEnd(1, '/productos?search=QA', '/productos?search=QA'));
      expect(shell.sidebarAbierto).toBe(true);
      events.next(new NavigationSkipped(2, '/productos?search=QA', 'URL actual',
        NavigationSkippedCode.IgnoredSameUrlNavigation));
      expect(shell.sidebarAbierto).toBe(true);
      expect(cerrar).not.toHaveBeenCalled();
      events.next(new NavigationEnd(3, '/clientes', '/clientes'));
      expect(shell.sidebarAbierto).toBe(false);
      expect(cerrar).toHaveBeenCalledTimes(1);
    } finally {
      shell.ngOnDestroy();
      events.complete();
    }
  });

  it('conserva filtros sin repetir URL ni sustituir la navegación pendiente hacia otro módulo', () => {
    const destino = {} as UrlTree;
    const otraPantalla = {} as UrlTree;
    const actualizacion = {} as UrlTree;
    let urlDestino = '/productos';
    const currentNavigation = vi.fn<() => { finalUrl?: UrlTree; extractedUrl?: UrlTree } | null>(() => null);
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    const router = {
      url: '/productos',
      createUrlTree: vi.fn(() => destino),
      serializeUrl: (tree: UrlTree) => tree === otraPantalla ? '/clientes' :
        tree === actualizacion ? '/productos?search=anterior' : urlDestino,
      currentNavigation,
      navigateByUrl
    } as unknown as Router;
    const auth = { isAuthenticated: () => true } as unknown as AuthService;
    const tenant = { contextoVerificado: () => ({ empresaId: 7, usuarioId: 9 }) } as TenantContextService;
    const state = new ListNavigationStateService(router, auth, tenant);
    const route = {} as ActivatedRoute;
    const defaults = { search: '' };
    const scope = 'productos';
    try {
      state.persist(scope, route, defaults, defaults);
      expect(navigateByUrl).not.toHaveBeenCalled();
      urlDestino = '/productos?search=QA';
      currentNavigation.mockReturnValue({ extractedUrl: otraPantalla });
      state.persist(scope, route, { search: 'QA' }, defaults);
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('solqaryn.navigation.v2.7.9.productos')).toBe('{"search":"QA"}');
      currentNavigation.mockReturnValue({ finalUrl: actualizacion });
      state.persist(scope, route, { search: 'QA' }, defaults);
      expect(navigateByUrl).toHaveBeenCalledTimes(1);
      expect(navigateByUrl).toHaveBeenLastCalledWith(destino, { replaceUrl: true });
      currentNavigation.mockReturnValue(null);
      urlDestino = '/productos?search=otra';
      state.persist(scope, route, { search: 'otra' }, defaults);
      expect(navigateByUrl).toHaveBeenCalledTimes(2);
      // Incluso sin navegación en curso, una respuesta tardía no puede
      // llevarnos a la pantalla de un listado que ya no está activo.
      urlDestino = '/clientes?search=tardio';
      state.persist(scope, route, { search: 'tardio' }, defaults);
      expect(navigateByUrl).toHaveBeenCalledTimes(2);
    } finally {
      state.clear(scope);
    }
  });
});


@Component({ standalone: true, template: '<h1>Pantalla de prueba</h1>' })
class PantallaNavegacionQa {}

describe('QA — Menú: estado activo a partir de la navegación completada', () => {
  it('sincroniza el grupo tras subruta inicial, cambio de pantalla y regreso; no mezcla enlaces de inventario', async () => {
    TestBed.configureTestingModule({ providers: [
      provideRouter([
        { path: 'productos/:id/editar', component: PantallaNavegacionQa },
        { path: 'clientes', component: PantallaNavegacionQa },
        { path: 'inventario/movimientos', component: PantallaNavegacionQa },
        { path: 'inventario/transferencias', component: PantallaNavegacionQa }
      ]),
      { provide: PermisosRuntimeService, useValue: { puede: () => true, esAdministrador: () => true } }
    ] });
    const harness = await RouterTestingHarness.create('/productos/42/editar');
    const fixture = TestBed.createComponent(AppNavigationMenuComponent);
    const menu = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const verificar = (grupo: string, ruta: string) => {
      fixture.detectChanges();
      expect(menu.grupoActivo()).toBe(grupo);
      expect(menu.grupoAbierto()).toBe(grupo);
      expect(host.querySelectorAll('button[aria-expanded="true"]')).toHaveLength(1);
      expect(host.querySelector('button[aria-expanded="true"]')?.id).toBe('nav-' + grupo);
      const links = host.querySelectorAll('a[aria-current="page"]');
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute('href')).toBe(ruta);
    };
    verificar('catalogo', '/productos');
    menu.alternarGrupo('operacion');
    fixture.detectChanges();
    expect(menu.grupoAbierto()).toBe('operacion');
    await harness.navigateByUrl('/productos/42/editar?tab=datos');
    expect(menu.grupoAbierto()).toBe('operacion');
    await harness.navigateByUrl('/clientes');
    verificar('operacion', '/clientes');
    await harness.navigateByUrl('/productos/42/editar');
    verificar('catalogo', '/productos');
    await harness.navigateByUrl('/inventario/movimientos');
    verificar('inventario', '/inventario/movimientos');
    await harness.navigateByUrl('/inventario/transferencias?estado=Borrador');
    verificar('inventario', '/inventario/transferencias');
    await harness.navigateByUrl('/inventario/transferencias');
    verificar('inventario', '/inventario/transferencias');
  });
});
