import { QA_CLOSURE_READER, QA_CATALOG_DENIED, QA_CATALOG_ACTIONS, qaCatalogActionUser, QA_LOTE02_ROLES, qaLote02User, qaLote02Grants } from './qa-closure-reader';
import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Locator, Page, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import type { ApiResponse, PagedResult } from '../src/app/core/models/api-response.model';
import type { Almacen, AlmacenPagina, TipoAlmacenOpcion } from '../src/app/core/models/almacen.model';
import type { UbicacionAlmacen, UbicacionAlmacenPagina } from '../src/app/core/models/ubicacion-almacen.model';
import type { ReservaInventario } from '../src/app/core/models/reserva-inventario.model';
import type { Cliente } from '../src/app/core/models/cliente.model';
import type { Producto } from '../src/app/core/models/producto.model';
import type { CuentaContable } from '../src/app/core/models/cuenta-contable.model';
import type { PeriodoContable } from '../src/app/core/models/periodo-contable.model';
import type { RegistroAuditoria } from '../src/app/core/models/auditoria.model';
import type { OrdenCompra } from '../src/app/core/models/orden-compra.model';
import type { RecepcionCompra } from '../src/app/core/models/recepcion-compra.model';
import type { Proveedor } from '../src/app/core/models/proveedor.model';
import { GRUPOS_NAVEGACION } from '../src/app/shared/navigation/app-navigation-menu.config';

// Functional cases share the same disposable SQL fixture. Serialize the cases in this
// file; the independent read-only responsive sweep remains parallel across files/groups.
test.describe.configure({ mode: 'default' });

const apiOrigin = 'http://127.0.0.1:5005';
const frontendOrigin = 'http://127.0.0.1:4200';

// Abrir un formulario no debe pedir confirmación; la escritura sí.
async function comprobarAperturaDirecta(page: Page, _editar: boolean): Promise<void> {
  await expect(page.locator('app-alert-dialog').getByRole('heading', { name: /Abrir edición|Abrir formulario de alta/ })).toHaveCount(0);
}

async function aceptarDescarteInstitucional(page: Page): Promise<void> {
  const alerta = page.locator('.solqaryn-modal--s');
  await expect(alerta.getByRole('heading', { name: 'Descartar cambios', exact: true })).toBeVisible();
  await alerta.getByRole('button', { name: 'Descartar cambios', exact: true }).click();
  await expect(alerta).toHaveCount(0);
}


async function aceptarGuardadoC4(page: Page, editar: boolean): Promise<void> {
  const alerta = page.locator('app-alert-dialog');
  await expect(alerta.getByRole('heading', { name: editar ? 'Confirmar cambios' : 'Confirmar creación', exact: true })).toBeVisible();
  await alerta.getByRole('button', { name: editar ? 'Guardar cambios' : 'Crear', exact: true }).click();
}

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

async function login(page: Page, nombreUsuario = process.env.PHASE7_BROWSER_ADMIN_USERNAME ?? credentials().nombreUsuario): Promise<void> {
  const login = { ...credentials(), nombreUsuario };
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

async function apiAutenticada(empresaId = 1, usuario = credentials().nombreUsuario): Promise<APIRequestContext> {
  if (!Number.isSafeInteger(empresaId) || empresaId <= 0) throw new Error('Empresa de QA inválida.');
  const initial = await apiRequest.newContext({ baseURL: apiOrigin });
  try {
    const auth = await data<{ token: string }>(await initial.post('/auth/login', { data: { ...credentials(), nombreUsuario: usuario } }));
    if (!auth.token) throw new Error('Login API sin token');
    const context = await apiRequest.newContext({ baseURL: apiOrigin, extraHTTPHeaders: {
      Authorization: 'Bearer ' + auth.token, 'X-Empresa-Id': String(empresaId)
    } });
    try {
      const verified = await data<{ empresaId: number; esAdministrador: boolean }>(await context.get('/tenant-context/' + empresaId));
      if (verified.empresaId !== empresaId || ([QA_CLOSURE_READER, QA_CATALOG_DENIED, ...QA_CATALOG_ACTIONS.map(qaCatalogActionUser)].includes(usuario) && verified.esAdministrador !== false)) {
        throw new Error('Contexto de QA no acreditado.');
      }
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

async function comprobarFocoModal(page: Page, dialog: Locator): Promise<void> {
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/\S/);
  const dentro = () => dialog.evaluate(el => el.contains(document.activeElement));
  await expect.poll(dentro).toBe(true);
  await page.keyboard.press('Tab');
  await expect.poll(dentro).toBe(true);
  await page.keyboard.press('Shift+Tab');
  await expect.poll(dentro).toBe(true);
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
    await comprobarAperturaDirecta(page, false);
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
    await comprobarAperturaDirecta(page, true);
    await expect(editor.getByRole('heading', { name: 'Editar almacén', exact: true })).toBeVisible();
    const campo = editor.locator('input[formcontrolname="nombre"]');
    await expect(campo).toHaveValue(nombre);
    await campo.fill('Cambio cancelado');
    const cancelarAlmacen = editor.getByRole('button', { name: 'Cancelar', exact: true });
    await cancelarAlmacen.hover();
    const tooltipCancelar = page.locator('.mat-mdc-tooltip-surface').filter({ hasText: /^Cancelar$/ });
    await expect(tooltipCancelar).toBeVisible();
    await expect(tooltipCancelar).toHaveCSS('pointer-events', 'none');
    await cancelarAlmacen.click();
    await aceptarDescarteInstitucional(page);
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
  { path: '/roles', region: 'Tabla de roles', loading: 'Cargando roles',
    error: 'No fue posible cargar los roles', empty: 'No hay roles que coincidan con los filtros.' },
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

/** Las filas de estos casos se crean por API real en la BD desechable protegida
 * por el gate de este archivo; nunca se usan fixtures sintéticos en el navegador.
 * Un prefijo por caso evita colisiones entre workers y datos del barrido previo. */
function tableFixturePrefix(kind: string): string {
  return 'QAUI2-' + kind + '-' + (process.env.GITHUB_RUN_ID || 'CI') + '-' +
    Date.now().toString(36).toUpperCase() + '-';
}

async function choosePageSize25(page: Page): Promise<void> {
  const select = page.locator('mat-paginator').getByRole('combobox');
  await expect(select).toBeVisible();
  await expect(select).not.toHaveAttribute('aria-disabled', 'true');
  await select.focus();
  await select.press('Enter');
  await expect(select).toHaveAttribute('aria-expanded', 'true');
  const panelId = await select.getAttribute('aria-controls');
  if (!panelId) throw new Error('Paginador sin panel accesible');
  const panel = page.getByRole('listbox').and(page.locator('.mat-mdc-select-panel'));
  await expect(panel).toHaveCount(1);
  await expect(panel).toHaveAttribute('id', panelId);
  await panel.getByRole('option', { name: '25', exact: true }).click();
  await expect(select).toContainText('25');
  await expect(select).toHaveAttribute('aria-expanded', 'false');
}

async function expectTableNames(table: Locator, column: number, expected: string[]): Promise<void> {
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(expected.length);
  await expect(rows.locator('td:nth-child(' + column + ')')).toHaveText(expected);
}

async function expectOwnTableScroll(page: Page, table: Locator): Promise<void> {
  await expect(table).toBeVisible();
  expect(await table.evaluate(el => {
    const style = getComputedStyle(el);
    return el.tabIndex === 0 && ['auto', 'scroll'].includes(style.overflowX) &&
      el.getBoundingClientRect().width <= document.documentElement.clientWidth + 2;
  }), 'Tabla poblada con scroll accesible dentro del viewport').toBe(true);
  await expect.poll(() => page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
    document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await expect(table.locator('mat-paginator')).toHaveCount(0);
  await expect(page.locator('mat-paginator')).toHaveCount(1);
}

test('QA-UI-01 punto 2: clientes poblados, paginación, orden y CSV completo', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await apiAutenticada();
  try {
    const prefix = tableFixturePrefix('CLI');
    const tipoClienteId = fixtureId('/tipo-clientes/1/editar', /^\/tipo-clientes\/(\d+)\/editar$/);
    const created: Cliente[] = [];
    const phone = JSON.parse(process.env.QA_FIXTURE_PHONE || '{}');
    expect(phone.id).toBeGreaterThan(0); expect(phone.revision).toBeGreaterThan(0);
    for (let i = 1; i <= 12; i++) {
      const suffix = String(i).padStart(2, '0');
      const nombre = prefix + suffix;
      const correo = (nombre.toLowerCase() + '@example.invalid');
      const row = await data<Cliente>(await api.post('/clientes', {
        headers: { 'Idempotency-Key': nombre },
        data: { nombre, correo, telefonoEntrada: { reglaId: phone.id, revision: phone.revision, valor: '20255501' + suffix }, tipoClienteId, activo: true }
      }));
      expect(row.id).toBeGreaterThan(0);
      expect(row.nombre).toBe(nombre);
      expect(row.telefono).toBe('+120255501' + suffix);
      created.push(row);
    }
    const all = await data<Cliente[]>(await api.get('/clientes'));
    const persisted = all.filter(c => c.nombre.startsWith(prefix)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    expect(persisted.map(c => c.id)).toEqual(created.map(c => c.id));
    expect(persisted).toHaveLength(12);
    expect(persisted.every(c => c.activo && c.tipoClienteId === tipoClienteId)).toBe(true);
    const names = persisted.map(c => c.nombre);
    const writes = trackWrites(page, '/clientes');
    const initial = responseFor(page, '/clientes');
    await page.goto('/clientes');
    const browserRows = await data<Cliente[]>(await initial);
    expect(browserRows.filter(c => c.nombre.startsWith(prefix)).map(c => c.id).sort((a, b) => a - b))
      .toEqual(created.map(c => c.id).sort((a, b) => a - b));
    const main = page.locator('main');
    const table = main.getByRole('region', { name: 'Tabla de clientes', exact: true });
    const input = main.getByRole('textbox', { name: 'Buscar clientes', exact: true });
    await input.fill(prefix);
    await expectTableNames(table, 1, names.slice(0, 10));
    await expect(table.locator('thead th')).toHaveCount(9);
    await expect(table.locator('tbody tr').first().locator('td')).toHaveCount(9);
    await expect(table.locator('tbody tr').first().locator('td').nth(1)).toHaveText(persisted[0].telefono!);
    await expect(table.locator('tbody tr').first().locator('td').nth(3)).toHaveText(persisted[0].correo!);
    await expect(table.locator('tbody tr').first().locator('td').nth(4)).toHaveText(persisted[0].tipoClienteNombre);
    await expect(table.locator('tbody tr').first().locator('td').nth(5)).toHaveText(String(persisted[0].totalVentas));
    await expect(main.locator('.results-summary')).toContainText('12 clientes');
    const paginator = main.locator('mat-paginator');
    const range = paginator.locator('.mat-mdc-paginator-range-label');
    const next = paginator.getByRole('button', { name: 'Página siguiente', exact: true });
    const prev = paginator.getByRole('button', { name: 'Página anterior', exact: true });
    await expect(range).toHaveText('1–10 de 12');
    await expect(prev).toBeDisabled();
    await next.click();
    await expectTableNames(table, 1, names.slice(10));
    await expect(range).toHaveText('11–12 de 12');
    await expect(next).toBeDisabled();
    await prev.click();
    await expectTableNames(table, 1, names.slice(0, 10));
    await table.getByRole('columnheader', { name: 'Nombre', exact: true }).click();
    const descending = [...names].reverse();
    await expectTableNames(table, 1, descending.slice(0, 10));
    // Exportar desde la primera página debe incluir las doce filas filtradas.
    const exportar = main.getByRole('button', { name: 'Exportar CSV', exact: true });
    await exportar.click();
    const confirmacionCSV=page.locator('app-alert-dialog');
    await expect(confirmacionCSV.getByRole('heading',{name:'Confirmar exportación de clientes',exact:true})).toBeVisible();
    const downloaded=page.waitForEvent('download');
    await confirmacionCSV.getByRole('button',{name:'Exportar CSV',exact:true}).click();
    const download = await downloaded;
    expect(download.suggestedFilename()).toMatch(/^clientes-segmentacion-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(await download.failure()).toBeNull();
    const stream = await download.createReadStream();
    if (!stream) throw new Error('CSV no disponible');
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const csv = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '');
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('"Nombre","Telefono","Identidad/RTN","Correo","Direccion","Clasificacion","Estado","Ventas","Total vendido"');
    expect(lines.slice(1)).toHaveLength(12);
    const csvCell = (value: string) => {
      const seguro = /^[\t\r\n]|^[\s\u0000-\u001f\u007f]*[=+\-@]/u.test(value) ? "'" + value : value;
      return '"' + seguro.replace(/"/g, '""') + '"';
    };
    const expected = [...persisted].reverse().map(c => [
      c.nombre, c.telefono ?? '', c.identidadORTN ?? '', c.correo ?? '', c.direccion ?? '',
      c.tipoClienteNombre, c.activo ? 'Activo' : 'Inactivo', String(c.totalVentas), c.totalVendido.toFixed(2)
    ].map(csvCell).join(','));
    expect(lines.slice(1)).toEqual(expected);
    await choosePageSize25(page);
    await expectTableNames(table, 1, descending);
    await expect(range).toHaveText('1–12 de 12');
    await expect(next).toBeDisabled();
    await expectOwnTableScroll(page, table);
    expect(writes).toEqual([]);
  } finally {
    await api.dispose();
  }
});

test('QA-UI-01 punto 2: productos poblados, páginas reales, orden y valores persistidos', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await apiAutenticada();
  try {
    const prefix = tableFixturePrefix('PRO');
    const almacenId = fixtureId('/almacenes/1/editar', /^\/almacenes\/(\d+)\/editar$/);
    const baseId = fixtureId('/productos/1', /^\/productos\/(\d+)$/);
    const base = await data<Producto>(await api.get('/productos/' + baseId));
    const colorId = base.variantes.find(v => Number.isSafeInteger(v.colorId) && Number(v.colorId) > 0)?.colorId;
    if (!colorId) throw new Error('Color persistido de la variante base no acreditado');
    const created: Producto[] = [];
    for (let i = 1; i <= 12; i++) {
      const suffix = String(i).padStart(2, '0');
      const nombre = prefix + suffix;
      const cantidad = String(i + 2);
      const costo = String(100 + i);
      const precio = String(180 + i);
      const row = await data<Producto>(await api.post('/productos', {
        headers: { 'Idempotency-Key': nombre },
        multipart: {
          Nombre: nombre, Descripcion: 'Producto de prueba de tabla poblada CI', AlmacenInicialId: String(almacenId),
          Cantidad: cantidad, Costo: costo, Precio: precio, UmbralStockBajo: '2',
          'Variantes[0].ColorId': String(colorId), 'Variantes[0].Sku': nombre,
          'Variantes[0].Cantidad': cantidad, 'Variantes[0].Costo': costo, 'Variantes[0].Precio': precio,
          'Variantes[0].UmbralStockBajo': '2', 'Variantes[0].Activo': 'true'
        }
      }));
      expect(row.id).toBeGreaterThan(0);
      expect(row.nombre).toBe(nombre);
      created.push(row);
    }
    const params = new URLSearchParams({ page: '1', pageSize: '25', search: prefix, sortBy: 'Nombre', sortDirection: 'asc' });
    const persisted = await data<PagedResult<Producto>>(await api.get('/productos?' + params.toString()));
    expect(persisted.totalCount).toBe(12);
    expect(persisted.items.map(p => p.id)).toEqual(created.map(p => p.id));
    const names = persisted.items.map(p => p.nombre);
    const writes = trackWrites(page, '/productos');
    const initial = responseFor(page, '/productos');
    await page.goto('/productos');
    await data<PagedResult<Producto>>(await initial);
    const main = page.locator('main');
    const table = main.getByRole('region', { name: 'Tabla de productos', exact: true });
    const input = main.getByRole('textbox', { name: 'Buscar productos', exact: true });
    const filtered = responseFor(page, '/productos', { search: prefix, page: '1', pageSize: '10', sortBy: 'Nombre', sortDirection: 'asc' });
    await input.fill(prefix);
    const first = await data<PagedResult<Producto>>(await filtered);
    expect(first.totalCount).toBe(12);
    expect(first.items.map(p => p.id)).toEqual(created.slice(0, 10).map(p => p.id));
    await expectTableNames(table, 2, names.slice(0, 10));
    await expect(table.locator('thead th')).toHaveCount(10);
    await expect(table.locator('tbody tr').first().locator('td')).toHaveCount(10);
    await expect(table.locator('tbody tr').first().locator('td').nth(5)).toHaveText(String(first.items[0].cantidad));
    const paginator = main.locator('mat-paginator');
    const range = paginator.locator('.mat-mdc-paginator-range-label');
    const next = paginator.getByRole('button', { name: 'Página siguiente', exact: true });
    const prev = paginator.getByRole('button', { name: 'Página anterior', exact: true });
    await expect(range).toHaveText('1–10 de 12');
    await expect(prev).toBeDisabled();
    const secondResponse = responseFor(page, '/productos', { search: prefix, page: '2', pageSize: '10' });
    await next.click();
    const second = await data<PagedResult<Producto>>(await secondResponse);
    expect(second.page).toBe(2);
    expect(second.totalCount).toBe(12);
    expect(second.items.map(p => p.id)).toEqual(created.slice(10).map(p => p.id));
    await expectTableNames(table, 2, names.slice(10));
    await expect(range).toHaveText('11–12 de 12');
    await expect(next).toBeDisabled();
    const previous = responseFor(page, '/productos', { search: prefix, page: '1', pageSize: '10' });
    await prev.click();
    expect((await data<PagedResult<Producto>>(await previous)).items.map(p => p.id)).toEqual(created.slice(0, 10).map(p => p.id));
    await expectTableNames(table, 2, names.slice(0, 10));
    const sortedResponse = responseFor(page, '/productos', { search: prefix, page: '1', sortBy: 'Nombre', sortDirection: 'desc' });
    await table.getByRole('columnheader', { name: 'Nombre', exact: true }).click();
    const sorted = await data<PagedResult<Producto>>(await sortedResponse);
    const descending = [...created].reverse();
    expect(sorted.items.map(p => p.id)).toEqual(descending.slice(0, 10).map(p => p.id));
    await expectTableNames(table, 2, [...names].reverse().slice(0, 10));
    const biggerResponse = responseFor(page, '/productos', { search: prefix, page: '1', pageSize: '25', sortDirection: 'desc' });
    await choosePageSize25(page);
    const bigger = await data<PagedResult<Producto>>(await biggerResponse);
    expect(bigger.totalCount).toBe(12);
    expect(bigger.pageSize).toBe(25);
    expect(bigger.items.map(p => p.id)).toEqual(descending.map(p => p.id));
    await expectTableNames(table, 2, [...names].reverse());
    await expect(range).toHaveText('1–12 de 12');
    await expect(next).toBeDisabled();
    await expectOwnTableScroll(page, table);
    const matcher = (url: URL) => localApi(url) && url.pathname === '/productos' && url.searchParams.get('search') === prefix;
    const corrupta = async (route: import('@playwright/test').Route) => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        success: true, data: { ...bigger, items: [...bigger.items, bigger.items[0]] }
      }) });
    };
    await page.route(matcher, corrupta);
    try {
      const respuesta = responseFor(page, '/productos', { search: prefix, sortDirection: 'asc' });
      await table.getByRole('columnheader', { name: 'Nombre', exact: true }).press('Enter');
      expect((await respuesta).ok()).toBe(true);
      await expect(main.getByText('No fue posible cargar los productos', { exact: true })).toBeVisible();
      await expect(table).toHaveCount(0);
      await expect(paginator).toHaveCount(0);
    } finally { await page.unroute(matcher, corrupta); }
    const recuperada = responseFor(page, '/productos', { search: prefix, page: '1', pageSize: '25', sortDirection: 'asc' });
    await main.getByRole('button', { name: 'Reintentar', exact: true }).click();
    expect((await data<PagedResult<Producto>>(await recuperada)).items.map(p => p.id)).toEqual(created.map(p => p.id));
    await expectTableNames(table, 2, names);
    await expect(table.getByRole('columnheader', { name: 'Nombre', exact: true })).toHaveAttribute('aria-sort', 'ascending');
    await anchoLote04(page, 'productos recuperados y orden accesible');
    expect(writes).toEqual([]);
  } finally {
    await api.dispose();
  }
});

/** Pruebas de estados internos adicionales. Los errores son inyectados
 * exclusivamente en GET del runner QA; tanto la fila como el vacío se leen
 * de la API autenticada real. */
const operationalStateCases = [
  { path: '/ventas', api: '/ventas', param: 'search', inputName: 'Buscar por número o cliente', field: 'numeroVenta',
    label: 'numeroVenta', region: 'Tabla de ventas', noun: 'ventas', article: 'las', submit: '',
    empty: 'No hay ventas que coincidan con los filtros.', absent: 'QA-UI-01-NO-EXISTE' },
  { path: '/compras', api: '/compras', param: 'search', inputName: 'Buscar por número o proveedor', field: 'numeroCompra',
    label: 'numeroCompra', region: 'Tabla de compras', noun: 'compras', article: 'las', submit: '',
    empty: 'No hay compras que coincidan con los filtros.', absent: 'QA-UI-01-NO-EXISTE' },
  { path: '/inventario/transferencias', api: '/transferencias-inventario', param: 'numero', inputName: 'Número', field: 'numero',
    label: 'numero', region: 'transferencias', noun: 'transferencias', article: 'las', submit: 'Buscar',
    empty: 'No se encontraron transferencias', absent: 'QA-UI-01-NO-EXISTE' },
  { path: '/inventario/conteos', api: '/conteos-inventario', param: 'search', inputName: 'Buscar', field: 'numero',
    label: 'numero', region: 'conteos', noun: 'conteos', article: 'los', submit: 'Filtrar',
    empty: 'No se encontraron conteos', absent: 'QA-UI-01-NO-EXISTE' },
  { path: '/inventario/ajustes', api: '/inventario/ajustes', param: 'search', inputName: 'Buscar', field: 'numeroAjuste',
    label: 'numeroAjuste', region: 'Tabla de ajustes', noun: 'ajustes', article: 'los', submit: 'Aplicar',
    empty: 'No se encontraron ajustes', absent: 'QA-UI-01-NO-EXISTE' },
  { path: '/inventario/existencias', api: '/existencias-variante', param: 'productoVarianteId', inputName: 'Variante ID', field: 'productoVarianteId',
    label: 'varianteSku', region: 'Tabla de existencias', noun: 'existencias', article: 'las', submit: 'Aplicar',
    empty: 'No se encontraron existencias', absent: '2147483647' }
] as const;

for (const config of operationalStateCases) {
  test('QA-UI-01 estados internos: operación e inventario ' + config.path, async ({ page }) => {
    test.setTimeout(120_000);
    const writes = trackWrites(page, config.api);
    const initial = responseFor(page, config.api);
    await page.goto(config.path);
    const baseline = await data<PagedResult<Record<string, unknown>>>(await initial);
    const first = baseline.items.find(item => item[config.field] != null &&
      String(item[config.field]).trim().length > 0 && typeof item[config.label] === 'string' && String(item[config.label]).trim().length > 0);
    expect(first, 'Registro real para comprobar la recuperación').toBeDefined();
    const needle = String(first![config.field]);
    const label = String(first![config.label]);
    const main = page.locator('main');
    const table = main.getByRole('region', { name: config.region, exact: true });
    const input = main.getByRole(config.param === 'productoVarianteId' ? 'spinbutton' : 'textbox', { name: config.inputName, exact: true });
    const loading = main.getByRole('status').filter({ hasText: 'Cargando ' + config.noun });
    const error = main.getByRole('alert').filter({ hasText: 'No fue posible cargar ' + config.article + ' ' + config.noun });
    const empty = main.getByText(config.empty, { exact: true });
    await expect(table.getByRole('row').filter({ hasText: label }).first()).toBeVisible();
    const matches = (url: URL) => localApi(url) && url.pathname === config.api && url.searchParams.get(config.param) === needle;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let faults = 0;
    await page.route(matches, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      const attempt = ++faults;
      if (attempt === 1) await hold;
      await route.fulfill({
        status: attempt === 1 ? 503 : 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
        body: JSON.stringify({ success: attempt === 3, data: attempt === 3 ? { items: {} } : null, message: '', errors: [] })
      });
    });
    try {
      const failed = responseFor(page, config.api, { [config.param]: needle });
      await input.fill(needle);
      if (config.submit) await main.getByRole('button', { name: config.submit, exact: true }).click();
      await expect(loading).toBeVisible();
      await expect(loading).toHaveAttribute('aria-busy', 'true');
      await expect(table).toHaveCount(0);
      await expect(empty).toHaveCount(0);
      await expect(main.locator('mat-paginator')).toHaveCount(0);
      release();
      expect((await failed).status()).toBe(503);
      await expect(error).toBeVisible();
      for (const expected of [false, true]) {
        const response = responseFor(page, config.api, { [config.param]: needle });
        await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
        const rejected = await response;
        expect(rejected.status()).toBe(200);
        expect((await rejected.json()).success).toBe(expected);
        await expect(error).toBeVisible();
        await expect(loading).toHaveCount(0);
        await expect(table).toHaveCount(0);
        await expect(empty).toHaveCount(0);
        await expect(main.locator('mat-paginator')).toHaveCount(0);
        await expect(input).toHaveValue(needle);
      }
      expect(faults).toBe(3);
      await page.unroute(matches);
      const recovered = responseFor(page, config.api, { [config.param]: needle });
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const response = await recovered;
      const result = await data<PagedResult<Record<string, unknown>>>(response);
      expect(result.items.some(item => item['id'] === first!['id'])).toBe(true);
      const headers = await response.request().allHeaders();
      expect(headers['x-empresa-id']).toBe('1');
      expect(headers.authorization).toMatch(/^Bearer /);
      await expect(error).toHaveCount(0);
      await expect(loading).toHaveCount(0);
      await expect(input).toHaveValue(needle);
      await expect(table.getByRole('row').filter({ hasText: label }).first()).toBeVisible();
      const noRows = responseFor(page, config.api, { [config.param]: config.absent });
      await input.fill(config.absent);
      if (config.submit) await main.getByRole('button', { name: config.submit, exact: true }).click();
      expect((await data<PagedResult<Record<string, unknown>>>(await noRows)).items).toEqual([]);
      await expect(empty).toBeVisible();
      await expect(error).toHaveCount(0);
      await expect(table.getByRole('row').filter({ hasText: label })).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      expect(writes).toEqual([]);
    } finally {
      release();
      await page.unroute(matches);
    }
  });
}

async function abrirMenuLateral(page: Page): Promise<Locator> {
  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  if (page.viewportSize()!.width <= 900) {
    const toggle = page.locator('#menu-toggle');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(nav).toBeVisible();
  return nav;
}

// Recorre cada enlace institucional con clic normal y autenticación real.
// Un cambio por navegación directa no demuestra que el menú sea utilizable.
for (const grupo of GRUPOS_NAVEGACION) {
  test('QA-UI-01 navegación: acordeón y todos los módulos de ' + grupo.nombre, async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/dashboard');
    await expect(page.locator('#main-content h1').first()).toBeVisible();
    const nav = await abrirMenuLateral(page);
    const boton = nav.getByRole('button', { name: grupo.nombre, exact: true });
    const panel = nav.locator('#nav-items-' + grupo.id);
    await expect(boton).toBeVisible();
    await expect(boton).toHaveAttribute('aria-controls', 'nav-items-' + grupo.id);
    if (await boton.getAttribute('aria-expanded') !== 'true') await boton.click();
    await expect(boton).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.locator('button[aria-expanded="true"]')).toHaveCount(1);
    await expect(panel).toBeVisible();

    // El encabezado no navega ni cierra el panel móvil. También funciona por teclado.
    await boton.focus();
    await boton.press('Enter');
    await expect(boton).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(url => url.pathname === '/dashboard');
    await expect(nav).toBeVisible();
    await boton.press('Space');
    await expect(boton).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeVisible();
    await expect(nav.locator('button[aria-expanded="true"]')).toHaveCount(1);

    for (const enlace of grupo.enlaces) {
      const link = panel.getByRole('link', { name: enlace.nombre, exact: true });
      await expect(link).toHaveAttribute('href', enlace.ruta);
      await link.scrollIntoViewIfNeeded();
      await link.click();
      await expect(page).toHaveURL(url => url.pathname === enlace.ruta);
      if (enlace.ruta === '/inventario/transferencias') {
        await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Transferencias de inventario', exact: true })).toBeVisible();
      } else {
        await expect(page.locator('#main-content h1').first()).toBeVisible();
      }
      if (page.viewportSize()!.width <= 900) {
        await expect(page.locator('#menu-toggle')).toHaveAttribute('aria-expanded', 'false');
        await abrirMenuLateral(page);
      }
      await expect(boton).toHaveAttribute('aria-expanded', 'true');
      await expect(nav.locator('button[aria-expanded="true"]')).toHaveCount(1);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(nav.locator('a[aria-current="page"]:visible')).toHaveCount(1);
      await expect(page).toHaveURL(url => url.pathname === enlace.ruta);
      await expect.poll(() => page.evaluate(() =>
        Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
        document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
  });
}

test('QA-UI-01 navegación: padre activo en subruta, recarga y vuelta por historial', async ({ page }) => {
  test.setTimeout(120_000);
  const id = fixtureId('/productos/1/editar', /^\/productos\/(\d+)\/editar$/);
  const destino = '/productos/' + id + '/editar';
  await page.goto(destino);
  const tituloProducto = page.getByRole('main').getByRole('heading', { level: 1, name: 'Editar producto', exact: true });
  const tituloClientes = page.getByRole('main').getByRole('heading', { level: 1, name: 'Clientes', exact: true });
  await expect(tituloProducto).toBeVisible();
  const nav = await abrirMenuLateral(page);
  const catalogo = nav.getByRole('button', { name: 'Catálogo', exact: true });
  const operacion = nav.getByRole('button', { name: 'Operación', exact: true });
  const productos = nav.getByRole('link', { name: 'Productos', exact: true });
  await expect(catalogo).toHaveAttribute('aria-expanded', 'true');
  await expect(productos).toHaveAttribute('aria-current', 'page');
  await operacion.click();
  await expect(catalogo).toHaveAttribute('aria-expanded', 'false');
  await expect(operacion).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.locator('button[aria-expanded="true"]')).toHaveCount(1);
  await nav.getByRole('link', { name: 'Clientes', exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === '/clientes');
  await expect(tituloClientes).toBeVisible();
  await page.reload();
  await expect(tituloClientes).toBeVisible();
  await abrirMenuLateral(page);
  await expect(operacion).toHaveAttribute('aria-expanded', 'true');
  await expect(catalogo).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('link', { name: 'Clientes', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).toHaveURL(url => url.pathname === destino);
  await expect(tituloProducto).toBeVisible();
  await abrirMenuLateral(page);
  await expect(catalogo).toHaveAttribute('aria-expanded', 'true');
  await expect(operacion).toHaveAttribute('aria-expanded', 'false');
  await expect(productos).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('button[aria-expanded="true"]')).toHaveCount(1);
  await expect(page).toHaveURL(url => url.pathname === destino);
});


// Diagnóstico geométrico sin texto, valores, URLs ni credenciales. No se
// excluye el desbordamiento global: el detalle sólo ayuda a localizarlo.
async function comprobarAnchoRecuperacion(page: Page, fase = 'recuperación'): Promise<void> {
  try {
    await expect.poll(() => page.evaluate(() =>
      Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
      document.documentElement.clientWidth), 'Ancho del documento: ' + fase).toBeLessThanOrEqual(2);
    await expect.poll(() => page.evaluate(() => Math.abs(window.scrollX)),
      'Desplazamiento horizontal involuntario: ' + fase).toBeLessThanOrEqual(2);
  } catch (error) {
    const geometria = await page.evaluate(() => {
      const ancho = document.documentElement.clientWidth;
      const x = window.scrollX;
      // Las coordenadas se expresan respecto al documento, no al viewport
      // desplazado. Inspeccionar también pseudo-contenedores y overlays
      // mediante sus cajas de scroll, sin registrar su contenido.
      const fuera = Array.from(document.body.querySelectorAll<HTMLElement>('*')).flatMap(el => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (rect.width <= 0 || rect.height <= 0 || style.display === 'none' || style.visibility === 'hidden') return [];
        const izquierda = rect.left + x;
        const derecha = rect.right + x;
        const scrollDerecha = derecha + Math.max(0, el.scrollWidth - el.clientWidth);
        const extremo = Math.max(derecha, style.overflowX === 'visible' ? scrollDerecha : derecha);
        if (extremo <= ancho + 2 && izquierda >= -2) return [];
        for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
          const overflow = getComputedStyle(parent).overflowX;
          if (['auto', 'scroll', 'hidden', 'clip'].includes(overflow)) {
            const caja = parent.getBoundingClientRect();
            if (caja.right + x <= ancho + 2 && caja.left + x >= -2) return [];
          }
        }
        return [{
          elemento: el.tagName.toLowerCase(),
          clases: Array.from(el.classList).filter(value => /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value)).slice(0, 5),
          izquierda: Math.round(izquierda), derecha: Math.round(derecha), ancho: Math.round(rect.width),
          scroll: el.scrollWidth, cliente: el.clientWidth, extremo: Math.round(extremo),
          overflowX: style.overflowX
        }];
      }).sort((a, b) => b.extremo - a.extremo).slice(0, 20);
      return { viewport: ancho, documento: document.documentElement.scrollWidth, cuerpo: document.body.scrollWidth, scrollX: x, fuera };
    });
    console.error('QA-UI-01 geometría de recuperación ' + fase + ':', JSON.stringify(geometria));
    throw error;
  }
}

// Fallos controlados exclusivamente de lectura. La respuesta de recuperación
// nunca se sustituye: el navegador vuelve a consultar la API local real.
async function certificarReintentos(page: Page, api: string, scope: Locator, tituloCarga: string,
    tituloError: string, obsoletos: Locator, vacio: Locator, activar: () => Promise<void>,
    comprobarRecuperacion: (response: Response) => Promise<void>): Promise<void> {
  const loading = scope.getByRole('status').filter({ hasText: tituloCarga });
  const error = scope.getByRole('alert').filter({ hasText: tituloError });
  const writes = trackWrites(page, api);
  const matches = (url: URL) => localApi(url) && url.pathname === api;
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let faults = 0;
  await page.route(matches, async route => {
    if (route.request().method() !== 'GET') { await route.continue(); return; }
    const attempt = ++faults;
    if (attempt === 1) await hold;
    await route.fulfill({
      status: attempt === 1 ? 503 : 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify({ success: attempt === 3, data: attempt === 3 ? { items: {} } : null, message: '', errors: [] })
    });
  });
  try {
    const failed = responseFor(page, api);
    await activar();
    await expect(loading).toBeVisible();
    await expect(loading).toHaveAttribute('aria-busy', 'true');
    await expect(obsoletos).toHaveCount(0);
    await expect(vacio).toHaveCount(0);
    release();
    expect((await failed).status()).toBe(503);
    await expect(error).toBeVisible();
    for (const esperado of [false, true]) {
      const respuesta = responseFor(page, api);
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const fallida = await respuesta;
      expect(fallida.status()).toBe(200);
      expect((await fallida.json()).success).toBe(esperado);
      await expect(error).toBeVisible();
      await expect(obsoletos).toHaveCount(0);
      await expect(vacio).toHaveCount(0);
      await expect(loading).toHaveCount(0);
    }
    expect(faults).toBe(3);
    await page.unroute(matches);
    const recuperada = responseFor(page, api);
    await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
    const real = await recuperada;
    const headers = await real.request().allHeaders();
    expect(headers['x-empresa-id']).toBe('1');
    expect(headers.authorization).toMatch(/^Bearer /);
    await comprobarRecuperacion(real);
    await expect(error).toHaveCount(0);
    await expect(loading).toHaveCount(0);
    expect(writes).toEqual([]);
    await comprobarAnchoRecuperacion(page);
  } finally {
    release();
    await page.unroute(matches);
  }
}

test('QA-UI-01 estados internos: árbol de cuentas contables', async ({ page }) => {
  test.setTimeout(90_000);
  const api = '/cuentas-contables';
  const initial = responseFor(page, api);
  await page.goto('/plan-cuentas');
  const baseline = await data<CuentaContable[]>(await initial);
  expect(Array.isArray(baseline)).toBe(true);
  const scope = page.locator('app-plan-cuentas');
  const table = scope.getByRole('region', { name: 'Tabla de cuentas contables', exact: true });
  const empty = scope.getByText('No hay cuentas contables registradas.', { exact: true });
  const verificar = async (rows: CuentaContable[]) => {
    if (rows.length) {
      await expect(table).toBeVisible();
      await expect(table.getByRole('row').filter({ hasText: rows[0].nombre }).first()).toBeVisible();
      await expect(empty).toHaveCount(0);
    } else {
      await expect(empty).toBeVisible();
      await expect(table).toHaveCount(0);
    }
  };
  await verificar(baseline);
  await certificarReintentos(page, api, scope, 'Cargando cuentas contables',
    'No fue posible cargar las cuentas contables', table, empty,
    () => scope.getByRole('button', { name: 'Actualizar', exact: true }).click(),
    async real => {
      const rows = await data<CuentaContable[]>(real);
      expect(rows.map(r => r.id)).toEqual(baseline.map(r => r.id));
      await verificar(rows);
    });
});

test('QA-UI-01 estados internos: períodos contables', async ({ page }) => {
  test.setTimeout(90_000);
  const api = '/api/periodos-contables';
  const initial = responseFor(page, api);
  await page.goto('/periodos-contables');
  const baseline = await data<PagedResult<PeriodoContable>>(await initial);
  const scope = page.locator('app-periodos-contables');
  const table = scope.getByRole('region', { name: 'Tabla de períodos contables', exact: true });
  const pager = scope.getByRole('navigation', { name: 'Paginación', exact: true });
  const empty = scope.getByText('No se encontraron períodos', { exact: true });
  const desde = scope.locator('input[formcontrolname="fechaDesde"]');
  const aplicar = scope.getByRole('button', { name: 'Aplicar', exact: true });
  const verificar = async (rows: PeriodoContable[]) => {
    if (rows.length) {
      await expect(table.getByRole('button', { name: 'Ver período ' + rows[0].id, exact: true })).toBeVisible();
      await expect(empty).toHaveCount(0);
    } else {
      await expect(empty).toBeVisible();
      await expect(table).toHaveCount(0);
    }
  };
  await verificar(baseline.items);
  // Se conserva un filtro de fecha real durante los tres reintentos.
  const filtro = baseline.items[0]?.fechaInicio.slice(0, 10) || '2000-01-01';
  await desde.fill(filtro);
  await certificarReintentos(page, api, scope, 'Cargando períodos contables',
    'No fue posible cargar los períodos contables', table.or(pager), empty,
    () => aplicar.click(), async real => {
      expect(new URL(real.url()).searchParams.get('fechaDesde')).toBe(filtro);
      await expect(desde).toHaveValue(filtro);
      await verificar((await data<PagedResult<PeriodoContable>>(real)).items);
    });
  const absent = '2099-01-01';
  const noRows = responseFor(page, api, { fechaDesde: absent });
  await desde.fill(absent);
  await aplicar.click();
  expect((await data<PagedResult<PeriodoContable>>(await noRows)).items).toEqual([]);
  await expect(empty).toBeVisible();
});

test('QA-UI-01 estados internos: bitácora de auditoría', async ({ page }) => {
  test.setTimeout(90_000);
  const api = '/auditoria';
  const initial = responseFor(page, api);
  await page.goto('/auditoria');
  const baseline = await data<PagedResult<RegistroAuditoria>>(await initial);
  expect(baseline.items.length, 'Registro de auditoría real del runner').toBeGreaterThan(0);
  const scope = page.locator('.bitacora-section');
  const resultados = scope.locator('.audit-results-card');
  const obsoletos = resultados.locator('.audit-table-scroll, .cards-mobile, mat-paginator');
  const empty = resultados.getByText('No hay registros de auditoría con estos filtros.', { exact: true });
  const visible = resultados.locator('.table-desktop tbody tr:visible, .audit-card:visible');
  const input = scope.getByPlaceholder('Texto libre...');
  await expect(visible.first()).toBeVisible();
  await expect(scope.getByText('Usuario, descripción o motivo', { exact: true })).toBeVisible();
  await comprobarAnchoRecuperacion(page, 'auditoría inicial');
  const filtro = baseline.items.find(r => !!r.nombreUsuario)?.nombreUsuario;
  if (!filtro) throw new Error('Usuario de registro real ausente');
  await certificarReintentos(page, api, scope, 'Cargando registros de auditoría',
    'No fue posible cargar los registros de auditoría', obsoletos, empty,
    async () => {
      await input.fill(filtro);
      await expect(input).toHaveValue(filtro);
      await comprobarAnchoRecuperacion(page, 'auditoría filtro rellenado');
      const campo = scope.locator('.filtro-texto');
      await expect.poll(() => campo.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const controles = Array.from(el.querySelectorAll('mat-form-field, button'));
        return controles.length === 2 && controles.every(control => {
          const rect = control.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 &&
            rect.left >= bounds.left - 2 && rect.right <= bounds.right + 2;
        });
      }), 'Filtro de bitácora y botón de búsqueda contenidos').toBe(true);
    }, async real => {
      expect(new URL(real.url()).searchParams.get('texto')).toBe(filtro);
      await expect(input).toHaveValue(filtro);
      const rows = (await data<PagedResult<RegistroAuditoria>>(real)).items;
      expect(rows.length).toBeGreaterThan(0);
      await expect(visible.filter({ hasText: rows[0].descripcion }).first()).toBeVisible();
      await comprobarAnchoRecuperacion(page, 'auditoría datos recuperados');
      const paginator = resultados.locator('mat-paginator');
      await expect(paginator.getByRole('combobox')).toBeVisible();
      await expect(paginator.getByRole('button', { name: 'Página anterior', exact: true })).toBeVisible();
      await expect(paginator.getByRole('button', { name: 'Página siguiente', exact: true })).toBeVisible();
      await expect.poll(() => paginator.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const controles = Array.from(el.querySelectorAll('.mat-mdc-paginator-page-size-label, .mat-mdc-paginator-page-size-select, .mat-mdc-paginator-range-label, .mat-mdc-paginator-range-actions button'));
        return controles.length >= 5 && controles.every(control => {
          const rect = control.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.left >= bounds.left - 2 && rect.right <= bounds.right + 2;
        });
      }), 'Controles del paginador contenidos después de recuperar datos reales').toBe(true);
    });
  const absent = 'QA-UI-01-SIN-REGISTROS-' + Date.now().toString(36);
  const noRows = responseFor(page, api, { texto: absent });
  await input.fill(absent);
  expect((await data<PagedResult<RegistroAuditoria>>(await noRows)).items).toEqual([]);
  await expect(resultados.locator('.empty:visible')).toHaveText('No hay registros de auditoría con estos filtros.');
  await comprobarAnchoRecuperacion(page, 'auditoría vacío real');
});


test('QA-UI-01 estados internos: órdenes de compra', async ({ page }) => {
  test.setTimeout(120_000);
  const api = '/ordenes-compra';
  const initial = responseFor(page, api);
  await page.goto('/ordenes-compra');
  const baseline = await data<PagedResult<OrdenCompra>>(await initial);
  const orden = baseline.items[0];
  expect(orden, 'Orden real persistida del runner').toBeDefined();
  const scope = page.locator('app-ordenes-compra-shell');
  const table = scope.getByRole('region', { name: 'Tabla de órdenes de compra', exact: true });
  const empty = scope.getByText('No se encontraron órdenes', { exact: true });
  const input = scope.getByRole('textbox', { name: 'Número', exact: true });
  const filtrar = scope.getByRole('button', { name: 'Filtrar', exact: true });
  await expect(table.getByText(orden.numeroOrden, { exact: true })).toBeVisible();
  await input.fill(orden.numeroOrden);
  await certificarReintentos(page, api, scope, 'Cargando órdenes de compra',
    'No fue posible cargar las órdenes de compra', table.or(scope.locator('mat-paginator')), empty,
    () => filtrar.click(), async real => {
      expect(new URL(real.url()).searchParams.get('numero')).toBe(orden.numeroOrden);
      const rows = (await data<PagedResult<OrdenCompra>>(real)).items;
      expect(rows.some(item => item.id === orden.id)).toBe(true);
      await expect(input).toHaveValue(orden.numeroOrden);
      await expect(table.getByText(orden.numeroOrden, { exact: true })).toBeVisible();
      await expect(empty).toHaveCount(0);
    });
  const absent = 'QA-UI-01-NO-EXISTE';
  const noRows = responseFor(page, api, { numero: absent });
  await input.fill(absent);
  await filtrar.click();
  expect((await data<PagedResult<OrdenCompra>>(await noRows)).items).toEqual([]);
  await expect(empty).toBeVisible();
  await expect(table).toHaveCount(0);
  await expect(scope.locator('mat-paginator')).toHaveCount(0);
  await comprobarAnchoRecuperacion(page, 'órdenes vacío real');
});

test('QA-UI-01 estados internos: recepciones de compra', async ({ page }) => {
  test.setTimeout(120_000);
  const api = '/recepciones-compra';
  const initial = responseFor(page, api);
  await page.goto('/recepciones-compra');
  const baseline = await data<PagedResult<RecepcionCompra>>(await initial);
  const recepcion = baseline.items[0];
  expect(recepcion, 'Recepción real persistida del runner').toBeDefined();
  const scope = page.locator('app-recepciones-compra-shell');
  const table = scope.getByRole('region', { name: 'Tabla de recepciones de compra', exact: true });
  const empty = scope.getByText('No se encontraron recepciones', { exact: true });
  const input = scope.getByRole('spinbutton', { name: 'ID orden', exact: true });
  const filtrar = scope.getByRole('button', { name: 'Filtrar', exact: true });
  await expect(table.getByText(recepcion.numeroRecepcion, { exact: true })).toBeVisible();
  const id = String(recepcion.ordenCompraId);
  await input.fill(id);
  await certificarReintentos(page, api, scope, 'Cargando recepciones de compra',
    'No fue posible cargar las recepciones de compra', table.or(scope.locator('mat-paginator')), empty,
    () => filtrar.click(), async real => {
      expect(new URL(real.url()).searchParams.get('ordenCompraId')).toBe(id);
      const rows = (await data<PagedResult<RecepcionCompra>>(real)).items;
      expect(rows.some(item => item.id === recepcion.id)).toBe(true);
      await expect(input).toHaveValue(id);
      await expect(table.getByText(recepcion.numeroRecepcion, { exact: true })).toBeVisible();
      await expect(empty).toHaveCount(0);
    });
  const absent = '2147483647';
  const noRows = responseFor(page, api, { ordenCompraId: absent });
  await input.fill(absent);
  await filtrar.click();
  expect((await data<PagedResult<RecepcionCompra>>(await noRows)).items).toEqual([]);
  await expect(empty).toBeVisible();
  await expect(table).toHaveCount(0);
  await expect(scope.locator('mat-paginator')).toHaveCount(0);
  await comprobarAnchoRecuperacion(page, 'recepciones vacío real');
});

test('QA-UI-01 estados internos: catálogo independiente de proveedores de órdenes', async ({ page }) => {
  test.setTimeout(120_000);
  const api = '/proveedores/activos';
  const scope = page.locator('app-ordenes-compra-shell');
  const feedback = scope.locator('.proveedores-feedback');
  const select = scope.getByRole('combobox', { name: 'Proveedor', exact: true });
  const loading = feedback.getByRole('status').filter({ hasText: 'Cargando proveedores disponibles' });
  const error = feedback.getByRole('alert').filter({ hasText: 'No fue posible cargar los proveedores disponibles' });
  const empty = feedback.getByText('No hay proveedores activos disponibles.', { exact: true });
  const table = scope.getByRole('region', { name: 'Tabla de órdenes de compra', exact: true });
  const matches = (url: URL) => localApi(url) && url.pathname === api;
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let attempts = 0;
  const writes = trackWrites(page, '/proveedores');
  await page.route(matches, async route => {
    if (route.request().method() !== 'GET') { await route.continue(); return; }
    const attempt = ++attempts;
    if (attempt === 1) await hold;
    await route.fulfill({
      status: attempt === 1 ? 503 : 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify({ success: attempt === 3, data: attempt === 3 ? {} : null, message: '', errors: [] })
    });
  });
  try {
    const failed = responseFor(page, api);
    const initial = responseFor(page, '/ordenes-compra');
    await page.goto('/ordenes-compra');
    const baseline = await data<PagedResult<OrdenCompra>>(await initial);
    const orden = baseline.items[0];
    expect(orden).toBeDefined();
    await expect(table.getByText(orden.numeroOrden, { exact: true })).toBeVisible();
    await expect(loading).toHaveAttribute('aria-busy', 'true');
    await expect(select).toHaveAttribute('aria-disabled', 'true');
    await expect(empty).toHaveCount(0);
    release();
    expect((await failed).status()).toBe(503);
    for (const success of [false, true]) {
      await expect(error).toBeVisible();
      await expect(empty).toHaveCount(0);
      await expect(select).toHaveAttribute('aria-disabled', 'true');
      await expect(table.getByText(orden.numeroOrden, { exact: true })).toBeVisible();
      const response = responseFor(page, api);
      await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
      const rejected = await response;
      expect(rejected.status()).toBe(200);
      expect((await rejected.json()).success).toBe(success);
    }
    await expect(error).toBeVisible();
    await expect(select).toHaveAttribute('aria-disabled', 'true');
    expect(attempts).toBe(3);
    await page.unroute(matches);
    const recovered = responseFor(page, api);
    await error.getByRole('button', { name: 'Reintentar', exact: true }).click();
    const response = await recovered;
    const providers = await data<Proveedor[]>(response);
    expect(providers.length).toBeGreaterThan(0);
    const headers = await response.request().allHeaders();
    expect(headers['x-empresa-id']).toBe('1');
    expect(headers.authorization).toMatch(/^Bearer /);
    await expect(error).toHaveCount(0);
    await expect(loading).toHaveCount(0);
    await expect(empty).toHaveCount(0);
    await expect(select).not.toHaveAttribute('aria-disabled', 'true');
    await expect(table.getByText(orden.numeroOrden, { exact: true })).toBeVisible();
    await selectOption(page, select, providers[0].nombre);
    await expect(select).toContainText(providers[0].nombre);
    await comprobarAnchoRecuperacion(page, 'catálogo de proveedores recuperado');
    expect(writes).toEqual([]);
  } finally {
    release();
    await page.unroute(matches);
  }
});


// Fallos controlados del GET del runner y recuperación de la API real.
// La respuesta autenticada determina si se comprueban filas o vacío.
const batchListStates = [
  { path: '/cuentas-por-cobrar', host: 'app-cuentas-por-cobrar',
    table: 'Tabla de cuentas por cobrar', loading: 'Cargando cuentas por cobrar',
    error: 'No fue posible cargar las cuentas por cobrar', empty: 'No hay saldos pendientes.',
    array: true, label: 'numeroFactura', prefix: '' },
  { path: '/solicitudes-compra', host: 'app-solicitudes-compra-shell',
    table: 'Tabla de solicitudes de compra', loading: 'Cargando solicitudes',
    error: 'No fue posible cargar las solicitudes de compra', empty: 'No se encontraron solicitudes',
    array: false, label: 'numeroSolicitud', prefix: '' },
  { path: '/centros-costo', host: 'app-centros-costo',
    table: 'Tabla de centros de costo', loading: 'Cargando centros de costo',
    error: 'No se pudieron cargar los centros de costo', empty: 'Sin centros de costo',
    array: false, label: 'codigo', prefix: '' },
  { path: '/cotizaciones', host: 'app-cotizaciones-list',
    table: 'Tabla de cotizaciones', loading: 'Cargando cotizaciones',
    error: 'No fue posible cargar las cotizaciones', empty: 'Sin resultados.',
    array: false, label: 'id', prefix: 'COT-' }
] as const;

for (const caso of batchListStates) {
  test('QA-UI-01 estados internos: listado reconciliado ' + caso.path, async ({ page }) => {
    test.setTimeout(120_000);
    const scope = page.locator(caso.host);
    const table = scope.getByRole('region', { name: caso.table, exact: true });
    const empty = scope.getByText(caso.empty, { exact: true });
    await certificarReintentos(page, caso.path, scope, caso.loading, caso.error,
      table.or(scope.locator('mat-paginator, footer, .summary')), empty,
      async () => { await page.goto(caso.path); },
      async response => {
        const body = await data<Record<string, unknown>[] | { items: Record<string, unknown>[] }>(response);
        const rows = Array.isArray(body) ? body : body.items;
        expect(Array.isArray(rows)).toBe(true);
        expect(Array.isArray(body)).toBe(caso.array);
        if (!rows.length) {
          await expect(empty).toBeVisible();
          await expect(table).toHaveCount(0);
          return;
        }
        const first = rows[0][caso.label];
        expect(first).toBeDefined();
        await expect(table.getByText(caso.prefix + String(first), { exact: true }).first()).toBeVisible();
        await expect(empty).toHaveCount(0);
      });
  });
}


// Recuperación de listados comerciales con lectura autenticada del runner.
const commercialListStates = [
  {
    "path": "/facturas-proveedor",
    "host": "app-facturas-proveedor-list",
    "loading": "Cargando facturas de proveedor",
    "error": "No fue posible cargar las facturas.",
    "empty": "Sin resultados.",
    "label": "numeroFactura",
    "prefix": ""
  },
  {
    "path": "/notas-credito-proveedor",
    "host": "app-notas-credito-proveedor-list",
    "loading": "Cargando notas de crédito de proveedor",
    "error": "No fue posible cargar las notas.",
    "empty": "Sin resultados.",
    "label": "numeroNotaCredito",
    "prefix": ""
  },
  {
    "path": "/devoluciones-proveedor",
    "host": "app-devoluciones-proveedor-list",
    "loading": "Cargando devoluciones",
    "error": "No fue posible cargar las devoluciones a proveedor.",
    "empty": "No hay devoluciones para los filtros seleccionados.",
    "label": "numeroDevolucion",
    "prefix": ""
  },
  {
    "path": "/pedidos-venta",
    "host": "app-pedidos-venta-list",
    "loading": "Cargando pedidos de venta",
    "error": "No fue posible cargar los pedidos.",
    "empty": "Sin resultados.",
    "label": "id",
    "prefix": "PED-"
  },
  {"path":"/evaluaciones-proveedor","host":"app-evaluaciones-proveedor","loading":"Cargando evaluaciones","error":"No fue posible cargar las evaluaciones.","empty":"No hay evaluaciones para los filtros seleccionados.","label":"id","prefix":""},
  {"path":"/devoluciones-clientes","host":"app-devoluciones-cliente-list","loading":"Cargando devoluciones","error":"No fue posible cargar las devoluciones de clientes.","empty":"No hay devoluciones para los filtros seleccionados.","label":"id","prefix":"#"}
] as const;
for (const caso of commercialListStates) {
  test('QA-UI-01 estados internos: listado comercial ' + caso.path, async ({ page }) => {
    test.setTimeout(120_000);
    const scope = page.locator(caso.host);
    const table = scope.getByRole('table');
    const empty = table.getByText(caso.empty, { exact: true });
    await certificarReintentos(page, caso.path, scope, caso.loading, caso.error,
      table.or(scope.locator('footer')), empty,
      async () => { await page.goto(caso.path); },
      async response => {
        const body = await data<{ items: Record<string, unknown>[]; totalCount: number }>(response);
        expect(Array.isArray(body.items)).toBe(true);
        expect(body.totalCount).toBeGreaterThanOrEqual(body.items.length);
        await expect(table).toBeVisible();
        if (!body.items.length) {
          await expect(empty).toBeVisible();
          return;
        }
        const label = body.items[0][caso.label];
        expect(label).toBeDefined();
        await expect(table.getByRole('cell', { name: caso.prefix + String(label), exact: true }).first()).toBeVisible();
        await expect(empty).toHaveCount(0);
      });
  });
}


test('QA-UI-01 estados internos: movimientos de inventario y recuperación del Kardex', async ({ page }) => {
  test.setTimeout(120_000);
  const scope = page.locator('app-movimientos-list');
  const table = scope.getByRole('table');
  const empty = scope.getByText('No hay movimientos registrados con los filtros seleccionados.', { exact: true });
  await certificarReintentos(page, '/inventario/movimientos/paged', scope, 'Cargando Kardex',
    'No fue posible consultar el Kardex.', table.or(scope.locator('mat-paginator')), empty,
    async () => { await page.goto('/inventario/movimientos'); },
    async (response) => {
      const body = await data<{ items: { id: number }[] }>(response);
      expect(Array.isArray(body.items)).toBe(true);
      await expect(table).toBeVisible();
      if (body.items.length) {
        await expect(table.getByRole('button', { name: 'Ver movimiento ' + body.items[0].id, exact: true })).toBeVisible();
        await expect(empty).toHaveCount(0);
      } else {
        await expect(empty).toBeVisible();
      }
    });
});
test('QA-UI-01 estados internos: cuentas por pagar y recuperación', async ({ page }) => {
  test.setTimeout(120_000);
  const scope = page.locator('app-cuentas-por-pagar');
  const table = scope.getByRole('table');
  const empty = scope.getByText('No hay cuentas por pagar para los filtros seleccionados.', { exact: true });
  await certificarReintentos(page, '/cuentas-por-pagar', scope, 'Cargando cuentas por pagar',
    'No fue posible cargar las cuentas por pagar.', table.or(scope.locator('mat-paginator')), empty,
    async () => { await page.goto('/cuentas-por-pagar'); },
    async (response) => {
      const body = await data<{ items: { id: number }[] }>(response);
      expect(Array.isArray(body.items)).toBe(true);
      if (body.items.length) {
        await expect(table.locator('td.mat-column-id').filter({ hasText: new RegExp('^\\s*' + body.items[0].id + '\\s*$') })).toBeVisible();
        await expect(empty).toHaveCount(0);
      } else {
        await expect(empty).toBeVisible();
        await expect(table).toHaveCount(0);
      }
    });
});


const editorRoutes = [
  {
    "api": "/clientes",
    "create": "/clientes/nuevo",
    "edit": "/clientes/1/editar",
    "host": "app-cliente-form",
    "form": "cliente-form-institucional",
    "error": "No se pudo cargar el cliente.",
    "loading": "Cargando registro"
  },
  {
    "api": "/proveedores",
    "create": "/proveedores/nuevo",
    "edit": "/proveedores/1/editar",
    "host": "app-proveedor-form",
    "form": "proveedor-form-institucional",
    "error": "No se pudo cargar el registro.",
    "loading": "Cargando registro"
  },
  {
    "api": "/categorias",
    "create": "/categorias/nueva",
    "edit": "/categorias/1/editar",
    "host": "app-categoria-form",
    "form": "categoria-form-institucional",
    "error": "No pudimos cargar la categoría.",
    "loading": "Cargando categoría"
  },
  {
    "api": "/sucursales",
    "create": "/sucursales/nueva",
    "edit": "/sucursales/1/editar",
    "host": "app-sucursal-form",
    "form": "sucursal-form-institucional",
    "error": "No se pudo cargar la sucursal.",
    "loading": "Cargando sucursal"
  },
  {
    "api": "/tipo-clientes",
    "create": "/tipo-clientes/nuevo",
    "edit": "/tipo-clientes/1/editar",
    "host": "app-tipo-cliente-form",
    "form": "tipo-cliente-form-institucional",
    "error": "No se pudo cargar el registro.",
    "loading": "Cargando registro"
  }
] as const;
for (const caso of editorRoutes) {
  test('QA-UI-01 formularios: alta y validación local ' + caso.create, async ({ page }) => {
    const writes = trackWrites(page, caso.api);
    const scope = page.locator(caso.host);
    const form = scope.locator('form#' + caso.form);
    const name = form.locator('input[formControlName="nombre"]');
    const save = form.locator('button[type="submit"]');
    await page.goto(caso.create);
    await expect(name).toBeVisible();
    await expect(name).toBeEnabled();
    await expect(name).toHaveValue('');
    await expect(save).toBeDisabled();
    await name.fill('Nombre QA sin guardar');
    await expect(name).toHaveValue('Nombre QA sin guardar');
    await name.clear();
    await name.press('Tab');
    await expect(save).toBeDisabled();
    await comprobarAnchoRecuperacion(page, caso.create);
    await name.fill('Borrador QA descartado');
    const cancel = scope.getByRole('button', { name: 'Cancelar', exact: true });
    await expect(cancel).toBeEnabled();
    await cancel.click();
    await aceptarDescarteInstitucional(page);
    await expect(page).toHaveURL(new RegExp(caso.api + '$'));
    expect(writes).toEqual([]);
  });

  test('QA-UI-01 formularios: detalle de edición y recuperación ' + caso.edit, async ({ page }) => {
    test.setTimeout(120_000);
    const id = fixtureId(caso.edit, new RegExp('^' + caso.api + '/(\\d+)/editar$'));
    const api = caso.api + '/' + id;
    const path = api + '/editar';
    const scope = page.locator(caso.host);
    const form = scope.locator('form#' + caso.form);
    const name = form.locator('input[formControlName="nombre"]');
    const save = form.locator('button[type="submit"]');
    const loading = scope.getByRole('status').filter({ hasText: caso.loading });
    const error = scope.getByRole('alert').filter({ hasText: caso.error });
    const writes = trackWrites(page, caso.api);
    const matches = (url: URL) => localApi(url) && url.pathname === api;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let attempt = 0;
    await page.route(matches, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      const current = ++attempt;
      if (current === 1) await hold;
      await route.fulfill({
        status: current === 1 ? 503 : 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
        body: JSON.stringify({
          success: current === 3, data: current === 3 ? { id, nombre: 'Respuesta incompleta de QA' } : null,
          message: '', errors: []
        })
      });
    });
    try {
      const unavailable = responseFor(page, api);
      await page.goto(path);
      await expect(loading).toBeVisible();
      await expect(loading).toHaveAttribute('aria-busy', 'true');
      if (await save.count()) await expect(save).toBeDisabled();
      release();
      expect((await unavailable).status()).toBe(503);
      await expect(error).toBeVisible();
      await expect(save).toBeDisabled();
      await expect(name).toBeDisabled();
      for (const rejected of [false, true]) {
        const reading = responseFor(page, api);
        await page.reload();
        const result = await reading;
        expect(result.status()).toBe(200);
        expect((await result.json()).success).toBe(rejected);
        await expect(error).toBeVisible();
        await expect(save).toBeDisabled();
        await expect(name).toBeDisabled();
      }
      expect(attempt).toBe(3);
      await page.unroute(matches);
      const next = responseFor(page, api);
      await page.reload();
      const response = await next;
      const record = await data<{ id: number; nombre: string }>(response);
      expect(record.id).toBe(id);
      expect(record.nombre.trim().length).toBeGreaterThan(0);
      const headers = await response.request().allHeaders();
      expect(headers.authorization).toMatch(/^Bearer /);
      expect(headers['x-empresa-id']).toBe('1');
      await expect(name).toHaveValue(record.nombre);
      await expect(name).toBeEnabled();
      await expect(error).toHaveCount(0);
      await comprobarAnchoRecuperacion(page, caso.edit);
      expect(writes).toEqual([]);
    } finally {
      release();
      await page.unroute(matches);
    }
  });
}


// Cierre real de los lotes de cuatro y ocho. Sólo el MySQL descartable del
// barrido puede materializar las operaciones de prueba.
test('QA-UI-01 cierre 4+8: persistencia real y listados por empresa', async () => {
  test.setTimeout(300_000);
  const connection = process.env.ConnectionStrings__DefaultConnection || '';
  if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
      process.env.PHASE7_API_URL !== 'http://127.0.0.1:5005' ||
      !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(connection)) {
    throw new Error('Cierre de QA denegado fuera del MySQL descartable.');
  }

  const a = await apiAutenticada(1);
  try {
    const b = await apiAutenticada(2);
    try {
      const reader = await apiAutenticada(1, QA_CLOSURE_READER);
      const anon = await apiRequest.newContext({ baseURL: apiOrigin });
      try {
        const known = (canonical: string) => fixtureId(canonical, /\/(\d+)(?:\/[^/]+)?$/);
        const tag = 'QA-CIERRE-' + Date.now().toString(36);
        const productId = known('/productos/1');
        const sucursalId = known('/sucursales/1/editar');
        const facturaId = known('/facturas/1');
        const facturaProveedorId = known('/facturas-proveedor/1');
        const recepcionId = known('/recepciones-compra/1');
        type Entity = { id: number };
        const persisted = async (path: string, id: number) => {
          expect((await data<Entity>(await a.get(path + '/' + id))).id).toBe(id);
        };
        const create = async (path: string, body?: Record<string, unknown>) => {
          const response = await a.post(path, { data: body, maxRedirects: 0 });
          expect(response.ok(), 'Operación real de QA: ' + path.split('/').slice(0, 2).join('/') +
            ', HTTP ' + response.status()).toBe(true);
          return await data<Entity>(response);
        };

        const solicitud = await create('/solicitudes-compra', {
          notas: tag, detalles: [{ productoId: productId, cantidadSolicitada: 1 }]
        });
        await persisted('/solicitudes-compra', solicitud.id);
        await test.step('Solicitudes: editar borrador y verificar catálogos propios', async () => {
          const proveedorId = known('/proveedores/1/editar');
          expect((await data<Entity>(await a.get('/proveedores/' + proveedorId))).id).toBe(proveedorId);
          expect((await data<Entity>(await a.get('/productos/' + productId))).id).toBe(productId);
          const body = { proveedorId, notas: tag + ' editada', detalles: [{ productoId: productId, cantidadSolicitada: 2 }] };
          const path = '/solicitudes-compra/' + solicitud.id;
          expect((await reader.put(path, { data: body })).status()).toBe(403);
          expect([403, 404]).toContain((await b.put(path, { data: body })).status());
          await data<Entity>(await a.put(path, { data: body }));
          const edited = await data<{ proveedorId: number; notas: string; detalles: { productoId: number; cantidadSolicitada: number }[] }>(await a.get(path));
          expect(edited.proveedorId).toBe(proveedorId);
          expect(edited.notas).toBe(body.notas);
          expect(edited.detalles).toContainEqual(expect.objectContaining({ productoId: productId, cantidadSolicitada: 2 }));
        });
        await test.step('Solicitudes: enviar y aprobar en API real', async () => {
          const assertEstado = async (codigo: number, nombre: string) => {
            const row = await data<{ id: number; estado: number | string }>(await a.get('/solicitudes-compra/' + solicitud.id));
            expect(row.id).toBe(solicitud.id);
            expect([codigo, nombre]).toContain(row.estado);
          };
          await create('/solicitudes-compra/' + solicitud.id + '/enviar');
          await assertEstado(2, 'Solicitada');
          await create('/solicitudes-compra/' + solicitud.id + '/aprobar');
          await assertEstado(3, 'Aprobada');
        });
        const centro = await create('/centros-costo', { codigo: tag, nombre: tag, tipo: 1, sucursalId });
        await persisted('/centros-costo', centro.id);
        const evaluacion = await create('/evaluaciones-proveedor/recepciones/' + recepcionId + '/generar');
        await persisted('/evaluaciones-proveedor', evaluacion.id);
        await test.step('Evaluaciones: reejecución idempotente y referencia de recepción', async () => {
          const replay = await create('/evaluaciones-proveedor/recepciones/' + recepcionId + '/generar');
          expect(replay.id).toBe(evaluacion.id);
          const detail = await data<{ id: number; recepcionCompraId: number }>(await a.get('/evaluaciones-proveedor/' + evaluacion.id));
          expect(detail.recepcionCompraId).toBe(recepcionId);
          expect([403, 404]).toContain((await b.get('/evaluaciones-proveedor/' + evaluacion.id)).status());
          expect([403, 404]).toContain((await b.post('/evaluaciones-proveedor/recepciones/' + recepcionId + '/generar')).status());
        });
        const cuenta = await create('/cuentas-por-pagar/generar', {
          facturaProveedorId, condicionPago: 2,
          fechaVencimientoUtc: new Date(Date.now() + 30 * 86_400_000).toISOString()
        });
        await persisted('/cuentas-por-pagar', cuenta.id);
        await test.step('Cuentas por pagar: registrar y revertir una aplicación contable ficticia', async () => {
          type Cuenta = { saldo: number; aplicaciones: { idempotencyKey: string; revertida: boolean }[] };
          const cc = '/cuentas-por-pagar/' + cuenta.id;
          const read = async () => await data<Cuenta>(await a.get(cc));
          const initial = await read();
          expect(initial.saldo).toBeGreaterThan(1);
          const key = tag + '-APLICACION';
          const payload = { tipo: 1, monto: 1, idempotencyKey: key, fechaAplicacionUtc: new Date().toISOString() };
          await create(cc + '/aplicaciones', payload);
          const aplicado = await read();
          await create(cc + '/aplicaciones', payload);
          const repetido = await read();
          expect(repetido.saldo).toBeCloseTo(aplicado.saldo, 4);
          expect(repetido.aplicaciones.filter(item => item.idempotencyKey === key)).toHaveLength(1);
          expect((await a.post(cc + '/aplicaciones', { data: { ...payload, monto: 2 } })).status()).toBe(409);
          expect(aplicado.saldo).toBeCloseTo(initial.saldo - 1, 4);
          expect(aplicado.aplicaciones).toContainEqual(expect.objectContaining({ idempotencyKey: key, revertida: false }));
          await create(cc + '/aplicaciones/revertir', {
            idempotencyKey: key, motivo: 'Reversión de comprobación en MySQL QA', fechaReversionUtc: new Date().toISOString()
          });
          const revertido = await read();
          expect(revertido.saldo).toBeCloseTo(initial.saldo, 4);
          expect(revertido.aplicaciones).toContainEqual(expect.objectContaining({ idempotencyKey: key, revertida: true }));
        });

        const blockedWrites = [
          { path: '/solicitudes-compra', body: { notas: tag, detalles: [{ productoId: productId, cantidadSolicitada: 1 }] } },
          { path: '/centros-costo', body: { codigo: tag + '-R', nombre: tag, tipo: 1, sucursalId } },
          { path: '/evaluaciones-proveedor/recepciones/' + recepcionId + '/generar' },
          { path: '/cuentas-por-pagar/' + cuenta.id + '/aplicaciones',
            body: { tipo: 1, monto: 1, idempotencyKey: tag, fechaAplicacionUtc: new Date().toISOString() } }
        ];
        for (const write of blockedWrites) {
          await test.step('Rol de lectura: denegar escritura ' + write.path.split('/').slice(0, 2).join('/'), async () => {
            expect((await reader.post(write.path, { data: write.body, maxRedirects: 0 })).status()).toBe(403);
          });
        }

        const cases = [
          { path: '/cuentas-por-cobrar', id: facturaId, paged: false },
          { path: '/solicitudes-compra', id: solicitud.id, paged: true },
          { path: '/centros-costo', id: centro.id, paged: true },
          { path: '/cotizaciones', id: known('/cotizaciones/1'), paged: true },
          { path: '/facturas-proveedor', id: facturaProveedorId, paged: true },
          { path: '/notas-credito-proveedor', id: known('/notas-credito-proveedor/1'), paged: true },
          { path: '/devoluciones-proveedor', id: known('/devoluciones-proveedor/1'), paged: true },
          { path: '/pedidos-venta', id: known('/pedidos-venta/1'), paged: true },
          { path: '/evaluaciones-proveedor', id: evaluacion.id, paged: true },
          { path: '/devoluciones-clientes', id: known('/devoluciones-clientes/1'), paged: true },
          { path: '/inventario/movimientos/paged', id: null, paged: true },
          { path: '/cuentas-por-pagar', id: cuenta.id, paged: true }
        ] as const;
        const rows = async (ctx: APIRequestContext, path: string, paged: boolean) => {
          const payload = await data<Entity[] | { items: Entity[]; totalCount?: number; total?: number }>(
            await ctx.get(path, { maxRedirects: 0 }));
          if (!paged && Array.isArray(payload)) return { ids: payload.map(row => row.id), total: payload.length };
          if (paged && !Array.isArray(payload) && Array.isArray(payload.items)) {
            const total = path === '/centros-costo' ? payload.total : payload.totalCount;
            if (typeof total === 'number' && Number.isSafeInteger(total) && total >= payload.items.length) {
              return { ids: payload.items.map(row => row.id), total };
            }
          }
          throw new Error('Contrato de listado inválido en ' + path);
        };
        for (const item of cases) {
          let etapa = 'lectura propia';
          try {
            await test.step(item.path + ' — datos propios, vacío y autenticación', async () => {
              const own = await rows(a, item.path, item.paged);
              expect(own.total, 'sin registro propio en QA').toBeGreaterThan(0);
              if (item.id !== null) expect(own.ids, 'no se leyó el registro propio persistido').toContain(item.id);
              etapa = 'listado de empresa de prueba sin datos';
              const empty = await rows(b, item.path, item.paged);
              etapa = 'conteo de empresa de prueba sin datos';
              expect(empty.total, 'empresa de prueba vacía: conteo').toBe(0);
              etapa = 'filas de empresa de prueba sin datos';
              expect(empty.ids.length, 'empresa de prueba vacía: filas').toBe(0);
              etapa = 'lectura con rol restringido';
              const lector = await rows(reader, item.path, item.paged);
              expect(lector.total).toBeLessThanOrEqual(own.total);
              const ownIds = new Set(own.ids);
              expect(lector.ids.every(id => ownIds.has(id))).toBe(true);
              etapa = 'rechazo de sesión anónima';
              expect((await anon.get(item.path, { maxRedirects: 0 })).status()).toBe(401);
            });
          } catch {
            // Conservar el resultado de las demás rutas; nunca revelar los datos.
            expect.soft(false, 'Evidencia de cierre incompleta: ' + item.path + ' — ' + etapa).toBe(true);
          }
        }
        await test.step('Cuentas por cobrar: proyección exacta de facturas y saldo elegible', async () => {
          type Account = { id: number; estado: string; saldoPendiente: number };
          const projected = await data<Account[]>(await a.get('/cuentas-por-cobrar'));
          const invoice = await data<Account>(await a.get('/facturas/' + facturaId));
          expect(invoice.saldoPendiente).toBeGreaterThan(0);
          expect(projected).toContainEqual(expect.objectContaining({ id: facturaId, saldoPendiente: invoice.saldoPendiente }));
          expect(projected.every(x => x.saldoPendiente > 0 && !['anulada', 'cancelada'].includes(x.estado.toLowerCase()))).toBe(true);
        });
        await test.step('Solicitudes: rechazo persistido y permiso de decisión', async () => {
          const row = await create('/solicitudes-compra', { notas: tag + ' rechazo', detalles: [{ productoId: productId, cantidadSolicitada: 1 }] });
          const path = '/solicitudes-compra/' + row.id;
          await create(path + '/enviar');
          const body = { motivo: tag + ' motivo' };
          expect((await reader.post(path + '/rechazar', { data: body })).status()).toBe(403);
          expect([403, 404]).toContain((await b.post(path + '/rechazar', { data: body })).status());
          await create(path + '/rechazar', body);
          const rejected = await data<{ estado: number | string; motivoRechazo: string }>(await a.get(path));
          expect([4, 'Rechazada']).toContain(rejected.estado);
          expect(rejected.motivoRechazo).toBe(body.motivo);
        });
        await test.step('Cuentas por pagar: anulación después de revertir la aplicación', async () => {
          const path = '/cuentas-por-pagar/' + cuenta.id;
          const body = { motivo: tag + ' anulación', fechaAnulacionUtc: new Date().toISOString() };
          expect((await reader.post(path + '/anular', { data: body })).status()).toBe(403);
          expect([403, 404]).toContain((await b.post(path + '/anular', { data: body })).status());
          await create(path + '/anular', body);
          const annulled = await data<{ estado: number | string; motivoAnulacion: string }>(await a.get(path));
          expect([4, 'Anulada']).toContain(annulled.estado);
          expect(annulled.motivoAnulacion).toBe(body.motivo);
        });
        await test.step('Kardex: filtro por producto, origen y correlación persistida', async () => {
          type Movement = { id: number; productoId: number; correlationId: string; origenTipo: string | null; origenId: number | null };
          type PageResult = { items: Movement[]; totalCount: number };
          const path = '/inventario/movimientos/paged';
          const query = { productoId: productId, page: 1, pageSize: 20 };
          const list = await data<PageResult>(await a.get(path, { params: query }));
          expect(list.totalCount).toBeGreaterThan(0);
          expect(list.items.every(x => x.productoId === productId)).toBe(true);
          const linked = list.items.find(x => !!x.correlationId && !!x.origenTipo && !!x.origenId);
          expect(linked, 'movimiento persistido con origen y correlación').toBeDefined();
          if (!linked) throw new Error('No hay movimiento tipado para acreditar el filtro');
          const params = { ...query, correlationId: linked.correlationId, origenTipo: linked.origenTipo!, origenId: linked.origenId! };
          const filtered = await data<PageResult>(await a.get(path, { params }));
          expect(filtered.items).toContainEqual(expect.objectContaining({ id: linked.id, productoId: productId }));
          expect(filtered.items.every(x => x.correlationId === linked.correlationId && x.origenId === linked.origenId)).toBe(true);
          expect((await data<PageResult>(await b.get(path, { params }))).totalCount).toBe(0);
          const none = await data<PageResult>(await a.get(path, { params: { ...query, correlationId: tag + '-SIN-MOV' } }));
          expect(none.totalCount).toBe(0);
          expect(none.items).toHaveLength(0);
        });
        await test.step('Centros de costo: cuatro tipos, catálogo, código por empresa y ciclo de vida', async () => {
          const branchB = await data<Entity>(await b.post('/sucursales', {
            data: { codigo: tag + '-SB', nombre: tag + ' B', empresaId: 2, zonaHoraria: 'America/Tegucigalpa' }
          }));
          expect((await data<Entity>(await a.get('/sucursales/' + sucursalId))).id).toBe(sucursalId);
          expect((await data<Entity>(await b.get('/sucursales/' + branchB.id))).id).toBe(branchB.id);
          type Center = Entity & { codigo: string; nombre: string; activo: boolean; tipo: number; sucursalId: number | null };
          for (const tipo of [1, 2, 3, 4]) {
            const codigo = tag + '-T' + tipo;
            const body = { codigo, nombre: codigo, tipo, sucursalId: tipo === 1 ? sucursalId : null };
            const bodyB = { ...body, sucursalId: tipo === 1 ? branchB.id : null };
            const own = await create('/centros-costo', body);
            const other = await data<Center>(await b.post('/centros-costo', { data: bodyB }));
            const path = '/centros-costo/' + own.id;
            const otherPath = '/centros-costo/' + other.id;
            expect(own.id).not.toBe(other.id);
            expect((await data<Center>(await a.get(path))).codigo).toBe(codigo.toUpperCase());
            expect((await data<Center>(await b.get(otherPath))).codigo).toBe(codigo.toUpperCase());
            expect((await a.post('/centros-costo', { data: body })).status()).toBe(400);
            expect([403, 404]).toContain((await b.get(path)).status());
            expect([403, 404]).toContain((await a.get(otherPath)).status());
            expect([403, 404]).toContain((await b.put(path, { data: { ...bodyB, activo: true } })).status());
            expect((await reader.post('/centros-costo', { data: { ...body, codigo: codigo + '-R' } })).status()).toBe(403);
            expect((await reader.put(path, { data: { ...body, activo: true } })).status()).toBe(403);
            expect((await reader.patch(path + '/desactivar')).status()).toBe(403);
            expect((await reader.delete(path)).status()).toBe(403);
            if (tipo === 1) {
              expect((await a.post('/centros-costo', { data: { ...body, codigo: codigo + '-X', sucursalId: branchB.id } })).status()).toBe(403);
              expect((await a.put(path, { data: { ...body, activo: true, sucursalId: branchB.id } })).status()).toBe(403);
            }
            await data<Center>(await a.put(path, { data: { ...body, nombre: codigo + ' editado', activo: true } }));
            expect((await data<Center>(await a.get(path))).nombre).toBe(codigo + ' editado');
            expect((await data<Center>(await a.patch(path + '/desactivar'))).activo).toBe(false);
            const inactive = await data<{ items: Center[]; total: number }>(await a.get('/centros-costo', { params: { termino: codigo, tipo, activo: false, pagina: 1, tamanoPagina: 20 } }));
            expect(inactive.items.map(x => x.id)).toEqual([own.id]);
            expect((await data<Center>(await a.patch(path + '/activar'))).activo).toBe(true);
            const active = await data<Center[]>(await a.get('/centros-costo/activos', { params: tipo === 1 ? { tipo, sucursalId } : { tipo } }));
            expect(active.map(x => x.id)).toContain(own.id);
            expect(active.map(x => x.id)).not.toContain(other.id);
            expect((await a.delete(path)).ok()).toBe(true);
            expect((await a.get(path)).status()).toBe(404);
            expect((await data<Center>(await b.get(otherPath))).id).toBe(other.id);
            expect((await b.delete(otherPath)).ok()).toBe(true);
          }
          expect((await rows(b, '/centros-costo', true)).total).toBe(0);
        });
      } finally {
        await anon.dispose();
        await reader.dispose();
      }
    } finally { await b.dispose(); }
  } finally { await a.dispose(); }
});


// Segunda vuelta de las diez rutas: persistencia por la UI y comprobación
// de permisos con un lector real, no sustitutos de respuesta del navegador.
for (const caso of editorRoutes) {
  test('QA-UI-01 cierre formularios: altas y ediciones con MySQL ' + caso.api, async ({ page }) => {
    test.setTimeout(240_000);
    if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
        process.env.PHASE7_API_URL !== 'http://127.0.0.1:5005' ||
        !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/
          .test(process.env.ConnectionStrings__DefaultConnection ?? '')) {
      throw new Error('Persistencia de formularios denegada fuera del MySQL descartable QA.');
    }

    type RecordQa = { id: number; nombre: string; empresaId?: number };
    const tag = 'QA cierre ' + Date.now().toString(36);
    const edited = tag + ' editado';
    const scope = page.locator(caso.host);
    const form = scope.locator('form#' + caso.form);
    const name = form.locator('input[formControlName="nombre"]');
    const save = form.locator('button[type="submit"]');
    const modal = page.locator('.solqaryn-modal--s');
    const a = await apiAutenticada(1);
    try {
      const reader = await apiAutenticada(1, QA_CLOSURE_READER);
      try {
        const b = await apiAutenticada(2);
        try {
          async function guardar(path: string, method: 'POST' | 'PUT') {
            await expect(save).toBeEnabled();
            await save.click();
            await expect(modal).toBeVisible();
            await expect(modal.getByRole('heading', {
              name: method === 'POST' ? 'Confirmar creación' : 'Confirmar actualización', exact: true
            })).toBeVisible();
            const response = responseFor(page, path, {}, method);
            await modal.getByRole('button', { name: 'Guardar', exact: true }).click();
            const actual = await response;
            const headers = await actual.request().allHeaders();
            expect(headers.authorization).toMatch(/^Bearer /);
            expect(headers['x-empresa-id']).toBe('1');
            const row = await data<RecordQa>(actual);
            expect(Number.isSafeInteger(row.id) && row.id > 0).toBe(true);
            const payload = actual.request().postDataJSON() as Record<string, unknown>;
            await expect(page).toHaveURL(new RegExp(caso.api + '$'));
            return { row, payload };
          }

          await page.goto(caso.create);
          await expect(name).toBeEnabled();
          await name.fill(tag);
          if (caso.api === '/sucursales') {
            const companies = await data<{ id: number; nombre: string; activa: boolean }[]>(await a.get('/empresas'));
            const own = companies.find(company => company.id === 1 && company.activa);
            if (!own) throw new Error('Empresa propietaria QA no disponible en el catálogo.');
            await form.locator('input[formControlName="codigo"]').fill('QA-' + Date.now().toString(36));
            await selectOption(page, form.locator('mat-select[formControlName="empresaId"]'), own.nombre);
          }
          const created = await guardar(caso.api, 'POST');
          const detail = caso.api + '/' + created.row.id;
          const read = async (ctx: APIRequestContext) => await data<RecordQa>(await ctx.get(detail));
          const original = await read(a);
          expect(original.id).toBe(created.row.id);
          expect(original.nombre).toBe(tag);
          if (caso.api === '/sucursales') expect(original.empresaId).toBe(1);

          await page.goto(detail + '/editar');
          await expect(name).toHaveValue(tag);
          await name.fill(edited);
          const updated = await guardar(detail, 'PUT');
          expect(updated.row.id).toBe(original.id);
          expect((await read(a)).nombre).toBe(edited);
          expect((await read(reader)).nombre).toBe(edited);
          const deniedCreate = await reader.post(caso.api, {
            data: { ...created.payload, nombre: tag + ' sin permiso' }, maxRedirects: 0
          });
          expect(deniedCreate.status()).toBe(403);
          const deniedEdit = await reader.put(detail, {
            data: { ...updated.payload, nombre: tag + ' sin permiso' }, maxRedirects: 0
          });
          expect(deniedEdit.status()).toBe(403);
          expect((await read(a)).nombre).toBe(edited);

          const list = await data<RecordQa[] | { items: RecordQa[] }>(await b.get(caso.api, {
            // Sucursales validates the page size before evaluating the tenant-scoped query.
            params: { pagina: 1, tamanoPagina: caso.api === '/sucursales' ? 25 : 200 }, maxRedirects: 0
          }));
          const visible = Array.isArray(list) ? list : list.items;
          expect(Array.isArray(visible)).toBe(true);
          expect(visible.some(record => record.id === original.id)).toBe(false);
          expect([403, 404]).toContain((await b.get(detail, { maxRedirects: 0 })).status());
          expect([403, 404]).toContain((await b.put(detail, {
            data: { ...updated.payload, nombre: tag + ' ajeno' }, maxRedirects: 0
          })).status());
          expect((await read(a)).nombre).toBe(edited);

          if (['/categorias', '/sucursales', '/proveedores'].includes(caso.api)) {
            // No external storage calls: prove the newly created empty gallery and
            // tenant/role boundaries in the actual API of the disposable runner.
            const gallery = caso.api === '/categorias' ? detail + '/imagenes' : detail + '/galeria/empresas/1';
            const current = await data<{ version: string; imagenes: unknown[] }>(await a.get(gallery));
            expect(Array.isArray(current.imagenes)).toBe(true);
            expect(current.imagenes).toHaveLength(0);
            expect([403, 404]).toContain((await b.get(gallery)).status());
            expect((await reader.put(gallery, { multipart: { Version: current.version ?? '' } })).status()).toBe(403);
            expect((await data<{ imagenes: unknown[] }>(await a.get(gallery))).imagenes).toHaveLength(0);
          }
          if (caso.api === '/clientes') {
            type Credit = { id: number; clienteId: number; limiteCredito: number; diasCredito: number; bloqueadoAutomaticamente: boolean; montoExcepcion: number | null };
            const byClient = '/creditos-clientes/cliente/' + original.id;
            const credit = page.locator('section[aria-labelledby="credito-cliente-title"]');
            const creditMatch = (url: URL) => localApi(url) && url.pathname === byClient;
            await page.route(creditMatch, async route => {
              if (route.request().method() !== 'GET') { await route.continue(); return; }
              await route.fulfill({ status: 200, contentType: 'application/json',
                headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
                body: JSON.stringify({ success: false, data: [], message: 'QA rechazo controlado', errors: [] }) });
            });
            try {
              const rejected = responseFor(page, byClient);
              await page.goto(detail + '/editar');
              expect((await rejected).status()).toBe(200);
              await expect(credit.getByRole('alert').filter({hasText:'No se pudo cargar la política de crédito.'})).toBeVisible();
              await expect(credit.getByRole('button', {name:'Crear política',exact:true})).toHaveCount(0);
            } finally { await page.unroute(creditMatch); }
            const creditLoad = responseFor(page, byClient);
            await credit.getByRole('button', { name: 'Actualizar', exact: true }).click();
            expect(await data<Credit[]>(await creditLoad)).toHaveLength(0);
            await expect(credit.getByRole('heading', { name: 'Crédito del cliente' })).toBeVisible();
            await expect(credit.getByRole('alert')).toHaveCount(0);
            const baseMonetaria = await data<{codigo:string}>(await a.get('/creditos-clientes/moneda-base'));
            expect(baseMonetaria.codigo).toBe('HNL');
            await expect(credit.locator('input[formControlName="moneda"]')).toHaveValue(baseMonetaria.codigo);
            await expect(credit.locator('input[formControlName="moneda"]')).not.toBeEditable();
            await credit.locator('input[formControlName="limiteCredito"]').fill('100');
            await credit.locator('input[formControlName="diasCredito"]').fill('30');
            async function creditAction(button: string, method: string, endpoint: string, heading: string, confirm: string) {
              const baseline = await data<Credit[]>(await a.get(byClient));
              const matches = (url: URL) => localApi(url) && url.pathname === endpoint;
              await page.route(matches, async route => {
                if (route.request().method() !== method) { await route.continue(); return; }
                await route.fulfill({ status: 200, contentType: 'application/json',
                  headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
                  body: JSON.stringify({ success: false, data: null, message: 'QA rechazo controlado', errors: [] }) });
              });
              try {
                await credit.getByRole('button', { name: button, exact: true }).click();
                await expect(modal.getByRole('heading', { name: heading, exact: true })).toBeVisible();
                const response = responseFor(page, endpoint, {}, method);
                await modal.getByRole('button', { name: confirm, exact: true }).click();
                expect((await response).status()).toBe(200);
                const alert = credit.getByTestId('credito-operacion-error');
                await expect(alert).toHaveCount(1);
                await expect(alert).toHaveAttribute('role','alert');
                await expect(alert).toHaveText('No se confirmó la operación de crédito. Actualiza la política antes de reintentar.');
                await expect(credit.getByRole('button', {name:button,exact:true})).toBeEnabled();
                expect(await data<Credit[]>(await a.get(byClient))).toEqual(baseline);
              } finally { await page.unroute(matches); }
              await credit.getByRole('button', { name: button, exact: true }).click();
              await expect(modal.getByRole('heading', { name: heading, exact: true })).toBeVisible();
              const response = responseFor(page, endpoint, {}, method);
              await modal.getByRole('button', { name: confirm, exact: true }).click();
              const saved = await data<Credit>(await response);
              await expect(credit.getByTestId('credito-operacion-error')).toHaveCount(0);
              return saved;
            }
            const policy = await creditAction('Crear política', 'POST', '/creditos-clientes', 'Confirmar política de crédito', 'Guardar');
            expect(policy.clienteId).toBe(original.id);
            expect(policy.limiteCredito).toBe(100);
            const endpoint = '/creditos-clientes/' + policy.id;
            await credit.locator('input[formControlName="limiteCredito"]').fill('150');
            const changed = await creditAction('Guardar política', 'PUT', endpoint, 'Confirmar política de crédito', 'Guardar');
            expect(changed.limiteCredito).toBe(150);
            expect((await data<Credit>(await a.get(endpoint))).limiteCredito).toBe(150);
            expect((await data<Credit>(await reader.get(endpoint))).id).toBe(policy.id);
            expect((await b.get(endpoint)).status()).toBe(404);
            expect(await data<Credit[]>(await b.get(byClient))).toHaveLength(0);
            expect((await reader.put(endpoint, { data: { moneda: 'HNL', limiteCredito: 200, diasCredito: 30 } })).status()).toBe(403);
            expect((await b.put(endpoint, { data: { moneda: 'HNL', limiteCredito: 200, diasCredito: 30 } })).status()).toBe(404);
            const future = new Date(Date.now() + 86_400_000).toISOString();
            for (const action of [
              { method: 'POST', suffix: '/bloqueo-automatico', data: { motivo: 'Cruce QA' } },
              { method: 'DELETE', suffix: '/bloqueo-automatico', data: undefined },
              { method: 'POST', suffix: '/excepcion', data: { monto: 999, vigenteHastaUtc: future } },
              { method: 'DELETE', suffix: '/excepcion', data: undefined }
            ]) {
              expect((await b.fetch(endpoint + action.suffix, { method: action.method, data: action.data })).status()).toBe(404);
              expect((await reader.fetch(endpoint + action.suffix, { method: action.method, data: action.data })).status()).toBe(403);
            }
            expect((await data<Credit>(await a.get(endpoint))).limiteCredito).toBe(150);
            await credit.locator('input[formControlName="motivo"]').fill('Bloqueo ficticio QA');
            expect((await creditAction('Aplicar bloqueo', 'POST', endpoint + '/bloqueo-automatico', 'Aplicar bloqueo de crédito', 'Confirmar')).bloqueadoAutomaticamente).toBe(true);
            expect((await creditAction('Liberar bloqueo', 'DELETE', endpoint + '/bloqueo-automatico', 'Liberar bloqueo de crédito', 'Confirmar')).bloqueadoAutomaticamente).toBe(false);
            await credit.locator('input[formControlName="monto"]').fill('10');
            await credit.locator('input[formControlName="vigenteHastaLocal"]').fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
            expect((await creditAction('Autorizar excepción', 'POST', endpoint + '/excepcion', 'Autorizar excepción de crédito', 'Confirmar')).montoExcepcion).toBe(10);
            expect((await creditAction('Revocar excepción', 'DELETE', endpoint + '/excepcion', 'Revocar excepción de crédito', 'Confirmar')).montoExcepcion).toBeNull();
            const persisted = await data<Credit>(await a.get(endpoint));
            expect(persisted.limiteCredito).toBe(150);
            expect(persisted.bloqueadoAutomaticamente).toBe(false);
            expect(persisted.montoExcepcion).toBeNull();
            await comprobarAnchoRecuperacion(page, 'crédito del cliente persistido');
          }
        } finally { await b.dispose(); }
      } finally { await reader.dispose(); }
    } finally { await a.dispose(); }
  });
}


type ClosureRecord = { id: number; estado?: number | string; observaciones?: string; motivoAnulacion?: string; total?: number; detalles?: { id: number }[] };
async function withClosureActors(run: (a: APIRequestContext, b: APIRequestContext, reader: APIRequestContext) => Promise<void>) {
  const a = await apiAutenticada(1);
  try {
    const b = await apiAutenticada(2);
    try {
      const reader = await apiAutenticada(1, QA_CLOSURE_READER);
      try { await run(a, b, reader); } finally { await reader.dispose(); }
    } finally { await b.dispose(); }
  } finally { await a.dispose(); }
}
function closingFixture(route: string): number {
  return fixtureId(route, /\/(\d+)(?:\/[^/]+)?$/);
}
async function closingPost<T>(ctx: APIRequestContext, path: string, body?: Record<string, unknown>, key?: string): Promise<T> {
  const response = await ctx.post(path, { data: body, headers: key ? { 'Idempotency-Key': key } : undefined, maxRedirects: 0 });
  // Identify the precise failed contract without logging request data, headers or secrets.
  expect(response.ok(), 'POST ' + path + ' HTTP ' + response.status()).toBe(true);
  return data<T>(response);
}
async function closingRead<T>(ctx: APIRequestContext, path: string): Promise<T> {
  return data<T>(await ctx.get(path, { maxRedirects: 0 }));
}
async function closingForeign(b: APIRequestContext, path: string) {
  expect([403, 404]).toContain((await b.get(path, { maxRedirects: 0 })).status());
}
async function closingProduct(a: APIRequestContext, tag: string) {
  const almacenId = closingFixture('/almacenes/1/editar');
  const color = await closingPost<ClosureRecord>(a, '/colores', { nombre: tag, codigoVisual: '#355C7D' });
  const sku = (tag + '-SKU').toUpperCase();
  const product = await data<ClosureRecord>(await a.post('/productos', { multipart: {
    Nombre: tag, Descripcion: 'Producto aislado para cierre QA', AlmacenInicialId: String(almacenId),
    Cantidad: '12', Costo: '100', Precio: '180', UmbralStockBajo: '1',
    'Variantes[0].ColorId': String(color.id), 'Variantes[0].Sku': sku,
    'Variantes[0].Cantidad': '12', 'Variantes[0].Costo': '100', 'Variantes[0].Precio': '180',
    'Variantes[0].UmbralStockBajo': '1', 'Variantes[0].Activo': 'true'
  } }));
  const variants = await closingRead<{ id: number; sku: string; productoId: number; activo: boolean }[]>(a, '/productos/' + product.id + '/variantes');
  const matching = variants.filter(v => v.sku === sku && v.productoId === product.id && v.activo);
  expect(matching).toHaveLength(1);
  return { productoId: product.id, productoVarianteId: matching[0].id, almacenId };
}
function closingPayment() {
  const manifest: RouteFixtureManifest = JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST || '{}');
  const fixture = manifest['/facturas/1/pagos'];
  if (!fixture || !('url' in fixture) || !fixture.paymentMethod) throw new Error('Método de pago local no acreditado');
  return fixture.paymentMethod;
}
async function closingDenied(reader: APIRequestContext, b: APIRequestContext, path: string, body?: Record<string, unknown>) {
  expect((await reader.post(path, { data: body, maxRedirects: 0 })).status()).toBe(403);
  expect([400, 403, 404]).toContain((await b.post(path, { data: body, maxRedirects: 0 })).status());
}

test('QA-UI-01 cierre residual compras: factura, devolución y nota de crédito de proveedor', async ({ page }) => {
  test.setTimeout(240_000);
  await withClosureActors(async (a, b, reader) => {
    const tag = 'QA-DOC-' + Date.now().toString(36);
    const { productoId, productoVarianteId, almacenId } = await closingProduct(a, tag);
    const proveedorId = closingFixture('/proveedores/1/editar');
    async function openDetail(path:string, fixtureRoute:string, field:string, prefix:string, selector:string){
      const previousPath=fixtureRoute.replace(/\/1$/, '/'+closingFixture(fixtureRoute));
      const before=await closingRead<ClosureRecord & Record<string,unknown>>(a,previousPath);
      const after=await closingRead<ClosureRecord & Record<string,unknown>>(a,path);
      expect(before.id).not.toBe(after.id);
      const initial=responseFor(page,previousPath);
      await page.goto(previousPath);
      expect((await data<ClosureRecord>(await initial)).id).toBe(before.id);
      const host=page.locator(selector);
      await expect(host.getByRole('heading',{name:prefix+String(before[field]),exact:true})).toBeVisible();
      await host.evaluate(el=>el.setAttribute('data-qa-detail-instance','retained'));
      const pending=responseFor(page,path);
      await page.evaluate(next=>{
        history.pushState(history.state,'',next);
        dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
      },path);
      expect((await data<ClosureRecord>(await pending)).id).toBe(after.id);
      await expect(host.getByRole('heading',{name:prefix+String(after[field]),exact:true})).toBeVisible();
      await expect(host).toHaveAttribute('data-qa-detail-instance','retained');
    }
    async function uiTransition(path:string,suffix:string,button:string,modalTitle?:string,modalButton?:string,motivo?:string,motivoEnPagina=false){
      const endpoint=path+suffix;
      const host=page.locator('main');
      const trigger=host.getByRole('button',{name:button,exact:true});
      const modal=page.locator('app-alert-dialog');
      if(motivo&&(!modalTitle||motivoEnPagina))await host.getByRole('textbox',{name:'Motivo de anulación',exact:true}).fill(motivo);
      const response=responseFor(page,endpoint,{},'POST');
      await trigger.click();
      if(modalTitle){
        await expect(modal.getByRole('heading',{name:modalTitle,exact:true})).toBeVisible();
        if(motivo&&!motivoEnPagina)await modal.getByRole('textbox',{name:'Motivo',exact:true}).fill(motivo);
        await modal.getByRole('button',{name:modalButton||button,exact:true}).click();
      }
      const saved=await data<ClosureRecord>(await response);
      expect(saved.id).toBe(Number(path.split('/').at(-1)));
      if(motivo)expect(saved.motivoAnulacion).toBe(motivo);
      return saved;
    }
    const order = await closingPost<ClosureRecord>(a, '/ordenes-compra', {
      proveedorId, moneda: 'HNL', observaciones: tag, fechaEsperadaUtc: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      detalles: [{ productoId, productoVarianteId, cantidadOrdenada: 4, precioUnitario: 100, descuento: 0, impuesto: 0 }]
    }, tag + '-OC');
    await closingPost<ClosureRecord>(a, '/ordenes-compra/' + order.id + '/enviar-aprobacion');
    await closingPost<ClosureRecord>(a, '/ordenes-compra/' + order.id + '/aprobar');
    const approved = await closingRead<ClosureRecord>(a, '/ordenes-compra/' + order.id);
    expect([3, 'Aprobada']).toContain(approved.estado);
    expect(approved.detalles).toHaveLength(1);
    const ordenCompraDetalleId = approved.detalles![0].id;
    const receipt = await closingPost<ClosureRecord>(a, '/recepciones-compra', {
      ordenCompraId: order.id, observaciones: tag, detalles: [{ ordenCompraDetalleId, almacenId, cantidadRecibida: 4, cantidadDanada: 0, cantidadFaltante: 0, cantidadSobrante: 0 }]
    }, tag + '-RC');
    await closingPost<ClosureRecord>(a, '/recepciones-compra/' + receipt.id + '/confirmar');
    const received = await closingRead<ClosureRecord>(a, '/recepciones-compra/' + receipt.id);
    expect([2, 'Recibida']).toContain(received.estado);
    expect(received.detalles).toHaveLength(1);

    const invoiceBody = { proveedorId, ordenCompraId: order.id, numeroFactura: tag, fechaEmisionUtc: new Date().toISOString(),
      moneda: 'HNL', observaciones: tag, detalles: [{ ordenCompraDetalleId, cantidadFacturada: 4, precioUnitario: 100, descuento: 0, impuesto: 0 }] };
    const invoice = await closingPost<ClosureRecord>(a, '/facturas-proveedor', invoiceBody);
    const invoicePath = '/facturas-proveedor/' + invoice.id;
    await closingForeign(b, invoicePath);
    const updatedInvoice = { ...invoiceBody, observaciones: tag + ' editada' };
    expect((await reader.put(invoicePath, { data: updatedInvoice })).status()).toBe(403);
    expect([400, 403, 404]).toContain((await b.put(invoicePath, { data: updatedInvoice })).status());
    await data<ClosureRecord>(await a.put(invoicePath, { data: updatedInvoice }));
    expect((await closingRead<ClosureRecord>(a, invoicePath)).observaciones).toBe(updatedInvoice.observaciones);
    await closingDenied(reader, b, invoicePath + '/registrar');
    await openDetail(invoicePath,'/facturas-proveedor/1','numeroFactura','Factura ','app-factura-proveedor-detail');
    await uiTransition(invoicePath,'/registrar','Registrar','Registrar factura de proveedor');
    const registered = await closingRead<ClosureRecord>(a, invoicePath);
    expect([2, 'Registrada']).toContain(registered.estado);
    expect(registered.total).toBe(400);

    const returnBody = { recepcionCompraId: receipt.id, facturaProveedorId: invoice.id, motivo: tag,
      detalles: [{ recepcionCompraDetalleId: received.detalles![0].id, cantidad: 1 }] };
    type ProviderReturn = ClosureRecord & { facturaProveedorId: number; recepcionCompraId: number; totalCredito: number; detalles: { id: number; cantidad: number }[] };
    const returned = await closingPost<ProviderReturn>(a, '/devoluciones-proveedor', returnBody, tag + '-DEV');
    const returnPath = '/devoluciones-proveedor/' + returned.id;
    const updateReturn = { motivo: tag + ' editada', detalles: [{ recepcionCompraDetalleId: received.detalles![0].id, cantidad: 2 }] };
    await closingForeign(b, returnPath);
    expect((await reader.put(returnPath, { data: updateReturn })).status()).toBe(403);
    expect([400, 403, 404]).toContain((await b.put(returnPath, { data: updateReturn })).status());
    await data<ProviderReturn>(await a.put(returnPath, { data: updateReturn }));
    await closingDenied(reader, b, returnPath + '/confirmar');
    await openDetail(returnPath,'/devoluciones-proveedor/1','numeroDevolucion','','app-devolucion-proveedor-detail');
    await uiTransition(returnPath,'/confirmar','Confirmar','Confirmar devolución a proveedor','Confirmar');
    const confirmedReturn = await closingRead<ProviderReturn>(a, returnPath);
    expect([2, 'Confirmada']).toContain(confirmedReturn.estado);
    expect(confirmedReturn.facturaProveedorId).toBe(invoice.id);
    expect(confirmedReturn.recepcionCompraId).toBe(receipt.id);
    expect(confirmedReturn.detalles[0].cantidad).toBe(2);
    expect(confirmedReturn.totalCredito).toBe(200);

    type Note = ClosureRecord & { facturaProveedorId: number; devolucionProveedorId: number | null; totalCredito: number };
    const noteBody = { numeroNotaCredito: tag + '-NC', facturaProveedorId: invoice.id, devolucionProveedorId: returned.id,
      fechaEmisionUtc: new Date().toISOString(), moneda: 'HNL', motivo: tag, subtotalCredito: 100, impuestoCredito: 0 };
    const note = await closingPost<Note>(a, '/notas-credito-proveedor', noteBody);
    const notePath = '/notas-credito-proveedor/' + note.id;
    const noteUpdate = { ...noteBody, subtotalCredito: 200, observaciones: tag + ' editada' };
    await closingForeign(b, notePath);
    expect((await reader.put(notePath, { data: noteUpdate })).status()).toBe(403);
    expect([400, 403, 404]).toContain((await b.put(notePath, { data: noteUpdate })).status());
    await data<Note>(await a.put(notePath, { data: noteUpdate }));
    await closingDenied(reader, b, notePath + '/registrar');
    await openDetail(notePath,'/notas-credito-proveedor/1','numeroNotaCredito','Nota de crédito ','app-nota-credito-proveedor-detail');
    await uiTransition(notePath,'/registrar','Registrar','Registrar nota de crédito de proveedor','Registrar');
    const registeredNote = await closingRead<Note>(a, notePath);
    expect([2, 'Registrada']).toContain(registeredNote.estado);
    expect(registeredNote.facturaProveedorId).toBe(invoice.id);
    expect(registeredNote.devolucionProveedorId).toBe(returned.id);
    expect(registeredNote.totalCredito).toBe(200);
    // The only accepted state sequence here is registered note -> annulled note,
    // confirmed return -> annulled return, then registered invoice -> annulled invoice.
    // This verifies persisted document states, not an unimplemented stock/refund side effect.
    for (const [path, label] of [[notePath, 'nota'], [returnPath, 'devolución'], [invoicePath, 'factura']] as const) {
      const body = { motivo: tag + ' ' + label };
      await closingDenied(reader, b, path + '/anular', body);
      const read=responseFor(page,path);
      await page.goto(path);
      await data<ClosureRecord>(await read);
      await uiTransition(path,'/anular','Anular',path===invoicePath?'Anular factura de proveedor':path===returnPath?'Anular devolución a proveedor':'Anular nota de crédito de proveedor',path===invoicePath?'Anular factura':'Anular',body.motivo,path!==invoicePath);
      const actual = await closingRead<ClosureRecord>(a, path);
      expect([3, 'Anulada']).toContain(actual.estado);
      expect(actual.motivoAnulacion).toBe(body.motivo);
    }
  });
});

test('QA-UI-01 cierre residual ventas: cotización, pedido, factura y reserva', async () => {
  test.setTimeout(240_000);
  await withClosureActors(async (a, b, reader) => {
    const tag = 'QA-VENTA-' + Date.now().toString(36);
    const { productoId, productoVarianteId, almacenId } = await closingProduct(a, tag);
    const clienteId = closingFixture('/clientes/1/editar');
    const payment = closingPayment();
    const quoteBody = { clienteId, observaciones: tag, detalles: [{ productoId, productoVarianteId, cantidad: 1, precioUnitario: 180 }] };
    const quote = await closingPost<ClosureRecord>(a, '/cotizaciones', quoteBody);
    const quotePath = '/cotizaciones/' + quote.id;
    const edit = { ...quoteBody, id: quote.id, observaciones: tag + ' editada' };
    await closingForeign(b, quotePath);
    expect((await reader.put(quotePath, { data: edit })).status()).toBe(403);
    expect([400, 403, 404]).toContain((await b.put(quotePath, { data: edit })).status());
    await data<ClosureRecord>(await a.put(quotePath, { data: edit }));
    expect((await closingRead<ClosureRecord>(a, quotePath)).observaciones).toBe(edit.observaciones);
    await closingDenied(reader, b, quotePath + '/duplicar');
    const copy = await closingPost<ClosureRecord>(a, quotePath + '/duplicar');
    expect(copy.id).not.toBe(quote.id);
    expect([1, 'Borrador']).toContain(copy.estado);
    const copyPath = '/cotizaciones/' + copy.id;
    await closingPost<ClosureRecord>(a, copyPath + '/enviar');
    await closingPost<ClosureRecord>(a, copyPath + '/rechazar', { motivo: tag });
    expect([4, 'Rechazada']).toContain((await closingRead<ClosureRecord>(a, copyPath)).estado);
    await closingDenied(reader, b, quotePath + '/enviar');
    await closingPost<ClosureRecord>(a, quotePath + '/enviar');
    expect([2, 'Enviada']).toContain((await closingRead<ClosureRecord>(a, quotePath)).estado);
    await closingDenied(reader, b, quotePath + '/aceptar');
    await closingPost<ClosureRecord>(a, quotePath + '/aceptar');
    expect([3, 'Aceptada']).toContain((await closingRead<ClosureRecord>(a, quotePath)).estado);
    await closingDenied(reader, b, quotePath + '/convertir');
    await closingPost<ClosureRecord>(a, quotePath + '/convertir');
    expect([5, 'Convertida']).toContain((await closingRead<ClosureRecord>(a, quotePath)).estado);
    type Order = ClosureRecord & { cotizacionId: number; facturaId: number | null; facturado: boolean; ventaId: number | null; total: number };
    const orders = await data<{ items: Order[]; totalCount: number }>(await a.get('/pedidos-venta', { params: { cotizacionId: quote.id, page: 1, pageSize: 20 } }));
    expect(orders.totalCount).toBe(1);
    expect(orders.items).toHaveLength(1);
    const order = orders.items[0];
    const path = '/pedidos-venta/' + order.id;
    await closingForeign(b, path);
    const update = { id: order.id, observaciones: tag + ' pedido editado' };
    expect((await reader.put(path, { data: update })).status()).toBe(403);
    expect([400, 403, 404]).toContain((await b.put(path, { data: update })).status());
    await data<Order>(await a.put(path, { data: update }));
    expect((await closingRead<Order>(a, path)).observaciones).toBe(update.observaciones);
    const assignment = { asignaciones: [{ productoVarianteId, almacenId, cantidad: 1 }] };
    await closingDenied(reader, b, path + '/confirmar', assignment);
    await closingPost<Order>(a, path + '/confirmar', assignment);
    const confirmedOrder = await closingRead<Order>(a, path);
    expect([2, 'Confirmado']).toContain(confirmedOrder.estado);
    expect(confirmedOrder.total).toBeGreaterThan(0);
    const billing = { metodoPago: payment.codigo, totalEsperado: confirmedOrder.total };
    await closingDenied(reader, b, path + '/facturar', billing);
    const sale = await closingPost<ClosureRecord>(a, path + '/facturar', billing);
    const invoiced = await closingRead<Order>(a, path);
    expect(invoiced.facturado).toBe(true);
    expect(invoiced.ventaId).toBe(sale.id);
    expect(invoiced.facturaId).toBeGreaterThan(0);
    type InvoicePayment = { id: number; monto: number; anulado: boolean; fechaPago: string };
    type Invoice = { id: number; ventaId: number; saldoPendiente: number; total: number; totalPagado: number; cobroIdempotente: boolean; pagos: InvoicePayment[] };
    const invoice = await closingRead<Invoice>(a, '/facturas/' + invoiced.facturaId);
    expect(invoice.ventaId).toBe(sale.id);
    expect(invoice.saldoPendiente).toBeGreaterThan(0);
    expect(await closingRead<Invoice[]>(a, '/cuentas-por-cobrar')).toContainEqual(expect.objectContaining({ id: invoice.id, saldoPendiente: invoice.saldoPendiente }));
    // Local cash ledger only; no payment-provider call. Prove the paid state
    // is excluded by the read-only accounts receivable projection.
    const paymentPath = '/facturas/' + invoice.id + '/pagos';
    const paymentBody = {
      claveIdempotencia: globalThis.crypto.randomUUID(), saldoEsperado: invoice.saldoPendiente,
      monto: invoice.saldoPendiente, metodoPago: payment.codigo
    };
    // El contrato de cobro exige UUID no vacío en formato D. No reutilizar
    // la etiqueta comercial como clave ni relajar la validación del servicio.
    expect((await a.post(paymentPath, { data: { ...paymentBody, claveIdempotencia: tag + '-PAGO' }, maxRedirects: 0 })).status()).toBe(400);
    expect((await reader.post(paymentPath, { data: paymentBody, maxRedirects: 0 })).status()).toBe(403);
    expect([403, 404]).toContain((await b.post(paymentPath, { data: paymentBody, maxRedirects: 0 })).status());
    const unchanged = await closingRead<Invoice>(a, '/facturas/' + invoice.id);
    expect(unchanged.saldoPendiente).toBe(invoice.saldoPendiente);
    expect(unchanged.pagos).toEqual(invoice.pagos);
    const applied = await closingPost<Invoice>(a, paymentPath, paymentBody);
    expect(applied.cobroIdempotente).toBe(true);
    expect(applied.saldoPendiente).toBe(0);
    expect(applied.pagos).toHaveLength(invoice.pagos.length + 1);
    // FechaPago se origina en UTC. MySQL datetime(6) conserva microsegundos,
    // mientras la respuesta del alta puede conservar el séptimo decimal de .NET
    // y el marcador Z. Comparar todos los campos a la precisión persistible,
    // sin perder microsegundos ni aceptar desplazamientos de zona horaria.
    const paymentDateAtStoragePrecision = (value: string): string => {
      const parts = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,7}))?Z?$/.exec(value);
      if (!parts) throw new Error('Fecha de pago fuera del contrato UTC de persistencia');
      return parts[1] + '.' + (parts[2] || '').padEnd(6, '0').slice(0, 6);
    };
    const atStoragePrecision = (payments: InvoicePayment[]) =>
      payments.map(p => ({ ...p, fechaPago: paymentDateAtStoragePrecision(p.fechaPago) }));
    const persistedPayment = await closingRead<Invoice>(a, '/facturas/' + invoice.id);
    expect(persistedPayment.saldoPendiente).toBe(0);
    expect(persistedPayment.totalPagado).toBe(invoice.total);
    expect(atStoragePrecision(persistedPayment.pagos)).toEqual(atStoragePrecision(applied.pagos));
    const replay = await closingPost<Invoice>(a, paymentPath, paymentBody);
    expect(replay.saldoPendiente).toBe(0);
    expect(replay.totalPagado).toBe(invoice.total);
    expect(replay.pagos).toEqual(persistedPayment.pagos);
    const recovered = await closingPost<Invoice>(a, paymentPath + '/recuperar', { claveIdempotencia: paymentBody.claveIdempotencia });
    expect(recovered.saldoPendiente).toBe(0);
    expect(recovered.totalPagado).toBe(invoice.total);
    expect(recovered.pagos).toEqual(persistedPayment.pagos);
    const paid = await closingRead<Invoice>(a, '/facturas/' + invoice.id);
    expect(paid.saldoPendiente).toBe(0);
    expect(paid.totalPagado).toBe(invoice.total);
    expect(paid.pagos).toEqual(persistedPayment.pagos);
    expect((await closingRead<Invoice[]>(a, '/cuentas-por-cobrar')).some(x => x.id === invoice.id)).toBe(false);

    const cancelQuote = await closingPost<ClosureRecord>(a, '/cotizaciones', quoteBody);
    await closingPost<ClosureRecord>(a, '/cotizaciones/' + cancelQuote.id + '/enviar');
    await closingPost<ClosureRecord>(a, '/cotizaciones/' + cancelQuote.id + '/aceptar');
    const cancelOrder = await closingPost<Order>(a, '/pedidos-venta', { cotizacionId: cancelQuote.id, observaciones: tag }, tag + '-CANCEL');
    const cancelPath = '/pedidos-venta/' + cancelOrder.id;
    type Stock = { id: number; stockFisico: number; stockReservado: number; stockDisponible: number; stockTransito: number };
    type Reserve = { id: number; estado: string; ventaId: number | null; motivoLiberacion: string | null;
      detalles: { productoVarianteId: number; almacenId: number; cantidadReservada: number; cantidadConsumida: number }[] };
    const stockForOrder = async (): Promise<Stock> => {
      const result = await data<{ items: Stock[]; totalCount: number }>(await a.get('/existencias-variante', {
        params: { page: 1, pageSize: 20, productoVarianteId, almacenId, soloRaizAlmacen: true }
      }));
      expect(result.totalCount).toBe(1);
      expect(result.items).toHaveLength(1);
      const { id, stockFisico, stockReservado, stockDisponible, stockTransito } = result.items[0];
      return { id, stockFisico, stockReservado, stockDisponible, stockTransito };
    };
    const activeReservesForVariant = async (): Promise<Reserve[]> => {
      const relevant: Reserve[] = [];
      for (let page = 1; ; page++) {
        const result = await data<{ items: Reserve[]; totalCount: number }>(await a.get('/reservas-inventario', {
          params: { estado: 'Activa', almacenId, page, pageSize: 100 }
        }));
        relevant.push(...result.items.filter(r => r.detalles.some(d =>
          d.productoVarianteId === productoVarianteId && d.almacenId === almacenId)));
        if (page * 100 >= result.totalCount) break;
        expect(result.items).toHaveLength(100);
        expect(page).toBeLessThan(100);
      }
      return relevant;
    };
    const beforeReservation = await stockForOrder();
    expect(await activeReservesForVariant()).toHaveLength(0);
    await closingPost<Order>(a, cancelPath + '/confirmar', assignment);
    const active = await activeReservesForVariant();
    expect(active).toHaveLength(1);
    const reservePath = '/reservas-inventario/' + active[0].id;
    const reserved = await closingRead<Reserve>(a, reservePath);
    expect(reserved.estado).toBe('Activa');
    expect(reserved.ventaId).toBeNull();
    expect(reserved.detalles).toEqual([expect.objectContaining({
      productoVarianteId, almacenId, cantidadReservada: 1, cantidadConsumida: 0
    })]);
    const held = { ...beforeReservation, stockReservado: beforeReservation.stockReservado + 1,
      stockDisponible: beforeReservation.stockDisponible - 1 };
    expect(await stockForOrder()).toEqual(held);
    await closingDenied(reader, b, cancelPath + '/anular', { motivo: tag });
    // Mantener la prohibición de anular con reserva activa. Primero comprobar
    // el rechazo exacto y que no alteró pedido/reserva/stock.
    const blocked = await a.post(cancelPath + '/anular', { data: { motivo: tag }, maxRedirects: 0 });
    expect(blocked.status()).toBe(400);
    expect(await blocked.json()).toEqual(expect.objectContaining({
      success: false, message: expect.stringContaining('reserva de inventario activa')
    }));
    expect([2, 'Confirmado']).toContain((await closingRead<Order>(a, cancelPath)).estado);
    expect((await closingRead<Reserve>(a, reservePath)).estado).toBe('Activa');
    expect(await stockForOrder()).toEqual(held);
    // Liberación formal con RBAC real; repetir comprueba que no libera unidades dos veces.
    await closingDenied(reader, b, reservePath + '/liberar', { motivo: tag });
    expect(await stockForOrder()).toEqual(held);
    const released = await closingPost<Reserve>(a, reservePath + '/liberar', { motivo: tag });
    expect(released.estado).toBe('Liberada');
    expect(released.motivoLiberacion).toBe(tag);
    expect(await stockForOrder()).toEqual(beforeReservation);
    expect((await closingPost<Reserve>(a, reservePath + '/liberar', { motivo: tag })).estado).toBe('Liberada');
    expect(await stockForOrder()).toEqual(beforeReservation);
    await closingPost<Order>(a, cancelPath + '/anular', { motivo: tag });
    const canceled = await closingRead<Order>(a, cancelPath);
    expect([3, 'Anulado']).toContain(canceled.estado);
    expect(canceled.facturado).toBe(false);
    expect(canceled.motivoAnulacion).toBe(tag);
    expect((await closingRead<Reserve>(a, reservePath)).estado).toBe('Liberada');
    expect(await stockForOrder()).toEqual(beforeReservation);
    expect((await a.post(cancelPath + '/anular', { data: { motivo: tag }, maxRedirects: 0 })).status()).toBe(400);
    expect(await stockForOrder()).toEqual(beforeReservation);
    console.info('QA_P2_ANULACION_RESERVA_PASS');
  });
});

test('QA-UI-01 cierre residual devolución de cliente: alta, confirmación y anulación', async () => {
  test.setTimeout(180_000);
  await withClosureActors(async (a, b, reader) => {
    const tag = 'QA-DEVCLI-' + Date.now().toString(36);
    const { productoId, productoVarianteId } = await closingProduct(a, tag);
    const clienteId = closingFixture('/clientes/1/editar');
    const payment = closingPayment();
    const sale = await closingPost<ClosureRecord>(a, '/ventas', {
      clienteId, clienteNombre: tag, metodoPago: payment.codigo, estadoPago: 'Pendiente', notas: tag,
      envioExonerado: true, motivoExoneracionEnvio: 'Retiro en mostrador QA',
      detalles: [{ productoId, productoVarianteId, cantidad: 1, precioUnitario: 180 }]
    });
    await closingPost<ClosureRecord>(a, '/ventas/' + sale.id + '/confirmar');
    const confirmedSale = await closingRead<ClosureRecord>(a, '/ventas/' + sale.id);
    expect(confirmedSale.estado).toBe('Confirmada');
    expect(confirmedSale.detalles).toHaveLength(1);
    const invoice = await closingRead<ClosureRecord>(a, '/facturas/venta/' + sale.id);
    type ClientReturn = ClosureRecord & { ventaId: number; facturaId: number; montoReferencia: number; detalles: { id: number; cantidad: number; resolucion: number }[] };
    const body = { ventaId: sale.id, facturaId: invoice.id, observaciones: tag, detalles: [
      { ventaDetalleId: confirmedSale.detalles![0].id, cantidad: 1, resolucion: 3 }
    ] };
    expect((await reader.post('/devoluciones-clientes', { data: body, headers: { 'Idempotency-Key': tag + '-R' } })).status()).toBe(403);
    expect([400, 403, 404]).toContain((await b.post('/devoluciones-clientes', { data: body, headers: { 'Idempotency-Key': tag + '-B' } })).status());
    const created = await closingPost<ClientReturn>(a, '/devoluciones-clientes', body, tag);
    expect((await closingPost<ClientReturn>(a, '/devoluciones-clientes', body, tag)).id).toBe(created.id);
    const path = '/devoluciones-clientes/' + created.id;
    await closingForeign(b, path);
    await closingDenied(reader, b, path + '/confirmar');
    await closingPost<ClientReturn>(a, path + '/confirmar');
    const confirmed = await closingRead<ClientReturn>(a, path);
    expect([2, 'Confirmada']).toContain(confirmed.estado);
    expect(confirmed.ventaId).toBe(sale.id);
    expect(confirmed.facturaId).toBe(invoice.id);
    expect(confirmed.detalles[0].cantidad).toBe(1);
    expect(confirmed.montoReferencia).toBeGreaterThan(0);
    await closingDenied(reader, b, path + '/anular', { motivo: tag });
    await closingPost<ClientReturn>(a, path + '/anular', { motivo: tag });
    const canceled = await closingRead<ClientReturn>(a, path);
    expect([3, 'Anulada']).toContain(canceled.estado);
    expect(canceled.motivoAnulacion).toBe(tag);
  });
});

const detallesProveedor = [
  { base: '/facturas-proveedor', host: 'app-factura-proveedor-detail', field: 'numeroFactura', prefix: 'Factura ',
    carga: 'Cargando factura de proveedor', error: 'No fue posible cargar la factura de proveedor.',
    ausente: 'No se encontró la factura de proveedor o no está disponible.', invalido: 'Identificador de factura de proveedor inválido.' },
  { base: '/devoluciones-proveedor', host: 'app-devolucion-proveedor-detail', field: 'numeroDevolucion', prefix: '',
    carga: 'Cargando devolución a proveedor', error: 'No fue posible cargar la devolución a proveedor.',
    ausente: 'No se encontró la devolución a proveedor o no está disponible.', invalido: 'Identificador de devolución a proveedor inválido.' },
  { base: '/notas-credito-proveedor', host: 'app-nota-credito-proveedor-detail', field: 'numeroNotaCredito', prefix: 'Nota de crédito ',
    carga: 'Cargando nota de crédito de proveedor', error: 'No fue posible cargar la nota de crédito de proveedor.',
    ausente: 'No se encontró la nota de crédito de proveedor o no está disponible.', invalido: 'Identificador de nota de crédito de proveedor inválido.' }
] as const;

for (const caso of detallesProveedor) {
  test('QA-UI-01 estados internos: detalle documental ' + caso.base + '/1', async ({ page }) => {
    test.setTimeout(120_000);
    const id = fixtureId(caso.base + '/1', new RegExp('^' + caso.base + '/(\\d+)$'));
    const path = caso.base + '/' + id;
    const scope = page.locator(caso.host);
    const content = scope.locator('mat-card');
    const unavailable = scope.getByRole('alert').filter({ hasText: caso.ausente });
    const writes = trackWrites(page, caso.base);
    await certificarReintentos(page, path, scope, caso.carga, caso.error, content, unavailable,
      async () => { await page.goto(path); },
      async real => {
        const result = await data<{ id: number } & Record<string, unknown>>(real);
        expect(result.id).toBe(id);
        expect(typeof result[caso.field]).toBe('string');
        await expect(scope.getByRole('heading', { name: caso.prefix + String(result[caso.field]), exact: true })).toBeVisible();
        await expect(content.first()).toBeVisible();
      });
    const missing = caso.base + '/2147483647';
    const absent = responseFor(page, missing);
    await page.goto(missing);
    expect((await absent).status()).toBe(404);
    await expect(unavailable).toBeVisible();
    await expect(content).toHaveCount(0);
    await expect(scope.getByRole('link', { name: 'Volver', exact: true })).toBeVisible();
    await comprobarAnchoRecuperacion(page, 'detalle ausente ' + caso.base);

    const invalidReads: string[] = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (localApi(url) && url.pathname === caso.base + '/0' && request.method() === 'GET') invalidReads.push(url.pathname);
    });
    await page.goto(caso.base + '/0');
    await expect(scope.getByRole('alert').filter({ hasText: caso.invalido })).toBeVisible();
    await expect(scope.getByRole('button', { name: 'Reintentar', exact: true })).toHaveCount(0);
    await expect(content).toHaveCount(0);
    await expect(scope.getByRole('link', { name: 'Volver', exact: true })).toBeVisible();
    expect(invalidReads).toEqual([]);
    expect(writes).toEqual([]);
    await comprobarAnchoRecuperacion(page, 'identificador inválido ' + caso.base);
  });
}

const detallesVenta = [
  { base: '/cotizaciones', host: 'app-cotizacion-detail', prefix: 'Cotización COT-',
    carga: 'Cargando cotización', error: 'No fue posible cargar la cotización.',
    ausente: 'No se encontró la cotización o no está disponible.', invalido: 'Identificador de cotización inválido.' },
  { base: '/pedidos-venta', host: 'app-pedido-venta-detail', prefix: 'Pedido PED-',
    carga: 'Cargando pedido de venta', error: 'No fue posible cargar el pedido de venta.',
    ausente: 'No se encontró el pedido de venta o no está disponible.', invalido: 'Identificador de pedido de venta inválido.' },
  { base: '/devoluciones-clientes', host: 'app-devolucion-cliente-detail', prefix: 'Devolución #',
    carga: 'Cargando devolución de cliente', error: 'No fue posible cargar la devolución de cliente.',
    ausente: 'No se encontró la devolución de cliente o no está disponible.', invalido: 'Identificador de devolución de cliente inválido.' }
] as const;

for (const caso of detallesVenta) {
  test('QA-UI-01 estados internos: detalle de ventas ' + caso.base + '/1', async ({ page }) => {
    test.setTimeout(120_000);
    const id = fixtureId(caso.base + '/1', new RegExp('^' + caso.base + '/(\\d+)$'));
    const path = caso.base + '/' + id;
    const scope = page.locator(caso.host);
    const content = scope.locator('mat-card');
    const unavailable = scope.getByRole('alert').filter({ hasText: caso.ausente });
    const writes = trackWrites(page, caso.base);
    await certificarReintentos(page, path, scope, caso.carga, caso.error, content, unavailable,
      async () => { await page.goto(path); },
      async real => {
        const result = await data<{ id: number; detalles: { id: number }[] }>(real);
        expect(result.id).toBe(id);
        expect(result.detalles.length).toBeGreaterThan(0);
        await expect(scope.getByRole('heading', { name: caso.prefix + id, exact: true })).toBeVisible();
        await expect(content.first()).toBeVisible();
        await expect(scope.getByRole('table').locator('tbody tr')).toHaveCount(result.detalles.length);
      });
    const missing = caso.base + '/2147483647';
    const absent = responseFor(page, missing);
    await page.goto(missing);
    expect((await absent).status()).toBe(404);
    await expect(unavailable).toBeVisible();
    await expect(content).toHaveCount(0);
    await expect(scope.getByRole('link', { name: 'Volver', exact: true })).toBeVisible();
    await comprobarAnchoRecuperacion(page, 'detalle de ventas ausente ' + caso.base);

    const invalidReads: string[] = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (localApi(url) && url.pathname === caso.base + '/0' && request.method() === 'GET') invalidReads.push(url.pathname);
    });
    await page.goto(caso.base + '/0');
    await expect(scope.getByRole('alert').filter({ hasText: caso.invalido })).toBeVisible();
    await expect(scope.getByRole('button', { name: 'Reintentar', exact: true })).toHaveCount(0);
    await expect(content).toHaveCount(0);
    await expect(scope.getByRole('link', { name: 'Volver', exact: true })).toBeVisible();
    expect(invalidReads).toEqual([]);
    expect(writes).toEqual([]);
    await comprobarAnchoRecuperacion(page, 'identificador de ventas inválido ' + caso.base);
  });
}

type CatalogoCierre = { id: number; nombre: string; tipo: string; activo: boolean; orden: number; descripcion?: string; codigoVisual?: string; catalogoPadreId?: number; catalogoPadreNombre?: string; totalProductos: number; totalModelos: number };

const catalogosCierre = [
  { path: '/colores', singular: 'color', tipo: 'Color' },
  { path: '/tallas', singular: 'talla', tipo: 'Talla' },
  { path: '/marcas', singular: 'marca', tipo: 'Marca' },
  { path: '/modelos', singular: 'modelo', tipo: 'Modelo' }
] as const;

for (const caso of catalogosCierre) {
  test('QA-UI-01 cierre de catálogo: ' + caso.path, async ({ page }) => {
    test.setTimeout(240_000);
    await withClosureActors(async (a,b,reader) => {
      const tag = tableFixturePrefix(caso.tipo);
      const nombre = tag + '01';
      const editado = tag + '02';
      const segundo = tag + '03';
      const descripcion = 'Prueba aislada de cierre';
      const marca = caso.tipo === 'Modelo'
        ? await closingPost<CatalogoCierre>(a, '/marcas', { nombre: tag + 'MARCA', orden: 30 })
        : null;
      const values = (n: string, orden: number) => ({
        nombre: n, orden, descripcion,
        ...(caso.tipo === 'Color' ? { codigoVisual: '#355C7D' } : {}),
        ...(marca ? { catalogoPadreId: marca.id } : {})
      });
      const path = caso.path;
      const writes = trackWrites(page, path);
      const host = page.locator('app-catalogo-producto-list');
      const editor = page.locator('.solqaryn-modal--m').filter({ has: page.locator('input[formcontrolname="nombre"]') });
      const modal = page.locator('.solqaryn-modal--s');
      const table = host.getByRole('table');
      const input = host.getByPlaceholder('Buscar en ' + path.slice(1), { exact: true });
      const rowFor = (n: string) => table.getByRole('row').filter({ has: page.getByText(n, { exact: true }) });
      const dependency = (url: URL) => localApi(url) && url.pathname === '/marcas/activas';
      if (marca) await page.route(dependency, async route => {
        if (route.request().method() !== 'GET') { await route.continue(); return; }
        await route.fulfill({status:503,contentType:'application/json',
          headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
          body:JSON.stringify({success:false,data:null,message:'Indisponibilidad controlada',errors:[]})});
      });
      const initial = responseFor(page, path);
      await page.goto(path);
      await data<CatalogoCierre[]>(await initial);
      await expect(table).toBeVisible();
      await host.getByRole('button', { name: 'Nuevo ' + caso.singular, exact: true }).click();
      await comprobarAperturaDirecta(page, false);
      await expect(editor).toBeVisible();
      const guardar = editor.getByRole('button', { name: 'Guardar', exact: true });
      const campo = editor.locator('input[formcontrolname="nombre"]');
      await expect(guardar).toBeDisabled();
      await campo.fill('   ');
      await expect(guardar).toBeDisabled();
      await campo.fill(nombre);
      await editor.locator('input[formcontrolname="orden"]').fill('20');
      await editor.locator('textarea[formcontrolname="descripcion"]').fill(descripcion);
      if (caso.tipo === 'Color') {
        const hex = editor.locator('input[formcontrolname="codigoVisual"]:not([type="color"])');
        await hex.fill('#ABC');
        await expect(guardar).toBeDisabled();
        await hex.fill('#355C7D');
      }
      if (marca) {
        const error = editor.getByRole('alert').filter({hasText:'No fue posible cargar las marcas'});
        await expect(error).toBeVisible();
        await expect(guardar).toBeDisabled();
        await page.unroute(dependency);
        const recuperada = responseFor(page,'/marcas/activas');
        await error.getByRole('button',{name:'Reintentar marcas',exact:true}).click();
        expect((await data<CatalogoCierre[]>(await recuperada)).some(x=>x.id===marca.id)).toBe(true);
        await expect(error).toHaveCount(0);
        await expect(campo).toHaveValue(nombre);
        await selectOption(page,editor.locator('mat-select[formcontrolname="catalogoPadreId"]'),marca.nombre);
      }
      await expect(guardar).toBeEnabled();
      await guardar.click();
      await expect(modal.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
      await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(modal).toHaveCount(0);
      await expect(campo).toHaveValue(nombre);
      expect(writes).toEqual([]);
      await guardar.click();
      const creada = responseFor(page,path,{},'POST');
      await modal.getByRole('button',{name:'Guardar',exact:true}).click();
      const created = await data<CatalogoCierre>(await creada);
      expect(created).toMatchObject({nombre,tipo:caso.tipo,activo:true,orden:20,descripcion});
      expect(created.id).toBeGreaterThan(0);
      await expect(editor).toHaveCount(0);
      expect(writes).toEqual(['POST']);
      const itemPath = path + '/' + created.id;
      const persisted = await closingRead<CatalogoCierre>(a,itemPath);
      expect(persisted).toMatchObject({id:created.id,...values(nombre,20),activo:true});
      if (marca) expect(persisted.catalogoPadreNombre).toBe(marca.nombre);
      expect(persisted.totalProductos).toBe(0);
      expect(persisted.totalModelos).toBe(0);

      const other = await closingPost<CatalogoCierre>(a,path,values(segundo,10));
      const otroPath = path + '/' + other.id;
      expect(other.id).not.toBe(created.id);
      expect(await closingRead<CatalogoCierre>(a,otroPath)).toMatchObject({id:other.id,nombre:segundo,activo:true,orden:10});
      // Separar la regla de negocio real de un posible valor obsoleto del editor.
      // Ambas comprobaciones son obligatorias; no se sustituye la respuesta UI.
      const rechazoApi = await a.put(itemPath,{data:values(segundo,20),maxRedirects:0});
      expect([400,409], 'Unicidad de API directa en ' + path + ': HTTP ' + rechazoApi.status()).toContain(rechazoApi.status());
      const errorApi = await rechazoApi.json() as {success?:boolean;message?:string;detail?:string;title?:string};
      expect([errorApi.message,errorApi.detail,errorApi.title].filter(Boolean).join(' ')).toMatch(/ya existe|duplicad|unicidad|mismo nombre/i);
      expect((await closingRead<CatalogoCierre>(a,itemPath)).nombre).toBe(nombre);
      expect((await closingRead<CatalogoCierre>(a,otroPath)).nombre).toBe(segundo);
      const filtrada = responseFor(page,path,{buscar:tag});
      await input.fill(tag);
      const filtered = await data<CatalogoCierre[]>(await filtrada);
      expect(filtered.map(x=>x.id)).toEqual([other.id,created.id]);
      await expect(table.locator('tbody tr')).toHaveCount(2);
      await expect(table.locator('tbody tr').first()).toContainText(segundo);
      await expect(host.locator('.app-table-footer')).toHaveText('2 de 2 registro(s)');
      const row = rowFor(nombre);
      await row.getByRole('button',{name:'Ver '+nombre,exact:true}).click();
      const detalle = page.locator('app-consulta-registro-dialog');
      await expect(detalle.getByRole('heading',{name:caso.tipo+': '+nombre,exact:true})).toBeVisible();
      await expect(detalle).toContainText(descripcion);
      await detalle.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(detalle).toHaveCount(0);
      expect(writes).toEqual(['POST']);

      await row.getByRole('button',{name:'Editar '+nombre,exact:true}).click();
      await comprobarAperturaDirecta(page, true);
      await expect(campo).toHaveValue(nombre);
      await campo.fill(editado);
      await editor.getByRole('button',{name:'Cancelar',exact:true}).click();
      await aceptarDescarteInstitucional(page);
      await expect(editor).toHaveCount(0);
      expect((await closingRead<CatalogoCierre>(a,itemPath)).nombre).toBe(nombre);
      expect(writes).toEqual(['POST']);

      await row.getByRole('button',{name:'Editar '+nombre,exact:true}).click();
      await comprobarAperturaDirecta(page, true);
      await expect(campo).toHaveValue(nombre);
      await campo.fill(segundo);
      await campo.blur();
      await expect(campo).toHaveValue(segundo);
      await expect(guardar).toBeEnabled();
      await guardar.click();
      await expect(modal.locator('.app-alert__detail')).toHaveText('Nombre: '+segundo);
      const rechazo = responseFor(page,itemPath,{},'PUT');
      await modal.getByRole('button',{name:'Guardar',exact:true}).click();
      const duplicada = await rechazo;
      const enviado = duplicada.request().postDataJSON() as {nombre?:string;orden?:number;catalogoPadreId?:number|null};
      expect(enviado.nombre === segundo, 'El PUT debe enviar el nombre duplicado confirmado').toBe(true);
      expect(enviado.orden).toBe(20);
      if (marca) expect(enviado.catalogoPadreId).toBe(marca.id);
      expect([400,409], 'Rechazo de duplicado desde UI en ' + path + ': HTTP ' + duplicada.status()).toContain(duplicada.status());
      const errorUi = await duplicada.json() as {success?:boolean;message?:string;detail?:string;title?:string};
      expect([errorUi.message,errorUi.detail,errorUi.title].filter(Boolean).join(' ')).toMatch(/ya existe|duplicad|unicidad|mismo nombre/i);
      await expect(editor).toBeVisible();
      await expect(campo).toHaveValue(segundo);
      await expect(guardar).toBeEnabled();
      expect((await closingRead<CatalogoCierre>(a,itemPath)).nombre).toBe(nombre);
      expect((await closingRead<CatalogoCierre>(a,otroPath)).nombre).toBe(segundo);
      await campo.fill(editado);
      await campo.blur();
      await expect(campo).toHaveValue(editado);
      await guardar.click();
      await expect(modal.locator('.app-alert__detail')).toHaveText('Nombre: '+editado);
      const actualizada = responseFor(page,itemPath,{},'PUT');
      await modal.getByRole('button',{name:'Guardar',exact:true}).click();
      const respuestaActualizada = await actualizada;
      expect((respuestaActualizada.request().postDataJSON() as {nombre:string}).nombre === editado).toBe(true);
      expect((await data<CatalogoCierre>(respuestaActualizada)).nombre).toBe(editado);
      await expect(editor).toHaveCount(0);
      await expect(rowFor(editado)).toBeVisible();
      expect((await closingRead<CatalogoCierre>(a,itemPath)).nombre).toBe(editado);

      expect(await data<CatalogoCierre[]>(await b.get(path,{params:{buscar:tag}}))).toEqual([]);
      await closingForeign(b,itemPath);
      for (const response of [
        await b.put(itemPath,{data:values(editado+'-B',20)}),
        await b.patch(itemPath+'/desactivar',{data:{}}),
        await b.patch(itemPath+'/activar',{data:{}}),
        await b.delete(itemPath)
      ]) expect([403,404]).toContain(response.status());
      if (marca) {
        expect([400,403,404]).toContain((await b.post(path,{data:values(tag+'AJENO',15)})).status());
        expect((await a.patch('/marcas/'+marca.id+'/desactivar',{data:{}})).ok()).toBe(false);
        expect((await a.delete('/marcas/'+marca.id)).ok()).toBe(false);
        expect((await closingRead<CatalogoCierre>(a,'/marcas/'+marca.id)).activo).toBe(true);
      }
      expect((await data<CatalogoCierre[]>(await reader.get(path,{params:{buscar:tag}}))).map(x=>x.id)).toEqual([other.id,created.id]);
      for (const response of [
        await reader.post(path,{data:values(tag+'LECTOR',30)}),
        await reader.put(itemPath,{data:values(editado+'LECTOR',20)}),
        await reader.patch(itemPath+'/desactivar',{data:{}}),
        await reader.patch(itemPath+'/activar',{data:{}}),
        await reader.delete(itemPath)
      ]) expect(response.status()).toBe(403);
      const anon = await apiRequest.newContext({baseURL:apiOrigin});
      try { expect((await anon.get(path,{maxRedirects:0})).status()).toBe(401); } finally { await anon.dispose(); }
      expect(await closingRead<CatalogoCierre>(a,itemPath)).toMatchObject({nombre:editado,activo:true});

      const browser = page.context().browser();
      if (!browser) throw new Error('Navegador local no acreditado');
      const lectorContext = await browser.newContext({baseURL:frontendOrigin,viewport:page.viewportSize() ?? {width:320,height:844}});
      try {
        const lector = await lectorContext.newPage();
        await lector.goto('/login');
        await lector.locator('input[formcontrolname="nombreUsuario"]').fill(QA_CLOSURE_READER);
        await lector.locator('input[formcontrolname="password"]').fill(credentials().password);
        await lector.locator('button[type="submit"]').click();
        await lector.waitForURL(url=>url.pathname!=='/login',{timeout:20_000});
        const lectura = responseFor(lector,path);
        await lector.goto(path);
        const lecturaReal = await lectura;
        expect((await lecturaReal.request().allHeaders())['x-empresa-id']).toBe('1');
        await data<CatalogoCierre[]>(lecturaReal);
        const lectorHost = lector.locator('app-catalogo-producto-list');
        await expect(lectorHost.getByRole('table')).toBeVisible();
        await expect(lectorHost.getByRole('button',{name:'Nuevo '+caso.singular,exact:true})).toHaveCount(0);
        const buscarLector = responseFor(lector,path,{buscar:tag});
        await lectorHost.getByPlaceholder('Buscar en '+path.slice(1),{exact:true}).fill(tag);
        expect((await data<CatalogoCierre[]>(await buscarLector)).map(x=>x.id)).toEqual([other.id,created.id]);
        const lectorRow = lectorHost.getByRole('row').filter({has:lector.getByText(editado,{exact:true})});
        await expect(lectorRow.getByRole('button',{name:'Ver '+editado,exact:true})).toBeVisible();
        await expect(lectorRow.getByRole('button',{name:'Editar '+editado,exact:true})).toHaveCount(0);
        await expect(lectorRow.getByRole('button',{name:'Eliminar '+editado,exact:true})).toHaveCount(0);
        await expect(lectorRow.getByRole('switch')).toHaveCount(1);
        await expect(lectorRow.getByRole('switch')).toBeDisabled();
        await expect(lectorRow.getByRole('switch')).toBeChecked();
      } finally { await lectorContext.close(); }

      const control = rowFor(editado).getByRole('switch',{name:'Desactivar '+editado,exact:true});
      await control.click();
      await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(modal).toHaveCount(0);
      expect((await closingRead<CatalogoCierre>(a,itemPath)).activo).toBe(true);
      expect(writes).toEqual(['POST','PUT','PUT']);
      await control.click();
      const desactivada = responseFor(page,itemPath+'/desactivar',{},'PATCH');
      await modal.getByRole('button',{name:'Desactivar',exact:true}).click();
      expect((await data<CatalogoCierre>(await desactivada)).activo).toBe(false);
      await expect(rowFor(editado).getByRole('switch',{name:'Activar '+editado,exact:true})).toBeVisible();
      expect((await closingRead<CatalogoCierre>(a,itemPath)).activo).toBe(false);
      await selectOption(page,host.getByRole('combobox',{name:'Estado'}),'Activos');
      await expect(rowFor(editado)).toHaveCount(0);
      await expect(rowFor(segundo)).toBeVisible();
      await expect(host.locator('.app-table-footer')).toHaveText('1 de 2 registro(s)');
      await selectOption(page,host.getByRole('combobox',{name:'Estado'}),'Inactivos');
      await expect(rowFor(editado)).toBeVisible();
      await expect(rowFor(segundo)).toHaveCount(0);
      await expect(host.locator('.app-table-footer')).toHaveText('1 de 2 registro(s)');
      await rowFor(editado).getByRole('switch',{name:'Activar '+editado,exact:true}).click();
      const activada = responseFor(page,itemPath+'/activar',{},'PATCH');
      await modal.getByRole('button',{name:'Activar',exact:true}).click();
      expect((await data<CatalogoCierre>(await activada)).activo).toBe(true);
      await expect(host.getByText('No hay '+path.slice(1)+' que coincidan con los filtros.',{exact:true})).toBeVisible();
      expect((await closingRead<CatalogoCierre>(a,itemPath)).activo).toBe(true);
      await selectOption(page,host.getByRole('combobox',{name:'Estado'}),'Todos');
      await expect(rowFor(editado)).toBeVisible();
      await rowFor(editado).getByRole('button',{name:'Eliminar '+editado,exact:true}).click();
      await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(modal).toHaveCount(0);
      expect(await closingRead<CatalogoCierre>(a,itemPath)).toMatchObject({nombre:editado,activo:true});
      await rowFor(editado).getByRole('button',{name:'Eliminar '+editado,exact:true}).click();
      const eliminada = responseFor(page,itemPath,{},'DELETE');
      await modal.getByRole('button',{name:'Eliminar',exact:true}).click();
      expect((await eliminada).ok()).toBe(true);
      await expect(rowFor(editado)).toHaveCount(0);
      await expect(rowFor(segundo)).toBeVisible();
      expect((await a.get(itemPath)).status()).toBe(404);
      await expect(host.locator('.app-table-footer')).toHaveText('1 de 1 registro(s)');
      expect(writes).toEqual(['POST','PUT','PUT','PATCH','PATCH','DELETE']);
      await comprobarAnchoRecuperacion(page,'cierre de '+path);
      const limpia = responseFor(page,path,{buscar:null});
      await host.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
      const todos = await data<CatalogoCierre[]>(await limpia);
      await expect(input).toHaveValue('');
      await expect(host.getByRole('combobox',{name:'Estado'})).toContainText('Todos');
      await expect(host.locator('.app-table-footer')).toHaveText(todos.length+' de '+todos.length+' registro(s)');
    });
  });
}

/** Cada consumidor usa una empresa descartable distinta sin registros iniciales.
 * Las respuestas 503 sólo se inyectan para el error; vacío y recuperación se
 * acreditan con la API y persistencia reales de esa empresa. */
for (const [indice, caso] of catalogosCierre.entries()) {
  test('QA-UI-01 vacío real, recuperación y formulario: ' + caso.path, async ({ page }) => {
    test.setTimeout(180_000);
    const empresa = 3 + indice;
    const path = caso.path;
    const api = await apiAutenticada(empresa);
    const escribe = trackWrites(page, path);
    const host = page.locator('app-catalogo-producto-list');
    const editor = page.locator('.solqaryn-modal--m').filter({ has: page.locator('input[formcontrolname="nombre"]') });
    const modal = page.locator('.solqaryn-modal--s');
    const coincide = (url: URL) => localApi(url) && url.pathname === path;
    let liberar = () => {};
    try {
      expect(await closingRead<CatalogoCierre[]>(api,path)).toEqual([]);
      for (const id of [0,2147483647]) {
        expect((await api.get(path+'/'+id,{maxRedirects:0})).status()).toBe(404);
      }
      // El navegador usa una identidad exclusiva emitida para la empresa de este caso.
      // Una preferencia anterior no debe desplazar la autoridad del token.
      await page.evaluate(() => localStorage.clear());
      await login(page, `${process.env.PHASE7_BROWSER_ADMIN_USERNAME}_${empresa}`);
      await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '1'));
      const inicial = responseFor(page,path,{buscar:null});
      const marcasInicial = caso.tipo === 'Modelo' ? responseFor(page,'/marcas/activas') : null;
      await page.goto(path);
      const response = await inicial;
      expect((await response.request().allHeaders())['x-empresa-id']).toBe(String(empresa));
      expect(await data<CatalogoCierre[]>(response)).toEqual([]);
      if (marcasInicial) {
        const dep = await marcasInicial;
        expect((await dep.request().allHeaders())['x-empresa-id']).toBe(String(empresa));
        expect(await data<CatalogoCierre[]>(dep)).toEqual([]);
      }
      await expect(host.getByText('No hay '+path.slice(1)+' registrados.',{exact:true})).toBeVisible();
      await expect(host.locator('.app-table-footer')).toHaveText('0 de 0 registro(s)');
      await expect(host.getByRole('alert')).toHaveCount(0);
      const nuevo = host.getByRole('button',{name:'Nuevo '+caso.singular,exact:true});
      await nuevo.focus();
      await expect(nuevo).toBeFocused();
      await nuevo.press('Enter');
      await comprobarAperturaDirecta(page, false);
      await expect(editor).toBeVisible();
      await comprobarFocoModal(page,page.getByRole('dialog',{name:'Crear registro',exact:true}));
      const campo = editor.locator('input[formcontrolname="nombre"]');
      const orden = editor.locator('input[formcontrolname="orden"]');
      const guardar = editor.getByRole('button',{name:'Guardar',exact:true});
      await expect(guardar).toBeDisabled();
      const nombre = tableFixturePrefix(caso.tipo)+'VACIO';
      await campo.fill(nombre);
      await orden.fill('-1');
      await orden.blur();
      await expect(editor.getByText('Escribe un entero entre 0 y 2.147.483.647.',{exact:true})).toBeVisible();
      await expect(guardar).toBeDisabled();
      await orden.fill('0');
      await orden.blur();
      if (caso.tipo === 'Modelo') {
        const sinMarcas = editor.getByRole('status').filter({hasText:'No hay marcas activas'});
        await expect(sinMarcas).toBeVisible();
        await expect(guardar).toBeDisabled();
        const marca = await closingPost<CatalogoCierre>(api,'/marcas',{nombre:nombre+'-MARCA',orden:1});
        const recuperacion = responseFor(page,'/marcas/activas');
        await sinMarcas.getByRole('button',{name:'Actualizar marcas',exact:true}).click();
        const real = await recuperacion;
        expect((await real.request().allHeaders())['x-empresa-id']).toBe(String(empresa));
        expect(await data<CatalogoCierre[]>(real)).toMatchObject([{id:marca.id,nombre:marca.nombre,activo:true}]);
        await expect(sinMarcas).toHaveCount(0);
        await expect(campo).toHaveValue(nombre);
        await selectOption(page,editor.locator('mat-select[formcontrolname="catalogoPadreId"]'),marca.nombre);
      }
      await expect(guardar).toBeEnabled();
      const viewport = page.viewportSize();
      if (!viewport) throw new Error('Viewport QA ausente');
      for (const width of (process.env.QA_RESPONSIVE_WIDTHS ?? '').split(',').map(Number)) {
        expect(width).toBeGreaterThan(0);
        await page.setViewportSize({width,height:width<768?844:900});
        await comprobarAnchoRecuperacion(page,'editor vacío '+path+' '+width);
        await expect.poll(async () => {
          const box = await editor.boundingBox();
          return !!box && box.x >= -2 && box.x+box.width <= width+2;
        },'Modal contenido en '+width+' px').toBe(true);
        await expect(campo).toBeVisible();
        await expect(guardar).toBeVisible();
      }
      await page.setViewportSize(viewport);

      // El intento rechazado no llega al servidor; la posterior recuperación sí.
      let inicio!: () => void;
      const iniciado = new Promise<void>(resolve => { inicio=resolve; });
      const espera = new Promise<void>(resolve => { liberar=resolve; });
      await page.route(coincide, async route => {
        if (route.request().method() !== 'POST') { await route.continue(); return; }
        inicio();
        await espera;
        await route.fulfill({status:503,contentType:'application/json',
          headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
          body:JSON.stringify({success:false,data:null,message:'Indisponibilidad controlada del catálogo.',errors:[]})});
      });
      await guardar.click();
      await expect(modal.locator('.app-alert__detail')).toHaveText('Nombre: '+nombre);
      const fallo = responseFor(page,path,{},'POST');
      await modal.getByRole('button',{name:'Guardar',exact:true}).click();
      await iniciado;
      const procesando = editor.getByRole('button',{name:'Guardando registro',exact:true});
      await expect(procesando).toHaveAttribute('aria-busy','true');
      await expect(procesando).toBeDisabled();
      await expect(editor.getByRole('button',{name:'Cancelar',exact:true})).toBeDisabled();
      expect(escribe).toEqual(['POST']);
      liberar();
      expect((await fallo).status()).toBe(503);
      await expect(editor).toBeVisible();
      await expect(campo).toHaveValue(nombre);
      await expect(guardar).toBeEnabled();
      expect(await closingRead<CatalogoCierre[]>(api,path)).toEqual([]);
      await page.unroute(coincide);

      await guardar.click();
      await expect(modal.locator('.app-alert__detail')).toHaveText('Nombre: '+nombre);
      const creada = responseFor(page,path,{},'POST');
      await modal.getByRole('button',{name:'Guardar',exact:true}).click();
      const real = await creada;
      expect((await real.request().allHeaders())['x-empresa-id']).toBe(String(empresa));
      const item = await data<CatalogoCierre>(real);
      expect(item).toMatchObject({nombre,tipo:caso.tipo,activo:true,orden:0});
      await expect(editor).toHaveCount(0);
      await expect(host.getByText(nombre,{exact:true})).toBeVisible();
      await expect(host.locator('.app-table-footer')).toHaveText('1 de 1 registro(s)');
      expect(await closingRead<CatalogoCierre[]>(api,path)).toMatchObject([{id:item.id,nombre,activo:true}]);
      expect(escribe).toEqual(['POST','POST']);
      const activas = caso.tipo==='Marca'?'/marcas/activas':caso.tipo==='Modelo'?'/modelos/activos?marcaId='+item.catalogoPadreId:path+'/activos';
      expect((await closingRead<CatalogoCierre[]>(api,activas)).map(x=>x.id)).toEqual([item.id]);
      await comprobarAnchoRecuperacion(page,'recuperación real '+path);
    } finally {
      liberar();
      await page.unroute(coincide);
      await api.dispose();
    }
  });
}

test('QA-UI-01 catálogos: denegación real de lectura y acceso directo', async ({ page }) => {
  test.setTimeout(180_000);
  const anchos = (process.env.QA_RESPONSIVE_WIDTHS ?? '').split(',').map(Number);
  expect(anchos).toHaveLength(4);
  expect(new Set(anchos).size).toBe(4);
  expect(anchos.every(ancho => Number.isInteger(ancho) && ancho >= 320 && ancho <= 2560)).toBe(true);
  const denegado = await apiAutenticada(1,QA_CATALOG_DENIED);
  const permisosRuta = '/permisos/mis-permisos/empresa/1';
  const grants = await data<{ permisos: string[]; esAdministrador: boolean }>(await denegado.get(permisosRuta));
  expect(grants.esAdministrador).toBe(false);
  expect(grants.permisos).toContain('Dashboard:Ver');
  expect(grants.permisos.some(p => /^(Colores|Tallas|Marcas|Modelos):/.test(p))).toBe(false);
  const browser = page.context().browser();
  if (!browser) throw new Error('Navegador local no acreditado');
  // La empresa almacenada es sólo una solicitud; se valida por el servidor.
  const ctx = await browser.newContext({
    baseURL: frontendOrigin,
    viewport: { width: anchos[0], height: anchos[0] < 768 ? 844 : 900 },
    storageState: { cookies: [], origins: [{ origin: frontendOrigin,
      localStorage: [{ name: 'solqaryn_empresa_solicitada_id', value: '1' }] }] }
  });
  try {
    const visitante = await ctx.newPage();
    await visitante.goto('/login');
    await visitante.locator('input[formcontrolname="nombreUsuario"]').fill(QA_CATALOG_DENIED);
    await visitante.locator('input[formcontrolname="password"]').fill(credentials().password);
    const contextoVerificado = responseFor(visitante, '/tenant-context/1');
    const permisosVerificados = responseFor(visitante, permisosRuta);
    await visitante.locator('button[type="submit"]').click();
    expect(await data<{ empresaId: number; esAdministrador: boolean }>(await contextoVerificado))
      .toMatchObject({ empresaId: 1, esAdministrador: false });
    const permisosHttp = await permisosVerificados;
    expect((await permisosHttp.request().allHeaders())['x-empresa-id']).toBe('1');
    const permisosUi = await data<{ permisos: string[]; esAdministrador: boolean }>(permisosHttp);
    expect(permisosUi.esAdministrador).toBe(false);
    expect([...permisosUi.permisos].sort()).toEqual([...grants.permisos].sort());
    await visitante.waitForURL(url=>url.pathname==='/dashboard',{timeout:20_000});
    const lecturas: string[] = [];
    visitante.on('request', request => {
      const url = new URL(request.url());
      if (localApi(url) && catalogosCierre.some(c => url.pathname === c.path || url.pathname.startsWith(c.path+'/'))) lecturas.push(url.pathname);
    });
    for (const caso of catalogosCierre) {
      const path = caso.path;
      expect((await denegado.get(path,{maxRedirects:0})).status()).toBe(403);
      expect((await denegado.get(path+'/0',{maxRedirects:0})).status()).toBe(403);
      for (const ancho of anchos) {
        await visitante.setViewportSize({ width: ancho, height: ancho < 768 ? 844 : 900 });
        expect(visitante.viewportSize()?.width).toBe(ancho);
        await visitante.goto(path);
        await expect(visitante).toHaveURL(url=>url.pathname==='/dashboard');
        await expect(visitante.locator('app-catalogo-producto-list')).toHaveCount(0);
        await expect(visitante.locator('a[href="'+path+'"]')).toHaveCount(0);
      }
    }
    expect(lecturas).toEqual([]);
    console.log('QA_LOTE07_LOGIN_DENEGACION=PASS widths=' + anchos.join(',') + ' routes=' + catalogosCierre.length);
  } finally {
    await ctx.close();
    await denegado.dispose();
  }
});

/** Verifica rechazos y recuperación de cada mutación restante sin sustituir
 * persistencia exitosa por mocks; sólo las respuestas rechazadas se inyectan. */
for (const caso of catalogosCierre) {
  test('QA-UI-01 recuperación integral de mutaciones: ' + caso.path, async ({ page }) => {
    test.setTimeout(180_000);
    await withClosureActors(async (a,b,reader) => {
      const path = caso.path, tag = tableFixturePrefix(caso.tipo) + 'REC';
      const nombre = tag + '-01', editado = tag + '-02';
      const marca = caso.tipo === 'Modelo'
        ? await closingPost<CatalogoCierre>(a,'/marcas',{nombre:tag+'-MARCA',orden:1})
        : null;
      const datos = (n: string) => ({
        nombre:n, orden:1, descripcion:'Prueba de recuperación',
        ...(caso.tipo==='Color'?{codigoVisual:'#355C7D'}:{}),
        ...(marca?{catalogoPadreId:marca.id}:{})
      });
      const item = await closingPost<CatalogoCierre>(a,path,datos(nombre));
      const itemPath = path+'/'+item.id;
      const host = page.locator('app-catalogo-producto-list');
      const editor = page.locator('.solqaryn-modal--m').filter({has:page.locator('input[formcontrolname="nombre"]')});
      const modal = page.locator('.solqaryn-modal--s');
      const snack = page.locator('mat-snack-bar-container');
      const writes = trackWrites(page,path);
      const row = (n: string) => host.getByRole('row').filter({has:page.getByText(n,{exact:true})});
      const buscar = host.getByPlaceholder('Buscar en '+path.slice(1),{exact:true});
      const nuevo = host.getByRole('button',{name:'Nuevo '+caso.singular,exact:true});
      const leer = () => closingRead<CatalogoCierre>(a,itemPath);
      const inicial = responseFor(page,path);
      await page.goto(path);
      await data<CatalogoCierre[]>(await inicial);
      const buscada = responseFor(page,path,{buscar:tag});
      await buscar.fill(tag);
      expect((await data<CatalogoCierre[]>(await buscada)).map(x=>x.id)).toEqual([item.id]);
      await expect(row(nombre)).toBeVisible();
      await expect(host.locator('.app-table-footer')).toHaveText('1 de 1 registro(s)');

      // Aislamiento: el mismo nombre es legítimo en otra empresa, con un
      // padre propio cuando corresponda; no se comparte el registro.
      const marcaB = marca?await closingPost<CatalogoCierre>(b,'/marcas',{nombre:tag+'-MARCA',orden:1}):null;
      const ajeno = await closingPost<CatalogoCierre>(b,path,{...datos(nombre),...(marcaB?{catalogoPadreId:marcaB.id}:{})});
      expect(ajeno.id).not.toBe(item.id);
      await closingForeign(a,path+'/'+ajeno.id);
      await closingForeign(b,itemPath);
      expect((await closingRead<CatalogoCierre>(b,path+'/'+ajeno.id)).nombre).toBe(nombre);

      // Verifica el estado de procesamiento antes de liberar cada rechazo.
      // El HTTP 200 con success=false es tan inválido como el HTTP 503.
      async function rechazo(
        endpoint: string, method: 'PUT'|'PATCH'|'DELETE', status: 503|200,
        iniciar: () => Promise<void>, verificarOcupado: () => Promise<void>, mensaje: string
      ): Promise<void> {
        const coincide = (url: URL) => localApi(url)&&url.pathname===endpoint;
        let liberar!: () => void, entrada!: () => void;
        const espera = new Promise<void>(resolve=>{liberar=resolve;});
        const iniciado = new Promise<void>(resolve=>{entrada=resolve;});
        let interceptadas=0;
        await page.route(coincide,async route=>{
          if(route.request().method()!==method){await route.continue();return;}
          interceptadas++;
          entrada();
          await espera;
          await route.fulfill({status,contentType:'application/json',
            headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
            body:JSON.stringify({success:false,data:null,message:'Indisponibilidad controlada del catálogo.',errors:[]})});
        });
        try {
          const response = responseFor(page,endpoint,{},method);
          await iniciar();
          await iniciado;
          await verificarOcupado();
          expect(interceptadas).toBe(1);
          liberar();
          expect((await response).status()).toBe(status);
          await expect(snack.getByText(mensaje,{exact:true})).toBeVisible();
          await expect(snack.getByRole('button',{name:'Cerrar',exact:true})).toBeVisible();
          await snack.getByRole('button',{name:'Cerrar',exact:true}).click();
          expect(interceptadas).toBe(1);
        } finally {
          liberar();
          await page.unroute(coincide);
        }
      }
      const confirmar = (texto: string) => modal.getByRole('button',{name:texto,exact:true}).click();

      await row(nombre).getByRole('button',{name:'Editar '+nombre,exact:true}).click();
      await comprobarAperturaDirecta(page, true);
      const campo=editor.locator('input[formcontrolname="nombre"]');
      const guardar=editor.getByRole('button',{name:'Guardar',exact:true});
      await expect(campo).toHaveValue(nombre);
      await campo.fill(editado);
      await campo.blur();
      await guardar.click();
      await expect(modal.locator('.app-alert__detail')).toHaveText('Nombre: '+editado);
      await rechazo(itemPath,'PUT',503,()=>confirmar('Guardar'),async()=>{
        await expect(editor.getByRole('button',{name:'Guardando registro',exact:true})).toBeDisabled();
        await expect(editor.getByRole('button',{name:'Cancelar',exact:true})).toBeDisabled();
      },'Indisponibilidad controlada del catálogo.');
      await expect(campo).toHaveValue(editado);
      await expect(guardar).toBeEnabled();
      expect(await leer()).toMatchObject({nombre,activo:true});
      await guardar.click();
      const editada=responseFor(page,itemPath,{},'PUT');
      await confirmar('Guardar');
      expect((await data<CatalogoCierre>(await editada)).nombre).toBe(editado);
      await expect(editor).toHaveCount(0);
      await expect(snack.getByText(/guardado correctamente\./)).toBeVisible();
      await snack.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(row(editado)).toBeVisible();
      expect(await leer()).toMatchObject({nombre:editado,activo:true});

      const estado=(accion:'Activar'|'Desactivar')=>row(editado).getByRole('switch',{name:accion+' '+editado,exact:true});
      const controlesOcupados=async(accion:'Activar'|'Desactivar')=>{
        await expect(nuevo).toBeDisabled();
        await expect(estado(accion)).toBeDisabled();
        await expect(row(editado).getByRole('button',{name:'Editar '+editado,exact:true})).toBeDisabled();
        await expect(row(editado).getByRole('button',{name:'Eliminar '+editado,exact:true})).toBeDisabled();
      };
      await estado('Desactivar').click();
      await rechazo(itemPath+'/desactivar','PATCH',200,()=>confirmar('Desactivar'),()=>controlesOcupados('Desactivar'),
        'No fue posible verificar el nuevo estado. Consulta el catálogo antes de repetir la operación.');
      await expect(estado('Desactivar')).toBeEnabled();
      expect(await leer()).toMatchObject({nombre:editado,activo:true});
      await estado('Desactivar').click();
      const desactivada=responseFor(page,itemPath+'/desactivar',{},'PATCH');
      await confirmar('Desactivar');
      expect((await data<CatalogoCierre>(await desactivada)).activo).toBe(false);
      await expect(estado('Activar')).toBeEnabled();
      expect((await leer()).activo).toBe(false);
      const activos=caso.tipo==='Marca'?path+'/activas':caso.tipo==='Modelo'?path+'/activos?marcaId='+marca!.id:path+'/activos';
      expect((await closingRead<CatalogoCierre[]>(a,activos)).some(x=>x.id===item.id)).toBe(false);

      // El modelo inactivo no puede reactivarse con su marca inactiva.
      // El rechazo es real del backend, no una respuesta inyectada.
      if(marca){
        expect((await data<CatalogoCierre>(await a.patch('/marcas/'+marca.id+'/desactivar',{data:{}}))).activo).toBe(false);
        await estado('Activar').click();
        const bloqueada=responseFor(page,itemPath+'/activar',{},'PATCH');
        await confirmar('Activar');
        const real=await bloqueada;
        expect([400,409]).toContain(real.status());
        await expect(snack.getByText('No se puede activar un modelo cuya marca está inactiva.',{exact:true})).toBeVisible();
        await snack.getByRole('button',{name:'Cerrar',exact:true}).click();
        await expect(estado('Activar')).toBeEnabled();
        expect((await leer()).activo).toBe(false);
        expect((await data<CatalogoCierre>(await a.patch('/marcas/'+marca.id+'/activar',{data:{}}))).activo).toBe(true);
      }
      await estado('Activar').click();
      await rechazo(itemPath+'/activar','PATCH',503,()=>confirmar('Activar'),()=>controlesOcupados('Activar'),
        'Indisponibilidad controlada del catálogo.');
      await expect(estado('Activar')).toBeEnabled();
      expect((await leer()).activo).toBe(false);
      await estado('Activar').click();
      const activada=responseFor(page,itemPath+'/activar',{},'PATCH');
      await confirmar('Activar');
      expect((await data<CatalogoCierre>(await activada)).activo).toBe(true);
      await expect(estado('Desactivar')).toBeEnabled();
      expect((await leer()).activo).toBe(true);
      expect((await closingRead<CatalogoCierre[]>(a,activos)).some(x=>x.id===item.id)).toBe(true);

      const eliminar=()=>row(editado).getByRole('button',{name:'Eliminar '+editado,exact:true});
      await eliminar().click();
      await rechazo(itemPath,'DELETE',200,()=>confirmar('Eliminar'),()=>controlesOcupados('Desactivar'),
        'No fue posible verificar la eliminación. Consulta el catálogo antes de repetir la operación.');
      await expect(eliminar()).toBeEnabled();
      expect(await leer()).toMatchObject({nombre:editado,activo:true});
      await eliminar().click();
      const eliminada=responseFor(page,itemPath,{},'DELETE');
      await confirmar('Eliminar');
      await data<object>(await eliminada);
      await expect(snack.getByText(/eliminado correctamente\./)).toBeVisible();
      await expect(row(editado)).toHaveCount(0);
      await expect(host.getByText('No hay '+path.slice(1)+' que coincidan con los filtros.',{exact:true})).toBeVisible();
      expect((await a.get(itemPath,{maxRedirects:0})).status()).toBe(404);
      expect((await closingRead<CatalogoCierre>(b,path+'/'+ajeno.id)).nombre).toBe(nombre);
      const esperado=['PUT','PUT','PATCH','PATCH',...(marca?['PATCH']:[]),'PATCH','PATCH','DELETE','DELETE'];
      expect(writes).toEqual(esperado);
      await comprobarAnchoRecuperacion(page,'recuperación de mutaciones '+path);
      const lector=await reader.get(path+'/'+item.id,{maxRedirects:0});
      expect(lector.status()).toBe(404);
    });
  });
}

test('QA-UI-01 catálogos: uso poblado y dependencias reales de variantes', async ({ page }) => {
  test.setTimeout(180_000);
  await withClosureActors(async (a,b,reader) => {
    const tag=tableFixturePrefix('USOS');
    const marca=await closingPost<CatalogoCierre>(a,'/marcas',{nombre:tag+'MARCA',orden:1});
    const modelo=await closingPost<CatalogoCierre>(a,'/modelos',{nombre:tag+'MODELO',catalogoPadreId:marca.id,orden:1});
    const color=await closingPost<CatalogoCierre>(a,'/colores',{nombre:tag+'COLOR',codigoVisual:'#355C7D',orden:1});
    const talla=await closingPost<CatalogoCierre>(a,'/tallas',{nombre:tag+'TALLA',orden:1});
    const almacenId=closingFixture('/almacenes/1/editar');
    const sku=(tag+'SKU').toUpperCase();
    const producto=await data<ClosureRecord>(await a.post('/productos',{multipart:{
      Nombre:tag+'PRODUCTO',Descripcion:'Dependencias reales de catálogos',AlmacenInicialId:String(almacenId),
      Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1',
      'Variantes[0].MarcaId':String(marca.id),'Variantes[0].ModeloId':String(modelo.id),
      'Variantes[0].ColorId':String(color.id),'Variantes[0].TallaId':String(talla.id),
      'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'12','Variantes[0].Costo':'100',
      'Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'
    }}));
    const variantes=await closingRead<{productoId:number;marcaId:number;modeloId:number;colorId:number;tallaId:number;sku:string}[]>(a,'/productos/'+producto.id+'/variantes');
    expect(variantes.filter(v=>v.sku===sku)).toMatchObject([{productoId:producto.id,marcaId:marca.id,modeloId:modelo.id,colorId:color.id,tallaId:talla.id}]);
    const destinos=[
      {path:'/colores',item:color,modelos:0},
      {path:'/tallas',item:talla,modelos:0},
      {path:'/marcas',item:marca,modelos:1},
      {path:'/modelos',item:modelo,modelos:0}
    ];
    for(const destino of destinos){
      const {path,item,modelos}=destino;
      const persistido=await closingRead<CatalogoCierre>(a,path+'/'+item.id);
      expect(persistido).toMatchObject({id:item.id,nombre:item.nombre,totalProductos:1,totalModelos:modelos});
      expect(await closingRead<CatalogoCierre>(reader,path+'/'+item.id)).toMatchObject({totalProductos:1,totalModelos:modelos});
      await closingForeign(b,path+'/'+item.id);
      expect(await data<CatalogoCierre[]>(await b.get(path,{params:{buscar:tag}}))).toEqual([]);
      const host=page.locator('app-catalogo-producto-list');
      const inicial=responseFor(page,path);
      await page.goto(path);
      await data<CatalogoCierre[]>(await inicial);
      const filtrada=responseFor(page,path,{buscar:tag});
      await host.getByPlaceholder('Buscar en '+path.slice(1),{exact:true}).fill(tag);
      expect(await data<CatalogoCierre[]>(await filtrada)).toMatchObject([{id:item.id,totalProductos:1,totalModelos:modelos}]);
      const fila=host.getByRole('row').filter({has:page.getByText(item.nombre,{exact:true})});
      await expect(fila).toBeVisible();
      await expect(fila).toContainText('1 producto(s)');
      if(modelos)await expect(fila).toContainText('1 modelo(s)');
      await expect(host.locator('.app-table-footer')).toHaveText('1 de 1 registro(s)');
      const abrirDetalle=fila.getByRole('button',{name:'Ver '+item.nombre,exact:true});
      await abrirDetalle.focus();
      await abrirDetalle.press('Enter');
      const detalle=page.locator('app-consulta-registro-dialog');
      await expect(detalle.getByRole('heading',{name:item.tipo+': '+item.nombre,exact:true})).toBeVisible();
      await expect(detalle).toContainText('Productos asociados');
      await expect(detalle).toContainText('Modelos asociados');
      await comprobarFocoModal(page,page.getByRole('dialog').filter({has:detalle}));
      await detalle.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(detalle).toHaveCount(0);
      await expect(abrirDetalle).toBeFocused();
      await comprobarAnchoRecuperacion(page,'uso poblado '+path);
    }
    const porMarca=await data<CatalogoCierre[]>(await a.get('/modelos',{params:{marcaId:marca.id,buscar:tag}}));
    expect(porMarca.map(x=>x.id)).toEqual([modelo.id]);
    expect((await closingRead<CatalogoCierre[]>(a,'/modelos/activos?marcaId='+marca.id)).map(x=>x.id)).toEqual([modelo.id]);
    expect(await data<CatalogoCierre[]>(await b.get('/modelos',{params:{marcaId:marca.id,buscar:tag}}))).toEqual([]);
    expect((await a.patch('/marcas/'+marca.id+'/desactivar',{data:{}})).ok()).toBe(false);
    expect((await a.delete('/marcas/'+marca.id)).ok()).toBe(false);
    expect(await closingRead<CatalogoCierre>(a,'/marcas/'+marca.id)).toMatchObject({activo:true,totalModelos:1,totalProductos:1});
    const marcaAlterna=await closingPost<CatalogoCierre>(a,'/marcas',{nombre:tag+'OTRAMARCA',orden:2});
    const modeloAlterno=await closingPost<CatalogoCierre>(a,'/modelos',{nombre:tag+'OTROMODELO',catalogoPadreId:marcaAlterna.id,orden:2});
    const productoPath='/productos/'+producto.id;
    const writes=trackWrites(page,productoPath);
    await page.goto(productoPath+'/variantes');
    const host=page.locator('app-producto-variantes');
    const editor=host.locator('#editor-variante');
    const select=(control:string)=>editor.locator('mat-select[formcontrolname="'+control+'"]');
    const row=host.getByRole('row').filter({has:page.getByText(sku,{exact:true})});
    await expect(row).toBeVisible();
    await row.locator('button[title="Editar metadatos"]').click();
    await comprobarAperturaDirecta(page, true);
    for(const [control,item] of [['marcaId',marca],['modeloId',modelo],['colorId',color],['tallaId',talla]] as const){
      await expect(select(control)).toContainText(item.nombre);
    }
    await selectOption(page,select('marcaId'),marcaAlterna.nombre);
    await select('modeloId').locator('.mat-mdc-select-arrow-wrapper').click();
    await expect(page.getByRole('option',{name:modeloAlterno.nombre,exact:true})).toBeVisible();
    await expect(page.getByRole('option',{name:modelo.nombre,exact:true})).toHaveCount(0);
    await page.getByRole('option',{name:modeloAlterno.nombre,exact:true}).click();
    await expect(select('modeloId')).toContainText(modeloAlterno.nombre);
    await editor.getByRole('button',{name:'Cancelar',exact:true}).click();
    await aceptarDescarteInstitucional(page);
    expect(writes).toEqual([]);
    expect((await closingRead<typeof variantes>(a,productoPath+'/variantes')).filter(v=>v.sku===sku)).toMatchObject([{productoId:producto.id,marcaId:marca.id,modeloId:modelo.id,colorId:color.id,tallaId:talla.id}]);
  });
});

/** RBAC real, granular y no administrativo. Los permisos visuales y HTTP se
 * verifican de forma independiente; cada perfil tiene una sola mutación
 * permitida por catálogo y usa exclusivamente el MySQL descartable. */
for (const action of QA_CATALOG_ACTIONS) {
  const mutationEditor = action === 'CREAR' || action === 'EDITAR';
  // Las dos acciones que fallaron se desglosan por catálogo: una prueba,
  // una identidad autenticada y un diagnóstico independiente por combinación.
  const groups = mutationEditor ? catalogosCierre.map(caso => [caso]) : [catalogosCierre];
  for (const cases of groups) {
  test('QA-UI-01 RBAC individual de catálogos: ' + action + (mutationEditor ? ' ' + cases[0].path : ''), async ({ page }) => {
    test.setTimeout(mutationEditor ? 120_000 : 240_000);
    const username = qaCatalogActionUser(action);
    const admin = await apiAutenticada(1);
    try {
      const actor = await apiAutenticada(1, username);
      try {
        const browser = page.context().browser();
        if (!browser) throw new Error('Navegador local no acreditado');
        const ctx = await browser.newContext({baseURL:frontendOrigin,viewport:page.viewportSize() ?? {width:320,height:844}});
        try {
          const restricted = await ctx.newPage();
          if (mutationEditor) {
            restricted.setDefaultTimeout(15_000);
            restricted.setDefaultNavigationTimeout(20_000);
          }
          await restricted.goto('/login');
          await restricted.locator('input[formcontrolname="nombreUsuario"]').fill(username);
          await restricted.locator('input[formcontrolname="password"]').fill(credentials().password);
          await restricted.locator('button[type="submit"]').click();
          await restricted.waitForURL(url => url.pathname !== '/login',{timeout:20_000});
          for (const caso of cases) {
            const path = caso.path;
            const tag = tableFixturePrefix(caso.tipo + '-' + action);
            const nombre = tag + 'BASE', nuevoNombre = tag + 'NUEVO';
            const marca = caso.tipo === 'Modelo'
              ? await closingPost<CatalogoCierre>(admin,'/marcas',{nombre:tag+'MARCA',orden:1})
              : null;
            const values = (n: string) => ({nombre:n,orden:1,
              ...(caso.tipo==='Color'?{codigoVisual:'#355C7D'}:{}),
              ...(marca?{catalogoPadreId:marca.id}:{})});
            const item = await closingPost<CatalogoCierre>(admin,path,values(nombre));
            const endpoint = path+'/'+item.id;
            if (action==='ACTIVAR') {
              expect((await data<CatalogoCierre>(await admin.patch(endpoint+'/desactivar',{data:{}}))).activo).toBe(false);
            }
            const activo = action!=='ACTIVAR';
            const antes = await closingRead<CatalogoCierre>(admin,endpoint);
            expect(antes).toMatchObject({id:item.id,nombre,activo});
            expect(await closingRead<CatalogoCierre>(actor,endpoint)).toMatchObject({id:item.id,nombre,activo});
            const activos = caso.tipo==='Marca'?path+'/activas':marca?path+'/activos?marcaId='+marca.id:path+'/activos';
            expect((await closingRead<CatalogoCierre[]>(actor,activos)).some(x=>x.id===item.id)).toBe(activo);
            // Cada operación prohibida usa un registro propio y datos válidos.
            // Nunca se acepta 400/404 como sustituto de denegación de permiso.
            const operations = [
              {code:'CREAR',method:'POST',url:path,body:values(nuevoNombre)},
              {code:'EDITAR',method:'PUT',url:endpoint,body:values(nuevoNombre)},
              {code:'ACTIVAR',method:'PATCH',url:endpoint+'/activar',body:{}},
              {code:'DESACTIVAR',method:'PATCH',url:endpoint+'/desactivar',body:{}},
              {code:'ELIMINARLOGICO',method:'DELETE',url:endpoint,body:undefined}
            ];
            for (const op of operations) {
              if (op.code===action) continue;
              const result = await actor.fetch(op.url,{method:op.method,data:op.body,maxRedirects:0});
              expect(result.status(),path+' '+action+' no autoriza '+op.code).toBe(403);
            }
            expect(await closingRead<CatalogoCierre>(admin,endpoint)).toEqual(antes);
            expect(await data<CatalogoCierre[]>(await admin.get(path,{params:{buscar:tag}}))).toMatchObject([{id:item.id,nombre,activo}]);

            const inicial = responseFor(restricted,path);
            const marcasReady = mutationEditor && marca ? responseFor(restricted,'/marcas/activas') : null;
            await restricted.goto(path);
            const [response, marcasResponse] = await Promise.all([inicial, marcasReady]);
            if (marcasResponse && marca) {
              expect((await data<CatalogoCierre[]>(marcasResponse)).some(x=>x.id===marca.id)).toBe(true);
            }
            expect((await response.request().allHeaders())['x-empresa-id']).toBe('1');
            await data<CatalogoCierre[]>(response);
            const host = restricted.locator('app-catalogo-producto-list');
            const filtered = responseFor(restricted,path,{buscar:tag});
            await host.getByPlaceholder('Buscar en '+path.slice(1),{exact:true}).fill(tag);
            expect((await data<CatalogoCierre[]>(await filtered)).map(x=>x.id)).toEqual([item.id]);
            const fila = (n: string) => host.getByRole('row').filter({has:restricted.getByText(n,{exact:true})});
            await expect(fila(nombre)).toBeVisible();
            const crear = host.getByRole('button',{name:'Nuevo '+caso.singular,exact:true});
            const editar = fila(nombre).getByRole('button',{name:'Editar '+nombre,exact:true});
            const eliminar = fila(nombre).getByRole('button',{name:'Eliminar '+nombre,exact:true});
            const toggle = fila(nombre).getByRole('switch');
            await expect(crear).toHaveCount(action==='CREAR'?1:0);
            await expect(editar).toHaveCount(action==='EDITAR'?1:0);
            await expect(eliminar).toHaveCount(action==='ELIMINARLOGICO'?1:0);
            const permiteEstado = action===(activo?'DESACTIVAR':'ACTIVAR');
            await expect(toggle).toHaveCount(1);
            await expect(toggle).toHaveAttribute('aria-checked',String(activo));
            if (permiteEstado) await expect(toggle).toBeEnabled(); else await expect(toggle).toBeDisabled();
            await expect(fila(nombre).getByRole('button',{name:'Ver '+nombre,exact:true})).toBeVisible();
            const writes = trackWrites(restricted,path);
            const modal = restricted.locator('.solqaryn-modal--s');
            if (action==='CREAR' || action==='EDITAR') {
              await (action==='CREAR'?crear:editar).click();
              await comprobarAperturaDirecta(restricted, action==='EDITAR');
              const editor = restricted.locator('.solqaryn-modal--m').filter({has:restricted.locator('input[formcontrolname="nombre"]')});
              await expect(editor).toBeVisible();
              // El modal institucional enfoca su contenedor al terminar de abrir.
              // No escribir hasta acreditar foco e hidratación del formulario.
              await expect.poll(()=>editor.evaluate(el=>el.contains(document.activeElement))).toBe(true);
              const campo = editor.locator('input[formcontrolname="nombre"]');
              await expect(campo).toHaveValue(action==='CREAR'?'':nombre);
              await campo.click();
              await expect(campo).toBeFocused();
              await campo.press('ControlOrMeta+a');
              await campo.press('Backspace');
              await expect(campo).toHaveValue('');
              await campo.fill(nuevoNombre);
              await expect(campo).toHaveValue(nuevoNombre);
              if (marca) {
                const marcaControl = editor.locator('mat-select[formcontrolname="catalogoPadreId"]');
                if (action==='CREAR') await selectOption(restricted,marcaControl,marca.nombre);
                await expect(marcaControl).toContainText(marca.nombre);
              }
              if (caso.tipo==='Color') await editor.locator('input[formcontrolname="codigoVisual"]:not([type="color"])').fill('#355C7D');
              await editor.locator('input[formcontrolname="orden"]').fill('1');
              await campo.blur();
              await expect(campo).toHaveValue(nuevoNombre);
              const guardar = editor.getByRole('button',{name:'Guardar',exact:true});
              await expect(guardar).toBeEnabled();
              await guardar.click();
              await expect(modal.locator('.app-alert__detail')).toHaveText('Nombre: '+nuevoNombre);
              const method=action==='CREAR'?'POST':'PUT';
              const completed=responseFor(restricted,action==='CREAR'?path:endpoint,{},method);
              await modal.getByRole('button',{name:'Guardar',exact:true}).click();
              const savedResponse=await completed;
              expect(savedResponse.request().postDataJSON()).toMatchObject(values(nuevoNombre));
              const saved=await data<CatalogoCierre>(savedResponse);
              expect(saved).toMatchObject({nombre:nuevoNombre,activo:true,tipo:caso.tipo});
              if(action==='EDITAR') expect(saved.id).toBe(item.id);
              else expect(saved.id).not.toBe(item.id);
              expect(await closingRead<CatalogoCierre>(admin,path+'/'+saved.id)).toMatchObject({id:saved.id,nombre:nuevoNombre,activo:true});
              await expect(editor).toHaveCount(0);
              await expect(fila(nuevoNombre)).toBeVisible();
              expect(writes).toEqual([method]);
            } else if(action==='ACTIVAR'||action==='DESACTIVAR') {
              const label=action==='ACTIVAR'?'Activar':'Desactivar';
              await toggle.click();
              const completed=responseFor(restricted,endpoint+'/'+label.toLowerCase(),{},'PATCH');
              await modal.getByRole('button',{name:label,exact:true}).click();
              expect((await data<CatalogoCierre>(await completed)).activo).toBe(!activo);
              expect((await closingRead<CatalogoCierre>(admin,endpoint)).activo).toBe(!activo);
              // El actor no dispone del permiso inverso.
              const estadoInverso=fila(nombre).getByRole('switch');
              await expect(estadoInverso).toHaveCount(1);
              await expect(estadoInverso).toBeDisabled();
              await expect(estadoInverso).toHaveAttribute('aria-checked',String(!activo));
              expect(writes).toEqual(['PATCH']);
            } else {
              await eliminar.click();
              const completed=responseFor(restricted,endpoint,{},'DELETE');
              await modal.getByRole('button',{name:'Eliminar',exact:true}).click();
              await data<object>(await completed);
              expect((await admin.get(endpoint,{maxRedirects:0})).status()).toBe(404);
              await expect(fila(nombre)).toHaveCount(0);
              expect(writes).toEqual(['DELETE']);
            }
            await comprobarAnchoRecuperacion(restricted,'RBAC '+action+' '+path);
          }
        } finally { await ctx.close(); }
      } finally { await actor.dispose(); }
    } finally { await admin.dispose(); }
  });
  }
}

test('QA-UI-01 catálogos: autorización de todos los endpoints sin permiso ni sesión', async () => {
  test.setTimeout(120_000);
  const admin = await apiAutenticada(1);
  try {
    const denied = await apiAutenticada(1,QA_CATALOG_DENIED);
    try {
      const anonymous = await apiRequest.newContext({baseURL:apiOrigin});
      try {
        for(const caso of catalogosCierre) {
          const tag=tableFixturePrefix(caso.tipo+'SINACCESO');
          const path=caso.path;
          const marca=caso.tipo==='Modelo'?await closingPost<CatalogoCierre>(admin,'/marcas',{nombre:tag+'MARCA',orden:1}):null;
          const values=(n:string)=>({nombre:n,orden:1,
            ...(caso.tipo==='Color'?{codigoVisual:'#355C7D'}:{}),
            ...(marca?{catalogoPadreId:marca.id}:{})});
          const item=await closingPost<CatalogoCierre>(admin,path,values(tag+'BASE'));
          const endpoint=path+'/'+item.id;
          const before=await closingRead<CatalogoCierre>(admin,endpoint);
          const activos=caso.tipo==='Marca'?path+'/activas':marca?path+'/activos?marcaId='+marca.id:path+'/activos';
          const operations=[
            {method:'GET',url:path,body:undefined},
            {method:'GET',url:activos,body:undefined},
            {method:'GET',url:endpoint,body:undefined},
            {method:'POST',url:path,body:values(tag+'NUEVO')},
            {method:'PUT',url:endpoint,body:values(tag+'EDIT')},
            {method:'PATCH',url:endpoint+'/activar',body:{}},
            {method:'PATCH',url:endpoint+'/desactivar',body:{}},
            {method:'DELETE',url:endpoint,body:undefined}
          ];
          for(const op of operations) {
            expect((await denied.fetch(op.url,{method:op.method,data:op.body,maxRedirects:0})).status(),path+' '+op.method+' sin permiso').toBe(403);
            expect((await anonymous.fetch(op.url,{method:op.method,data:op.body,maxRedirects:0})).status(),path+' '+op.method+' sin sesión').toBe(401);
          }
          expect(await closingRead<CatalogoCierre>(admin,endpoint)).toEqual(before);
          expect(await data<CatalogoCierre[]>(await admin.get(path,{params:{buscar:tag}}))).toMatchObject([{id:item.id,nombre:item.nombre,activo:true}]);
        }
      } finally { await anonymous.dispose(); }
    } finally { await denied.dispose(); }
  } finally { await admin.dispose(); }
});

// Segunda tanda: registros propios por caso para no modificar los fixtures
// compartidos con los demás recorridos que se ejecutan en paralelo.
const listadosMutacionesLote02 = [
  { path: '/categorias', buscar: 'Buscar por nombre', campo: 'activa', datos: (nombre: string, _codigo: string) => ({ nombre, descripcion: 'Categoría QA descartable' }) },
  { path: '/sucursales', buscar: 'Buscar sucursal', campo: 'activa', datos: (nombre: string, codigo: string) => ({ nombre, codigo, direccion: 'QA descartable', zonaHoraria: 'America/Tegucigalpa' }) },
  { path: '/proveedores', buscar: 'Buscar por nombre', campo: 'activo', datos: (nombre: string, _codigo: string) => ({ nombre, correo: 'qa-proveedor@example.invalid' }) },
  { path: '/clientes', buscar: 'Buscar clientes', campo: 'activo', datos: (nombre: string, _codigo: string) => ({ nombre, correo: 'qa-cliente@example.invalid' }) },
  { path: '/tipo-clientes', buscar: 'Buscar por nombre o código', campo: 'activo', datos: (nombre: string, _codigo: string) => ({ nombre, descripcion: 'QA descartable', colorHex: '#355C7D', activo: true, orden: 93, esPredeterminado: false }) }
] as const;

for (const caso of listadosMutacionesLote02) {
  test('QA-UI-01 lote 02: mutaciones confirmadas y rechazadas ' + caso.path, async ({ page }) => {
    test.setTimeout(150_000);
    const api = await apiAutenticada();
    type Registro = { id: number; nombre: string; activa?: boolean; activo?: boolean };
    try {
      const codigo = 'QA2-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      const nombre = 'QA lote 02 ' + codigo;
      const creado = await data<Registro>(await api.post(caso.path, { data: caso.datos(nombre, codigo) }));
      expect(creado.id).toBeGreaterThan(0);
      const endpoint = caso.path + '/' + creado.id;
      const actual = () => api.get(endpoint).then(res => data<Registro>(res));
      expect((await actual())[caso.campo]).toBe(true);

      await page.goto(caso.path);
      const filtro = page.getByRole('textbox', { name: caso.buscar, exact: true });
      await filtro.fill(nombre);
      const fila = page.locator('table.app-data-table').getByRole('row').filter({ hasText: nombre });
      const dialogo = page.locator('.solqaryn-modal--s');
      const toggle = (accion: string) => fila.getByRole('switch', { name: accion + ' ' + nombre, exact: true });
      const eliminar = fila.locator('button[title="Eliminar"]');
      const writes = trackWrites(page, caso.path);
      await expect(fila).toHaveCount(1);
      await expect(toggle('Desactivar')).toBeVisible();

      await toggle('Desactivar').click();
      await expect(dialogo.getByRole('heading', { name: 'Desactivar registro', exact: true })).toBeVisible();
      await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(dialogo).toHaveCount(0);
      expect(writes).toEqual([]);

      // La respuesta inconsistente nunca se envía a la API. El GET de
      // reconciliación y la comprobación independiente de persistencia son reales.
      const rechazarEstado = (url: URL) => localApi(url) && url.pathname === endpoint + '/desactivar';
      await page.route(rechazarEstado, async route => {
        if (route.request().method() !== 'PATCH') { await route.continue(); return; }
        await route.fulfill({
          status: 200, contentType: 'application/json',
          headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
          body: JSON.stringify({ success: true, data: { ...creado, id: creado.id + 100000, [caso.campo]: false }, message: '', errors: [] })
        });
      });
      await toggle('Desactivar').click();
      await dialogo.getByRole('button', { name: 'Desactivar', exact: true }).click();
      await expect(page.getByText('No se pudo cambiar el estado.', { exact: true })).toBeVisible();
      await expect(toggle('Desactivar')).toHaveAttribute('aria-checked', 'true');
      expect((await actual())[caso.campo]).toBe(true);
      await page.unroute(rechazarEstado);

      for (const accion of ['Desactivar', 'Activar'] as const) {
        const esperado = accion === 'Activar';
        const cambio = responseFor(page, endpoint + '/' + accion.toLowerCase(), {}, 'PATCH');
        await toggle(accion).click();
        await dialogo.getByRole('button', { name: accion, exact: true }).click();
        expect((await data<Registro>(await cambio))[caso.campo]).toBe(esperado);
        expect((await actual())[caso.campo]).toBe(esperado);
        await expect(toggle(esperado ? 'Desactivar' : 'Activar')).toHaveAttribute('aria-checked', String(esperado));
      }
      await comprobarAnchoRecuperacion(page, caso.path + ' estado persistido');

      await eliminar.click();
      await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(dialogo).toHaveCount(0);
      const rechazarEliminar = (url: URL) => localApi(url) && url.pathname === endpoint;
      await page.route(rechazarEliminar, async route => {
        if (route.request().method() !== 'DELETE') { await route.continue(); return; }
        await route.fulfill({
          status: 200, contentType: 'application/json',
          headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
          body: JSON.stringify({ success: false, data: {}, message: '', errors: [] })
        });
      });
      await eliminar.click();
      await dialogo.getByRole('button', { name: 'Eliminar', exact: true }).click();
      await expect(page.getByText(/No se pudo eliminar (la|el) /)).toBeVisible();
      await expect(fila).toHaveCount(1);
      expect((await actual()).id).toBe(creado.id);
      await page.unroute(rechazarEliminar);

      // Clientes y Proveedores aplican DELETE como desactivación auditada.
      // Deben conservar la identidad administrativa y quedar fuera de activos.
      const conservaInactivo = caso.path === '/clientes' || caso.path === '/proveedores';
      if (conservaInactivo) {
        await expect(eliminar).toBeEnabled();
        await expect(toggle('Desactivar')).toHaveAttribute('aria-checked', 'true');
        expect(await actual()).toMatchObject({ id: creado.id, nombre, activo: true });
      }
      const borrado = responseFor(page, endpoint, {}, 'DELETE');
      await eliminar.click();
      const listadoPosterior = conservaInactivo ? responseFor(page, caso.path) : null;
      await dialogo.getByRole('button', { name: 'Eliminar', exact: true }).click();
      const resultadoBorrado = await data<object>(await borrado);
      if (conservaInactivo && listadoPosterior) {
        expect(resultadoBorrado).toEqual({});
        const persistidos = await data<Registro[]>(await listadoPosterior);
        expect(persistidos.filter(item => item.id === creado.id)).toMatchObject([
          { id: creado.id, nombre, activo: false }
        ]);
        expect(await actual()).toMatchObject({ id: creado.id, nombre, activo: false });
        const activos = await data<Registro[]>(await api.get(caso.path + '/activos'));
        expect(activos.some(item => item.id === creado.id)).toBe(false);
        const busqueda = await data<Registro[]>(await api.get(caso.path + '/buscar', { params: { termino: nombre } }));
        expect(busqueda.some(item => item.id === creado.id)).toBe(false);
        await expect(fila).toHaveCount(1);
        await expect(toggle('Activar')).toHaveAttribute('aria-checked', 'false');
        const estado = page.getByRole('combobox', { name: 'Estado', exact: true });
        await selectOption(page, estado, 'Activos');
        await expect(fila).toHaveCount(0);
        await selectOption(page, estado, 'Inactivos');
        await expect(fila).toHaveCount(1);
        await expect(toggle('Activar')).toHaveAttribute('aria-checked', 'false');
      } else {
        await expect(fila).toHaveCount(0);
        expect((await api.get(endpoint)).status()).toBe(404);
      }
      expect(writes).toEqual(['PATCH', 'PATCH', 'PATCH', 'DELETE', 'DELETE']);
    } finally {
      await api.dispose();
    }
  });
}

/** Cierre RBAC de lote 02. Los perfiles se crean por el setup local aislado.
 * Cada perfil sólo dispone de lectura y una mutación de los cinco módulos. */
if (process.env.QA_LOTE02_GRANULAR === 'true' && process.env.QA_RESPONSIVE_WIDTHS === '768,1024,1280,1440') {
  const nombresCrear: Record<string, string> = {
    '/categorias': 'Nueva categoría', '/sucursales': 'Nueva sucursal',
    '/proveedores': 'Nuevo proveedor', '/clientes': 'Nuevo cliente',
    '/tipo-clientes': 'Nueva clasificación'
  };
  type RegistroLote02 = { id: number; nombre: string; activa?: boolean; activo?: boolean; tipoClienteId?: number; codigo?: string; esSistema?: boolean; esPredeterminado?: boolean; totalClientesAsignados?: number };
  const etiquetaLote02 = () => 'QA2R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  for (const role of QA_LOTE02_ROLES) {
    test('QA-UI-01 lote 02 RBAC granular: ' + role, async ({ page }) => {
      test.setTimeout(240_000);
      const admin = await apiAutenticada(1);
      try {
        const actor = await apiAutenticada(1, qaLote02User(role));
        try {
          const permiso = await data<{ esAdministrador: boolean; permisos: string[] }>(await actor.get('/permisos/mis-permisos/empresa/1'));
          expect(permiso.esAdministrador).toBe(false);
          expect([...permiso.permisos].sort()).toEqual(qaLote02Grants(role).sort());
          const browser = page.context().browser();
          if (!browser) throw new Error('Navegador local no acreditado.');
          const seleccionManual = role === 'ACTIVAR';
          const ctx = await browser.newContext({
            baseURL: frontendOrigin, viewport: { width: 768, height: 900 },
            storageState: { cookies: [], origins: seleccionManual ? [] : [{ origin: frontendOrigin,
              localStorage: [{ name: 'solqaryn_empresa_solicitada_id', value: '1' }] }] }
          });
          try {
            const restricted = await ctx.newPage();
            restricted.setDefaultTimeout(20_000);
            restricted.setDefaultNavigationTimeout(20_000);
            await restricted.goto('/login');
            await restricted.locator('input[formcontrolname="nombreUsuario"]').fill(qaLote02User(role));
            await restricted.locator('input[formcontrolname="password"]').fill(credentials().password);
            // Activar recorre la selección explícita de empresa de una sesión nueva.
            // Los otros perfiles conservan el recorrido de preferencia persistida.
            if (seleccionManual) {
              await test.step('ACTIVAR: autenticación real antes de seleccionar empresa', async () => {
                const [respuesta] = await Promise.all([
                  responseFor(restricted, '/auth/login', {}, 'POST'),
                  restricted.getByRole('button', { name: 'Ingresar al sistema', exact: true }).click()
                ]);
                await data<unknown>(respuesta);
                await expect(restricted.getByRole('heading', { name: 'Selecciona tu empresa', exact: true })).toBeVisible();
                await restricted.getByLabel('ID de empresa', { exact: true }).fill('1');
              });
            }
            await test.step(role + ': membresía y permisos reales de empresa 1', async () => {
              const [membresia, permisosUi] = await Promise.all([
                responseFor(restricted, '/tenant-context/1'),
                responseFor(restricted, '/permisos/mis-permisos/empresa/1'),
                seleccionManual
                  ? restricted.getByRole('button', { name: 'Entrar a la empresa', exact: true }).click()
                  : restricted.locator('button[type="submit"]').click()
              ]);
              expect(await data<{ empresaId: number; esAdministrador: boolean }>(membresia))
                .toMatchObject({ empresaId: 1, esAdministrador: false });
              const permisos = await data<{ permisos: string[]; esAdministrador: boolean }>(permisosUi);
              expect(permisos.esAdministrador).toBe(false);
              expect([...permisos.permisos].sort()).toEqual(qaLote02Grants(role).sort());
              expect((await permisosUi.request().allHeaders())['x-empresa-id']).toBe('1');
              await restricted.waitForURL(url => url.pathname === '/dashboard');
            });
            console.log('QA_LOTE02_RBAC_CONTEXT=PASS profile=' + role);

            for (const caso of listadosMutacionesLote02) {
              console.log('QA_LOTE02_RBAC_ROUTE_START profile=' + role + ' route=' + caso.path);
              const tag = etiquetaLote02(), nombre = tag + ' Base', nuevo = tag + ' Nuevo', editado = tag + ' Editado';
              const datos = (n: string, code = tag): Record<string, unknown> => ({
                ...caso.datos(n, code), ...(caso.path === '/sucursales' ? { empresaId: 1 } : {})
              });
              const creado = await data<RegistroLote02>(await admin.post(caso.path, { data: datos(nombre) }));
              expect(creado.id).toBeGreaterThan(0);
              const endpoint = caso.path + '/' + creado.id;
              const leer = () => admin.get(endpoint).then(r => data<RegistroLote02>(r));
              const activo = role !== 'ACTIVAR';
              if (!activo) await data<RegistroLote02>(await admin.patch(endpoint + '/desactivar', { data: {} }));
              expect((await leer())[caso.campo]).toBe(activo);
              const ops = [
                { grant: 'CREAR', method: 'POST', url: caso.path, body: datos(nuevo, tag + 'N') },
                { grant: 'EDITAR', method: 'PUT', url: endpoint, body: { ...datos(editado), [caso.campo]: activo } },
                { grant: 'ACTIVAR', method: 'PATCH', url: endpoint + '/activar', body: {} },
                { grant: 'DESACTIVAR', method: 'PATCH', url: endpoint + '/desactivar', body: {} },
                { grant: 'ELIMINARLOGICO', method: 'DELETE', url: endpoint, body: undefined }
              ] as const;
              for (const op of ops) {
                if (op.grant === role) continue;
                expect((await actor.fetch(op.url, { method: op.method, data: op.body, maxRedirects: 0 })).status(),
                  caso.path + ' ' + op.grant + ' denegado para ' + role).toBe(403);
              }
              expect(await leer()).toMatchObject({ id: creado.id, nombre, [caso.campo]: activo });

              if (role === 'DENEGADO') {
                expect((await actor.get(caso.path, { maxRedirects: 0 })).status()).toBe(403);
                expect((await actor.get(endpoint, { maxRedirects: 0 })).status()).toBe(403);
                const lecturas: string[] = [];
                const escuchar = (request: import('@playwright/test').Request) => {
                  const url = new URL(request.url());
                  if (localApi(url) && (url.pathname === caso.path || url.pathname.startsWith(caso.path + '/'))) lecturas.push(url.pathname);
                };
                restricted.on('request', escuchar);
                try {
                  await restricted.goto(caso.path);
                  await expect(restricted).toHaveURL(url => url.pathname === '/dashboard');
                  await expect(restricted.locator('a[href="' + caso.path + '"]')).toHaveCount(0);
                  expect(lecturas).toEqual([]);
                } finally { restricted.off('request', escuchar); }
                continue;
              }

              expect((await data<RegistroLote02>(await actor.get(endpoint))).id).toBe(creado.id);
              await restricted.goto(caso.path);
              const filtro = restricted.getByRole('textbox', { name: caso.buscar, exact: true });
              const fila = (n: string) => restricted.locator('table.app-data-table').getByRole('row').filter({ hasText: n });
              const estadoPaginado = caso.path === '/sucursales' && (role === 'ACTIVAR' || role === 'DESACTIVAR');
              const busquedaConfirmada = estadoPaginado ? responseFor(restricted, caso.path, { buscar: nombre }) : null;
              await filtro.fill(nombre);
              if (busquedaConfirmada) {
                const listado = await data<{ items: RegistroLote02[] }>(await busquedaConfirmada);
                expect(listado.items.filter(item => item.id === creado.id)).toMatchObject([
                  { id: creado.id, nombre, activa: activo }
                ]);
              }
              await expect(fila(nombre)).toHaveCount(1);
              const crear = restricted.getByRole('button', { name: nombresCrear[caso.path], exact: true });
              const editar = fila(nombre).locator('button[title="Editar"]');
              const eliminar = fila(nombre).locator('button[title="Eliminar"]');
              const accionEstado = activo ? 'Desactivar' : 'Activar';
              const cambio = fila(nombre).getByRole('switch', { name: accionEstado + ' ' + nombre, exact: true });
              const confirma = restricted.locator('.solqaryn-modal--s');
              await expect(crear).toHaveCount(role === 'CREAR' ? 1 : 0);
              await expect(editar).toHaveCount(role === 'EDITAR' ? 1 : 0);
              await expect(eliminar).toHaveCount(role === 'ELIMINARLOGICO' ? 1 : 0);
              const estadoVisible=fila(nombre).getByRole('switch');
              await expect(estadoVisible).toHaveCount(1);
              await expect(estadoVisible).toHaveAttribute('aria-checked',String(activo));
              if(role === (activo ? 'DESACTIVAR' : 'ACTIVAR')) {await expect(cambio).toBeEnabled();}
              else {await expect(estadoVisible).toBeDisabled();}

              const writes = trackWrites(restricted, caso.path);
              if (role === 'CREAR' || role === 'EDITAR') {
                const isEdit = role === 'EDITAR';
                if (isEdit && caso.path === '/tipo-clientes') {
                  // PUT de un editor no puede eludir los dos permisos PATCH.
                  const rejected = await actor.put(endpoint, { data: { ...datos(editado), activo: false } });
                  expect(rejected.status()).toBe(400);
                  expect(await leer()).toMatchObject({ nombre, activo: true });
                  const other = await data<RegistroLote02>(await admin.post(caso.path, { data: datos(tag + ' Inactivo') }));
                  await data<RegistroLote02>(await admin.patch(caso.path + '/' + other.id + '/desactivar', { data: {} }));
                  const rejectedReverse = await actor.put(caso.path + '/' + other.id, { data: { ...datos(tag + ' Inactivo'), activo: true } });
                  expect(rejectedReverse.status()).toBe(400);
                  expect(await data<RegistroLote02>(await admin.get(caso.path + '/' + other.id))).toMatchObject({ activo: false });
                }
                const editor = editorRoutes.find(item => item.api === caso.path);
                if (!editor) throw new Error('Formulario de lote 02 no identificado.');
                await (isEdit ? editar : crear).click();
                await comprobarAperturaDirecta(restricted, isEdit);
                const host = restricted.locator(editor.host);
                const form = host.locator('form#' + editor.form);
                const input = form.locator('input[formControlName="nombre"]');
                await expect(input).toBeEnabled();
                if (isEdit) {
                  await expect(input).toHaveValue(nombre);
                  if (caso.path === '/tipo-clientes') {
                    await expect(form.locator('mat-slide-toggle[formControlName="activo"]').getByRole('switch')).toBeDisabled();
                  }
                }
                const objetivo = isEdit ? editado : nuevo;
                await input.fill(objetivo);
                if (!isEdit && caso.path === '/sucursales') {
                  await form.locator('input[formControlName="codigo"]').fill(tag + 'N');
                  await form.locator('input[formControlName="zonaHoraria"]').fill('America/Tegucigalpa');
                  const empresas = await data<{ id: number; nombre: string; activa: boolean }[]>(await actor.get('/empresas'));
                  const propia = empresas.find(empresa => empresa.id === 1 && empresa.activa);
                  if (!propia) throw new Error('Empresa del perfil QA no disponible.');
                  await selectOption(restricted, form.locator('mat-select[formControlName="empresaId"]'), propia.nombre);
                }
                const guardar = host.locator('button[type="submit"][form="' + editor.form + '"]');
                await expect(guardar).toBeEnabled();
                await guardar.click();
                await expect(confirma.getByRole('heading', { name: isEdit ? 'Confirmar actualización' : 'Confirmar creación', exact: true })).toBeVisible();
                const saved = responseFor(restricted, isEdit ? endpoint : caso.path, {}, isEdit ? 'PUT' : 'POST');
                await confirma.getByRole('button', { name: 'Guardar', exact: true }).click();
                const persisted = await data<RegistroLote02>(await saved);
                expect(persisted.id).toBeGreaterThan(0);
                if (isEdit) expect(persisted.id).toBe(creado.id);
                expect(await data<RegistroLote02>(await admin.get(caso.path + '/' + persisted.id))).toMatchObject({ nombre: objetivo, [caso.campo]: true });
                await expect(host).toHaveCount(0);
                await filtro.fill(objetivo);
                await expect(fila(objetivo)).toHaveCount(1);
                expect(writes).toEqual([isEdit ? 'PUT' : 'POST']);
              } else if (role === 'ACTIVAR' || role === 'DESACTIVAR') {
                await cambio.click();
                const changed = responseFor(restricted, endpoint + '/' + accionEstado.toLowerCase(), {}, 'PATCH');
                const recarga = responseFor(restricted, caso.path, estadoPaginado ? { buscar: nombre } : {});
                await confirma.getByRole('button', { name: accionEstado, exact: true }).click();
                expect((await data<RegistroLote02>(await changed))[caso.campo]).toBe(!activo);
                expect((await leer())[caso.campo]).toBe(!activo);
                const resultado = await data<RegistroLote02[] | { items: RegistroLote02[] }>(await recarga);
                const registros = Array.isArray(resultado) ? resultado : resultado.items;
                expect(registros.filter(item => item.id === creado.id)).toMatchObject([
                  { id: creado.id, nombre, [caso.campo]: !activo }
                ]);
                await expect(fila(nombre)).toHaveCount(1);
                const estadoSoloLectura = fila(nombre).getByRole('switch');
                await expect(estadoSoloLectura).toHaveCount(1);
                await expect(estadoSoloLectura).toBeVisible();
                await expect(estadoSoloLectura).toBeDisabled();
                await expect(estadoSoloLectura).toHaveAttribute('aria-checked',String(!activo));
                expect(writes).toEqual(['PATCH']);
              } else if (role === 'ELIMINARLOGICO') {
                await eliminar.click();
                const deleted = responseFor(restricted, endpoint, {}, 'DELETE');
                if (caso.path === '/clientes' || caso.path === '/proveedores') {
                  await expect(confirma.getByText(/quedará inactivo y no estará disponible/)).toBeVisible();
                }
                await confirma.getByRole('button', { name: 'Eliminar', exact: true }).click();
                expect(await data<object>(await deleted)).toEqual({});
                if (caso.path === '/clientes' || caso.path === '/proveedores') {
                  expect(await leer()).toMatchObject({ id: creado.id, nombre, activo: false });
                  await expect(fila(nombre).getByText('Inactivo', { exact: true })).toBeVisible();
                } else {
                  expect((await admin.get(endpoint)).status()).toBe(404);
                  await expect(fila(nombre)).toHaveCount(0);
                }
                expect(writes).toEqual(['DELETE']);
              } else {
                expect(writes).toEqual([]);
              }
              console.log('QA_LOTE02_RBAC=PASS profile=' + role + ' route=' + caso.path);
            }
          } finally { await ctx.close(); }
        } finally { await actor.dispose(); }
      } finally { await admin.dispose(); }
    });
  }

  test('QA-UI-01 lote 02 RBAC granular: DEPENDENCIAS', async ({ page }) => {
    test.setTimeout(120_000);
    const api = await apiAutenticada(1);
    try {
      const tag = etiquetaLote02();
      const tipos = await data<RegistroLote02[]>(await api.get('/tipo-clientes'));
      const sistema = tipos.find(tipo => tipo.codigo === 'SIN_CLASIFICAR');
      expect(sistema?.id).toBeGreaterThan(0);
      const propio = await data<RegistroLote02>(await api.post('/tipo-clientes', {
        data: { nombre: tag, colorHex: '#355C7D', activo: true, orden: 94, esPredeterminado: false }
      }));
      const cliente = await data<RegistroLote02>(await api.post('/clientes', { data: { nombre: tag + ' Cliente', tipoClienteId: propio.id } }));
      expect(cliente.tipoClienteId).toBe(propio.id);
      await page.goto('/tipo-clientes');
      const filtro = page.getByRole('textbox', { name: 'Buscar por nombre o código', exact: true });
      const fila = (n: string) => page.locator('table.app-data-table').getByRole('row').filter({ hasText: n });
      await filtro.fill(tag);
      await expect(fila(tag)).toHaveCount(1);
      await expect(fila(tag).locator('button[title="Eliminar"]')).toHaveCount(0);
      expect((await api.delete('/tipo-clientes/' + propio.id)).status()).toBe(400);
      expect(await data<RegistroLote02>(await api.get('/clientes/' + cliente.id))).toMatchObject({ tipoClienteId: propio.id });
      await filtro.fill(sistema!.nombre);
      await expect(fila(sistema!.nombre)).toHaveCount(1);
      await expect(fila(sistema!.nombre).getByRole('switch')).toHaveCount(1);
      await expect(fila(sistema!.nombre).getByRole('switch')).toBeDisabled();
      await expect(fila(sistema!.nombre).getByRole('switch')).toBeChecked();
      await expect(fila(sistema!.nombre).locator('button[title="Eliminar"]')).toHaveCount(0);
      expect((await api.patch('/tipo-clientes/' + sistema!.id + '/desactivar', { data: {} })).status()).toBe(400);
      expect((await api.delete('/tipo-clientes/' + sistema!.id)).status()).toBe(400);
      expect(await data<RegistroLote02>(await api.get('/tipo-clientes/' + sistema!.id))).toMatchObject({ activo: true, codigo: 'SIN_CLASIFICAR' });
      console.log('QA_LOTE02_DEPENDENCIAS=PASS tipo-cliente cliente-asignado sistema protegido');
    } finally { await api.dispose(); }
  });
}


// Lote 03: los errores sólo se inyectan en las lecturas del navegador.
// Los guardados y su relectura usan la API y el MySQL desechables reales.
for (const family of [
  { api: '/clientes', create: '/clientes/nuevo', edit: '/clientes/1/editar', host: 'app-cliente-form',
    form: 'cliente-form-institucional', dependency: '/tipo-clientes/activos', control: 'tipoClienteId',
    retry: 'Reintentar clasificaciones' },
  { api: '/sucursales', create: '/sucursales/nueva', edit: '/sucursales/1/editar', host: 'app-sucursal-form',
    form: 'sucursal-form-institucional', dependency: '/empresas', control: 'empresaId',
    retry: 'Reintentar empresas' }
] as const) {
  for (const action of ['alta', 'edición'] as const) {
    test('QA-UI-01 lote 03 catálogo dependiente: ' + action + ' ' + family.api, async ({ page }) => {
      test.setTimeout(180_000);
      const api = await apiAutenticada(1);
      const writes = trackWrites(page, family.api);
      const host = page.locator(family.host);
      const form = host.locator('form#' + family.form);
      const name = form.locator('input[formControlName="nombre"]');
      const save = form.locator('button[type="submit"]');
      const select = form.locator('mat-select[formControlName="' + family.control + '"]');
      const retry = host.getByRole('button', { name: family.retry, exact: true });
      const error = host.locator('.catalogo-recuperacion[role="alert"]');
      const matches = (url: URL) => localApi(url) && url.pathname === family.dependency;
      const edit = action === 'edición';
      const id = edit ? fixtureId(family.edit, new RegExp('^' + family.api + '/(\\d+)/editar$')) : null;
      const target = edit ? family.api + '/' + id + '/editar' : family.create;
      type Option = { id: number; nombre: string; activo?: boolean; activa?: boolean; colorHex?: string };
      type Saved = { id: number; nombre: string; tipoClienteId?: number; empresaId?: number };
      try {
        const options = await data<Option[]>(await api.get(family.dependency));
        const selected = options.find(o => family.control === 'empresaId' ? o.id === 1 && o.activa : o.activo);
        if (!selected) throw Error('Catálogo real requerido para el escenario');
        const original = edit ? await data<Saved>(await api.get(family.api + '/' + id)) : null;
        const failures = [
          { status: 200, success: false, data: options },
          { status: 200, success: true, data: family.control === 'empresaId' ? [{ ...selected, id: 2 }] : [{ ...selected, activo: false }] },
          { status: 200, success: true, data: family.control === 'empresaId' ? [{ ...selected, activa: false }] : [selected, selected] },
          ...(family.control === 'empresaId' ? [{ status: 200, success: true, data: [] }] : []),
          { status: 503, success: false, data: null }
        ];
        let attempt = 0;
        await page.route(matches, async route => {
          if (route.request().method() !== 'GET') { await route.continue(); return; }
          const fault = failures[attempt++];
          if (!fault) { await route.abort(); return; }
          await route.fulfill({
            status: fault.status,
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
            body: JSON.stringify({ success: fault.success, data: fault.data, message: '', errors: [] })
          });
        });
        try {
          await page.goto(target);
          await expect(error).toBeVisible();
          await expect(name).toBeEnabled();
          if (original) await expect(name).toHaveValue(original.nombre);
          const draft = 'QA L03 ' + action + ' ' + Date.now().toString(36);
          await name.fill(draft);
          if (!edit && family.control === 'empresaId') {
            await form.locator('input[formControlName="codigo"]').fill('QL03-' + Date.now().toString(36));
          }
          await expect(save).toBeDisabled();
          await expect(select).toHaveAttribute('aria-disabled', 'true');
          for (const fault of failures.slice(1)) {
            const next = responseFor(page, family.dependency);
            await retry.click();
            expect((await next).status()).toBe(fault.status);
            await expect(error).toBeVisible();
            await expect(name).toHaveValue(draft);
            await expect(save).toBeDisabled();
            await expect(select).toHaveAttribute('aria-disabled', 'true');
            expect(writes).toEqual([]);
          }
          expect(attempt).toBe(failures.length);
          for (const width of (process.env.QA_RESPONSIVE_WIDTHS ?? '').split(',').map(Number)) {
            await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
            await expect(retry).toBeVisible();
            await comprobarAnchoRecuperacion(page, family.api + ' catálogo rechazado');
          }
          await page.unroute(matches);
          const recovered = responseFor(page, family.dependency);
          await retry.click();
          const fresh = await data<Option[]>(await recovered);
          expect(fresh.some(o => o.id === selected.id)).toBe(true);
          await expect(error).toHaveCount(0);
          await expect(name).toHaveValue(draft);
          await expect(select).not.toHaveAttribute('aria-disabled', 'true');
          await selectOption(page, select, selected.nombre);
          await expect(save).toBeEnabled();
          for (const width of (process.env.QA_RESPONSIVE_WIDTHS ?? '').split(',').map(Number)) {
            await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
            await expect(save).toBeVisible();
            await comprobarAnchoRecuperacion(page, family.api + ' catálogo recuperado');
          }
          const method = edit ? 'PUT' : 'POST';
          const path = edit ? family.api + '/' + id : family.api;
          await save.click();
          const dialog = page.locator('.solqaryn-modal--s');
          await expect(dialog).toBeVisible();
          const response = responseFor(page, path, {}, method);
          await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
          const actual = await response;
          const payload = actual.request().postDataJSON();
          expect(payload[family.control]).toBe(selected.id);
          const saved = await data<Saved>(actual);
          expect(Number.isSafeInteger(saved.id) && saved.id > 0).toBe(true);
          if (edit) expect(saved.id).toBe(id);
          await expect(page).toHaveURL(new RegExp(family.api + '$'));
          const persisted = await data<Saved>(await api.get(family.api + '/' + saved.id));
          expect(persisted.nombre).toBe(draft);
          expect(persisted[family.control]).toBe(selected.id);
          expect(writes).toEqual([method]);
          console.log('QA_LOTE03_DEPENDENCIA=PASS action=' + action + ' route=' + family.api + ' rejected=' + failures.length + ' recovered=1 writes=1 persisted=YES');
        } finally { await page.unroute(matches); }
      } finally { await api.dispose(); }
    });
  }
}

test('QA-UI-01 lote 03 clasificación inactiva: conservar y reasignar /clientes', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await apiAutenticada(1);
  try {
    type Tipo = { id: number; nombre: string; activo: boolean };
    type Cliente = { id: number; nombre: string; tipoClienteId: number };
    const tag = 'QL03 inactivo ' + Date.now().toString(36);
    const tipo = await data<Tipo>(await api.post('/tipo-clientes', {
      data: { nombre: tag, colorHex: '#355C7D', activo: true, orden: 510, esPredeterminado: false }
    }));
    const cliente = await data<Cliente>(await api.post('/clientes', { data: { nombre: tag, tipoClienteId: tipo.id } }));
    expect(cliente.tipoClienteId).toBe(tipo.id);
    const inactive = await data<Tipo>(await api.patch('/tipo-clientes/' + tipo.id + '/desactivar', { data: {} }));
    expect(inactive.activo).toBe(false);
    const active = await data<Tipo[]>(await api.get('/tipo-clientes/activos'));
    expect(active.some(t => t.id === tipo.id)).toBe(false);
    const replacement = active.find(t => t.activo);
    if (!replacement) throw Error('Clasificación activa requerida');
    const path = '/clientes/' + cliente.id;
    const host = page.locator('app-cliente-form');
    const form = host.locator('#cliente-form-institucional');
    const name = form.locator('input[formControlName="nombre"]');
    const select = form.locator('mat-select[formControlName="tipoClienteId"]');
    const save = form.locator('button[type="submit"]');
    const writes = trackWrites(page, '/clientes');
    async function saveAndRead(expected: number | null, finalId: number, draft: string) {
      await expect(save).toBeEnabled();
      await save.click();
      const dialog = page.locator('.solqaryn-modal--s');
      await expect(dialog).toBeVisible();
      const next = responseFor(page, path, {}, 'PUT');
      await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
      const response = await next;
      expect(response.request().postDataJSON().tipoClienteId).toBe(expected);
      expect((await data<Cliente>(response)).id).toBe(cliente.id);
      await expect(page).toHaveURL(/\/clientes$/);
      const persisted = await data<Cliente>(await api.get(path));
      expect(persisted).toMatchObject({ id: cliente.id, nombre: draft, tipoClienteId: finalId });
    }
    await page.goto(path + '/editar');
    await expect(name).toHaveValue(tag);
    await expect(select).toContainText('Asignación actual no disponible para nuevas asignaciones');
    await name.fill(tag + ' conserva');
    await saveAndRead(null, tipo.id, tag + ' conserva');
    await page.goto(path + '/editar');
    await expect(name).toHaveValue(tag + ' conserva');
    await expect(select).toContainText('Asignación actual no disponible para nuevas asignaciones');
    await selectOption(page, select, replacement.nombre);
    await name.fill(tag + ' reasignado');
    await saveAndRead(replacement.id, replacement.id, tag + ' reasignado');
    expect(writes).toEqual(['PUT', 'PUT']);
    console.log('QA_LOTE03_CLASIFICACION_INACTIVA=PASS retain=YES reassign=YES persisted=YES writes=2');
  } finally { await api.dispose(); }
});

// Lote 04: recuperar el detalle en el formulario, sin volver al listado.
const lote04Editors = [
  { api: '/categorias', create: '/categorias/nueva', edit: '/categorias/1/editar', host: 'app-categoria-form',
    retry: 'Reintentar categoría', error: 'No pudimos cargar la categoría.' },
  { api: '/tipo-clientes', create: '/tipo-clientes/nuevo', edit: '/tipo-clientes/1/editar', host: 'app-tipo-cliente-form',
    retry: 'Reintentar clasificación', error: 'No se pudo cargar el registro.' }
] as const;

async function anchoLote04(page: Page, fase: string) {
  for (const width of (process.env.QA_RESPONSIVE_WIDTHS || '').split(',').map(Number)) {
    expect(Number.isSafeInteger(width) && width >= 320).toBe(true);
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await comprobarAnchoRecuperacion(page, fase + ' ' + width);
  }
}

for (const caso of lote04Editors) {
  test('QA-UI-01 lote 04 detalle recuperable ' + caso.api, async ({ page }) => {
    test.setTimeout(180_000);
    const id = fixtureId(caso.edit, new RegExp('^' + caso.api + '/(\\d+)/editar$'));
    const endpoint = caso.api + '/' + id;
    const api = await apiAutenticada();
    try {
      const real = await data<Record<string, unknown> & {id: number; nombre: string}>(await api.get(endpoint));
      expect(real.id).toBe(id);
      const host = page.locator(caso.host);
      const name = host.locator('input[formControlName="nombre"]');
      const save = host.locator('form button[type="submit"]');
      const retry = host.getByRole('button', { name: caso.retry, exact: true });
      const error = host.getByRole('alert').filter({ hasText: caso.error });
      const writes = trackWrites(page, caso.api);
      const match = (url: URL) => localApi(url) && url.pathname === endpoint;
      const rejected = [
        { status: 503, body: { success: false, data: null } },
        { status: 200, body: { success: false, data: real } },
        { status: 200, body: { success: true, data: { ...real, id: id + 100000 } } },
        { status: 200, body: { success: true, data: { ...real, ...(caso.api === '/categorias' ? { activa: null } : { orden: 1.5 }) } } }
      ];
      let reads = 0;
      await page.route(match, async route => {
        if (route.request().method() !== 'GET') { await route.continue(); return; }
        const answer = rejected[reads++];
        if (!answer) throw new Error('Lectura no prevista en recuperación de detalle');
        await route.fulfill({ status: answer.status, contentType: 'application/json',
          headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
          body: JSON.stringify({ ...answer.body, message: '', errors: [] }) });
      });
      try {
        for (let i = 0; i < rejected.length; i++) {
          const response = responseFor(page, endpoint);
          if (i === 0) await page.goto(endpoint + '/editar');
          else await retry.click();
          expect((await response).status()).toBe(rejected[i].status);
          await expect(error).toBeVisible();
          await expect(name).toBeDisabled();
          await expect(save).toBeDisabled();
          await expect(retry).toBeEnabled();
          if (i === 0) await anchoLote04(page, caso.edit + ' rechazo');
        }
        expect(reads).toBe(4);
      } finally { await page.unroute(match); }
      const response = responseFor(page, endpoint);
      await retry.click();
      const returned = await data<{id: number; nombre: string}>(await response);
      expect(returned).toMatchObject({id, nombre: real.nombre});
      await expect(name).toHaveValue(real.nombre);
      await expect(name).toBeEnabled();
      await expect(retry).toHaveCount(0);
      await expect(error).toHaveCount(0);
      await name.fill('Borrador QA sin guardar');
      await expect(save).toBeEnabled();
      await anchoLote04(page, caso.edit + ' recuperado');
      await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    await aceptarDescarteInstitucional(page);
      await expect(page).toHaveURL(new RegExp(caso.api + '$'));
      expect(writes).toEqual([]);
      expect(await data<{id: number; nombre: string}>(await api.get(endpoint))).toMatchObject({id, nombre: real.nombre});
      console.log('QA_LOTE04_DETALLE=PASS route=' + caso.edit + ' rejected=4 recovered=1 writes=0');
    } finally { await api.dispose(); }
  });

  test('QA-UI-01 lote 04 validación de alta ' + caso.api, async ({ page }) => {
    test.setTimeout(120_000);
    const host = page.locator(caso.host);
    const name = host.locator('input[formControlName="nombre"]');
    const save = host.locator('form button[type="submit"]');
    const writes = trackWrites(page, caso.api);
    await page.goto(caso.create);
    await expect(name).toBeEnabled();
    await name.fill('   ');
    await expect(save).toBeDisabled();
    await name.fill('QA alta descartable');
    await expect(save).toBeEnabled();
    if (caso.api === '/tipo-clientes') {
      const order = host.locator('input[formControlName="orden"]');
      for (const invalid of ['1.5', '-1', '2147483648']) {
        await order.fill(invalid);
        await expect(save).toBeDisabled();
      }
      await order.fill('7');
      const active = host.locator('mat-slide-toggle[formControlName="activo"]').getByRole('switch');
      const defaultControl = host.locator('mat-slide-toggle[formControlName="esPredeterminado"]').getByRole('switch');
      await expect(active).toBeChecked();
      await active.click();
      await defaultControl.click();
      await expect(host.getByRole('alert').filter({hasText:'La clasificación predeterminada debe estar activa.'})).toBeVisible();
      await expect(save).toBeDisabled();
      await active.click();
      await expect(save).toBeEnabled();
    }
    await anchoLote04(page, caso.create);
    await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    await aceptarDescarteInstitucional(page);
    await expect(page).toHaveURL(new RegExp(caso.api + '$'));
    expect(writes).toEqual([]);
    console.log('QA_LOTE04_ALTA=PASS route=' + caso.create + ' writes=0');
  });
}

test('QA-UI-01 lote 04 galería de categoría recuperable', async ({ page }) => {
  test.setTimeout(180_000);
  const id = fixtureId('/categorias/1/editar', /^\/categorias\/(\d+)\/editar$/);
  const detail = '/categorias/' + id;
  const endpoint = detail + '/imagenes';
  const api = await apiAutenticada();
  try {
    const original = await data<{id:number;nombre:string}>(await api.get(detail));
    const gallery = await data<{version:string;imagenes:unknown[]}>(await api.get(endpoint));
    const host = page.locator('app-categoria-form');
    const name = host.locator('input[formControlName="nombre"]');
    const save = host.locator('form button[type="submit"]');
    const retry = host.getByRole('button',{name:'Reintentar fotografías',exact:true});
    const upload = host.locator('input[type="file"]');
    const error = host.getByRole('alert').filter({hasText:'No pudimos cargar la galería.'});
    const writes = trackWrites(page, '/categorias');
    const match = (url: URL) => localApi(url) && url.pathname === endpoint;
    const rejected = [
      {status:200,body:{success:false,data:gallery}},
      {status:200,body:{success:true,data:{version:null,imagenes:[]}}},
      {status:200,body:{success:true,data:{version:'qa',imagenes:[{id:'duplicada',url:'https://example.invalid/a.webp'},{id:'duplicada',url:'https://example.invalid/b.webp'}]}}},
      {status:503,body:{success:false,data:null}}
    ];
    let reads = 0;
    const draft = 'Borrador QA conserva fotografías';
    await page.route(match, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      const answer = rejected[reads++];
      if (!answer) throw new Error('Lectura de galería no prevista');
      await route.fulfill({status:answer.status,contentType:'application/json',
        headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
        body:JSON.stringify({...answer.body,message:'',errors:[]})});
    });
    try {
      for (let i=0;i<rejected.length;i++) {
        const reading=responseFor(page,endpoint);
        if (i===0) await page.goto(detail+'/editar'); else await retry.click();
        expect((await reading).status()).toBe(rejected[i].status);
        await expect(error).toBeVisible();
        await expect(upload).toHaveCount(0);
        await expect(name).toBeEnabled();
        if (i===0) {
          await expect(name).toHaveValue(original.nombre);
          await name.fill(draft);
          await anchoLote04(page,'galería rechazada');
        }
        await expect(name).toHaveValue(draft);
        await expect(save).toBeEnabled();
        await expect(retry).toBeEnabled();
      }
      expect(reads).toBe(4);
    } finally { await page.unroute(match); }
    const reading=responseFor(page,endpoint);
    await retry.click();
    const current=await data<{version:string;imagenes:unknown[]}>(await reading);
    expect(current).toEqual(gallery);
    await expect(name).toHaveValue(draft);
    await expect(error).toHaveCount(0);
    await expect(retry).toHaveCount(0);
    await expect(upload).toHaveCount(1);
    await expect(host.locator('.gallery-item')).toHaveCount(gallery.imagenes.length);
    await anchoLote04(page,'galería recuperada');
    await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    await aceptarDescarteInstitucional(page);
    await expect(page).toHaveURL(/\/categorias$/);
    expect(writes).toEqual([]);
    expect(await data<{version:string;imagenes:unknown[]}>(await api.get(endpoint))).toEqual(gallery);
    expect(await data<{id:number;nombre:string}>(await api.get(detail))).toMatchObject(original);
    console.log('QA_LOTE04_GALERIA=PASS rejected=4 recovered=1 draft=YES writes=0');
  } finally { await api.dispose(); }
});

test('QA-UI-01 lote 04 clasificación del sistema no predeterminada', async ({ page }) => {
  test.setTimeout(180_000);
  type Clasificacion = {id:number;nombre:string;codigo:string;descripcion:string|null;colorHex:string;orden:number;activo:boolean;esPredeterminado:boolean;esSistema:boolean};
  const api=await apiAutenticada();
  try {
    const rows=await data<Clasificacion[]>(await api.get('/tipo-clientes'));
    const system=rows.find(x=>x.codigo==='SIN_CLASIFICAR');
    const initial=rows.find(x=>x.esPredeterminado);
    expect(system?.activo).toBe(true);
    expect(initial?.activo).toBe(true);
    if (!system || !initial) throw new Error('Clasificación inicial no acreditada');
    const custom=await data<Clasificacion>(await api.post('/tipo-clientes',{data:{
      nombre:'QA predeterminada '+Date.now().toString(36),colorHex:'#355C7D',orden:99,activo:true,esPredeterminado:true
    }}));
    const detail='/tipo-clientes/'+system.id;
    const real=await data<Clasificacion>(await api.get(detail));
    expect(real.esPredeterminado).toBe(false);
    const host=page.locator('app-tipo-cliente-form');
    const save=host.locator('form button[type="submit"]');
    const description=host.locator('textarea[formControlName="descripcion"]');
    const toggle=host.locator('mat-slide-toggle[formControlName="esPredeterminado"]').getByRole('switch');
    await page.goto(detail+'/editar');
    await expect(description).toBeEnabled();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toBeEnabled();
    await description.fill('QA edición sin reasignar predeterminada');
    await save.click();
    const modal=page.locator('.solqaryn-modal--s');
    await expect(modal.getByRole('heading',{name:'Confirmar actualización',exact:true})).toBeVisible();
    const saving=responseFor(page,detail,{},'PUT');
    await modal.getByRole('button',{name:'Guardar',exact:true}).click();
    const persisted=await data<Clasificacion>(await saving);
    expect(persisted).toMatchObject({id:system.id,esPredeterminado:false,activo:true,esSistema:true,descripcion:'QA edición sin reasignar predeterminada'});
    await expect(page).toHaveURL(/\/tipo-clientes$/);
    expect(await data<Clasificacion>(await api.get(detail))).toMatchObject({esPredeterminado:false,activo:true,esSistema:true});
    expect(await data<Clasificacion>(await api.get('/tipo-clientes/'+custom.id))).toMatchObject({esPredeterminado:true});
    // Restablecer los metadatos y la selección inicial en la base descartable.
    await data<Clasificacion>(await api.put(detail,{data:{nombre:system.nombre,descripcion:system.descripcion,colorHex:system.colorHex,orden:system.orden,activo:true,esPredeterminado:initial.id===system.id}}));
    if(initial.id!==system.id) await data<Clasificacion>(await api.put('/tipo-clientes/'+initial.id,{data:{nombre:initial.nombre,descripcion:initial.descripcion,colorHex:initial.colorHex,orden:initial.orden,activo:true,esPredeterminado:true}}));
    const after=await data<Clasificacion[]>(await api.get('/tipo-clientes'));
    expect(after.filter(x=>x.esPredeterminado).map(x=>x.id)).toEqual([initial.id]);
    expect((await api.delete('/tipo-clientes/'+custom.id)).ok()).toBe(true);
    console.log('QA_LOTE04_PREDETERMINADA=PASS retained=YES persisted=YES unique=YES');
  } finally { await api.dispose(); }
});


test('QA-UI-01 lote 05 límites y validación de proveedor', async ({ page }) => {
  const host=page.locator('app-proveedor-form');
  const form=host.locator('form#proveedor-form-institucional');
  const name=form.locator('input[formControlName="nombre"]');
  const save=form.locator('button[type="submit"]');
  const writes=trackWrites(page,'/proveedores');
  await page.goto('/proveedores/nuevo');
  await expect(name).toBeEnabled();
  await name.fill('   ');
  await expect(save).toBeDisabled();
  await name.fill('N'.repeat(201));
  await expect(save).toBeDisabled();
  await name.fill('N'.repeat(200));
  await expect(save).toBeEnabled();
  await name.fill('QA proveedor válido');
  for(const [field,limit] of [['telefono',30],['direccion',300]] as const){
    const input=form.locator('input[formControlName="'+field+'"]');
    await input.fill('X'.repeat(limit+1));
    await expect(save).toBeDisabled();
    await input.fill('X'.repeat(limit));
    await expect(save).toBeEnabled();
    await input.clear();
  }
  const mail=form.locator('input[formControlName="correo"]');
  await mail.fill('correo inválido');
  await expect(save).toBeDisabled();
  await mail.fill('qa@example.invalid');
  await expect(save).toBeEnabled();
  const docRule = JSON.parse(process.env.QA_FIXTURE_DOCUMENT || '{}');
  expect(docRule.reglaId).toBeGreaterThan(0);
  const doc = form.locator('app-documento-selector');
  await doc.getByLabel('Operación').selectOption('registrar');
  await doc.getByLabel('País emisor y tipo de documento').selectOption(String(docRule.reglaId));
  await doc.getByLabel('Valor del documento').fill('AB12345');
  await save.click();
  await expect(host.getByRole('alert').filter({hasText:'Longitud no válida.'})).toBeVisible();
  expect(writes).toEqual([]);
  await doc.getByLabel('Valor del documento').fill('AB1234');
  await save.click();
  const confirmacion = page.locator('app-alert-dialog');
  await expect(confirmacion.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
  await confirmacion.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(confirmacion).toHaveCount(0);
  expect(writes).toEqual([]);
  await anchoLote04(page,'/proveedores/nuevo');
  await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    await aceptarDescarteInstitucional(page);
  await expect(page).toHaveURL(/\/proveedores$/);
  expect(writes).toEqual([]);
});

test('QA-UI-01 lote 05 recuperación de detalle y galería privada', async ({ page }) => {
  test.setTimeout(180_000);
  const id=fixtureId('/proveedores/1/editar',/^\/proveedores\/(\d+)\/editar$/);
  const endpoint='/proveedores/'+id;
  const galleryPath=endpoint+'/galeria/empresas/1';
  const api=await apiAutenticada();
  try {
    const original=await data<Proveedor>(await api.get(endpoint));
    const gallery=await data<{version:string;imagenes:unknown[];retirosPendientes:number}>(await api.get(galleryPath));
    const host=page.locator('app-proveedor-form');
    const name=host.locator('input[formControlName="nombre"]');
    const save=host.locator('form button[type="submit"]');
    const retry=host.getByRole('button',{name:'Reintentar proveedor',exact:true});
    const error=host.getByRole('alert').filter({hasText:'No se pudo cargar el registro.'});
    const writes=trackWrites(page,'/proveedores');
    const detailMatch=(url:URL)=>localApi(url)&&url.pathname===endpoint;
    const galleryMatch=(url:URL)=>localApi(url)&&url.pathname===galleryPath;
    const failures=[
      {status:503,body:{success:false,data:null}},
      {status:200,body:{success:false,data:original}},
      {status:200,body:{success:true,data:{...original,id:id+100000}}},
      {status:200,body:{success:true,data:{...original,correo:42}}}
    ];
    let read=0;
    const fulfill=(status:number,body:unknown)=>({status,contentType:'application/json',
      headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
      body:JSON.stringify(body)});
    await page.route(detailMatch,async route=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      const item=failures[read++];
      if(!item)throw Error('Lectura no prevista');
      await route.fulfill(fulfill(item.status,item.body));
    });
    try {
      for(let i=0;i<failures.length;i++){
        const reading=responseFor(page,endpoint);
        if(i===0)await page.goto(endpoint+'/editar');else await retry.click();
        expect((await reading).status()).toBe(failures[i].status);
        await expect(error).toBeVisible();
        await expect(name).toBeDisabled();
        await expect(save).toBeDisabled();
        await expect(host.locator('app-registro-galeria')).toHaveCount(0);
      }
      expect(read).toBe(failures.length);
    } finally {await page.unroute(detailMatch);}
    await page.route(galleryMatch,async route=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      await route.fulfill(fulfill(503,{success:false,data:null}));
    });
    try {
      const [detail,photos]=await Promise.all([responseFor(page,endpoint),responseFor(page,galleryPath),retry.click()]);
      expect((await data<Proveedor>(detail)).id).toBe(id);
      expect(photos.status()).toBe(503);
      await expect(name).toHaveValue(original.nombre);
      await expect(name).toBeEnabled();
      await expect(error).toHaveCount(0);
      const privateGallery=host.locator('app-registro-galeria');
      await expect(privateGallery.getByRole('alert')).toContainText('No se pudo cargar la galería.');
      await expect(privateGallery.locator('input[type="file"]')).toHaveCount(0);
      await name.fill('QA borrador conserva galería');
      await expect(save).toBeEnabled();
    } finally {await page.unroute(galleryMatch);}
    const privateGallery=host.locator('app-registro-galeria');
    const [restored]=await Promise.all([responseFor(page,galleryPath),privateGallery.getByRole('button',{name:'Recargar fotos',exact:true}).click()]);
    expect(await data(restored)).toEqual(gallery);
    await expect(privateGallery.getByRole('alert')).toHaveCount(0);
    await expect(privateGallery.locator('input[type="file"]')).toHaveCount(1);
    await expect(privateGallery.locator('.gallery-item')).toHaveCount(gallery.imagenes.length);
    await expect(name).toHaveValue('QA borrador conserva galería');
    await expect(save).toBeEnabled();
    await anchoLote04(page,'/proveedores/1/editar');
    await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    await aceptarDescarteInstitucional(page);
    await expect(page).toHaveURL(/\/proveedores$/);
    expect(writes).toEqual([]);
    expect(await data(await api.get(endpoint))).toEqual(original);
    expect(await data(await api.get(galleryPath))).toEqual(gallery);
  } finally {await api.dispose();}
});

test('QA-UI-01 lote 05 navegación entre proveedores', async ({ page }) => {
  test.setTimeout(120_000);
  const api=await apiAutenticada();
  try {
    const first=fixtureId('/proveedores/1/editar',/^\/proveedores\/(\d+)\/editar$/);
    const other=await data<Proveedor>(await api.post('/proveedores',{data:{nombre:'QA segundo proveedor '+Date.now().toString(36)}}));
    expect(other.id).not.toBe(first);
    const firstPath='/proveedores/'+first,otherPath='/proveedores/'+other.id;
    const name=page.locator('app-proveedor-form input[formControlName="nombre"]');
    const host=page.locator('app-proveedor-form');
    const writes=trackWrites(page,'/proveedores');
    // Retener la primera lectura y navegar por el historial de la misma SPA.
    let started!:()=>void,release!:()=>void;
    const requested=new Promise<void>(resolve=>{started=resolve;});
    const held=new Promise<void>(resolve=>{release=resolve;});
    const match=(url:URL)=>localApi(url)&&url.pathname===firstPath;
    await page.route(match,async route=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      started();
      await held;
      await route.continue().catch(()=>{});
    });
    try {
      await page.goto(firstPath+'/editar',{waitUntil:'domcontentloaded'});
      await requested;
      const next=responseFor(page,otherPath);
      await page.evaluate(path=>{
        history.pushState({},'',path);
        window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
      },otherPath+'/editar');
      await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      const response=await next;
      expect((await data<Proveedor>(response)).id).toBe(other.id);
      await expect(name).toHaveValue(other.nombre);
      release();
      await expect(name).toHaveValue(other.nombre);
      await expect(host.locator('app-registro-galeria')).toHaveCount(1);
      await expect(host.getByRole('alert').filter({hasText:'No se pudo cargar el registro.'})).toHaveCount(0);
    } finally {release();await page.unroute(match);}
    await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(page.locator('app-alert-dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/proveedores$/);
    expect(writes).toEqual([]);
  } finally {await api.dispose();}
});


const lote06Topologia = [
  {path:'/almacenes',host:'app-almacenes-list',form:'app-almacen-form',fixture:'/almacenes/1/editar',
    catalog:'/sucursales/activas',select:'Sucursal',newLabel:'Nuevo almacén',field:'activo',deleteTitle:'Eliminar almacén'},
  {path:'/ubicaciones-almacen',host:'app-ubicaciones-almacen-list',form:'app-ubicacion-almacen-form',fixture:'/ubicaciones-almacen/1/editar',
    catalog:'/almacenes/activos',select:'Almacén',newLabel:'Nueva ubicación',field:'activa',deleteTitle:'Eliminar ubicación'}
] as const;
for(const c of lote06Topologia){
  test('QA-UI-01 lote 06 catálogos y formulario recuperables '+c.path,async({page})=>{
    test.setTimeout(150_000);
    const host=page.locator(c.host);
    const catalog=(url:URL)=>localApi(url)&&url.pathname===c.catalog;
    const writes=trackWrites(page,c.path);
    const reject=async(route:import('@playwright/test').Route)=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      await route.fulfill({status:200,contentType:'application/json',
        headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
        body:JSON.stringify({success:false,data:[],message:'QA catálogo rechazado',errors:[]})});
    };
    await page.route(catalog,reject);
    try{
      const [response]=await Promise.all([responseFor(page,c.catalog),page.goto(c.path)]);
      expect((await response.json()).success).toBe(false);
      const retry=host.getByRole('button',{name:'Reintentar catálogos',exact:true});
      await expect(retry).toBeVisible();
      await expect(host.getByRole('combobox',{name:c.select,exact:true})).toHaveAttribute('aria-disabled','true');
      await page.unroute(catalog,reject);
      const [restored]=await Promise.all([responseFor(page,c.catalog),retry.click()]);
      expect(Array.isArray(await data(restored))).toBe(true);
      await expect(retry).toHaveCount(0);
      await expect(host.getByRole('combobox',{name:c.select,exact:true})).not.toHaveAttribute('aria-disabled','true');
      await anchoLote04(page,c.path);
      await page.route(catalog,reject);
      await host.getByRole('button',{name:c.newLabel,exact:true}).click();
      await comprobarAperturaDirecta(page, false);
      const editor=page.locator('.solqaryn-modal--l');
      const save=editor.getByRole('button',{name:'Guardar',exact:true});
      const retryForm=editor.getByRole('button',{name:'Reintentar registro',exact:true});
      await expect(retryForm).toBeVisible();
      await expect(save).toBeDisabled();
      await page.unroute(catalog,reject);
      const [formResponse]=await Promise.all([responseFor(page,c.catalog),retryForm.click()]);
      expect(Array.isArray(await data(formResponse))).toBe(true);
      await expect(retryForm).toHaveCount(0);
      await expect(editor.locator('input[formcontrolname="nombre"]')).toBeEnabled();
      await expect(save).toBeDisabled();
      await editor.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      await expect(editor).toHaveCount(0);
      expect(writes).toEqual([]);
    }finally{await page.unroute(catalog,reject);}
  });

  test('QA-UI-01 lote 06 mutación y respuesta rechazada '+c.path,async({page})=>{
    test.setTimeout(180_000);
    const api=await apiAutenticada();
    const id=fixtureId(c.fixture,/\/(\d+)\/editar$/);
    const detail=c.path+'/'+id;
    try{
      // Crear una fila independiente, sin dependencias comerciales, en el MySQL descartable.
      const original=await data<Record<string,unknown>>(await api.get(detail));
      const code='QA06-'+Date.now().toString(36).toUpperCase();
      const payload=c.path==='/almacenes'
        ? {sucursalId:original['sucursalId'],codigo:code,nombre:code,tipo:original['tipo']}
        : {almacenId:original['almacenId'],ubicacionPadreId:null,codigo:code,nombre:code,tipo:original['tipo']};
      const record=await data<{id:number;nombre:string}>(await api.post(c.path,{data:payload}));
      const target=c.path+'/'+record.id;
      const host=page.locator(c.host);
      const writes=trackWrites(page,c.path);
      const [list]=await Promise.all([responseFor(page,c.path),page.goto(c.path)]);
      await data(list);
      const search=host.locator('input[matinput]');
      const [filtered]=await Promise.all([responseFor(page,c.path,{buscar:code}),search.fill(code)]);
      await data(filtered);
      const row=host.locator('tbody tr').filter({hasText:code});
      await expect(row).toHaveCount(1);
      const toggle=row.getByRole('switch');
      await expect(toggle).toBeChecked();
      const confirm=page.locator('.solqaryn-modal--s');
      const match=(url:URL)=>localApi(url)&&url.pathname===target+'/desactivar';
      const fail=async(route:import('@playwright/test').Route)=>{
        if(route.request().method()!=='PATCH'){await route.continue();return;}
        await route.fulfill({status:200,contentType:'application/json',
          headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
          body:JSON.stringify({success:false,data:null,message:'QA mutación rechazada',errors:[]})});
      };
      await page.route(match,fail);
      try{
        await toggle.click();
        await expect(confirm.getByRole('heading',{name:'Desactivar registro',exact:true})).toBeVisible();
        const [rejected,reload]=await Promise.all([responseFor(page,target+'/desactivar',{},'PATCH'),responseFor(page,c.path,{buscar:code}),
          confirm.getByRole('button',{name:'Desactivar',exact:true}).click()]);
        expect((await rejected.json()).success).toBe(false);
        await data(reload);
        await expect(toggle).toBeChecked();
        expect((await data<Record<string,unknown>>(await api.get(target)))[c.field]).toBe(true);
      }finally{await page.unroute(match,fail);}
      await toggle.click();
      const [changed,reload]=await Promise.all([responseFor(page,target+'/desactivar',{},'PATCH'),responseFor(page,c.path,{buscar:code}),
        confirm.getByRole('button',{name:'Desactivar',exact:true}).click()]);
      expect((await data<Record<string,unknown>>(changed))[c.field]).toBe(false);
      await data(reload);
      await expect(toggle).not.toBeChecked();
      await toggle.click();
      const [active,reload2]=await Promise.all([responseFor(page,target+'/activar',{},'PATCH'),responseFor(page,c.path,{buscar:code}),
        confirm.getByRole('button',{name:'Activar',exact:true}).click()]);
      expect((await data<Record<string,unknown>>(active))[c.field]).toBe(true);
      await data(reload2);
      await expect(toggle).toBeChecked();
      const edit=row.getByRole('button',{name:'Editar '+code,exact:true});
      await edit.click();
      await comprobarAperturaDirecta(page, true);
      const editor=page.locator('.solqaryn-modal--l');
      const name=editor.locator('input[formcontrolname="nombre"]');
      await expect(name).toHaveValue(code);
      const save=editor.getByRole('button',{name:'Guardar',exact:true});
      await name.fill('   ');
      await expect(save).toBeDisabled();
      await name.fill(code+' editado');
      await expect(save).toBeEnabled();
      await save.click();
      await expect(confirm.getByRole('heading',{name:'Confirmar actualización',exact:true})).toBeVisible();
      const [edited]=await Promise.all([responseFor(page,target,{},'PUT'),confirm.getByRole('button',{name:'Guardar',exact:true}).click()]);
      expect((await data<{id:number;nombre:string}>(edited)).nombre).toBe(code+' editado');
      await expect(editor).toHaveCount(0);
      await expect(row).toContainText(code+' editado');
      expect((await data<{nombre:string}>(await api.get(target))).nombre).toBe(code+' editado');
      await anchoLote04(page,c.path);
      await row.getByRole('button',{name:'Eliminar '+code+' editado',exact:true}).click();
      await expect(confirm.getByRole('heading',{name:c.deleteTitle,exact:true})).toBeVisible();
      const [deleted]=await Promise.all([responseFor(page,target,{},'DELETE'),confirm.getByRole('button',{name:'Eliminar',exact:true}).click()]);
      expect(await data(deleted)).toEqual({});
      await expect(row).toHaveCount(0);
      expect((await api.get(target)).status()).toBe(404);
      expect(writes).toEqual(['PATCH','PATCH','PATCH','PUT','DELETE']);
    }finally{await api.dispose();}
  });
}


for (const c of [
  { path: '/descuentos', singular: 'descuento', host: 'app-descuentos-list', impuesto: false },
  { path: '/impuestos', singular: 'impuesto', host: 'app-impuestos-list', impuesto: true }
] as const) {
  test('QA-UI-01 lote 07 operaciones comerciales ' + c.path, async ({ page }) => {
    test.setTimeout(240_000);
    const api = await apiAutenticada();
    const idProducto = fixtureId('/productos/1/editar', /^\/productos\/(\d+)\/editar$/);
    const tag = 'QA07-' + Date.now().toString(36).toUpperCase();
    const host = page.locator(c.host);
    const editor = page.locator('.solqaryn-modal--l');
    const alert = page.locator('app-alert-dialog');
    const nombre = editor.locator('input[formcontrolname="nombre"]');
    const ids = editor.locator('input[formcontrolname="productoIdsTexto"]');
    const save = editor.getByRole('button', {name:'Guardar', exact:true});
    const writes = trackWrites(page,c.path);
    type Registro = {id:number; nombre:string; activo:boolean; productoIds:number[]; codigo?:string; codigoPromocional?:string};
    const detalle = async (id:number) => data<Registro>(await api.get(c.path+'/'+id));
    const confirmar = (text:string) => alert.getByRole('button',{name:text,exact:true}).click();
    const row = (name:string) => host.locator('tbody tr').filter({has:page.getByRole('cell',{name,exact:true})});
    try {
      const original = responseFor(page,c.path);
      await page.goto(c.path);
      await data<Registro[]>(await original);
      await host.getByRole('button',{name:'Nuevo '+c.singular,exact:true}).click();
      await comprobarAperturaDirecta(page, false);
      await expect(save).toBeDisabled();
      await nombre.fill(tag);
      if(c.impuesto) await editor.locator('input[formcontrolname="codigo"]').fill(tag);
      await editor.locator('input[formcontrolname="'+(c.impuesto?'tasa':'valor')+'"]').fill('5');
      await ids.fill(idProducto+', inválido');
      await ids.blur();
      await expect(save).toBeDisabled();
      await expect(editor.getByText('Usa enteros positivos separados por comas.',{exact:true})).toBeVisible();
      expect(writes).toEqual([]);
      await ids.fill(String(idProducto));
      await expect(save).toBeEnabled();
      await anchoLote04(page,c.path+' alta modal');
      await save.click();
      const [createdResponse] = await Promise.all([responseFor(page,c.path,{},'POST'),confirmar('Guardar')]);
      const created = await data<Registro>(createdResponse);
      expect(created).toMatchObject({nombre:tag,productoIds:[idProducto],activo:true});
      const endpoint = c.path+'/'+created.id;
      await expect(editor).toHaveCount(0);
      await expect(row(tag)).toHaveCount(1);
      expect(await detalle(created.id)).toMatchObject({nombre:tag,productoIds:[idProducto]});
      await row(tag).getByRole('button',{name:'Ver '+tag,exact:true}).click();
      const view = page.locator('app-consulta-registro-dialog');
      await expect(view).toContainText(tag);
      await view.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(view).toHaveCount(0);
      await row(tag).getByRole('button',{name:'Editar '+tag,exact:true}).click();
      await comprobarAperturaDirecta(page, true);
      await expect(nombre).toHaveValue(tag);
      await expect(ids).toHaveValue(String(idProducto));
      if(c.impuesto) await expect(editor.locator('input[formcontrolname="codigo"]')).toBeDisabled();
      const edited=tag+' editado';
      await nombre.fill(edited);
      await anchoLote04(page,c.path+' edición modal');
      const match=(u:URL)=>localApi(u)&&u.pathname===endpoint;
      const reject=async(route:import('@playwright/test').Route)=>{
        if(route.request().method()!=='PUT'){await route.continue();return;}
        await route.fulfill({status:200,contentType:'application/json',
          headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
          body:JSON.stringify({success:false,data:null,message:'QA guardado rechazado',errors:[]})});
      };
      await page.route(match,reject);
      try {
        await save.click();
        const [rejected]=await Promise.all([responseFor(page,endpoint,{},'PUT'),confirmar('Guardar')]);
        expect((await rejected.json()).success).toBe(false);
        await expect(editor.getByRole('alert')).toContainText('El servidor no confirmó el guardado');
        await expect(nombre).toHaveValue(edited);
        await expect(save).toBeDisabled();
        expect((await detalle(created.id)).nombre).toBe(tag);
      } finally { await page.unroute(match,reject); }
      const retry=editor.getByRole('button',{name:'Reintentar carga',exact:true});
      const [reread]=await Promise.all([responseFor(page,endpoint),retry.click()]);
      expect(await data<Registro>(reread)).toMatchObject({id:created.id,nombre:tag,productoIds:[idProducto]});
      await expect(nombre).toHaveValue(tag);
      await expect(ids).toHaveValue(String(idProducto));
      if(c.impuesto) await expect(editor.locator('input[formcontrolname="codigo"]')).toBeDisabled();
      await nombre.fill(edited);
      await expect(save).toBeEnabled();
      await save.click();
      const [updated]=await Promise.all([responseFor(page,endpoint,{},'PUT'),confirmar('Guardar')]);
      expect(await data<Registro>(updated)).toMatchObject({id:created.id,nombre:edited,productoIds:[idProducto]});
      await expect(editor).toHaveCount(0);
      await expect(row(edited)).toHaveCount(1);
      const toggle=row(edited).getByRole('switch');
      for(const action of ['Desactivar','Activar'] as const){
        await toggle.click();
        const [changed]=await Promise.all([responseFor(page,endpoint+'/'+action.toLowerCase(),{},'PATCH'),confirmar(action)]);
        expect(await data<Registro>(changed)).toMatchObject({id:created.id,activo:action==='Activar'});
        await expect(toggle).toHaveAttribute('aria-checked',String(action==='Activar'));
        expect((await detalle(created.id)).activo).toBe(action==='Activar');
      }
      await row(edited).getByRole('button',{name:'Duplicar '+edited,exact:true}).click();
      const copyName=tag+' copia';
      await alert.getByRole('textbox',{name:'Nombre del '+c.singular}).fill(copyName);
      if(c.impuesto){
        await confirmar('Continuar');
        await alert.getByRole('textbox',{name:'Código único'}).fill(tag+'-COPIA');
      }
      const [duplicated]=await Promise.all([responseFor(page,endpoint+'/duplicar',{},'POST'),confirmar('Crear copia')]);
      const copy=await data<Registro>(duplicated);
      expect(copy).toMatchObject({nombre:copyName,productoIds:[idProducto],activo:true});
      expect(copy.id).not.toBe(created.id);
      if(c.impuesto)expect(copy.codigo).toBe(tag+'-COPIA');
      else expect(copy.codigoPromocional ?? '').toBe('');
      await expect(row(copyName)).toHaveCount(1);
      await row(copyName).getByRole('button',{name:'Eliminar '+copyName,exact:true}).click();
      const [deleted]=await Promise.all([responseFor(page,c.path+'/'+copy.id,{},'DELETE'),confirmar('Eliminar '+c.singular)]);
      expect(await data(deleted)).toEqual({});
      await expect(row(copyName)).toHaveCount(0);
      expect((await data<Registro[]>(await api.get(c.path))).some(x=>x.id===copy.id)).toBe(false);
      await anchoLote04(page,c.path+' listado');
      expect(writes).toEqual(['POST','PUT','PUT','PATCH','PATCH','POST','DELETE']);
      console.log('QA_LOTE07_OPERACIONES=PASS route='+c.path);
    } finally { await api.dispose(); }
  });
}


test('QA-UI-01 lote 08 roles: operaciones, sistema protegido y acceso denegado', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await apiAutenticada();
  const denied = await apiAutenticada(1, QA_CATALOG_DENIED);
  const tag = 'QA08-' + Date.now().toString(36).toUpperCase();
  const host = page.locator('app-roles-list');
  const editor = page.locator('app-rol-form');
  const alert = page.locator('app-alert-dialog');
  const nombre = editor.locator('input[formcontrolname="nombre"]');
  const save = editor.getByRole('button', { name: 'Guardar', exact: true });
  const writes = trackWrites(page, '/roles');
  type Registro = { id:number; nombre:string; activo:boolean; esSistema:boolean; esAdministrador:boolean; cantidadUsuarios:number; cantidadPermisos:number };
  const row = (name:string) => host.locator('tbody tr').filter({has:page.getByRole('cell',{name,exact:true})});
  const confirmar = (text:string) => alert.getByRole('button',{name:text,exact:true}).click();
  const detalle = async(id:number) => data<Registro>(await api.get('/roles/'+id));
  try {
    const initial = responseFor(page,'/roles');
    await page.goto('/roles');
    const rows = await data<Registro[]>(await initial);
    await expect(host.getByRole('table')).toBeVisible();
    const sistema = rows.find(r=>r.esSistema);
    expect(sistema, 'Rol de sistema real').toBeDefined();
    const protectedRow = row(sistema!.nombre);
    await expect(protectedRow.getByRole('button',{name:'Editar '+sistema!.nombre,exact:true})).toHaveCount(0);
    await expect(protectedRow.getByRole('switch')).toHaveCount(1);
    await expect(protectedRow.getByRole('switch')).toBeDisabled();
    await expect(protectedRow.getByRole('switch')).toHaveAttribute('aria-checked',String(sistema!.activo));
    await expect(protectedRow.getByRole('button',{name:'Eliminar '+sistema!.nombre,exact:true})).toHaveCount(0);
    expect((await denied.get('/roles')).status()).toBe(403);
    expect((await denied.get('/roles/'+sistema!.id)).status()).toBe(403);
    const body = {nombre: tag, descripcion:'QA aislado', esAdministrador:false};
    expect((await denied.post('/roles',{data:body})).status()).toBe(403);
    await host.getByRole('button',{name:'Nuevo rol',exact:true}).click();
    await comprobarAperturaDirecta(page, false);
    await expect(save).toBeDisabled();
    await nombre.fill('   ');
    await expect(save).toBeDisabled();
    await nombre.fill('x'.repeat(81));
    await expect(save).toBeDisabled();
    await nombre.fill(tag);
    await expect(editor.getByRole('checkbox',{name:'Acceso total (administrador)'})).toHaveCount(0);
    await expect(save).toBeEnabled();
    await anchoLote04(page,'roles alta');
    await save.click();
    const [createdResponse]=await Promise.all([responseFor(page,'/roles',{},'POST'),confirmar('Guardar')]);
    const created=await data<Registro>(createdResponse);
    expect(created).toMatchObject({nombre:tag,esSistema:false,esAdministrador:false,activo:true,cantidadUsuarios:0});
    await expect(editor).toHaveCount(0);
    await expect(row(tag)).toHaveCount(1);
    const endpoint='/roles/'+created.id;
    const edited=tag+' editado';
    await row(tag).getByRole('button',{name:'Ver '+tag,exact:true}).click();
    const view=page.locator('app-consulta-registro-dialog');
    await expect(view).toContainText(tag);
    await view.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(view).toHaveCount(0);
    await row(tag).getByRole('button',{name:'Editar '+tag,exact:true}).click();
      await comprobarAperturaDirecta(page, true);
    await expect(nombre).toHaveValue(tag);
    await expect(editor.getByRole('checkbox',{name:'Acceso total (administrador)'})).toHaveCount(0);
    await nombre.fill(edited);
    await anchoLote04(page,'roles edición');
    const match=(u:URL)=>localApi(u)&&u.pathname===endpoint;
    const reject=async(route:import('@playwright/test').Route)=>{
      if(route.request().method()!=='PUT'){await route.continue();return;}
      await route.fulfill({status:200,contentType:'application/json',
        headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
        body:JSON.stringify({success:false,data:null,message:'QA rechazo',errors:[]})});
    };
    await page.route(match,reject);
    try {
      await save.click();
      const [rejected]=await Promise.all([responseFor(page,endpoint,{},'PUT'),confirmar('Guardar')]);
      expect((await rejected.json()).success).toBe(false);
      await expect(editor.getByRole('alert')).toContainText('El servidor no confirmó el guardado');
      await expect(save).toBeDisabled();
      expect((await detalle(created.id)).nombre).toBe(tag);
    } finally { await page.unroute(match,reject); }
    const retry=editor.getByRole('button',{name:'Reintentar carga',exact:true});
    await expect(retry).toBeVisible();
    const [reread]=await Promise.all([responseFor(page,endpoint),retry.click()]);
    expect(await data<Registro>(reread)).toMatchObject({id:created.id,nombre:tag,esAdministrador:false});
    await expect(nombre).toHaveValue(tag);
    await nombre.fill(edited);
    await expect(save).toBeEnabled();
    await save.click();
    const [updated]=await Promise.all([responseFor(page,endpoint,{},'PUT'),confirmar('Guardar')]);
    expect(await data<Registro>(updated)).toMatchObject({id:created.id,nombre:edited,esAdministrador:false});
    await expect(editor).toHaveCount(0);
    await expect(row(edited)).toHaveCount(1);
    const toggle=row(edited).getByRole('switch');
    for(const action of ['Desactivar','Activar'] as const){
      await toggle.click();
      const [changed]=await Promise.all([responseFor(page,endpoint+'/'+action.toLowerCase(),{},'PATCH'),confirmar(action)]);
      expect(await data<Registro>(changed)).toMatchObject({id:created.id,activo:action==='Activar'});
      await expect(toggle).toHaveAttribute('aria-checked',String(action==='Activar'));
      expect((await detalle(created.id)).activo).toBe(action==='Activar');
    }
    await row(edited).getByRole('button',{name:'Duplicar '+edited,exact:true}).click();
    const copyName=tag+' copia';
    await alert.getByRole('textbox',{name:'Nombre del nuevo rol'}).fill(copyName);
    const [duplicated]=await Promise.all([responseFor(page,endpoint+'/duplicar',{},'POST'),confirmar('Crear copia')]);
    const copy=await data<Registro>(duplicated);
    expect(copy).toMatchObject({nombre:copyName,esSistema:false,esAdministrador:false,cantidadUsuarios:0,cantidadPermisos:0,activo:true});
    expect(copy.id).not.toBe(created.id);
    await expect(row(copyName)).toHaveCount(1);
    await row(copyName).getByRole('button',{name:'Eliminar '+copyName,exact:true}).click();
    const [deleted]=await Promise.all([responseFor(page,'/roles/'+copy.id,{},'DELETE'),confirmar('Eliminar rol')]);
    expect(await data(deleted)).toEqual({});
    await expect(row(copyName)).toHaveCount(0);
    expect((await data<Registro[]>(await api.get('/roles'))).some(x=>x.id===copy.id)).toBe(false);
    await anchoLote04(page,'roles listado');
    expect(writes).toEqual(['POST','PUT','PUT','PATCH','PATCH','POST','DELETE']);
    console.log('QA_LOTE08_ROLES_OPERACIONES=PASS');
  } finally { await denied.dispose(); await api.dispose(); }
});

for (const c of [{"path":"/inventario/movimientos","api":"/inventario/movimientos/paged","host":"app-movimientos-list"},{"path":"/inventario/transferencias","api":"/transferencias-inventario","host":"app-transferencias-list"},{"path":"/inventario/conteos","api":"/conteos-inventario","host":"app-conteos-inventario-list"},{"path":"/inventario/reservas","api":"/reservas-inventario","host":"app-reservas-inventario-list"},{"path":"/inventario/ajustes","api":"/inventario/ajustes","host":"app-ajustes-list"},{"path":"/inventario/existencias","api":"/existencias-variante","host":"app-existencias-variante-list"}] as const) {
  test('QA-UI-01 lote 10 inventario página incoherente ' + c.path, async ({ page }) => {
    test.setTimeout(150_000);
    const host = page.locator(c.host);
    const writes = trackWrites(page, c.api);
    const initial = responseFor(page, c.api);
    await page.goto(c.path);
    const real = await data<PagedResult<{ id: number }>>(await initial);
    expect(real.page).toBeGreaterThan(0);
    expect(real.pageSize).toBeGreaterThan(0);
    expect(new Set(real.items.map(x => x.id)).size).toBe(real.items.length);
    const match = (u: URL) => localApi(u) && u.pathname === c.api;
    const malformed = async (route: import('@playwright/test').Route) => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      await route.fulfill({
        status: 200, contentType: 'application/json',
        headers: { 'access-control-allow-origin': frontendOrigin, 'access-control-allow-credentials': 'true' },
        body: JSON.stringify({ success: true, message: '', errors: [], data: { ...real, page: real.page + 1 } })
      });
    };
    await page.route(match, malformed);
    try {
      const invalid = responseFor(page, c.api);
      await page.reload();
      expect((await (await invalid).json()).data.page).toBe(real.page + 1);
      const retry = host.getByRole('button', { name: 'Reintentar', exact: true });
      await expect(retry).toBeVisible();
      await expect(host.locator('mat-paginator')).toHaveCount(0);
      await expect(host.getByRole('table')).toHaveCount(0);
      await anchoLote04(page, c.path + ' página rechazada');
    } finally { await page.unroute(match, malformed); }
    const recovered = responseFor(page, c.api);
    await host.getByRole('button', { name: 'Reintentar', exact: true }).click();
    const actual = await data<PagedResult<{ id: number }>>(await recovered);
    expect(actual.page).toBe(real.page);
    expect(actual.pageSize).toBe(real.pageSize);
    await expect(host.getByRole('button', { name: 'Reintentar', exact: true })).toHaveCount(0);
    if (actual.items.length) await expect(host.locator('tbody tr')).toHaveCount(actual.items.length);
    await anchoLote04(page, c.path + ' página recuperada');
    if (c.path === '/inventario/transferencias' || c.path === '/inventario/reservas' || c.path === '/inventario/existencias') {
      const campo = c.path === '/inventario/transferencias' ? 'Almacén origen' : c.path === '/inventario/reservas' ? 'Venta' : 'Variante ID';
      const aplicar = c.path === '/inventario/transferencias' ? 'Buscar' : c.path === '/inventario/reservas' ? 'Filtrar' : 'Aplicar';
      let lecturas = 0;
      const contar = (r: import('@playwright/test').Request) => { const u = new URL(r.url()); if (localApi(u) && u.pathname === c.api && r.method() === 'GET') lecturas++; };
      page.on('request', contar);
      try {
        await host.getByRole('spinbutton', { name: campo, exact: true }).fill('0');
        await host.getByRole('button', { name: aplicar, exact: true }).click();
        await expect(host.getByText(/enteros positivos/)).toBeVisible();
        await expect(host.getByRole('table')).toHaveCount(0);
        expect(lecturas).toBe(0);
        const restaurada = responseFor(page, c.api);
        await host.getByRole('button', { name: 'Limpiar', exact: true }).click();
        expect((await restaurada).ok()).toBe(true);
        await expect(host.getByText(/enteros positivos/)).toHaveCount(0);
      } finally { page.off('request', contar); }
    }
    expect(writes).toEqual([]);
    console.log('QA_LOTE10_INVENTARIO_LIST=PASS route='+c.path);
  });
}

test('QA-UI-01 lote 10 cierre persistido de ajustes y existencias', async ({ page }) => {
  test.setTimeout(240_000);
  type Stock = import('../src/app/core/models/existencia-variante.model').ExistenciaVariante;
  type Ajuste = import('../src/app/core/models/ajuste-inventario.model').AjusteInventario;
  const fixtureAjusteId = fixtureId('/inventario/ajustes/1/editar', /\/ajustes\/(\d+)\/editar$/);
  const api = await apiAutenticada();
  try {
    // Never confirm or change the records concurrently visited by the read-only route sweep.
    const tag = 'QA-AJUSTE-' + Date.now().toString(36);
    const identidad = await closingProduct(api, tag);
    const stockPage = await data<PagedResult<Stock>>(await api.get('/existencias-variante', { params: {
      page: 1, pageSize: 20, productoVarianteId: identidad.productoVarianteId, almacenId: identidad.almacenId, soloRaizAlmacen: true
    } }));
    expect(stockPage.totalCount).toBe(1);
    expect(stockPage.items).toHaveLength(1);
    const existenciaId = stockPage.items[0].id;
    const stockPath = '/existencias-variante/' + existenciaId;
    const original = await data<Stock>(await api.get(stockPath));
    // Crear desde la ruta independiente, no sólo desde la API.
    await page.goto('/inventario/ajustes/nuevo?productoId=' + identidad.productoId + '&productoVarianteId=' + identidad.productoVarianteId);
    const altaAjuste = page.locator('app-ajuste-form');
    await expect(altaAjuste.getByRole('heading', { name: 'Nuevo ajuste', exact: true })).toBeVisible();
    await altaAjuste.locator('input[formcontrolname="motivo"]').fill(tag);
    await altaAjuste.locator('textarea[formcontrolname="observaciones"]').fill('Borrador independiente de QA');
    const selectorExistencia = altaAjuste.locator('mat-select[formcontrolname="existenciaId"]');
    await expect(selectorExistencia).not.toHaveAttribute('aria-disabled', 'true');
    await selectorExistencia.click();
    const opcionExistencia = page.getByRole('option').filter({ hasText: original.almacenCodigo }).filter({ hasText: 'Raíz / sin ubicación' });
    await expect(opcionExistencia).toHaveCount(1);
    await opcionExistencia.click();
    await altaAjuste.locator('input[formcontrolname="cantidadObjetivo"]').fill(String(original.stockFisico + 2));
    await anchoLote04(page, 'alta de ajuste');
    const guardarAlta = altaAjuste.getByRole('button', { name: 'Guardar borrador', exact: true });
    await expect(guardarAlta).toBeEnabled();
    const alta = responseFor(page, '/inventario/ajustes', {}, 'POST');
    await guardarAlta.click();
    await aceptarGuardadoC4(page, false);
    const altaRespuesta = await alta;
    expect(altaRespuesta.status()).toBe(201);
    const nuevo = await data<Ajuste>(altaRespuesta);
    await page.waitForURL(url => url.pathname === '/inventario/ajustes');
    expect(nuevo.motivo).toBe(tag);
    const ajusteId = nuevo.id;
    expect(ajusteId).toBeGreaterThan(0);
    expect(ajusteId).not.toBe(fixtureAjusteId);
    const ajustePath = '/inventario/ajustes/' + ajusteId;
    const borrador = await data<Ajuste>(await api.get(ajustePath));
    expect(borrador.estado).toBe('Borrador');
    expect(borrador.detalles).toHaveLength(1);
    expect(borrador.detalles[0]).toEqual(expect.objectContaining({
      productoVarianteId: original.productoVarianteId, almacenId: original.almacenId
    }));
    expect(borrador.detalles[0].ubicacionAlmacenId ?? null).toBe(original.ubicacionAlmacenId ?? null);

    const existenciaForm = page.locator('app-existencia-variante-form');
    await page.goto('/inventario/existencias/' + existenciaId + '/editar');
    const minimo = existenciaForm.locator('input[name="stockMinimo"]');
    const maximo = existenciaForm.locator('input[name="stockMaximo"]');
    await expect(minimo).toHaveValue(String(original.stockMinimo));
    const nuevoMinimo = original.stockMinimo === 0 ? 1 : 0;
    const nuevoMaximo = Math.max(nuevoMinimo + 100, original.stockFisico + 1);
    await minimo.fill(String(nuevoMinimo));
    await maximo.fill(String(nuevoMaximo));
    await anchoLote04(page, 'configuración de existencia');
    const guardarExistencia = existenciaForm.getByRole('button', { name: 'Guardar configuración', exact: true });
    await expect(guardarExistencia).toBeEnabled();
    const escrituraExistencia = responseFor(page, stockPath + '/configuracion', {}, 'PUT');
    await guardarExistencia.click();
    await aceptarGuardadoC4(page, true);
    expect((await escrituraExistencia).ok()).toBe(true);
    await page.waitForURL(url => url.pathname === '/inventario/existencias');
    const configurada = await data<Stock>(await api.get(stockPath));
    expect(configurada).toEqual(expect.objectContaining({ id: existenciaId, stockMinimo: nuevoMinimo,
      stockMaximo: nuevoMaximo, stockFisico: original.stockFisico, stockReservado: original.stockReservado, stockTransito: original.stockTransito }));

    const ajusteForm = page.locator('app-ajuste-form');
    await page.goto('/inventario/ajustes/' + ajusteId + '/editar');
    const motivo = 'QA cierre persistido ' + ajusteId;
    const cantidad = original.stockFisico + 1;
    await expect(ajusteForm.locator('input[formControlName="motivo"]')).toHaveValue(borrador.motivo);
    await ajusteForm.locator('input[formControlName="motivo"]').fill(motivo);
    await ajusteForm.locator('input[formControlName="cantidadObjetivo"]').fill(String(cantidad));
    await anchoLote04(page, 'edición de ajuste');
    const guardarAjuste = ajusteForm.getByRole('button', { name: 'Guardar borrador', exact: true });
    await expect(guardarAjuste).toBeEnabled();
    const escrituraAjuste = responseFor(page, ajustePath, {}, 'PUT');
    await guardarAjuste.click();
    await aceptarGuardadoC4(page, true);
    expect((await escrituraAjuste).ok()).toBe(true);
    await page.waitForURL(url => url.pathname === '/inventario/ajustes');
    const editado = await data<Ajuste>(await api.get(ajustePath));
    expect(editado).toEqual(expect.objectContaining({ id: ajusteId, motivo, estado: 'Borrador' }));
    expect(editado.detalles).toHaveLength(1);
    expect(editado.detalles[0].cantidadObjetivo).toBe(cantidad);
    expect((await data<Stock>(await api.get(stockPath))).stockFisico).toBe(original.stockFisico);

    const listaAjustes = page.locator('app-ajustes-list');
    const buscarAjuste = async () => {
      const buscar = listaAjustes.locator('input[name="search"]');
      await buscar.fill(editado.numeroAjuste);
      const lectura = responseFor(page, '/inventario/ajustes', { search: editado.numeroAjuste });
      await listaAjustes.getByRole('button', { name: 'Aplicar', exact: true }).click();
      expect((await lectura).ok()).toBe(true);
    };
    await buscarAjuste();
    const fila = listaAjustes.locator('tbody tr').filter({ hasText: editado.numeroAjuste });
    await expect(fila).toHaveCount(1);
    await fila.getByRole('button', { name: 'Confirmar', exact: true }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    const confirmar = responseFor(page, ajustePath + '/confirmar', {}, 'POST');
    await dialogo.getByRole('button', { name: 'Confirmar ajuste', exact: true }).click();
    expect((await confirmar).ok()).toBe(true);
    await expect(dialogo).toHaveCount(0);
    expect((await data<Ajuste>(await api.get(ajustePath))).estado).toBe('Confirmado');
    const stockConfirmado = await data<Stock>(await api.get(stockPath));
    expect(stockConfirmado.stockFisico).toBe(cantidad);
    expect((await data<Ajuste>(await api.get('/inventario/ajustes/' + fixtureAjusteId))).estado).toBe('Borrador');

    // Query both real reports against the confirmed, independently persisted adjustment.
    type Reconciliacion = import('../src/app/core/services/reporte-inventario-reconciliacion.service').ReporteReconciliacionDto;
    type Salud = import('../src/app/core/services/reporte-inventario-stock-health.service').ReporteStockHealthDto;
    const filtrosReporte = { page: 1, pageSize: 20, productoVarianteId: original.productoVarianteId, almacenId: original.almacenId };
    const reconciliacion = await data<PagedResult<Reconciliacion>>(await api.get('/inventario/reportes/reconciliacion', {
      params: { ...filtrosReporte, origen: 3, sortBy: 'Fecha', sortDirection: 'desc' }
    }));
    const filasAjuste = reconciliacion.items.filter(row => row.documentoId === ajusteId);
    expect(filasAjuste).toHaveLength(1);
    expect(filasAjuste[0]).toEqual(expect.objectContaining({
      numeroDocumento: editado.numeroAjuste, productoVarianteId: original.productoVarianteId,
      almacenId: original.almacenId, cantidadEsperada: original.stockFisico,
      cantidadObservada: cantidad, diferenciaNormalizada: cantidad - original.stockFisico
    }));
    const salud = await data<PagedResult<Salud>>(await api.get('/inventario/reportes/stock-health', {
      params: { ...filtrosReporte, tipoReporte: 4, dias: 30, sortBy: 'Fecha', sortDirection: 'desc' }
    }));
    expect(salud.totalCount).toBe(1);
    expect(salud.items).toHaveLength(1);
    expect(salud.items[0]).toEqual(expect.objectContaining({
      productoVarianteId: original.productoVarianteId, almacenId: original.almacenId,
      stockDisponible: stockConfirmado.stockDisponible, stockMinimo: stockConfirmado.stockMinimo
    }));
    expect(salud.items[0].ultimoMovimientoUtc).toBeTruthy();

    // Read the movement that the actual adjustment transaction generated.
    type Movimiento = import('../src/app/core/models/movimiento-inventario.model').MovimientoInventario;
    const kardexPath = '/inventario/movimientos/paged';
    const origen = { origenTipo: 'AjusteInventario', origenId: ajusteId, productoVarianteId: original.productoVarianteId, almacenId: original.almacenId, page: 1, pageSize: 25 };
    const movimientos = await data<PagedResult<Movimiento>>(await api.get(kardexPath, { params: origen }));
    expect(movimientos.items).toHaveLength(1);
    const movimiento = movimientos.items[0];
    expect(movimiento).toEqual(expect.objectContaining({ productoId: borrador.detalles[0].productoId,
      tipo: 'Ajuste', causa: 'AjusteManual', stockAnterior: original.stockFisico, stockNuevo: cantidad }));
    expect(movimiento.correlationId.trim().length).toBeGreaterThan(0);
    const kardex = page.locator('app-movimientos-list');
    await page.goto('/inventario/movimientos');
    await expect(kardex.getByRole('table')).toBeVisible();
    await selectOption(page, kardex.getByRole('combobox', { name: 'Tipo de movimiento', exact: true }), 'Ajuste');
    await selectOption(page, kardex.getByRole('combobox', { name: 'Causa', exact: true }), 'Ajuste manual');
    await selectOption(page, kardex.getByRole('combobox', { name: 'Documento origen', exact: true }), 'Ajuste de inventario');
    await kardex.getByLabel('ID de origen', { exact: true }).fill(String(ajusteId));
    await kardex.getByLabel('Correlation ID', { exact: true }).fill(movimiento.correlationId);
    const filtros = { tipo: 'Ajuste', causa: 'AjusteManual', origenTipo: 'AjusteInventario', origenId: String(ajusteId), correlationId: movimiento.correlationId };
    const filtrar = responseFor(page, kardexPath, filtros);
    await kardex.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
    const filtrados = await data<PagedResult<Movimiento>>(await filtrar);
    expect(filtrados.items.map(m => m.id)).toEqual([movimiento.id]);
    await kardex.getByRole('button', { name: 'Ver movimiento ' + movimiento.id, exact: true }).click();
    const consulta = page.getByRole('dialog');
    await expect(consulta.getByRole('heading', { name: 'Movimiento de inventario #' + movimiento.id, exact: true })).toBeVisible();
    await expect(consulta.locator('dl > div').filter({ has: page.locator('dt').filter({ hasText: /^Producto$/ }) }).locator('dd')).toHaveText(movimiento.productoNombre);
    await consulta.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(consulta).toHaveCount(0);
    const limpiar = responseFor(page, kardexPath, { origenId: null, correlationId: null, tipo: null, causa: null, origenTipo: null, page: '1' });
    await kardex.getByRole('button', { name: 'Limpiar', exact: true }).click();
    expect((await limpiar).ok()).toBe(true);
    await anchoLote04(page, 'Kardex filtrado y recuperado');
    await page.goto('/inventario/ajustes');
    await buscarAjuste();
    await expect(fila).toHaveCount(1);

    await fila.getByRole('button', { name: 'Anular', exact: true }).click();
    await dialogo.locator('[name="motivoAnulacionModal"]').fill('Reversión de fixture QA');
    const anular = responseFor(page, ajustePath + '/anular', {}, 'POST');
    await dialogo.getByRole('button', { name: 'Anular ajuste', exact: true }).click();
    expect((await anular).ok()).toBe(true);
    await expect(dialogo).toHaveCount(0);
    expect((await data<Ajuste>(await api.get(ajustePath))).estado).toBe('Anulado');
    const revertida = await data<Stock>(await api.get(stockPath));
    expect(revertida).toEqual(expect.objectContaining({ stockFisico: original.stockFisico,
      stockReservado: original.stockReservado, stockTransito: original.stockTransito,
      stockMinimo: nuevoMinimo, stockMaximo: nuevoMaximo }));
    const kardexRevertido = await data<PagedResult<Movimiento>>(await api.get(kardexPath, { params: origen }));
    expect(kardexRevertido.items).toHaveLength(2);
    expect(kardexRevertido.items).toContainEqual(expect.objectContaining({ id: movimiento.id, tipo: 'Ajuste', stockNuevo: cantidad }));
    expect(kardexRevertido.items).toContainEqual(expect.objectContaining({ tipo: 'Reversion', causa: 'AjusteManual',
      stockAnterior: cantidad, stockNuevo: original.stockFisico }));
    await page.goto('/inventario/ajustes/' + ajusteId);
    await expect(page.getByRole('heading', { name: editado.numeroAjuste, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Editar borrador/ })).toHaveCount(0);
    await anchoLote04(page, 'detalle de ajuste anulado');
    console.log('QA_LOTE10_AJUSTES_EXISTENCIAS_PERSISTIDOS=PASS');
  } finally { await api.dispose(); }
});

test('QA-UI-01 lote 10 cierre persistido de transferencias conteos y reservas', async ({ page }) => {
  test.setTimeout(300_000);
  type Stock = import('../src/app/core/models/existencia-variante.model').ExistenciaVariante;
  type Conteo = import('../src/app/core/models/conteo-inventario.model').ConteoInventario;
  type Transferencia = import('../src/app/core/models/transferencia-inventario.model').TransferenciaInventario;
  type Ajuste = import('../src/app/core/models/ajuste-inventario.model').AjusteInventario;
  type Movimiento = import('../src/app/core/models/movimiento-inventario.model').MovimientoInventario;
  const stockId = fixtureId('/inventario/existencias/1/editar', /\/existencias\/(\d+)\/editar$/);
  const conteoId = fixtureId('/inventario/conteos/1', /\/conteos\/(\d+)$/);
  const reservaId = fixtureId('/inventario/reservas/1', /\/reservas\/(\d+)$/);
  const transferenciaId = fixtureId('/inventario/transferencias/1', /\/transferencias\/(\d+)$/);
  const stockPath = '/existencias-variante/' + stockId;
  const conteoPath = '/conteos-inventario/' + conteoId;
  const reservaPath = '/reservas-inventario/' + reservaId;
  const transferenciaPath = '/transferencias-inventario/' + transferenciaId;
  const api = await apiAutenticada();
  const b = await apiAutenticada(2);
  const reader = await apiAutenticada(1, QA_CLOSURE_READER);
  const anon = await apiRequest.newContext({ baseURL: apiOrigin });
  const alert = page.locator('app-alert-dialog');
  const readStock = async () => data<Stock>(await api.get(stockPath));
  const act = async (host: Locator, button: string | RegExp, confirmar: string, endpoint: string, method = 'POST', motivo?: string) => {
    await host.getByRole('button', { name: button, exact: typeof button === 'string' }).click();
    await expect(alert).toBeVisible();
    if (motivo) {
      await expect(alert.getByRole('button', { name: confirmar, exact: true })).toBeDisabled();
      await alert.getByRole('textbox').fill(motivo);
    }
    const response = responseFor(page, endpoint, {}, method);
    await alert.getByRole('button', { name: confirmar, exact: true }).click();
    const respuesta = await response;
    expect(respuesta.ok(), method + ' ' + endpoint + ' HTTP ' + respuesta.status()).toBe(true);
    await expect(alert).toHaveCount(0);
    return respuesta;
  };
  try {
    const inicial = await readStock();
    for (const [path, operation] of [[conteoPath, 'iniciar'], [reservaPath, 'activar'], [transferenciaPath, 'solicitar']] as const) {
      expect((await reader.get(path)).status()).toBe(200);
      expect((await reader.post(path + '/' + operation, { data: {} })).status()).toBe(403);
      expect([403, 404]).toContain((await b.get(path)).status());
      expect((await anon.get(path)).status()).toBe(401);
    }

    await test.step('Altas, edición y consulta desde los tres listados reales', async () => {
      const originalTransferencia = await data<Transferencia>(await api.get(transferenciaPath));
      const destino = await data<{ id: number; codigo: string }>(await api.get('/almacenes/' + originalTransferencia.almacenDestinoId));
      expect(destino.id).toBe(originalTransferencia.almacenDestinoId);
      expect(inicial.stockDisponible).toBeGreaterThanOrEqual(2);
      expect(inicial.ubicacionAlmacenId ?? null).toBeNull();
      const elegir = async (control: Locator, textos: string[]) => {
        await expect(control).toBeVisible();
        await expect(control).not.toHaveAttribute('aria-disabled', 'true');
        await control.locator('.mat-mdc-select-arrow-wrapper').click();
        let opcion = page.getByRole('option');
        for (const texto of textos) opcion = opcion.filter({ hasText: texto });
        await expect(opcion).toHaveCount(1);
        await opcion.click();
        await expect(control).toHaveAttribute('aria-expanded', 'false');
      };
      const abrirNuevo = async (ruta: string, selector: string, boton: string, formulario: string) => {
        await page.goto(ruta);
        const lista = page.locator(selector);
        await expect(lista.getByRole('table')).toBeVisible();
        await lista.getByRole('button', { name: boton, exact: true }).click();
        await comprobarAperturaDirecta(page, false);
        const editor = page.locator(formulario);
        await expect(editor.locator('form')).toBeVisible();
        await comprobarFocoModal(page, page.getByRole('dialog'));
        return { lista, editor };
      };
      const guardarModal = async <T>(editor: Locator, texto: string, endpoint: string, method = 'POST') => {
        const guardar = editor.getByRole('button', { name: texto, exact: true });
        await expect(guardar, 'Formulario y catálogo verificados antes de guardar ' + endpoint).toBeEnabled();
        await guardar.click();
        await expect(alert).toBeVisible();
        const response = responseFor(page, endpoint, {}, method);
        await alert.getByRole('button', { name: 'Guardar', exact: true }).click();
        const registro = await data<T>(await response);
        await expect(alert).toHaveCount(0);
        await expect(editor).toHaveCount(0);
        return registro;
      };
      const localizar = async (lista: Locator, endpoint: string, numero: string, campo: string, parametro: string, boton: string, id: number) => {
        await lista.getByRole('textbox', { name: campo, exact: true }).fill(numero);
        const respuesta = responseFor(page, endpoint, { [parametro]: numero });
        await lista.getByRole('button', { name: boton, exact: true }).click();
        const filtrado = await data<PagedResult<{ id: number }>>(await respuesta);
        expect(filtrado.items.map(x => x.id)).toEqual([id]);
        const fila = lista.locator('tbody tr').filter({ hasText: numero });
        await expect(fila).toHaveCount(1);
        return fila;
      };
      const detalleModal = async (fila: Locator, boton: string, numero: string, fase: string) => {
        await fila.getByRole('button', { name: boton, exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('heading', { name: numero, exact: true })).toBeVisible();
        await comprobarFocoModal(page, dialog);
        await anchoLote04(page, fase);
        await dialog.getByRole('button', { name: 'Cerrar detalle', exact: true }).click();
        await expect(dialog).toHaveCount(0);
      };

      const tr = await abrirNuevo('/inventario/transferencias', 'app-transferencias-list', 'Nueva transferencia', 'app-transferencia-form');
      await elegir(tr.editor.getByRole('combobox', { name: 'Almacén origen', exact: true }), [inicial.almacenCodigo + ' —']);
      await elegir(tr.editor.getByRole('combobox', { name: 'Almacén destino', exact: true }), [destino.codigo + ' —']);
      await elegir(tr.editor.getByRole('combobox', { name: 'Variante', exact: true }), ['SKU ' + inicial.varianteSku]);
      await tr.editor.getByRole('textbox', { name: 'Observaciones', exact: true }).fill('QA alta modal transferencia');
      await tr.editor.getByRole('button', { name: 'Agregar línea', exact: true }).click();
      await elegir(tr.editor.getByRole('combobox', { name: 'Variante', exact: true }).nth(1), ['SKU ' + inicial.varianteSku]);
      await tr.editor.getByRole('button', { name: 'Crear transferencia', exact: true }).click();
      await expect(tr.editor.getByText(/No puede repetirse la misma variante/)).toBeVisible();
      await expect(alert).toHaveCount(0);
      await tr.editor.getByRole('button', { name: 'Eliminar línea', exact: true }).last().click();
      await anchoLote04(page, 'alta modal transferencia');
      const transferencia = await guardarModal<Transferencia>(tr.editor, 'Crear transferencia', '/transferencias-inventario');
      const trEndpoint = '/transferencias-inventario/' + transferencia.id;
      expect((await data<Transferencia>(await api.get(trEndpoint)))).toEqual(expect.objectContaining({
        id: transferencia.id, estado: 'Borrador', observaciones: 'QA alta modal transferencia',
        almacenOrigenId: inicial.almacenId, almacenDestinoId: destino.id,
        detalles: [expect.objectContaining({ productoVarianteId: inicial.productoVarianteId, cantidadSolicitada: 1 })]
      }));
      let fila = await localizar(tr.lista, '/transferencias-inventario', transferencia.numero, 'Número', 'numero', 'Buscar', transferencia.id);
      await fila.getByRole('button', { name: 'Editar transferencia', exact: true }).click();
      await comprobarAperturaDirecta(page, true);
      await expect(tr.editor.getByRole('textbox', { name: 'Observaciones', exact: true })).toHaveValue('QA alta modal transferencia');
      await tr.editor.getByRole('textbox', { name: 'Observaciones', exact: true }).fill('QA descartar transferencia');
      await tr.editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await aceptarDescarteInstitucional(page);
      await expect(tr.editor).toHaveCount(0);
      expect((await data<Transferencia>(await api.get(trEndpoint))).observaciones).toBe('QA alta modal transferencia');
      await fila.getByRole('button', { name: 'Editar transferencia', exact: true }).click();
      await comprobarAperturaDirecta(page, true);
      await expect(tr.editor.getByRole('textbox', { name: 'Observaciones', exact: true })).toHaveValue('QA alta modal transferencia');
      await tr.editor.getByRole('textbox', { name: 'Observaciones', exact: true }).fill('QA edición modal transferencia');
      await anchoLote04(page, 'edición modal transferencia');
      await guardarModal<Transferencia>(tr.editor, 'Guardar cambios', trEndpoint, 'PUT');
      expect((await data<Transferencia>(await api.get(trEndpoint))).observaciones).toBe('QA edición modal transferencia');
      fila = await localizar(tr.lista, '/transferencias-inventario', transferencia.numero, 'Número', 'numero', 'Buscar', transferencia.id);
      await detalleModal(fila, 'Ver transferencia ' + transferencia.id, transferencia.numero, 'detalle modal transferencia');

      const co = await abrirNuevo('/inventario/conteos', 'app-conteos-inventario-list', 'Nuevo conteo', 'app-conteo-inventario-form');
      await elegir(co.editor.getByRole('combobox', { name: 'Almacén', exact: true }), [inicial.almacenCodigo + ' ·']);
      await co.editor.getByRole('textbox', { name: 'Variantes específicas', exact: true }).fill(String(inicial.productoVarianteId));
      await co.editor.getByRole('textbox', { name: 'Observaciones', exact: true }).fill('QA alta modal conteo');
      await anchoLote04(page, 'alta modal conteo');
      const conteo = await guardarModal<Conteo>(co.editor, 'Crear conteo', '/conteos-inventario');
      const coEndpoint = '/conteos-inventario/' + conteo.id;
      expect(await data<Conteo>(await api.get(coEndpoint))).toEqual(expect.objectContaining({
        id: conteo.id, estado: 1, almacenId: inicial.almacenId, observaciones: 'QA alta modal conteo',
        detalles: [expect.objectContaining({ productoVarianteId: inicial.productoVarianteId })]
      }));
      fila = await localizar(co.lista, '/conteos-inventario', conteo.numero, 'Buscar', 'search', 'Filtrar', conteo.id);
      await fila.getByRole('button', { name: 'Editar conteo', exact: true }).click();
      await comprobarAperturaDirecta(page, true);
      await expect(co.editor.getByRole('textbox', { name: 'Observaciones', exact: true })).toHaveValue('QA alta modal conteo');
      await co.editor.getByRole('textbox', { name: 'Observaciones', exact: true }).fill('QA descartar conteo');
      await co.editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await aceptarDescarteInstitucional(page);
      await expect(co.editor).toHaveCount(0);
      expect((await data<Conteo>(await api.get(coEndpoint))).observaciones).toBe('QA alta modal conteo');
      await fila.getByRole('button', { name: 'Editar conteo', exact: true }).click();
      await comprobarAperturaDirecta(page, true);
      await expect(co.editor.getByRole('textbox', { name: 'Observaciones', exact: true })).toHaveValue('QA alta modal conteo');
      await co.editor.getByRole('textbox', { name: 'Observaciones', exact: true }).fill('QA edición modal conteo');
      await anchoLote04(page, 'edición modal conteo');
      await guardarModal<Conteo>(co.editor, 'Guardar cambios', coEndpoint, 'PUT');
      expect((await data<Conteo>(await api.get(coEndpoint))).observaciones).toBe('QA edición modal conteo');
      fila = await localizar(co.lista, '/conteos-inventario', conteo.numero, 'Buscar', 'search', 'Filtrar', conteo.id);
      await detalleModal(fila, 'Ver conteo', conteo.numero, 'detalle modal conteo');

      const re = await abrirNuevo('/inventario/reservas', 'app-reservas-inventario-list', 'Nueva reserva', 'app-reserva-inventario-form');
      await elegir(re.editor.getByRole('combobox', { name: 'Existencia física', exact: true }), [inicial.varianteSku, inicial.almacenCodigo + ' / raíz']);
      await re.editor.getByRole('spinbutton', { name: 'Cantidad', exact: true }).fill('1');
      await anchoLote04(page, 'alta modal reserva');
      const reserva = await guardarModal<ReservaInventario>(re.editor, 'Guardar reserva', '/reservas-inventario');
      const reEndpoint = '/reservas-inventario/' + reserva.id;
      expect(await data<ReservaInventario>(await api.get(reEndpoint))).toEqual(expect.objectContaining({
        id: reserva.id, estado: 'Borrador', detalles: [expect.objectContaining({
          productoVarianteId: inicial.productoVarianteId, almacenId: inicial.almacenId, cantidadReservada: 1
        })]
      }));
      fila = await localizar(re.lista, '/reservas-inventario', reserva.numero, 'Buscar', 'busqueda', 'Filtrar', reserva.id);
      await fila.getByRole('button', { name: 'Editar reserva', exact: true }).click();
      await comprobarAperturaDirecta(page, true);
      await expect(re.editor.getByRole('spinbutton', { name: 'Cantidad', exact: true })).toHaveValue('1');
      await re.editor.getByRole('spinbutton', { name: 'Cantidad', exact: true }).fill('2');
      await re.editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await aceptarDescarteInstitucional(page);
      await expect(re.editor).toHaveCount(0);
      expect((await data<ReservaInventario>(await api.get(reEndpoint))).detalles[0].cantidadReservada).toBe(1);
      await fila.getByRole('button', { name: 'Editar reserva', exact: true }).click();
      await comprobarAperturaDirecta(page, true);
      await expect(re.editor.getByRole('spinbutton', { name: 'Cantidad', exact: true })).toHaveValue('1');
      await expect(re.editor.getByRole('combobox', { name: 'Existencia física', exact: true })).toContainText(inicial.varianteSku);
      await expect(re.editor.getByRole('combobox', { name: 'Existencia física', exact: true })).toContainText(inicial.almacenCodigo + ' / raíz');
      await re.editor.getByRole('spinbutton', { name: 'Cantidad', exact: true }).fill('2');
      await anchoLote04(page, 'edición modal reserva');
      await guardarModal<ReservaInventario>(re.editor, 'Guardar reserva', reEndpoint, 'PUT');
      expect((await data<ReservaInventario>(await api.get(reEndpoint))).detalles[0].cantidadReservada).toBe(2);
      fila = await localizar(re.lista, '/reservas-inventario', reserva.numero, 'Buscar', 'busqueda', 'Filtrar', reserva.id);
      await detalleModal(fila, 'Ver reserva', reserva.numero, 'detalle modal reserva');
      expect(await readStock()).toEqual(expect.objectContaining({
        stockFisico: inicial.stockFisico, stockReservado: inicial.stockReservado, stockTransito: inicial.stockTransito
      }));
      console.log('QA_LOTE10_MODALES_PERSISTIDOS=PASS');
    });

    await test.step('Conteo: captura persistida, cierre, aprobación y ajuste vinculado', async () => {
      const host = page.locator('app-conteo-inventario-detail');
      const borrador = await data<Conteo>(await api.get(conteoPath));
      expect(borrador.estado).toBe(1);
      await page.goto('/inventario/conteos/' + conteoId);
      await expect(host.getByRole('heading', { name: borrador.numero, exact: true })).toBeVisible();
      await act(host, /Iniciar$/, 'Iniciar', conteoPath + '/iniciar');
      const iniciado = await data<Conteo>(await api.get(conteoPath));
      expect(iniciado.estado).toBe(2);
      expect(iniciado.detalles.length).toBeGreaterThan(0);
      const objetivos = iniciado.detalles.map((d, index) => {
        expect(Number.isSafeInteger(d.stockEsperado)).toBe(true);
        return { id: d.id, cantidad: d.stockEsperado! + (index === 0 ? 1 : 0) };
      });
      for (const d of objetivos) await host.locator('input[name="cantidad-' + d.id + '"]').fill(String(d.cantidad));
      await expect(host.getByRole('button', { name: /Cerrar$/ })).toBeDisabled();
      await anchoLote04(page, 'captura física');
      await act(host, 'Guardar capturas', 'Guardar', conteoPath + '/detalles/captura-lote', 'PUT');
      const capturado = await data<Conteo>(await api.get(conteoPath));
      expect(capturado.cantidadCapturadas).toBe(capturado.cantidadLineas);
      for (const d of objetivos) expect(capturado.detalles.find(x => x.id === d.id)?.cantidadContada).toBe(d.cantidad);
      const primera = host.locator('input[name="cantidad-' + objetivos[0].id + '"]');
      await primera.fill(String(objetivos[0].cantidad + 1));
      await expect(host.getByRole('button', { name: /Cerrar$/ })).toBeDisabled();
      await primera.fill(String(objetivos[0].cantidad));
      await act(host, /Cerrar$/, 'Cerrar conteo', conteoPath + '/cerrar');
      expect((await data<Conteo>(await api.get(conteoPath))).estado).toBe(3);
      await act(host, /Aprobar$/, 'Aprobar', conteoPath + '/aprobar');
      expect((await data<Conteo>(await api.get(conteoPath))).estado).toBe(4);
      await act(host, /Generar ajuste$/, 'Generar ajuste', conteoPath + '/generar-ajuste');
      const aprobado = await data<Conteo>(await api.get(conteoPath));
      const diferencias = aprobado.detalles.filter(d => d.diferencia != null && d.diferencia !== 0);
      expect(diferencias.length).toBeGreaterThan(0);
      const ajusteId = diferencias[0].ajusteInventarioId;
      expect(Number.isSafeInteger(ajusteId) && ajusteId! > 0).toBe(true);
      expect(diferencias.every(d => d.ajusteInventarioId === ajusteId)).toBe(true);
      const ajuste = await data<Ajuste>(await api.get('/inventario/ajustes/' + ajusteId));
      expect(ajuste.estado).toBe('Borrador');
      await expect(page.getByRole('heading', { name: ajuste.numeroAjuste, exact: true })).toBeVisible();
      expect((await readStock()).stockFisico).toBe(inicial.stockFisico);
    });

    await test.step('Reservas: activación, liberación, consumo y cancelación persistidos', async () => {
      const host = page.locator('app-reserva-inventario-detail');
      const borrador = await data<ReservaInventario>(await api.get(reservaPath));
      expect(borrador.estado).toBe('Borrador');
      expect(borrador.detalles).toHaveLength(1);
      const linea = borrador.detalles[0];
      expect(linea.productoVarianteId).toBe(inicial.productoVarianteId);
      expect(linea.almacenId).toBe(inicial.almacenId);
      const cantidad = linea.cantidadReservada;
      expect(cantidad).toBeGreaterThan(0);
      const crear = async () => data<ReservaInventario>(await api.post('/reservas-inventario', { data: {
        detalles: [{ productoVarianteId: linea.productoVarianteId, almacenId: linea.almacenId,
          ubicacionAlmacenId: linea.ubicacionAlmacenId ?? null, cantidad }]
      } }));
      const abrir = async (r: ReservaInventario) => {
        await page.goto('/inventario/reservas/' + r.id);
        await expect(host.getByRole('heading', { name: r.numero, exact: true })).toBeVisible();
      };
      const comprobarStock = async (reservado: number) => {
        const stock = await readStock();
        expect(stock.stockFisico).toBe(inicial.stockFisico);
        expect(stock.stockReservado).toBe(reservado);
        expect(stock.stockDisponible).toBe(stock.stockFisico - stock.stockReservado);
      };
      await abrir(borrador);
      await act(host, 'Activar', 'Activar', reservaPath + '/activar');
      expect((await data<ReservaInventario>(await api.get(reservaPath))).estado).toBe('Activa');
      await comprobarStock(inicial.stockReservado + cantidad);
      await expect(host.getByRole('button', { name: 'Expirar', exact: true })).toBeDisabled();
      await anchoLote04(page, 'reserva activa');
      await act(host, 'Liberar', 'Liberar', reservaPath + '/liberar', 'POST', 'Liberación de fixture QA');
      expect((await data<ReservaInventario>(await api.get(reservaPath))).estado).toBe('Liberada');
      await comprobarStock(inicial.stockReservado);
      const consumo = await crear();
      const consumoPath = '/reservas-inventario/' + consumo.id;
      await abrir(consumo);
      await act(host, 'Activar', 'Activar', consumoPath + '/activar');
      await comprobarStock(inicial.stockReservado + cantidad);
      await act(host, 'Consumir', 'Consumir', consumoPath + '/consumir');
      const consumida = await data<ReservaInventario>(await api.get(consumoPath));
      expect(consumida.estado).toBe('Consumida');
      expect(consumida.detalles[0].cantidadConsumida).toBe(cantidad);
      await comprobarStock(inicial.stockReservado);
      const cancelacion = await crear();
      const cancelPath = '/reservas-inventario/' + cancelacion.id;
      await abrir(cancelacion);
      await act(host, 'Activar', 'Activar', cancelPath + '/activar');
      await comprobarStock(inicial.stockReservado + cantidad);
      await act(host, 'Cancelar', 'Cancelar reserva', cancelPath + '/cancelar', 'POST', 'Cancelación de fixture QA');
      expect((await data<ReservaInventario>(await api.get(cancelPath))).estado).toBe('Cancelada');
      await comprobarStock(inicial.stockReservado);
      const vence = await data<ReservaInventario>(await api.post('/reservas-inventario', { data: {
        fechaExpiracion: new Date(Date.now() + 25000).toISOString(),
        detalles: [{ productoVarianteId: linea.productoVarianteId, almacenId: linea.almacenId,
          ubicacionAlmacenId: linea.ubicacionAlmacenId ?? null, cantidad }]
      } }));
      const vencePath = '/reservas-inventario/' + vence.id;
      await abrir(vence);
      await act(host, 'Activar', 'Activar', vencePath + '/activar');
      await comprobarStock(inicial.stockReservado + cantidad);
      const expirar = host.getByRole('button', { name: 'Expirar', exact: true });
      await expect(expirar).toBeEnabled({ timeout: 35000 });
      await act(host, 'Expirar', 'Expirar', vencePath + '/expirar');
      expect((await data<ReservaInventario>(await api.get(vencePath))).estado).toBe('Expirada');
      await comprobarStock(inicial.stockReservado);
    });

    await test.step('Transferencia: solicitud, aprobación, despacho, recepción y Kardex tipado', async () => {
      const host = page.locator('app-transferencia-detail');
      const borrador = await data<Transferencia>(await api.get(transferenciaPath));
      expect(borrador.estado).toBe('Borrador');
      expect(borrador.detalles).toHaveLength(1);
      const linea = borrador.detalles[0];
      expect(linea.productoVarianteId).toBe(inicial.productoVarianteId);
      expect(borrador.almacenOrigenId).toBe(inicial.almacenId);
      const cantidad = linea.cantidadSolicitada;
      const destino = async () => {
        const p = await data<PagedResult<Stock>>(await api.get('/existencias-variante', { params: {
          page: 1, pageSize: 25, productoVarianteId: linea.productoVarianteId,
          almacenId: borrador.almacenDestinoId, soloRaizAlmacen: true
        } }));
        expect(p.items.length).toBeLessThanOrEqual(1);
        return p.items[0];
      };
      const previoDestino = await destino();
      expect(previoDestino).toEqual(expect.objectContaining({
        productoVarianteId: linea.productoVarianteId, almacenId: borrador.almacenDestinoId,
        stockFisico: 0, stockReservado: 0, stockTransito: 0, stockDisponible: 0
      }));
      expect(previoDestino?.ubicacionAlmacenId ?? null).toBeNull();
      expect(borrador.almacenDestinoId).not.toBe(borrador.almacenOrigenId);
      expect(inicial.stockDisponible).toBeGreaterThanOrEqual(cantidad);
      await page.goto('/inventario/transferencias/' + transferenciaId);
      await expect(host.getByRole('heading', { name: borrador.numero, exact: true })).toBeVisible();
      await act(host, 'Solicitar', 'Solicitar', transferenciaPath + '/solicitar');
      expect((await data<Transferencia>(await api.get(transferenciaPath))).estado).toBe('Solicitada');
      await act(host, 'Aprobar', 'Aprobar', transferenciaPath + '/aprobar');
      expect((await data<Transferencia>(await api.get(transferenciaPath))).estado).toBe('Aprobada');
      await act(host, 'Despachar', 'Despachar', transferenciaPath + '/despachar');
      const despachada = await data<Transferencia>(await api.get(transferenciaPath));
      expect(despachada.estado).toBe('EnTransito');
      expect((await readStock()).stockFisico).toBe(inicial.stockFisico - cantidad);
      const enTransito = await destino();
      expect(enTransito?.id).toBe(previoDestino?.id);
      expect(enTransito?.stockFisico).toBe(previoDestino?.stockFisico);
      expect(enTransito?.stockReservado).toBe(previoDestino?.stockReservado);
      expect(enTransito?.stockTransito).toBe((previoDestino?.stockTransito ?? 0) + cantidad);
      expect(despachada.detalles).toHaveLength(1);
      expect(despachada.detalles[0]).toEqual(expect.objectContaining({ id: linea.id, cantidadDespachada: cantidad }));
      await expect(host.getByRole('heading', { name: 'Recepción y discrepancias', exact: true })).toBeVisible();
      const campos = host.locator('section.recepcion');
      await expect(campos.getByRole('spinbutton')).toHaveCount(4);
      const recibidaInput = campos.getByRole('spinbutton', { name: 'Cantidad recibida, línea ' + linea.id, exact: true });
      const faltanteInput = campos.getByRole('spinbutton', { name: 'Cantidad faltante, línea ' + linea.id, exact: true });
      const danadaInput = campos.getByRole('spinbutton', { name: 'Cantidad dañada, línea ' + linea.id, exact: true });
      const sobranteInput = campos.getByRole('spinbutton', { name: 'Cantidad sobrante, línea ' + linea.id, exact: true });
      await expect(recibidaInput).toHaveAttribute('name', 'recibida-' + linea.id);
      await expect(recibidaInput).toHaveValue(String(cantidad));
      await expect(faltanteInput).toHaveValue('0');
      await expect(danadaInput).toHaveValue('0');
      await expect(sobranteInput).toHaveValue('0');
      await recibidaInput.fill('0.5');
      await faltanteInput.fill(String(cantidad - 0.5));
      await expect(host.getByRole('button', { name: 'Registrar recepción', exact: true })).toBeDisabled();
      await recibidaInput.fill(String(cantidad));
      await faltanteInput.fill('0');
      await expect(host.getByRole('button', { name: 'Registrar recepción', exact: true })).toBeEnabled();
      await anchoLote04(page, 'recepción de transferencia');
      const respuestaRecepcion = await act(host, 'Registrar recepción', 'Registrar recepción', transferenciaPath + '/recibir');
      expect(respuestaRecepcion.request().postDataJSON()).toEqual({ detalles: [{
        detalleId: linea.id, cantidadRecibida: cantidad, cantidadFaltante: 0, cantidadDanada: 0, cantidadSobrante: 0
      }] });
      const recibidaDocumento = await data<Transferencia>(await api.get(transferenciaPath));
      expect(recibidaDocumento.estado).toBe('Recibida');
      expect(recibidaDocumento.detalles).toEqual([expect.objectContaining({ id: linea.id,
        cantidadRecibida: cantidad, cantidadFaltante: 0, cantidadDanada: 0, cantidadSobrante: 0 })]);
      await expect(host.locator('.summary strong').filter({ hasText: /^Recibida$/ })).toBeVisible();
      const recibida = await destino();
      expect(recibida?.id).toBe(previoDestino?.id);
      expect(recibida?.stockReservado).toBe(previoDestino?.stockReservado);
      expect(recibida?.stockFisico).toBe((previoDestino?.stockFisico ?? 0) + cantidad);
      expect(recibida?.stockDisponible).toBe((previoDestino?.stockDisponible ?? 0) + cantidad);
      expect(recibida?.stockTransito).toBe(previoDestino?.stockTransito ?? 0);
      const kardexPath = '/inventario/movimientos/paged';
      const params = { origenTipo: 'TransferenciaInventario', origenId: transferenciaId, page: 1, pageSize: 25 };
      const movimientos = await data<PagedResult<Movimiento>>(await api.get(kardexPath, { params }));
      expect(movimientos.items).toContainEqual(expect.objectContaining({ causa: 'TransferenciaDespacho',
        almacenId: borrador.almacenOrigenId, stockNuevo: inicial.stockFisico - cantidad }));
      expect(movimientos.items).toContainEqual(expect.objectContaining({ causa: 'TransferenciaRecepcion',
        almacenId: borrador.almacenDestinoId, stockNuevo: (previoDestino?.stockFisico ?? 0) + cantidad }));
      expect((await data<PagedResult<Movimiento>>(await b.get(kardexPath, { params }))).totalCount).toBe(0);
      const kardex = page.locator('app-movimientos-list');
      await page.goto('/inventario/movimientos');
      await expect(kardex.getByRole('table')).toBeVisible();
      await selectOption(page, kardex.getByRole('combobox', { name: 'Documento origen', exact: true }), 'Transferencia de inventario');
      await selectOption(page, kardex.getByRole('combobox', { name: 'Causa', exact: true }), 'Despacho de transferencia');
      await kardex.getByLabel('ID de origen', { exact: true }).fill(String(transferenciaId));
      const filtro = responseFor(page, kardexPath, { origenTipo: 'TransferenciaInventario', origenId: String(transferenciaId), causa: 'TransferenciaDespacho' });
      await kardex.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
      const filtrado = await data<PagedResult<Movimiento>>(await filtro);
      expect(filtrado.items.length).toBeGreaterThan(0);
      expect(filtrado.items.every(m => m.causa === 'TransferenciaDespacho' && m.origenId === transferenciaId)).toBe(true);
      await expect(kardex.locator('tbody tr')).toHaveCount(filtrado.items.length);
      await anchoLote04(page, 'Kardex de transferencias');
      await selectOption(page, kardex.getByRole('combobox', { name: 'Documento origen', exact: true }), 'Recepción de compra');
      await selectOption(page, kardex.getByRole('combobox', { name: 'Causa', exact: true }), 'Anulación de recepción de compra');
      const limpia = responseFor(page, kardexPath, { origenTipo: null, origenId: null, causa: null });
      await kardex.getByRole('button', { name: 'Limpiar', exact: true }).click();
      const restablecido = await data<PagedResult<Movimiento>>(await limpia);
      expect(restablecido.totalCount).toBeGreaterThanOrEqual(filtrado.totalCount);
    });
    console.log('QA_LOTE10_DOCUMENTOS_PERSISTIDOS=PASS');
  } finally { await Promise.all([api.dispose(), b.dispose(), reader.dispose(), anon.dispose()]); }
});


test('QA-UI-01 lote 11: alta y edición de producto con existencia persistida', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await apiAutenticada();
  const empresaB = await apiAutenticada(2);
  const lector = await apiAutenticada(1, QA_CLOSURE_READER);
  try {
    const baseId = fixtureId('/productos/1', /^\/productos\/(\d+)$/);
    const base = await data<Producto>(await api.get('/productos/' + baseId));
    const colorId = base.variantes.find(v => Number(v.colorId) > 0)?.colorId;
    const colorNombre = base.variantes.find(v => v.colorId === colorId)?.colorNombre;
    expect(colorId).toBeTruthy();
    expect(colorNombre).toBeTruthy();
    const almacenId = fixtureId('/almacenes/1/editar', /^\/almacenes\/(\d+)\/editar$/);
    const almacen = await data<Almacen>(await api.get('/almacenes/' + almacenId));
    const tag = 'QA-PRODUCTO-' + Date.now().toString(36).toUpperCase();
    const writes = trackWrites(page, '/productos');
    const host = page.locator('app-producto-form');
    const nombre = host.locator('input[formcontrolname="nombre"]');
    const save = host.getByRole('button', { name: 'Guardar producto', exact: true });
    const confirm = page.locator('app-alert-dialog');
    await page.goto('/productos/nuevo');
    await expect(host.getByRole('heading', { name: 'Nuevo producto', exact: true })).toBeVisible();
    await expect(host.locator('.variant-card')).toHaveCount(1);
    await nombre.fill('   ');
    await expect(save).toBeDisabled();
    await nombre.fill(tag);
    const variante = host.locator('.variant-card');
    await selectOption(page, variante.locator('mat-select[formcontrolname="colorId"]'), colorNombre!);
    await variante.locator('input[formcontrolname="sku"]').fill(tag);
    await variante.locator('input[formcontrolname="costo"]').fill('12');
    await variante.locator('input[formcontrolname="precio"]').fill('25');
    await variante.locator('input[formcontrolname="cantidad"]').fill('4');
    await variante.locator('input[formcontrolname="umbralStockBajo"]').fill('2');
    await selectOption(page, host.locator('mat-select[formcontrolname="almacenInicialId"]'), almacen.sucursalNombre + ' · ' + almacen.nombre);
    await anchoLote04(page, 'alta de producto');
    await save.click();
    await expect(confirm.getByRole('heading', { name: 'Confirmar creación', exact: true })).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(confirm).toHaveCount(0);
    expect(writes).toEqual([]);
    await expect(nombre).toHaveValue(tag);
    await save.click();
    const creadoResponse = responseFor(page, '/productos', {}, 'POST');
    await confirm.getByRole('button', { name: 'Guardar', exact: true }).click();
    const creado = await data<Producto>(await creadoResponse);
    await page.waitForURL(url => url.pathname === '/productos');
    expect(writes).toEqual(['POST']);
    const productoPath = '/productos/' + creado.id;
    const persistido = await data<Producto>(await api.get(productoPath));
    expect(persistido.nombre).toBe(tag);
    expect(persistido.variantes).toHaveLength(1);
    const v = persistido.variantes[0];
    expect(v).toEqual(expect.objectContaining({ sku: tag, colorId, cantidad: 4, costo: 12, precio: 25, umbralStockBajo: 2 }));
    type Stock = import('../src/app/core/models/existencia-variante.model').ExistenciaVariante;
    const fisico = async () => data<PagedResult<Stock>>(await api.get('/existencias-variante', { params: {
      page: 1, pageSize: 20, productoVarianteId: v.id, almacenId, soloRaizAlmacen: true
    } }));
    const antes = await fisico();
    expect(antes.totalCount).toBe(1);
    expect(antes.items[0]).toEqual(expect.objectContaining({ productoVarianteId: v.id, almacenId, stockFisico: 4, stockDisponible: 4 }));
    await closingForeign(empresaB, productoPath);
    // Send a valid DTO so the permission filter, not model validation, rejects the write.
    const nombreDenegado = tag + '-DENEGADO';
    const denegado = {
      Nombre: nombreDenegado, TipoInventario: '1', Marca: '', Modelo: '',
      ColorId: String(colorId), Cantidad: '0', Costo: '12', Precio: '25', UmbralStockBajo: '2',
      EsDestacado: 'false', 'Variantes[0].ColorId': String(colorId),
      'Variantes[0].Sku': nombreDenegado, 'Variantes[0].Cantidad': '0',
      'Variantes[0].Costo': '12', 'Variantes[0].Precio': '25',
      'Variantes[0].UmbralStockBajo': '2', 'Variantes[0].Activo': 'true'
    };
    expect((await lector.post('/productos', { multipart: denegado })).status(), 'CREAR con DTO válido sin permiso').toBe(403);
    const edicionDenegada = {
      ...denegado, Cantidad: '4', 'Variantes[0].Id': String(v.id),
      'Variantes[0].Sku': v.sku, 'Variantes[0].Cantidad': '4'
    };
    expect((await lector.put(productoPath, { multipart: edicionDenegada })).status(), 'EDITAR con DTO válido sin permiso').toBe(403);
    const sinMutacion = await data<Producto>(await api.get(productoPath));
    expect(sinMutacion.nombre).toBe(tag);
    expect(sinMutacion.variantes.map(x => ({ id: x.id, sku: x.sku, cantidad: x.cantidad })))
      .toEqual([{ id: v.id, sku: tag, cantidad: 4 }]);
    const inexistente = await data<PagedResult<Producto>>(await api.get('/productos', {
      params: { page: 1, pageSize: 10, search: nombreDenegado }
    }));
    expect(inexistente.totalCount).toBe(0);

    await page.goto(productoPath + '/editar');
    await expect(nombre).toHaveValue(tag);
    await expect(variante.locator('input[formcontrolname="cantidad"]')).toBeDisabled();
    await expect(variante.locator('input[formcontrolname="sku"]')).toBeDisabled();
    await nombre.fill(tag + '-EDITADO');
    await anchoLote04(page, 'edición de producto');
    await save.click();
    await expect(confirm.getByRole('heading', { name: 'Confirmar actualización', exact: true })).toBeVisible();
    const editadoResponse = responseFor(page, productoPath, {}, 'PUT');
    await confirm.getByRole('button', { name: 'Guardar', exact: true }).click();
    expect((await data<Producto>(await editadoResponse)).id).toBe(creado.id);
    await page.waitForURL(url => url.pathname === '/productos');
    const editado = await data<Producto>(await api.get(productoPath));
    expect(editado.nombre).toBe(tag + '-EDITADO');
    expect(editado.variantes.map(x => ({ id: x.id, sku: x.sku, cantidad: x.cantidad })))
      .toEqual([{ id: v.id, sku: tag, cantidad: 4 }]);
    expect((await fisico()).items.map(x => ({ id: x.id, stockFisico: x.stockFisico })))
      .toEqual([{ id: antes.items[0].id, stockFisico: 4 }]);
    expect(writes).toEqual(['POST', 'PUT']);
    console.log('QA_LOTE11_FORMULARIOS_PERSISTIDOS=PASS');
  } finally {
    await Promise.all([api.dispose(), empresaB.dispose(), lector.dispose()]);
  }
});

test('QA-UI-01 lote 11: detalle directo de producto, cambio de identidad y recuperación', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await apiAutenticada();
  const empresaB = await apiAutenticada(2);
  try {
    const inicialId = fixtureId('/productos/1', /^\/productos\/(\d+)$/);
    const inicial = await data<Producto>(await api.get('/productos/' + inicialId));
    const tag = 'QA-DETALLE-' + Date.now().toString(36).toUpperCase();
    const identidad = await closingProduct(api, tag);
    const destino = '/productos/' + identidad.productoId;
    const esperado = await data<Producto>(await api.get(destino));
    expect(esperado.id).not.toBe(inicial.id);
    const writes = trackWrites(page, '/productos');
    const host = page.locator('app-producto-detail');
    const first = responseFor(page, '/productos/' + inicialId);
    await page.goto('/productos/' + inicialId);
    expect((await data<Producto>(await first)).id).toBe(inicial.id);
    await expect(host.getByRole('heading', { name: inicial.nombre, exact: true })).toBeVisible();
    await host.evaluate(el => el.setAttribute('data-qa-detail-instance', 'retained'));
    const pending = responseFor(page, destino);
    await page.evaluate(next => {
      history.pushState(history.state, '', next);
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }, destino);
    expect((await data<Producto>(await pending)).id).toBe(esperado.id);
    await expect(host).toHaveAttribute('data-qa-detail-instance', 'retained');
    await expect(host.getByRole('heading', { name: esperado.nombre, exact: true })).toBeVisible();
    await expect(host.getByRole('heading', { name: inicial.nombre, exact: true })).toHaveCount(0);
    await expect(host.locator('.variante-card')).toHaveCount(esperado.variantes.length);
    await expect(host.locator('.variante-card .sku')).toHaveText(esperado.variantes.map(v => v.sku));
    await expect(host.locator('.detail-grid > div').first().locator('span').last()).toHaveText(String(esperado.cantidad));
    await anchoLote04(page, 'detalle directo de producto');
    await closingForeign(empresaB, destino);
    const missing = '/productos/2147483647';
    expect((await api.get(missing)).status()).toBe(404);
    await page.goto(missing);
    await expect(host.getByText('El producto no existe o fue eliminado.', { exact: true })).toBeVisible();
    await expect(host.locator('.detail-card')).toHaveCount(0);
    await page.goto(destino);
    await expect(host.getByRole('heading', { name: esperado.nombre, exact: true })).toBeVisible();
    expect(writes).toEqual([]);
    console.log('QA_LOTE11_DETALLE_IDENTIDAD=PASS');
  } finally {
    await Promise.all([api.dispose(), empresaB.dispose()]);
  }
});

test('QA-UI-01 lote 11: variantes directas, identidad y edición con existencia conservada', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await apiAutenticada();
  const empresaB = await apiAutenticada(2);
  try {
    const baseId = fixtureId('/productos/1', /^\/productos\/(\d+)$/);
    const base = await data<Producto>(await api.get('/productos/' + baseId));
    const tag = 'QA-VARIANTE-' + Date.now().toString(36).toUpperCase();
    const identidad = await closingProduct(api, tag);
    const productoPath = '/productos/' + identidad.productoId;
    const producto = await data<Producto>(await api.get(productoPath));
    const v = producto.variantes.find(item => item.id === identidad.productoVarianteId);
    expect(v).toBeTruthy();
    if (!v) throw new Error('Variante de prueba no persistida');
    expect(producto.id).not.toBe(base.id);
    const writes = trackWrites(page, '/productos');
    const host = page.locator('app-producto-variantes');
    await page.goto('/productos/' + baseId + '/variantes');
    await expect(host.locator('.page-header')).toContainText(base.nombre);
    await host.evaluate(el => el.setAttribute('data-qa-variant-instance', 'retained'));
    const response = responseFor(page, productoPath);
    await page.evaluate(next => {
      history.pushState(history.state, '', next);
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }, productoPath + '/variantes');
    await expect(page.locator('app-alert-dialog')).toHaveCount(0);
    expect((await data<Producto>(await response)).id).toBe(producto.id);
    await expect(host.locator('.page-header')).toContainText(producto.nombre);
    // La nueva identidad recrea el editor, elimina el estado anterior y conserva la existencia persistida.
    await expect(host).not.toHaveAttribute('data-qa-variant-instance', 'retained');
    expect(writes).toEqual([]);
    const row = host.getByRole('row').filter({ hasText: v.sku });
    await expect(row).toHaveCount(1);
    await row.getByTitle('Editar metadatos', { exact: true }).click();
    await comprobarAperturaDirecta(page, true);
    const form = host.locator('form.variant-form');
    await expect(form.locator('input[formcontrolname="cantidad"]')).toBeDisabled();
    await expect(form.locator('input[formcontrolname="cantidad"]')).toHaveValue(String(v.cantidad));
    await expect(form.locator('input[formcontrolname="sku"]')).toHaveValue(v.sku);
    await form.locator('input[formcontrolname="precio"]').fill('191');
    const save = form.getByRole('button', { name: 'Guardar variante', exact: true });
    await expect(save).toBeEnabled();
    await save.click();
    const confirm = page.locator('app-alert-dialog');
    await expect(confirm.getByRole('heading', { name: 'Guardar cambios de variante', exact: true })).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(confirm).toHaveCount(0);
    expect(writes).toEqual([]);
    const variantePath = productoPath + '/variantes/' + v.id;
    const updated = responseFor(page, variantePath, {}, 'PUT');
    await save.click();
    await confirm.getByRole('button', { name: 'Guardar', exact: true }).click();
    const result = await data<import('../src/app/core/models/producto.model').ProductoVariante>(await updated);
    expect(result.id).toBe(v.id);
    expect(result.productoId).toBe(producto.id);
    await expect(host.getByRole('heading', { name: 'Nueva variante', exact: true })).toBeVisible();
    const persisted = await data<Producto>(await api.get(productoPath));
    expect(persisted.variantes.find(item => item.id === v.id)).toEqual(expect.objectContaining({
      id: v.id, sku: v.sku, cantidad: v.cantidad, precio: 191
    }));
    type Stock = import('../src/app/core/models/existencia-variante.model').ExistenciaVariante;
    const stock = await data<PagedResult<Stock>>(await api.get('/existencias-variante', { params: {
      page: 1, pageSize: 20, productoVarianteId: v.id, almacenId: identidad.almacenId, soloRaizAlmacen: true
    } }));
    expect(stock.items).toHaveLength(1);
    expect(stock.items[0]).toEqual(expect.objectContaining({ productoVarianteId: v.id, stockFisico: v.cantidad }));
    await closingForeign(empresaB, productoPath);
    expect(writes).toEqual(['PUT']);
    await anchoLote04(page, 'variantes directas');
    await expect(row).toBeVisible();
    await row.getByTitle('Nuevo ajuste físico', { exact: true }).click();
    await expect(page.locator('app-alert-dialog')).toHaveCount(0);
    await page.waitForURL(url => url.pathname === '/inventario/ajustes/nuevo');
    expect(new URL(page.url()).searchParams.get('productoId')).toBe(String(producto.id));
    expect(new URL(page.url()).searchParams.get('productoVarianteId')).toBe(String(v.id));
    const ajuste = page.locator('app-ajuste-form');
    await expect(ajuste.locator('mat-select[formcontrolname="productoId"]')).toContainText(producto.nombre);
    await expect(ajuste.locator('mat-select[formcontrolname="productoVarianteId"]')).toContainText(v.sku);
    await expect(ajuste.locator('input[formcontrolname="cantidadObjetivo"]')).toHaveValue('');
    await expect(ajuste.getByRole('button', { name: 'Guardar borrador', exact: true })).toBeDisabled();
    const adjustmentWrites = trackWrites(page, '/ajustes-inventario');
    await ajuste.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/inventario/ajustes');
    await expect(page.locator('app-alert-dialog')).toHaveCount(0);
    expect(adjustmentWrites).toEqual([]);
    expect(writes).toEqual(['PUT']);
    console.log('QA_LOTE11_VARIANTES_IDENTIDAD_PERSISTIDA=PASS');
  } finally {
    await Promise.all([api.dispose(), empresaB.dispose()]);
  }
});

test('QA-UI-01 lote 11: ajuste formal desde el detalle de un producto simple', async ({ page }) => {
  test.setTimeout(240_000);
  type Stock = import('../src/app/core/models/existencia-variante.model').ExistenciaVariante;
  type Ajuste = import('../src/app/core/models/ajuste-inventario.model').AjusteInventario;
  const api = await apiAutenticada();
  try {
    const almacenId = closingFixture('/almacenes/1/editar');
    const tag = 'QA-SIMPLE-' + Date.now().toString(36).toUpperCase();
    const creado = await data<Producto>(await api.post('/productos', { multipart: {
      Nombre: tag, TipoInventario: '1', Cantidad: '5', Costo: '12', Precio: '25',
      UmbralStockBajo: '2', AlmacenInicialId: String(almacenId)
    } }));
    const path = '/productos/' + creado.id;
    const producto = await data<Producto>(await api.get(path));
    // El contrato de lectura cuenta la variante técnica; verificar la identidad
    // física y la ausencia de combinaciones comerciales en vez de negar ese contador.
    expect(producto.totalVariantes).toBe(1);
    expect(producto.usaVariantes).toBe(true);
    expect(producto.variantes).toHaveLength(1);
    const tecnicas = producto.variantes.filter(v => v.esTecnica && v.activo);
    expect(tecnicas).toHaveLength(1);
    const variante = tecnicas[0];
    const stocks = await data<PagedResult<Stock>>(await api.get('/existencias-variante', { params: {
      page: 1, pageSize: 20, productoVarianteId: variante.id, almacenId, soloRaizAlmacen: true
    } }));
    expect(stocks.items).toHaveLength(1);
    const stock = stocks.items[0];
    expect(stock.stockFisico).toBe(5);
    const stockPath = '/existencias-variante/' + stock.id;
    const writes = trackWrites(page, '/productos');
    await page.goto(path);
    const detalle = page.locator('app-producto-detail');
    await expect(detalle.getByRole('heading', { name: tag, exact: true })).toBeVisible();
    await detalle.getByRole('button', { name: 'Ajustar inventario', exact: true }).click();
    await expect(page.locator('app-alert-dialog')).toHaveCount(0);
    await page.waitForURL(url => url.pathname === '/inventario/ajustes/nuevo');
    expect(new URL(page.url()).searchParams.get('productoId')).toBe(String(producto.id));
    expect(new URL(page.url()).searchParams.get('productoVarianteId')).toBe(String(variante.id));
    const form = page.locator('app-ajuste-form');
    await expect(form.locator('mat-select[formcontrolname="productoId"]')).toContainText(tag);
    await expect(form.locator('mat-select[formcontrolname="productoVarianteId"]')).toContainText(variante.sku || 'Variante #' + variante.id);
    const objetivo = form.locator('input[formcontrolname="cantidadObjetivo"]');
    await expect(objetivo).toHaveValue('');
    const save = form.getByRole('button', { name: 'Guardar borrador', exact: true });
    await expect(save).toBeDisabled();
    const existencia = form.locator('mat-select[formcontrolname="existenciaId"]');
    await expect(existencia).toBeEnabled();
    await existencia.click();
    const options = page.getByRole('option');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('Stock 5');
    await options.first().click();
    await form.locator('input[formcontrolname="motivo"]').fill(tag);
    await objetivo.fill('7');
    await expect(save).toBeEnabled();
    const respuesta = responseFor(page, '/inventario/ajustes', {}, 'POST');
    await save.click();
    await aceptarGuardadoC4(page, false);
    const borrador = await data<Ajuste>(await respuesta);
    await page.waitForURL(url => url.pathname === '/inventario/ajustes');
    expect(borrador.estado).toBe('Borrador');
    expect(borrador.detalles).toHaveLength(1);
    expect(borrador.detalles[0]).toEqual(expect.objectContaining({
      productoId: producto.id, productoVarianteId: variante.id, almacenId, cantidadObjetivo: 7
    }));
    expect((await data<Stock>(await api.get(stockPath))).stockFisico).toBe(5);
    const lista = page.locator('app-ajustes-list');
    await lista.locator('input[name="search"]').fill(borrador.numeroAjuste);
    const lectura = responseFor(page, '/inventario/ajustes', { search: borrador.numeroAjuste });
    await lista.getByRole('button', { name: 'Aplicar', exact: true }).click();
    expect((await lectura).ok()).toBe(true);
    const fila = lista.locator('tbody tr').filter({ hasText: borrador.numeroAjuste });
    await expect(fila).toHaveCount(1);
    await fila.getByRole('button', { name: 'Confirmar', exact: true }).click();
    const confirm = responseFor(page, '/inventario/ajustes/' + borrador.id + '/confirmar', {}, 'POST');
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar ajuste', exact: true }).click();
    expect((await confirm).ok()).toBe(true);
    expect((await data<Stock>(await api.get(stockPath))).stockFisico).toBe(7);
    expect((await data<Producto>(await api.get(path))).cantidad).toBe(7);
    expect(writes).toEqual([]);
    console.log('QA_LOTE11_AJUSTE_FORMAL_DESDE_PRODUCTO=PASS');
  } finally { await api.dispose(); }
});

test('QA-UI-01 lote 12: formularios directos de topología con persistencia y descarte', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await apiAutenticada();
  try {
    const id = fixtureId('/almacenes/1/editar', /^\/almacenes\/(\d+)\/editar$/);
    const original = await data<Almacen>(await api.get('/almacenes/' + id));
    const tipos = await data<TipoAlmacenOpcion[]>(await api.get('/almacenes/tipos'));
    const tipo = tipos.find(t => t.codigo === original.tipo);
    if (!tipo) throw Error('Tipo de almacén ausente');
    const codigo = 'QA12-' + (process.env.GITHUB_RUN_ID || 'local') + '-' + Date.now().toString(36).toUpperCase();
    const almacenWrites = trackWrites(page, '/almacenes');
    const ubicacionWrites = trackWrites(page, '/ubicaciones-almacen');
    const af = page.locator('#almacen-form-institucional');
    const uf = page.locator('#ubicacion-almacen-form-institucional');
    const dialog = page.locator('.solqaryn-modal--s');
    const confirm = async (form: Locator, label: string, title: string, path: string, method: string, list: string) => {
      const button = form.getByRole('button', { name: label, exact: true });
      await expect(button).toBeEnabled();
      await button.click();
      await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(button).toBeEnabled();
      await button.click();
      await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeVisible();
      const [response] = await Promise.all([
        responseFor(page, path, {}, method),
        page.waitForURL(url => url.pathname === list),
        dialog.getByRole('button', { name: 'Guardar', exact: true }).click()
      ]);
      return response;
    };

    await page.goto('/almacenes/nuevo');
    await expect(af.getByRole('button', { name: 'Guardar almacén', exact: true })).toBeDisabled();
    await selectOption(page, af.locator('mat-select[formcontrolname="sucursalId"]'), original.sucursalCodigo + ' · ' + original.sucursalNombre);
    await selectOption(page, af.locator('mat-select[formcontrolname="tipo"]'), tipo.nombre);
    await af.locator('input[formcontrolname="codigo"]').fill(codigo);
    await af.locator('input[formcontrolname="nombre"]').fill('Almacén ' + codigo);
    const creado = await data<Almacen>(await confirm(af, 'Guardar almacén', 'Confirmar creación', '/almacenes', 'POST', '/almacenes'));
    expect(almacenWrites).toEqual(['POST']);
    expect(await data<Almacen>(await api.get('/almacenes/' + creado.id))).toMatchObject({
      id: creado.id, codigo, nombre: 'Almacén ' + codigo, sucursalId: original.sucursalId, tipo: original.tipo
    });

    await page.goto('/almacenes/' + creado.id + '/editar');
    await expect(af.locator('input[formcontrolname="codigo"]')).toHaveValue(codigo);
    await af.locator('input[formcontrolname="nombre"]').fill('Almacén editado ' + codigo);
    await data<Almacen>(await confirm(af, 'Guardar almacén', 'Confirmar actualización', '/almacenes/' + creado.id, 'PUT', '/almacenes'));
    expect(almacenWrites).toEqual(['POST', 'PUT']);
    const actualizado = await data<Almacen>(await api.get('/almacenes/' + creado.id));
    expect(actualizado).toMatchObject({ id: creado.id, codigo, nombre: 'Almacén editado ' + codigo, sucursalId: original.sucursalId, tipo: original.tipo });

    const ubicacionTipos = await data<Array<{ codigo: string; nombre: string }>>(await api.get('/ubicaciones-almacen/tipos'));
    expect(ubicacionTipos.length).toBeGreaterThan(0);
    await page.goto('/ubicaciones-almacen/nueva');
    await expect(uf.getByRole('button', { name: 'Guardar ubicación', exact: true })).toBeDisabled();
    await expect(uf.locator('mat-select[formcontrolname="ubicacionPadreId"]')).toHaveAttribute('aria-disabled', 'true');
    const [padres] = await Promise.all([
      responseFor(page, '/ubicaciones-almacen/activas', { almacenId: String(creado.id) }),
      selectOption(page, uf.locator('mat-select[formcontrolname="almacenId"]'), actualizado.codigo + ' · ' + actualizado.nombre)
    ]);
    expect(await data<UbicacionAlmacen[]>(padres)).toEqual([]);
    await expect(uf.locator('mat-select[formcontrolname="ubicacionPadreId"]')).toHaveAttribute('aria-disabled', 'false');
    await selectOption(page, uf.locator('mat-select[formcontrolname="tipo"]'), ubicacionTipos[0].nombre);
    await uf.locator('input[formcontrolname="codigo"]').fill(codigo);
    await uf.locator('input[formcontrolname="nombre"]').fill('Ubicación ' + codigo);
    const u = await data<UbicacionAlmacen>(await confirm(uf, 'Guardar ubicación', 'Confirmar creación', '/ubicaciones-almacen', 'POST', '/ubicaciones-almacen'));
    expect(ubicacionWrites).toEqual(['POST']);
    expect(await data<UbicacionAlmacen>(await api.get('/ubicaciones-almacen/' + u.id))).toMatchObject({
      id: u.id, almacenId: creado.id, codigo, nombre: 'Ubicación ' + codigo, tipo: ubicacionTipos[0].codigo
    });

    await page.goto('/ubicaciones-almacen/' + u.id + '/editar');
    await expect(uf.locator('mat-select[formcontrolname="almacenId"]')).toHaveAttribute('aria-disabled', 'true');
    await expect(uf.locator('input[formcontrolname="codigo"]')).toHaveValue(codigo);
    await uf.locator('input[formcontrolname="nombre"]').fill('Ubicación editada ' + codigo);
    await data<UbicacionAlmacen>(await confirm(uf, 'Guardar ubicación', 'Confirmar actualización', '/ubicaciones-almacen/' + u.id, 'PUT', '/ubicaciones-almacen'));
    expect(ubicacionWrites).toEqual(['POST', 'PUT']);
    const final = await data<UbicacionAlmacen>(await api.get('/ubicaciones-almacen/' + u.id));
    expect(final).toMatchObject({ id: u.id, almacenId: creado.id, codigo, nombre: 'Ubicación editada ' + codigo, tipo: ubicacionTipos[0].codigo });
    expect(final.ubicacionPadreId ?? null).toBeNull();
    for (const route of ['/almacenes', '/ubicaciones-almacen']) {
      let invalidReads = 0;
      const observe = (request: import('@playwright/test').Request) => {
        const url = new URL(request.url());
        if (localApi(url) && url.pathname === route + '/2147483648' && request.method() === 'GET') invalidReads++;
      };
      page.on('request', observe);
      try {
        await page.goto(route + '/2147483648/editar');
        await expect(page.getByRole('alert').filter({ hasText: 'El identificador del registro no es válido.' })).toBeVisible();
        expect(invalidReads).toBe(0);
      } finally { page.off('request', observe); }
    }
    expect(almacenWrites).toEqual(['POST', 'PUT']);
    expect(ubicacionWrites).toEqual(['POST', 'PUT']);
    console.log('QA_LOTE12_TOPOLOGIA_PERSISTIDA=PASS');
  } finally { await api.dispose(); }
});
