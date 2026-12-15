import { mkdir, writeFile } from 'node:fs/promises';
import { installLocalInteractionTiming, readLocalInteractionTiming } from './local-interaction-timing';
import { auditCssTextContrast } from './css-text-contrast';
import { test, expect, APIRequestContext, Page, TestInfo } from '@playwright/test';

const API_URL = process.env['PHASE7_API_URL'] ?? 'http://127.0.0.1:5005';
const ADMIN_USERNAME = process.env['PHASE7_ADMIN_USERNAME'] ?? 'e2e_admin';
const ADMIN_PASSWORD = process.env['PHASE7_ADMIN_PASSWORD'] ?? 'E2E.Admin#2026!';
const EXPECT_SWAGGER_DISABLED = process.env['PHASE8_EXPECT_SWAGGER_DISABLED'] === 'true';

const administrativeRoutes = [
  '/dashboard',
  '/productos',
  '/categorias',
  '/colores',
  '/tallas',
  '/marcas',
  '/modelos',
  '/compras',
  '/proveedores',
  '/ventas',
  '/clientes',
  '/finanzas',
  '/inventario/movimientos',
  '/cargas-masivas',
  '/usuarios',
  '/roles',
  '/permisos',
  '/descuentos',
  '/impuestos',
  '/costos-envio',
  '/auditoria',
  '/configuracion',
  '/perfil'
];

const criticalRoutes = [
  '/dashboard',
  '/productos',
  '/compras',
  '/ventas',
  '/costos-envio',
  '/cargas-masivas',
  '/auditoria',
  '/configuracion'
];

async function login(page: Page): Promise<void> {
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(ADMIN_USERNAME);
  await page.locator('input[formcontrolname="password"]').fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(url => url.pathname !== '/login', { timeout: 20_000 });
}

async function loginApi(request: APIRequestContext): Promise<string> {
  const response = await request.post(`${API_URL}/auth/login`, {
    data: { nombreUsuario: ADMIN_USERNAME, password: ADMIN_PASSWORD }
  });
  expect(response.status(), await response.text()).toBe(200);
  const payload = await response.json();
  return (payload.data ?? payload.Data).token;
}

async function domAudit(page: Page): Promise<{
  overflow: number;
  duplicateIds: string[];
  imagesWithoutAlt: string[];
  unnamedControls: string[];
  h1Count: number;
  mainCount: number;
}> {
  return page.evaluate(() => {
    const visible = (element: Element): boolean => {
      const htmlElement = element as HTMLElement;
      const style = getComputedStyle(htmlElement);
      return style.display !== 'none'
        && style.visibility !== 'hidden'
        && Number(style.opacity) > 0
        && htmlElement.getBoundingClientRect().width > 0
        && htmlElement.getBoundingClientRect().height > 0;
    };

    const ids = Array.from(document.querySelectorAll<HTMLElement>('[id]'))
      .map(element => element.id)
      .filter(Boolean);
    const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

    const imagesWithoutAlt = Array.from(document.querySelectorAll<HTMLImageElement>('img'))
      .filter(visible)
      .filter(image => !image.hasAttribute('alt') || image.alt.trim().length === 0)
      .map(image => image.outerHTML.slice(0, 160));

    const unnamedControls = Array.from(document.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea, button'))
      .filter(visible)
      .filter(control => {
        const ariaLabel = control.getAttribute('aria-label')?.trim();
        if (ariaLabel) return false;

        const labelledBy = control.getAttribute('aria-labelledby')?.trim();
        if (labelledBy) {
          const text = labelledBy
            .split(/\s+/)
            .map(id => document.getElementById(id)?.textContent?.trim() ?? '')
            .join(' ')
            .trim();
          if (text) return false;
        }

        const materialHost = control.closest<HTMLElement>('mat-slide-toggle, mat-checkbox, mat-radio-button');
        if (materialHost?.getAttribute('aria-label')?.trim()) return false;
        const hostLabelledBy = materialHost?.getAttribute('aria-labelledby')?.trim();
        if (hostLabelledBy) {
          const hostText = hostLabelledBy
            .split(/\s+/)
            .map(id => document.getElementById(id)?.textContent?.trim() ?? '')
            .join(' ')
            .trim();
          if (hostText) return false;
        }

        const id = control.id;
        if (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim()) return false;
        if (control.closest('label')?.textContent?.trim()) return false;
        if (control.closest('mat-form-field')?.querySelector('mat-label')?.textContent?.trim()) return false;
        if (control.textContent?.trim()) return false;
        if (control.getAttribute('title')?.trim()) return false;
        return true;
      })
      .map(control => control.outerHTML.slice(0, 200));

    const documentWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body?.scrollWidth ?? 0
    );

    return {
      overflow: documentWidth - document.documentElement.clientWidth,
      duplicateIds,
      imagesWithoutAlt,
      unnamedControls,
      h1Count: document.querySelectorAll('h1').length,
      mainCount: document.querySelectorAll('main#main-content').length
    };
  });
}

async function attachJson(testInfo: TestInfo, name: string, value: unknown): Promise<void> {
  const body = Buffer.from(JSON.stringify(value, null, 2), 'utf8');
  // CI uploads test-results, not the HTML reporter. Preserve route-level ERP
  // measurements there too, without exporting other diagnostic payloads.
  if (name.startsWith('erp-')) {
    await mkdir(testInfo.outputDir, { recursive: true });
    await writeFile(testInfo.outputPath(encodeURIComponent(name) + '.json'), body, { flag: 'wx' });
  }
  await testInfo.attach(name, { body, contentType: 'application/json' });
}

function percentile(values: number[], percentileValue: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((percentileValue / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

test.describe('Fase 8 — validación completa automatizada', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('rutas protegidas, autenticación y cabeceras de seguridad responden correctamente', async ({ request, page }) => {
    await page.goto('/productos');
    await expect(page).toHaveURL(/\/login$/);

    const unauthorized = await request.get(`${API_URL}/productos?page=1&pageSize=1`);
    expect(unauthorized.status()).toBe(401);

    const invalidToken = await request.get(`${API_URL}/productos?page=1&pageSize=1`, {
      headers: { Authorization: 'Bearer token-invalido-fase-8' }
    });
    expect(invalidToken.status()).toBe(401);

    const health = await request.get(`${API_URL}/health`);
    expect(health.status(), await health.text()).toBe(200);
    const headers = health.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['permissions-policy']).toContain('microphone=()');
    expect(headers['permissions-policy']).toContain('geolocation=()');

    if (EXPECT_SWAGGER_DISABLED) {
      const swagger = await request.get(`${API_URL}/swagger/index.html`);
      expect(swagger.status()).toBe(404);
    }
  });

  test('pedidos, preparación y documentos de cliente rechazan navegación sin sesión', async ({ page }) => {
    for (const route of [
      '/pedidos-venta',
      '/pedidos-venta/nuevo',
      '/preparaciones-pedido-venta',
      '/devoluciones-clientes',
      '/devoluciones-clientes/nueva',
      '/notas-credito-cliente',
      '/notas-credito-cliente/nueva'
    ]) {
      await page.goto(route);
      await expect(page, route).toHaveURL(/\/login(?:[?#]|$)/);
    }
  });

  test('todos los módulos principales cargan sin errores, 5xx, desbordamiento ni defectos semánticos básicos', async ({ page }, testInfo) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedRequests: string[] = [];
    const serverErrors: string[] = [];
    const warnings: string[] = [];

    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text());
      if (message.type() === 'warning') warnings.push(message.text());
    });
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('requestfailed', request => {
      const url = request.url();
      if (url.startsWith('http://127.0.0.1:4200') || url.startsWith(API_URL)) {
        failedRequests.push(`${request.method()} ${url}: ${request.failure()?.errorText ?? 'error desconocido'}`);
      }
    });
    page.on('response', response => {
      const url = response.url();
      if ((url.startsWith('http://127.0.0.1:4200') || url.startsWith(API_URL)) && response.status() >= 500) {
        serverErrors.push(`${response.status()} ${response.request().method()} ${url}`);
      }
    });

    await login(page);
    const audits: Record<string, Awaited<ReturnType<typeof domAudit>>> = {};

    for (const route of administrativeRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`${route.replaceAll('/', '\\/')}$`));
      await expect(page.locator('main#main-content')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      const audit = await domAudit(page);
      audits[route] = audit;
      expect(audit.overflow, `Desbordamiento horizontal en ${route}`).toBeLessThanOrEqual(2);
      expect(audit.duplicateIds, `IDs duplicados en ${route}`).toEqual([]);
      expect(audit.imagesWithoutAlt, `Imágenes sin texto alternativo en ${route}`).toEqual([]);
      expect(audit.unnamedControls, `Controles sin nombre accesible en ${route}`).toEqual([]);
      expect(audit.h1Count, `La ruta ${route} debe tener exactamente un h1`).toBe(1);
      expect(audit.mainCount, `La ruta ${route} debe tener un único main principal`).toBe(1);
    }

    await attachJson(testInfo, 'fase8-dom-audit.json', { audits, warnings });
    expect(pageErrors, `Errores JavaScript: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Errores de consola: ${consoleErrors.join(' | ')}`).toEqual([]);
    expect(failedRequests, `Solicitudes locales fallidas: ${failedRequests.join(' | ')}`).toEqual([]);
    expect(serverErrors, `Respuestas 5xx: ${serverErrors.join(' | ')}`).toEqual([]);
  });

  test('las pantallas críticas mantienen estructura en 320x568 y 3840x2160', async ({ page }, testInfo) => {
    await login(page);
    const results: Array<{ route: string; width: number; height: number; overflow: number }> = [];

    for (const viewport of [
      { width: 320, height: 568 },
      { width: 3840, height: 2160 }
    ]) {
      await page.setViewportSize(viewport);
      for (const route of criticalRoutes) {
        await page.goto(route);
        await expect(page.locator('main#main-content')).toBeVisible();
        await expect(page.locator('h1').first()).toBeVisible();
        const audit = await domAudit(page);
        expect(audit.overflow, `${route} desborda a ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(2);
        expect(audit.duplicateIds, `${route} duplica IDs a ${viewport.width}x${viewport.height}`).toEqual([]);
        results.push({ route, ...viewport, overflow: audit.overflow });
      }
    }

    await attachJson(testInfo, 'fase8-responsive-audit.json', results);
  });

  test('el enlace para saltar contenido funciona mediante teclado', async ({ page }) => {
    await login(page);
    await page.goto('/dashboard');
    const main = page.locator('main#main-content');
    const skip = page.getByRole('link', { name: 'Saltar al contenido principal' });

    // AppComponent enfoca main de forma asíncrona tras NavigationEnd. Esperar ese
    // foco productivo antes de crear el sentinel evita una carrera entre callbacks.
    await expect(main).toBeFocused();

    // Desde un origen E2E determinista, Tab debe avanzar al primer control real:
    // el skip-link, sin modificar el comportamiento accesible de producción.
    await page.evaluate(() => {
      document.getElementById('e2e-focus-sentinel')?.remove();
      const sentinel = document.createElement('button');
      sentinel.id = 'e2e-focus-sentinel';
      sentinel.type = 'button';
      sentinel.textContent = 'Inicio de navegación E2E';
      sentinel.style.position = 'fixed';
      sentinel.style.left = '-10000px';
      document.body.insertBefore(sentinel, document.body.firstChild);
      sentinel.focus();
    });
    await expect(page.locator('#e2e-focus-sentinel')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    const rutaAntes = page.url();
    await page.keyboard.press('Enter');
    await expect(main).toBeFocused();
    await expect(page).toHaveURL(rutaAntes);
  });

  test('formularios críticos exponen nombres accesibles y mensajes sin detalles internos', async ({ page, request }) => {
    await login(page);

    for (const route of ['/productos/nuevo', '/compras/nueva', '/ventas/nueva']) {
      await page.goto(route);
      await expect(page.locator('h1').first()).toBeVisible();
      const audit = await domAudit(page);
      expect(audit.duplicateIds, `IDs duplicados en ${route}`).toEqual([]);
      expect(audit.unnamedControls, `Controles sin nombre accesible en ${route}`).toEqual([]);
      expect(audit.overflow, `Desbordamiento en ${route}`).toBeLessThanOrEqual(2);
    }

    const token = await loginApi(request);
    const response = await request.get(`${API_URL}/productos/2147483647`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    expect(response.status()).toBe(404);
    const body = await response.text();
    expect(body).not.toMatch(/MySql|Pomelo|stack| at Solqaryn|System\./i);
  });

  test('API y navegación cumplen presupuestos de rendimiento controlados', async ({ page, request }, testInfo) => {
    const token = await loginApi(request);
    const headers = { Authorization: `Bearer ${token}` };
    const endpoints = [
      `${API_URL}/productos?page=1&pageSize=10`,
      `${API_URL}/ventas?page=1&pageSize=10`,
      `${API_URL}/compras?page=1&pageSize=10`,
      `${API_URL}/dashboard/resumen`
    ];

    const apiSamples: Record<string, number[]> = {};
    for (const endpoint of endpoints) {
      const samples: number[] = [];
      for (let i = 0; i < 3; i += 1) {
        const start = performance.now();
        const response = await request.get(endpoint, { headers });
        const elapsed = performance.now() - start;
        expect(response.status(), `${endpoint}: ${await response.text()}`).toBe(200);
        samples.push(elapsed);
      }
      apiSamples[endpoint] = samples;
      expect(percentile(samples, 95), `p95 de ${endpoint}`).toBeLessThan(1_500);
    }

    await login(page);
    const navigationSamples: Record<string, number> = {};
    for (const route of ['/dashboard', '/productos', '/ventas', '/compras']) {
      const start = performance.now();
      await page.goto(route);
      await expect(page.locator('h1').first()).toBeVisible();
      const elapsed = performance.now() - start;
      navigationSamples[route] = elapsed;
      expect(elapsed, `Navegación ${route}`).toBeLessThan(5_000);
    }

    await attachJson(testInfo, 'fase8-performance.json', { apiSamples, navigationSamples });
  });
});


// Computed paint is not inferred from :focus-visible alone. Compare the same
// real element while focused and after Tab has moved away. No text or IDs.
function readFocusPaint(element: Element | null) {
  if (!(element instanceof HTMLElement)) return null;
  const css = getComputedStyle(element);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  const paints = (color: string) => {
    if (!context || !CSS.supports('color', color)) return false;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = 'transparent';
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data[3] > 0;
  };
  const outline = {
    style: css.outlineStyle, width: css.outlineWidth, color: css.outlineColor,
    offset: css.outlineOffset,
    painted: !['none', 'hidden'].includes(css.outlineStyle) &&
      parseFloat(css.outlineWidth) > 0 && paints(css.outlineColor)
  };
  const borders = ['top', 'right', 'bottom', 'left'].map(side => {
    const style = css.getPropertyValue('border-' + side + '-style');
    const width = css.getPropertyValue('border-' + side + '-width');
    const color = css.getPropertyValue('border-' + side + '-color');
    return { side, style, width, color,
      painted: !['none', 'hidden'].includes(style) && parseFloat(width) > 0 &&
        paints(color) && color !== css.backgroundColor };
  });
  // A changed, nonzero shadow with actual alpha is another supported marker.
  // Unknown CSS color serializations are left unresolved, not assumed visible.
  const shadow = css.boxShadow;
  const colors = shadow.match(/(?:rgba?|hsla?|color|lab|lch|oklab|oklch)\([^)]*\)/g) ?? [];
  const lengths = shadow.replace(/(?:rgba?|hsla?|color|lab|lch|oklab|oklch)\([^)]*\)/g, '')
    .match(/-?(?:\d+\.?\d*|\.\d+)px/g) ?? [];
  const shadowPainted = colors.some(paints) && lengths.some(value => parseFloat(value) !== 0);
  return { outline, borders, shadow, shadowPainted };
}

function changedFocusPaint(
  focused: ReturnType<typeof readFocusPaint>,
  blurred: ReturnType<typeof readFocusPaint>
): string[] {
  if (!focused || !blurred) return [];
  const changes: string[] = [];
  if (focused.outline.painted && JSON.stringify(focused.outline) !== JSON.stringify(blurred.outline)) {
    changes.push('outline');
  }
  if (focused.shadowPainted && focused.shadow !== blurred.shadow) changes.push('shadow');
  if (focused.borders.some((border, i) => border.painted &&
      JSON.stringify(border) !== JSON.stringify(blurred.borders[i]))) changes.push('border');
  return changes;
}

// Native date inputs expose multiple keyboard stops inside one DOM element
// (month/day/year and, in Chromium, the picker button). A bounded traversal
// still requires leaving that element; other controls retain the single-Tab oracle.
async function advanceFromControl(page: Page, moved: () => Promise<boolean>, nativeDate: boolean) {
  const maxTabs = nativeDate ? 6 : 1;
  for (let tabPresses = 1; tabPresses <= maxTabs; tabPresses++) {
    await page.keyboard.press('Tab');
    if (await moved()) return { advanced: true, tabPresses };
  }
  return { advanced: false, tabPresses: maxTabs };
}

// C15-04.M05.04: positive ERP acceptance with the existing authenticated
// acceptance fixture. Independent of the platform-only UX matrix.
test.describe('C15 - teclado real en rutas ERP habilitadas', () => {
  const routes = [...administrativeRoutes, '/productos/nuevo', '/categorias/nueva',
    '/compras/nueva', '/proveedores/nuevo', '/ventas/nueva', '/clientes/nuevo',
    '/roles/nuevo', '/descuentos/nuevo', '/impuestos/nuevo',
    '/metodos-pago', '/ordenes-compra', '/cuentas-bancarias'];

  test('compras: identificador inválido no abre formulario ni consulta detalle', async ({ page }) => {
    await login(page);
    const detailRequests: string[] = [];
    page.on('request', req => {
      if (['xhr', 'fetch'].includes(req.resourceType()) &&
          /\/compras\/(?:0|no-valido|9007199254740992)$/.test(new URL(req.url()).pathname)) {
        detailRequests.push(req.url());
      }
    });
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      for (const id of ['0', 'no-valido', '9007199254740992']) {
        await page.goto('/compras/' + id + '/editar');
        await expect(page.getByRole('heading', { name: 'Editar compra (Borrador)' })).toBeVisible();
        await expect(page.getByRole('alert').filter({ hasText: 'El identificador de la compra no es válido.' })).toBeVisible();
        await expect(page.locator('form.card')).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Volver a compras' }).last()).toBeVisible();
      }
    }
    expect(detailRequests).toEqual([]);
  });

  test('venta: edición inválida o inexistente no abre formulario', async ({ page, request }) => {
    await login(page);
    const token = await loginApi(request);
    const missing = 2147483647;
    const response = await request.get(`${API_URL}/ventas/${missing}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    expect(response.status()).toBe(404);
    const invalidRequests: string[] = [];
    page.on('request', req => {
      if (['xhr', 'fetch'].includes(req.resourceType()) &&
          /\/ventas\/(?:0|no-valido|9007199254740992|2147483648)$/.test(new URL(req.url()).pathname)) {
        invalidRequests.push(req.url());
      }
    });
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      for (const id of ['0', 'no-valido', '9007199254740992', '2147483648', String(missing)]) {
        await page.goto('/ventas/' + id + '/editar');
        await expect(page.getByRole('heading', { name: 'Editar venta (Borrador)' })).toBeVisible();
        const message = id === String(missing)
          ? 'No se pudo cargar la venta para editar.'
          : 'El identificador de la venta no es válido.';
        await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
        await expect(page.locator('form.card')).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Volver a ventas' }).last()).toBeVisible();
      }
    }
    expect(invalidRequests).toEqual([]);
  });

  test('venta: solo borrador permite edición, estados controlados sin mutaciones', async ({ page, request }) => {
    test.setTimeout(120_000);
    await login(page);
    const token = await loginApi(request);
    const headers = { Authorization: `Bearer ${token}` };
    const listing = await request.get(`${API_URL}/ventas?page=1&pageSize=50`, { headers });
    expect(listing.status()).toBe(200);
    const payload = await listing.json();
    const items = (payload.data ?? payload.Data).items;
    expect(Array.isArray(items)).toBe(true);
    const candidate = items.find((item: { id: number }) => Number.isSafeInteger(item.id) && item.id > 0);
    if (!candidate) throw new Error('C15: missing persisted sale fixture');
    const id: number = candidate.id;
    const realDetail = await request.get(`${API_URL}/ventas/${id}`, { headers });
    expect(realDetail.status()).toBe(200);
    const realPayload = await realDetail.json();
    const realEntity = realPayload.data ?? realPayload.Data;
    expect(realEntity.id).toBe(id);
    expect(['Borrador', 'Confirmada', 'Anulada']).toContain(realEntity.estado);
    const writes: string[] = [];
    page.on('request', req => {
      const path = new URL(req.url()).pathname;
      if ((req.method() === 'POST' && path.endsWith('/ventas')) ||
          (req.method() === 'PUT' && path.endsWith('/ventas/' + id))) writes.push(req.method());
    });
    // First assert the persisted status via the genuine authenticated HTTP response.
    await page.goto('/ventas/' + id + '/editar');
    if (realEntity.estado === 'Borrador') {
      await expect(page.locator('form.card')).toBeVisible();
    } else {
      await expect(page.getByRole('alert').filter({ hasText: 'Solo las ventas en borrador se pueden editar.' })).toBeVisible();
      await expect(page.locator('form.card')).toHaveCount(0);
    }
    // Controlled browser cases: change only the returned status, never the database.
    // These assert UI behavior and do not certify backend status transitions.
    const match = (url: URL) => url.pathname.endsWith('/ventas/' + id);
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      for (const state of ['Confirmada', 'Anulada', 'Desconocida', 'Borrador']) {
        await page.route(match, async route => {
          if (route.request().method() !== 'GET') { await route.continue(); return; }
          const response = await route.fetch();
          expect(response.status()).toBe(200);
          const body = await response.json();
          const entity = body.data ?? body.Data;
          expect(entity.id).toBe(id);
          entity.estado = state;
          await route.fulfill({ response, json: body });
        });
        try {
          await page.goto('/ventas/' + id + '/editar');
          if (state === 'Borrador') {
            await expect(page.locator('form.card')).toBeVisible();
          } else {
            await expect(page.getByRole('alert').filter({ hasText: 'Solo las ventas en borrador se pueden editar.' })).toBeVisible();
            await expect(page.locator('form.card')).toHaveCount(0);
            await expect(page.getByRole('link', { name: 'Volver a ventas' }).last()).toBeVisible();
          }
        } finally {
          await page.unroute(match);
        }
      }
    }
    expect(writes).toEqual([]);
    const after = await request.get(`${API_URL}/ventas/${id}`, { headers });
    expect(after.status()).toBe(200);
    const afterPayload = await after.json();
    expect((afterPayload.data ?? afterPayload.Data).estado).toBe(realEntity.estado);
  });

  test('orden de compra: edición inválida o inexistente nunca ofrece crear ni guardar', async ({ page, request }) => {
    await login(page);
    const token = await loginApi(request);
    const missing = 2147483647;
    const response = await request.get(`${API_URL}/ordenes-compra/${missing}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    expect(response.status()).toBe(404);
    const invalidRequests: string[] = [];
    page.on('request', req => {
      if (['xhr', 'fetch'].includes(req.resourceType()) &&
          /\/ordenes-compra\/(?:0|no-valido|9007199254740992)$/.test(new URL(req.url()).pathname)) {
        invalidRequests.push(req.url());
      }
    });
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      for (const id of ['0', 'no-valido', '9007199254740992', String(missing)]) {
        await page.goto('/ordenes-compra/' + id + '/editar');
        await expect(page.getByRole('heading', { name: 'Editar orden de compra' })).toBeVisible();
        const message = id === String(missing) ? 'No fue posible cargar la orden de compra.' :
          'El identificador de la orden de compra no es válido.';
        await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
        await expect(page.locator('app-orden-compra-form form')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Volver', exact: true })).toBeVisible();
      }
    }
    expect(invalidRequests).toEqual([]);
  });

  test('oráculo de foco distingue pintura real, transparente y ausente', async ({ page }) => {
    await page.setContent(`<style>
      button { outline: none; box-shadow: none; border: 1px solid black; }
      #visible:focus-visible { outline: 2px solid #0369a1; outline-offset: 2px; }
      #transparent:focus-visible { outline: 2px solid transparent; }
      #shadow:focus-visible { box-shadow: 0 0 0 3px rgba(3,105,161,.5); }
    </style><button id="visible">Uno</button><button id="transparent">Dos</button>
    <button id="shadow">Tres</button><button id="absent">Cuatro</button>`);
    for (const [id, expected] of [
      ['visible', ['outline']], ['transparent', []], ['shadow', ['shadow']], ['absent', []]
    ] as const) {
      const element = page.locator('#' + id);
      const before = await element.evaluate(readFocusPaint);
      await page.keyboard.press('Tab');
      await expect(element).toBeFocused();
      const after = await element.evaluate(readFocusPaint);
      expect(changedFocusPaint(after, before), id).toEqual(expected);
    }
  });

  test('oráculo de Tab distingue fecha nativa segmentada de trampa real', async ({ page }) => {
    // Calibration only; actual authenticated ERP routes below remain mandatory.
    await page.setContent('<input id="from" type="date" value="2026-11-14"><input id="to" type="date" value="2026-12-13">');
    const from = page.locator('#from');
    await page.keyboard.press('Tab');
    await expect(from).toBeFocused();
    const date = await advanceFromControl(page,
      () => from.evaluate(el => document.activeElement !== el), true);
    expect(date.advanced).toBe(true);
    await expect(page.locator('#to')).toBeFocused();
    for (let i = 0; i < date.tabPresses; i++) await page.keyboard.press('Shift+Tab');
    await expect(from).toBeFocused();

    await from.evaluate(el => el.addEventListener('keydown', event => {
      if ((event as KeyboardEvent).key === 'Tab') event.preventDefault();
    }));
    const trapped = await advanceFromControl(page,
      () => from.evaluate(el => document.activeElement !== el), true);
    expect(trapped).toEqual({ advanced: false, tabPresses: 6 });
    await expect(from).toBeFocused();
  });

  // Separate the uncovered administrative and accounting screens so their failures
  // cannot prevent the existing acceptance matrix from completing.
  const routeGroups = [
    { suffix: '', routes },
    { suffix: ' · detalle, edición y variantes de mercancía existente', routes: [], productFixture: true },
    { suffix: ' · edición de categorías, clientes y proveedores existentes', routes: [],
      editFixtures: [['categorias', 'Editar categoría'], ['clientes', 'Editar Cliente'], ['proveedores', 'Editar Proveedor']] as const },
    { suffix: ' · edición de clasificaciones, roles e impuestos existentes', routes: [],
      editFixtures: [['tipo-clientes', 'Editar Clasificación'], ['roles', 'Editar rol'], ['impuestos', 'Editar impuesto']] as const },
    { suffix: ' · edición de descuento existente', routes: [],
      editFixtures: [['descuentos', 'Editar descuento']] as const },
    { suffix: ' · edición de sucursal existente', routes: [],
      editFixtures: [['sucursales', 'Editar sucursal']] as const },
    { suffix: ' · detalle y edición del usuario autenticado', routes: [], recordFixtures: 'users' },
    { suffix: ' · detalle de compra y venta existentes', routes: [], recordFixtures: 'commercial' },
    { suffix: ' · edición de orden de compra persistida', routes: [], recordFixtures: 'order' },
    { suffix: ' · detalle y pagos de factura existente', routes: [], recordFixtures: 'invoice' },
    { suffix: ' · sucursales, clasificaciones y contabilidad', routes: [
      '/sucursales', '/sucursales/nueva', '/tipo-clientes', '/tipo-clientes/nuevo',
      '/asientos-contables', '/estados-financieros', '/plan-cuentas',
      '/inventario/costeo', '/configuracion/dinamica-v5', '/periodos-contables'
    ] },
    { suffix: ' · solicitudes, orden nueva y cuentas por cobrar', routes: [
      '/solicitudes-compra', '/ordenes-compra/nueva', '/cuentas-por-cobrar'
    ] },
    { suffix: ' · existencias, ajustes y recepciones', routes: [
      '/inventario/existencias',
      '/inventario/existencias/nueva',
      '/inventario/ajustes',
      '/inventario/ajustes/nuevo',
      '/recepciones-compra',
      '/recepciones-compra/nueva'
    ] },
    { suffix: ' · transferencias y conteos', routes: [
      '/inventario/transferencias',
      '/inventario/transferencias/nueva',
      '/inventario/conteos',
      '/inventario/conteos/nuevo'
    ] },
    { suffix: ' · reservas y extensiones sectoriales', routes: [
      '/inventario/reservas', '/inventario/reservas/nueva', '/extensiones-sectoriales'
    ] },
    { suffix: ' · proveedores y cuentas por pagar', routes: [
      '/facturas-proveedor',
      '/facturas-proveedor/nueva',
      '/devoluciones-proveedor',
      '/devoluciones-proveedor/nueva',
      '/notas-credito-proveedor',
      '/notas-credito-proveedor/nueva',
      '/evaluaciones-proveedor',
      '/cuentas-por-pagar'
    ] },
    { suffix: ' · pedidos y preparación', routes: [
      '/pedidos-venta',
      '/pedidos-venta/nuevo',
      '/preparaciones-pedido-venta'
    ] },
    { suffix: ' · devoluciones y notas de crédito de cliente', routes: [
      '/devoluciones-clientes',
      '/devoluciones-clientes/nueva',
      '/notas-credito-cliente',
      '/notas-credito-cliente/nueva'
    ] },
    { suffix: ' · centro de reportes y finanzas', routes: [
      '/centro-reportes',
      '/centro-reportes/financieros',
      '/centro-reportes/administrativos'
    ] },
    { suffix: ' · reportes de inventario', routes: [
      '/centro-reportes/inventario/valorizacion',
      '/centro-reportes/inventario/kardex',
      '/centro-reportes/inventario/stock-health',
      '/centro-reportes/inventario/reconciliacion'
    ] },
    { suffix: ' · reportes comerciales', routes: [
      '/centro-reportes/ventas',
      '/centro-reportes/compras',
      '/centro-reportes/rentabilidad'
    ] }
  ];
  for (const group of routeGroups)
  for (const viewport of [{ width: 320, height: 568 }, { width: 1366, height: 768 }]) {
    test('Tab y retroceso en ERP a ' + viewport.width + ' px' + group.suffix, async ({ page, request }, testInfo) => {
      await installLocalInteractionTiming(page);
      test.setTimeout(240_000);
      await page.setViewportSize(viewport);
      await login(page);
      // Resolve a real, active merchandise ID from this isolated acceptance tenant.
      // Never substitute a guessed ID, an empty shell or a service for the variants route.
      let fixture: { id: number; nombre: string } | null = null;
      if ('productFixture' in group && group.productFixture) {
        const token = await loginApi(request);
        const headers = { Authorization: `Bearer ${token}` };
        const listing = await request.get(`${API_URL}/productos?page=1&pageSize=50`, { headers });
        expect(listing.status(), 'real merchandise list').toBe(200);
        const payload = await listing.json();
        const items = (payload.data ?? payload.Data).items;
        expect(Array.isArray(items), 'paginated product list').toBe(true);
        const candidate = items.find((item: { id: number; nombre: string; activo: boolean; tipoInventario: number | string }) =>
          Number.isSafeInteger(item.id) && item.id > 0 && typeof item.nombre === 'string' && item.nombre.trim().length > 0 &&
          item.activo === true && (item.tipoInventario === 1 || item.tipoInventario === 'MercaderiaVenta'));
        if (!candidate) throw new Error('C15: no active merchandise fixture in isolated acceptance tenant');
        const detail = await request.get(`${API_URL}/productos/${candidate.id}`, { headers });
        expect(detail.status(), 'real merchandise readback').toBe(200);
        const result = await detail.json();
        const entity = result.data ?? result.Data;
        expect(entity.id).toBe(candidate.id);
        expect(entity.nombre).toBe(candidate.nombre);
        fixture = { id: candidate.id, nombre: candidate.nombre };
      }
      const editFixtures = new Map<string, { heading: string; nombre: string }>();
      if ('editFixtures' in group && group.editFixtures) {
        const token = await loginApi(request);
        const headers = { Authorization: `Bearer ${token}` };
        for (const [resource, heading] of group.editFixtures) {
          // Sucursales exposes a tenant-scoped active list; its root endpoint is paginated.
          const listResource = resource === 'sucursales' ? 'sucursales/activas' : resource;
          const listing = await request.get(`${API_URL}/${listResource}`, { headers });
          expect(listing.status(), resource + ': real list').toBe(200);
          const payload = await listing.json();
          const items = payload.data ?? payload.Data;
          expect(Array.isArray(items), resource + ': array').toBe(true);
          const findCandidate = (entries: Array<{ id: number; nombre: string }>) =>
            entries.find(item => Number.isSafeInteger(item.id) && item.id > 0 &&
              typeof item.nombre === 'string' && item.nombre.trim().length > 0);
          let candidate = findCandidate(items);
          // The isolated acceptance database may have no active branches yet.
          // Seed via the actual authenticated API, never against an external environment.
          if (!candidate && resource === 'sucursales' &&
              process.env['GITHUB_ACTIONS'] === 'true' &&
              process.env['PHASE7_API_URL'] === 'http://127.0.0.1:5005' &&
              ADMIN_USERNAME === 'e2e_admin') {
            const codigo = 'C15UX' + viewport.width;
            const nombre = 'Sucursal UX C15 ' + viewport.width;
            const created = await request.post(`${API_URL}/sucursales`, {
              headers, maxRedirects: 0,
              data: { codigo, nombre, zonaHoraria: 'America/Tegucigalpa' }
            });
            expect(created.status(), 'sucursales: real fixture creation').toBe(201);
            const createdPayload = await created.json();
            const seeded = createdPayload.data ?? createdPayload.Data;
            expect(Number.isSafeInteger(seeded.id) && seeded.id > 0).toBe(true);
            expect(seeded.nombre).toBe(nombre);
            expect(seeded.activa).toBe(true);
            const persisted = await request.get(`${API_URL}/sucursales/activas`, { headers });
            expect(persisted.status(), 'sucursales: persisted active fixture list').toBe(200);
            const persistedPayload = await persisted.json();
            const persistedItems = persistedPayload.data ?? persistedPayload.Data;
            expect(Array.isArray(persistedItems)).toBe(true);
            candidate = findCandidate(persistedItems.filter((item: { id: number }) => item.id === seeded.id));
            expect(candidate?.nombre).toBe(nombre);
          }
          if (!candidate) throw new Error('C15: missing persisted fixture for ' + resource);
          const detail = await request.get(`${API_URL}/${resource}/${candidate.id}`, { headers });
          expect(detail.status(), resource + ': real detail').toBe(200);
          const result = await detail.json();
          const entity = result.data ?? result.Data;
          expect(entity.id).toBe(candidate.id);
          expect(entity.nombre).toBe(candidate.nombre);
          editFixtures.set(`/${resource}/${candidate.id}/editar`, { heading, nombre: entity.nombre });
        }
        expect(editFixtures.size).toBe(group.editFixtures.length);
      }
      const recordFixtures = new Map<string, {
        heading: string; fields?: Record<string, string>; subheading?: string; invoiceNumber?: string
      }>();
      if ('recordFixtures' in group && group.recordFixtures) {
        const token = await loginApi(request);
        const headers = { Authorization: `Bearer ${token}` };
        const readRecord = async (resource: string, field: string, paged = false, preferred?: string) => {
          const listing = await request.get(`${API_URL}/${resource}${paged ? '?page=1&pageSize=50' : ''}`, { headers });
          expect(listing.status(), resource + ': real list').toBe(200);
          const payload = await listing.json();
          const data = payload.data ?? payload.Data;
          const items = paged ? data.items : data;
          expect(Array.isArray(items), resource + ': list shape').toBe(true);
          const candidate = items.find((item: { id: number } & Record<string, unknown>) =>
            Number.isSafeInteger(item.id) && item.id > 0 && typeof item[field] === 'string' &&
            (item[field] as string).trim().length > 0 && (preferred === undefined || item[field] === preferred));
          if (!candidate) throw new Error('C15: missing persisted fixture for ' + resource);
          const detail = await request.get(`${API_URL}/${resource}/${candidate.id}`, { headers });
          expect(detail.status(), resource + ': real detail').toBe(200);
          const result = await detail.json();
          const entity = result.data ?? result.Data;
          expect(entity.id).toBe(candidate.id);
          expect(entity[field]).toBe(candidate[field]);
          return entity;
        };
        if (group.recordFixtures === 'users') {
          const entity = await readRecord('usuarios', 'nombreUsuario', false, ADMIN_USERNAME);
          expect(typeof entity.nombreCompleto).toBe('string');
          expect(entity.nombreCompleto.trim().length).toBeGreaterThan(0);
          recordFixtures.set(`/usuarios/${entity.id}`, { heading: 'Detalle de usuario', subheading: entity.nombreCompleto });
          recordFixtures.set(`/usuarios/${entity.id}/editar`, { heading: 'Editar usuario',
            fields: { nombreUsuario: entity.nombreUsuario, nombreCompleto: entity.nombreCompleto } });
        } else if (group.recordFixtures === 'commercial') {
          for (const [resource, field] of [['compras', 'numeroCompra'], ['ventas', 'numeroVenta']] as const) {
            const entity = await readRecord(resource, field, true);
            recordFixtures.set(`/${resource}/${entity.id}`, { heading: entity[field] });
          }
        } else if (group.recordFixtures === 'order') {
          const listing = await request.get(`${API_URL}/ordenes-compra?page=1&pageSize=50&estado=Borrador`, { headers });
          expect(listing.status()).toBe(200);
          const payload = await listing.json();
          const items = (payload.data ?? payload.Data).items;
          expect(Array.isArray(items)).toBe(true);
          let entity = items.find((item: { id: number; estado: number | string }) =>
            Number.isSafeInteger(item.id) && item.id > 0 &&
            (item.estado === 1 || item.estado === 'Borrador'));
          if (!entity) {
            // Only the disposable CI database may be seeded.
            expect(process.env['GITHUB_ACTIONS']).toBe('true');
            expect(process.env['PHASE7_API_URL']).toBe('http://127.0.0.1:5005');
            expect(ADMIN_USERNAME).toBe('e2e_admin');
            const suppliers = await request.get(`${API_URL}/proveedores/activos`, { headers });
            expect(suppliers.status()).toBe(200);
            const supplierPayload = await suppliers.json();
            const supplier = (supplierPayload.data ?? supplierPayload.Data).find((item: { id: number }) =>
              Number.isSafeInteger(item.id) && item.id > 0);
            const merchandise = await request.get(`${API_URL}/productos?page=1&pageSize=50&activo=true`, { headers });
            expect(merchandise.status()).toBe(200);
            const productPayload = await merchandise.json();
            const product = (productPayload.data ?? productPayload.Data).items.find((item: { id: number; activo: boolean }) =>
              Number.isSafeInteger(item.id) && item.id > 0 && item.activo);
            expect(supplier, 'active supplier').toBeTruthy();
            expect(product, 'active product').toBeTruthy();
            const created = await request.post(`${API_URL}/ordenes-compra`, {
              headers: { ...headers, 'Idempotency-Key': 'c15-orden-ux-' + viewport.width }, maxRedirects: 0,
              data: { proveedorId: supplier.id, moneda: 'HNL', observaciones: 'C15 UX orden',
                detalles: [{ productoId: product.id, cantidadOrdenada: 2, precioUnitario: 10, descuento: 0, impuesto: 0 }] }
            });
            expect(created.status()).toBe(201);
            const createdPayload = await created.json();
            entity = createdPayload.data ?? createdPayload.Data;
          }
          expect(Number.isSafeInteger(entity.id) && entity.id > 0).toBe(true);
          const detail = await request.get(`${API_URL}/ordenes-compra/${entity.id}`, { headers });
          expect(detail.status()).toBe(200);
          const detailPayload = await detail.json();
          const persisted = detailPayload.data ?? detailPayload.Data;
          expect(persisted.id).toBe(entity.id);
          expect([1, 'Borrador']).toContain(persisted.estado);
          expect(persisted.detalles.length).toBeGreaterThan(0);
          recordFixtures.set(`/ordenes-compra/${persisted.id}/editar`, {
            heading: 'Editar orden de compra', fields: { moneda: persisted.moneda }
          });
        } else if (group.recordFixtures === 'invoice') {
          const entity = await readRecord('facturas', 'numeroFactura');
          expect(typeof entity.empresaNombre).toBe('string');
          expect(entity.empresaNombre.trim().length).toBeGreaterThan(0);
          recordFixtures.set(`/facturas/${entity.id}`, { heading: entity.empresaNombre, invoiceNumber: entity.numeroFactura });
          recordFixtures.set(`/facturas/${entity.id}/pagos`, { heading: 'Pagos de ' + entity.numeroFactura });
        }
        expect(recordFixtures.size).toBe(group.recordFixtures === 'order' ? 1 : 2);
      }
      const resolvedRoutes = fixture ? [`/productos/${fixture.id}`, `/productos/${fixture.id}/editar`,
        `/productos/${fixture.id}/variantes`] : editFixtures.size > 0 ? [...editFixtures.keys()] : recordFixtures.size > 0 ? [...recordFixtures.keys()] : group.routes;
      for (const route of resolvedRoutes) {
        await page.goto(route);
        await expect(page, route).toHaveURL(url => url.pathname === route);
        const main = page.locator('main#main-content');
        await expect(main).toHaveCount(1);
        await expect(main).toBeVisible();
        await expect(main.locator('h1').first()).toBeVisible();
        const editFixture = editFixtures.get(route);
        if (editFixture) {
          await expect(main.getByRole('heading', { level: 1, name: editFixture.heading, exact: true })).toBeVisible();
          await expect(main.locator('input[formcontrolname="nombre"]')).toHaveValue(editFixture.nombre);
        }
        const recordFixture = recordFixtures.get(route);
        if (recordFixture) {
          await expect(main.getByRole('heading', { level: 1, name: recordFixture.heading, exact: true })).toBeVisible();
          if (recordFixture.subheading) {
            await expect(main.getByRole('heading', { level: 2, name: recordFixture.subheading, exact: true })).toBeVisible();
          }
          for (const [field, value] of Object.entries(recordFixture.fields ?? {})) {
            await expect(main.locator('input[formcontrolname="' + field + '"]')).toHaveValue(value);
          }
          if (recordFixture.invoiceNumber) {
            await expect(main.locator('p.numero')).toHaveText(recordFixture.invoiceNumber);
          }
        }
        // An authenticated parameterized route must render the persisted resource, not just its h1.
        if (fixture) {
          if (route.endsWith('/editar')) {
            await expect(main.getByRole('heading', { level: 1, name: 'Editar producto', exact: true })).toBeVisible();
            await expect(main.locator('input[formcontrolname="nombre"]')).toHaveValue(fixture.nombre);
          } else if (route.endsWith('/variantes')) {
            await expect(main.getByRole('heading', { level: 1, name: 'Variantes y existencias', exact: true })).toBeVisible();
            await expect(main.locator('p').filter({ hasText: 'Stock consolidado:' })).toContainText(fixture.nombre);
          } else {
            await expect(main.getByRole('heading', { level: 1, name: 'Detalle de producto', exact: true })).toBeVisible();
            await expect(main.getByRole('heading', { level: 2, name: fixture.nombre, exact: true })).toBeVisible();
          }
        }
        if (route === '/asientos-contables') {
          await expect(main.getByRole('heading', { level: 1, name: 'Asientos Contables' })).toHaveCount(1);
        }
        // Verify actual route-specific content, not merely the shared ERP shell.
        const additionalHeadings: Record<string, string> = {
          '/inventario/reservas': 'Reservas de inventario',
          '/inventario/reservas/nueva': 'Nueva reserva',
          '/extensiones-sectoriales': 'Capacidades por rubro',
          '/pedidos-venta': 'Pedidos de venta',
          '/pedidos-venta/nuevo': 'Nuevo pedido de venta',
          '/preparaciones-pedido-venta': 'Preparación y despacho',
          '/devoluciones-clientes': 'Devoluciones de clientes',
          '/devoluciones-clientes/nueva': 'Nueva devolución de cliente',
          '/notas-credito-cliente': 'Notas de crédito de cliente',
          '/notas-credito-cliente/nueva': 'Nueva nota de crédito de cliente'
        };
        if (additionalHeadings[route]) {
          await expect(main.getByRole('heading', { level: 1, name: additionalHeadings[route], exact: true })).toBeVisible();
        }
        // A nested route must render the authorized report, not just its shell.
        if (route === '/centro-reportes' || route.startsWith('/centro-reportes/')) {
          const reports = main.locator('app-centro-reportes');
          await expect(reports.getByRole('heading', { name: 'Centro de Reportes', level: 1 })).toBeVisible();
          const nav = reports.getByRole('navigation', { name: 'Tipos de reportes disponibles' });
          await expect(nav).toBeVisible();
          if (route !== '/centro-reportes') {
            const active = nav.locator('a[aria-current="page"]');
            await expect(active).toHaveCount(1);
            await expect(active).toHaveAttribute('href', route);
            await expect(reports.locator('.centro-reportes__content router-outlet + *')).toBeVisible();
          }
        }

        // Apply the existing platform contrast evaluator to the authenticated ERP matrix.
        await page.evaluate(() => document.fonts.ready);
        if (route === '/usuarios') {
          // El label ya debe estar fuera del input antes de Tab: el estado
          // transitorio de Material interceptó el foco en 1366px (BIT12943).
          const search = main.locator('app-usuarios mat-form-field.search-field');
          const input = search.getByRole('textbox', { name: 'Buscar por usuario o nombre' });
          const label = search.locator('label');
          await expect(input).toBeVisible();
          await expect(input).not.toBeFocused();
          await expect(label).toHaveClass(/mdc-floating-label--float-above/);
          const separated = await input.evaluate(el => {
            const field = el.closest('mat-form-field');
            const label = field?.querySelector('label');
            return !!label && label.getBoundingClientRect().bottom <= el.getBoundingClientRect().top;
          });
          expect.soft(separated, 'Usuarios: etiqueta fuera del área editable antes de Tab').toBe(true);
        }
        if (route === '/inventario/reservas') {
          // The desktop keyboard regression intermittently hit an obscured next
          // control. The search label must be outside the editable area before
          // any Tab, and the real scrollport must not animate keyboard scrolling.
          const search = main.locator('app-reservas-inventario-list mat-form-field').filter({
            has: page.locator('input[name="busqueda"]')
          });
          const input = search.locator('input[name="busqueda"]');
          const label = search.locator('label');
          await expect(search).toHaveCount(1);
          await expect(input).toBeVisible();
          await expect(input).not.toBeFocused();
          await expect(label).toHaveClass(/mdc-floating-label--float-above/);
          const separated = await input.evaluate(el => {
            const caption = el.closest('mat-form-field')?.querySelector('label');
            return !!caption && caption.getBoundingClientRect().bottom <= el.getBoundingClientRect().top;
          });
          expect.soft(separated, 'Reservas: etiqueta fuera del buscador antes de Tab').toBe(true);
          expect.soft(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
            'Reservas: scroll inmediato sin animacion antes de Tab').toBe('auto');
        }
        if (route === '/cargas-masivas') {
          const hero = main.locator('.page-hero');
          await expect(hero).toBeVisible();
          const evidence = await auditCssTextContrast(hero);
          expect.soft(evidence.evaluados, 'bulk hero text').toBeGreaterThanOrEqual(5);
          expect.soft(evidence.indeterminados, 'bulk hero contrast').toEqual({});
          expect.soft(evidence.fallos, 'bulk hero contrast').toEqual([]);
          await attachJson(testInfo, 'erp-bulk-hero-contrast', evidence);
        }
        if (route === '/dashboard') {
          const labels = main.locator('.chart-column small');
          const count = await labels.count();
          expect.soft(count, 'dashboard seeded chart labels').toBeGreaterThan(0);
          const evidence = [];
          for (let i = 0; i < count; i++) {
            const label = labels.nth(i);
            await expect(label).toBeVisible();
            const result = await auditCssTextContrast(label);
            expect.soft(result.evaluados, 'dashboard chart label').toBe(1);
            expect.soft(result.indeterminados, 'dashboard chart label').toEqual({});
            expect.soft(result.fallos, 'dashboard chart label').toEqual([]);
            evidence.push(result);
          }
          await attachJson(testInfo, 'erp-dashboard-label-contrast', { count, labels: evidence });
        }
        if (route === '/compras/nueva' || route === '/ventas/nueva') {
          const scanner = main.locator('app-codigo-scanner-input .scanner-card');
          await expect(scanner).toBeVisible();
          await expect(scanner.getByRole('heading', { name: 'Escáner de productos' })).toBeVisible();
          await expect(scanner.getByRole('button', { name: 'Activar lector físico' })).toBeEnabled();
          await expect(scanner.getByRole('button', { name: 'Cámara o imagen' })).toBeEnabled();
          const evidence = await auditCssTextContrast(scanner);
          expect.soft(evidence.evaluados, route + ': scanner text').toBeGreaterThanOrEqual(3);
          expect.soft(evidence.indeterminados, route + ': scanner contrast').toEqual({});
          expect.soft(evidence.fallos, route + ': scanner contrast').toEqual([]);
          await attachJson(testInfo, 'erp-scanner-contrast-' + route.replaceAll('/', '_'), evidence);
        }
        // The dependent selects remain disabled; their visible labels must still be legible.
        const dependentLabels = route === '/productos' ? [/^Modelo$/] :
          route === '/inventario/movimientos' ? [/^Variante$/, /^Ubicación$/] : [];
        for (const name of dependentLabels) {
          const field = main.locator('mat-form-field').filter({
            has: page.locator('mat-label').filter({ hasText: name })
          });
          await expect(field.locator('mat-select')).toBeDisabled();
          const label = field.locator('mat-label');
          await expect(label).toBeVisible();
          const evidence = await auditCssTextContrast(label);
          expect.soft(evidence.evaluados, route + ': dependent label ' + name).toBeGreaterThan(0);
          expect.soft(evidence.indeterminados).toEqual({});
          expect.soft(evidence.fallos).toEqual([]);
          await attachJson(testInfo, 'erp-dependent-label-' + route.replaceAll('/', '_') + '-' + name.source, evidence);
        }
        if (route === '/inventario/movimientos') {
          for (const status of ['entrada', 'salida']) {
            const badge = main.locator('.tipo.' + status + ':visible').first();
            await expect(badge).toBeVisible();
            const evidence = await auditCssTextContrast(badge);
            expect.soft(evidence.evaluados, 'Kardex ' + status).toBeGreaterThan(0);
            expect.soft(evidence.indeterminados).toEqual({});
            expect.soft(evidence.fallos).toEqual([]);
            await attachJson(testInfo, 'erp-kardex-' + status, evidence);
          }
        }
        const contrast = await auditCssTextContrast(main);
        const geometry = await page.evaluate(() => ({
          html: document.documentElement.scrollWidth,
          body: document.body?.scrollWidth ?? 0,
          width: document.documentElement.clientWidth
        }));
        await attachJson(testInfo, 'erp-contrast-' + route.replaceAll('/', '_'), {
          route, viewport, ...contrast, geometry
        });
        expect(contrast.controlPositivo).toBeCloseTo(21, 8);
        expect(contrast.controlNegativo).toBeLessThan(4.5);
        expect.soft(contrast.evaluados, route + ': contraste medible no vacio').toBeGreaterThan(0);
        expect.soft(contrast.fallos, route + ': contraste de texto CSS medible').toEqual([]);
        expect.soft(Math.max(geometry.html, geometry.body) - geometry.width,
          route + ': sin desborde horizontal').toBeLessThanOrEqual(2);

        let reached = false;
        let steps = 0;
        for (; steps < 120; steps++) {
          await page.keyboard.press('Tab');
          reached = await main.evaluate(root => {
            const active = document.activeElement;
            return active instanceof HTMLElement && active !== root &&
              root.contains(active) && active.tabIndex >= 0;
          });
          if (reached) break;
        }
        expect.soft(reached, route + ': Tab alcanza contenido').toBe(true);
        if (!reached) {
          await attachJson(testInfo, 'erp-keyboard-' + route.replaceAll('/', '_'), {
            route, viewport, reached, steps: 120
          });
          continue;
        }

        const control = await page.evaluateHandle(() => document.activeElement);
        try {
          const sample = await main.evaluate(root => {
            const el = document.activeElement as HTMLElement;
            const rect = el.getBoundingClientRect();
            const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
            const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
            const visible = right > left && bottom > top && [0.25, 0.5, 0.75].some(x =>
              [0.25, 0.5, 0.75].some(y => {
                const hit = document.elementFromPoint(left + (right - left) * x, top + (bottom - top) * y);
                return hit === el || (hit !== null && el.contains(hit));
              }));
            const css = getComputedStyle(el);
            return { inside: root.contains(el), tag: el.tagName, visible,
              focusVisible: el.matches(':focus-visible'), outline: css.outlineStyle,
              outlineWidth: css.outlineWidth, boxShadow: css.boxShadow };
          });
          const firstFocusedPaint = await control.evaluate(readFocusPaint);
          const nativeDate = await control.evaluate(el => el instanceof HTMLInputElement && el.type === 'date');
          const { advanced, tabPresses } = await advanceFromControl(page,
            () => control.evaluate(el => document.activeElement !== el), nativeDate);
          const firstBlurredPaint = await control.evaluate(readFocusPaint);
          const next = await page.evaluateHandle(() => document.activeElement);
          let nextEvidence: {
            focused: ReturnType<typeof readFocusPaint>;
            blurred: ReturnType<typeof readFocusPaint>;
            changes: string[];
            focusVisible: boolean;
            visible: boolean;
          } | null = null;
          try {
            const nextInside = await main.evaluate(root => {
              const active = document.activeElement;
              return active instanceof HTMLElement && active !== root && root.contains(active);
            });
            const nextFocusedPaint = advanced && nextInside ? await next.evaluate(readFocusPaint) : null;
            const nextGeometry = advanced && nextInside ? await next.evaluate(el => {
              if (!(el instanceof HTMLElement)) return { focusVisible: false, visible: false };
              const r = el.getBoundingClientRect();
              const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
              const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
              const visible = right > left && bottom > top && [0.25, 0.5, 0.75].some(x =>
                [0.25, 0.5, 0.75].some(y => {
                  const hit = document.elementFromPoint(left + (right-left)*x, top + (bottom-top)*y);
                  return hit === el || (hit !== null && el.contains(hit));
                }));
              return { focusVisible: el.matches(':focus-visible'), visible };
            }) : null;
            if (route === '/auditoria' && nativeDate) {
              const period = main.locator('app-reportes-administrativos .periodo input[type="date"]');
              await expect(period).toHaveCount(2);
              expect.soft(await control.evaluate(el => el?.closest('app-reportes-administrativos .periodo') !== null),
                'Auditoría: fecha pertenece al período del reporte').toBe(true);
              await expect.soft(period.nth(1), 'Auditoría: Tab llega a fecha Hasta').toBeFocused();
            }
            for (let i = 0; i < tabPresses; i++) await page.keyboard.press('Shift+Tab');
            if (nextGeometry) {
              const nextBlurredPaint = await next.evaluate(readFocusPaint);
              nextEvidence = { focused: nextFocusedPaint, blurred: nextBlurredPaint,
                changes: changedFocusPaint(nextFocusedPaint, nextBlurredPaint), ...nextGeometry };
            }
          } finally {
            await next.dispose();
          }
          const firstChanges = changedFocusPaint(firstFocusedPaint, firstBlurredPaint);
          const localTiming = await readLocalInteractionTiming(page);
          expect(localTiming.supported, 'Chromium Event Timing').toBe(true);
          expect(localTiming.interactionCount, 'Interaccion real observada').toBeGreaterThan(0);
          expect(localTiming.longestMs).not.toBeNull();
          await attachJson(testInfo, 'erp-interaction-' + route.replaceAll('/', '_'), { route, viewport, ...localTiming });
          const returned = await control.evaluate(el => document.activeElement === el);
          await attachJson(testInfo, 'erp-keyboard-' + route.replaceAll('/', '_'), {
            route, viewport, steps: steps + 1, reached, ...sample, returned, advanced, nativeDate, tabPresses,
            firstPaint: { focused: firstFocusedPaint, blurred: firstBlurredPaint, changes: firstChanges },
            nextEvidence
          });
          expect.soft(advanced, route + ': Tab avanza sin trampa').toBe(true);
          expect.soft(firstChanges.length, route + ': indicador CSS de foco cambia y no es transparente').toBeGreaterThan(0);
          if (nextEvidence) {
            expect.soft(nextEvidence.visible, route + ': siguiente control no totalmente oculto').toBe(true);
            expect.soft(nextEvidence.focusVisible, route + ': siguiente control con modalidad teclado').toBe(true);
            expect.soft(nextEvidence.changes.length, route + ': siguiente indicador CSS de foco demostrado').toBeGreaterThan(0);
          }
          if (!firstChanges.length || (nextEvidence && !nextEvidence.changes.length)) {
            await page.screenshot({ path: testInfo.outputPath('erp-focus-unresolved-' + encodeURIComponent(route) + '.png') });
          }
          expect.soft(sample.inside, route + ': foco en contenido').toBe(true);
          expect.soft(sample.visible, route + ': foco no totalmente oculto').toBe(true);
          expect.soft(sample.focusVisible, route + ': modalidad teclado').toBe(true);
          expect.soft(returned, route + ': retroceso al mismo control').toBe(true);
        } finally {
          await control.dispose();
        }
      }
    });
  }
});
