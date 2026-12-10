import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { bind } from './browser.mjs';
import { pathToFileURL } from 'node:url';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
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


export const cases=[
 {slug:'cotizaciones',path:'/cotizaciones',host:'app-cotizaciones-list',size:10,prefix:'COT-',empty:'Sin resultados.',states:['Borrador','Enviada','Aceptada','Rechazada','Convertida']},
 {slug:'pedidos',path:'/pedidos-venta',host:'app-pedidos-venta-list',size:10,prefix:'PED-',empty:'Sin resultados.',states:['Borrador','Confirmado','Anulado']},
 {slug:'devoluciones',path:'/devoluciones-clientes',host:'app-devoluciones-cliente-list',size:20,prefix:'#',empty:'No hay devoluciones para los filtros seleccionados.',states:['Borrador','Confirmada','Anulada']}
];
const id=v=>Number.isSafeInteger(v)&&v>0&&v<=2147483647;
const state=(c,v)=>typeof v==='number'?c.states[v-1]:c.states.includes(v)?v:undefined;
function validPage(c,v,n,filter=null,sale=null){
 check(v&&Array.isArray(v.items)&&v.page===n&&v.pageSize===c.size,'page metadata');
 check(Number.isSafeInteger(v.totalCount)&&v.totalCount>=0&&v.totalPages===Math.ceil(v.totalCount/c.size),'total');
 check(v.items.length===Math.max(0,Math.min(c.size,v.totalCount-(n-1)*c.size)),'cardinality');
 check(v.items.every(x=>x&&id(x.id)&&id(c.slug==='devoluciones'?x.ventaId:x.clienteId)&&state(c,x.estado)&&
  (filter===null||state(c,x.estado)===filter)&&(sale===null||x.ventaId===sale))&&new Set(v.items.map(x=>x.id)).size===v.items.length,'row identities or filters');
 return v;
}
export async function listCase(page,cfg,c){
 const host=page.locator(c.host),table=host.locator('table'),alert=host.getByRole('alert'),loading=host.locator('[role="status"][aria-busy="true"]');
 const retry=host.getByRole('button',{name:'Reintentar',exact:true}),next=host.getByRole('button',{name:'Siguiente',exact:true}),prev=host.getByRole('button',{name:'Anterior',exact:true});
 const footer=host.locator('footer'),empty=host.getByText(c.empty,{exact:true}),select=host.locator('mat-select').first();
 const initial={page:'1',pageSize:String(c.size),estado:null,ventaId:null};
 const listMatch=match(c.path);
 function phase(label){stage=c.slug+'_'+label;}
 async function render(v,n,filter=null,sale=null){
  validPage(c,v,n,filter,sale);
  await expect(alert).toHaveCount(0);await expect(loading).toHaveCount(0);
  if(v.items.length){
   await expect(table).toBeVisible();
   await expect(table.locator('tbody tr td:first-child')).toHaveText(v.items.map(x=>c.prefix+x.id));
   await expect(table.locator('tbody tr td:nth-child(4)')).toHaveText(v.items.map(x=>state(c,x.estado)));
   await expect(empty).toHaveCount(0);
  }else{
   await expect(empty).toBeVisible();
   if(c.slug==='cotizaciones')await expect(table).toHaveCount(0);
   else await expect(table).toBeVisible();
  }
  if(c.slug==='cotizaciones'&&v.totalCount===0){await expect(footer).toHaveCount(0);}
  else{
   await expect(footer.locator(':scope > span')).toHaveText(v.totalCount+' registro(s)');
   await expect(footer.getByText('Página '+n,{exact:true})).toBeVisible();
   if(n===1)await expect(prev).toBeDisabled();else await expect(prev).toBeEnabled();
   if(n>=v.totalPages)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
  }
 }
 phase('transport');
 const reject=async r=>{if(r.request().method()!=='GET')return r.fallback();await r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});};
 await page.route(listMatch,reject);
 try{
  const pending=read(page,c.path,initial);await go(page,c.path);check((await pending).status()===503,'controlled transport');
  await expect(alert).toBeVisible();await expect(table).toHaveCount(0);await expect(retry).toBeVisible();await geometry(page,alert);
 }finally{await page.unroute(listMatch,reject);}
 async function corrupt(kind){
  phase(kind);
  let release;const gate=new Promise(resolve=>{release=resolve;});let populated=false;
  const alter=async r=>{
   if(r.request().method()!=='GET')return r.fallback();
   const requestHeaders=await r.request().allHeaders();
   check(requestHeaders.authorization?.startsWith('Bearer ')&&requestHeaders['x-empresa-id']===String(cfg.tenant),'authorized tenant');
   const actual=await r.fetch({maxRedirects:0,maxRetries:0});
   check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','real QA list');
   const envelope=await actual.json();check(envelope.success===true,'real envelope');
   const v=validPage(c,envelope.data,1);populated=v.items.length>0;
   await gate;
   let modified=v;
   if(kind==='wrong_page')modified={...v,page:2};
   else if(populated){
    modified=v.items.length===1?{...v,items:[v.items[0],v.items[0]],totalCount:2,totalPages:1}:
      {...v,items:[v.items[0],...v.items.slice(0,-1)]};
   }
   await r.fulfill({response:actual,json:{...envelope,data:modified}});
  };
  await page.route(listMatch,alter);
  try{
   const pending=read(page,c.path,initial);await retry.click();
   await expect(loading).toBeVisible();await expect(alert).toHaveCount(0);await expect(table).toHaveCount(0);
   release();const delivered=await data(await pending,cfg);
   if(kind==='wrong_page')check(delivered.page===2,'wrong metadata delivered');
   if(kind==='wrong_page'||populated){
    if(kind==='duplicate')check(new Set(delivered.items.map(x=>x.id)).size<delivered.items.length,'duplicate delivered');
    await expect(alert).toBeVisible();await expect(table).toHaveCount(0);await expect(retry).toBeVisible();
   }else await render(delivered,1);
   return {populated,delivered};
  }finally{release();await page.unroute(listMatch,alter);}
 }
 await corrupt('wrong_page');
 const dup=await corrupt('duplicate');
 phase('recovery');
 let first;
 if(dup.populated){
  const pending=read(page,c.path,initial);await retry.click();first=await data(await pending,cfg);await render(first,1);
 }else{
  // Empty response was authentic, not a fabricated duplicate; repeat a real
  // unmodified navigation so the recovery evidence always uses a normal read.
  const pending=read(page,c.path,initial);await go(page,c.path);first=await data(await pending,cfg);await render(first,1);
 }
 const population=first.items.length?'POPULATED':'EMPTY';
 await geometry(page,first.items.length?table:empty);
 let paging=first.items.length?'NOT_RUN_SINGLE_PAGE':'NOT_RUN_NO_RECORDS';
 if(first.totalPages>1){
  phase('pagination');
  let pending=read(page,c.path,{...initial,page:'2'});await next.click();
  const second=await data(await pending,cfg);await render(second,2);
  check(second.totalCount===first.totalCount&&!second.items.some(x=>first.items.some(y=>y.id===x.id)),'distinct real pages');
  pending=read(page,c.path,initial);await prev.click();const returned=await data(await pending,cfg);await render(returned,1);
  check(returned.totalCount===first.totalCount&&returned.items.map(x=>x.id).join(',')===first.items.map(x=>x.id).join(','),'restored first page');
  first=returned;paging='PASS';
 }
 phase('status_filters');
 async function choose(label,value){
  await expect(select).toHaveAttribute('aria-expanded','false');
  await expect(page.getByRole('listbox')).toHaveCount(0);await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
  await select.click();await expect(select).toHaveAttribute('aria-expanded','true');
  const panel=page.getByRole('listbox');await expect(panel).toBeVisible();
  const pending=read(page,c.path,{...initial,estado:value});await panel.getByRole('option',{name:label,exact:true}).click();
  const result=await data(await pending,cfg);
  await expect(select).toHaveAttribute('aria-expanded','false');await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
  return result;
 }
 let populatedFilters=0,emptyFilters=0;
 for(const [i,label] of c.states.entries()){
  const value=c.slug==='devoluciones'?label:String(i+1);
  const filtered=await choose(label,value);await render(filtered,1,label);
  if(filtered.items.length)populatedFilters++;else emptyFilters++;
 }
 let restored=await choose('Todos',null);await render(restored,1);
 let invalidSale='NOT_APPLICABLE',saleFilter='NOT_APPLICABLE',salePopulation='NOT_APPLICABLE';
 if(c.slug==='devoluciones'){
  phase('invalid_sale');
  const input=host.locator('input[type="number"]'),apply=host.getByRole('button',{name:'Aplicar',exact:true}),clear=host.getByRole('button',{name:'Limpiar',exact:true});
  let calls=0;const observe=r=>{if(r.method()==='GET'&&listMatch(new URL(r.url())))calls++;};
  page.on('request',observe);
  try{
   for(const value of ['0','-1','1.5','2147483648']){
    await input.fill(value);await apply.click();await expect(alert).toContainText('identificador');await expect(table).toHaveCount(0);
   }
   check(calls===0,'invalid sale did not query');
  }finally{page.off('request',observe);}
  invalidSale='PASS';phase('sale_filter');
  const sale=restored.items.length?restored.items[0].ventaId:2147483647;
  check(id(sale),'sale filter identity');
  await input.fill(String(sale));let pending=read(page,c.path,{...initial,ventaId:String(sale)});await apply.click();
  const filtered=await data(await pending,cfg);await render(filtered,1,null,sale);
  if(restored.items.length)check(filtered.items.some(x=>x.id===restored.items[0].id),'existing return belongs to filtered sale');
  salePopulation=filtered.items.length?'POPULATED':'EMPTY';
  pending=read(page,c.path,initial);await clear.click();restored=await data(await pending,cfg);await render(restored,1);
  await expect(input).toHaveValue('');saleFilter='PASS';
 }
 return {recovery:'PASS',inconsistentPage:'PASS',duplicate:dup.populated?'PASS':'NOT_RUN_NO_RECORDS',population,paging,
  filters:'PASS',populatedFilters,emptyFilters,clearFilters:'PASS',invalidSale,saleFilter,salePopulation,viewports:16};
}
async function main(){
 check(process.env.GITHUB_WORKFLOW==='QA - Validacion LIVE de listados comerciales'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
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
  for(const route of cases.map(c=>c.path)){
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
  const result={};
  for(const c of cases)result[c.slug]=await listCase(page,cfg,c);
  stage='closure';check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:3,viewports:16,businessWrites:0,routes:result};
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-sales-lists-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_SALES_LISTS_LIVE_AUTHENTICATED=PASS routes=3');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('QA_SALES_LISTS_LIVE=FAIL stage='+stage);process.exitCode=1;});
