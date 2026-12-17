import { expect, test } from '@playwright/test';
import { auditQaUi02 } from './qa-ui02-audit';
import { FIXTURE_ENV } from './qa-route-fixtures';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const manifest: RouteFixtureManifest = JSON.parse(process.env[FIXTURE_ENV] ?? '{}');
const localApi = new Set(['http://127.0.0.1:5005','http://localhost:5005']);
const routes = ['/descuentos/1/editar', '/impuestos/1/editar'] as const;

for (const route of routes) {
  test('foco en móvil aislado: ' + route, async ({ page }) => {
    expect(process.env.CI).toBe('true');
    expect(process.env.GITHUB_REF).toBe('refs/heads/qa');
    expect(process.env.PHASE7_API_URL).toBe('http://127.0.0.1:5005');
    expect(process.env.PLAYWRIGHT_TEST_BASE_URL).toBe('http://127.0.0.1:4200');
    expect(process.env.ConnectionStrings__DefaultConnection).toMatch(/^Server=127[.]0[.]0[.]1;Port=3306;Database=solqaryn_qa_route_audit;/);
    const fixture = manifest[route];
    expect(fixture && 'url' in fixture, 'Registro previamente persistido solo en MySQL desechable').toBe(true);
    if (!fixture || !('url' in fixture)) throw new Error('Falta fixture local');
    expect(fixture.url).toMatch(/^\/(descuentos|impuestos)\/[1-9]\d*\/editar$/);
    let writes = 0;
    let localLoginAllowed = true;
    await page.route('**/*', async requestRoute => {
      const req = requestRoute.request();
      const u = new URL(req.url());
      if (localLoginAllowed && req.method()==='POST' && localApi.has(u.origin) && u.pathname==='/auth/login') {
        localLoginAllowed=false;
        return requestRoute.continue();
      }
      if (!['GET','HEAD','OPTIONS'].includes(req.method())) { writes++; return requestRoute.abort(); }
      if (u.origin !== 'http://127.0.0.1:4200' && !localApi.has(u.origin)) return requestRoute.abort();
      return requestRoute.continue();
    });
    await page.setViewportSize({ width:390, height:900 });
    await page.emulateMedia({ reducedMotion:'no-preference' });
    const username=process.env.PHASE7_ADMIN_USERNAME,password=process.env.PHASE7_ADMIN_PASSWORD;
    if(!username||!password)throw new Error('Faltan credenciales desechables del runner');
    page.on('requestfailed', r=>{
      const u=new URL(r.url());
      if(localApi.has(u.origin)&&u.pathname==='/auth/login')console.log('QAUI02_FISCAL_LOCAL_LOGIN request-failed');
    });
    await page.goto('/login');
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    await form.locator('input[autocomplete="username"]').fill(username);
    await form.locator('input[autocomplete="current-password"]').fill(password);
    const [auth]=await Promise.all([
      page.waitForResponse(r=>{
        const u=new URL(r.url());
        return localApi.has(u.origin)&&u.pathname==='/auth/login'&&r.request().method()==='POST';
      },{timeout:20000}),
      form.locator('button[type="submit"]').click()
    ]);
    console.log('QAUI02_FISCAL_LOCAL_LOGIN http='+auth.status());
    expect(auth.ok()).toBe(true);
    expect(localLoginAllowed).toBe(false);
    await page.waitForURL(u=>u.origin==='http://127.0.0.1:4200'&&u.pathname!=='/login');
    const doc = await page.goto(fixture.url, { waitUntil:'domcontentloaded' });
    expect(doc?.ok()).toBe(true);
    await expect(page).toHaveURL('http://127.0.0.1:4200' + fixture.url);
    const name = page.locator('#main-content [formcontrolname="nombre"]');
    await expect(name).toBeVisible();
    await expect(name).toBeEnabled();
    await expect(name).toHaveValue(/\S/);
    const report = await auditQaUi02(page);
    let focus = null;
    for (let step = 0; step < 100; step++) {
      await page.keyboard.press('Tab');
      if (!await name.evaluate(el => el === document.activeElement)) continue;
      const a11yName = await name.ariaSnapshot();
      focus = await name.evaluate(async el => {
        const sample = () => {
          const r = el.getBoundingClientRect();
          const x = r.x + r.width/2, y = r.y + r.height/2;
          const hit = document.elementFromPoint(x,y);
          const describe = (node: Element | null) => node ? {
            tag:node.localName, classes:[...node.classList].slice(0,5), position:getComputedStyle(node).position
          } : null;
          return {focusVisible:el.matches(':focus-visible'),unobscured:el===document.activeElement&&hit===el,
            hit:describe(hit),parent:describe(hit?.parentElement??null),
            area:describe(hit?.closest('header,nav,aside,main,[role="dialog"]')??null),
            rect:[r.left,r.top,r.right,r.bottom].map(Math.round),viewport:[innerWidth,innerHeight]};
        };
        const initial = sample();
        await new Promise(resolve => setTimeout(resolve,600));
        const settled = sample();
        await new Promise(resolve => setTimeout(resolve,700));
        return {...sample(),initial,settled};
      });
      focus = {...focus,named:/^\s*- textbox "[^"]+"/.test(a11yName)};
      break;
    }
    console.log('QAUI02_FISCAL_LOCAL '+JSON.stringify({route,width:390,focus,writes,findings:report.findings}));
    expect(writes).toBe(0);
    expect(report.findings).toEqual([]);
    expect(focus).toMatchObject({named:true,focusVisible:true,unobscured:true});
  });
}
