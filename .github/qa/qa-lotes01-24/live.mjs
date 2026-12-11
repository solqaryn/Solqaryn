import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { bind } from '../qa-ui01-equivalence/browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app', path='/perfil';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
function views(){
  const text=readFileSync(resolve(frontend,'src/app/testing/qa-responsive-catalog.ts'),'utf8').split('export const RESPONSIVE_VIEWPORTS = [')[1].split('] as const;')[0];
  const result=[...text.matchAll(/width:[ ]*([0-9]+),[ ]*height:[ ]*([0-9]+)/g)].map(m=>({width:Number(m[1]),height:Number(m[2])}));
  check(result.map(v=>v.width).join(',')==='320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560','official viewports');
  return result;
}
function match(endpoint){return u=>u.origin===origin&&u.pathname==='/api'+endpoint;}
function read(page,endpoint){const f=match(endpoint);return page.waitForResponse(r=>r.request().method()==='GET'&&f(new URL(r.url())),{timeout:45000});}
async function data(r,cfg){
  const headers=await r.request().allHeaders();
  check(r.status()===200&&headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(cfg.tenant)&&r.headers()['x-solqaryn-environment']==='QA','authorized QA response');
  const body=await r.json();check(body.success===true&&body.data!=null,'response envelope');return body.data;
}
async function go(page,route){await page.goto(origin+route,{waitUntil:'domcontentloaded'});check(new URL(page.url()).origin===origin,'QA origin');}
async function main(){
  check(process.env.GITHUB_WORKFLOW==='QA - Reconciliacion coordinada lotes 01 a 24'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
  const user=process.env.QA_LIVE_USERNAME,password=process.env.QA_LIVE_PASSWORD,raw=process.env.QA_LIVE_TENANT;
  check(user&&password&&/^[1-9][0-9]{0,14}$/.test(raw??'')&&Number.isSafeInteger(Number(raw)),'configured QA account');
  const cfg=bind('live',Number(raw));
  const browser=await chromium.launch({headless:true});let ctx;
  try{
    ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    let writes=0;
    await ctx.route('**/*',async r=>{
      const req=r.request(),u=new URL(req.url()),method=req.method();
      if(['GET','HEAD','OPTIONS'].includes(method)||(u.origin===origin&&method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return r.continue();
      writes++;return r.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='anonymous';
    let anonymousReads=0;
    const observer=r=>{const p=new URL(r.url()).pathname;if(r.method()==='GET'&&(p==='/api/perfil'||p.startsWith('/api/dashboard/')))anonymousReads++;};
    page.on('request',observer);
    for(const route of ['/perfil','/dashboard']){
      await go(page,route);
      await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
    }
    page.off('request',observer);check(anonymousReads===0,'no anonymous profile or dashboard read');
    stage='login';
    await go(page,'/login');
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    const username=form.locator('input[autocomplete="username"]');
    const passwordInput=form.locator('input[autocomplete="current-password"]');
    const submit=form.locator('button[type="submit"]');
    await expect(form).toBeVisible();
    await username.fill(user);await passwordInput.fill(password);await expect(submit).toBeEnabled();
    const authReply=page.waitForResponse(r=>r.request().method()==='POST'&&match('/auth/login')(new URL(r.url())),{timeout:90000});
    await submit.click();
    const auth=await authReply;
    check(auth.status()===200&&auth.headers()['x-solqaryn-environment']==='QA','QA login response');
    const authBody=await auth.json();
    check(authBody?.success===true&&typeof authBody.data?.token==='string'&&authBody.data.token.length>0&&
      authBody.data.nombreUsuario?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),'designated account');
    stage='membership';
    const tenantInput=page.locator('#empresa-id');
    const tenantButton=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
    await expect(tenantInput).toBeVisible({timeout:45000});
    await tenantInput.fill(raw);await expect(tenantButton).toBeEnabled();
    const membershipReply=read(page,'/tenant-context/'+cfg.tenant);
    const grantsReply=read(page,'/permisos/mis-permisos/empresa/'+cfg.tenant);
    await tenantButton.click();
    const membership=await membershipReply;
    check(membership.status()===200&&membership.headers()['x-solqaryn-environment']==='QA'&&
      (await membership.request().allHeaders()).authorization?.startsWith('Bearer '),'verified membership response');
    const member=await membership.json();
    check(member?.success===true&&String(member.data?.empresaId)===raw,'verified tenant identity');
    const grants=await data(await grantsReply,cfg);
    check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&(grants.esAdministrador||grants.permisos.includes('Dashboard:Ver')),'dashboard read grant');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    await expect.poll(()=>page.evaluate(({tenant,user})=>
      localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
      localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),{tenant:raw,user})).toBe(true);
    const profile=page.locator('app-perfil'), dash=page.locator('app-dashboard');
    const unavailable=async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      await route.fulfill({status:503,json:{success:false,data:null,message:'QA lectura controlada',errors:[]}});
    };
    async function widths(host,ready){
      const result=[];
      for(const v of views()){
        await page.setViewportSize(v);
        await expect(host).toBeVisible();await expect(ready).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        result.push(v.width);
      }
      await page.setViewportSize({width:1280,height:900});return result;
    }
    stage='perfil-transport';
    const profileMatch=match('/perfil');
    const retryProfile=profile.getByRole('button',{name:'Reintentar',exact:true});
    await page.route(profileMatch,unavailable);
    try{
      await go(page,'/perfil');await expect(retryProfile).toBeVisible();
      await expect(profile.locator('.perfil-layout')).toHaveCount(0);
    }finally{await page.unroute(profileMatch,unavailable);}
    stage='perfil-identity';
    const wrongIdentity=async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      const real=await route.fetch({maxRedirects:0,maxRetries:0});
      check(real.status()===200&&real.headers()['x-solqaryn-environment']==='QA','profile source');
      const body=await real.json();check(body.success&&body.data?.id===member.data.usuarioId,'own profile');
      await route.fulfill({response:real,json:{...body,data:{...body.data,id:body.data.id===2147483647?1:body.data.id+1}}});
    };
    await page.route(profileMatch,wrongIdentity);
    try{
      await retryProfile.click();await expect(retryProfile).toBeVisible();
      await expect(profile.locator('.perfil-layout')).toHaveCount(0);
    }finally{await page.unroute(profileMatch,wrongIdentity);}
    stage='perfil-recovery';
    const profileRead=read(page,'/perfil');await retryProfile.click();
    const own=await data(await profileRead,cfg);
    check(own.id===member.data.usuarioId&&typeof own.nombreUsuario==='string'&&typeof own.nombreCompleto==='string','own profile identity');
    await expect(profile.locator('input[formcontrolname="nombreUsuario"]')).toHaveValue(own.nombreUsuario);
    await expect(profile.locator('input[formcontrolname="nombreCompleto"]')).toHaveValue(own.nombreCompleto);
    await expect(profile.locator('.perfil-layout')).toBeVisible();
    stage='perfil-local-validation';
    const file=profile.locator('input[type="file"]');
    await file.setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.alloc(0)});
    await expect(profile.getByText('Selecciona una fotografía no vacía de hasta 5 MB.',{exact:true})).toBeVisible();
    await file.setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XhZ8AAAAASUVORK5CYII=','base64')});
    const cancel=profile.getByRole('button',{name:'Cancelar selección',exact:true});
    await expect(cancel).toBeVisible();await cancel.click();await expect(cancel).toHaveCount(0);
    const newPassword=profile.locator('input[formcontrolname="passwordNueva"]');
    await newPassword.fill('qa-fixture-invalid');await newPassword.blur();
    await expect(profile.getByRole('button',{name:'Cambiar contraseña',exact:true})).toBeDisabled();
    await newPassword.clear();
    stage='perfil-responsive';
    const profileWidths=await widths(profile,profile.locator('.perfil-layout'));
    stage='dashboard-transport';
    const summaryMatch=match('/dashboard/resumen');
    const retryDash=dash.getByRole('button',{name:'Consultar nuevamente',exact:true});
    await page.route(summaryMatch,unavailable);
    try{
      await go(page,'/dashboard');await expect(retryDash).toBeVisible();
      await expect(dash.locator('.dashboard-shell')).toHaveCount(0);
    }finally{await page.unroute(summaryMatch,unavailable);}
    stage='dashboard-recovery';
    const summaryRead=read(page,'/dashboard/resumen');
    const configRead=read(page,'/dashboard/kpis/configuracion');
    const kpiRead=read(page,'/dashboard/kpis/resueltos');
    const suggestionsRead=read(page,'/automatizaciones/sugerencias');
    await retryDash.click();
    const summary=await data(await summaryRead,cfg);
    check(Number.isInteger(summary.totalProductos)&&Number.isInteger(summary.ventasDelMes)&&Array.isArray(summary.ultimasVentas),'dashboard summary');
    async function list(r){const h=await r.request().allHeaders();
      check(r.status()===200&&r.headers()['x-solqaryn-environment']==='QA'&&h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===raw,'dashboard authorized list');
      const a=await r.json();check(Array.isArray(a),'dashboard list');return a;}
    const config=await list(await configRead),kpis=await list(await kpiRead);
    const reminders=await data(await suggestionsRead,cfg);
    check(config.length===11&&new Set(config.map(x=>x.metricKey)).size===11&&kpis.length===config.filter(x=>x.habilitado).length&&Array.isArray(reminders.sugerencias),'dashboard contract');
    await expect(dash.locator('.dashboard-shell')).toBeVisible();
    await expect(dash.locator('.metric-card')).toHaveCount(Math.min(6,kpis.length));
    await expect(dash.locator('.dashboard-feedback')).toHaveCount(0);
    if(grants.esAdministrador){const settings=dash.locator('.dashboard-settings');await expect(settings).toBeVisible();await settings.locator('summary').click();await expect(settings.locator('.setting-item')).toHaveCount(11);await settings.locator('summary').click();}
    else await expect(dash.locator('.dashboard-settings')).toHaveCount(0);
    stage='dashboard-kpi-recovery';
    const kpiMatch=match('/dashboard/kpis/resueltos');
    await page.route(kpiMatch,unavailable);
    try{
      await go(page,'/dashboard');await expect(dash.getByRole('button',{name:'Consultar indicadores',exact:true})).toBeVisible();
      await expect(dash.locator('.metric-card')).toHaveCount(0);
    }finally{await page.unroute(kpiMatch,unavailable);}
    await dash.getByRole('button',{name:'Consultar indicadores',exact:true}).click();
    await expect(dash.getByRole('button',{name:'Consultar indicadores',exact:true})).toHaveCount(0);
    stage='dashboard-responsive';
    const dashboardWidths=await widths(dash,dash.locator('.dashboard-shell'));
    check(writes===0,'no attempted business mutations');
    writeFileSync(join(process.env.RUNNER_TEMP,'qa-lotes23-24-live.json'),JSON.stringify({sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:2,businessWrites:0,profile:{identity:'PASS',recovery:'PASS',validation:'PASS',widths:profileWidths},dashboard:{summary:'PASS',recovery:'PASS',kpis:'PASS',widths:dashboardWidths}},null,2)+'\n',{encoding:'utf8',mode:0o600});
    console.log('QA_LOTES23_24_LIVE_READ=PASS routes=2 widths=32 writes=0');
  }finally{if(ctx)await ctx.close();await browser.close();}
}
main().catch(error=>{console.error('QA_LOTES23_24_LIVE=FAIL stage='+stage+' kind='+(error?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_OR_ERROR'));process.exitCode=1;});
