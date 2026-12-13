import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const frontend = resolve('frontend');
const require = createRequire(resolve(frontend, 'package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const FRONT = 'https://solqarynqa-nu.vercel.app';
const BACKEND = 'https://solqaryn.onrender.com';
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_LOTE27_LIVE_NO_GO:' + label); }
function scope() {
  check(process.env.CI === 'true' && process.env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' &&
    process.env.GITHUB_REF === 'refs/heads/qa' && process.env.GITHUB_RUN_ATTEMPT === '1' &&
    process.env.GITHUB_EVENT_NAME === 'push' && process.env.GITHUB_WORKFLOW === 'QA - Lote 27 formularios LIVE', 'strict qa runner');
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
  check(gitBlob(front,'frontend')===gitBlob(head,'frontend'), 'served frontend exact tree');
  check(gitBlob(back,'backend')===gitBlob(head,'backend'), 'served backend equals verified qa tree');
  return {back,front};
}

let stage='scope';
let businessWrites=0;
function apiMatch(url,path) {
  return url.origin===FRONT && url.pathname==='/api'+path;
}
function waitGet(page,path,params={},status=null,timeout=45000) {
  return page.waitForResponse(r=>{
    const url=new URL(r.url());
    return apiMatch(url,path) && r.request().method()==='GET' &&
      (status===null || r.status()===status) &&
      Object.entries(params).every(([key,value])=>url.searchParams.get(key)===value);
  },{timeout});
}
async function guard(ctx) {
  await ctx.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url()),method=r.method();
    if (!['GET','HEAD','OPTIONS'].includes(method) &&
        !(method==='POST' && url.origin===FRONT &&
          ['/api/auth/login','/api/auth/renovar'].includes(url.pathname))) {
      businessWrites++;
      await route.abort();
      return;
    }
    // Repeat the corrected shell's real no-external-font scenario. No API,
    // auth, business payload, or application script is intercepted.
    if(url.origin!==FRONT) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}
async function envelope(response,path,status=200) {
  check(response.status()===status,'HTTP status '+path);
  check(header(response,'x-solqaryn-environment')==='QA','environment '+path);
  const h=await response.request().allHeaders();
  check(h.authorization?.startsWith('Bearer ') && h['x-empresa-id']===process.env.QA_LIVE_TENANT,
    'verified authorization '+path);
  const value=await response.json();
  check(value?.success===true && value.data!==null && value.data!==undefined,'success envelope '+path);
  return value.data;
}
async function listData(response,c) {
  const data=await envelope(response,c.path);
  const items=c.paged?data.items:data;
  check(Array.isArray(items) && items.every(x=>x && Number.isSafeInteger(x.id) && x.id>0 &&
    typeof x.nombre==='string' && typeof x[c.field]==='boolean' &&
    (!c.codeSelector || typeof x.codigo==='string')), 'list contract '+c.path);
  check(new Set(items.map(x=>x.id)).size===items.length,'unique ids '+c.path);
  if(c.paged)check(Number.isSafeInteger(data.total) && data.total>=items.length &&
    Number.isSafeInteger(data.pagina) && data.pagina>=1,'pagination '+c.path);
  return {items,total:c.paged?data.total:items.length};
}
function can(grants,c,action) {
  return grants.esAdministrador || grants.permisos.includes(c.module+':'+action);
}
async function login(page) {
  const user=process.env.QA_LIVE_USERNAME;
  const tenant=process.env.QA_LIVE_TENANT;
  const authPath='/auth/login';
  stage='login form';
  await page.goto(FRONT+'/login',{waitUntil:'domcontentloaded'});
  const form=page.locator('app-login form[aria-labelledby="login-title"]');
  const username=form.locator('input[autocomplete="username"]');
  const password=form.locator('input[autocomplete="current-password"]');
  const submit=form.locator('button[type="submit"]');
  await expect(form).toBeVisible();
  await expect(username).toBeEditable();
  await expect(password).toBeEditable();

  const requests=[];
  const collect=r=>{
    if(apiMatch(new URL(r.url()),authPath)&&r.method()==='POST')requests.push(r);
  };
  page.on('request',collect);
  try {
    let response;
    for(let attempt=1;attempt<=2;attempt++) {
      stage='login form ready';
      await expect(form).toBeVisible({timeout:45000});
      await username.fill(user);
      await password.fill(process.env.QA_LIVE_PASSWORD);
      await expect(submit).toBeEnabled();
      const offset=requests.length;
      console.log('QA_LOTE27_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
      stage='login request';
      // Use the native keyboard submit first. Recover once via the visible
      // button only when no authentication POST was observed.
      await password.press('Enter');
      try {
        await expect.poll(()=>requests.length-offset,{timeout:15000}).toBeGreaterThan(0);
      } catch {
        if(requests.length===offset) {
          await expect(form).toBeVisible();
          await expect(submit).toBeEnabled();
          if(requests.length===offset)await submit.click();
        }
        await expect.poll(()=>requests.length-offset,{timeout:15000}).toBeGreaterThan(0);
      }
      check(requests.length===offset+1,'one authentication request per attempt');
      console.log('QA_LOTE27_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE27_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE27_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE27_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE27_LIVE_STAGE=login_transient_recovery');
        continue;
      }
      break;
    }
    check(response&&response.status()===200,'authentication HTTP '+(response?.status()??'NO_RESPONSE'));
    check(header(response,'x-solqaryn-environment')==='QA','authentication environment');
    const body=await response.json();
    check(body?.success===true&&typeof body.data?.token==='string'&&body.data.token.length>0&&
      typeof body.data.nombreUsuario==='string'&&body.data.nombreUsuario.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),
      'authentication accepted by QA for designated account');
  } finally {page.off('request',collect);}

  stage='tenant selector';
  // A fresh context has no tenant preference. Require the explicit gate,
  // then start membership/grants timers only when this step can issue them.
  const tenantInput=page.locator('#empresa-id');
  const tenantButton=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
  await expect(tenantInput).toBeVisible({timeout:45000});
  await tenantInput.fill(tenant);
  await expect(tenantButton).toBeEnabled();
  const tenantPath='/tenant-context/'+tenant;
  const grantsPath='/permisos/mis-permisos/empresa/'+tenant;
  stage='tenant membership and grants';
  const [tenantResponse,grantResponse]=await Promise.all([
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE27_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE27_LIVE_NO_GO:permissions response absent');}),
    tenantButton.click()
  ]);
  check(tenantResponse.status()===200&&header(tenantResponse,'x-solqaryn-environment')==='QA','membership environment/status');
  const membershipHeaders=await tenantResponse.request().allHeaders();
  check(membershipHeaders.authorization?.startsWith('Bearer '),'authenticated membership request');
  const membership=await tenantResponse.json();
  check(membership?.success===true&&String(membership.data?.empresaId)===tenant,'verified membership');
  const grants=await envelope(grantResponse,grantsPath);
  check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&
    grants.permisos.every(p=>typeof p==='string'&&/^[^:\s]+:[^:\s]+$/.test(p)),'verified grants');
  stage='authenticated navigation';
  await page.waitForURL(u=>u.origin===FRONT&&u.pathname!=='/login',{timeout:45000});
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  await expect.poll(()=>page.evaluate(({tenant,user})=>
    localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
    localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),
    {tenant,user})).toBe(true);
  console.log('QA_LOTE27_LIVE_CONTEXT=PASS');
  return grants;
}


async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE27_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE27_LIVE_NO_GO:deployed source equivalence not established');
}

const families=[
  {path:'/descuentos',host:'app-descuentos-list',module:'Descuentos',field:'activo',paged:false,title:'Nuevo descuento',tax:false},
  {path:'/impuestos',host:'app-impuestos-list',module:'Impuestos',field:'activo',paged:false,title:'Nuevo impuesto',tax:true}
];
async function geometry(page,label,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(control).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE27_LIVE_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}

async function checkDirect(page,c,grants){
  check(can(grants,c,'Ver')&&can(grants,c,'Crear')&&can(grants,c,'Editar'),'authorized direct forms '+c.path);
  stage=c.path+' read for populated identity';
  const [response]=await Promise.all([waitGet(page,c.path),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  const rows=await listData(response,c);
  check(rows.items.length>0,'populated data required '+c.path);
  const record=rows.items[0];
  const host=page.locator(c.tax?'app-impuesto-form':'app-descuento-form');
  const name=host.locator('input[formcontrolname="nombre"]');
  const ids=host.locator('input[formcontrolname="productoIdsTexto"]');
  const save=host.getByRole('button',{name:'Guardar',exact:true});
  const cancel=host.getByRole('link',{name:'Cancelar',exact:true});
  const code=host.locator('input[formcontrolname="codigo"]');
  const detailPath=c.path+'/'+record.id;
  const editPath=detailPath+'/editar';
  const go=path=>page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
  const back=async()=>{await cancel.click();await page.waitForURL(u=>u.origin===FRONT&&u.pathname===c.path);await expect(host).toHaveCount(0);};
  stage=c.path+' direct create';
  await go(c.path+'/nuevo');
  await expect(host.getByRole('heading',{name:c.title,exact:true})).toBeVisible();
  await expect(name).toBeEditable();
  await expect(save).toBeDisabled();
  await name.fill('QA borrador descartado');
  if(c.tax)await code.fill('QA-BORRADOR');
  await ids.fill('1, invalido');await ids.blur();
  await expect(save).toBeDisabled();
  await expect(host.getByText('Usa enteros positivos separados por comas.',{exact:true})).toBeVisible();
  await ids.fill('1');await expect(save).toBeEnabled();
  await geometry(page,c.path+'/nuevo',name);await back();
  stage=c.path+' direct edit recovery';
  const match=url=>apiMatch(url,detailPath);
  const fail=async route=>{if(route.request().method()!=='GET')return route.fallback();await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,data:null})});};
  await page.route(match,fail);
  try{
    await Promise.all([waitGet(page,detailPath,{},503),go(editPath)]);
    await expect(host.getByRole('alert')).toContainText('No se pudo cargar el registro');
    await expect(name).toBeDisabled();await expect(save).toBeDisabled();
  }finally{await page.unroute(match,fail);}
  const [detail]=await Promise.all([waitGet(page,detailPath,{},200),host.getByRole('button',{name:'Reintentar carga',exact:true}).click()]);
  const actual=await envelope(detail,detailPath);
  check(actual.id===record.id&&Array.isArray(actual.productoIds),'edit identity and scope');
  await expect(name).toHaveValue(actual.nombre);await expect(ids).toHaveValue(actual.productoIds.join(', '));
  if(c.tax){await expect(code).toHaveValue(actual.codigo);await expect(code).toBeDisabled();}
  await name.fill('QA borrador de edicion');await expect(save).toBeEnabled();
  await geometry(page,c.path+'/editar',name);await back();
  stage=c.path+' direct edit readback';
  const [reread]=await Promise.all([waitGet(page,detailPath,{},200),go(editPath)]);
  const after=await envelope(reread,detailPath);
  check(after.id===actual.id&&JSON.stringify(after)===JSON.stringify(actual),'unchanged record after cancel');
  await expect(name).toHaveValue(actual.nombre);await back();
  stage=c.path+' invalid id';
  const invalid=c.path+'/2147483648';let invalidReads=0;
  const track=r=>{if(r.method()==='GET'&&apiMatch(new URL(r.url()),invalid))invalidReads++;};
  page.on('request',track);
  try{await go(invalid+'/editar');await expect(host.getByRole('alert')).toContainText('Identificador de registro');await expect(name).toBeDisabled();await expect(save).toBeDisabled();await back();check(invalidReads===0,'invalid id query');}finally{page.off('request',track);}
  console.log('QA_LOTE27_LIVE_ROUTE=PASS family='+c.path+' routes=2 widths=16 writes=0');
  return [{path:c.path+'/nuevo',responsive:16,createValidated:true,businessWrites:0},{path:c.path+'/1/editar',responsive:16,populatedEdit:true,recovery:true,unchanged:true,invalidId:true,businessWrites:0}];
}
async function run(){
  scope();
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    try{
      await guard(ctx);
      stage='initial deployed identity';
      const start=await waitIdentity(ctx);
      const anon=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
      try{
        await guard(anon);
        const page=await anon.newPage();
        let reads=0;
        page.on('request',r=>{
          const u=new URL(r.url());
          if(r.method()==='GET'&&families.some(c=>apiMatch(u,c.path)||(u.origin===FRONT&&u.pathname.startsWith('/api'+c.path+'/'))))reads++;
        });
        for(const c of families)for(const suffix of ['/nuevo','/1/editar']){
          await page.goto(FRONT+c.path+suffix,{waitUntil:'domcontentloaded'});
          await page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/login',{timeout:45000});
          await expect(page.locator(c.tax?'app-impuesto-form':'app-descuento-form')).toHaveCount(0);
        }
        check(reads===0,'anonymous protected reads');
      }finally{await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      const routes=[];
      for(const c of families)routes.push(...await checkDirect(page,c,grants));
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(start.back===end.back&&start.front===end.front,'stable served identity');
      check(businessWrites===0&&routes.length===4&&new Set(routes.map(r=>r.path)).size===4&&routes.every(r=>r.responsive===16&&r.businessWrites===0&&(r.createValidated===true||(r.populatedEdit&&r.recovery&&r.unchanged&&r.invalidId))),'four complete routes and no writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,routes,businessWrites:0,skipped:0};
      writeFileSync('qa-ui01-lote27-direct-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE27_LIVE=PASS routes=4 widths=16 writes=0 populated='+routes.filter(r=>r.populatedEdit).length);
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE27_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE27_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
