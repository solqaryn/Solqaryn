import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

function validatePage(d, number, size) {
  assert(d && d.page === number && d.pageSize === size);
  assert(Number.isSafeInteger(d.totalCount) && d.totalCount >= 0);
  assert(d.totalPages === Math.ceil(d.totalCount / size));
  assert(Array.isArray(d.items) && d.items.length === Math.max(0, Math.min(size, d.totalCount - (number - 1) * size)));
  assert(new Set(d.items.map(x => x.id)).size === d.items.length);
  assert(d.items.every(x => Number.isSafeInteger(x.id) && x.id > 0 && Number.isSafeInteger(x.bancoId) && x.bancoId > 0 && typeof x.nombre === 'string' && typeof x.numeroCuenta === 'string' && typeof x.moneda === 'string' && Number.isFinite(x.saldoInicial) && [1, 2].includes(x.estado)));
  return d.totalCount === 0 ? '0 de 0' : String((number - 1) * size + 1) + '\u2013' + String(Math.min(number * size, d.totalCount)) + ' de ' + String(d.totalCount);
}
if (process.argv[2] === '--self-test') {
  const item = { id: 1, bancoId: 1, nombre: 'Fixture', numeroCuenta: 'Fixture', moneda: 'HNL', saldoInicial: 0, estado: 1 };
  assert.equal(validatePage({ page: 1, pageSize: 25, totalCount: 0, totalPages: 0, items: [] }, 1, 25), '0 de 0');
  assert.equal(validatePage({ page: 1, pageSize: 25, totalCount: 1, totalPages: 1, items: [item] }, 1, 25), '1\u20131 de 1');
  assert.equal(validatePage({ page: 2, pageSize: 25, totalCount: 26, totalPages: 2, items: [item] }, 2, 25), '26\u201326 de 26');
  assert.throws(() => validatePage({ page: 1, pageSize: 25, totalCount: 2, totalPages: 1, items: [item, item] }, 1, 25));
  assert.throws(() => validatePage({ page: 1, pageSize: 25, totalCount: 1, totalPages: 0, items: [item] }, 1, 25));
  assert.throws(() => validatePage({ page: 1, pageSize: 25, totalCount: 1, totalPages: 1, items: [] }, 1, 25));
  console.log('QA48_CONTRACT_SELF_TEST=PASS');
  process.exit(0);
}

const env = process.env, base = 'https://solqarynqa-nu.vercel.app', path = '/cuentas-bancarias', endpoint = '/api/cuentas-bancarias';
assert(env.CI === 'true' && env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' && env.GITHUB_REF === 'refs/heads/qa' && env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_RUN_ATTEMPT === '1' && env.GITHUB_WORKFLOW === 'QA - Lote 48 verificacion bancaria LIVE');
assert(env.QA_LIVE_USERNAME && env.QA_LIVE_PASSWORD && /^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT || '') && Number(env.QA_LIVE_TENANT) <= 2147483647);
const tenant = env.QA_LIVE_TENANT, pair = JSON.parse(readFileSync(resolve(env.RUNNER_TEMP, 'qa48-identity.json'), 'utf8'));
assert(pair.head === env.GITHUB_SHA && pair.front === pair.head && /^[a-f0-9]{40}$/.test(pair.back));
const require = createRequire(resolve('frontend/package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const evidence = { head: pair.head, backend: pair.back, frontend: pair.front, checks: [], widths: 0, reads: 0, writes: 0, populated: false, create: false, edit: false, reconciliation: false, nextPage: false, result: 'FAIL' };
const mark = name => { evidence.checks.push(name); console.log('QA48_' + name + '=PASS'); };
const isApi = (r, p, m = 'GET') => { const u = new URL(r.url()); return u.origin === base && u.pathname === p && r.request().method() === m; };
const qa = (r, status = 200) => assert(r.status() === status && r.headers()['x-solqaryn-environment'] === 'QA');
const loginUrl = u => u.origin === base && u.pathname === '/login';
const widths = [320, 360, 375, 390, 412, 414, 430, 480, 768, 1024, 1280, 1440, 1920, 2048, 2400, 2560];
let stage = 'launch', abortNext = false, aborted = 0, loginPosts = 0;
const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', acceptDownloads: false });
  await ctx.route('**/*', async route => {
    const r = route.request(), u = new URL(r.url()), m = r.method();
    if (u.origin === base && u.pathname === endpoint && m === 'GET') {
      evidence.reads++;
      if (abortNext) { abortNext = false; aborted++; await route.abort('failed'); return; }
    }
    if (['GET', 'HEAD', 'OPTIONS'].includes(m)) { await route.continue(); return; }
    if (m === 'POST' && u.origin === base && ['/api/auth/login', '/api/auth/renovar'].includes(u.pathname)) {
      if (u.pathname === '/api/auth/login') loginPosts++;
      await route.continue(); return;
    }
    evidence.writes++; await route.abort();
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(45000);
  const login = page.locator('app-login form[aria-labelledby="login-title"]');
  stage = 'anonymous';
  qa(await ctx.request.get(base + endpoint + '?page=1&pageSize=50', { maxRedirects: 0 }), 401);
  await page.goto(base + path, { waitUntil: 'domcontentloaded' }); await page.waitForURL(loginUrl); await expect(login).toBeVisible();
  assert.equal(evidence.reads, 0); mark('ANONYMOUS');
  stage = 'login';
  await login.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
  await login.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
  const [authenticated] = await Promise.all([page.waitForResponse(r => isApi(r, '/api/auth/login', 'POST')), login.locator('button[type="submit"]').click()]);
  qa(authenticated); const auth = await authenticated.json();
  assert(auth.success === true && typeof auth.data?.token === 'string' && auth.data.token.trim() && Date.parse(auth.data.expiraEn) > Date.now());
  const enterprise = page.locator('#empresa-id'); await expect(enterprise).toBeVisible(); await enterprise.fill(tenant);
  const [membership, grants] = await Promise.all([page.waitForResponse(r => isApi(r, '/api/tenant-context/' + tenant), { timeout: 90000 }), page.waitForResponse(r => isApi(r, '/api/permisos/mis-permisos/empresa/' + tenant), { timeout: 90000 }), page.getByRole('button', { name: 'Entrar a la empresa', exact: true }).click()]);
  qa(membership); qa(grants); const m = await membership.json(), g = await grants.json();
  assert(m.success === true && String(m.data?.empresaId) === tenant && (await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success === true && typeof g.data?.esAdministrador === 'boolean' && Array.isArray(g.data?.permisos));
  const gh = await grants.request().allHeaders(); assert(gh.authorization?.startsWith('Bearer ') && gh['x-empresa-id'] === tenant);
  const can = a => g.data.esAdministrador || g.data.permisos.includes('Finanzas:' + a);
  assert(can('Ver')); await page.waitForURL(u => u.origin === base && u.pathname !== '/login'); mark('TENANT_PERMISSION');

  const host = page.locator('app-cuentas-bancarias'), table = host.locator('table[aria-label="Tabla de cuentas bancarias"]');
  const rows = table.locator('tr').filter({ has: page.locator('button.action-view') });
  const paginator = host.locator('mat-paginator'), sizeSelect = paginator.getByRole('combobox');
  const search = host.getByRole('textbox', { name: 'Buscar cuentas por texto' }), state = host.locator('mat-select[aria-label="Filtrar por estado"]');
  const clean = host.getByRole('button', { name: 'Limpiar filtros', exact: true });
  const normalize = s => String(s).trim().replace(/\s+/g, ' ');
  async function read(label, action, number, size, extra = {}) {
    stage = label + '-request';
    const query = { page: number, pageSize: size, ...extra };
    const [r] = await Promise.all([page.waitForResponse(r => {
      if (!isApi(r, endpoint)) return false;
      const p = new URL(r.url()).searchParams;
      return Object.entries(query).every(([k, v]) => p.get(k) === String(v)) && [...p.keys()].sort().join(',') === Object.keys(query).sort().join(',');
    }, { timeout: 90000 }), action()]);
    stage = label + '-http'; qa(r);
    const h = await r.request().allHeaders(); assert(h.authorization?.startsWith('Bearer ') && h['x-empresa-id'] === tenant);
    stage = label + '-contract'; const d = await r.json(), range = validatePage(d, number, size);
    stage = label + '-render'; await expect(table).toBeVisible(); await expect(host.locator('.loading-shade')).toHaveCount(0); await expect(host.locator('.error-alert')).toHaveCount(0); await expect(rows).toHaveCount(d.items.length);
    if (!d.items.length) await expect(table.locator('.empty-cell [role="status"]')).toHaveText('No se encontraron cuentas bancarias.');
    else await expect.poll(() => rows.evaluateAll(rs => rs.map(r => Array.from(r.querySelectorAll('td')).slice(0, 4).map(c => (c.textContent || '').trim().replace(/\s+/g, ' '))))).toEqual(d.items.map(x => [x.nombre, x.numeroCuenta, x.moneda, x.estado === 1 ? 'Activa' : 'Inactiva'].map(normalize)));
    stage = label + '-paginator'; await expect(paginator.locator('.mat-mdc-paginator-page-size-label')).toHaveText('Registros por p\u00e1gina'); await expect(paginator.locator('.mat-mdc-paginator-range-label')).toHaveText(range);
    return d;
  }
  async function choose(select, label, keyboard = false) {
    await expect(select).toHaveAttribute('aria-disabled', 'false');
    if (keyboard) { await select.focus(); await expect(select).toBeFocused(); await select.press('Enter'); }
    else await select.locator('.mat-mdc-select-trigger').click();
    await expect(select).toHaveAttribute('aria-expanded', 'true');
    const id = await select.getAttribute('aria-controls'); assert(id);
    const panel = page.getByRole('listbox').and(page.locator('.mat-mdc-select-panel'));
    await expect(panel).toHaveCount(1); await expect(panel).toHaveAttribute('id', id);
    await panel.getByRole('option', { name: label, exact: true }).click();
    await expect(panel).toBeHidden();
  }
  let d = await read('list', () => page.goto(base + path, { waitUntil: 'domcontentloaded' }), 1, 50);
  await expect(host.getByRole('heading', { name: 'Cuentas bancarias', exact: true })).toBeVisible(); mark('LIST');
  stage = 'forms';
  const newButton = host.getByRole('button', { name: 'Nueva Cuenta', exact: true });
  if (can('Crear')) {
    await newButton.click(); const editor = host.getByRole('form', { name: 'Formulario de nueva cuenta bancaria' });
    await expect(editor).toBeVisible(); await expect(editor.getByRole('button', { name: 'Guardar Cuenta' })).toBeDisabled();
    await host.getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(editor).toHaveCount(0); evidence.create = true;
  } else await expect(newButton).toHaveCount(0);
  if (d.items.length) {
    evidence.populated = true; const first = rows.first(), item = d.items[0];
    await first.locator('button.action-view').click(); const dialog = page.getByRole('dialog');
    await expect(dialog.locator('h2')).toHaveText('Cuenta bancaria: ' + item.nombre); await expect(dialog.getByText('Informaci\u00f3n de solo lectura')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click(); await expect(dialog).toHaveCount(0);
    const edit = first.locator('button.action-edit');
    if (can('Editar')) {
      await edit.click(); const editor = host.getByRole('form', { name: 'Formulario de edici\u00f3n de cuenta bancaria' });
      await expect(editor.getByRole('textbox', { name: 'Nombre de la cuenta' })).toHaveValue(item.nombre); await expect(editor.getByRole('textbox', { name: 'N\u00famero de la cuenta' })).toHaveJSProperty('readOnly', true);
      await host.getByRole('button', { name: 'Cancelar edici\u00f3n' }).click(); await expect(editor).toHaveCount(0); evidence.edit = true;
    } else await expect(edit).toHaveCount(0);
    const recon = first.getByRole('button', { name: 'Conciliar cuenta ' + item.nombre, exact: true });
    if (can('Importar') || can('Crear')) {
      await recon.click(); await expect(host.locator('#conciliacion-title')).toBeVisible();
      await expect(host.getByRole('form', { name: 'Importar estado de cuenta' })).toHaveCount(can('Importar') ? 1 : 0);
      await expect(host.getByRole('form', { name: 'Registrar coincidencia bancaria' })).toHaveCount(can('Crear') ? 1 : 0);
      await host.getByRole('button', { name: 'Cerrar conciliaci\u00f3n' }).click(); await expect(host.locator('#conciliacion-title')).toHaveCount(0); evidence.reconciliation = true;
    } else await expect(recon).toHaveCount(0);
  }
  mark('FORMS_AUTHORITY');
  stage = 'pagination'; await expect(sizeSelect.locator('.mat-mdc-select-value-text')).toHaveText('50');
  d = await read('pagination25', () => choose(sizeSelect, '25'), 1, 25);
  await expect(sizeSelect.locator('.mat-mdc-select-value-text')).toHaveText('25');
  const next = paginator.getByRole('button', { name: 'P\u00e1gina siguiente', exact: true });
  if (d.totalPages > 1) {
    await read('next', () => next.click(), 2, 25); evidence.nextPage = true;
    await read('previous', () => paginator.getByRole('button', { name: 'P\u00e1gina anterior', exact: true }).click(), 1, 25);
  } else await expect(next).toBeDisabled();
  await read('pagination50', () => choose(sizeSelect, '50', true), 1, 50);
  await expect(sizeSelect.locator('.mat-mdc-select-value-text')).toHaveText('50'); mark('PAGINATION');
  const term = 'QA48NO' + env.GITHUB_RUN_ID + 'ZZ';
  const empty = await read('search', () => search.fill(term), 1, 50, { searchTerm: term }); assert.equal(empty.totalCount, 0);
  await read('clear-search', () => clean.click(), 1, 50);
  const active = await read('active', () => choose(state, 'Activa'), 1, 50, { estado: 1 }); assert(active.items.every(x => x.estado === 1));
  const inactive = await read('inactive', () => choose(state, 'Inactiva'), 1, 50, { estado: 2 }); assert(inactive.items.every(x => x.estado === 2));
  await read('clear-state', () => clean.click(), 1, 50); mark('FILTERS');
  stage = 'transport'; abortNext = true; await search.fill(term); await expect(host.locator('.error-alert')).toBeVisible(); await expect(rows).toHaveCount(0); assert.equal(aborted, 1);
  await read('retry', () => host.getByRole('button', { name: 'Reintentar consulta' }).click(), 1, 50, { searchTerm: term });
  await read('restore', () => clean.click(), 1, 50); mark('TRANSPORT_RECOVERY');
  stage = 'responsive';
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect(search).toBeVisible(); await expect(table).toBeVisible(); await expect(paginator).toBeVisible();
    await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    evidence.widths++;
  }
  mark('RESPONSIVE');
  stage = 'logout'; await page.getByRole('button', { name: 'Cerrar sesi\u00f3n', exact: true }).click(); await page.waitForURL(loginUrl); await expect(login).toBeVisible();
  const reads = evidence.reads; await page.goto(base + path, { waitUntil: 'domcontentloaded' }); await page.waitForURL(loginUrl); await expect(login).toBeVisible(); assert.equal(evidence.reads, reads); mark('LOGOUT');
  assert(evidence.writes === 0 && evidence.widths === 16 && loginPosts === 1 && evidence.reads >= 10);
  evidence.result = 'PASS'; await ctx.close();
} catch {
  evidence.failureStage = stage; console.error('QA48_FAILURE_STAGE=' + stage); process.exitCode = 1;
} finally {
  await browser.close(); writeFileSync(resolve(env.RUNNER_TEMP, 'qa48-evidence.json'), JSON.stringify(evidence) + '\n');
}
