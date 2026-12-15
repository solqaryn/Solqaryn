import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// C04-02.M04.02: isolated GitHub runner, actual signed JWT + HTTP + MySQL 8.4.
const api = process.env['C0402_API_URL'];
const password = process.env['C0402_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !password) {
  throw new Error('C0402_REQUIRES_ISOLATED_REAL_API');
}

async function session(page: Page, request: APIRequestContext, username: string, tenant: number) {
  const login = await request.post(api + '/auth/login', { data: { nombreUsuario: username, password } });
  expect(login.status()).toBe(200);
  const json = await login.json();
  expect(json.success).toBe(true);
  const s = json.data;
  expect(typeof s.token).toBe('string');
  expect(s.token.split('.')).toHaveLength(3);
  expect(typeof s.expiraEn).toBe('string');
  expect(s.nombreUsuario).toBe(username);
  await page.addInitScript((v: { token: string; user: string; role: string; expiry: string; tenant: string }) => {
    localStorage.setItem('solqaryn_token', v.token);
    localStorage.setItem('solqaryn_user', v.user);
    localStorage.setItem('solqaryn_rol', v.role);
    localStorage.setItem('solqaryn_expira_en', v.expiry);
    localStorage.setItem('solqaryn_empresa_solicitada_id', v.tenant);
  }, { token: s.token as string, user: username, role: String(s.rol), expiry: s.expiraEn as string, tenant: String(tenant) });
  return { Authorization: 'Bearer ' + String(s.token), 'X-Empresa-Id': String(tenant) };
}
const path = (tenant: number) => '/saas/tenants/' + tenant + '/suscripcion';
async function openSubscription(page: Page, tenant: number) {
  const read = page.waitForResponse(r => ['localhost', '127.0.0.1'].includes(new URL(r.url()).hostname) && new URL(r.url()).protocol === 'http:' && new URL(r.url()).port === '5005' && new URL(r.url()).pathname === path(tenant) && r.request().method() === 'GET');
  await page.goto('/configuracion');
  return await read;
}


/** Quarantine is an actual negative case, not a replacement for positive A/B.
 * This suite deliberately keeps the P0 middleware and the two real tenants.
 * If the quarantine policy changes, update the test only with approved evidence.
 */
async function expectQuarantine(response: { status(): number; json(): Promise<any>; headers(): Record<string, string> | Promise<Record<string, string>> }) {
  expect(response.status()).toBe(503);
  const body = await response.json();
  expect(body.success).toBe(false);
  expect(body.code).toBe('TENANT_DATA_ISOLATION_REQUIRED');
  expect(body).not.toHaveProperty('data');
  expect(JSON.stringify(body)).not.toMatch(/C0402A|C0402B/);
  expect((await response.headers())['cache-control']).toContain('no-store');
}

for (const tenant of [1, 2]) {
  test(`@quarantine tenant ${tenant}: error real, reintento GET y rechazo sin mutación`, async ({ page, request }) => {
    const headers = await session(page, request, tenant === 1 ? 'c0402_admin_a' : 'c0402_admin_b', tenant);
    await page.setViewportSize({ width: 390, height: 900 });
    let browserMutations = 0;
    page.on('request', req => {
      if (req.method() === 'POST' && /\/saas\/tenants\/\d+\/onboarding$/.test(new URL(req.url()).pathname)) browserMutations++;
    });
    const permission = await request.get(api + '/permisos/mis-permisos/empresa/' + tenant, { headers });
    expect(permission.status()).toBe(200);
    const projection = (await permission.json()).data;
    expect(projection.operacionMultiEmpresaRestringida).toBe(true);
    expect(projection.capacidadesHabilitadas).not.toContain('SaaSSubscription:Onboarding');
    expect(projection.capacidadesHabilitadas).not.toContain('Configuracion:Crear');
    await expectQuarantine(await openSubscription(page, tenant));
    const card = page.locator('.saas-card');
    const alert = card.getByRole('alert');
    const assertError = async () => {
      await expect(alert).toContainText('No se pudo cargar la suscripción del tenant.');
      await expect(card.getByRole('heading', { name: 'Este tenant aún no tiene una suscripción' })).toHaveCount(0);
      await expect(card.locator('.subscription, .onboarding-form')).toHaveCount(0);
      await expect(card).not.toContainText(/C0402A|C0402B/);
    };
    await assertError();
    const retry = alert.getByRole('button', { name: 'Reintentar' });
    await expect(retry).toBeVisible();
    const response = page.waitForResponse(r => {
      const url = new URL(r.url());
      return ['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol === 'http:' &&
        url.port === '5005' && url.pathname === path(tenant) && r.request().method() === 'GET';
    });
    await retry.press('Enter');
    await expectQuarantine(await response);
    await assertError();
    expect(browserMutations).toBe(0);
    await page.screenshot({ path: `test-results/c0402-quarantine-${tenant}.png` });
    const other = tenant === 1 ? 2 : 1;
    for (const selector of [tenant, other]) {
      await expectQuarantine(await request.get(api + path(other), { headers: { ...headers, 'X-Empresa-Id': String(selector) } }));
    }
    await expectQuarantine(await request.post(api + '/saas/tenants/' + tenant + '/onboarding', {
      headers: { ...headers, 'Idempotency-Key': 'c0402-quarantine-' + tenant },
      data: { planCodigo: tenant === 1 ? 'C0402A' : 'C0402B', inicioUtc: '2026-01-01T00:00:00Z' }
    }));
  });
}

test('A real: subscription and limits, B denied with A JWT even when selector stays A', async ({ page, request }) => {
  const headers = await session(page, request, 'c0402_admin_a', 1);
  await page.setViewportSize({ width: 390, height: 900 });
  const own = await openSubscription(page, 1);
  expect(own.status()).toBe(200);
  const body = await own.json();
  expect(body.success).toBe(true);
  expect(body.data.planCodigo).toBe('C0402A');
  expect(own.headers()['cache-control']).toContain('no-store');
  const limits = await request.get(api + '/saas/tenants/1/limites', { headers });
  expect(limits.status()).toBe(200);
  expect((await limits.json()).data.items).toEqual([{ clave: 'USUARIOS', valorMaximo: 7 }]);
  expect(limits.headers()['cache-control']).toContain('no-store');
  const entitlement = await request.get(api + '/saas/tenants/1/modulos/C0402_NO_EXISTE/entitlement', { headers });
  expect(entitlement.status()).toBe(200);
  expect((await entitlement.json()).data).toMatchObject({ planCodigo: 'C0402A', habilitado: false });
  for (const selector of ['2', 'invalid', '1,2']) {
    const invalid = await request.get(api + path(1), { headers: { ...headers, 'X-Empresa-Id': selector } });
    expect(invalid.status()).toBe(403);
  }
  const card = page.locator('.saas-card');
  await expect(card.getByRole('heading', { name: 'Plan C0402 A' })).toBeVisible();
  await expect(card.getByRole('row', { name: 'USUARIOS 7' })).toBeVisible();
  await expect(card.getByText('C0402B', { exact: true })).toHaveCount(0);
  await card.getByRole('heading', { name: 'Plan C0402 A' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/c0402-a-real.png' });
  for (const selector of ['1', '2']) {
    const denied = await request.get(api + path(2), { headers: { ...headers, 'X-Empresa-Id': selector } });
    expect(denied.status(), 'A cannot read B using a route or header selector').toBe(403);
    for (const suffix of ['limites', 'modulos/C0402_NO_EXISTE/entitlement']) {
      const other = await request.get(api + '/saas/tenants/2/' + suffix, {
        headers: { ...headers, 'X-Empresa-Id': selector }
      });
      expect(other.status()).toBe(403);
    }
    const crossWrite = await request.post(api + '/saas/tenants/2/onboarding', {
      headers: { ...headers, 'X-Empresa-Id': selector, 'Idempotency-Key': 'c0402-cross-a-' + selector },
      data: { planCodigo: 'C0402A', inicioUtc: '2026-01-01T00:00:00Z' }
    });
    expect(crossWrite.status()).toBe(403);
  }
  const anonymous = await request.get(api + path(1), { headers: { 'X-Empresa-Id': '1' } });
  expect(anonymous.status()).toBe(401);
});

test('B real: empty, actual onboarding, replay and conflict, B cannot read A', async ({ page, request }) => {
  const headers = await session(page, request, 'c0402_admin_b', 2);
  const permission = await request.get(api + '/permisos/mis-permisos/empresa/2', { headers });
  expect(permission.status()).toBe(200);
  const projection = (await permission.json()).data;
  expect(projection.permisos).toContain('Configuracion:Crear');
  expect(projection.capacidadesHabilitadas).toContain('SaaSSubscription:Onboarding');
  expect(projection.capacidadesHabilitadas).not.toContain('Configuracion:Crear');
  await page.setViewportSize({ width: 390, height: 900 });
  const empty = await openSubscription(page, 2);
  expect(empty.status()).toBe(404);
  const card = page.locator('.saas-card');
  await expect(card.getByRole('heading', { name: 'Este tenant aún no tiene una suscripción' })).toBeVisible();
  await expect(card.getByText('C0402A', { exact: true })).toHaveCount(0);
  await card.getByRole('heading', { name: 'Este tenant aún no tiene una suscripción' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/c0402-b-empty-real.png' });
  const endpoint = api + '/saas/tenants/2/onboarding';
  // C04-02.M04.04: real browser form and real backend mutation, not mock success.
  const form = card.getByRole('form', { name: 'Onboarding de suscripción' });
  const code = form.getByRole('textbox', { name: 'Código del plan' });
  const start = form.locator('input[formControlName="inicioLocal"]');
  const submit = form.getByRole('button', { name: 'Iniciar suscripción' });
  const sent: Array<{ key: string; data: { planCodigo: string; inicioUtc: string } }> = [];
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  const isOnboarding = (url: URL) => ['localhost', '127.0.0.1'].includes(url.hostname) &&
    url.protocol === 'http:' && url.port === '5005' && url.pathname === '/saas/tenants/2/onboarding';
  await page.route(isOnboarding, async route => {
    if (route.request().method() !== 'POST') { await route.continue(); return; }
    sent.push({ key: route.request().headers()['idempotency-key'] ?? '', data: route.request().postDataJSON() });
    const real = await route.fetch();
    await hold;
    await route.fulfill({ response: real });
  });
  await expect(submit).toBeDisabled();
  await code.fill('   ');
  await start.focus();
  await expect(form.getByText('El código no puede contener sólo espacios.')).toBeVisible();
  await expect(submit).toBeDisabled();
  expect(sent).toEqual([]);
  await code.fill(' c0402b ');
  await start.fill('2026-01-01T00:00');
  await expect(submit).toBeEnabled();
  await form.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/c0402-form-valid-real.png' });
  const firstPending = page.waitForResponse(r => isOnboarding(new URL(r.url())) && r.request().method() === 'POST');
  try {
    await submit.press('Enter');
    await expect.poll(() => sent.length).toBe(1);
    await expect(submit).toBeDisabled();
    await code.press('Enter');
    await expect(submit).toBeDisabled();
    expect(sent).toHaveLength(1);
  } finally { release(); }
  const first = await firstPending;
  expect(first.status()).toBe(200);
  await expect(page.getByText('Suscripción iniciada correctamente.', { exact: true })).toBeVisible();
  await expect(card.getByRole('heading', { name: 'Plan C0402 B' })).toBeVisible();
  expect(sent).toHaveLength(1);
  await page.unroute(isOnboarding);
  const { key, data } = sent[0];
  expect(key).toMatch(/^saas-ui-[a-zA-Z0-9-]+$/);
  expect(data.planCodigo).toBe('C0402B');
  expect(Number.isFinite(Date.parse(data.inicioUtc))).toBe(true);
  const keyHeaders = { ...headers, 'Idempotency-Key': key };
  const firstJson = await first.json();
  expect(firstJson.data.planCodigo).toBe('C0402B');
  expect(firstJson.data.id).toBeGreaterThan(0);
  const replay = await request.post(endpoint, { headers: keyHeaders, data });
  expect(replay.status()).toBe(200);
  expect((await replay.json()).data.id).toBe(firstJson.data.id);
  const conflict = await request.post(endpoint, { headers: keyHeaders, data: { ...data, planCodigo: 'C0402A' } });
  expect(conflict.status()).toBe(409);
  const read = await openSubscription(page, 2);
  expect(read.status()).toBe(200);
  expect((await read.json()).data.id).toBe(firstJson.data.id);
  await expect(card.getByRole('heading', { name: 'Plan C0402 B' })).toBeVisible();
  await expect(card.getByRole('row', { name: 'USUARIOS 19' })).toBeVisible();
  await expect(card.getByText('C0402A', { exact: true })).toHaveCount(0);
  await card.getByRole('heading', { name: 'Plan C0402 B' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/c0402-b-real.png' });
  for (const selector of ['1', '2']) {
    const denied = await request.get(api + path(1), { headers: { ...headers, 'X-Empresa-Id': selector } });
    expect(denied.status(), 'B cannot read A using a route or header selector').toBe(403);
  }
});

/** C04-02.M04.01: private route is functional, not a static card or alias.
 * Reuse actual A/B sessions after the existing onboarding and ledger oracles.
 */
for (const tenant of [1, 2]) {
  test(`C0402 route: tenant ${tenant} direct navigation and reload preserve verified context`, async ({ page, request }) => {
    await session(page, request, tenant === 1 ? 'c0402_admin_a' : 'c0402_admin_b', tenant);
    const ownCode = tenant === 1 ? 'C0402A' : 'C0402B';
    const otherCode = tenant === 1 ? 'C0402B' : 'C0402A';
    const card = page.locator('.saas-card');
    const mutations: string[] = [];
    page.on('request', req => {
      if (req.method() !== 'GET' && /\/saas\/tenants\//.test(new URL(req.url()).pathname)) mutations.push(req.method());
    });
    const assertOwn = async (response: Awaited<ReturnType<typeof openSubscription>>) => {
      expect(response.status()).toBe(200);
      expect((await response.json()).data.planCodigo).toBe(ownCode);
      await expect(page).toHaveURL(/\/configuracion(?:[?#].*)?$/);
      await expect(card.getByRole('heading', { name: tenant === 1 ? 'Plan C0402 A' : 'Plan C0402 B' })).toBeVisible();
      await expect(card.getByRole('row', { name: tenant === 1 ? 'USUARIOS 7' : 'USUARIOS 19' })).toBeVisible();
      await expect(card.getByText(otherCode, { exact: true })).toHaveCount(0);
    };
    await assertOwn(await openSubscription(page, tenant));
    const fresh = page.waitForResponse(r => {
      const url = new URL(r.url());
      return ['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol === 'http:' &&
        url.port === '5005' && url.pathname === path(tenant) && r.request().method() === 'GET';
    });
    await page.reload();
    await assertOwn(await fresh);
    expect(mutations).toEqual([]);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/c0402-route-reload-${tenant}.png` });
  });
}

test('C0402 route: unauthenticated browser cannot open private subscription', async ({ page }) => {
  const reads: string[] = [];
  page.on('request', req => {
    if (/\/saas\/tenants\//.test(new URL(req.url()).pathname)) reads.push(req.method());
  });
  await page.goto('/configuracion');
  await expect(page).toHaveURL(/\/login(?:[?#].*)?$/);
  await expect(page.locator('.saas-card')).toHaveCount(0);
  expect(reads).toEqual([]);
});

test('C0402 route: B JWT with foreign A tenant intent fails closed', async ({ page, request }) => {
  await session(page, request, 'c0402_admin_b', 1);
  const reads: string[] = [];
  page.on('request', req => {
    if (/\/saas\/tenants\//.test(new URL(req.url()).pathname)) reads.push(req.method());
  });
  await page.goto('/configuracion');
  await expect(page).toHaveURL(/\/login(?:[?#].*)?$/);
  await expect(page.locator('.saas-card')).toHaveCount(0);
  expect(reads).toEqual([]);
});

/** C04-02.M04.02: verify browser state separation on an authorized real session.
 * The held success and recovered GET are actual HTTP/MySQL responses. The
 * 404/429/500 responses are explicitly transport fault injection, not backend
 * integration evidence for generating those status codes.
 */
for (const [fault, message] of [
  [404, 'No se pudo localizar el recurso asociado.'],
  [429, 'Se alcanzó el límite de solicitudes.'],
  [500, 'No se pudo cargar la suscripción del tenant.']
] as const) {
  test(`C0402 transport state: ${fault} distinct from empty, loading and real recovery`, async ({ page, request }) => {
    await session(page, request, 'c0402_admin_a', 1);
    await page.setViewportSize({ width: 390, height: 900 });
    const card = page.locator('.saas-card');
    const isRead = (url: URL) => ['localhost', '127.0.0.1'].includes(url.hostname) &&
      url.protocol === 'http:' && url.port === '5005' && url.pathname === path(1);
    const mutations: string[] = [];
    page.on('request', req => {
      if (req.method() === 'POST' && /\/saas\/tenants\/\d+\/onboarding$/.test(new URL(req.url()).pathname)) mutations.push(req.method());
    });
    expect((await openSubscription(page, 1)).status()).toBe(200);
    await expect(card.getByRole('heading', { name: 'Plan C0402 A' })).toBeVisible();
    await expect(card.getByRole('row', { name: 'USUARIOS 7' })).toBeVisible();
    const before = card.getByRole('button', { name: 'Actualizar' });
    await before.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/c0402-transport-${fault}-before.png` });
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let intercepted = 0;
    await page.route(isRead, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      intercepted++;
      const real = await route.fetch();
      expect(real.status()).toBe(200);
      expect((await real.json()).data.planCodigo).toBe('C0402A');
      await hold;
      // Discard the real payload at the isolated browser transport boundary.
      const headers: Record<string, string> = { ...real.headers(), 'content-type': 'application/json', 'cache-control': 'no-store' };
      delete headers['content-length'];
      delete headers['content-encoding'];
      await route.fulfill({ status: fault, headers, json: { success: false, detail: 'C0402_TEST_TRANSPORT_FAULT' } });
    });
    const pending = page.waitForResponse(r => isRead(new URL(r.url())) && r.request().method() === 'GET' && r.status() === fault);
    try {
      await before.press('Enter');
      await expect(card.getByRole('status').filter({ hasText: 'Cargando plan y límites' })).toBeVisible();
      await expect(before).toBeDisabled();
      await expect(card.locator('.subscription, .onboarding-form')).toHaveCount(0);
      await expect(card.getByText('C0402A', { exact: true })).toHaveCount(0);
      await page.screenshot({ path: `test-results/c0402-transport-${fault}-loading.png` });
    } finally { release(); }
    await pending;
    const alert = card.getByRole('alert');
    await expect(alert).toContainText(message);
    await expect(card.locator('.subscription, .onboarding-form')).toHaveCount(0);
    await expect(card.getByRole('heading', { name: 'Este tenant aún no tiene una suscripción' })).toHaveCount(0);
    await expect(card.getByText('C0402A', { exact: true })).toHaveCount(0);
    const retry = alert.getByRole('button', { name: 'Reintentar' });
    await retry.scrollIntoViewIfNeeded();
    await retry.focus();
    await expect(retry).toBeFocused();
    await page.screenshot({ path: `test-results/c0402-transport-${fault}-error.png` });
    expect(intercepted).toBeGreaterThan(0);
    await page.unroute(isRead);
    const recovered = page.waitForResponse(r => isRead(new URL(r.url())) && r.request().method() === 'GET');
    await retry.press('Enter');
    const response = await recovered;
    expect(response.status()).toBe(200);
    expect((await response.json()).data.planCodigo).toBe('C0402A');
    await expect(card.getByRole('heading', { name: 'Plan C0402 A' })).toBeVisible();
    await expect(card.getByRole('row', { name: 'USUARIOS 7' })).toBeVisible();
    await expect(card.getByText('C0402B', { exact: true })).toHaveCount(0);
    await expect(card.getByRole('alert')).toHaveCount(0);
    expect(mutations).toEqual([]);
    await page.screenshot({ path: `test-results/c0402-transport-${fault}-recovered.png` });
  });
}


/** C04-02.M04.03: consume the institutional token contract and the existing
 * tenant-first allowlisted identity; no new theming endpoint or client grant. */
for (const tenant of [1, 2]) {
  test(`C0402 branding: tenant ${tenant} verified identity and institutional card tokens`, async ({ page, request }) => {
    const headers = await session(page, request, tenant === 1 ? 'c0402_admin_a' : 'c0402_admin_b', tenant);
    const ownName = tenant === 1 ? 'Empresa A efimera C04' : 'Empresa B efimera C04';
    const other = tenant === 1 ? 2 : 1;
    const foreignName = other === 1 ? 'Empresa A efimera C04' : 'Empresa B efimera C04';
    const endpoint = api + '/empresa-configuracion/tenant/';
    const identity = await request.get(endpoint + tenant, { headers });
    expect(identity.status()).toBe(200);
    const dto = await identity.json();
    expect(dto.success).toBe(true);
    expect(dto.data.empresaId).toBe(tenant);
    expect(dto.data.nombre).toBe(ownName);
    const denied = await request.get(endpoint + other, { headers });
    expect(denied.status()).toBe(403);
    expect(await denied.text()).not.toContain(foreignName);
    await page.setViewportSize({ width: 1280, height: 900 });
    expect((await openSubscription(page, tenant)).status()).toBe(200);
    const brand = page.locator('#main-sidebar .brand');
    await expect(brand.locator('span').first()).toHaveText(ownName);
    await expect(brand.locator('img.brand-logo')).toHaveAttribute('alt', ownName);
    await expect(brand).not.toContainText(foreignName);
    const card = page.locator('.saas-card');
    await expect(card.getByRole('heading', { name: 'Plan y suscripción' })).toBeVisible();
    await expect(card.getByRole('heading', { name: tenant === 1 ? 'Plan C0402 A' : 'Plan C0402 B' })).toBeVisible();
    await expect.poll(async () => await card.evaluate(el => {
      const root = getComputedStyle(document.documentElement);
      const probe = document.createElement('span');
      el.appendChild(probe);
      try {
        const normalized = (token: string) => {
          const value = root.getPropertyValue(token).trim();
          if (!value) throw new Error('Missing institutional token: ' + token);
          probe.style.color = value;
          return getComputedStyle(probe).color;
        };
        const cardStyle = getComputedStyle(el);
        const heading = el.querySelector('h2');
        const plan = el.querySelector('.subscription');
        if (!heading || !plan) throw new Error('Missing verified SaaS surface');
        return [
          cardStyle.color === normalized('--color-text'),
          cardStyle.backgroundColor === normalized('--color-surface'),
          getComputedStyle(heading).color === normalized('--color-heading'),
          getComputedStyle(plan).borderTopColor === normalized('--color-border')
        ];
      } finally { probe.remove(); }
    })).toEqual([true, true, true, true]);
    await card.getByRole('heading', { name: 'Plan y suscripción' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/c0402-branding-${tenant}.png` });
  });
}


/** C04-02.M04.06: independent progressive disclosure of actual responses.
 * Delays are deliberately controlled at the browser boundary, not a latency
 * benchmark. Every response body comes from the real isolated JWT/MySQL API.
 */
for (const tenant of [1, 2]) {
  test('C0402 progressive loading and local table scroll, tenant ' + tenant, async ({ page, request }) => {
    await session(page, request, tenant === 1 ? 'c0402_admin_a' : 'c0402_admin_b', tenant);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 900 });
    const card = page.locator('.saas-card');
    const plan = card.getByRole('heading', { name: tenant === 1 ? 'Plan C0402 A' : 'Plan C0402 B' });
    const ownRow = card.getByRole('row', { name: tenant === 1 ? 'USUARIOS 7' : 'USUARIOS 19' });
    const foreignCode = tenant === 1 ? 'C0402B' : 'C0402A';
    expect((await openSubscription(page, tenant)).status()).toBe(200);
    await expect(plan).toBeVisible();
    await expect(ownRow).toBeVisible();
    await expect(card.locator('.module-tile')).toHaveCount(4);
    await plan.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/c0402-progress-' + tenant + '-before.png', fullPage: true });

    const prefix = '/saas/tenants/' + tenant + '/';
    const isChild = (url: URL) => ['localhost', '127.0.0.1'].includes(url.hostname) &&
      url.protocol === 'http:' && url.port === '5005' &&
      (url.pathname === prefix + 'limites' ||
       (url.pathname.startsWith(prefix + 'modulos/') && url.pathname.endsWith('/entitlement')));
    let releaseLimits!: () => void;
    let releaseModules!: () => void;
    const holdLimits = new Promise<void>(resolve => { releaseLimits = resolve; });
    const holdModules = new Promise<void>(resolve => { releaseModules = resolve; });
    const observed = { limits: 0, modules: 0 };
    const mutations: string[] = [];
    page.on('request', req => {
      if (req.method() !== 'GET' && /\/saas\/tenants\//.test(new URL(req.url()).pathname)) mutations.push(req.method());
    });
    await page.route(isChild, async route => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      const limits = new URL(route.request().url()).pathname === prefix + 'limites';
      const real = await route.fetch();
      expect(real.status()).toBe(200);
      expect((await real.json()).success).toBe(true);
      if (limits) { observed.limits++; await holdLimits; }
      else { observed.modules++; await holdModules; }
      await route.fulfill({ response: real });
    });
    const refresh = card.getByRole('button', { name: 'Actualizar' });
    const limitsState = card.getByRole('status').filter({ hasText: 'Cargando límites' });
    const modulesState = card.getByRole('status').filter({ hasText: 'Verificando módulos del plan' });
    try {
      await refresh.press('Enter');
      await expect.poll(() => observed).toEqual({ limits: 1, modules: 4 });
      await expect(plan).toBeVisible();
      await expect(limitsState).toBeVisible();
      await expect(modulesState).toBeVisible();
      await expect(card.getByRole('button', { name: 'Filtrar' })).toBeDisabled();
      await expect(card.locator('.module-tile, .table-wrap')).toHaveCount(0);
      await expect(card.getByText(foreignCode, { exact: true })).toHaveCount(0);
      await page.screenshot({ path: 'test-results/c0402-progress-' + tenant + '-held.png', fullPage: true });
      releaseLimits();
      await expect(ownRow).toBeVisible();
      await expect(modulesState).toBeVisible();
      await expect(plan).toBeVisible();
      await expect(card.locator('.module-tile')).toHaveCount(0);
      await page.screenshot({ path: 'test-results/c0402-progress-' + tenant + '-limits.png', fullPage: true });
      releaseModules();
      await expect(card.locator('.module-tile')).toHaveCount(4);
      await expect(modulesState).toHaveCount(0);
      await expect(limitsState).toHaveCount(0);
    } finally {
      releaseLimits();
      releaseModules();
      await page.unroute(isChild);
    }
    expect(mutations).toEqual([]);
    for (const width of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(plan).toBeVisible();
      await expect(ownRow).toBeVisible();
      await expect(card.getByText(foreignCode, { exact: true })).toHaveCount(0);
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      const table = card.locator('.table-wrap');
      await expect(table).toBeVisible();
      if (width === 320) {
        const local = await table.evaluate(el => {
          const original = el.scrollLeft;
          el.scrollLeft = el.scrollWidth;
          const moved = el.scrollLeft;
          el.scrollLeft = original;
          return { moved, overflow: getComputedStyle(el).overflowX };
        });
        expect(local.moved).toBeGreaterThan(0);
        expect(['auto', 'scroll']).toContain(local.overflow);
      }
      await page.screenshot({ path: 'test-results/c0402-progress-' + tenant + '-' + width + '.png', fullPage: true });
    }
  });
}
