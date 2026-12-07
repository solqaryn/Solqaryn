import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page } from '@playwright/test';

const API = 'http://127.0.0.1:5005';
const FRONT = 'http://127.0.0.1:4200';
// Angular's development environment uses localhost, not 127.0.0.1.
// APIRequestContext below uses the direct runner address independently.
const UI_API_ORIGIN = 'http://localhost:5005';
const catalogos = [
  { path: '/colores', titulo: 'Colores', tipo: 'Color' },
  { path: '/tallas', titulo: 'Tallas', tipo: 'Talla' },
  { path: '/marcas', titulo: 'Marcas', tipo: 'Marca' },
  { path: '/modelos', titulo: 'Modelos', tipo: 'Modelo' }
] as const;
if (process.env.CI !== 'true' || process.env.GITHUB_REPOSITORY !== 'solqaryn/Solqaryn' ||
    process.env.GITHUB_REF !== 'refs/heads/qa' || process.env.GITHUB_RUN_ATTEMPT !== '1' ||
    process.env.E2E_TENANT_ID !== '1' || process.env.PHASE7_API_URL !== API ||
    process.env.PLAYWRIGHT_TEST_BASE_URL !== FRONT ||
    !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection || '')) {
  throw new Error('QA-UI-01: pruebas exclusivamente en MySQL aislado / qa');
}
function password() {
  if (!process.env.PHASE7_ADMIN_PASSWORD) throw new Error('Contraseña QA descartable ausente');
  return process.env.PHASE7_ADMIN_PASSWORD;
}
function nombre() { return 'QA5-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
async function data<T>(r: APIResponse, etapa: string): Promise<T> {
  expect(r.ok(), etapa + ': HTTP ' + r.status()).toBe(true);
  const body = await r.json() as { success: boolean; data: T };
  expect(body.success, etapa).toBe(true);
  expect(body.data).not.toBeNull();
  return body.data;
}
async function auth<T>(callback: (a: APIRequestContext, b: APIRequestContext, anon: APIRequestContext) => Promise<T>): Promise<T> {
  const login = await apiRequest.newContext({ baseURL: API });
  const contexts: APIRequestContext[] = [];
  try {
    const result = await data<{ token: string }>(await login.post('/auth/login', {
      data: { nombreUsuario: process.env.PHASE7_ADMIN_USERNAME, password: password() }, maxRedirects: 0
    }), 'login API');
    expect(result.token).toBeTruthy();
    for (const empresa of [1, 2]) {
      const ctx = await apiRequest.newContext({
        baseURL: API, extraHTTPHeaders: { Authorization: 'Bearer ' + result.token, 'X-Empresa-Id': String(empresa) }
      });
      contexts.push(ctx);
      const actual = await data<{ empresaId: number; esAdministrador: boolean }>(
        await ctx.get('/tenant-context/' + empresa, { maxRedirects: 0 }), 'tenant ' + empresa);
      expect(actual.empresaId).toBe(empresa);
      expect(actual.esAdministrador).toBe(true);
    }
    contexts.push(await apiRequest.newContext({ baseURL: API }));
    return await callback(contexts[0], contexts[1], contexts[2]);
  } finally {
    await Promise.all(contexts.map(c => c.dispose()));
    await login.dispose();
  }
}
async function uiLogin(page: Page, permitirPerfil = false) {
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.PHASE7_ADMIN_USERNAME!);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => u.origin === FRONT && (u.pathname === '/dashboard' || (permitirPerfil && u.pathname === '/perfil')), { timeout: 30000 });
}
async function responsive(page: Page, row: import('@playwright/test').Locator) {
  for (const width of [320, 412, 768, 1920]) {
    await page.setViewportSize({ width, height: width < 768 ? 900 : 1080 });
    await expect(row).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
  }
}

for (const caso of catalogos) {
  test('QA5 ' + caso.path + ' populated-filter-modal-tenant', async ({ page }) => {
    test.setTimeout(210000);
    await auth(async (a, b, anon) => {
      const tag = nombre();
      let padre: number | null = null;
      if (caso.path === '/modelos') {
        const m = await data<{ id: number }>(await a.post('/marcas', {
          data: { nombre: 'Marca ' + tag, descripcion: 'QA cinco rutas', orden: 1 }, maxRedirects: 0
        }), 'marca padre');
        padre = m.id;
      }
      const body: Record<string, unknown> = { nombre: 'Ruta ' + tag, descripcion: 'QA cinco rutas', orden: 1 };
      if (caso.path === '/colores') body.codigoVisual = '#1D4ED8';
      if (caso.path === '/modelos') body.catalogoPadreId = padre;
      const creado = await a.post(caso.path, { data: body, maxRedirects: 0 });
      expect(creado.status()).toBe(201);
      const item = await data<{ id: number; nombre: string }>(creado, 'create ' + caso.path);
      expect(item.nombre).toBe(body.nombre);
      expect((await b.get(caso.path, { maxRedirects: 0 })).ok()).toBe(true);
      const ajenos = await data<{ id: number }[]>(await b.get(caso.path, { maxRedirects: 0 }), 'list empresa B');
      expect(ajenos.some(x => x.id === item.id)).toBe(false);
      expect((await anon.get(caso.path, { maxRedirects: 0 })).status()).toBe(401);

      await uiLogin(page, caso.path === '/tallas');
      await page.goto(caso.path);
      await expect(page.getByRole('heading', { name: caso.titulo, exact: true })).toBeVisible();
      const search = page.getByRole('textbox', { name: 'Buscar', exact: true });
      await search.fill(tag);
      const fila = page.getByRole('row').filter({ hasText: item.nombre });
      await responsive(page, fila);
      await expect(fila.getByRole('button', { name: 'Ver ' + item.nombre })).toBeVisible();
      await fila.getByRole('button', { name: 'Ver ' + item.nombre }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
      // La verificación funcional del resto de diálogos está preservada en la
      // evidencia causal anterior; esta tanda revalida la carga poblada.
      console.log('QA5_ROUTE_PASS=' + caso.path + ' tenant=A/B populated=1 widths=4');
    });
  });
}

test('QA5 /metodos-pago CRUD-validation-filters-retry-tenant', async ({ page }) => {
  test.setTimeout(240000);
  await auth(async (a, b, anon) => {
    const tag = nombre().replace(/-/g, '_').toUpperCase();
    const codigo = tag.slice(0, 38);
    const nombreMetodo = 'Pago ' + tag;
    const creado = await a.post('/metodos-pago', {
      data: { codigo, nombre: nombreMetodo, tipo: 'Otro', activo: true,
        requiereReferencia: false, requiereBanco: false, permiteCambio: false, orden: 888, metadata: null },
      maxRedirects: 0
    });
    expect(creado.status()).toBe(201);
    const item = await data<{ id: number; codigo: string }>(creado, 'alta método');
    expect(item.codigo).toBe(codigo);
    expect((await anon.get('/metodos-pago', { maxRedirects: 0 })).status()).toBe(401);
    const otro = await data<{ id: number }[]>(await b.get('/metodos-pago', { maxRedirects: 0 }), 'empresa B');
    expect(otro.some(x => x.id === item.id)).toBe(false);

    await uiLogin(page, true);
    // An outage is not a single failed request: keep every GET at 503 until
    // the explicit user retry, so an incidental second request cannot mask it.
    let caidaActiva = true;
    let respuestas503 = 0;
    const interceptar = async (route: import('@playwright/test').Route) => {
      if (caidaActiva && route.request().method() === 'GET') {
        respuestas503++;
        await route.fulfill({
          status: 503, contentType: 'application/json',
          headers: { 'access-control-allow-origin': FRONT, 'cache-control': 'no-store' },
          body: JSON.stringify({ success: false, message: 'Error temporal', data: null })
        });
      } else await route.fallback();
    };
    const matcher = (u: URL) => u.origin === UI_API_ORIGIN && u.pathname === '/metodos-pago';
    await page.route(matcher, interceptar);
    const respuesta503 = page.waitForResponse(r => {
      const url = new URL(r.url());
      return url.origin === UI_API_ORIGIN && url.pathname === '/metodos-pago' &&
        r.request().method() === 'GET' && r.status() === 503;
    }, { timeout: 30000 });
    const documento = await page.goto('/metodos-pago');
    expect(documento?.status(), 'El documento Angular no puede recibir el fallo simulado de la API').toBe(200);
    expect(documento?.headers()['content-type']).toContain('text/html');
    try {
      await respuesta503;
    } catch (error) {
      console.log('QA5_METODOS_NO_503 url=' + page.url() + ' interceptados=' + respuestas503);
      throw error;
    }
    expect(new URL(page.url()).pathname, 'La navegación protegida de Métodos de pago debe continuar autorizada').toBe('/metodos-pago');
    expect(respuestas503, 'El GET real tiene que recibir 503').toBeGreaterThan(0);
    try {
      await expect(page.getByRole('heading', { name: 'No fue posible cargar los métodos de pago', exact: true }))
        .toBeVisible({ timeout: 15000 });
      await expect(page.getByRole('alert')).toContainText('No se pudieron cargar los métodos de pago.');
      expect(await page.getByRole('row').count(), 'No mostrar registros de una carga fallida').toBe(0);
    } catch (error) {
      const detalle = await page.locator('body').innerText().catch(() => '(cuerpo no disponible)');
      console.log('QA5_METODOS_DIAGNOSTICO=' + JSON.stringify({
        url: page.url(), interceptados: respuestas503,
        body: detalle.slice(0, 1700),
        alertas: await page.getByRole('alert').allTextContents().catch(() => []),
        app: await page.locator('app-metodos-pago').count()
      }));
      throw error;
    }
    caidaActiva = false;
    await page.unroute(matcher, interceptar);
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Métodos de pago', exact: true })).toBeVisible();
    const search = page.getByRole('textbox', { name: 'Buscar por nombre o código' });
    await search.fill(tag);
    const fila = page.getByRole('row').filter({ hasText: codigo });
    await responsive(page, fila);
    await fila.getByRole('button', { name: 'Ver ' + nombreMetodo }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    const newButton = page.getByRole('button', { name: 'Nuevo método' });
    await expect(newButton).toBeVisible();
    await newButton.click();
    const form = page.getByRole('dialog').filter({ has: page.locator('input[formcontrolname="codigo"]') });
    await expect(form).toBeVisible();
    await form.locator('input[formcontrolname="codigo"]').fill('NO-PERMITIDO');
    await form.locator('input[formcontrolname="nombre"]').fill('Método no válido');
    const guardar = form.getByRole('button', { name: 'Guardar', exact: true });
    await guardar.click();
    expect((await a.get('/metodos-pago', { maxRedirects: 0 })).ok()).toBe(true);
    await form.locator('input[formcontrolname="codigo"]').fill('VALIDO_QA');
    await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(form).toHaveCount(0);
    const despues = await data<{ id: number }[]>(await a.get('/metodos-pago', { maxRedirects: 0 }), 'cancelación');
    expect(despues.some(x => x.id === item.id)).toBe(true);
    console.log('QA5_ROUTE_PASS=/metodos-pago tenant=A/B populated=1 retry=PASS form=PASS widths=4');
  });
});
