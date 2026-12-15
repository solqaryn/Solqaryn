import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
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
assert(env.CI === 'true' && env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' && env.GITHUB_REF === 'refs/heads/qa' && env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_RUN_ATTEMPT === '1' && env.GITHUB_WORKFLOW === 'QA - Lote 48 cobertura poblada LIVE');
assert(env.QA_LIVE_USERNAME && env.QA_LIVE_PASSWORD && /^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT || '') && Number(env.QA_LIVE_TENANT) <= 2147483647);
const tenant = env.QA_LIVE_TENANT, pair = JSON.parse(readFileSync(resolve(env.RUNNER_TEMP, 'qa48-identity.json'), 'utf8'));
assert(pair.head === env.GITHUB_SHA && pair.front === pair.head && /^[a-f0-9]{40}$/.test(pair.back));
const journalPath = resolve(env.RUNNER_TEMP, 'qa48-populated-journal.json');
const j = JSON.parse(readFileSync(journalPath, 'utf8'));
assert(j.head === pair.head && j.run === env.GITHUB_RUN_ID && j.tenant === Number(tenant) && Number.isSafeInteger(j.bankId) && j.bankId > 0);
assert(new RegExp('^QA48LIVE' + env.GITHUB_RUN_ID + '[a-f0-9]{16}$').test(j.marker));
assert.deepEqual(j.names, Array.from({ length: 11 }, (_, i) => j.marker + String(i + 1).padStart(2, '0')));
assert.deepEqual(j.attempted, []); assert.deepEqual(j.created, []);
function saveJournal() { writeFileSync(journalPath + '.tmp', JSON.stringify(j)); renameSync(journalPath + '.tmp', journalPath); }
const require = createRequire(resolve('frontend/package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const evidence = { head: pair.head, backend: pair.back, frontend: pair.front, checks: [], widths: 0, reads: 0, unexpectedWrites: 0, created: 0, edited: 0, result: 'FAIL' };
const mark = name => { evidence.checks.push(name); console.log('QA48_' + name + '=PASS'); };
const isApi = (r, p, m = 'GET') => { const u = new URL(r.url()); return u.origin === base && u.pathname === p && r.request().method() === m; };
const qa = (r, status = 200) => assert(r.status() === status && r.headers()['x-solqaryn-environment'] === 'QA');
const loginUrl = u => u.origin === base && u.pathname === '/login';
const widths = [320, 360, 375, 390, 412, 414, 430, 480, 768, 1024, 1280, 1440, 1920, 2048, 2400, 2560];
let stage = 'launch', allowedEdit = null, loginPosts = 0;
const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', acceptDownloads: false });
  await ctx.route('**/*', async route => {
    const r = route.request(), u = new URL(r.url()), m = r.method();
    if (u.origin === base && u.pathname === endpoint && m === 'GET') {
      evidence.reads++;
    }
    if (['GET', 'HEAD', 'OPTIONS'].includes(m)) { await route.continue(); return; }
    if (m === 'POST' && u.origin === base && ['/api/auth/login', '/api/auth/renovar'].includes(u.pathname)) {
      if (u.pathname === '/api/auth/login') loginPosts++;
      await route.continue(); return;
    }
    if (allowedEdit && m === 'PUT' && u.origin === base && u.pathname === endpoint + '/' + allowedEdit.id) {
      const h = await r.allHeaders(), body = r.postDataJSON();
      if (h.authorization?.startsWith('Bearer ') && h['x-empresa-id'] === tenant && body?.nombre === allowedEdit.name && Object.keys(body).join(',') === 'nombre') {
        const corr = allowedEdit.correlation; allowedEdit = null;
        await route.continue({ headers: { ...h, 'x-correlation-id': corr } }); return;
      }
    }
    evidence.unexpectedWrites++; await route.abort();
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(45000);
  const login = page.locator('app-login form[aria-labelledby="login-title"]');
  stage = 'anonymous';
  await page.goto(base + path, { waitUntil: 'domcontentloaded' }); await page.waitForURL(loginUrl); await expect(login).toBeVisible();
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
  assert(['Ver','Crear','Editar','Importar'].every(can) && Number.isSafeInteger(m.data?.usuarioId) && m.data.usuarioId > 0);
  await page.waitForURL(u => u.origin === base && u.pathname !== '/login'); j.actor = m.data.usuarioId; saveJournal(); mark('TENANT_AUTHORITY');
  stage = 'fixture-empty';
  const headers = { Authorization: 'Bearer ' + auth.data.token, 'X-Empresa-Id': tenant, 'Cache-Control': 'no-cache' };
  const initial = await ctx.request.get(base + endpoint + '?page=1&pageSize=50', { headers, maxRedirects: 0, timeout: 45000 });
  qa(initial); assert.equal(validatePage(await initial.json(), 1, 50), '0 de 0');
  stage = 'fixture-create';
  for (const name of j.names) {
    j.attempted.push(name); saveJournal();
    const correlation = name + '-create';
    const response = await ctx.request.post(base + endpoint, { headers: { ...headers, 'X-Correlation-ID': correlation }, data: { bancoId: j.bankId, nombre: name, numeroCuenta: name, moneda: 'HNL', saldoInicial: 0 }, maxRedirects: 0, maxRetries: 0, timeout: 45000 });
    qa(response, 201); const x = await response.json();
    assert(Number.isSafeInteger(x.id) && x.id > 0 && x.bancoId === j.bankId && x.nombre === name && x.numeroCuenta === name && x.moneda === 'HNL' && x.saldoInicial === 0 && x.estado === 1 && !j.created.some(c => c.id === x.id));
    j.created.push({ id: x.id, name }); saveJournal(); assert.equal(response.headers()['x-correlation-id'], correlation); evidence.created++;
  }
  assert.equal(evidence.created, 11); mark('SYNTHETIC_ACCOUNTS');

  const host = page.locator('app-cuentas-bancarias'), table = host.locator('table[aria-label="Tabla de cuentas bancarias"]');
  const rows = table.locator('tr').filter({ has: page.locator('button.action-view') });
  const paginator = host.locator('mat-paginator'), sizeSelect = paginator.getByRole('combobox');
  const search = host.getByRole('textbox', { name: 'Buscar cuentas por texto' });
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
  let d = await read('populated', () => page.goto(base + path, { waitUntil: 'domcontentloaded' }), 1, 50);
  assert(d.totalCount === 11 && d.items.every((x, i) => x.id === j.created[i].id && x.numeroCuenta === j.names[i] && x.saldoInicial === 0)); mark('POPULATED_LIST');
  stage = 'detail'; const first = rows.first(), item = d.items[0];
  await first.locator('button.action-view').click(); const dialog = page.getByRole('dialog');
  await expect(dialog.locator('h2')).toHaveText('Cuenta bancaria: ' + item.nombre); await expect(dialog.getByText('Informaci\u00f3n de solo lectura')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click(); await expect(dialog).toHaveCount(0); mark('DETAIL');
  stage = 'edit-open'; await first.locator('button.action-edit').click();
  const editor = host.getByRole('form', { name: 'Formulario de edici\u00f3n de cuenta bancaria' });
  const nameInput = editor.getByRole('textbox', { name: 'Nombre de la cuenta', exact: true });
  await expect(nameInput).toHaveValue(item.nombre);
  for (const label of ['N\u00famero de la cuenta', 'Moneda', 'ID de Banco', 'Saldo Inicial']) await expect(editor.locator('input[aria-label="' + label + '"]')).toHaveJSProperty('readOnly', true);
  const editedName = j.names[0] + '-EDIT', editCorrelation = j.names[0] + '-edit';
  await nameInput.fill(editedName); j.editAttempted = true; j.editId = item.id; saveJournal();
  allowedEdit = { id: item.id, name: editedName, correlation: editCorrelation };
  d = await read('edit-save', async () => {
    const [response] = await Promise.all([page.waitForResponse(r => isApi(r, endpoint + '/' + item.id, 'PUT'), { timeout: 45000 }), editor.getByRole('button', { name: 'Guardar cambios', exact: true }).click()]);
    qa(response, 204); assert.equal(response.headers()['x-correlation-id'], editCorrelation);
  }, 1, 50);
  assert(allowedEdit === null && d.totalCount === 11 && d.items[0].id === item.id && d.items[0].nombre === editedName && d.items[0].numeroCuenta === item.numeroCuenta);
  await expect(editor).toHaveCount(0);
  const persisted = await ctx.request.get(base + endpoint + '/' + item.id, { headers, maxRedirects: 0, timeout: 45000 }); qa(persisted); const updated = await persisted.json();
  assert(updated.id === item.id && updated.nombre === editedName && updated.numeroCuenta === item.numeroCuenta && updated.saldoInicial === 0); evidence.edited = 1; mark('EDIT_PERSISTED');
  stage = 'reconciliation'; await rows.first().getByRole('button', { name: 'Conciliar cuenta ' + editedName, exact: true }).click();
  await expect(host.locator('#conciliacion-title')).toBeVisible();
  await expect(host.getByRole('form', { name: 'Importar estado de cuenta' })).toBeVisible();
  await expect(host.getByRole('form', { name: 'Registrar coincidencia bancaria' })).toBeVisible();
  await host.getByRole('button', { name: 'Cerrar conciliaci\u00f3n', exact: true }).click(); await expect(host.locator('#conciliacion-title')).toHaveCount(0); mark('RECONCILIATION_FORMS');
  stage = 'pagination'; await expect(sizeSelect.locator('.mat-mdc-select-value-text')).toHaveText('50');
  d = await read('size10', () => choose(sizeSelect, '10', true), 1, 10);
  assert(d.totalCount === 11 && d.items.length === 10 && d.items.every((x,i) => x.id === j.created[i].id));
  const next = paginator.getByRole('button', { name: 'P\u00e1gina siguiente', exact: true }); await expect(next).toBeEnabled();
  const last = await read('page2', () => next.click(), 2, 10);
  assert(last.totalCount === 11 && last.items.length === 1 && last.items[0].id === j.created[10].id); await expect(next).toBeDisabled();
  d = await read('previous', () => paginator.getByRole('button', { name: 'P\u00e1gina anterior', exact: true }).click(), 1, 10);
  assert(d.items.length === 10 && d.items.every((x,i) => x.id === j.created[i].id)); mark('POPULATED_PAGINATION');
  stage = 'responsive-populated';
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect(search).toBeVisible(); await expect(table).toBeVisible(); await expect(paginator).toBeVisible(); await expect(rows).toHaveCount(10);
    await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth)).toBeLessThanOrEqual(2); evidence.widths++;
  }
  mark('POPULATED_RESPONSIVE');
  stage = 'logout'; await page.getByRole('button', { name: 'Cerrar sesi\u00f3n', exact: true }).click(); await page.waitForURL(loginUrl); await expect(login).toBeVisible(); mark('LOGOUT');
  assert(evidence.unexpectedWrites === 0 && evidence.widths === 16 && loginPosts === 1 && evidence.created === 11 && evidence.edited === 1);
  evidence.result = 'PASS'; await ctx.close();
} catch {
  evidence.failureStage = stage; console.error('QA48_POPULATED_FAILURE_STAGE=' + stage); process.exitCode = 1;
} finally {
  await browser.close(); writeFileSync(resolve(env.RUNNER_TEMP, 'qa48-populated-evidence.json'), JSON.stringify(evidence) + '\n');
}
