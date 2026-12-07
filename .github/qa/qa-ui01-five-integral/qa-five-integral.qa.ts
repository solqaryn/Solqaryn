import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Browser, Page, Locator } from '@playwright/test';
import { fiveQaUser, profiles } from './qa-five-integral-setup';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const API = 'http://127.0.0.1:5005';
const UI_API = 'http://localhost:5005';
const FRONT = 'http://127.0.0.1:4200';
if (process.env.CI !== 'true' || process.env.GITHUB_REPOSITORY !== 'solqaryn/Solqaryn' ||
    process.env.GITHUB_REF !== 'refs/heads/qa' || process.env.GITHUB_RUN_ATTEMPT !== '1' ||
    process.env.PHASE7_API_URL !== API || process.env.PLAYWRIGHT_TEST_BASE_URL !== FRONT ||
    process.env.E2E_TENANT_ID !== '1' ||
    !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection || '')) {
  throw Error('QA-UI-01 FIVE INTEGRAL requires isolated QA runner, never LIVE');
}

function password() {
  if (!process.env.PHASE7_ADMIN_PASSWORD) throw Error('Disposable QA password missing');
  return process.env.PHASE7_ADMIN_PASSWORD;
}
function tag() { return 'QAFINAL' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 7).toUpperCase(); }
type Envelope<T> = { success: boolean; data: T; message?: string };
type Method = { id: number; codigo: string; nombre: string; tipo: string; activo: boolean;
  requiereReferencia: boolean; requiereBanco: boolean; permiteCambio: boolean; orden: number; metadata: string | null };
async function data<T>(response: APIResponse, stage: string): Promise<T> {
  expect(response.ok(), stage + ' HTTP ' + response.status()).toBe(true);
  const body = await response.json() as Envelope<T>;
  expect(body.success, stage + ': explicit success').toBe(true);
  expect(body.data, stage + ': data').not.toBeNull();
  return body.data;
}
async function loginToken(user: string): Promise<string> {
  const client = await apiRequest.newContext({ baseURL: API });
  try {
    const response = await data<{ token: string }>(await client.post('/auth/login', {
      data: { nombreUsuario: user, password: password() }, maxRedirects: 0
    }), 'API login');
    expect(response.token).toBeTruthy();
    return response.token;
  } finally { await client.dispose(); }
}
async function client(token: string, empresaId: number) {
  const ctx = await apiRequest.newContext({ baseURL: API, extraHTTPHeaders: {
    Authorization: 'Bearer ' + token, 'X-Empresa-Id': String(empresaId)
  }});
  const identity = await data<{ empresaId: number }>(await ctx.get('/tenant-context/' + empresaId, { maxRedirects: 0 }), 'verified tenant');
  expect(identity.empresaId).toBe(empresaId);
  return ctx;
}
async function uiLogin(page: Page, user = process.env.PHASE7_ADMIN_USERNAME!) {
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => u.origin === FRONT && ['/dashboard', '/perfil'].includes(u.pathname), { timeout: 30000 });
}
function methodPayload(name: string, code: string, order = 500) {
  return { codigo: code, nombre: name, tipo: 'Otro', activo: true,
    requiereReferencia: false, requiereBanco: false, permiteCambio: false, orden: order, metadata: null };
}
function row(page: Page, name: string): Locator {
  return page.getByRole('row').filter({ hasText: name });
}
async function alertConfirm(page: Page, button: string) {
  const alert = page.locator('app-alert-dialog');
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: button, exact: true }).click();
}
function isApi(r: { url(): string; request(): { method(): string } }, path: string, method: string) {
  const url = new URL(r.url());
  return url.origin === UI_API && url.pathname === path && r.request().method() === method;
}
async function observed<T>(page: Page, path: string, method: string, op: () => Promise<T>): Promise<{ response: APIResponse | import('@playwright/test').Response; result: T }> {
  const pending = page.waitForResponse(r => isApi(r, path, method), { timeout: 30000 });
  const result = await op();
  const response = await pending;
  expect(response.ok(), path + ' response ' + response.status()).toBe(true);
  expect((await response.json() as Envelope<unknown>).success).toBe(true);
  return { response, result };
}
async function hasMethod(ctx: APIRequestContext, id: number, active?: boolean) {
  const item = await data<Method>(await ctx.get('/metodos-pago/' + id, { maxRedirects: 0 }), 'method persisted');
  if (active !== undefined) expect(item.activo).toBe(active);
  return item;
}

test('QA5-FINAL /productos filtros Marca Modelo Color Talla con variante propia y aislamiento', async ({ page }) => {
  test.setTimeout(210000);
  const token = await loginToken(process.env.PHASE7_ADMIN_USERNAME!);
  const a = await client(token, 1), b = await client(token, 2);
  try {
    const key = tag();
    const brand = await data<{ id: number; nombre: string }>(await a.post('/marcas', { data: { nombre: key + 'MARCA', orden: 1 }, maxRedirects: 0 }), 'marca');
    const model = await data<{ id: number; nombre: string }>(await a.post('/modelos', { data: { nombre: key + 'MODELO', orden: 1, catalogoPadreId: brand.id }, maxRedirects: 0 }), 'modelo');
    const color = await data<{ id: number; nombre: string }>(await a.post('/colores', { data: { nombre: key + 'COLOR', codigoVisual: '#355C7D', orden: 1 }, maxRedirects: 0 }), 'color');
    const size = await data<{ id: number; nombre: string }>(await a.post('/tallas', { data: { nombre: key + 'TALLA', orden: 1 }, maxRedirects: 0 }), 'talla');
    const otherBrand = await data<{ id: number; nombre: string }>(await b.post('/marcas', { data: { nombre: key + 'AJENA', orden: 1 }, maxRedirects: 0 }), 'marca ajena');

    const manifest = JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST || '{}') as RouteFixtureManifest;
    const fixture = manifest['/almacenes/1/editar'];
    const warehouse = fixture && 'url' in fixture ? Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]) : NaN;
    expect(Number.isSafeInteger(warehouse) && warehouse > 0, 'warehouse disposable fixture').toBe(true);
    const productName = key + 'PRODUCTO';
    const sku = key + 'SKU';
    const multipart: Record<string, string> = {
      Nombre: productName, TipoInventario: '1', Descripcion: 'QA catálogo transversal',
      AlmacenInicialId: String(warehouse), Cantidad: '3', Costo: '100', Precio: '150', UmbralStockBajo: '1'
    };
    for (const [field, val] of Object.entries({
      MarcaId: brand.id, ModeloId: model.id, ColorId: color.id, TallaId: size.id,
      Sku: sku, Cantidad: 3, Costo: 100, Precio: 150, UmbralStockBajo: 1, Activo: true
    })) multipart['Variantes[0].' + field] = String(val);
    const product = await data<{ id: number }>(await a.post('/productos', { multipart, maxRedirects: 0 }), 'product fixture');
    const variants = await data<{ id: number; marcaId: number; modeloId: number; colorId: number; tallaId: number }[]>(
      await a.get('/productos/' + product.id + '/variantes', { maxRedirects: 0 }), 'variant identity');
    expect(variants).toHaveLength(1);
    expect(variants[0]).toMatchObject({ marcaId: brand.id, modeloId: model.id, colorId: color.id, tallaId: size.id });

    await uiLogin(page);
    await page.goto('/productos');
    await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible();
    const field = (label: string) => page.locator('mat-form-field')
      .filter({ has: page.locator('mat-label').filter({ hasText: new RegExp('^' + label + '$') }) })
      .locator('mat-select');
    const choose = async (label: string, value: string) => {
      await field(label).click();
      await page.getByRole('option', { name: value, exact: true }).click();
    };
    await choose('Marca', brand.nombre);
    await field('Modelo').click();
    await expect(page.getByRole('option', { name: model.nombre, exact: true })).toBeVisible();
    await expect(page.getByRole('option', { name: otherBrand.nombre, exact: true })).toHaveCount(0);
    await page.getByRole('option', { name: model.nombre, exact: true }).click();
    await choose('Color', color.nombre);
    await choose('Talla o tamaño', size.nombre);
    const table = page.getByRole('region', { name: 'Tabla de productos' });
    const productRow = table.getByRole('row').filter({ hasText: productName });
    await expect(productRow).toBeVisible();
    await expect(productRow).toContainText(brand.nombre);
    await expect(productRow).toContainText(model.nombre);
    await expect(productRow).toContainText(color.nombre);
    await expect(productRow).toContainText(size.nombre);
    for (const width of [320, 412, 768, 1920]) {
      await page.setViewportSize({ width, height: width < 768 ? 900 : 1080 });
      await expect(productRow).toBeAttached();
      await expect(field('Marca')).toBeVisible();
      await expect(field('Modelo')).toBeVisible();
    }
    const foreign = await data<{ items: { id: number }[] }>(await b.get('/productos', { params: { marcaId: brand.id, modeloId: model.id, colorId: color.id, tallaId: size.id }, maxRedirects: 0 }), 'foreign products');
    expect(foreign.items.some(p => p.id === product.id)).toBe(false);
    console.log('QA5_FINAL_CATALOG_CONSUMERS=PASS product-list filters=4 own_variant=1 tenant_isolated=YES');
  } finally { await a.dispose(); await b.dispose(); }
});

test('QA5-FINAL /metodos-pago operaciones reales de UI, recuperación y persistencia', async ({ page }) => {
  test.setTimeout(240000);
  const token = await loginToken(process.env.PHASE7_ADMIN_USERNAME!);
  const a = await client(token, 1), b = await client(token, 2);
  try {
    const key = tag();
    const p = methodPayload('Pago ' + key + ' A', key + 'A', 1001);
    const q = methodPayload('Pago ' + key + ' B', key + 'B', 1002);
    const first = await data<Method>(await a.post('/metodos-pago', { data: p, maxRedirects: 0 }), 'seed method A');
    const second = await data<Method>(await a.post('/metodos-pago', { data: q, maxRedirects: 0 }), 'seed method B');
    const foreign = await data<Method[]>(await b.get('/metodos-pago', { maxRedirects: 0 }), 'foreign method list');
    expect(foreign.some(m => m.id === first.id || m.id === second.id)).toBe(false);
    await uiLogin(page);
    await page.goto('/metodos-pago');
    const filter = page.getByRole('textbox', { name: 'Buscar por nombre o código' });
    await filter.fill(key);
    await expect(row(page, p.nombre)).toBeVisible();
    await expect(row(page, q.nombre)).toBeVisible();

    // Real edit through the dialog and server readback, code immutable.
    await row(page, p.nombre).getByRole('button', { name: 'Editar método' }).click();
    const editor = page.getByRole('dialog').filter({ has: page.locator('input[formcontrolname="codigo"]') });
    await expect(editor.locator('input[formcontrolname="codigo"]')).toBeDisabled();
    const renamed = 'Pago ' + key + ' EDITADO';
    await editor.locator('input[formcontrolname="nombre"]').fill(renamed);
    await editor.locator('textarea[formcontrolname="metadata"]').fill('{"qa":"lote-final"}');
    const updated = observed(page, '/metodos-pago/' + first.id, 'PUT', async () => {
      await editor.getByRole('button', { name: 'Guardar', exact: true }).click();
      await alertConfirm(page, 'Guardar');
    });
    await updated;
    await expect(row(page, renamed)).toBeVisible();
    const actualizado = await hasMethod(a, first.id);
    expect(actualizado).toMatchObject({ nombre: renamed, codigo: p.codigo });
    expect(JSON.parse(actualizado.metadata ?? 'null')).toEqual({ qa: 'lote-final' });

    // Changing status must use the real PATCH and survive reload.
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    const off = observed(page, '/metodos-pago/' + first.id + '/desactivar', 'PATCH', async () => {
      await row(page, renamed).getByRole('switch', { name: 'Desactivar ' + renamed, exact: true }).click();
      await alertConfirm(page, 'Desactivar');
    });
    await off;
    await expect.poll(async () => (await hasMethod(a, first.id)).activo).toBe(false);
    const on = observed(page, '/metodos-pago/' + first.id + '/activar', 'PATCH', async () => {
      await row(page, renamed).getByRole('switch', { name: 'Activar ' + renamed, exact: true }).click();
      await alertConfirm(page, 'Activar');
    });
    await on;
    await expect.poll(async () => (await hasMethod(a, first.id)).activo).toBe(true);

    // Real reorder, without filters, then read both persisted order values.
    await expect(row(page, q.nombre)).toBeVisible();
    const before = await data<Method[]>(await a.get('/metodos-pago', { maxRedirects: 0 }), 'read order before');
    expect(before.some(x => x.id === first.id) && before.some(x => x.id === second.id)).toBe(true);
    await observed(page, '/metodos-pago/orden', 'PUT', async () => {
      await row(page, q.nombre).getByRole('button', { name: 'Subir método' }).click();
      await alertConfirm(page, 'Mover');
    });
    const after = await data<Method[]>(await a.get('/metodos-pago', { maxRedirects: 0 }), 'read order after');
    expect(after.find(x => x.id === second.id)!.orden).toBeLessThan(after.find(x => x.id === first.id)!.orden);

    // UI deletion is soft delete; the other method remains available.
    await observed(page, '/metodos-pago/' + second.id, 'DELETE', async () => {
      await row(page, q.nombre).getByRole('button', { name: 'Eliminar método' }).click();
      await alertConfirm(page, 'Eliminar');
    });
    expect((await a.get('/metodos-pago/' + second.id, { maxRedirects: 0 })).status()).toBe(404);
    await expect(row(page, q.nombre)).toHaveCount(0);
    expect((await hasMethod(a, first.id)).id).toBe(first.id);
    console.log('QA5_FINAL_METODOS_UI=PASS PUT PATCH_BOTH ORDER DELETE metadata tenant=AB');
  } finally { await a.dispose(); await b.dispose(); }
});

test('QA5-FINAL /metodos-pago permisos granulares con perfiles e HTTP reales', async ({ browser }) => {
  test.setTimeout(300000);
  const admin = await client(await loginToken(process.env.PHASE7_ADMIN_USERNAME!), 1);
  const tokens: APIRequestContext[] = [];
  try {
    const key = tag();
    const active = await data<Method>(await admin.post('/metodos-pago', { data: methodPayload('QA RBAC ' + key + ' ACTIVO', key + 'R', 90), maxRedirects: 0 }), 'RBAC active');
    const inactive = await data<Method>(await admin.post('/metodos-pago', { data: { ...methodPayload('QA RBAC ' + key + ' INACTIVO', key + 'S', 91), activo: false }, maxRedirects: 0 }), 'RBAC inactive');
    const operations = [
      { key: 'Crear', method: 'POST', path: '/metodos-pago', body: methodPayload('QA RBAC DENEGADO ' + key, key + 'X', 94) },
      { key: 'Editar', method: 'PUT', path: '/metodos-pago/' + active.id, body: methodPayload(active.nombre, active.codigo, 90) },
      { key: 'Editar', method: 'PUT', path: '/metodos-pago/orden', body: [{ id: active.id, orden: 90 }, { id: inactive.id, orden: 91 }] },
      { key: 'Activar', method: 'PATCH', path: '/metodos-pago/' + inactive.id + '/activar', body: {} },
      { key: 'Desactivar', method: 'PATCH', path: '/metodos-pago/' + active.id + '/desactivar', body: {} },
      { key: 'EliminarLogico', method: 'DELETE', path: '/metodos-pago/' + active.id, body: undefined }
    ] as const;
    for (const profile of Object.keys(profiles) as Array<keyof typeof profiles>) {
      const username = fiveQaUser(profile);
      const ctx = await client(await loginToken(username), 1);
      tokens.push(ctx);
      const effective = await data<{ permisos: string[]; esAdministrador: boolean }>(
        await ctx.get('/permisos/mis-permisos/empresa/1', { maxRedirects: 0 }), 'RBAC effective grants ' + profile);
      expect(effective.esAdministrador).toBe(false);
      expect([...new Set(effective.permisos)].sort()).toEqual([...profiles[profile]].sort());
      const permits = new Set<string>(profiles[profile]);
      if (!permits.has('MetodosPago:Ver')) {
        expect((await ctx.get('/metodos-pago', { maxRedirects: 0 })).status()).toBe(403);
      } else {
        expect((await ctx.get('/metodos-pago', { maxRedirects: 0 })).status()).toBe(200);
      }
      for (const op of operations) {
        if (permits.has('MetodosPago:' + op.key)) continue;
        const options = { data: op.body, maxRedirects: 0 };
        const response = op.method === 'POST' ? await ctx.post(op.path, options) :
          op.method === 'PUT' ? await ctx.put(op.path, options) :
          op.method === 'PATCH' ? await ctx.patch(op.path, options) : await ctx.delete(op.path, { maxRedirects: 0 });
        expect(response.status(), profile + ' denies ' + op.method + ' ' + op.path).toBe(403);
      }
      const isolated = await browser.newContext({ baseURL: FRONT, viewport: { width: 412, height: 900 } });
      try {
        const page = await isolated.newPage();
        const browserPermissions = page.waitForResponse(r => {
          const url = new URL(r.url());
          return url.origin === UI_API && url.pathname === '/permisos/mis-permisos/empresa/1' &&
            r.request().method() === 'GET';
        }, { timeout: 30000 });
        await uiLogin(page, username);
        const browserGrants = await browserPermissions;
        const browserBody = await browserGrants.json() as Envelope<{ esAdministrador: boolean; permisos: string[] }>;
        expect(browserBody.success, 'browser effective permissions').toBe(true);
        expect(browserBody.data.esAdministrador, profile + ' must not inherit admin').toBe(false);
        expect([...new Set(browserBody.data.permisos)].sort()).toEqual([...profiles[profile]].sort());
        const restrictedRequests: string[] = [];
        if (profile === 'sinacceso') page.on('request', req => {
          const u = new URL(req.url());
          if (u.origin === UI_API && u.pathname.startsWith('/metodos-pago')) {
            restrictedRequests.push(req.method() + ' ' + u.pathname);
          }
        });
        await page.goto('/metodos-pago');
        if (profile === 'sinacceso') {
          await page.waitForURL(u => u.origin === FRONT && u.pathname === '/dashboard', { timeout: 30000 });
          await expect(page.locator('app-metodos-pago')).toHaveCount(0);
          await expect(page.getByRole('heading', { name: 'Métodos de pago', exact: true })).toHaveCount(0);
          expect(restrictedRequests, 'no business requests without MetodosPago:Ver').toEqual([]);
          continue;
        }
        await expect(page.getByRole('heading', { name: 'Métodos de pago', exact: true })).toBeVisible();
        await expect(row(page, active.nombre)).toBeVisible();
        const create = permits.has('MetodosPago:Crear');
        const edit = permits.has('MetodosPago:Editar');
        const activate = permits.has('MetodosPago:Activar');
        const deactivate = permits.has('MetodosPago:Desactivar');
        const remove = permits.has('MetodosPago:EliminarLogico');
        await expect(page.getByRole('button', { name: 'Nuevo método' })).toHaveCount(create ? 1 : 0);
        await expect(row(page, active.nombre).getByRole('button', { name: 'Editar método' })).toHaveCount(edit ? 1 : 0);
        await expect(row(page, active.nombre).getByRole('button', { name: 'Eliminar método' })).toHaveCount(remove ? 1 : 0);
        const inactiveToggle = row(page, inactive.nombre).getByRole('switch', { name: 'Activar ' + inactive.nombre, exact: true });
        console.log('QA5_RBAC_PROFILE=' + profile +
          ' activeSwitches=' + await row(page, active.nombre).getByRole('switch').count() +
          ' inactiveSwitches=' + await inactiveToggle.count() +
          ' permissions=' + JSON.stringify(browserBody.data.permisos));
        await expect(row(page, active.nombre).getByRole('switch', { name: 'Desactivar ' + active.nombre, exact: true })).toHaveCount(deactivate ? 1 : 0);
        await expect(inactiveToggle).toHaveCount(activate ? 1 : 0);
        await expect(row(page, active.nombre).getByRole('button', { name: 'Subir método' })).toHaveCount(edit ? 1 : 0);

        // Positive permission is not just a visible button: require persisted action.
        if (profile === 'crear') {
          const name = 'QA AUTORIZADO ' + key;
          const code = key + 'C';
          await page.getByRole('button', { name: 'Nuevo método' }).click();
          const dialog = page.getByRole('dialog').filter({ has: page.locator('input[formcontrolname="codigo"]') });
          await dialog.locator('input[formcontrolname="codigo"]').fill(code);
          await dialog.locator('input[formcontrolname="nombre"]').fill(name);
          await observed(page, '/metodos-pago', 'POST', async () => {
            await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
            await alertConfirm(page, 'Guardar');
          });
          const list = await data<Method[]>(await admin.get('/metodos-pago', { maxRedirects: 0 }), 'allowed create');
          expect(list.find(x => x.codigo === code)?.nombre).toBe(name);
        } else if (profile === 'editar') {
          await row(page, active.nombre).getByRole('button', { name: 'Editar método' }).click();
          const dialog = page.getByRole('dialog').filter({ has: page.locator('input[formcontrolname="codigo"]') });
          const newName = active.nombre + ' EDITADO';
          await dialog.locator('input[formcontrolname="nombre"]').fill(newName);
          await observed(page, '/metodos-pago/' + active.id, 'PUT', async () => {
            await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
            await alertConfirm(page, 'Guardar');
          });
          expect((await hasMethod(admin, active.id)).nombre).toBe(newName);
          active.nombre = newName;
        } else if (profile === 'activar') {
          await observed(page, '/metodos-pago/' + inactive.id + '/activar', 'PATCH', async () => {
            await row(page, inactive.nombre).getByRole('switch', { name: 'Activar ' + inactive.nombre, exact: true }).click();
            await alertConfirm(page, 'Activar');
          });
          await hasMethod(admin, inactive.id, true);
        } else if (profile === 'desactivar') {
          await observed(page, '/metodos-pago/' + active.id + '/desactivar', 'PATCH', async () => {
            await row(page, active.nombre).getByRole('switch', { name: 'Desactivar ' + active.nombre, exact: true }).click();
            await alertConfirm(page, 'Desactivar');
          });
          await hasMethod(admin, active.id, false);
        } else if (profile === 'eliminar') {
          const deleted = await data<Method>(await admin.post('/metodos-pago', {
            data: methodPayload('QA ELIMINABLE ' + key, key + 'D', 92), maxRedirects: 0
          }), 'delete fixture');
          await page.reload();
          await expect(page.getByRole('heading', { name: 'Métodos de pago', exact: true })).toBeVisible();
          await expect(row(page, deleted.nombre)).toBeVisible();
          await observed(page, '/metodos-pago/' + deleted.id, 'DELETE', async () => {
            await row(page, deleted.nombre).getByRole('button', { name: 'Eliminar método' }).click();
            await alertConfirm(page, 'Eliminar');
          });
          expect((await admin.get('/metodos-pago/' + deleted.id, { maxRedirects: 0 })).status()).toBe(404);
        }
      } finally { await isolated.close(); }
    }
    expect((await hasMethod(admin, active.id)).activo).toBe(false);
    expect((await hasMethod(admin, inactive.id)).activo).toBe(true);
    console.log('QA5_FINAL_METODOS_RBAC=PASS profiles=7 denied_operations=ALL authorized_UI=5 tenant=1');
  } finally { await Promise.all(tokens.map(x => x.dispose())); await admin.dispose(); }
});
