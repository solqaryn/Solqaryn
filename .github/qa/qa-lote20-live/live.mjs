import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { bind } from '../qa-ui01-equivalence/browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const routes=[
  {route:'/plan-cuentas',api:'/cuentas-contables',host:'app-plan-cuentas',region:'Tabla de cuentas contables',empty:'No hay cuentas contables registradas.',tree:true},
  {route:'/periodos-contables',api:'/api/periodos-contables',host:'app-periodos-contables',region:'Tabla de períodos contables',empty:'No se encontraron períodos',total:'totalCount'},
  {route:'/asientos-contables',api:'/asientos-contables',host:'app-asientos-contables',region:'Tabla de asientos contables',empty:'No hay asientos contables que coincidan con los filtros.',total:'total'},
  {route:'/centros-costo',api:'/centros-costo',host:'app-centros-costo',region:'Tabla de centros de costo',empty:'Sin centros de costo',total:'total'}
];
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
  check(process.env.GITHUB_WORKFLOW==='QA - Contabilidad estandar LIVE autenticada'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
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
    const observer=r=>{const u=new URL(r.url());if(r.method()==='GET'&&u.origin===origin&&routes.some(c=>u.pathname==='/api'+c.api||u.pathname.startsWith('/api'+c.api+'/')))anonymousReads++;};
    page.on('request',observer);
    for(const {route} of routes){
      await go(page,route);
      await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
    }
    page.off('request',observer);check(anonymousReads===0,'no anonymous accounting read');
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
    check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&(grants.esAdministrador||['Finanzas:Ver','Configuracion:Ver'].every(p=>grants.permisos.includes(p))),'accounting read grants');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    await expect.poll(()=>page.evaluate(({tenant,user})=>
      localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
      localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),{tenant:raw,user})).toBe(true);
    const results=[];
    const unavailable=async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      await route.fulfill({status:503,json:{success:false,data:null,message:'QA lectura controlada',errors:[]}});
    };
    function normalize(c,value){
      const rows=[];
      if(c.tree){
        check(Array.isArray(value),'account tree array');
        function walk(nodes,parent){
          for(const item of nodes){
            check(item&&Array.isArray(item.subcuentas)&&(item.cuentaPadreId??null)===parent,'account hierarchy');
            rows.push(item);
            walk(item.subcuentas,item.id);
          }
        }
        walk(value,null);
      }else{
        check(Array.isArray(value?.items)&&Number.isSafeInteger(value[c.total])&&value[c.total]>=value.items.length,'paged accounting response');
        rows.push(...value.items);
      }
      check(rows.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0)&&new Set(rows.map(x=>x.id)).size===rows.length,'accounting row identities');
      return rows;
    }
    for(const c of routes){
      stage=c.route+' transport';
      const host=page.locator(c.host),retry=host.getByRole('button',{name:'Reintentar',exact:true}),table=host.getByRole('region',{name:c.region,exact:true});
      const endpoint=match(c.api);
      await page.route(endpoint,unavailable);
      try{
        const [failed]=await Promise.all([read(page,c.api),go(page,c.route)]);
        check(failed.status()===503,'injected read failure');
        await expect(retry).toBeVisible();await expect(table).toHaveCount(0);
      }finally{await page.unroute(endpoint,unavailable);}
      stage=c.route+' recovery';
      const [recovered]=await Promise.all([read(page,c.api),retry.click()]);
      const rows=normalize(c,await data(recovered,cfg));
      await expect(retry).toHaveCount(0);
      const ready=rows.length||c.route==='/asientos-contables'?table:host.getByText(c.empty,{exact:true});
      await expect(ready).toBeVisible();
      if(rows.length)await expect(table.getByRole('row')).toHaveCount(rows.length+1);
      else await expect(host.getByText(c.empty,{exact:true})).toBeVisible();
      stage=c.route+' responsive';
      const widths=[];
      for(const v of views()){
        await page.setViewportSize(v);
        await expect(host).toBeVisible();await expect(ready).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        widths.push(v.width);
      }
      await page.setViewportSize({width:1280,height:900});
      results.push({route:c.route,read:'PASS',recovery:'PASS',populated:rows.length>0,widths});
      console.log('QA_LOTE20_LIVE_ROUTE=PASS route='+c.route+' widths='+widths.length+' populated='+String(rows.length>0));
    }
    check(writes===0,'no attempted business mutations');
    writeFileSync(join(process.env.RUNNER_TEMP,'qa-lote20-live.json'),JSON.stringify({sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:4,businessWrites:0,routes:results},null,2)+'\n',{encoding:'utf8',mode:0o600});
    console.log('QA_LOTE20_LIVE_READ=PASS routes=4 widths=64 writes=0');
  }finally{if(ctx)await ctx.close();await browser.close();}
}
main().catch(error=>{console.error('QA_LOTE20_LIVE=FAIL stage='+stage+' kind='+(error?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_OR_ERROR'));process.exitCode=1;});
