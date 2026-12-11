import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { bind } from '../qa-ui01-equivalence/browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app', path='/finanzas';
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
  check(process.env.GITHUB_WORKFLOW==='QA - Finanzas cierre causal sin migracion'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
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
    let anonymousReads=0;const observer=r=>{if(r.method()==='GET'&&new URL(r.url()).pathname.startsWith('/api/finanzas/'))anonymousReads++;};
    page.on('request',observer);await go(page,path);await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
    page.off('request',observer);check(anonymousReads===0,'no anonymous financial read');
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
    check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&(grants.esAdministrador||grants.permisos.includes('Finanzas:Ver')),'financial read grant');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    await expect.poll(()=>page.evaluate(({tenant,user})=>
      localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
      localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),{tenant:raw,user})).toBe(true);
    const host=page.locator('app-finanzas'),table=host.getByRole('region',{name:'Movimientos financieros'}),rows=table.locator('tbody tr');
    const alert=host.getByRole('alert'),retry=host.getByRole('button',{name:'Consultar nuevamente'});
    const summary=host.locator('.stats-grid');
    const bad=async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      await route.fulfill({status:503,json:{success:false,data:null,message:'QA lectura controlada',errors:[]}});
    };
    const listMatch=match(path+'/movimientos');
    stage='transport';
    await page.route(listMatch,bad);
    try{
      await go(page,path);await expect(alert).toBeVisible();await expect(summary).toHaveCount(0);await expect(table).toHaveCount(0);
    }finally{await page.unroute(listMatch,bad);}
    stage='shape';
    const mutate=async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      const actual=await route.fetch({maxRedirects:0,maxRetries:0});
      check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','real source');
      const body=await actual.json();check(body.success===true&&Array.isArray(body.data),'real list');
      await route.fulfill({response:actual,json:{...body,data:[null]}});
    };
    await page.route(listMatch,mutate);
    try{
      const p=read(page,path+'/movimientos');await retry.click();const r=await p;
      check((await r.json()).data[0]===null,'incompatible body delivered');
      await expect(alert).toBeVisible();await expect(summary).toHaveCount(0);
    }finally{await page.unroute(listMatch,mutate);}
    stage='recovery';
    const m=read(page,path+'/movimientos'),s=read(page,path+'/resumen');
    const rev=grants.esAdministrador?read(page,path+'/revisiones'):null;
    await retry.click();
    const actual=await data(await m,cfg),stats=await data(await s,cfg);
    if(rev)check(Array.isArray(await data(await rev,cfg)),'admin revisions array');
    check(Array.isArray(actual)&&actual.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0&&typeof x.concepto==='string'&&Number.isFinite(x.monto))&&new Set(actual.map(x=>x.id)).size===actual.length,'movement identity');
    check(Number.isFinite(stats.ingresosTotales)&&Number.isFinite(stats.egresosTotales)&&Number.isFinite(stats.balanceOperativo),'summary contract');
    check(stats.solicitudesPersistentes===true,'deployed persistent capability');
    await expect(alert).toHaveCount(0);await expect(summary).toBeVisible();await expect(table).toBeVisible();
    const population=actual.length?'POPULATED':'EMPTY';let detail='NOT_RUN_NO_RECORDS';
    if(actual.length){
      await expect(rows).toHaveCount(actual.length);
      const first=actual[0],view=table.getByRole('button',{name:'Ver movimiento '+first.id});
      await expect(view).toBeVisible();await view.click();
      const dialog=page.getByRole('dialog');await expect(dialog).toContainText(first.concepto);
      await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();detail='PASS';
    }else await expect(table.getByText('No hay movimientos que coincidan con los filtros.',{exact:true})).toBeVisible();
    stage='responsive';const validatedWidths=[];
    for(const v of views()){
      await page.setViewportSize(v);await expect(summary).toBeVisible();await expect(table).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      validatedWidths.push(v.width);
    }
    check(writes===0,'no attempted business mutations');
    writeFileSync(join(process.env.RUNNER_TEMP,'qa-finanzas-atomico-live-results.json'),JSON.stringify({sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:1,businessWrites:0,population,detail,validatedWidths,recovery:'PASS',shape:'PASS',summary:'PASS',persistentCapability:'PASS'},null,2)+'\n',{encoding:'utf8',mode:0o600});
    appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
    console.log('QA_LOTE22_LIVE_READ=PASS widths=16 writes=0 population='+population);
    console.log('QA_LOTE22_LIVE_PERSISTENT_CAPABILITY=PASS');
  }finally{if(ctx)await ctx.close();await browser.close();}
}
main().catch(error=>{console.error('QA_LOTE22_LIVE=FAIL stage='+stage+' kind='+(error?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_OR_ERROR'));process.exitCode=1;});
