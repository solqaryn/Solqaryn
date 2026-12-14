import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { auditCssTextContrast } from './css-text-contrast';

// Real API/JWT and isolated MySQL 8.4. Never use route mocks for this suite.
const api = process.env['C0203_API_URL'];
const password = process.env['C0203_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !password)
  throw new Error('C0203_REQUIRES_ISOLATED_REAL_API');

async function login(request: APIRequestContext, username: string) {
  const response = await request.post(api + '/auth/login', { data: { nombreUsuario: username, password } });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  const s = body.data;
  expect(s.token.split('.')).toHaveLength(3);
  expect(s.nombreUsuario).toBe(username);
  return s;
}
async function browserSession(page: Page, s: {token: string; nombreUsuario: string; rol: unknown; expiraEn: string}) {
  await page.addInitScript(v => {
    localStorage.setItem('solqaryn_token', v.token);
    localStorage.setItem('solqaryn_user', v.nombreUsuario);
    localStorage.setItem('solqaryn_rol', String(v.rol));
    localStorage.setItem('solqaryn_expira_en', v.expiraEn);
    localStorage.removeItem('solqaryn_empresa_solicitada_id');
  }, s);
}
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 160; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate(el => el === document.activeElement)) {
      await expect(target).toBeFocused();
      expect(await target.evaluate(el => el.matches(':focus-visible'))).toBe(true);
      return;
    }
  }
  throw new Error('Control not reachable by actual Tab');
}
async function geometry(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const actual = await target.evaluate(el => {
    const r = el.getBoundingClientRect();
    const root = document.documentElement;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { width: r.width, height: r.height, visible: r.left >= -2 && r.right <= root.clientWidth + 2 &&
      r.top >= -2 && r.bottom <= innerHeight + 2 && (hit === el || el.contains(hit)),
      overflow: Math.max(root.scrollWidth, document.body.scrollWidth) - root.clientWidth };
  });
  expect(actual.width).toBeGreaterThan(0);
  expect(actual.height).toBeGreaterThan(0);
  expect(actual.visible).toBe(true);
  expect(actual.overflow).toBeLessThanOrEqual(2);
}
for (const width of [320, 390, 768, 1280, 1440]) {
  test('C02-03.M04.05 real reflow and keyboard ' + width, async ({ page, request }, info) => {
    await page.setViewportSize({width, height: 900});
    const s = await login(request, 'c0203_platform_only');
    const headers = { Authorization: 'Bearer ' + s.token };
    expect((await request.get(api + '/plataforma/sesion', { headers })).status()).toBe(200);
    await browserSession(page, s);
    let mutations = 0;
    page.on('request', req => { if (/\/plataforma\/gestion\//.test(req.url()) && !['GET','OPTIONS'].includes(req.method())) mutations++; });
    const directory = page.waitForResponse(r => new URL(r.url()).pathname === '/plataforma/empresas' && r.request().method() === 'GET');
    await page.goto('/plataforma');
    expect((await directory).status()).toBe(200);
    const panel = page.locator('app-plataforma-gestion-mvp');
    const select = panel.getByLabel('Empresa', { exact: true });
    await expect(select).toBeEnabled();
    await expect(select.locator('option[value="1"]')).toHaveText(/Activa/);
    await expect(select.locator('option[value="2"]')).toHaveText(/Activa/);
    await tabTo(page, select);
    await geometry(select);
    const onboarding = panel.getByLabel('Nombre de empresa (2–200 caracteres)', { exact: true });
    await expect(onboarding).toBeVisible();
    await geometry(onboarding);
    for (const control of [select, onboarding]) {
      expect(await control.evaluate(el => Array.from((el as HTMLInputElement).labels ?? []).some(l => l.textContent?.trim()))).toBe(true);
    }
    for (const id of ['1','2']) {
      await select.selectOption(id);
      const name = panel.getByLabel('Nombre comercial', { exact: true });
      await expect(name).toBeVisible();
      await geometry(name);
      expect(await name.evaluate(el => Array.from((el as HTMLInputElement).labels ?? []).some(l => l.textContent?.trim()))).toBe(true);
      const suspend = panel.getByRole('button', {name:'Suspender empresa',exact:true});
      await tabTo(page, suspend);
      await geometry(suspend);
      await page.keyboard.press('Enter');
      const group = panel.getByRole('group', {name:'Confirmación de estado empresarial'});
      const confirm = group.getByRole('button', {name:'Confirmar suspensión'});
      const cancel = group.getByRole('button', {name:'Cancelar'});
      await expect(group).toBeVisible();
      await tabTo(page, confirm);
      await geometry(confirm);
      await page.keyboard.press('Tab');
      await expect(cancel).toBeFocused();
      await geometry(cancel);
      const audit = await auditCssTextContrast(group);
      await info.attach('contrast-' + id, {body:JSON.stringify(audit),contentType:'application/json'});
      expect(audit.evaluados).toBeGreaterThan(0);
      expect(audit.fallos).toEqual([]);
      expect(audit.indeterminados).toEqual({});
      await page.screenshot({path:info.outputPath('confirm-' + id + '.png')});
      await page.keyboard.press('Enter');
      await expect(group).toHaveCount(0);
      await expect(suspend).toBeVisible();
    }
    expect(mutations).toBe(0);
    await page.screenshot({path:info.outputPath('final.png'),fullPage:true});
  });
}
for (const user of ['c0203_admin_a','c0203_admin_b']) {
  test('tenant administrator cannot access global lifecycle ' + user, async ({ page, request }) => {
    const s = await login(request, user);
    const headers = {Authorization:'Bearer ' + s.token};
    expect((await request.get(api + '/plataforma/sesion',{headers})).status()).toBe(403);
    expect((await request.get(api + '/plataforma/empresas',{headers})).status()).toBe(403);
    await browserSession(page,s);
    await page.goto('/plataforma');
    await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
    await expect(page.locator('app-plataforma-gestion-mvp')).toHaveCount(0);
  });
}
