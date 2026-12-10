import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { bind } from './browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const path='/evaluaciones-proveedor';
const formSelector='app-evaluaciones-proveedor';
let stage='initial';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
function views(){
 const text=readFileSync(resolve(frontend,'src/app/testing/qa-responsive-catalog.ts'),'utf8').split('export const RESPONSIVE_VIEWPORTS = [')[1].split('] as const;')[0];
 const result=[...text.matchAll(/width:\s*(\d+),\s*height:\s*(\d+)/g)].map(m=>({width:Number(m[1]),height:Number(m[2])}));
 check(result.map(v=>v.width).join(',')==='320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560','official viewports');
 return result;
}
function match(path,params={}){
 return u=>u.origin===origin&&u.pathname==='/api'+path&&Object.entries(params).every(([k,v])=>v===null?!u.searchParams.has(k):u.searchParams.get(k)===v);
}
function read(page,path,params={}){
 const f=match(path,params);
 return page.waitForResponse(r=>r.request().method()==='GET'&&f(new URL(r.url())),{timeout:45000});
}
async function identity(r,cfg,status){
 check(r.status()===status,'HTTP status');
 const h=await r.request().allHeaders();
 check(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===String(cfg.tenant),'authorized tenant');
 check(r.headers()['x-solqaryn-environment']==='QA','QA response');
}
async function data(r,cfg){
 await identity(r,cfg,200);
 const body=await r.json();check(body.success===true&&body.data!=null,'response envelope');
 return body.data;
}
async function go(page,path){
 await page.goto(origin+path,{waitUntil:'domcontentloaded'});
 check(new URL(page.url()).origin===origin,'QA navigation origin');
}
async function geometry(page,content){
 for(const v of views()){
  await page.setViewportSize(v);
  await expect(content).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
 }
 await page.setViewportSize({width:1280,height:900});
}


function validPage(v,n){
 check(v&&Array.isArray(v.items)&&v.page===n&&v.pageSize===20,'page metadata');
 check(Number.isSafeInteger(v.totalCount)&&v.totalCount>=0&&v.totalPages===Math.ceil(v.totalCount/20),'total');
 check(v.items.length===Math.max(0,Math.min(20,v.totalCount-(n-1)*20)),'cardinality');
 check(v.items.every(x=>x&&[x.id,x.proveedorId,x.ordenCompraId,x.recepcionCompraId].every(i=>Number.isSafeInteger(i)&&i>0&&i<=2147483647))&&new Set(v.items.map(x=>x.id)).size===v.items.length,'row identities');
 return v;
}
export async function evaluationCase(page,cfg){
 const host=page.locator(formSelector),table=host.getByRole('region',{name:'Resultados de evaluación de proveedores'}),rows=table.locator('tbody tr');
 const listAlert=host.locator('mat-card-content > .center[role="alert"]'),detailAlert=host.locator('section > .center[role="alert"]');
 const retry=host.getByRole('button',{name:'Reintentar',exact:true}),apply=host.getByRole('button',{name:'Aplicar',exact:true}),clear=host.getByRole('button',{name:'Limpiar',exact:true});
 const next=host.getByRole('button',{name:'Siguiente',exact:true}),prev=host.getByRole('button',{name:'Anterior',exact:true});
 const input=host.locator('.filters [formcontrolname="proveedorId"]'),order=host.locator('.filters [formcontrolname="ordenCompraId"]'),receipt=host.locator('.filters [formcontrolname="recepcionCompraId"]');
 const from=host.locator('.filters [formcontrolname="desde"]'),to=host.locator('.filters [formcontrolname="hasta"]');
 const details=host.locator('mat-card.detail'),loading=host.locator('[role="status"][aria-busy="true"]');
 const listMatch=match(path),params={page:'1',pageSize:'20'};
 const reject=async r=>{if(r.request().method()!=='GET')return r.fallback();await r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});};
 async function render(v,n){
  validPage(v,n);await expect(table).toBeVisible();await expect(listAlert).toHaveCount(0);
  await expect(host.locator('footer > span')).toHaveText(v.totalCount+' registro(s)');
  await expect(host.locator('.pager > span')).toHaveText('Página '+n+' de '+(v.totalPages||1));
  if(v.items.length)await expect(rows.locator('td:first-child')).toHaveText(v.items.map(x=>String(x.id)));
  else await expect(table.getByText('No hay evaluaciones para los filtros seleccionados.',{exact:true})).toBeVisible();
  if(n===1)await expect(prev).toBeDisabled();else await expect(prev).toBeEnabled();
  if(n>=v.totalPages)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
 }
 stage='list_transport';
 await page.route(listMatch,reject);
 try{
  const first=read(page,path,params);await go(page,path);check((await first).status()===503,'controlled transport');
  await expect(listAlert).toContainText('No fue posible cargar las evaluaciones.');await expect(table).toHaveCount(0);
  await geometry(page,listAlert);
 }finally{await page.unroute(listMatch,reject);}
 stage='list_inconsistent_page';
 let release;const gate=new Promise(r=>{release=r;});
 const corrupt=async r=>{
  if(r.request().method()!=='GET')return r.fallback();
  const actual=await r.fetch({maxRedirects:0,maxRetries:0});
  check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','real QA list');
  const value=await actual.json();check(value.success===true,'real envelope');validPage(value.data,1);
  await gate;await r.fulfill({response:actual,json:{...value,data:{...value.data,page:2}}});
 };
 await page.route(listMatch,corrupt);
 try{
  const pending=read(page,path,params);await retry.click();await expect(loading).toBeVisible();await expect(listAlert).toHaveCount(0);await expect(table).toHaveCount(0);
  release();check((await data(await pending,cfg)).page===2,'corrupt metadata delivered');
  await expect(listAlert).toContainText('No fue posible cargar las evaluaciones.');await expect(table).toHaveCount(0);
 }finally{release();await page.unroute(listMatch,corrupt);}
 stage='list_recovery';
 let pending=read(page,path,params);await retry.click();let first=await data(await pending,cfg);await render(first,1);await geometry(page,table);
 const population=first.items.length?'POPULATED':'EMPTY';
 let paging='NOT_RUN_NO_RECORDS',detail='NOT_RUN_NO_RECORDS',combined='NOT_RUN_NO_RECORDS';
 if(first.totalPages>1){
  stage='paging';pending=read(page,path,{page:'2',pageSize:'20'});await next.click();
  const second=await data(await pending,cfg);await render(second,2);
  check(second.totalCount===first.totalCount&&!second.items.some(x=>first.items.some(y=>y.id===x.id)),'stable page boundary');
  pending=read(page,path,params);await prev.click();const returned=await data(await pending,cfg);await render(returned,1);
  check(returned.totalCount===first.totalCount&&returned.items.map(x=>x.id).join(',')===first.items.map(x=>x.id).join(','),'first page restored');
  first=returned;paging='PASS';
 }else if(first.items.length)paging='NOT_RUN_SINGLE_PAGE';
 if(first.items.length){
  const row=first.items[0],detailPath=path+'/'+row.id,dm=match(detailPath),button=host.getByRole('button',{name:'Ver evaluación '+row.id,exact:true});
  stage='detail_transport';await page.route(dm,reject);
  try{
   const failed=read(page,detailPath);await button.click();check((await failed).status()===503,'detail 503');
   await expect(detailAlert).toContainText('No fue posible cargar el detalle');await expect(details).toHaveCount(0);
  }finally{await page.unroute(dm,reject);}
  stage='detail_wrong_identity';
  const wrong=async r=>{
   if(r.request().method()!=='GET')return r.fallback();
   const actual=await r.fetch({maxRedirects:0,maxRetries:0});check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','real QA detail');
   const value=await actual.json();check(value.success===true&&value.data.id===row.id,'actual detail identity');
   await r.fulfill({response:actual,json:{...value,data:{...value.data,id:row.id===2147483647?row.id-1:row.id+1}}});
  };
  const detailRetry=host.getByRole('button',{name:'Reintentar detalle',exact:true});
  await page.route(dm,wrong);
  try{
   const failed=read(page,detailPath);await detailRetry.click();check((await data(await failed,cfg)).id!==row.id,'wrong detail delivered');
   await expect(detailAlert).toContainText('No fue posible cargar el detalle');await expect(details).toHaveCount(0);
  }finally{await page.unroute(dm,wrong);}
  stage='detail_recovery';pending=read(page,detailPath);await detailRetry.click();const v=await data(await pending,cfg);
  check(['id','proveedorId','ordenCompraId','recepcionCompraId','cantidadOrdenada','cantidadAceptada','cantidadDanada','cantidadSobrante'].every(k=>v[k]===row[k]),'authentic detail matches list');
  await expect(details).toContainText('Evaluación #'+row.id);await expect(detailAlert).toHaveCount(0);await geometry(page,details);detail='PASS';
  stage='combined_filters';await input.fill(String(row.proveedorId));await order.fill(String(row.ordenCompraId));await receipt.fill(String(row.recepcionCompraId));
  pending=read(page,path,{...params,proveedorId:String(row.proveedorId),ordenCompraId:String(row.ordenCompraId),recepcionCompraId:String(row.recepcionCompraId)});await apply.click();
  const result=await data(await pending,cfg);await render(result,1);
  check(result.items.some(x=>x.id===row.id)&&result.items.every(x=>x.proveedorId===row.proveedorId&&x.ordenCompraId===row.ordenCompraId&&x.recepcionCompraId===row.recepcionCompraId),'actual combined filter');
  await expect(details).toHaveCount(0);combined='PASS';
 }
 stage='invalid_filters';let invalidReads=0;
 const watch=r=>{if(r.method()==='GET'&&listMatch(new URL(r.url())))invalidReads++;};page.on('request',watch);
 try{
  for(const v of ['0','-1','1.5','2147483648']){
   await input.fill(v);await apply.click();await expect(listAlert).toContainText('identificadores');await expect(table).toHaveCount(0);
  }
  await input.fill('');await order.fill('');await receipt.fill('');await from.fill('2099-12-31');await to.fill('2000-01-01');
  await apply.click();await expect(listAlert).toContainText('rango de fechas');await expect(table).toHaveCount(0);check(invalidReads===0,'invalid filters did not read');
 }finally{page.off('request',watch);}
 stage='filtered_read';await from.fill('');await to.fill('');await input.fill('2147483647');
 pending=read(page,path,{...params,proveedorId:'2147483647'});await apply.click();const filtered=await data(await pending,cfg);await render(filtered,1);
 check(filtered.items.every(x=>x.proveedorId===2147483647),'real filter scope');
 const filteredState=filtered.items.length?'POPULATED':'EMPTY';
 stage='clear_filters';pending=read(page,path,{...params,proveedorId:null,ordenCompraId:null,recepcionCompraId:null,desdeUtc:null,hastaUtc:null});await clear.click();await render(await data(await pending,cfg),1);
 await expect(input).toHaveValue('');await expect(order).toHaveValue('');await expect(receipt).toHaveValue('');
 stage='generation_guard';const generate=host.locator('.generate');let generationGuard='NOT_RUN_NO_CREATE_PERMISSION';
 if(await generate.count()){
  const field=generate.locator('[formcontrolname="recepcionCompraId"]');await field.fill('0');await generate.getByRole('button',{name:'Generar',exact:true}).click();
  await expect(page.getByText('Ingrese una recepción válida.',{exact:true})).toBeVisible();await field.fill('');generationGuard='PASS';
 }
 return {listRecovery:'PASS',inconsistentPage:'PASS',invalidFilters:'PASS',clearFilters:'PASS',population,paging,detail,combined,filteredState,generationGuard};
}
async function main(){
 check(process.env.GITHUB_WORKFLOW==='QA - Validacion LIVE de evaluaciones de proveedor'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
 const user=process.env.QA_LIVE_USERNAME,password=process.env.QA_LIVE_PASSWORD,raw=process.env.QA_LIVE_TENANT;
 check(user&&password&&/^[1-9]\d{0,14}$/.test(raw??''),'configured existing QA account');
 const cfg=bind('live',Number(raw));
 const browser=await chromium.launch({headless:true});
 let ctx;
 try{
  ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
  let writes=0;
  await ctx.route('**/*',async r=>{
   const request=r.request(),u=new URL(request.url()),method=request.method();
   if(['GET','HEAD','OPTIONS'].includes(method)||(u.origin===origin&&method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return r.continue();
   writes++;return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
  stage='anonymous';
  for(const route of [path]){
   await go(page,route);
   await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
   await expect(page.locator('input[autocomplete="username"]')).toBeVisible();
  }
  stage='login';
  await go(page,'/login');
  await page.locator('input[autocomplete="username"]').fill(user);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.locator('#empresa-id').fill(raw);
  await page.getByRole('button',{name:'Entrar a la empresa'}).click();
  await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user,{tenant:cfg.tenant,user})).toBe(true);
  const result=await evaluationCase(page,cfg);
  stage='closure';check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:1,viewports:16,businessWrites:0,...result};
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-evaluation-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_EVALUATION_LIVE_AUTHENTICATED=PASS mandatory=2');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(()=>{console.error('QA_EVALUATION_LIVE=FAIL stage='+stage);process.exitCode=1;});
