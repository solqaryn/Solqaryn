import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
const frontend=process.cwd().endsWith('/frontend')?process.cwd():resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const liveOrigin='https://solqarynqa-nu.vercel.app';
const localFront='http://127.0.0.1:4200';
const localApi='http://127.0.0.1:5005';
export const lists=[
 {tag:'auditoria',route:'/auditoria',api:'/auditoria',host:'.bitacora-section',empty:'No hay registros de auditoría con estos filtros.',filter:'audit'},
 {tag:'periodos',route:'/periodos-contables',api:'/api/periodos-contables',host:'app-periodos-contables',empty:'No se encontraron períodos',filter:'period'},
 {tag:'solicitudes',route:'/solicitudes-compra',api:'/solicitudes-compra',host:'app-solicitudes-compra-shell',empty:'No se encontraron solicitudes',filter:'request'},
 {tag:'ordenes',route:'/ordenes-compra',api:'/ordenes-compra',host:'app-ordenes-compra-shell',empty:'No se encontraron órdenes',filter:'order'},
 ...['colores','tallas','marcas','modelos'].map(tag=>({tag,route:'/'+tag,api:'/'+tag,host:'app-catalogo-producto-list',empty:'No hay '+tag+' que coincidan con los filtros.',filter:'catalog'}))
];
export const reportRoute='/centro-reportes/administrativos';
function scope(){
 if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1')throw Error('QA scope');
}
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
function viewports(){
 const c=readFileSync(resolve(frontend,'src/app/testing/qa-responsive-catalog.ts'),'utf8').split('export const RESPONSIVE_VIEWPORTS = [')[1].split('] as const;')[0];
 const v=[...c.matchAll(/width:\s*(\d+),\s*height:\s*(\d+)/g)].map(m=>({width:Number(m[1]),height:Number(m[2])}));
 check(v.map(x=>x.width).join(',')==='320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560','official viewports');
 return v;
}
export function bind(mode,tenant){
 scope();
 check(Number.isSafeInteger(tenant)&&tenant>0,'tenant');
 if(mode==='local')check(process.env.E2E_TENANT_ID==='1'&&process.env.PHASE7_API_URL===localApi&&process.env.PLAYWRIGHT_TEST_BASE_URL===localFront&&process.env.ConnectionStrings__DefaultConnection?.startsWith('Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;'),'isolated local runner');
 else check(mode==='live','mode');
 return {front:mode==='live'?liveOrigin:localFront,api:mode==='live'?liveOrigin:localApi,prefix:mode==='live'?'/api':'',tenant,mode};
}
function matches(cfg,path,params={}){
 return u=>((cfg.mode==='live'&&u.origin===cfg.api)||(cfg.mode==='local'&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&!u.username&&!u.password))&&u.pathname===cfg.prefix+path&&Object.entries(params).every(([k,v])=>u.searchParams.get(k)===v);
}
function read(page,cfg,path,params={}){
 const f=matches(cfg,path,params);
 return page.waitForResponse(r=>r.request().method()==='GET'&&f(new URL(r.url())),{timeout:45000});
}
async function data(response,cfg){
 check(response.status()===200,'HTTP read');
 const h=await response.request().allHeaders();
 check(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===String(cfg.tenant),'authenticated tenant');
 if(cfg.mode==='live')check(response.headers()['x-solqaryn-environment']==='QA','QA environment');
 const body=await response.json();check(body.success===true,'response envelope');
 return body.data;
}
function rows(value,catalog){
 const a=catalog?value:value?.items;
 check(Array.isArray(a)&&a.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0),'list identities');
 if(!catalog)check(Number.isInteger(value.totalCount)&&value.totalCount>=a.length,'list count');
 return a;
}
async function geometry(page){
 await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
}
async function errorCycle(page,cfg,path,navigate,retry,hidden,loading){
 let calls=0;
 let releaseFirst;
 const firstGate=new Promise(resolve=>{releaseFirst=resolve;});
 const match=matches(cfg,path);
 const handler=async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  ++calls;
  if(calls===1){await firstGate;return route.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});}
  if(calls===2)return route.fulfill({status:200,json:{success:false,data:null,message:'QA rechazo controlado',errors:[]}});
  return route.fallback();
 };
 await page.route(match,handler);
 try{
  const initial=read(page,cfg,path);await navigate();
  await expect(loading).toBeVisible();await expect(hidden).toHaveCount(0);
  releaseFirst();check((await initial).status()===503,'injected transport');
  await expect(retry).toBeVisible();await expect(hidden).toHaveCount(0);
  const negative=read(page,cfg,path);await retry.click();const bad=await negative;
  check(bad.status()===200&&(await bad.json()).success===false,'injected negative envelope');
  await expect(retry).toBeVisible();await expect(hidden).toHaveCount(0);
 }finally{releaseFirst();await page.unroute(match,handler);}
 check(calls===2,'exact error requests');
 const recovered=read(page,cfg,path);await retry.click();const value=await data(await recovered,cfg);
 await expect(retry).toHaveCount(0);
 return value;
}
export async function listRecovery(page,cfg,c){
 await page.setViewportSize({width:1280,height:900});
 const host=page.locator(c.host),catalog=c.filter==='catalog';
 const hidden=host.locator(c.filter==='audit'?'.audit-table-scroll':c.filter==='period'?'.table-wrap':catalog?'table':'.app-data-table');
 const retryHost=c.filter==='order'?host.locator('app-feedback-state').filter({hasText:'No fue posible cargar las órdenes de compra'}):host;
 const retry=retryHost.getByRole('button',{name:'Reintentar',exact:true});
 const titles={audit:'Cargando registros de auditoría',period:'Cargando períodos contables',request:'Cargando solicitudes…',order:'Cargando órdenes de compra'};
 const loading=host.getByText(catalog?'Cargando '+c.tag:titles[c.filter],{exact:true});
 const render=async(value,filtered)=>{
  const entries=rows(value,catalog);
  if(entries.length){
   await expect(hidden).toBeVisible();
   const table=hidden.locator('tbody tr');
   await expect(table).toHaveCount(entries.length);
  }else{
   const label=catalog&&!filtered?'No hay '+c.tag+' registrados.':c.empty;
   await expect.poll(async()=>{for(const e of await host.getByText(label,{exact:true}).all())if(await e.isVisible())return true;return false;}).toBe(true);
  }
  await expect(loading).toHaveCount(0);
  await expect(retry).toHaveCount(0);
  return entries;
 };
 const recovered=await errorCycle(page,cfg,c.api,()=>page.goto(cfg.front+c.route,{waitUntil:'domcontentloaded'}),retry,hidden,loading);
 await render(recovered,false);
 const tag='QA-NO-EXISTE-'+process.env.GITHUB_RUN_ID+'-'+c.tag;
 let params,act,clear,reset;
 if(c.filter==='audit'){
  const input=host.getByPlaceholder('Texto libre...');
  params={texto:tag,page:'1'};act=()=>input.fill(tag);
  clear=()=>host.getByRole('button',{name:'Limpiar filtros',exact:true}).click();reset={texto:null,page:'1'};
 }else if(c.filter==='period'){
  const form=host.getByRole('form',{name:'Filtros de períodos contables'});
  await form.locator('input[formcontrolname="fechaDesde"]').fill('2098-01-02');
  await form.locator('input[formcontrolname="fechaHasta"]').fill('2098-01-01');
  let invalidReads=0;
  const listener=r=>{if(r.method()==='GET'&&matches(cfg,c.api)(new URL(r.url())))invalidReads++;};
  page.on('request',listener);
  await form.getByRole('button',{name:'Aplicar',exact:true}).click();
  await expect(host.getByText('La fecha inicial no puede ser posterior a la fecha final.',{exact:true}).first()).toBeVisible();
  page.off('request',listener);check(invalidReads===0,'invalid interval did not call API');
  await form.locator('input[formcontrolname="fechaHasta"]').fill('2098-01-02');
  params={fechaDesde:'2098-01-02',fechaHasta:'2098-01-02T23:59:59.999999Z',page:'1'};
  act=()=>form.getByRole('button',{name:'Aplicar',exact:true}).click();
  clear=()=>form.getByRole('button',{name:'Limpiar filtros',exact:true}).click();reset={fechaDesde:null,fechaHasta:null,page:'1'};
 }else if(catalog){
  const filters=host.locator('.app-table-filters');
  params={buscar:tag};act=()=>filters.locator('input').first().fill(tag);
  clear=()=>filters.getByRole('button',{name:'Limpiar filtros',exact:true}).click();reset={buscar:null};
 }else{
  const filters=host.locator('.app-table-filters');
  await filters.locator('input').first().fill(tag);
  params={numero:tag,page:'1'};act=()=>filters.getByRole('button',{name:c.filter==='order'?'Filtrar':'Aplicar filtros',exact:true}).click();
  clear=()=>filters.getByRole('button',{name:'Limpiar',exact:true}).click();reset={numero:null,page:'1'};
 }
 const filtered=read(page,cfg,c.api,params);await act();const result=await data(await filtered,cfg);
 const filteredRows=await render(result,true);
 if(c.filter!=='period')check(filteredRows.length===0,'unique filter returned records');
 if(filteredRows.length===0){
  const empty=host.getByText(c.empty,{exact:true});
  for(const vp of viewports()){
   await page.setViewportSize(vp);
   await expect.poll(async()=>{for(const e of await empty.all())if(await e.isVisible())return true;return false;}).toBe(true);
   await geometry(page);
  }
 }else{
  await expect(hidden).toBeVisible();
  for(const vp of viewports()){await page.setViewportSize(vp);await geometry(page);}
 }
 await page.setViewportSize({width:1280,height:900});
 const cleared=read(page,cfg,c.api,reset);await clear();await render(await data(await cleared,cfg),false);
 console.log('QA_EQUIVALENCE_LIST_'+cfg.mode.toUpperCase()+'_'+c.tag.toUpperCase()+'=PASS');
}
export async function reportRecovery(page,cfg){
 await page.setViewportSize({width:1280,height:900});
 const host=page.locator('app-reportes-administrativos');
 const path='/reportes-administrativos/resumen';
 const match=matches(cfg,path);
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const handler=async r=>{
  if(r.request().method()!=='GET')return r.fallback();
  await gate;
  return r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte reportes',errors:[]}});
 };
 await page.route(match,handler);
 try{
  const pending=read(page,cfg,path);await page.goto(cfg.front+reportRoute,{waitUntil:'domcontentloaded'});
  await expect(host.locator('.loading-state')).toBeVisible();
  await expect(host.locator('.metrics-grid')).toHaveCount(0);
  release();check((await pending).status()===503,'report transport');
  await expect(host.getByRole('alert')).toBeVisible();await expect(host.locator('.metrics-grid')).toHaveCount(0);
 }finally{release();await page.unroute(match,handler);}
 const update=host.getByRole('button',{name:'Actualizar',exact:true});
 const recovered=read(page,cfg,path);await update.click();const summary=await data(await recovered,cfg);
 check(summary&&Array.isArray(summary.alertas)&&Array.isArray(summary.actividadPorModulo),'report summary');
 await expect(host.locator('.metrics-grid')).toBeVisible();
 const dates=host.locator('.periodo input[type="date"]');
 const previous=[await dates.nth(0).inputValue(),await dates.nth(1).inputValue()];
 await dates.nth(0).fill('2098-01-02');await dates.nth(1).fill('2098-01-01');
 let invalid=0;const reportReads=['/resumen','/usuarios-accesos','/roles-permisos','/auditoria-resumen'].map(s=>matches(cfg,'/reportes-administrativos'+s));
 const listener=r=>{if(r.method()==='GET'&&reportReads.some(f=>f(new URL(r.url()))))invalid++;};
 page.on('request',listener);
 await update.click();
 await expect(host.getByRole('alert')).toContainText('fecha desde');
 await expect(host.locator('.metrics-grid')).toHaveCount(0);
 page.off('request',listener);check(invalid===0,'invalid report range');
 await dates.nth(0).fill(previous[0]);await dates.nth(1).fill(previous[1]);
 const valid=read(page,cfg,path);await update.click();await data(await valid,cfg);
 await expect(host.locator('.metrics-grid')).toBeVisible();
 for(const vp of viewports()){await page.setViewportSize(vp);await expect(host.locator('.metrics-grid')).toBeVisible();await geometry(page);}
 console.log('QA_EQUIVALENCE_REPORT_'+cfg.mode.toUpperCase()+'=PASS');
}
async function guardContext(browser){
 const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false});
 const p=await ctx.newPage();
 for(const route of [...lists.map(c=>c.route),reportRoute]){
  await p.goto(liveOrigin+route);
  await p.waitForURL(u=>u.origin===liveOrigin&&u.pathname==='/login',{timeout:45000});
  await expect(p.locator('input[autocomplete="username"]')).toBeVisible();
  await expect(p.locator('input[autocomplete="current-password"]')).toBeVisible();
 }
 await ctx.close();
 console.log('QA_EQUIVALENCE_ANONYMOUS_BROWSER=PASS routes=9');
}
async function liveAuthenticated(browser){
 const user=process.env.QA_LIVE_USERNAME,password=process.env.QA_LIVE_PASSWORD,raw=process.env.QA_LIVE_TENANT;
 if(!user||!password||!raw){
  console.log('QA_EQUIVALENCE_AUTHENTICATED=NOT_RUN_MISSING_EXISTING_QA_ACCOUNT');
  if(process.env.GITHUB_OUTPUT) {
   const {appendFileSync}=await import('node:fs');appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=not_run\n');
  }
  return;
 }
 check(/^\d+$/.test(raw),'designated tenant');const cfg=bind('live',Number(raw));
 const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false});
 let writes=0;
 await ctx.route(u=>u.origin===liveOrigin&&u.pathname.startsWith('/api/'),async r=>{
  const req=r.request(),path=new URL(req.url()).pathname;
  if(!['GET','HEAD','OPTIONS'].includes(req.method())&&!(req.method()==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(path))){writes++;await r.abort();return;}
  await r.continue();
 });
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(30000);
  await p.goto(liveOrigin+'/login');
  await p.locator('input[autocomplete="username"]').fill(user);
  await p.locator('input[autocomplete="current-password"]').fill(password);
  await p.locator('button[type="submit"]').click();
  await p.locator('#empresa-id').fill(raw);
  await p.getByRole('button',{name:'Entrar a la empresa'}).click();
  await p.waitForURL(u=>u.origin===liveOrigin&&u.pathname!=='/login',{timeout:45000});
  await expect(p.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  await expect.poll(()=>p.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user,{tenant:cfg.tenant,user})).toBe(true);
  // Existing account only: normal login and authorized API reads; no changes to users, grants or business records.
  for(const c of lists)await listRecovery(p,cfg,c);
  await reportRecovery(p,cfg);
  check(writes===0,'no business mutations');
  console.log('QA_EQUIVALENCE_AUTHENTICATED=PASS routes=9');
  const {appendFileSync}=await import('node:fs');appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{await ctx.close();}
}
async function main(){
 scope();
 const browser=await chromium.launch({headless:true});
 try{await guardContext(browser);await liveAuthenticated(browser);}
 catch(e){console.error('QA_EQUIVALENCE_BROWSER=FAIL',e?.name||'Error');process.exitCode=1;}
 finally{await browser.close();}
}
if(process.argv[2]==='live')main().catch(e=>{console.error('QA_EQUIVALENCE_BOOT=FAIL',e?.name||'Error');process.exitCode=1;});
