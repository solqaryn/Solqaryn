import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { bind } from './browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const path='/recepciones-compra';
const formSelector='app-recepcion-compra-form';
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

const approved='/ordenes-compra',warehouses='/almacenes/activos';
const catalogMatch=match(approved),warehouseMatch=match(warehouses);
const params={estado:'Aprobada',pageSize:'100',sortBy:'numero',sortDirection:'desc'};
function validOrders(value,n,total){
 check(value&&Array.isArray(value.items)&&value.page===n&&value.pageSize===100,'approved page metadata');
 check(Number.isSafeInteger(value.totalCount)&&value.totalCount>=0&&value.totalPages===Math.ceil(value.totalCount/100),'approved page count');
 check(total===undefined||value.totalCount===total,'stable catalog cardinality');
 check(value.items.length===Math.max(0,Math.min(100,value.totalCount-(n-1)*100)),'approved page cardinality');
 check(value.items.every(o=>o&&Number.isSafeInteger(o.id)&&o.id>0&&[3,'Aprobada'].includes(o.estado)
   &&typeof o.numeroOrden==='string'&&o.numeroOrden.length>0&&typeof o.proveedorNombre==='string'),'approved identities');
 return value;
}
async function formCase(page,cfg){
 const host=page.locator(formSelector),form=host.locator('form'),retry=host.getByRole('button',{name:'Reintentar',exact:true});
 const loading=host.locator('[role="status"][aria-busy="true"]');
 const alert=host.locator('.state-panel[role="alert"]');
 const errorMessage='No fue posible cargar las órdenes aprobadas y los almacenes activos.';
 const save=host.getByTestId('guardar-recepcion');
 const reject=async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  await route.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});
 };
 stage='catalog_transport';
 // First, exercise the failure without ever calling a write endpoint.
 await page.route(catalogMatch,reject);
 try{
  const first=read(page,approved,{page:'1',...params});
  await go(page,path+'/nueva');check((await first).status()===503,'catalog 503');
  await expect(alert).toContainText(errorMessage);await expect(form).toHaveCount(0);await expect(retry).toBeVisible();
  await geometry(page,alert);
 }finally{await page.unroute(catalogMatch,reject);}
 stage='catalog_inconsistent_page';
 // Fetch an authentic GET, retain its rows, and alter only the page number.
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const corrupt=async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  const actual=await route.fetch({maxRedirects:0,maxRetries:0});
  check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','authentic catalog response');
  const value=await actual.json();check(value.success===true,'real catalog envelope');
  validOrders(value.data,1,undefined);
  await gate;
  await route.fulfill({response:actual,json:{...value,data:{...value.data,page:2}}});
 };
 await page.route(catalogMatch,corrupt);
 try{
  const second=read(page,approved,{page:'1',...params});await retry.click();
  await expect(loading).toBeVisible();await expect(alert).toHaveCount(0);await expect(form).toHaveCount(0);
  release();const corrupted=await data(await second,cfg);check(corrupted.page===2,'inconsistent page delivered');
  await expect(alert).toContainText(errorMessage);await expect(form).toHaveCount(0);await expect(retry).toBeVisible();
 }finally{release();await page.unroute(catalogMatch,corrupt);}
 stage='catalog_recovery';
 const responses=[];
 const observe=r=>{const u=new URL(r.url());if(r.request().method()==='GET'&&(catalogMatch(u)||warehouseMatch(u)))responses.push(r);};
 page.on('response',observe);
 let orders=[],later=[],warehouseData;
 try{
  await retry.click();
  await expect(form).toBeVisible({timeout:120000});await expect(retry).toHaveCount(0);await expect(alert).toHaveCount(0);
  const pages=responses.filter(r=>catalogMatch(new URL(r.url())));
  const wh=responses.filter(r=>warehouseMatch(new URL(r.url())));
  check(pages.length>=1&&wh.length===1,'both dependencies read');
  let total;
  for(let i=0;i<pages.length;i++){
   const url=new URL(pages[i].url());
   check(url.searchParams.get('page')===String(i+1)&&Object.entries(params).every(([k,value])=>url.searchParams.get(k)===value),'sequential real page query');
   const current=validOrders(await data(pages[i],cfg),i+1,total);
   total=current.totalCount;orders.push(...current.items);if(i>0)later.push(...current.items);
  }
  check(orders.length===total&&pages.length===Math.max(1,Math.ceil(total/100))&&new Set(orders.map(o=>o.id)).size===orders.length,'complete approved catalog');
  warehouseData=await data(wh[0],cfg);
  check(Array.isArray(warehouseData)&&warehouseData.every(w=>w&&Number.isSafeInteger(w.id)&&w.id>0&&w.activo===true&&typeof w.codigo==='string'&&typeof w.nombre==='string')
   &&new Set(warehouseData.map(w=>w.id)).size===warehouseData.length,'active warehouse catalog');
 }finally{page.off('response',observe);}
 await expect(save).toBeDisabled();await geometry(page,form);
 if(!orders.length)await expect(form.getByText('No hay órdenes de compra aprobadas.',{exact:true})).toBeVisible();
 if(!warehouseData.length)await expect(form.getByText('No hay almacenes activos disponibles.',{exact:true})).toBeVisible();
 let orderBalance='NOT_RUN_NO_APPROVED_ORDER',balanceRecovery='NOT_RUN_NO_APPROVED_ORDER',laterPage='NOT_RUN_NO_APPROVED_ORDER';
 if(orders.length){
  stage='balance_recovery';
  const order=later[0]??orders[0],target=path+'/ordenes/'+order.id+'/saldo';
  laterPage=later.length?'PASS':'NOT_RUN_SINGLE_PAGE';
  const control=form.getByTestId('orden-compra-select'),options=page.getByRole('option');
  const notes=form.locator('[formcontrolname="observaciones"]');
  await notes.fill('QA comprobación sin guardar');
  await control.click();await expect(options).toHaveCount(orders.length);
  const option=page.getByRole('option',{name:order.numeroOrden+' — '+order.proveedorNombre,exact:true});
  const balanceMatch=match(target);
  await page.route(balanceMatch,reject);
  try{
   const bad=read(page,target);await option.click();check((await bad).status()===503,'balance 503');
   await expect(alert).toContainText('No fue posible consultar el saldo de la orden seleccionada.');
   await expect(form.locator('.line-card')).toHaveCount(0);await expect(save).toBeDisabled();
  }finally{await page.unroute(balanceMatch,reject);}
  const real=read(page,target);await form.getByRole('button',{name:'Reintentar saldo',exact:true}).click();
  const balance=await data(await real,cfg);
  check(balance.ordenCompraId===order.id&&Array.isArray(balance.lineas)&&!balance.completa&&balance.lineas.some(x=>x.cantidadPendiente>0),'real pending balance belongs to the selected later-page order');
  await expect(form.locator('.summary strong')).toHaveText(order.numeroOrden);
  await expect(form.locator('.line-card')).toHaveCount(balance.lineas.length);
  await expect(form.getByRole('button',{name:'Reintentar saldo',exact:true})).toHaveCount(0);
  await expect(notes).toHaveValue('QA comprobación sin guardar');
  if(balance.completa||!balance.lineas.length)await expect(save).toBeDisabled();
  if(balance.lineas.length&&warehouseData.length){
   await form.getByTestId('almacen-0').click();
   await expect(options).toHaveCount(warehouseData.length);await page.keyboard.press('Escape');
   await expect(form.getByTestId('almacen-0')).toHaveAttribute('aria-expanded','false');
  }
  await geometry(page,form);orderBalance='PASS';balanceRecovery='PASS';
 }
 stage='cancel_form';
 await form.getByRole('button',{name:'Cancelar',exact:true}).click();
 await page.waitForURL(u=>u.origin===origin&&u.pathname===path);
 console.log('QA_RECEIPT_FORM_LIVE_RECOVERY=PASS');
 return {catalogRecovery:'PASS',inconsistentPage:'PASS',catalog:orders.length?'POPULATED':'EMPTY',warehouses:warehouseData.length?'POPULATED':'EMPTY',laterPage,orderBalance,balanceRecovery,cancel:'PASS'};
}
async function main(){
 check(process.env.GITHUB_WORKFLOW==='QA - Lote 55 residual poblado LIVE'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
 const user=process.env.QA_LIVE_USERNAME,password=process.env.QA_LIVE_PASSWORD,raw=process.env.QA_LIVE_TENANT;
 check(user&&password&&raw==='1','designated QA company only');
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
  for(const route of [path+'/nueva']){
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
  const result=await formCase(page,cfg);
  stage='closure';check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:1,viewports:16,businessWrites:0,...result};
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-receipt-form-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_RECEIPT_FORM_LIVE_AUTHENTICATED=PASS mandatory=2');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
main().catch(()=>{console.error('QA_RECEIPT_FORM_LIVE=FAIL stage='+stage);process.exitCode=1;});
