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
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_LOTE03_LIVE_NO_GO:' + label); }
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
    if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname)) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}
async function envelope(response,path) {
  check(response.status()===200,'HTTP status '+path);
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
      console.log('QA_LOTE03_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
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
      console.log('QA_LOTE03_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE03_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE03_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE03_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE03_LIVE_STAGE=login_transient_recovery');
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
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE03_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE03_LIVE_NO_GO:permissions response absent');}),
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
  console.log('QA_LOTE03_LIVE_CONTEXT=PASS');
  return grants;
}


const families=[
  {path:'/clientes',create:'/clientes/nuevo',edit:'/clientes/1/editar',module:'Clientes',host:'app-cliente-form',
    form:'cliente-form-institucional',dependency:'/tipo-clientes/activos',control:'tipoClienteId',retry:'Reintentar clasificaciones',paged:false},
  {path:'/sucursales',create:'/sucursales/nueva',edit:'/sucursales/1/editar',module:'Sucursales',host:'app-sucursal-form',
    form:'sucursal-form-institucional',dependency:'/empresas',control:'empresaId',retry:'Reintentar empresas',paged:true}
];
async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE03_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE03_LIVE_NO_GO:deployed source equivalence not established');
}
async function readFixture(page,c) {
  stage=c.path+' read existing fixture';
  const [response]=await Promise.all([waitGet(page,c.path),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
  const items=(await listData(response,{...c,field:c.paged?'activa':'activo'})).items;
  check(items.length>0,'existing LIVE record required '+c.path);
  return items[0].id;
}
async function formCheck(page,c,id,grants) {
  const edit=id!==null, canonical=edit?c.edit:c.create;
  const target=edit?c.path+'/'+id+'/editar':c.create;
  stage=canonical+' permission';
  check(can(grants,c,edit?'Editar':'Crear')&&can(grants,c,'Ver'),'required effective permission '+canonical);
  const host=page.locator(c.host),form=host.locator('form#'+c.form);
  const name=form.locator('input[formControlName="nombre"]');
  const save=form.locator('button[type="submit"]');
  const select=form.locator('mat-select[formControlName="'+c.control+'"]');
  const retry=host.getByRole('button',{name:c.retry,exact:true});
  const error=host.locator('.catalogo-recuperacion[role="alert"]');
  const exact=u=>apiMatch(u,c.dependency);
  let failed=0;
  const intercept=async route=>{
    if(route.request().method()==='GET'){
      failed++;
      await route.fulfill({status:503,contentType:'application/json',
        body:JSON.stringify({success:false,data:null,message:'QA temporary transport',errors:[]})});
    }else await route.fallback();
  };
  stage=canonical+' dependent catalog unavailable';
  await page.setViewportSize({width:1280,height:900});
  await page.route(exact,intercept);
  let record=null;
  try {
    const pending=[waitGet(page,c.dependency,{},503)];
    if(edit)pending.push(waitGet(page,c.path+'/'+id));
    const responses=await Promise.all([...pending,page.goto(FRONT+target,{waitUntil:'domcontentloaded'})]);
    check(responses[0].status()===503&&failed===1,'observed dependent GET failure');
    if(edit){
      record=await envelope(responses[1],c.path+'/'+id);
      check(record.id===id&&typeof record.nombre==='string'&&record.nombre.trim().length>0,'existing record identity');
      if(c.paged)check(String(record.empresaId)===process.env.QA_LIVE_TENANT,'record owner');
      else check(Number.isSafeInteger(record.tipoClienteId)&&record.tipoClienteId>0,'existing classification identity');
    }
    await expect(name).toBeEnabled();
    await expect(name).toHaveValue(record?record.nombre:'');
    await expect(error).toBeVisible();
    await expect(select).toHaveAttribute('aria-disabled','true');
    await expect(save).toBeDisabled();
    await name.fill('Borrador QA sin guardar');
    if(!edit&&c.paged)await form.locator('input[formControlName="codigo"]').fill('QA-NO-GUARDAR');
    await expect(save).toBeDisabled();
    await expect(name).toHaveValue('Borrador QA sin guardar');
    for(const width of [390,320]){
      await page.setViewportSize({width,height:900});
      await expect(retry).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
  } finally {await page.unroute(exact,intercept);}
  stage=canonical+' dependent catalog recovery';
  const [recovered]=await Promise.all([waitGet(page,c.dependency),retry.click()]);
  const options=await envelope(recovered,c.dependency);
  check(Array.isArray(options)&&options.every(o=>o&&Number.isSafeInteger(o.id)&&o.id>0&&typeof o.nombre==='string'),'real catalog');
  let chosen;
  if(c.paged){
    check(options.length===1&&String(options[0].id)===process.env.QA_LIVE_TENANT&&options[0].activa===true,'authorized active company');
    chosen=options[0];
  }else{
    check(options.every(o=>o.activo===true)&&new Set(options.map(o=>o.id)).size===options.length,'active classifications');
    chosen=options[0];
  }
  check(!!chosen,'available real selection');
  await expect(error).toHaveCount(0);
  await expect(name).toHaveValue('Borrador QA sin guardar');
  await expect(select).not.toHaveAttribute('aria-disabled','true');
  await select.click();
  await page.getByRole('option',{name:chosen.nombre,exact:true}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
  await expect(save).toBeEnabled();
  stage=canonical+' responsive';
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=canonical+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(name).toBeVisible();
    await expect(select).toBeVisible();
    await expect(save).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE03_LIVE_WIDTH=PASS route='+canonical+' width='+width);
  }
  stage=canonical+' discard';
  await host.getByRole('link',{name:'Cancelar',exact:true}).click();
  await page.waitForURL(u=>u.origin===FRONT&&u.pathname===c.path);
  check(businessWrites===0,'zero business writes '+canonical);
  console.log('QA_LOTE03_LIVE_ROUTE=PASS route='+canonical+' widths=16 catalog=PASS discard=PASS writes=0');
  return {path:canonical,edit,realRecord:edit,catalog:true,recovered:true,discarded:true,responsive:16,businessWrites:0};
}
async function run(){
  scope();
  const browser=await chromium.launch({headless:true});
  try {
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    try {
      await guard(ctx);
      stage='initial deployed identity';
      const start=await waitIdentity(ctx);
      const anon=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
      try {
        await guard(anon);
        const page=await anon.newPage();
        let protectedReads=0;
        page.on('request',r=>{
          const u=new URL(r.url());
          if(r.method()==='GET'&&families.some(c=>apiMatch(u,c.dependency)||apiMatch(u,c.path)||apiMatch(u,c.path+'/1')))protectedReads++;
        });
        for(const c of families)for(const path of [c.create,c.edit]){
          stage='anonymous '+path;
          await page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
          await page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/login',{timeout:45000});
          await expect(page.locator(c.host)).toHaveCount(0);
        }
        check(protectedReads===0,'anonymous protected reads');
      } finally {await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      const results=[];
      for(const c of families){
        const id=await readFixture(page,c);
        results.push(await formCheck(page,c,null,grants));
        results.push(await formCheck(page,c,id,grants));
      }
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(businessWrites===0&&results.length===4&&results.every(r=>r.responsive===16),'complete without writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,
        start,end,authenticated:true,anonymousGuard:true,tenantVerified:true,routes:results,businessWrites:0,skipped:0};
      writeFileSync('qa-ui01-lote03-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE03_LIVE=PASS routes=4 widths=16 writes=0');
    } finally {await ctx.close();}
  } finally {await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE03_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE03_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
