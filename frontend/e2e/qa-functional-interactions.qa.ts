import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Locator, Page, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import type { ApiResponse, PagedResult } from '../src/app/core/models/api-response.model';
import type { Almacen, AlmacenPagina, TipoAlmacenOpcion } from '../src/app/core/models/almacen.model';
import type { UbicacionAlmacen, UbicacionAlmacenPagina } from '../src/app/core/models/ubicacion-almacen.model';
import type { ReservaInventario } from '../src/app/core/models/reserva-inventario.model';

const apiOrigin = 'http://127.0.0.1:5005';
const frontendOrigin = 'http://127.0.0.1:4200';

// These tests deliberately exercise real mutations ONLY on the disposable database.
if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
    process.env.PLAYWRIGHT_TEST_BASE_URL !== frontendOrigin ||
    process.env.PHASE7_API_URL !== apiOrigin || process.env.E2E_TENANT_ID !== '1' ||
    !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection || '')) {
  throw new Error('Interacciones reales denegadas fuera del runner QA desechable.');
}

function fixtureId(route: string, pattern: RegExp): number {
  const manifest: RouteFixtureManifest = JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST || '{}');
  const fixture = manifest[route];
  if (!fixture || !('url' in fixture)) throw new Error('Fixture persistido ausente para ' + route);
  const match = pattern.exec(fixture.url);
  const id = Number(match?.[1]);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Identidad de fixture no acreditada');
  return id;
}

function credentials() {
  const username = process.env.PHASE7_ADMIN_USERNAME;
  const password = process.env.PHASE7_ADMIN_PASSWORD;
  if (!username || !password) throw new Error('Credenciales efímeras de QA ausentes.');
  return { nombreUsuario: username, password };
}

async function login(page: Page): Promise<void> {
  const login = credentials();
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(login.nombreUsuario);
  await page.locator('input[formcontrolname="password"]').fill(login.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(url => url.pathname !== '/login', { timeout: 20_000 });
}

async function data<T>(response: { ok(): boolean; status(): number; json(): Promise<unknown> }): Promise<T> {
  expect(response.ok(), 'Respuesta API HTTP ' + response.status()).toBe(true);
  const payload = await response.json() as ApiResponse<T>;
  expect(payload.success, 'Contrato API exitoso').toBe(true);
  expect(payload.data).not.toBeNull();
  return payload.data;
}

async function apiAutenticada(): Promise<APIRequestContext> {
  const initial = await apiRequest.newContext({ baseURL: apiOrigin });
  try {
    const auth = await data<{ token: string }>(await initial.post('/auth/login', { data: credentials() }));
    if (!auth.token) throw new Error('Login API sin token');
    const context = await apiRequest.newContext({ baseURL: apiOrigin, extraHTTPHeaders: {
      Authorization: 'Bearer ' + auth.token, 'X-Empresa-Id': '1'
    } });
    try {
      await data(await context.get('/tenant-context/1'));
      return context;
    } catch (error) {
      await context.dispose();
      throw error;
    }
  } finally {
    await initial.dispose();
  }
}

function localApi(url: URL): boolean {
  return ['localhost', '127.0.0.1'].includes(url.hostname) && url.port === '5005';
}

function responseFor(page: Page, path: string, params: Record<string, string | null> = {}, method = 'GET'): Promise<Response> {
  return page.waitForResponse(response => {
    const url = new URL(response.url());
    return localApi(url) && url.pathname === path && response.request().method() === method &&
      Object.entries(params).every(([key, value]) => url.searchParams.get(key) === value);
  });
}

async function selectOption(page: Page, select: Locator, name: string): Promise<void> {
  await expect(select).toBeVisible();
  await expect(select).not.toHaveAttribute('aria-disabled', 'true');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  await page.getByRole('option', { name, exact: true }).click();
  await expect(select).toHaveAttribute('aria-expanded', 'false');
}

function trackWrites(page: Page, path: string): string[] {
  const writes: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (localApi(url) && (url.pathname === path || url.pathname.startsWith(path + '/')) &&
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) writes.push(request.method());
  });
  return writes;
}

test.beforeEach(async ({ page }) => {
  const width = Number(process.env.QA_RESPONSIVE_WIDTHS?.split(',')[0]);
  if (![320, 412, 768, 1920].includes(width)) throw new Error('Grupo de anchos QA no acreditado.');
  await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
  await login(page);
});

test('QA-UI-01 funcional: almacén, confirmación, persistencia, filtros y cancelación', async ({ page }) => {
  test.setTimeout(120_000);
  const api = await apiAutenticada();
  try {
    const id = fixtureId('/almacenes/1/editar', /^\/almacenes\/(\d+)\/editar$/);
    const fixture = await data<Almacen>(await api.get('/almacenes/' + id));
    expect(fixture.id).toBe(id);
    const tipos = await data<TipoAlmacenOpcion[]>(await api.get('/almacenes/tipos'));
    const tipo = tipos.find(item => item.codigo === fixture.tipo);
    if (!tipo) throw new Error('Tipo de almacén acreditado ausente');

    const writes = trackWrites(page, '/almacenes');
    const listado = responseFor(page, '/almacenes');
    await page.goto('/almacenes');
    await data<AlmacenPagina>(await listado);
    await expect(page.locator('table.app-data-table')).toBeVisible();
    const nuevo = page.getByRole('button', { name: 'Nuevo almacén', exact: true });
    await nuevo.click();
    const editor = page.locator('.solqaryn-modal--l');
    await expect(editor.getByRole('heading', { name: 'Nuevo almacén', exact: true })).toBeVisible();
    const guardar = editor.getByRole('button', { name: 'Guardar', exact: true });
    await expect(guardar).toBeDisabled();
    await selectOption(page, editor.locator('mat-select[formcontrolname="sucursalId"]'), fixture.sucursalCodigo + ' · ' + fixture.sucursalNombre);
    await selectOption(page, editor.locator('mat-select[formcontrolname="tipo"]'), tipo.nombre);
    const codigo = 'QAUI-' + (process.env.GITHUB_RUN_ID || 'local') + '-' + Date.now().toString(36).toUpperCase();
    const nombre = 'Almacén prueba funcional ' + codigo;
    await editor.locator('input[formcontrolname="codigo"]').fill(codigo);
    await editor.locator('input[formcontrolname="nombre"]').fill(nombre);
    await expect(guardar).toBeEnabled();

    await guardar.click();
    const confirmacion = page.locator('.solqaryn-modal--s');
    await expect(confirmacion.getByRole('heading', { name: 'Confirmar creación', exact: true })).toBeVisible();
    await confirmacion.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(confirmacion).toHaveCount(0);
    await expect(guardar).toBeEnabled();
    expect(writes).toEqual([]);

    await guardar.click();
    await expect(confirmacion).toBeVisible();
    const creada = responseFor(page, '/almacenes', {}, 'POST');
    await confirmacion.getByRole('button', { name: 'Guardar', exact: true }).click();
    const almacen = await data<Almacen>(await creada);
    expect(almacen.id).toBeGreaterThan(0);
    await expect(editor).toHaveCount(0);
    expect(writes).toEqual(['POST']);
    const persisted = await data<Almacen>(await api.get('/almacenes/' + almacen.id));
    expect(persisted).toMatchObject({ id: almacen.id, codigo, nombre, sucursalId: fixture.sucursalId });

    const buscar = page.getByPlaceholder('Código, nombre o sucursal');
    const filtrada = responseFor(page, '/almacenes', { buscar: codigo, pagina: '1' });
    await buscar.fill(codigo);
    const filtered = await data<AlmacenPagina>(await filtrada);
    expect(filtered.items.map(item => item.id)).toContain(almacen.id);
    const row = page.locator('table.app-data-table tbody tr').filter({ hasText: codigo });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(nombre);

    const editar = row.getByRole('button', { name: 'Editar ' + nombre, exact: true });
    await editar.click();
    await expect(editor.getByRole('heading', { name: 'Editar almacén', exact: true })).toBeVisible();
    const campo = editor.locator('input[formcontrolname="nombre"]');
    await expect(campo).toHaveValue(nombre);
    await campo.fill('Cambio cancelado');
    await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(editar).toBeFocused();
    expect(writes).toEqual(['POST']);
    expect(await data<Almacen>(await api.get('/almacenes/' + almacen.id))).toMatchObject({ nombre });

    const emptyCode = codigo + '-NO-EXISTE';
    const vacia = responseFor(page, '/almacenes', { buscar: emptyCode, pagina: '1' });
    await buscar.fill(emptyCode);
    expect((await data<AlmacenPagina>(await vacia)).total).toBe(0);
    await expect(page.getByText('No hay almacenes que coincidan con los filtros.')).toBeVisible();
    const recuperada = responseFor(page, '/almacenes', { buscar: codigo, pagina: '1' });
    await buscar.fill(codigo);
    expect((await data<AlmacenPagina>(await recuperada)).items.map(item => item.id)).toContain(almacen.id);
    await expect(row).toBeVisible();

    // Material paginator has its own touch target over the internal arrow.
    // Use the accessible combobox's native keyboard interaction, not a forced click.
    const selectorTamano = page.locator('mat-paginator').getByRole('combobox');
    await expect(selectorTamano).toBeVisible();
    await expect(selectorTamano).not.toHaveAttribute('aria-disabled', 'true');
    await selectorTamano.focus();
    await expect(selectorTamano).toBeFocused();
    await selectorTamano.press('Enter');
    await expect(selectorTamano).toHaveAttribute('aria-expanded', 'true');
    const panelId = await selectorTamano.getAttribute('aria-controls');
    if (!panelId) throw new Error('El paginador abierto no declara su panel accesible.');
    const opcionesTamano = page.getByRole('listbox').and(page.locator('.mat-mdc-select-panel'));
    await expect(opcionesTamano).toHaveCount(1);
    await expect(opcionesTamano).toHaveAttribute('id', panelId);
    const opcion25 = opcionesTamano.getByRole('option', { name: '25', exact: true });
    await expect(opcion25).toBeVisible();
    const [respuestaPagina] = await Promise.all([
      responseFor(page, '/almacenes', { buscar: codigo, pagina: '1', tamanoPagina: '25' }),
      opcion25.click()
    ]);
    const pagina = await data<AlmacenPagina>(respuestaPagina);
    expect(pagina.tamanoPagina).toBe(25);
    expect(pagina.items.map(item => item.id)).toContain(almacen.id);
    await expect(opcionesTamano).toHaveCount(0);
    await expect(row).toBeVisible();
    await expect(selectorTamano).toContainText('25');
    await expect(selectorTamano).toHaveAttribute('aria-expanded', 'false');
    const limpia = responseFor(page, '/almacenes', { buscar: null, pagina: '1', tamanoPagina: '10' });
    await page.getByRole('button', { name: 'Limpiar', exact: true }).click();
    await data<AlmacenPagina>(await limpia);
    await expect(buscar).toHaveValue('');
    expect(writes).toEqual(['POST']);
  } finally {
    await api.dispose();
  }
});

test('QA-UI-01 funcional: ubicaciones y catálogo de padres vinculado al almacén', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await apiAutenticada();
  try {
    const id = fixtureId('/ubicaciones-almacen/1/editar', /^\/ubicaciones-almacen\/(\d+)\/editar$/);
    const fixture = await data<UbicacionAlmacen>(await api.get('/ubicaciones-almacen/' + id));
    expect(fixture.id).toBe(id);
    expect(fixture.ubicacionPadreId ?? null).toBeNull();
    const writes = trackWrites(page, '/ubicaciones-almacen');
    const inicial = responseFor(page, '/ubicaciones-almacen');
    await page.goto('/ubicaciones-almacen');
    await data<UbicacionAlmacenPagina>(await inicial);
    const almacen = page.getByRole('combobox', { name: 'Almacén', exact: true });
    const padre = page.getByRole('combobox', { name: 'Nivel / padre', exact: true });
    await expect(padre).toHaveAttribute('aria-disabled', 'true');
    const filtrada = responseFor(page, '/ubicaciones-almacen', { almacenId: String(fixture.almacenId) });
    const catalogo = responseFor(page, '/ubicaciones-almacen/activas', { almacenId: String(fixture.almacenId) });
    await selectOption(page, almacen, fixture.almacenCodigo + ' · ' + fixture.almacenNombre);
    const rows = await data<UbicacionAlmacenPagina>(await filtrada);
    expect(rows.items.map(item => item.id)).toContain(id);
    expect(rows.items.every(item => item.almacenId === fixture.almacenId)).toBe(true);
    const padres = await data<UbicacionAlmacen[]>(await catalogo);
    expect(padres.map(item => item.id)).toContain(id);
    expect(padres.every(item => item.almacenId === fixture.almacenId)).toBe(true);
    const raiz = responseFor(page, '/ubicaciones-almacen', { almacenId: String(fixture.almacenId), soloRaiz: 'true' });
    await selectOption(page, padre, 'Solo raíz');
    const roots = await data<UbicacionAlmacenPagina>(await raiz);
    expect(roots.items.map(item => item.id)).toContain(id);
    expect(roots.items.every(item => item.ubicacionPadreId == null)).toBe(true);
    await expect(page.locator('table.app-data-table tbody tr').filter({ hasText: fixture.codigo })).toBeVisible();
    const limpia = responseFor(page, '/ubicaciones-almacen', { almacenId: null, ubicacionPadreId: null, soloRaiz: null });
    await page.getByRole('button', { name: 'Limpiar', exact: true }).click();
    await data<UbicacionAlmacenPagina>(await limpia);
    await expect(padre).toHaveAttribute('aria-disabled', 'true');

    // The alternate key (AlmacenId, Id) makes the owner warehouse immutable.
    // Editing other fields must remain possible; navigation must not write.
    await page.goto('/ubicaciones-almacen/' + id + '/editar');
    await expect(page.getByRole('heading', { name: 'Editar ubicación', exact: true })).toBeVisible();
    const selectorAlmacen = page.locator('mat-select[formcontrolname="almacenId"]');
    await expect(selectorAlmacen).toContainText(fixture.almacenCodigo);
    await expect(selectorAlmacen).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('input[formcontrolname="codigo"]')).toHaveValue(fixture.codigo);
    await expect(page.locator('input[formcontrolname="nombre"]')).toBeEditable();
    expect(writes).toEqual([]);
  } finally {
    await api.dispose();
  }
});

test('QA-UI-01 funcional: reservas, búsqueda real y rechazo local del rango inválido', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await apiAutenticada();
  try {
    const id = fixtureId('/inventario/reservas/1', /^\/inventario\/reservas\/(\d+)$/);
    const fixture = await data<ReservaInventario>(await api.get('/reservas-inventario/' + id));
    expect(fixture.id).toBe(id);
    expect(fixture.numero).toBeTruthy();
    const writes = trackWrites(page, '/reservas-inventario');
    let consultas = 0;
    page.on('request', request => {
      const url = new URL(request.url());
      if (localApi(url) && url.pathname === '/reservas-inventario' && request.method() === 'GET') consultas++;
    });
    const inicial = responseFor(page, '/reservas-inventario');
    await page.goto('/inventario/reservas');
    await data<PagedResult<ReservaInventario>>(await inicial);
    const buscar = page.locator('input[name="busqueda"]');
    await buscar.fill(fixture.numero);
    const filtrada = responseFor(page, '/reservas-inventario', { busqueda: fixture.numero, page: '1' });
    await page.getByRole('button', { name: 'Filtrar', exact: true }).click();
    const rows = await data<PagedResult<ReservaInventario>>(await filtrada);
    expect(rows.items.map(item => item.id)).toContain(id);
    await expect(page.locator('table.app-data-table tbody tr').filter({ hasText: fixture.numero })).toBeVisible();

    const prev = consultas;
    await page.locator('input[name="expiraDesde"]').fill('2026-11-30T18:00');
    await page.locator('input[name="expiraHasta"]').fill('2026-11-29T08:00');
    await page.getByRole('button', { name: 'Filtrar', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'no puede ser posterior' })).toBeVisible();
    await expect(page.locator('mat-paginator')).toHaveCount(0);
    expect(consultas).toBe(prev);
    const limpia = responseFor(page, '/reservas-inventario', { busqueda: null, expiraDesde: null, expiraHasta: null, page: '1' });
    await page.getByRole('button', { name: 'Limpiar', exact: true }).click();
    await data<PagedResult<ReservaInventario>>(await limpia);
    await expect(buscar).toHaveValue('');
    await expect(page.locator('input[name="expiraDesde"]')).toHaveValue('');
    await expect(page.locator('input[name="expiraHasta"]')).toHaveValue('');
    await expect(page.getByRole('alert').filter({ hasText: 'no puede ser posterior' })).toHaveCount(0);
    expect(writes).toEqual([]);
  } finally {
    await api.dispose();
  }
});


// Fault injection is restricted to the exact GET being exercised, on the
// disposable CI origin already enforced above. Login, permissions, initial
// data and the final retry are real. Never intercept a business write.
const stateCases = [
  { path: '/productos', api: '/productos', param: 'search', placeholder: '',
    key: 'nombre', region: 'Tabla de productos', loading: 'Cargando productos',
    error: 'No fue posible cargar los productos', empty: 'No se encontraron productos con los filtros seleccionados.', submit: false, seeded: true },
  { path: '/sucursales', api: '/sucursales', param: 'buscar', placeholder: 'Código, nombre, dirección, teléfono o correo',
    key: 'codigo', region: 'Tabla de sucursales', loading: 'Cargando sucursales',
    error: 'No fue posible cargar las sucursales', empty: 'No hay sucursales que coincidan con los filtros.', submit: false, seeded: true },
  { path: '/almacenes', api: '/almacenes', param: 'buscar', placeholder: 'Código, nombre o sucursal',
    key: 'codigo', region: 'Tabla de almacenes', loading: 'Cargando almacenes',
    error: 'No fue posible cargar los almacenes', empty: 'No hay almacenes que coincidan con los filtros.', submit: false, seeded: true },
  { path: '/ubicaciones-almacen', api: '/ubicaciones-almacen', param: 'buscar', placeholder: 'Código, nombre, almacén o padre',
    key: 'codigo', region: 'Tabla de ubicaciones-almacen', loading: 'Cargando ubicaciones internas',
    error: 'No fue posible cargar las ubicaciones', empty: 'No hay ubicaciones que coincidan con los filtros.', submit: false, seeded: true },
  { path: '/inventario/reservas', api: '/reservas-inventario', param: 'busqueda', placeholder: 'Número de reserva',
    key: 'numero', region: 'reservas', loading: 'Cargando reservas',
    error: 'No se pudieron cargar las reservas.', empty: 'No se encontraron reservas', submit: true, seeded: true },
  { path: '/asientos-contables', api: '/asientos-contables', param: 'numero', placeholder: 'Número de asiento',
    key: 'numero', region: 'Tabla de asientos contables', loading: 'Cargando asientos contables',
    error: 'No fue posible cargar los asientos contables', empty: 'No hay asientos contables que coincidan con los filtros.', submit: false, seeded: false }
] as const;

for (const config of stateCases) {
  test('QA-UI-01 estados internos: carga, errores y reintento real ' + config.path, async ({ page }) => {
    test.setTimeout(90_000);
    const writes = trackWrites(page, config.api);
    const initial = responseFor(page, config.api);
    await page.goto(config.path);
    const baseline = await data<{ items: Record<string, unknown>[] }>(await initial);
    expect(Array.isArray(baseline.items)).toBe(true);
    const main = page.locator('main');
    const table = main.getByRole('region', { name: config.region, exact: true });
    const first = baseline.items.find(item => typeof item[config.key] === 'string' && String(item[config.key]).trim().length > 0);
    if (config.seeded) expect(first, 'Registro de fixture persistido').toBeDefined();
    const needle = first ? String(first[config.key]) : 'QA-UI-01-SIN-RESULTADOS';
    if (first) {
      await expect(table.getByRole('row').filter({ hasText: needle }).first()).toBeVisible();
    }
    const input = config.path === '/productos' ? main.getByRole('textbox', { name: 'Buscar productos', exact: true }) : main.getByPlaceholder(config.placeholder, { exact: true });
    const loading = main.getByRole('status').filter({ hasText: config.loading });
    const error = main.getByRole('alert').filter({ hasText: config.error });
    const empty = main.getByText(config.empty, { exact: true });
    const matches = (url: URL) => localApi(url) && url.pathname === config.api && url.searchParams.get(config.param) === needle;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let faults = 0;
    await page.route(matches, async route => {
      if (route.request().method() !== 'GET') {
        await route.continue();
        return;
      }
      faults++;
      if (faults === 1) await hold;
      const body = JSON.stringify({ success: false, data: null, message: '', errors: [] });
      await route.fulfill({
        status: faults === 1 ? 503 : 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
        body
      });
    });
    try {
      const started = page.waitForRequest(request => request.method() === 'GET' && matches(new URL(request.url())));
      const transportError = responseFor(page, config.api, { [config.param]: needle });
      await input.fill(needle);
      if (config.submit) await main.getByRole('button', { name: 'Filtrar', exact: true }).click();
      await started;
      await expect(loading).toBeVisible();
      await expect(loading).toHaveAttribute('aria-busy', 'true');
      await expect(table).toHaveCount(0);
      await expect(empty).toHaveCount(0);
      release();
      expect((await transportError).status()).toBe(503);
      await expect(error).toBeVisible();
      await expect(loading).toHaveCount(0);
      await expect(table).toHaveCount(0);
      await expect(empty).toHaveCount(0);
      if (config.path !== '/asientos-contables') await expect(main.locator('mat-paginator')).toHaveCount(0);
      await expect(input).toHaveValue(needle);

      const logicalError = responseFor(page, config.api, { [config.param]: needle });
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const rejected = await logicalError;
      expect(rejected.status()).toBe(200);
      expect((await rejected.json()).success).toBe(false);
      await expect(error).toBeVisible();
      await expect(table).toHaveCount(0);
      await expect(empty).toHaveCount(0);
      if (config.path !== '/asientos-contables') await expect(main.locator('mat-paginator')).toHaveCount(0);
      expect(faults).toBe(2);

      // The recovery must use the real API with the same filter and tenant,
      // not a mocked success or a page reload that loses the filter.
      await page.unroute(matches);
      const recovered = responseFor(page, config.api, { [config.param]: needle });
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const response = await recovered;
      const pageData = await data<{ items: Record<string, unknown>[] }>(response);
      const headers = await response.request().allHeaders();
      expect(headers['x-empresa-id']).toBe('1');
      expect(headers.authorization).toMatch(/^Bearer /);
      await expect(error).toHaveCount(0);
      await expect(loading).toHaveCount(0);
      await expect(input).toHaveValue(needle);
      if (first) {
        expect(pageData.items.some(item => item[config.key] === needle)).toBe(true);
        await expect(table.getByRole('row').filter({ hasText: needle }).first()).toBeVisible();
      } else {
        expect(pageData.items).toEqual([]);
        await expect(empty).toBeVisible();
      }
      await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      expect(writes).toEqual([]);
    } finally {
      release();
      await page.unroute(matches);
    }
  });
}

const localListStates = [
  { path: '/tipo-clientes', region: 'Tabla de tipo-clientes', loading: 'Cargando clasificaciones',
    error: 'No fue posible cargar las clasificaciones', empty: 'No hay clasificaciones que coincidan con los filtros.' },
  { path: '/descuentos', region: 'Tabla de descuentos', loading: 'Cargando descuentos',
    error: 'No fue posible cargar los descuentos', empty: 'No hay descuentos que coincidan con los filtros.' },
  { path: '/impuestos', region: 'Tabla de impuestos', loading: 'Cargando impuestos',
    error: 'No fue posible cargar los impuestos', empty: 'No hay impuestos que coincidan con los filtros.' },
  { path: '/metodos-pago', region: 'Tabla de métodos de pago', loading: 'Cargando métodos de pago',
    error: 'No fue posible cargar los métodos de pago', empty: 'No hay métodos de pago que coincidan con los filtros.' },
  { path: '/clientes', region: 'Tabla de clientes', loading: 'Cargando clientes',
    error: 'No fue posible cargar los clientes', empty: 'No hay clientes que coincidan con los filtros.' },
  { path: '/proveedores', region: 'Tabla de proveedores', loading: 'Cargando proveedores',
    error: 'No fue posible cargar los proveedores', empty: 'No hay proveedores que coincidan con los filtros.' },
  { path: '/categorias', region: 'Tabla de categorias', loading: 'Cargando categorías',
    error: 'No fue posible cargar las categorías', empty: 'No hay categorías que coincidan con los filtros.' }
] as const;

for (const config of localListStates) {
  test('QA-UI-01 estados internos: listado local, rechazo y recuperación ' + config.path, async ({ page }) => {
    test.setTimeout(90_000);
    const id = config.path === '/metodos-pago' ? null : fixtureId(config.path + '/1/editar', new RegExp('^' + config.path + '/(\\d+)/editar$'));
    const writes = trackWrites(page, config.path);
    const main = page.locator('main');
    const table = main.getByRole('region', { name: config.region, exact: true });
    const loading = main.getByRole('status').filter({ hasText: config.loading });
    const error = main.getByRole('alert').filter({ hasText: config.error });
    const empty = main.getByText(config.empty, { exact: true });
    const filter = main.getByRole('textbox', { name: config.path === '/clientes' ? 'Buscar clientes' : ['/tipo-clientes', '/metodos-pago'].includes(config.path) ? 'Buscar por nombre o código' : 'Buscar por nombre', exact: true });
    const needle = 'QA-UI-01-NO-EXISTE';
    const matches = (url: URL) => localApi(url) && url.pathname === config.path;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let faults = 0;
    await page.route(matches, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      const attempt = ++faults;
      if (attempt === 1) await hold;
      const body = attempt === 3
        ? { success: true, data: {}, message: '', errors: [] }
        : { success: false, data: null, message: '', errors: [] };
      await route.fulfill({ status: attempt === 1 ? 503 : 200, contentType: 'application/json',
        headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
        body: JSON.stringify(body) });
    });
    try {
      const rejected = responseFor(page, config.path);
      await page.goto(config.path, { waitUntil: 'domcontentloaded' });
      await expect(loading).toBeVisible();
      await expect(loading).toHaveAttribute('aria-busy', 'true');
      await expect(table).toHaveCount(0);
      if (config.path === '/clientes') await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled();
      await filter.fill(needle);
      release();
      expect((await rejected).status()).toBe(503);
      await expect(error).toBeVisible();
      await expect(table).toHaveCount(0);
      await expect(empty).toHaveCount(0);
      for (const expected of [false, true]) {
        const failure = responseFor(page, config.path);
        await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
        const response = await failure;
        expect(response.status()).toBe(200);
        expect((await response.json()).success).toBe(expected);
        await expect(error).toBeVisible();
        await expect(table).toHaveCount(0);
        await expect(empty).toHaveCount(0);
        await expect(filter).toHaveValue(needle);
      }
      expect(faults).toBe(3);
      await page.unroute(matches);
      const recovered = responseFor(page, config.path);
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const response = await recovered;
      const rows = await data<{ id: number; nombre: string }[]>(response);
      const fixture = id === null ? rows.find(row => row.id > 0 && !!row.nombre) : rows.find(row => row.id === id);
      expect(fixture, 'Registro persistido del entorno desechable').toBeDefined();
      const headers = await response.request().allHeaders();
      expect(headers['x-empresa-id']).toBe('1');
      expect(headers.authorization).toMatch(/^Bearer /);
      await expect(error).toHaveCount(0);
      await expect(loading).toHaveCount(0);
      await expect(filter).toHaveValue(needle);
      await expect(empty).toBeVisible();
      await filter.fill(fixture!.nombre);
      await expect(table.getByRole('row').filter({ hasText: fixture!.nombre }).first()).toBeVisible();
      await expect(empty).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      expect(writes).toEqual([]);
    } finally {
      release();
      await page.unroute(matches);
    }
  });
}

for (const catalogo of ['colores', 'tallas', 'marcas', 'modelos'] as const) {
  test('QA-UI-01 estados internos: catálogo administrativo ' + catalogo, async ({ page }) => {
    test.setTimeout(90_000);
    const path = '/' + catalogo;
    const writes = trackWrites(page, path);
    const initial = responseFor(page, path);
    await page.goto(path);
    const baseline = await data<{ id: number; nombre: string }[]>(await initial);
    expect(Array.isArray(baseline)).toBe(true);
    const main = page.locator('main');
    const table = main.getByRole('region', { name: 'Tabla de ' + catalogo, exact: true });
    const input = main.getByPlaceholder('Buscar en ' + catalogo, { exact: true });
    const loading = main.getByRole('status').filter({ hasText: 'Cargando ' + catalogo });
    const error = main.getByRole('alert').filter({ hasText: 'No fue posible cargar ' + catalogo });
    const empty = main.getByText('No hay ' + catalogo + ' que coincidan con los filtros.', { exact: true });
    const needle = baseline.find(row => row.id > 0 && !!row.nombre)?.nombre || 'QA-UI-01-SIN-RESULTADOS';
    await expect(table).toBeVisible();
    const matches = (url: URL) => localApi(url) && url.pathname === path && url.searchParams.get('buscar') === needle;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let faults = 0;
    await page.route(matches, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      const attempt = ++faults;
      if (attempt === 1) await hold;
      await route.fulfill({ status: attempt === 1 ? 503 : 200, contentType: 'application/json',
        headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
        body: JSON.stringify({ success: attempt === 3, data: attempt === 3 ? {} : null, message: '', errors: [] }) });
    });
    try {
      const failed = responseFor(page, path, { buscar: needle });
      await input.fill(needle);
      await expect(loading).toBeVisible();
      await expect(loading).toHaveAttribute('aria-busy', 'true');
      await expect(table).toHaveCount(0);
      release();
      expect((await failed).status()).toBe(503);
      await expect(error).toBeVisible();
      for (const expected of [false, true]) {
        const response = responseFor(page, path, { buscar: needle });
        await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
        const rejected = await response;
        expect(rejected.status()).toBe(200);
        expect((await rejected.json()).success).toBe(expected);
        await expect(error).toBeVisible();
        await expect(table).toHaveCount(0);
        await expect(empty).toHaveCount(0);
      }
      expect(faults).toBe(3);
      await page.unroute(matches);
      const recovered = responseFor(page, path, { buscar: needle });
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const response = await recovered;
      const rows = await data<{ id: number; nombre: string }[]>(response);
      const headers = await response.request().allHeaders();
      expect(headers['x-empresa-id']).toBe('1');
      expect(headers.authorization).toMatch(/^Bearer /);
      await expect(error).toHaveCount(0);
      await expect(input).toHaveValue(needle);
      await expect(table).toBeVisible();
      if (baseline.some(row => row.nombre === needle)) {
        expect(rows.some(row => row.nombre === needle)).toBe(true);
        await expect(table.getByRole('row').filter({ hasText: needle }).first()).toBeVisible();
      } else {
        expect(rows).toEqual([]);
        await expect(empty).toBeVisible();
      }
      const noMatch = 'QA-UI-01-AUSENTE-VERIFICADO';
      const vacia = responseFor(page, path, { buscar: noMatch });
      await input.fill(noMatch);
      expect(await data(await vacia)).toEqual([]);
      await expect(empty).toBeVisible();
      await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      expect(writes).toEqual([]);
    } finally {
      release();
      await page.unroute(matches);
    }
  });
}
