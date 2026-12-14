import { expect, test, type Page } from '@playwright/test';
import { auditCssTextContrast } from './css-text-contrast';

const cors = {
  'Access-Control-Allow-Origin': 'http://127.0.0.1:4200',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Empresa-Id',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};
type Options = {
  tenantAllowed?: boolean;
  roleAllowed?: boolean;
  subscriptionMissing?: boolean;
  subscriptionStatus?: number;
  holdSubscription?: Promise<void>;
  limitsUnavailable?: () => boolean;
};
async function statesFixture(page: Page, options: Options = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('solqaryn_token', 'SYNTHETIC_NOT_SIGNED_JWT');
    localStorage.setItem('solqaryn_expira_en', '2099-01-01T00:00:00Z');
    localStorage.setItem('solqaryn_empresa_solicitada_id', '1');
  });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    let status = 200;
    let data: unknown = null;
    if (/\/tenant-context\/1$/.test(path)) {
      if (options.tenantAllowed === false) status = 403;
      else data = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Administrador', esAdministrador: true };
    } else if (/\/permisos\/mis-permisos\/empresa\/1$/.test(path)) {
      const allowed = options.roleAllowed !== false;
      data = {
        esAdministrador: false, operacionMultiEmpresaRestringida: false,
        permisos: allowed ? ['Configuracion:Ver'] : [],
        capacidadesHabilitadas: allowed ? ['Configuracion:Ver'] : [],
        rutasHabilitadas: allowed ? ['configuracion'] : []
      };
    } else if (/\/empresa-configuracion$/.test(path)) {
      data = { id: 1, nombreComercial: 'Empresa A', nombreVisibleSistema: 'SOLQARYN',
        moneda: 'HNL', zonaHoraria: 'America/Tegucigalpa', formatoFecha: 'dd/MM/yyyy' };
    } else if (/\/tema-visual$/.test(path)) {
      data = {};
    } else if (/\/saas\/tenants\/1\/suscripcion$/.test(path)) {
      if (options.holdSubscription) await options.holdSubscription;
      if (options.subscriptionStatus) status = options.subscriptionStatus;
      else if (options.subscriptionMissing) status = 404;
      else data = { id: 7, planCodigo: 'BASE', planNombre: 'Plan Base',
        estado: 'ACTIVA', inicioUtc: '2026-01-01T00:00:00Z', finUtc: null };
    } else if (/\/saas\/tenants\/1\/limites$/.test(path)) {
      if (options.limitsUnavailable?.()) status = 503;
      else data = { items: [{ clave: 'USUARIOS', valorMaximo: 10 }], total: 1, pagina: 1, tamanoPagina: 50 };
    } else if (/\/saas\/tenants\/1\/modulos\/[^/]+\/entitlement$/.test(path)) {
      data = { habilitado: true, motivo: 'INCLUIDO' };
    } else if (path.includes('/api/') || ['5000','5001'].includes(url.port)) {
      status = 404;
    } else {
      await route.continue();
      return;
    }
    await route.fulfill({
      status, headers: cors, contentType: 'application/json',
      body: JSON.stringify(status === 200
        ? { success: true, data }
        : { success: false, message: 'Solicitud de consulta denegada o no disponible.', ...(status === 404 && options.subscriptionMissing && /\/saas\/tenants\/1\/suscripcion$/.test(path) ? { detail: 'SAAS_SUSCRIPCION_NO_ENCONTRADA: el tenant no posee una suscripción vigente.' } : {}) })
    });
  });
}

test('C04-01.M04.02 spinner de carga pendiente y resultado verificable en Chromium', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await statesFixture(page, { holdSubscription: pending });
  await page.goto('/configuracion');
  const card = page.locator('.saas-card');
  await expect(card.getByText('Cargando plan y límites…')).toBeVisible();
  await expect(card.getByRole('heading', { name: 'Plan Base' })).toHaveCount(0);
  release();
  await expect(card.getByRole('heading', { name: 'Plan Base' })).toBeVisible();
  await expect(card.getByRole('heading', { name: 'Límites del plan' })).toBeVisible();
  await expect(card.getByText('Cargando plan y límites…')).toHaveCount(0);
});

test('C04-01.M04.02 suscripción ausente da vacío sin ofrecer alta no autorizada', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => {
    if (!['GET','HEAD','OPTIONS'].includes(request.method())) writes.push(request.method());
  });
  await statesFixture(page, { subscriptionMissing: true });
  await page.goto('/configuracion');
  const card = page.locator('.saas-card');
  await expect(card.getByText('Este tenant aún no tiene una suscripción')).toBeVisible();
  await expect(card.getByText('Necesitas el permiso', { exact: false })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Iniciar suscripción' })).toHaveCount(0);
  await expect(card.getByRole('heading', { name: 'Plan Base' })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('C04-01.M04.02 error 503 al consultar límites y recuperación con Reintentar', async ({ page }) => {
  let limitsDown = true;
  await statesFixture(page, { limitsUnavailable: () => limitsDown });
  await page.goto('/configuracion');
  const card = page.locator('.saas-card');
  await expect(card.getByRole('alert')).toContainText('No se pudieron cargar los límites del plan.');
  await expect(card.getByRole('heading', { name: 'Plan Base' })).toHaveCount(0);
  limitsDown = false;
  await card.getByRole('button', { name: 'Reintentar' }).click();
  await expect(card.getByRole('heading', { name: 'Plan Base' })).toBeVisible();
  await expect(card.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveURL(/\/configuracion(?:\?|$)/);
});

test('C04-01.M04.02 falta de tenant o rol protege los estados y el plan', async ({ context }) => {
  for (const options of [{ tenantAllowed: false }, { roleAllowed: false }]) {
    const page = await context.newPage();
    await statesFixture(page, options);
    await page.goto('/configuracion');
    await expect(page).toHaveURL(/\/(?:login|perfil)(?:\?|$)/);
    await expect(page.getByRole('heading', { name: 'Plan Base' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Iniciar suscripción' })).toHaveCount(0);
    await page.close();
  }
});

test('C04-02.M04.02 distingue 403, 404 genérico, 429 y 500 de ausencia real', async ({ context }) => {
  const cases: Array<[number, string]> = [
    [403, 'No tienes permiso vigente'],
    [404, 'No se pudo localizar el recurso asociado.'],
    [429, 'Se alcanzó el límite de solicitudes.'],
    [500, 'No se pudo cargar la suscripción del tenant.']
  ];
  for (const [status, message] of cases) {
    const page = await context.newPage();
    await statesFixture(page, { subscriptionStatus: status });
    await page.goto('/configuracion');
    const card = page.locator('.saas-card');
    await expect(card.getByRole('alert')).toContainText(message);
    await expect(card.getByText('Este tenant aún no tiene una suscripción')).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Iniciar suscripción' })).toHaveCount(0);
    await expect(card.getByRole('heading', { name: 'Plan Base' })).toHaveCount(0);
    await page.close();
  }
});

test('C04-02.M04.02 reflow and keyboard recovery preserve distinct states at five viewport widths', async ({ page }, testInfo) => {
  // Five widths, three states: keep viewport screenshots and capture the complete card.
  // The extra budget is for physical screenshots and CSS measurement, not relaxed assertions.
  test.setTimeout(120_000);
  const options: Options = {};
  await statesFixture(page, options);
  for (const width of [320, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    options.subscriptionStatus = undefined;
    options.subscriptionMissing = false;
    await page.goto('/configuracion');
    const card = page.locator('.saas-card');
    await expect(card.getByRole('heading', { name: 'Plan Base' })).toBeVisible();
    await expect(card.getByRole('heading', { name: 'Límites del plan' })).toBeVisible();
    await expect(card.getByText('USUARIOS', { exact: true })).toBeVisible();
    const overflow = await card.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const selectors = ['.subscription', '.modules-grid', '.module-tile', '.table-wrap', '.filter'];
      return {
        cardOutsideViewport: rect.left < -1 || rect.right > window.innerWidth + 1,
        cardOverflow: element.scrollWidth > element.clientWidth + 1,
        escaped: Array.from(element.querySelectorAll(selectors.join(','))).filter(child => {
          const bounds = child.getBoundingClientRect();
          return bounds.left < rect.left - 1 || bounds.right > rect.right + 1;
        }).map(child => child.className)
      };
    });
    expect(overflow, 'Only the table may scroll locally; no card or grid overflow at '+width).toEqual({
      cardOutsideViewport: false, cardOverflow: false, escaped: []
    });
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('c0402-success-'+width+'.png') });
    const cardContrast_success = await auditCssTextContrast(card);
    console.log('C0402_CONTRAST ' + JSON.stringify({ width, state: 'success', ...cardContrast_success }));
    expect(cardContrast_success.evaluados, 'No contrast evidence without evaluated text').toBeGreaterThan(0);
    expect(cardContrast_success.fallos, 'WCAG text contrast at '+width+' success').toEqual([]);
    await card.screenshot({ path: testInfo.outputPath('c0402-success-full-card-'+width+'.png') });
    options.subscriptionStatus = 403;
    await card.getByRole('button', { name: 'Actualizar' }).click();
    await expect(card.getByRole('alert')).toContainText('No tienes permiso vigente');
    await expect(card.getByRole('heading', { name: 'Plan Base' })).toHaveCount(0);
    await expect(card.getByText('Este tenant aún no tiene una suscripción')).toHaveCount(0);
    await card.getByRole('button', { name: 'Actualizar' }).focus();
    await page.keyboard.press('Tab');
    const retry = card.getByRole('button', { name: 'Reintentar' });
    await expect(retry).toBeFocused();
    expect(await retry.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      const hit = document.elementFromPoint(x, y);
      return x >= 0 && x < window.innerWidth && y >= 0 && y < window.innerHeight &&
        !!hit && (hit === element || element.contains(hit));
    }), 'Focused retry must be inside the viewport and not obscured').toBe(true);
    expect(await retry.evaluate(element => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
    })).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('c0402-denied-focus-'+width+'.png') });
    const cardContrast_denied_focus = await auditCssTextContrast(card);
    console.log('C0402_CONTRAST ' + JSON.stringify({ width, state: 'denied-focus', ...cardContrast_denied_focus }));
    expect(cardContrast_denied_focus.evaluados, 'No contrast evidence without evaluated text').toBeGreaterThan(0);
    expect(cardContrast_denied_focus.fallos, 'WCAG text contrast at '+width+' denied-focus').toEqual([]);
    await card.screenshot({ path: testInfo.outputPath('c0402-denied-focus-full-card-'+width+'.png') });
    options.subscriptionStatus = undefined;
    options.subscriptionMissing = true;
    await page.keyboard.press('Enter');
    await expect(card.getByText('Este tenant aún no tiene una suscripción')).toBeVisible();
    await expect(card.getByRole('alert')).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Iniciar suscripción' })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('c0402-empty-'+width+'.png') });
    const cardContrast_empty = await auditCssTextContrast(card);
    console.log('C0402_CONTRAST ' + JSON.stringify({ width, state: 'empty', ...cardContrast_empty }));
    expect(cardContrast_empty.evaluados, 'No contrast evidence without evaluated text').toBeGreaterThan(0);
    expect(cardContrast_empty.fallos, 'WCAG text contrast at '+width+' empty').toEqual([]);
    await card.screenshot({ path: testInfo.outputPath('c0402-empty-full-card-'+width+'.png') });
  }
});


// Independent viewport captures: a full-element screenshot can include fixed app chrome
// after auto-scroll. Check the actual rendered text in the viewport without changing CSS.
for (const width of [320, 390]) {
  test('C04-02.M04.02 mobile readable subscription and local table scroll at ' + width, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await statesFixture(page);
    await page.goto('/configuracion');
    const card = page.locator('.saas-card');
    const subscription = card.getByRole('article', { name: 'Suscripción actual' });
    await expect(subscription.getByRole('heading', { name: 'Plan Base' })).toBeVisible();
    const code = subscription.getByText('BASE', { exact: true });
    const state = subscription.getByText('Activa', { exact: true });
    async function captureReadable(target: ReturnType<Page['locator']>, label: string) {
      await expect(target).toBeVisible();
      await target.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
      await expect.poll(async () => target.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const rects = Array.from(range.getClientRects()).filter(rect => rect.width > 0 && rect.height > 0);
        return rects.length > 0 && rects.every(rect => {
          const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
          const hit = document.elementFromPoint(x, y);
          return rect.left >= 0 && rect.right <= innerWidth + 1 && rect.top >= 0 &&
            rect.bottom <= innerHeight + 1 && !!hit && (hit === element || element.contains(hit));
        });
      }), { message: label + ' text must be fully in viewport and not covered by fixed chrome' }).toBe(true);
      await page.screenshot({ path: testInfo.outputPath('c0402-mobile-' + width + '-' + label + '.png') });
    }
    await captureReadable(code, 'code');
    await captureReadable(state, 'state');
    const tableWrap = card.locator('.table-wrap');
    const header = tableWrap.getByRole('columnheader', { name: 'Valor máximo' });
    await expect(tableWrap.getByRole('cell', { name: 'USUARIOS', exact: true })).toBeVisible();
    await tableWrap.evaluate(element => {
      element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      element.scrollLeft = element.scrollWidth - element.clientWidth;
    });
    await expect.poll(() => tableWrap.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    await captureReadable(header, 'table-right');
    await tableWrap.evaluate(element => { element.scrollLeft = 0; });
    await expect.poll(() => tableWrap.evaluate(element => element.scrollLeft)).toBe(0);
    await captureReadable(tableWrap.getByRole('columnheader', { name: 'Función' }), 'table-left');
    expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  });
}
