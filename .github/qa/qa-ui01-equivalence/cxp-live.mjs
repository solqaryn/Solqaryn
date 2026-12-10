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
const path='/cuentas-por-pagar';
const formSelector='app-cuentas-por-pagar';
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



function validPage(v,n,size){
 check(v&&Array.isArray(v.items)&&v.page===n&&v.pageSize===size,'page metadata');
 check(Number.isSafeInteger(v.totalCount)&&v.totalCount>=0&&v.totalPages===Math.ceil(v.totalCount/size),'totals');
 check(v.items.length===Math.max(0,Math.min(size,v.totalCount-(n-1)*size)),'cardinality');
 check(v.items.every(x=>x&&[x.id,x.facturaProveedorId,x.proveedorId].every(i=>Number.isSafeInteger(i)&&i>0&&i<=2147483647)&&[1,2,3,4].includes(x.estado)&&[1,2].includes(x.condicionPago)&&/^[A-Z]{3}$/.test(x.moneda)&&Number.isFinite(x.saldo))&&new Set(v.items.map(x=>x.id)).size===v.items.length,'row identity');
 return v;
}
export async function cxpCase(page,cfg){
 const host=page.locator(formSelector),table=host.getByRole('region',{name:'Tabla de cuentas por pagar'}),rows=table.locator('tbody tr');
 const alert=host.getByRole('alert').filter({hasText:'No fue posible cargar las cuentas por pagar.'});
 const retry=host.getByRole('button',{name:'Reintentar',exact:true}),loading=host.locator('[role="status"][aria-busy="true"]');
 const empty=host.getByText('No hay cuentas por pagar para los filtros seleccionados.',{exact:true});
 const pager=host.locator('mat-paginator'),select=pager.getByRole('combobox');
 const next=pager.getByRole('button',{name:'Página siguiente',exact:true}),prev=pager.getByRole('button',{name:'Página anterior',exact:true});
 const filter=host.locator('.filters'),provider=filter.getByRole('spinbutton',{name:'Proveedor ID'}),currency=filter.getByRole('textbox',{name:'Moneda'});
 const apply=filter.getByRole('button',{name:'Filtrar',exact:true}),clear=filter.getByRole('button',{name:'Limpiar',exact:true});
 const details=host.locator('mat-card.detail'),detailRetry=host.getByRole('button',{name:'Reintentar detalle',exact:true});
 const listMatch=match(path);
 const pending=(n=1,size=20,extra={})=>read(page,path,{page:String(n),pageSize:String(size),...extra});
 const reject=async r=>{if(r.request().method()!=='GET')return r.fallback();await r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});};
 async function render(r,n,size){
  const v=validPage(await data(r,cfg),n,size);
  await expect(alert).toHaveCount(0);await expect(loading).toHaveCount(0);await expect(pager).toBeVisible();
  if(v.items.length){await expect(table).toBeVisible();await expect(rows.locator('td:first-child')).toHaveText(v.items.map(x=>String(x.id)));}
  else{await expect(table).toHaveCount(0);await expect(empty).toBeVisible();}
  if(n===1)await expect(prev).toBeDisabled();else await expect(prev).toBeEnabled();
  if(n>=v.totalPages)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
  return v;
 }
 stage='list_transport';
 await page.route(listMatch,reject);
 try{const p=pending();await go(page,path);check((await p).status()===503,'controlled transport');await expect(alert).toBeVisible();await expect(table).toHaveCount(0);await geometry(page,alert);}
 finally{await page.unroute(listMatch,reject);}
 stage='list_metadata';
 let release;const gate=new Promise(r=>{release=r;});
 const corrupt=async r=>{
  if(r.request().method()!=='GET')return r.fallback();
  const actual=await r.fetch({maxRedirects:0,maxRetries:0});
  check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','authentic QA source');
  const body=await actual.json();check(body.success===true,'real envelope');validPage(body.data,1,20);
  await gate;await r.fulfill({response:actual,json:{...body,data:{...body.data,page:2}}});
 };
 await page.route(listMatch,corrupt);
 try{const p=pending();await retry.click();await expect(loading).toBeVisible();await expect(alert).toHaveCount(0);await expect(table).toHaveCount(0);release();check((await data(await p,cfg)).page===2,'wrong metadata delivered');await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
 finally{release();await page.unroute(listMatch,corrupt);}
 stage='list_recovery';
 let p=pending();await retry.click();let first=await render(await p,1,20);
 const population=first.items.length?'POPULATED':'EMPTY';
 let duplicate='NOT_RUN_NO_RECORDS';
 if(first.items.length){
  const handler=async r=>{
   if(r.request().method()!=='GET')return r.fallback();
   const actual=await r.fetch({maxRedirects:0,maxRetries:0});check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','real QA list');
   const body=await actual.json(),v=validPage(body.data,1,20);check(body.success===true&&v.items.length>0,'populated duplicate source');
   const changed=v.items.length===1?{...v,items:[v.items[0],v.items[0]],totalCount:2,totalPages:1}:{...v,items:[v.items[0],...v.items.slice(0,-1)]};
   await r.fulfill({response:actual,json:{...body,data:changed}});
  };
  await page.route(listMatch,handler);
  try{p=pending();await host.getByRole('button',{name:'Actualizar',exact:true}).click();const v=await data(await p,cfg);check(new Set(v.items.map(x=>x.id)).size<v.items.length,'duplicate delivered');await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
  finally{await page.unroute(listMatch,handler);}
  p=pending();await retry.click();first=await render(await p,1,20);check(first.items.length>0,'populated recovery');duplicate='PASS';
 }
 stage='paginator';
 async function hit(label){
  const nav=pager.locator('.mat-mdc-paginator-range-actions button'),targets=pager.locator('.mat-mdc-paginator-touch-target');
  stage=label+'_select_ready';await expect(select).toBeVisible();await expect(select).toBeEnabled();
  stage=label+'_scroll';await select.scrollIntoViewIfNeeded({timeout:10000});
  stage=label+'_navigation_count';await expect(nav).toHaveCount(4);
  stage=label+'_auxiliary';await expect.poll(()=>targets.evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>getComputedStyle(n).pointerEvents==='none'))).toBe(true);
  stage=label+'_44px';await expect.poll(()=>nav.evaluateAll(nodes=>nodes.length===4&&nodes.every(n=>{const b=n.getBoundingClientRect();return b.width>=44&&b.height>=44;}))).toBe(true);
  stage=label+'_hit_test';await select.click({trial:true,timeout:10000});
 }
 const panel=page.locator('.mat-mdc-select-panel');
 const listbox=page.getByRole('listbox');
 async function closed(label){
  stage=label+'_closed';await expect(select).toHaveAttribute('aria-expanded','false');await expect(panel).toHaveCount(0);await expect(listbox).toHaveCount(0);
 }
 async function openByPointer(label){
  await closed(label);await hit(label);
  stage=label+'_pointer_open';await select.click({timeout:10000});await expect(select).toHaveAttribute('aria-expanded','true');await expect(listbox).toBeVisible();
 }
 async function escapeAndClose(label){
  stage=label+'_escape';await select.press('Escape');await closed(label);
 }
 await openByPointer('paginator_desktop');
 p=pending(1,10);await page.getByRole('listbox').getByRole('option',{name:'10',exact:true}).click();
 first=await render(await p,1,10);check((first.items.length>0)===(population==='POPULATED'),'population stable');
 await closed('paginator_size_changed');
 stage='paginator_keyboard_open';await select.focus();await select.press('Enter');await expect(select).toHaveAttribute('aria-expanded','true');await expect(listbox).toBeVisible();await escapeAndClose('paginator_keyboard');
 let paging=population==='EMPTY'?'NOT_RUN_NO_RECORDS':'NOT_RUN_SINGLE_PAGE';
 if(first.totalPages>1){
  await provider.fill('2147483647');p=pending(2,10,{proveedorId:null});await next.click();
  const second=await render(await p,2,10);check(second.totalCount===first.totalCount&&!second.items.some(x=>first.items.some(y=>y.id===x.id)),'distinct authentic pages');
  p=pending(1,10,{proveedorId:null});await prev.click();const back=await render(await p,1,10);check(back.items.map(x=>x.id).join(',')===first.items.map(x=>x.id).join(','),'first page restored');first=back;paging='PASS';
 }
 const validatedWidths=[];
 // Diagnostics contain only fixed control names, boolean values and geometry.
 // Never log text, IDs, URLs, request headers, screenshots or account data.
 async function responsiveDiagnostics(v){
  return page.evaluate(({w,h})=>{
   const root=document.documentElement,body=document.body,host=document.querySelector('app-cuentas-por-pagar');
   const p=host?.querySelector('mat-paginator'),trigger=p?.querySelector('[role="combobox"]');
   const shape=e=>{if(!e)return null;const r=e.getBoundingClientRect();return [r.width,r.height,r.left,r.right,r.top,r.bottom].map(x=>Math.round(x*10)/10);};
   const n=trigger?.getBoundingClientRect();let hit='OFFSCREEN_OR_ABSENT';
   if(n&&n.width>0&&n.height>0&&n.left+n.width/2>=0&&n.left+n.width/2<innerWidth&&n.top+n.height/2>=0&&n.top+n.height/2<innerHeight){
    const e=document.elementFromPoint(n.left+n.width/2,n.top+n.height/2);
    hit=e&&trigger.contains(e)?'SELECT':e?.closest('.mat-mdc-paginator-touch-target')?'AUXILIARY':e?.closest('.cdk-overlay-backdrop')?'OVERLAY_BACKDROP':'OTHER';
   }
   const navigation=Array.from(p?.querySelectorAll('.mat-mdc-paginator-range-actions button')??[]).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width*10)/10,Math.round(r.height*10)/10];});
   const auxiliary=Array.from(p?.querySelectorAll('.mat-mdc-paginator-touch-target')??[]);
   return {width:w,height:h,viewport:[innerWidth,innerHeight],root:[root.clientWidth,root.scrollWidth,body.scrollWidth],host:shape(host),paginator:shape(p),trigger:shape(trigger),navigation,auxiliaryCount:auxiliary.length,auxiliaryNonIntercepting:auxiliary.every(e=>getComputedStyle(e).pointerEvents==='none'),expanded:trigger?.getAttribute('aria-expanded')==='true',panels:document.querySelectorAll('.mat-mdc-select-panel').length,hit};
  },{w:v.width,h:v.height});
 }
 for(const v of views()){
  const label='responsive_'+v.width;
  try{
   await closed(label+'_before_resize');
   stage=label+'_viewport';await page.setViewportSize(v);
   // Synchronize the actual resized viewport and two layout frames before
   // pointer checks; do not disable animations or force actions.
   await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([v.width,v.height]);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   stage=label+'_content';await expect(first.items.length?table:empty).toBeVisible();
   stage=label+'_overflow';await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
   await openByPointer(label);await escapeAndClose(label);
   validatedWidths.push(v.width);console.log('QA_CXP_LIVE_VIEWPORT=PASS width='+v.width);
  }catch(error){
   try{console.error('QA_CXP_LIVE_GEOMETRY '+JSON.stringify(await responsiveDiagnostics(v)));}catch{console.error('QA_CXP_LIVE_GEOMETRY=UNAVAILABLE');}
   throw error;
  }
 }
 check(validatedWidths.length===16,'all responsive viewports executed');
 await page.setViewportSize({width:1280,height:900});
 await closed('responsive_complete');
 stage='invalid_filter';
 let requests=0;const observe=r=>{if(r.method()==='GET'&&listMatch(new URL(r.url())))requests++;};
 page.on('request',observe);
 try{await provider.fill('0');await apply.click();await expect(alert).toContainText('Verifica los identificadores');await expect(table).toHaveCount(0);check(requests===0,'invalid filter must not reach API');}
 finally{page.off('request',observe);}
 const reset={proveedorId:null,moneda:null,estado:null,condicionPago:null};
 p=pending(1,10,reset);await clear.click();first=await render(await p,1,10);
 stage='filters';
 const status=filter.locator('mat-select').nth(0),condition=filter.locator('mat-select').nth(1);
 async function choose(control,label){await control.click();await page.getByRole('listbox').getByRole('option',{name:label,exact:true}).click();await expect(control).toHaveAttribute('aria-expanded','false');}
 let filterCases=0;
 for(const [i,label] of ['Pendiente','Parcial','Pagada','Anulada'].entries()){
  await choose(status,label);p=pending(1,10,{estado:String(i+1),condicionPago:null});await apply.click();const v=await render(await p,1,10);check(v.items.every(x=>x.estado===i+1),'authentic status filter');filterCases++;
 }
 await choose(status,'Todos');
 for(const [i,label] of ['Contado','Crédito'].entries()){
  await choose(condition,label);p=pending(1,10,{estado:null,condicionPago:String(i+1)});await apply.click();const v=await render(await p,1,10);check(v.items.every(x=>x.condicionPago===i+1),'authentic payment condition');filterCases++;
 }
 await choose(condition,'Todas');await currency.fill('hnl');p=pending(1,10,{...reset,moneda:'HNL'});await apply.click();const filtered=await render(await p,1,10);check(filtered.items.every(x=>x.moneda==='HNL'),'normalized currency');
 await provider.fill('2147483647');p=pending(1,10,{...reset,proveedorId:'2147483647',moneda:'HNL'});await apply.click();const combined=await render(await p,1,10);check(combined.items.every(x=>x.proveedorId===2147483647&&x.moneda==='HNL'),'combined filter');
 p=pending(1,10,reset);await clear.click();first=await render(await p,1,10);await expect(provider).toHaveValue('');await expect(currency).toHaveValue('');
 check((first.items.length>0)===(population==='POPULATED'),'population after clearing');
 let detail='NOT_RUN_NO_RECORDS';
 if(first.items.length){
  stage='detail_transport';
  const row=first.items[0],endpoint=path+'/'+row.id,dm=match(endpoint);
  await page.route(dm,reject);
  try{const d=read(page,endpoint);await rows.first().getByRole('button',{name:'Ver detalle de cuenta por pagar'}).click();check((await d).status()===503,'detail 503');await expect(detailRetry).toBeVisible();await expect(details).toHaveCount(0);}
  finally{await page.unroute(dm,reject);}
  stage='detail_identity';
  const wrong=async r=>{
   if(r.request().method()!=='GET')return r.fallback();const actual=await r.fetch({maxRedirects:0,maxRetries:0});
   check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','authentic QA detail');
   const body=await actual.json();check(body.success===true&&body.data.id===row.id,'detail source');
   await r.fulfill({response:actual,json:{...body,data:{...body.data,id:row.id===2147483647?row.id-1:row.id+1}}});
  };
  await page.route(dm,wrong);
  try{const d=read(page,endpoint);await detailRetry.click();check((await data(await d,cfg)).id!==row.id,'wrong detail delivered');await expect(detailRetry).toBeVisible();await expect(details).toHaveCount(0);}
  finally{await page.unroute(dm,wrong);}
  stage='detail_recovery';
  const d=read(page,endpoint);await detailRetry.click();const v=await data(await d,cfg);
  check(['id','facturaProveedorId','proveedorId','moneda'].every(k=>v[k]===row[k])&&Array.isArray(v.aplicaciones),'authentic detail identity');
  await expect(details.locator('mat-card-title')).toContainText('Cuenta #'+row.id+' ·');await expect(detailRetry).toHaveCount(0);await expect(details.locator('.application')).toHaveCount(v.aplicaciones.length);await geometry(page,details);detail='PASS';
 }
 return {listRecovery:'PASS',inconsistentPage:'PASS',duplicate,population,paging,detail,paginator:'PASS',validatedWidths,invalidFilters:'PASS',clearFilters:'PASS',filterCases,combinedState:combined.items.length?'POPULATED':'EMPTY'};
}
async function main(){
 check(process.env.GITHUB_WORKFLOW==='QA - Validacion LIVE de cuentas por pagar'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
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
  console.log('QA_CXP_LIVE_SESSION=PASS');
  const result=await cxpCase(page,cfg);
  stage='closure';check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:1,viewports:16,businessWrites:0,...result};
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-cxp-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_CXP_LIVE_AUTHENTICATED=PASS mandatory=1');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{const kind=error?.name==='TimeoutError'?'TIMEOUT':error?.name==='Error'?'ASSERTION_OR_ERROR':'OTHER';console.error('QA_CXP_LIVE=FAIL stage='+stage+' kind='+kind);process.exitCode=1;});
