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
function check(value, label) { if (!value) throw Error('QA_LOTE09_LIVE_NO_GO:' + label); }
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
    if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname)) {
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
      console.log('QA_LOTE09_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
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
      console.log('QA_LOTE09_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE09_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE09_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE09_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE09_LIVE_STAGE=login_transient_recovery');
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
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE09_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE09_LIVE_NO_GO:permissions response absent');}),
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
  console.log('QA_LOTE09_LIVE_CONTEXT=PASS');
  return grants;
}


async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE09_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE09_LIVE_NO_GO:deployed source equivalence not established');
}

const families=[
  {path:'/auditoria',host:'app-auditoria-list',module:'Auditoria'},
  {path:'/centro-reportes/administrativos',host:'app-reportes-administrativos',module:'ReportesAdministrativos'},
  {path:'/periodos-contables',host:'app-periodos-contables',module:'Configuracion'}
];
const reportPaths=['/reportes-administrativos/resumen','/reportes-administrativos/usuarios-accesos','/reportes-administrativos/roles-permisos','/reportes-administrativos/auditoria-resumen'];
const periodPath='/api/periodos-contables';
const protectedPaths=['/auditoria',periodPath,...reportPaths];
async function geometry(page,label,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(control).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE09_LIVE_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}

function paged(data,size){
  check(data&&Array.isArray(data.items)&&data.page===1&&data.pageSize===size&&Number.isSafeInteger(data.totalCount)&&data.totalCount>=0&&
    data.totalPages===Math.ceil(data.totalCount/size)&&data.items.length===Math.min(data.totalCount,size)&&
    data.items.every(r=>r&&Number.isSafeInteger(r.id)&&r.id>0)&&new Set(data.items.map(r=>r.id)).size===data.items.length,'paged contract');
  return data.items;
}
async function reports(page,responses){
  const values=await Promise.all(responses.map((r,i)=>envelope(r,reportPaths[i])));
  check(values[0].usuariosTotales>0&&Array.isArray(values[1])&&values[1].length>0&&Array.isArray(values[2])&&values[2].length>0&&
    Array.isArray(values[3].porModulo)&&Array.isArray(values[3].porAccion),'populated reports');
  const host=page.locator('app-reportes-administrativos');
  await expect(host.locator('.metrics-grid')).toBeVisible();
  for(const tab of ['Usuarios y accesos','Roles y permisos','Actividad de auditoría']){
    const selected=host.getByRole('tab',{name:tab,exact:true});
    await selected.click();
    await expect(selected).toHaveAttribute('aria-selected','true');
    const controls=await selected.getAttribute('aria-controls');
    check(controls,'active tab identity');
    const panel=host.locator('[id='+JSON.stringify(controls)+']');
    await expect(panel).toHaveClass(/mat-mdc-tab-body-active/);
    for(const name of [/CSV/,/Excel/,/PDF/i])await expect(panel.getByRole('button',{name})).toBeEnabled();
  }
  return host;
}
async function checkList(page,c,grants){
  check(can(grants,c,'Ver'),'authorized '+c.path);
  stage=c.path+' initial reads';
  if(c.path==='/periodos-contables'){
    const [response]=await Promise.all([waitGet(page,periodPath),page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'})]);
    const items=paged(await envelope(response,periodPath),20);
    const host=page.locator(c.host);
    const filters=host.getByRole('form',{name:'Filtros de períodos contables'});
    if(items.length){
      const detail=host.getByRole('button',{name:'Ver período '+items[0].id,exact:true});
      await detail.click();
      const dialog=page.getByRole('dialog');
      await expect(dialog.getByText('Período contable #'+items[0].id,{exact:true})).toBeVisible();
      await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    }else await expect(host.getByText('No se encontraron períodos',{exact:true})).toBeVisible();
    const desde=filters.locator('input[formcontrolname="fechaDesde"]');
    const hasta=filters.locator('input[formcontrolname="fechaHasta"]');
    await desde.fill('2099-12-31');
    await hasta.fill('2099-01-01');
    await filters.getByRole('button',{name:'Aplicar',exact:true}).click();
    await expect(host.getByText('La fecha inicial no puede ser posterior a la fecha final.',{exact:true}).first()).toBeVisible();
    const [reset]=await Promise.all([waitGet(page,periodPath,{fechaDesde:null,fechaHasta:null}),filters.getByRole('button',{name:'Limpiar filtros',exact:true}).click()]);
    const restored=paged(await envelope(reset,periodPath),20);
    await geometry(page,c.path,filters);
    console.log('QA_LOTE09_LIVE_PERIODS=PASS populated='+Boolean(restored.length)+' ownership=NOT_CERTIFIED');
    return {path:c.path,responsive:16,businessWrites:0,readValidated:true,populated:restored.length>0,filter:true,ownership:'NOT_CERTIFIED'};
  }
  check(grants.esAdministrador===true,'effective administrator');
  const reads=reportPaths.map(path=>waitGet(page,path));
  const audit=c.path==='/auditoria'?waitGet(page,'/auditoria'):null;
  await page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'});
  const host=await reports(page,await Promise.all(reads));
  if(!audit){
    await geometry(page,c.path,host.locator('.metrics-grid'));
    return {path:c.path,responsive:16,businessWrites:0,readValidated:true,populated:true,reports:4,tabs:3};
  }
  const first=paged(await envelope(await audit,'/auditoria'),25);
  check(first.length>0,'populated audit');
  const section=page.locator('.bitacora-section');
  const action=section.locator('button[aria-expanded]:visible').first();
  await expect(action).toBeVisible();
  await action.click();
  await expect(section.locator('.detalle-panel:visible')).toHaveCount(1);
  await action.click();
  await expect(section.locator('.detalle-panel:visible')).toHaveCount(0);
  const input=section.getByPlaceholder('Texto libre...');
  const absent='QA-UI-01-SIN-REGISTROS-'+process.env.GITHUB_RUN_ID;
  const [empty]=await Promise.all([waitGet(page,'/auditoria',{texto:absent}),input.fill(absent)]);
  check(paged(await envelope(empty,'/auditoria'),25).length===0,'empty audit filter');
  await expect(section.locator('.empty:visible')).toHaveText('No hay registros de auditoría con estos filtros.');
  const [reset]=await Promise.all([waitGet(page,'/auditoria',{texto:null}),section.getByRole('button',{name:'Limpiar filtros',exact:true}).click()]);
  check(paged(await envelope(reset,'/auditoria'),25).length>0,'audit recovery');
  await geometry(page,c.path,section.locator('mat-paginator'));
  console.log('QA_LOTE09_LIVE_AUDIT=PASS populated=true');
  return {path:c.path,responsive:16,businessWrites:0,readValidated:true,populated:true,reports:4,tabs:3,detail:true,filter:true};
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
          if(r.method()==='GET'&&protectedPaths.some(path=>apiMatch(u,path)||(u.origin===FRONT&&u.pathname.startsWith('/api'+path+'/'))))reads++;
        });
        for(const c of families){
          await page.goto(FRONT+c.path,{waitUntil:'domcontentloaded'});
          await page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/login',{timeout:45000});
          await expect(page.locator(c.host)).toHaveCount(0);
        }
        check(reads===0,'anonymous protected reads');
      }finally{await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      const routes=[];
      for(const c of families)routes.push(await checkList(page,c,grants));
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(businessWrites===0&&routes.length===3,'three routes and no writes');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,routes,businessWrites:0,skipped:0};
      writeFileSync('qa-ui01-lote09-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE09_LIVE=PASS routes=3 widths=16 writes=0 populated='+routes.filter(r=>r.populated).length);
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE09_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE09_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
