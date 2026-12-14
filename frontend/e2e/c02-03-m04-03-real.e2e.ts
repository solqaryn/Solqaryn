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
      // Do not scroll the focused target manually: this is the actual Tab position.
      await expect.poll(() => target.evaluate(el => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.width > 0 && r.height > 0 && r.left >= -2 && r.right <= innerWidth + 2 &&
          r.top >= -2 && r.bottom <= innerHeight + 2 && (hit === el || el.contains(hit));
      })).toBe(true);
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

const tokenNames = ['--color-primary','--color-primary-dark','--color-accent','--color-bg','--color-surface','--color-sidebar','--color-topbar','--color-heading','--color-button','--color-text','--color-text-muted','--color-success','--color-warning','--color-danger','--color-info','--color-on-primary','--color-on-sidebar','--color-on-danger','--color-on-success','--color-on-warning','--color-on-info','--color-primary-text','--color-success-text','--color-danger-text'];
async function platformTokens(page: Page) {
  return page.evaluate(names => names.map(name => ({ name, inline: document.documentElement.style.getPropertyValue(name), computed: getComputedStyle(document.documentElement).getPropertyValue(name).trim() })), tokenNames);
}
for (const width of [320, 390, 768, 1280, 1440]) {
  test('C02-03.M04.03 neutral platform identity and allowed tokens at '+width, async ({page,request},info) => {
    await page.setViewportSize({width,height:900});
    const s=await login(request,'c0203_platform_only');
    const headers={Authorization:'Bearer '+s.token};
    expect((await request.get(api+'/plataforma/sesion',{headers})).status()).toBe(200);
    await browserSession(page,s);
    const privateBrandReads: string[]=[];
    const mutations: string[]=[];
    page.on('request',r=>{
      const path=new URL(r.url()).pathname;
      if(/\/empresa-configuracion\/tenant\//.test(path)||/\/tema-visual(?:\/|$)/.test(path)) privateBrandReads.push(path);
      if(path.startsWith('/plataforma/gestion/')&&!['GET','OPTIONS'].includes(r.method())) mutations.push(path);
    });
    const directory=page.waitForResponse(r=>new URL(r.url()).pathname==='/plataforma/empresas'&&r.request().method()==='GET');
    await page.goto('/plataforma');
    expect((await directory).status()).toBe(200);
    const title=page.locator('#plataforma-title');
    const brand=page.locator('.plataforma > header.heading > .heading__text > span.eyebrow');
    await expect(title).toHaveText('Administración global');
    await expect(brand).toContainText('SOLQARYN');
    await expect(page.locator('.brand span').first()).toHaveText('SOLQARYN');
    const baseline=await platformTokens(page);
    expect(baseline.every(t=>t.inline==='')).toBe(true);
    await geometry(title);
    const audit=await auditCssTextContrast(title);
    expect(audit.evaluados).toBeGreaterThan(0);
    expect(audit.fallos).toEqual([]);
    expect(audit.indeterminados).toEqual({});
    await page.screenshot({path:info.outputPath('antes-marca-global.png')});
    // Synthetic stale presentation values only; authority and directory remain actual SQL/JWT.
    await page.evaluate(names=>{
      for(const name of names) document.documentElement.style.setProperty(name,'#ff00ff');
      localStorage.setItem('solqaryn_empresa_solicitada_id','2');
    },tokenNames);
    expect((await platformTokens(page)).every(t=>t.inline==='#ff00ff')).toBe(true);
    await page.getByRole('link',{name:'Consultar ciclo V5'}).click();
    await expect(title).toContainText('Ciclo V5');
    await expect.poll(()=>platformTokens(page)).toEqual(baseline);
    await expect(brand).toContainText('SOLQARYN');
    await page.getByRole('link',{name:'Administración',exact:true}).click();
    await expect(title).toHaveText('Administración global');
    const panel=page.locator('app-plataforma-gestion-mvp');
    const select=panel.getByLabel('Empresa',{exact:true});
    await expect(select).toBeEnabled();
    for(const id of ['1','2']){
      await select.selectOption(id);
      await expect(panel.getByLabel('Nombre comercial',{exact:true})).not.toHaveValue('');
      await expect(brand).toContainText('SOLQARYN');
      await expect.poll(()=>platformTokens(page)).toEqual(baseline);
    }
    const refresh=page.getByRole('button',{name:'Revalidar sesión',exact:true});
    await tabTo(page,refresh);
    await page.screenshot({path:info.outputPath('despues-foco-global.png')});
    await expect(refresh).toBeFocused();
    await expect(brand).toContainText('SOLQARYN');
    expect(privateBrandReads).toEqual([]);
    expect(mutations).toEqual([]);
    await info.attach('tokens-contraste',{body:JSON.stringify({width,baseline,audit,privateBrandReads,mutations}),contentType:'application/json'});
  });
}
for(const user of ['c0203_admin_a','c0203_admin_b']){
  test('C02-03.M04.03 tenant denied global identity and management '+user,async({page,request},info)=>{
    const s=await login(request,user),headers={Authorization:'Bearer '+s.token};
    expect((await request.get(api+'/plataforma/sesion',{headers})).status()).toBe(403);
    expect((await request.get(api+'/plataforma/empresas',{headers})).status()).toBe(403);
    await browserSession(page,s);
    await page.goto('/plataforma');
    await expect(page).toHaveURL(/\/login(?:[/?#]|$)/);
    await expect(page.locator('app-plataforma-gestion-mvp')).toHaveCount(0);
    await expect(page.locator('#plataforma-title')).toHaveCount(0);
    await page.screenshot({path:info.outputPath('tenant-denied.png')});
  });
}
