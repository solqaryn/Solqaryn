import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';

const frontend = resolve('frontend');
const require = createRequire(resolve(frontend, 'package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const FRONT = 'https://solqarynqa-nu.vercel.app';
const BACKEND = 'https://solqaryn.onrender.com';
const API_PATH = '/api/metodos-pago';
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_METODOS_LIVE_NO_GO:' + label); }
function scope() {
  check(process.env.CI === 'true' && process.env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' &&
    process.env.GITHUB_REF === 'refs/heads/qa' && process.env.GITHUB_RUN_ATTEMPT === '1' &&
    process.env.GITHUB_EVENT_NAME === 'push', 'strict qa runner');
  check(process.env.QA_LIVE_USERNAME && process.env.QA_LIVE_PASSWORD &&
    /^[1-9]\d{0,14}$/.test(process.env.QA_LIVE_TENANT || ''), 'designated existing QA account');
}
function gitBlob(commit, input) {
  check(/^[a-f0-9]{40}$/.test(commit), 'git identity sha');
  return execFileSync('git', ['rev-parse', commit + ':' + input], { encoding: 'utf8' }).trim();
}
function header(resp, key) {
  const s = resp.headers()[key.toLowerCase()];
  check(typeof s === 'string' && s.length > 0 && !s.includes(','), 'missing/duplicated ' + key);
  return s;
}
async function identity(ctx) {
  const [direct, proxy] = await Promise.all([
    ctx.request.get(BACKEND + '/health', { headers: {'Cache-Control':'no-cache'}, timeout: 30000 }),
    ctx.request.get(FRONT + '/api/health', { headers: {'Cache-Control':'no-cache'}, timeout: 30000 })
  ]);
  check(direct.status() === 200 && proxy.status() === 200, 'qa backend/proxy readiness');
  const [a,b] = await Promise.all([direct.json(),proxy.json()]);
  check(a.status==='ok' && b.status==='ok' && a.service==='Solqaryn API' && b.service==='Solqaryn API',
    'health contract');
  const back = header(direct,'x-solqaryn-backend-commit');
  check(header(proxy,'x-solqaryn-backend-commit')===back, 'backend proxy equivalence');
  const front = header(proxy,'x-solqaryn-frontend-commit');
  check(header(proxy,'x-solqaryn-environment')==='QA','qa environment');
  const head=process.env.GITHUB_SHA;
  check(gitBlob(front,'frontend')===gitBlob(head,'frontend'), 'served frontend equals verified qa tree');
  check(gitBlob(back,'backend')===gitBlob(head,'backend'), 'served backend equals verified qa tree');
  return {back,front};
}
function matchMethod(u) {return u.origin===FRONT && u.pathname===API_PATH;}
function load(page, expectedStatus=200) {
  const pending=page.waitForResponse(r=>r.request().method()==='GET' && matchMethod(new URL(r.url())) &&
    r.status()===expectedStatus,{timeout:45000});
  return pending;
}
async function login(page) {
  await page.goto(FRONT+'/login',{waitUntil:'domcontentloaded'});
  await page.locator('input[autocomplete="username"]').fill(process.env.QA_LIVE_USERNAME);
  await page.locator('input[autocomplete="current-password"]').fill(process.env.QA_LIVE_PASSWORD);
  check(await page.locator('button[type="submit"]').isEnabled(), 'login form cannot submit');
  console.log('QA_METODOS_LIVE_STAGE=login_form_valid PASS');
  let observedLoginRequests=0;
  page.on('request',r=>{const u=new URL(r.url());if(u.pathname.includes('/auth/login')&&r.method()==='POST')observedLoginRequests++;});
  const loginResponse = page.waitForResponse(r => {
    const url=new URL(r.url());
    return url.origin===FRONT && url.pathname==='/api/auth/login' &&
      r.request().method()==='POST';
  },{timeout:30000});
  await page.locator('button[type="submit"]').click();
  const response=await loginResponse.catch(async e => {
    const route=new URL(page.url()).pathname;
    const alertVisible=await page.locator('[role="alert"]').isVisible().catch(()=>false);
    throw new Error('login response absent: requests='+observedLoginRequests+' route='+route+' alert='+alertVisible+' '+e.name);
  });
  console.log('QA_METODOS_LIVE_STAGE=login_response HTTP_'+response.status());
  check(response.status()===200,'authentication HTTP '+response.status());
  const envelope=await response.json();
  check(envelope?.success===true && typeof envelope.data?.token==='string' &&
    envelope.data.token.length>0,'authentication accepted by QA');
  await page.waitForFunction(() =>
    location.pathname!=='/login' || document.querySelector('#empresa-id') !== null,
    null,{timeout:45000});
  if(new URL(page.url()).pathname==='/login'){
    await expect(page.locator('#empresa-id')).toBeVisible();
    await page.locator('#empresa-id').fill(process.env.QA_LIVE_TENANT);
    await page.getByRole('button',{name:'Entrar a la empresa'}).click();
    console.log('QA_METODOS_LIVE_STAGE=tenant_selection_requested');
  }
  await page.waitForURL(u=>u.origin===FRONT && u.pathname!=='/login',{timeout:45000});
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  console.log('QA_METODOS_LIVE_STAGE=authenticated_navigation PASS');
  await expect.poll(()=>page.evaluate(
    t=>localStorage.getItem('solqaryn_empresa_solicitada_id')===t,process.env.QA_LIVE_TENANT
  )).toBe(true);
}
async function run() {
  scope();
  const browser=await chromium.launch({headless:true});
  let businessWrites=0, anonymousBusinessReads=0;
  try {
    const anon=await browser.newContext({acceptDownloads:false});
    try {
      const page=await anon.newPage();
      page.on('request',r=>{
        if(r.method()==='GET'&&matchMethod(new URL(r.url())))anonymousBusinessReads++;
      });
      await page.goto(FRONT+'/metodos-pago');
      await page.waitForURL(u=>u.origin===FRONT && u.pathname==='/login',{timeout:45000});
      await expect(page.locator('app-metodos-pago')).toHaveCount(0);
      check(anonymousBusinessReads===0, 'anonymous protected route cannot read methods');
      console.log('QA_METODOS_LIVE_STAGE=anonymous_guard PASS');
    } finally {await anon.close();}

    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false});
    await ctx.route(u=>u.origin===FRONT && u.pathname.startsWith('/api/'),async route=>{
      const method=route.request().method(),pathname=new URL(route.request().url()).pathname;
      if(!['GET','HEAD','OPTIONS'].includes(method) &&
        !(method==='POST' && ['/api/auth/login','/api/auth/renovar'].includes(pathname))) {
        businessWrites++;
        await route.abort();
        return;
      }
      await route.continue();
    });
    try {
      const original=await identity(ctx);
      console.log('QA_METODOS_LIVE_STAGE=deployed_identity PASS');
      const page=await ctx.newPage();page.setDefaultTimeout(30000);
      await login(page);
      console.log('QA_METODOS_LIVE_STAGE=tenant_verified PASS');
      const pending=load(page);
      await page.goto(FRONT+'/metodos-pago',{waitUntil:'domcontentloaded'});
      const response=await pending.catch(e=>{throw new Error('methods GET response absent '+e.name)});
      console.log('QA_METODOS_LIVE_STAGE=methods_get HTTP_'+response.status());
      check(response.status()===200 && header(response,'x-solqaryn-environment')==='QA','method GET QA');
      const req=await response.request().allHeaders();
      check(req.authorization?.startsWith('Bearer ') && req['x-empresa-id']===process.env.QA_LIVE_TENANT,
        'method GET authorized for designated tenant');
      const envelope=await response.json();
      check(envelope?.success===true && Array.isArray(envelope.data),'authentic list envelope');
      const methods=envelope.data;
      check(methods.every(m=>m && Number.isSafeInteger(m.id) && m.id>0 &&
        typeof m.codigo==='string' && typeof m.nombre==='string' && typeof m.activo==='boolean'),
        'method identities and statuses');
      check(new Set(methods.map(m=>m.id)).size===methods.length,'method ids unique');
      await expect(page.locator('app-metodos-pago h1')).toHaveText('Métodos de pago');
      const rows=page.locator('app-metodos-pago .app-data-table tbody tr');
      if(methods.length) {
        await expect(rows).toHaveCount(methods.length);
        // A code such as "Efectivo" may also occur in another row's name:
        // compare the actual code and name cells, not substrings of the entire row.
        const actualCodes=(await rows.locator('td:nth-child(2) code').allTextContents()).map(v=>v.trim()).sort();
        const expectedCodes=methods.map(m=>m.codigo.trim()).sort();
        check(JSON.stringify(actualCodes)===JSON.stringify(expectedCodes),'exact method code cells');
        const actualNames=(await rows.locator('td:nth-child(3) strong').allTextContents()).map(v=>v.trim()).sort();
        const expectedNames=methods.map(m=>m.nombre.trim()).sort();
        check(JSON.stringify(actualNames)===JSON.stringify(expectedNames),'exact method name cells');
        console.log('QA_METODOS_LIVE_STAGE=exact_code_and_name_cells PASS');
      } else {
        await expect(page.getByText('No hay métodos de pago registrados.',{exact:true})).toBeVisible();
      }
      for(const width of widths){
        await page.setViewportSize({width,height:width<768?900:1080});
        await expect(page.locator('app-metodos-pago h1')).toBeVisible();
        await expect(page.getByRole('textbox',{name:'Buscar por nombre o código'})).toBeVisible();
        const overflow=await page.evaluate(()=>Math.max(
          document.documentElement.scrollWidth,document.body.scrollWidth
        )-document.documentElement.clientWidth);
        check(overflow<=2,'responsive horizontal overflow '+width);
      }
      await page.setViewportSize({width:1280,height:900});
      const filter=page.getByRole('textbox',{name:'Buscar por nombre o código'});
      await filter.fill('QA-UNMATCHED-'+process.env.GITHUB_RUN_ID);
      if(methods.length) await expect(page.getByText('No hay métodos de pago que coincidan con los filtros.',{exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
      if(methods.length) await expect(rows).toHaveCount(methods.length);

      // All method GETs simulate an outage, preserving the page document and all other API calls.
      let injected=0;
      const failRoute=async route=>{
        if(route.request().method()==='GET'){
          injected++;
          await route.fulfill({status:503,contentType:'application/json',
            body:JSON.stringify({success:false,data:null,message:'QA temporary transport'})});
        } else await route.fallback();
      };
      const exact=u=>matchMethod(u);
      await page.route(exact,failRoute);
      try{
        const pendingFail=load(page,503);
        await page.reload({waitUntil:'domcontentloaded'});
        const failed=await pendingFail;
        check(failed.status()===503 && injected>0,'real browser observes 503');
        await expect(page.getByRole('heading',{name:'No fue posible cargar los métodos de pago',exact:true})).toBeVisible();
        await expect(rows).toHaveCount(0);
      }finally{await page.unroute(exact,failRoute);}
      const recovered=load(page);
      await page.getByRole('button',{name:'Reintentar',exact:true}).click();
      const success=await recovered;
      check(success.status()===200 && (await success.json()).success===true,'recovery from LIVE backend');
      if(methods.length) await expect(rows).toHaveCount(methods.length);
      else await expect(page.getByText('No hay métodos de pago registrados.',{exact:true})).toBeVisible();
      check(businessWrites===0,'no business writes to QA LIVE');
      const end=await identity(ctx);
      check(JSON.stringify(end)===JSON.stringify(original),'served QA identity stable across exercise');
      writeFileSync('qa-ui01-metodos-live.json',JSON.stringify({
        repository: 'solqaryn/Solqaryn', branch: 'qa', head: process.env.GITHUB_SHA,
        frontendSha: original.front, backendSha: original.back,
        authenticated: true, anonymousGuard: true, tenantVerified: true,
        responsesFromQA: true, errorRecovery: true, viewports: widths.length,
        displayedRows: methods.length, crossLayerStable: true,
        businessWrites: 0, skipped: 0
      },null,2)+'\n',{mode:0o600});
      console.log('QA_UI01_METODOS_LIVE=PASS authenticated=YES anon_guard=PASS 503_recovery=PASS widths=16 rows='+methods.length+' business_writes=0 identity=STABLE');
      if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
    } finally {await ctx.close();}
  } finally {await browser.close();}
}
run().catch(e=>{console.error('QA_UI01_METODOS_LIVE=FAIL',e?.message?.slice(0,200)||'Error');process.exitCode=1;});
