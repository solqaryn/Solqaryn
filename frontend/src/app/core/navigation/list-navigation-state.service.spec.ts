import { ActivatedRoute, DefaultUrlSerializer, Navigation, Router, convertToParamMap } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { TenantContextService } from '../auth/tenant-context.service';
import { ListNavigationStateService, MODULO_DESDE_MENU } from './list-navigation-state.service';

describe('Navegación del menú y filtros de listados en QA', () => {
  const serializer = new DefaultUrlSerializer();
  const defaults = { search: '', marcaId: 0, page: 1 };
  let current: Navigation | null, last: Navigation | null, empresaId: number;
  const route = (params = {}) => ({
    snapshot: { queryParamMap: convertToParamMap(params),
      pathFromRoot: [{ url: [] }, { url: serializer.parse('/productos').root.children['primary'].segments }] }
  }) as unknown as ActivatedRoute;

  const navigation = (trigger: Navigation['trigger'], path: string, fromMenu = true) => ({
    trigger, finalUrl: serializer.parse(path), extras: { state: fromMenu ? { [MODULO_DESDE_MENU]: '/productos' } : {} }
  }) as Navigation;
  const service = () => new ListNavigationStateService({
    currentNavigation: () => current, lastSuccessfulNavigation: () => last, url: '/catalogo',
    serializeUrl: (url: Parameters<DefaultUrlSerializer['serialize']>[0]) => serializer.serialize(url),
    createUrlTree: () => serializer.parse('/productos')
  } as unknown as Router, { isAuthenticated: () => true } as AuthService,
    { contextoVerificado: () => ({ empresaId, usuarioId: 9 }) } as TenantContextService);

  beforeEach(() => {
    sessionStorage.clear();
    current = last = null;
    empresaId = 7;
    sessionStorage.setItem('solqaryn.navigation.v2.7.9.productos', JSON.stringify({ search: 'anterior', marcaId: 3, page: 2 }));
  });

  it('entra por el menú sin parámetros ni filtros guardados', () => {
    current = navigation('imperative', '/productos');
    expect(service().restore('productos', route(), defaults)).toEqual(defaults);
    last = current;
    current = null;
    expect(service().restore('productos', route(), defaults)).toEqual(defaults);
  });

  it('respeta URL explícita al usar Atrás y la vuelta normal desde un detalle', () => {
    current = navigation('popstate', '/productos?marcaId=5');
    expect(service().restore('productos', route({ marcaId: '5' }), defaults)).toEqual({ search: 'anterior', marcaId: 5, page: 2 });
    current = navigation('imperative', '/productos', false);
    expect(service().restore('productos', route(), defaults)).toEqual({ search: 'anterior', marcaId: 3, page: 2 });
  });

  it('no cruza preferencias entre empresas aunque el usuario sea el mismo', () => {
    empresaId = 8;
    expect(service().restore('productos', route(), defaults)).toEqual(defaults);
  });
});
