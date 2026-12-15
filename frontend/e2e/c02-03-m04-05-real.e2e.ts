import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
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
    await expect(panel).toBeVisible();
    // A focus that is logically active must not await smooth document scrolling.
    // Keep the existing real Tab / geometry / hit-test assertions below.
    await expect.poll(() => page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return { scroll: root.scrollBehavior, padding: root.scrollPaddingBlockStart };
    })).toEqual({scroll: 'auto', padding: '80px'});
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


// Positive empty page: actual pagination requested by the browser, with the
// isolated CI database changing between two real HTTP reads. No fabricated response.
test('empty authorized SQL page: readable status and no stale company', async ({page, request}, info) => {
  const container = process.env['C0203_MYSQL_CONTAINER'];
  const schema = 'solqaryn_c0203_real_ci';
  if (process.env['GITHUB_ACTIONS'] !== 'true' || !container ||
      !/^[a-f0-9]{12,64}$/.test(container) ||
      !process.env['ConnectionStrings__DefaultConnection']?.startsWith('Server=127.0.0.1;Port=3306;Database=' + schema + ';'))
    throw new Error('C0203_EMPTY_PAGE_REQUIRES_EPHEMERAL_MYSQL_SERVICE');
  const sql = (statement: string) => execFileSync('docker', ['exec', container, 'mysql',
    '-uroot', '-proot', schema, '-Nse', statement], {encoding:'utf8'}).trim();
  expect(sql('SELECT DATABASE()')).toBe(schema);
  const ids = Array.from({length:25}, (_, i) => 700001 + i);
  const names = ids.map(id => "'ZZZ C0203 temporary page " + id + "'");
  const owned = 'Id IN (' + ids.join(',') + ') AND Nombre IN (' + names.join(',') + ')';
  expect(sql('SELECT COUNT(*) FROM Empresas WHERE Id IN (' + ids.join(',') +
    ') OR Nombre IN (' + names.join(',') + ')')).toBe('0');
  const s = await login(request, 'c0203_platform_only');
  const baseline = await request.get(api + '/plataforma/empresas?pagina=1&tamano=25',
    {headers:{Authorization:'Bearer ' + s.token}});
  expect(baseline.status()).toBe(200);
  const before = (await baseline.json()).data;
  expect(before.pagina).toBe(1);
  expect(before.tamano).toBe(25);
  expect(before.total).toBeGreaterThanOrEqual(2);
  expect(before.total).toBeLessThanOrEqual(25);
  expect(before.items.map((x: {id:number}) => x.id)).toEqual(expect.arrayContaining([1,2]));
  let seeded = false;
  let mutations = 0;
  page.on('request', req => {
    if (/\/plataforma\/gestion\//.test(req.url()) && !['GET','OPTIONS'].includes(req.method())) mutations++;
  });
  try {
    const values = ids.map((id,i) => '(' + id + ',' + names[i] + ',TRUE,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))');
    sql('INSERT INTO Empresas (Id,Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ' + values.join(','));
    seeded = true;
    expect(sql('SELECT COUNT(*) FROM Empresas WHERE ' + owned)).toBe('25');
    await page.setViewportSize({width:320,height:900});
    await browserSession(page,s);
    const first = page.waitForResponse(r => new URL(r.url()).pathname === '/plataforma/empresas' &&
      new URL(r.url()).searchParams.get('pagina') === '1' && r.request().method() === 'GET');
    await page.goto('/plataforma');
    const firstResult = await first;
    expect(firstResult.status()).toBe(200);
    const firstBody = (await firstResult.json()).data;
    expect(firstBody.pagina).toBe(1);
    expect(firstBody.tamano).toBe(25);
    expect(firstBody.total).toBe(before.total + 25);
    expect(firstBody.items).toHaveLength(25);
    const card = page.locator('mat-card[aria-label="Directorio de empresas"]');
    await expect(card.getByRole('table',{name:'Empresas registradas'})).toBeVisible();
    const next = card.getByRole('button',{name:'Siguiente',exact:true});
    await expect(next).toBeEnabled();
    // Model concurrent removal before the user requests the next page.
    // Delete exclusively the 25 rows created by this test in the disposable service.
    sql('DELETE FROM Empresas WHERE ' + owned);
    expect(sql('SELECT COUNT(*) FROM Empresas WHERE ' + owned)).toBe('0');
    seeded = false;
    const second = page.waitForResponse(r => new URL(r.url()).pathname === '/plataforma/empresas' &&
      new URL(r.url()).searchParams.get('pagina') === '2' && r.request().method() === 'GET');
    await next.click();
    const result = await second;
    expect(result.status()).toBe(200);
    const body = await result.json();
    expect(body.success).toBe(true);
    expect(body.data.pagina).toBe(2);
    expect(body.data.tamano).toBe(25);
    expect(body.data.items).toEqual([]);
    expect(body.data.total).toBe(before.total);
    const empty = card.getByText('No hay empresas para mostrar.', {exact:true});
    await expect(empty).toBeVisible();
    await expect(card.getByRole('table',{name:'Empresas registradas'})).toHaveCount(0);
    const panel = page.locator('app-plataforma-gestion-mvp');
    await expect(panel.locator('#empresa-gestion option[value="1"]')).toHaveCount(0);
    await expect(panel.locator('#empresa-gestion option[value="2"]')).toHaveCount(0);
    await expect(panel.getByRole('button',{name:'Suspender empresa',exact:true})).toHaveCount(0);
    await geometry(empty);
    expect(mutations).toBe(0);
    await page.screenshot({path:info.outputPath('empty-actual-sql-page.png'),fullPage:true});
  } finally {
    if (seeded) {
      sql('DELETE FROM Empresas WHERE ' + owned);
      expect(sql('SELECT COUNT(*) FROM Empresas WHERE ' + owned)).toBe('0');
    }
  }
});

// Negative: a genuine response for a different page must be rejected,
// not rendered as a successful empty directory. Preserve the original transport injection.
test('mismatched response page: fail closed and no stale company', async ({page, request}, info) => {
  await page.setViewportSize({width:320,height:900});
  const s = await login(request, 'c0203_platform_only');
  await browserSession(page,s);
  let rerouted = false;
  await page.route(/\/plataforma\/empresas(?:\?|$)/, async route => {
    const req = route.request();
    const u = new URL(req.url());
    if (!rerouted && req.method() === 'GET' && u.port === '5005' &&
        ['127.0.0.1','localhost'].includes(u.hostname)) {
      rerouted = true;
      u.searchParams.set('pagina','100000');
      await route.continue({url:u.toString()});
    } else await route.continue();
  });
  const response = page.waitForResponse(r => new URL(r.url()).pathname === '/plataforma/empresas' && r.request().method() === 'GET');
  await page.goto('/plataforma');
  const result = await response;
  expect(result.status()).toBe(200);
  const body = await result.json();
  expect(body.data.items).toEqual([]);
  expect(body.data.total).toBeGreaterThanOrEqual(2); // empty page, not an empty database
  expect(rerouted).toBe(true);
  const card = page.locator('mat-card[aria-label="Directorio de empresas"]');
  expect(body.data.pagina).toBe(100000);
  const error = card.getByRole('alert');
  await expect(error).toBeVisible();
  await expect(card.getByRole('table',{name:'Empresas registradas'})).toHaveCount(0);
  const panel = page.locator('app-plataforma-gestion-mvp');
  await expect(panel.locator('#empresa-gestion option[value="1"]')).toHaveCount(0);
  await expect(panel.locator('#empresa-gestion option[value="2"]')).toHaveCount(0);
  await expect(panel.getByRole('button',{name:'Suspender empresa',exact:true})).toHaveCount(0);
  await geometry(error);
  await page.screenshot({path:info.outputPath('mismatched-page-rejected.png'),fullPage:true});
});

// Failure injected at the browser transport boundary only. Authentication,
// successful retry and all returned data remain real HTTP/MySQL.
test('transport failure: no stale tenant actions, accessible recovery via actual GET', async ({page,request},info) => {
  await page.setViewportSize({width:320,height:900});
  const s = await login(request,'c0203_platform_only');
  await browserSession(page,s);
  let injected = false;
  let mutations = 0;
  page.on('request',r => {
    if (/\/plataforma\/gestion\//.test(r.url()) && !['GET','OPTIONS'].includes(r.method())) mutations++;
  });
  await page.route(/\/plataforma\/empresas(?:\?|$)/,async route => {
    if (!injected && route.request().method() === 'GET') {
      injected = true;
      await route.abort('failed');
    } else await route.continue();
  });
  await page.goto('/plataforma');
  const card = page.locator('mat-card[aria-label="Directorio de empresas"]');
  const error = card.getByRole('alert');
  await expect(error).toBeVisible();
  expect(injected).toBe(true);
  const panel=page.locator('app-plataforma-gestion-mvp');
  await expect(panel.getByLabel('Empresa',{exact:true})).toBeDisabled();
  await expect(panel.getByRole('button',{name:'Suspender empresa',exact:true})).toHaveCount(0);
  const retry=card.getByRole('button',{name:'Reintentar',exact:true});
  await tabTo(page,retry);
  await geometry(retry);
  await page.screenshot({path:info.outputPath('transport-error-focus.png')});
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/plataforma/empresas'&&r.request().method()==='GET');
  await page.keyboard.press('Enter');
  expect((await response).status()).toBe(200);
  await expect(error).toHaveCount(0);
  await expect(card.getByRole('table',{name:'Empresas registradas'})).toBeVisible();
  await expect(panel.locator('#empresa-gestion option[value="1"]')).toHaveCount(1);
  await expect(panel.locator('#empresa-gestion option[value="2"]')).toHaveCount(1);
  expect(mutations).toBe(0);
  await page.screenshot({path:info.outputPath('transport-recovery.png'),fullPage:true});
});

test('anonymous real HTTP denied and no lifecycle surface', async ({page,request}) => {
  expect((await request.get(api+'/plataforma/empresas')).status()).toBe(401);
  await page.goto('/plataforma');
  await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
  await expect(page.locator('app-plataforma-gestion-mvp')).toHaveCount(0);
});


// C02-03.M04.01: prove the existing functional surface actually persists the
// supported state transitions. No route interception, new permissions or
// archive/delete semantics. Only the disposable CI database and seeded A/B.
test('C02-03.M04.01 real browser suspension and reactivation preserve tenant B', async ({page,request},info) => {
  if (process.env['GITHUB_ACTIONS'] !== 'true' ||
      !process.env['C0203_MYSQL_CONTAINER'] ||
      !process.env['ConnectionStrings__DefaultConnection']?.startsWith(
        'Server=127.0.0.1;Port=3306;Database=solqaryn_c0203_real_ci;'))
    throw new Error('C0203_LIFECYCLE_REQUIRES_EPHEMERAL_MYSQL_SERVICE');
  const s = await login(request,'c0203_platform_only');
  const headers = {Authorization:'Bearer '+s.token};
  const statePath = '/plataforma/gestion/empresas/1/estado';
  const directoryPath = '/plataforma/empresas';
  type Company = {id:number; nombre:string; activa:boolean};
  async function readPair() {
    const result = await request.get(api+directoryPath+'?pagina=1&tamano=25',{headers});
    expect(result.status()).toBe(200);
    const body = await result.json();
    expect(body.success).toBe(true);
    const items = body.data.items as Company[];
    const a = items.find(x=>x.id===1), b = items.find(x=>x.id===2);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    return {a:a!, b:b!};
  }
  const initial = await readPair();
  expect(initial.a.activa).toBe(true);
  expect(initial.b.activa).toBe(true);
  for (const username of ['c0203_admin_a','c0203_admin_b']) {
    const actor = await login(request,username);
    const denied = await request.put(api+statePath,{
      headers:{Authorization:'Bearer '+actor.token},data:{activa:false}
    });
    expect(denied.status()).toBe(403);
    expect(await readPair()).toEqual(initial);
  }
  await page.setViewportSize({width:1280,height:900});
  await browserSession(page,s);
  const writes: {path:string; activa:unknown}[] = [];
  page.on('request',r=>{
    const p = new URL(r.url()).pathname;
    if(r.method()==='PUT' && p.startsWith('/plataforma/gestion/empresas/') && p.endsWith('/estado'))
      writes.push({path:p,activa:r.postDataJSON()?.activa});
  });
  const first=page.waitForResponse(r=>new URL(r.url()).pathname===directoryPath && r.request().method()==='GET');
  await page.goto('/plataforma');
  expect((await first).status()).toBe(200);
  const panel=page.locator('app-plataforma-gestion-mvp');
  const select=panel.getByLabel('Empresa',{exact:true});
  async function transition(active:boolean) {
    await expect(select).toBeEnabled();
    await select.selectOption('1');
    const action=panel.getByRole('button',{name:active?'Reactivar empresa':'Suspender empresa',exact:true});
    await expect(action).toBeVisible();
    await action.click();
    const group=panel.getByRole('group',{name:'Confirmación de estado empresarial'});
    const confirm=group.getByRole('button',{name:active?'Confirmar reactivación':'Confirmar suspensión',exact:true});
    await expect(confirm).toBeEnabled();
    const put=page.waitForResponse(r=>new URL(r.url()).pathname===statePath && r.request().method()==='PUT');
    const fresh=page.waitForResponse(r=>new URL(r.url()).pathname===directoryPath && r.request().method()==='GET');
    await confirm.click();
    const response=await put;
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toMatchObject({id:1,activa:active});
    expect((await fresh).status()).toBe(200);
    await expect(group).toHaveCount(0);
    await expect(select.locator('option[value="1"]')).toHaveText(active?/Activa/:/Inactiva|Suspendida/);
    const current=await readPair();
    expect(current.a).toMatchObject({...initial.a,activa:active});
    expect(current.b).toEqual(initial.b);
    await page.screenshot({path:info.outputPath(active?'reactivada.png':'suspendida.png'),fullPage:true});
  }
  await transition(false);
  // Repeated authorized request must converge without changing the other tenant.
  const repeated=await request.put(api+statePath,{headers,data:{activa:false}});
  expect(repeated.status()).toBe(200);
  expect((await repeated.json()).data).toMatchObject({id:1,activa:false});
  expect((await readPair()).b).toEqual(initial.b);
  await transition(true);
  expect(await readPair()).toEqual(initial);
  expect(writes).toEqual([{path:statePath,activa:false},{path:statePath,activa:true}]);
});


// C02-03.M04.04: real form navigation and single action while the genuine
// lifecycle request is pending. Only the timing is controlled; no response
// or authorization is fabricated.
test('C02-03.M04.04 validates form and prevents duplicate real lifecycle action', async ({page,request},info) => {
  if (process.env['GITHUB_ACTIONS'] !== 'true' ||
      !process.env['C0203_MYSQL_CONTAINER'] ||
      !process.env['ConnectionStrings__DefaultConnection']?.startsWith(
        'Server=127.0.0.1;Port=3306;Database=solqaryn_c0203_real_ci;'))
    throw new Error('C0203_LIFECYCLE_REQUIRES_EPHEMERAL_MYSQL_SERVICE');
  const s=await login(request,'c0203_platform_only');
  const headers={Authorization:'Bearer '+s.token};
  const statePath='/plataforma/gestion/empresas/1/estado';
  const directoryPath='/plataforma/empresas';
  type Company={id:number;nombre:string;activa:boolean};
  async function readPair() {
    const response=await request.get(api+directoryPath+'?pagina=1&tamano=25',{headers});
    expect(response.status()).toBe(200);
    const body=await response.json();
    expect(body.success).toBe(true);
    const items=body.data.items as Company[];
    const a=items.find(x=>x.id===1), b=items.find(x=>x.id===2);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    return {a:a!,b:b!};
  }
  const initial=await readPair();
  expect(initial.a.activa).toBe(true);
  expect(initial.b.activa).toBe(true);
  await page.setViewportSize({width:1280,height:900});
  await browserSession(page,s);
  const writes:{path:string;activa:unknown}[]=[];
  page.on('request',r=>{
    const p=new URL(r.url()).pathname;
    if(p.startsWith('/plataforma/gestion/') && !['GET','OPTIONS'].includes(r.method()))
      writes.push({path:p,activa:r.postDataJSON()?.activa});
  });
  const first=page.waitForResponse(r=>new URL(r.url()).pathname===directoryPath && r.request().method()==='GET');
  await page.goto('/plataforma');
  expect((await first).status()).toBe(200);
  const panel=page.locator('app-plataforma-gestion-mvp');
  const name=panel.getByLabel('Nombre de empresa (2–200 caracteres)',{exact:true});
  const next=panel.getByRole('button',{name:'Continuar al administrador',exact:true});
  await name.fill('x');
  await expect(name).toHaveAttribute('aria-invalid','true');
  await expect(next).toBeDisabled();
  await page.screenshot({path:info.outputPath('invalid-company-form.png'),fullPage:true});
  await name.fill('Empresa de prueba no enviada');
  await expect(next).toBeEnabled();
  await next.click();
  await expect(panel.getByLabel('Administrador inicial',{exact:true})).toBeVisible();
  await panel.getByRole('button',{name:'Volver a empresa',exact:true}).click();
  await expect(name).toHaveValue('Empresa de prueba no enviada');
  expect(writes).toEqual([]);
  const select=panel.getByLabel('Empresa',{exact:true});
  await select.selectOption('1');
  const action=panel.getByRole('button',{name:'Suspender empresa',exact:true});
  const group=panel.getByRole('group',{name:'Confirmación de estado empresarial'});
  await action.click();
  await expect(group).toContainText(initial.a.nombre);
  await group.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(group).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(await readPair()).toEqual(initial);
  await action.click();
  const confirm=group.getByRole('button',{name:'Confirmar suspensión',exact:true});
  await geometry(confirm);
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  const pattern=/\/plataforma\/gestion\/empresas\/1\/estado(?:\?|$)/;
  let intercepted=0;
  let sent=false;
  let actual:ReturnType<Page['waitForResponse']>|undefined;
  await page.route(pattern,async route=>{
    if(route.request().method()==='PUT'){
      intercepted++;
      await held;
    }
    await route.continue();
  });
  try {
    await confirm.click();
    sent=true;
    await expect.poll(()=>intercepted).toBe(1);
    await expect(confirm).toBeDisabled();
    await expect(select).toBeDisabled();
    const rect=await confirm.boundingBox();
    expect(rect).not.toBeNull();
    await page.mouse.click(rect!.x+rect!.width/2,rect!.y+rect!.height/2);
    await expect(confirm).toBeDisabled();
    expect(writes).toEqual([{path:statePath,activa:false}]);
    await page.screenshot({path:info.outputPath('single-action-pending.png'),fullPage:true});
    actual=page.waitForResponse(r=>new URL(r.url()).pathname===statePath && r.request().method()==='PUT');
    const fresh=page.waitForResponse(r=>new URL(r.url()).pathname===directoryPath && r.request().method()==='GET');
    release();
    const response=await actual;
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toMatchObject({id:1,activa:false});
    expect((await fresh).status()).toBe(200);
    await expect(group).toHaveCount(0);
    await expect(panel.getByText('Estado de empresa actualizado.',{exact:true})).toBeVisible();
    expect(intercepted).toBe(1);
    expect(writes).toEqual([{path:statePath,activa:false}]);
    const current=await readPair();
    expect(current.a).toMatchObject({...initial.a,activa:false});
    expect(current.b).toEqual(initial.b);
    await page.screenshot({path:info.outputPath('single-action-success.png'),fullPage:true});
  } finally {
    if(sent && !actual) actual=page.waitForResponse(r=>new URL(r.url()).pathname===statePath && r.request().method()==='PUT');
    release();
    if(actual) await actual.catch(()=>undefined);
    await page.unrouteAll({behavior:'wait'});
    const restore=await request.put(api+statePath,{headers,data:{activa:initial.a.activa}});
    expect(restore.status()).toBe(200);
    expect(await readPair()).toEqual(initial);
  }
});


// C02-03.M04.02: only delay the actual GET; never supply a synthetic response.
// A genuine JWT/MySQL read transitions from loading to the authorized A/B list.
test('C02-03.M04.02 announces pending directory and real success without stale actions', async ({page,request},info) => {
  const s=await login(request,'c0203_platform_only');
  await page.setViewportSize({width:390,height:900});
  await browserSession(page,s);
  const pattern=/\/plataforma\/empresas(?:\?|$)/;
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  let intercepted=0;
  let writes=0;
  page.on('request',r=>{
    if(new URL(r.url()).pathname.startsWith('/plataforma/gestion/') && !['GET','OPTIONS'].includes(r.method())) writes++;
  });
  await page.route(pattern,async route=>{
    if(route.request().method()==='GET' && intercepted===0){
      intercepted++;
      await held;
    }
    await route.continue();
  });
  try {
    await page.goto('/plataforma',{waitUntil:'domcontentloaded'});
    await expect.poll(()=>intercepted).toBe(1);
    const card=page.locator('mat-card[aria-label="Directorio de empresas"]');
    const panel=page.locator('app-plataforma-gestion-mvp');
    await expect(card.getByRole('status')).toContainText('Consultando empresas');
    await expect(card.getByRole('table',{name:'Empresas registradas'})).toHaveCount(0);
    await expect(panel.getByLabel('Empresa',{exact:true})).toBeDisabled();
    await expect(panel.getByRole('button',{name:'Suspender empresa',exact:true})).toHaveCount(0);
    await page.screenshot({path:info.outputPath('directory-loading-real.png'),fullPage:true});
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/plataforma/empresas' && r.request().method()==='GET');
    release();
    const result=await response;
    expect(result.status()).toBe(200);
    const data=(await result.json()).data;
    expect(data.items.map((x:{id:number})=>x.id)).toEqual(expect.arrayContaining([1,2]));
    await expect(card.getByRole('status')).toContainText('Total de empresas: '+data.total);
    await expect(card.getByRole('table',{name:'Empresas registradas'})).toBeVisible();
    await expect(panel.getByLabel('Empresa',{exact:true})).toBeEnabled();
    await expect(panel.locator('#empresa-gestion option[value="1"]')).toHaveCount(1);
    await expect(panel.locator('#empresa-gestion option[value="2"]')).toHaveCount(1);
    expect(writes).toBe(0);
    await page.screenshot({path:info.outputPath('directory-success-real.png'),fullPage:true});
  } finally {
    release();
    await page.unrouteAll({behavior:'wait'});
  }
});

 
// C02-03.M04.04: editing the exact-account lookup must invalidate the
// previous verified identity and any onboarding confirmation based on it.
test('C02-03.M04.04 invalidates verified account after query edits', async ({page,request},info) => {
  const s=await login(request,'c0203_platform_only');
  await page.setViewportSize({width:1280,height:900});
  await browserSession(page,s);
  const writes:string[]=[];
  page.on('request',r=>{
    if(new URL(r.url()).pathname.startsWith('/plataforma/gestion/') && !['GET','OPTIONS'].includes(r.method())) writes.push(r.method());
  });
  const first=page.waitForResponse(r=>new URL(r.url()).pathname==='/plataforma/empresas' && r.request().method()==='GET');
  await page.goto('/plataforma');
  expect((await first).status()).toBe(200);
  const panel=page.locator('app-plataforma-gestion-mvp');
  const query=panel.getByLabel('Buscar cuenta existente (nombre exacto)',{exact:true});
  const search=panel.getByRole('button',{name:'Buscar',exact:true});
  const verified=panel.getByLabel('Cuenta administradora verificada',{exact:true});
  const review=panel.getByRole('button',{name:'Revisar alta',exact:true});
  await panel.getByLabel('Nombre de empresa (2–200 caracteres)',{exact:true}).fill('Empresa de prueba no enviada');
  await panel.getByRole('button',{name:'Continuar al administrador',exact:true}).click();
  async function lookup(name:string){
    await query.fill(name);
    const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/plataforma/gestion/usuarios/buscar' && r.request().method()==='GET');
    await search.click();
    const response=await pending;
    expect(response.status()).toBe(200);
    return (await response.json()).data;
  }
  const a=await lookup('c0203_admin_a');
  expect(a.nombreUsuario).toBe('c0203_admin_a');
  await expect(verified).toHaveValue('c0203_admin_a');
  await expect(review).toBeEnabled();
  await review.click();
  await expect(panel.getByText('c0203_admin_a',{exact:true}).last()).toBeVisible();
  await query.fill('c0203_admin_b');
  await expect(verified).toHaveValue('Sin seleccionar');
  await expect(review).toBeDisabled();
  const b=await lookup('c0203_admin_b');
  expect(b.nombreUsuario).toBe('c0203_admin_b');
  await expect(verified).toHaveValue('c0203_admin_b');
  await expect(review).toBeEnabled();
  await query.fill('c0203_missing_search_qa_8801');
  await expect(verified).toHaveValue('Sin seleccionar');
  await expect(review).toBeDisabled();
  await expect(panel.getByText('Cuenta localizada.',{exact:true})).toHaveCount(0);
  await page.screenshot({path:info.outputPath('identity-invalidated.png'),fullPage:true});
  expect(writes).toEqual([]);
});


// C02-03.M04.02: HTTP failure-boundary regression. 404 is returned by the
// isolated ASP.NET host for an unmapped GET under its tenant-context namespace.
// The adjacent directory path must retain its native 503 quarantine.
// 429/500 are deliberate HTTP
// responses from a loopback fault gateway, not proof that the API generates
// them. Authentication, retry and returned company records use real JWT/MySQL.
for (const [status, message] of [
  [404, 'El directorio no está disponible en este momento. Reintenta la consulta.'],
  [429, 'Se alcanzó el límite de consultas. Espera un momento antes de reintentar.'],
  [500, 'El servicio del directorio no está disponible temporalmente. Reintenta más tarde.']
] as const) {
  test('C02-03.M04.02 HTTP ' + status + ' hides stale actions and recovers', async ({page,request},info) => {
    await page.setViewportSize({width:320,height:900});
    const s = await login(request,'c0203_platform_only');
    await browserSession(page,s);
    const path = '/plataforma/empresas';
    if (status === 404) {
      // The multi-tenant guard denies unknown adjacent commercial routes.
      // Preserve that security response rather than changing the guard.
      const quarantined = await request.get(api + path + '/__c0203_missing_route__', {
        headers: {Authorization: 'Bearer ' + s.token}, maxRedirects: 0
      });
      expect(quarantined.status(), 'native adjacent-route quarantine').toBe(503);
      expect((await quarantined.json()).code).toBe('TENANT_DATA_ISOLATION_REQUIRED');
    }
    // Angular dev uses localhost while the CI API readiness URL uses 127.0.0.1.
    // Accept only these two exact isolated origins, never a remote API.
    const browserApiOrigins = new Set([api, 'http://localhost:5005']);
    const pattern = /\/plataforma\/empresas(?:\?|$)/;
    let observedOrigin: string | undefined;
    let gatewayRequests = 0;
    const gateway = status === 404 ? null : createServer((req,res) => {
      res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:4200');
      res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers','authorization, content-type');
      res.setHeader('Cache-Control','no-store');
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
      if (req.method !== 'GET' || new URL(req.url ?? '/', 'http://127.0.0.1').pathname !== path || req.headers.authorization || req.headers.cookie) {
        res.writeHead(400).end(); return;
      }
      gatewayRequests++;
      res.writeHead(status,{'Content-Type':'application/json'}).end('{"success":false,"message":"CI fault gateway"}');
    });
    let rewritten = false;
    let writes = 0;
    page.on('request',r=>{
      if (/\/plataforma\/gestion\//.test(r.url()) && !['GET','OPTIONS'].includes(r.method())) writes++;
    });
    try {
      if (gateway) await new Promise<void>((resolve,reject)=>{
        gateway.once('error',reject);
        gateway.listen(0,'127.0.0.1',()=>resolve());
      });
      const address = gateway?.address();
      if (gateway && (!address || typeof address === 'string')) throw new Error('C0203_FAULT_GATEWAY_BIND');
      await page.route(pattern,async route=>{
        const req = route.request();
        if (rewritten || req.method() !== 'GET') { await route.continue(); return; }
        const url = new URL(req.url());
        if (!browserApiOrigins.has(url.origin) || url.pathname !== path) throw new Error('C0203_UNEXPECTED_FAULT_TARGET');
        observedOrigin = url.origin;
        rewritten = true;
        if (status === 404) {
          // Use an unmapped GET in the security namespace that reaches routing.
          // The real adjacent directory rejection was asserted above.
          url.pathname = '/tenant-context/__c0203_missing_route__';
          url.search = '';
          // Observe a native HTTP response first, without replacing its status or body.
          // Forward that actual response to the original browser request so the
          // response event is associated with the directory URL, not a rewritten path.
          const native = await route.fetch({url:url.toString(),maxRedirects:0,timeout:15000});
          expect(native.status(), 'native missing-route HTTP status').toBe(404);
          await route.fulfill({response:native});
        } else {
          if (!address || typeof address === 'string') throw new Error('C0203_FAULT_GATEWAY_BIND');
          url.hostname = '127.0.0.1';
          url.port = String(address.port);
          // Never send the JWT or cookies to the fault-only server.
          const headers = {...await req.allHeaders()};
          delete headers.authorization;
          delete headers.cookie;
          await route.continue({url:url.toString(),headers});
        }
      });
      const failed = page.waitForResponse(r=>r.request().method()==='GET' && r.status()===status && new URL(r.url()).pathname.startsWith(path));
      await page.goto('/plataforma');
      expect((await failed).status()).toBe(status);
      expect(rewritten).toBe(true);
      expect(observedOrigin).toBeDefined();
      if (gateway) expect(gatewayRequests).toBe(1);
      const card=page.locator('mat-card[aria-label="Directorio de empresas"]');
      const panel=page.locator('app-plataforma-gestion-mvp');
      const alert=card.getByRole('alert');
      await expect(alert).toHaveText(message);
      await expect(card.getByRole('table',{name:'Empresas registradas'})).toHaveCount(0);
      await expect(panel.getByLabel('Empresa',{exact:true})).toBeDisabled();
      await expect(panel.getByRole('button',{name:'Suspender empresa',exact:true})).toHaveCount(0);
      const retry=card.getByRole('button',{name:'Reintentar',exact:true});
      await tabTo(page,retry);
      await geometry(retry);
      await page.screenshot({path:info.outputPath('http-'+status+'-error.png'),fullPage:true});
      const recovered=page.waitForResponse(r=>new URL(r.url()).origin===observedOrigin && new URL(r.url()).pathname===path && r.request().method()==='GET');
      await page.keyboard.press('Enter');
      const response=await recovered;
      expect(response.status()).toBe(200);
      const body=(await response.json()).data;
      expect(body.items.map((x:{id:number})=>x.id)).toEqual(expect.arrayContaining([1,2]));
      await expect(alert).toHaveCount(0);
      await expect(card.getByRole('table',{name:'Empresas registradas'})).toBeVisible();
      await expect(panel.locator('#empresa-gestion option[value="1"]')).toHaveCount(1);
      await expect(panel.locator('#empresa-gestion option[value="2"]')).toHaveCount(1);
      expect(writes).toBe(0);
      await page.screenshot({path:info.outputPath('http-'+status+'-recovered.png'),fullPage:true});
    } finally {
      if (!page.isClosed()) await page.unrouteAll({behavior:'wait'});
      if (gateway?.listening) {
        gateway.closeAllConnections();
        await new Promise<void>((resolve,reject)=>gateway.close(err=>err?reject(err):resolve()));
      }
    }
  });
}


// Dense, real SQL memberships: tenant switching must replace the table, not
// extend the document indefinitely. Baseline is a controlled reconstruction
// of the prior unbounded CSS on the same real fixture, not a historical capture.
test('C02-03.M04.06 local scroll and progressive real membership reads', async ({page,request},info) => {
  test.setTimeout(180_000);
  const container = process.env['C0203_MYSQL_CONTAINER'];
  const schema = 'solqaryn_c0203_real_ci';
  if (process.env['GITHUB_ACTIONS'] !== 'true' || !container ||
      !/^[a-f0-9]{12,64}$/.test(container) ||
      !process.env['ConnectionStrings__DefaultConnection']?.startsWith('Server=127.0.0.1;Port=3306;Database=' + schema + ';'))
    throw new Error('C0203_DENSITY_REQUIRES_EPHEMERAL_MYSQL_SERVICE');
  const sql = (statement:string) => execFileSync('docker',['exec',container,'mysql',
    '-uroot','-proot',schema,'-Nse',statement],{encoding:'utf8'}).trim();
  expect(sql('SELECT DATABASE()')).toBe(schema);
  const namesA = Array.from({length:16},(_,i) => 'c0203_density_a_' + i);
  const namesB = Array.from({length:16},(_,i) => 'c0203_density_b_' + i);
  const names = [...namesA,...namesB];
  const literals = (values:string[]) => values.map(v => "'" + v + "'").join(',');
  const owned = 'NombreUsuario IN (' + literals(names) + ')';
  expect(sql('SELECT COUNT(*) FROM Usuarios WHERE ' + owned)).toBe('0');
  let mutations = 0;
  page.on('request',r => {
    if (/\/plataforma\/gestion\//.test(r.url()) && !['GET','OPTIONS'].includes(r.method())) mutations++;
  });
  try {
    for (const [group,template,tenant] of [[namesA,'c0203_admin_a','1'],[namesB,'c0203_admin_b','2']] as const) {
      const rows = group.map(n => "SELECT '" + n + "' AS NombreUsuario").join(' UNION ALL ');
      sql('INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) ' +
        'SELECT n.NombreUsuario,n.NombreUsuario,u.PasswordHash,u.RolId,TRUE,FALSE,FALSE,UTC_TIMESTAMP(6) ' +
        'FROM Usuarios u CROSS JOIN (' + rows + ") n WHERE u.NombreUsuario='" + template + "'");
      sql('INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) ' +
        'SELECT Id,' + tenant + ',RolId,TRUE,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM Usuarios WHERE NombreUsuario IN (' + literals(group) + ')');
    }
    expect(sql('SELECT COUNT(*) FROM Usuarios WHERE ' + owned)).toBe('32');
    const session = await login(request,'c0203_platform_only');
    await browserSession(page,session);
    await page.emulateMedia({reducedMotion:'reduce'});
    for (const width of [320,390,768,1280,1440]) {
      await page.setViewportSize({width,height:900});
      await page.goto('/plataforma');
      const panel = page.locator('app-plataforma-gestion-mvp');
      const select = panel.getByLabel('Empresa',{exact:true});
      await expect(select).toBeEnabled();
      for (const [tenant,own,other] of [['1',namesA,namesB],['2',namesB,namesA]] as const) {
        await select.selectOption(tenant);
        const table = panel.getByRole('table',{name:'Membresías por empresa'});
        await expect(table.getByText(own[0],{exact:true}).first()).toBeVisible();
        await expect(table.getByText(own[15],{exact:true}).first()).toBeAttached();
        await expect(table.getByText(other[0],{exact:true})).toHaveCount(0);
        const region = panel.getByRole('region',{name:'Desplazamiento de membresías'});
        // Measure only the previous CSS constraint, using the same live rows.
        const baseline = await page.addStyleTag({content:
          'app-plataforma-gestion-mvp .table-scroll {max-block-size:none!important;}'});
        const before = await region.evaluate(el => ({height:el.clientHeight,content:el.scrollHeight}));
        await region.scrollIntoViewIfNeeded();
        await page.screenshot({path:info.outputPath('before-css-reconstruction-'+width+'-'+tenant+'.png'),fullPage:true});
        await baseline.evaluate(el => el.remove());
        const after = await region.evaluate(el => ({height:el.clientHeight,content:el.scrollHeight,
          overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth}));
        expect(after.height).toBeLessThan(before.height);
        expect(after.content).toBeGreaterThan(after.height);
        expect(after.overflow).toBeLessThanOrEqual(2);
        await region.scrollIntoViewIfNeeded();
        await region.evaluate(el => {el.scrollTop=0;});
        await tabTo(page,region);
        await page.keyboard.press('PageDown');
        await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        await expect(region).toBeFocused();
        await page.screenshot({path:info.outputPath('after-local-scroll-'+width+'-'+tenant+'.png')});
        await info.attach('density-'+width+'-'+tenant,{body:JSON.stringify({before,after}),contentType:'application/json'});
      }
    }
    expect(mutations).toBe(0);
  } finally {
    sql('DELETE ue FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN (' + literals(names) + ')');
    sql('DELETE FROM Usuarios WHERE ' + owned);
    expect(sql('SELECT COUNT(*) FROM Usuarios WHERE ' + owned)).toBe('0');
  }
});
