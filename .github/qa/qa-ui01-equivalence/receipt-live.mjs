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
const path='/recepciones-compra';
const listSelector='app-recepciones-compra-shell',detailSelector='app-recepcion-compra-detail',formSelector='app-recepcion-compra-form';
const states=['Borrador','Recibida','Anulada'];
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
async function recovery(page,cfg,path,host,content){
 let calls=0,release;
 const gate=new Promise(r=>{release=r;});
 const f=match(path);
 const handler=async r=>{
  if(r.request().method()!=='GET')return r.fallback();
  calls++;
  if(calls===1){await gate;return r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});}
  if(calls===2)return r.fulfill({status:200,json:{success:false,data:null,message:'QA envelope controlado',errors:[]}});
  return r.fallback();
 };
 const retry=host.getByRole('button',{name:'Reintentar',exact:true});
 await page.route(f,handler);
 try{
  const initial=read(page,path);await go(page,path);
  await expect(host.locator('[role="status"][aria-busy="true"]')).toBeVisible();
  await expect(content).toHaveCount(0);
  release();check((await initial).status()===503,'injected transport');
  await expect(host.getByRole('alert')).toBeVisible();
  await expect(retry).toBeVisible();await expect(content).toHaveCount(0);
  const negative=read(page,path);await retry.click();
  const r=await negative;check(r.status()===200&&(await r.json()).success===false,'injected envelope');
  await expect(host.getByRole('alert')).toBeVisible();await expect(content).toHaveCount(0);
  await expect(retry).toBeVisible();
 }finally{release();await page.unroute(f,handler);}
 check(calls===2,'two controlled read failures');
 const pending=read(page,path);await retry.click();
 const result=await data(await pending,cfg);
 await expect(retry).toHaveCount(0);
 return result;
}

function receiptState(value){return ({1:'Borrador',2:'Recibida',3:'Anulada',Borrador:'Borrador',Recibida:'Recibida',Anulada:'Anulada'})[String(value)];}
function validPage(result,pageNo,size){
 check(result&&Array.isArray(result.items)&&Number.isSafeInteger(result.totalCount)&&result.totalCount>=0,'list envelope');
 check(result.page===pageNo&&result.pageSize===size&&result.totalPages===Math.ceil(result.totalCount/size),'page metadata');
 check(result.items.length===Math.max(0,Math.min(size,result.totalCount-(pageNo-1)*size)),'exact cardinality');
 const ids=new Set();
 for(const d of result.items){
  check(d&&Number.isSafeInteger(d.id)&&d.id>0&&!ids.has(d.id)&&typeof d.numeroRecepcion==='string'&&d.numeroRecepcion.length>0
    &&Number.isSafeInteger(d.ordenCompraId)&&d.ordenCompraId>0&&states.includes(receiptState(d.estado))&&Array.isArray(d.detalles),'receipt identity');
  ids.add(d.id);
 }
 return result;
}
async function render(host,result,pageNo,size){
 validPage(result,pageNo,size);
 const rows=host.locator('tbody tr'),pager=host.locator('mat-paginator');
 await expect(host.getByRole('alert')).toHaveCount(0);
 if(result.items.length===0){
  await expect(host.getByText('No se encontraron recepciones',{exact:true})).toBeVisible();
  await expect(rows).toHaveCount(0);await expect(pager).toHaveCount(0);return;
 }
 await expect(rows).toHaveCount(result.items.length);
 for(let i=0;i<result.items.length;i++){
  const item=result.items[i],row=rows.nth(i);
  await expect.poll(async()=>((await row.locator('td:first-child strong').textContent())??'').trim()===item.numeroRecepcion).toBe(true);
  await expect(row.locator('td:nth-child(3) .status')).toHaveText(receiptState(item.estado));
 }
 await expect(pager.locator('.mat-mdc-paginator-range-label')).toHaveText(((pageNo-1)*size+1)+'–'+Math.min(pageNo*size,result.totalCount)+' de '+result.totalCount);
 const prev=pager.getByRole('button',{name:'Página anterior',exact:true}),next=pager.getByRole('button',{name:'Página siguiente',exact:true});
 if(pageNo===1)await expect(prev).toBeDisabled();else await expect(prev).toBeEnabled();
 if(pageNo*size>=result.totalCount)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
}
async function select(page,control,label){
 await expect(control).toBeVisible();await control.click();
 await page.getByRole('option',{name:label,exact:true}).click();await expect(control).toHaveAttribute('aria-expanded','false');
}
export async function listCase(page,cfg){
 stage='list_recovery';
 const host=page.locator(listSelector),table=host.locator('table'),pager=host.locator('mat-paginator'),filter=host.locator('button[type="submit"]');
 const first=validPage(await recovery(page,cfg,path,host,table),1,20);
 await render(host,first,1,20);
 await geometry(page,first.items.length?host.getByRole('region',{name:'Tabla de recepciones de compra'}):host.getByText('No se encontraron recepciones',{exact:true}));
 let pagination='NOT_RUN_NO_RECORDS',pageSize='NOT_RUN_NO_RECORDS',size=20;
 if(first.items.length){
  stage='page_size_real_click';
  let p=read(page,path,{page:'1',pageSize:'10'});
  await select(page,pager.locator('mat-select'),'10');
  const result=validPage(await data(await p,cfg),1,10);size=10;
  await render(host,result,1,size);pageSize='PASS';pagination='NOT_APPLICABLE_SINGLE_PAGE';
  if(result.totalCount>size){
   stage='pagination';
   p=read(page,path,{page:'2',pageSize:'10'});
   await pager.getByRole('button',{name:'Página siguiente',exact:true}).click();
   const second=validPage(await data(await p,cfg),2,size);
   await render(host,second,2,size);
   check(second.items.every(x=>!result.items.some(y=>y.id===x.id)),'distinct pages');
   p=read(page,path,{page:'1',pageSize:'10'});
   await pager.getByRole('button',{name:'Página anterior',exact:true}).click();
   await render(host,await data(await p,cfg),1,size);pagination='PASS';
  }
 }
 const candidates=[];
 const stateControl=host.locator('mat-select[name="estado"]'),order=host.locator('input[name="ordenCompraId"]');
 for(const state of states){
  stage='state_'+state;
  await select(page,stateControl,state);
  const p=read(page,path,{estado:state,page:'1',pageSize:String(size)});await filter.click();
  const result=validPage(await data(await p,cfg),1,size);
  check(result.items.every(d=>receiptState(d.estado)===state),'state filter');
  await render(host,result,1,size);
  if(result.items.length)candidates.push(result.items[0]);
 }
 stage='clear_state';
 let p=read(page,path,{estado:null,page:'1',pageSize:String(size)});
 await host.getByRole('button',{name:'Limpiar',exact:true}).click();
 await render(host,await data(await p,cfg),1,size);
 stage='empty_filter';
 await order.fill('2147483647');p=read(page,path,{ordenCompraId:'2147483647',page:'1',pageSize:String(size)});
 await filter.click();const empty=validPage(await data(await p,cfg),1,size);
 check(empty.totalCount===0,'real filtered empty');await render(host,empty,1,size);
 await geometry(page,host.getByText('No se encontraron recepciones',{exact:true}));
 stage='invalid_filters';
 const requests=[];const watch=r=>{const u=new URL(r.url());if(r.method()==='GET'&&match(path)(u))requests.push(1);};
 page.on('request',watch);
 try{
  await order.fill('0');await filter.click();await expect(host.getByRole('alert')).toContainText('ID de orden');
  await order.fill('');
  await host.locator('input[name="desde"]').fill('2099-12-31');
  await host.locator('input[name="hasta"]').fill('2000-01-01');
  await filter.click();await expect(host.getByRole('alert')).toContainText('La fecha inicial no puede ser posterior a la fecha final.');
  check(requests.length===0,'invalid filters never dispatch');
 }finally{page.off('request',watch);}
 stage='clear_all_filters';
 p=read(page,path,{estado:null,ordenCompraId:null,desdeUtc:null,hastaUtc:null,page:'1',pageSize:String(size)});
 await host.getByRole('button',{name:'Limpiar',exact:true}).click();
 const restored=validPage(await data(await p,cfg),1,size);await render(host,restored,1,size);
 if(!candidates.length&&restored.items.length)candidates.push(restored.items[0]);
 console.log('QA_RECEIPT_LIVE_LIST=PASS');
 return {candidates,pagination,pageSize};
}
async function detailCase(page,cfg,candidates){
 const host=page.locator(detailSelector),summary=host.locator('.summary-grid'),details=[];
 for(const candidate of candidates){
  stage='detail_'+receiptState(candidate.estado);
  const target=path+'/'+candidate.id;
  const item=await recovery(page,cfg,target,host,summary);
  check(item.id===candidate.id&&item.numeroRecepcion===candidate.numeroRecepcion&&Array.isArray(item.detalles),'detail matches list');
  await expect(host.getByRole('heading',{name:'Detalle de recepción',exact:true})).toBeVisible();
  await expect.poll(async()=>((await host.locator('header p strong').textContent())??'').trim()===item.numeroRecepcion).toBe(true);
  await expect(summary.locator('.status')).toHaveText(receiptState(item.estado));
  await expect(host.locator('tbody tr')).toHaveCount(item.detalles.length);
  await geometry(page,summary);
  let cancelDialog='NOT_APPLICABLE_STATE_OR_PERMISSION';
  const action=host.getByTestId(receiptState(item.estado)==='Borrador'?'confirmar-recepcion':'anular-recepcion');
  if(receiptState(item.estado)!=='Anulada'&&await action.count()){
   await action.click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
   if(receiptState(item.estado)==='Recibida')await expect(dialog.getByRole('button',{name:'Anular',exact:true})).toBeDisabled();
   await geometry(page,dialog);
   await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(dialog).toHaveCount(0);
   await expect(summary.locator('.status')).toHaveText(receiptState(item.estado));cancelDialog='PASS';
  }
  details.push({state:receiptState(item.estado),cancelDialog});
 }
 stage='negative_detail';
 const invalidReads=[];const watch=r=>{const u=new URL(r.url());if(r.method()==='GET'&&u.origin===origin&&u.pathname.startsWith('/api'+path+'/'))invalidReads.push(u.pathname);};
 page.on('request',watch);
 try{
  for(const invalid of ['0','abc','2147483648']){
   await go(page,path+'/'+invalid);await expect(host.getByRole('alert')).toContainText('El identificador de la recepción no es válido.');
   await expect(summary).toHaveCount(0);await expect(host.getByRole('button',{name:'Reintentar',exact:true})).toHaveCount(0);
   check(!invalidReads.includes('/api'+path+'/'+invalid),'invalid ID not dispatched');
  }
 }finally{page.off('request',watch);}
 const missing=path+'/2147483647';let p=read(page,missing);
 await go(page,missing);await identity(await p,cfg,404);
 const message='No se encontró la recepción de compra o no está disponible.';
 await expect(host.getByRole('alert')).toContainText(message);await expect(summary).toHaveCount(0);
 p=read(page,missing);await host.getByRole('button',{name:'Reintentar',exact:true}).click();await identity(await p,cfg,404);
 await expect(host.getByRole('alert')).toContainText(message);await geometry(page,host.getByRole('alert'));
 console.log('QA_RECEIPT_LIVE_NEGATIVE_DETAIL=PASS');
 return details;
}
async function formCase(page,cfg){
 stage='create_form';
 let pending=read(page,path,{page:'1',pageSize:'20'});await go(page,path);await data(await pending,cfg);
 const host=page.locator(listSelector),create=host.getByRole('button',{name:'Nueva recepción',exact:true});
 await expect(host.getByRole('heading',{name:'Recepción de mercancía',exact:true})).toBeVisible();
 if(await create.count()===0)return {form:'NOT_RUN_NO_CREATE_PERMISSION',orderBalance:'NOT_RUN_NO_FORM'};
 const orders=read(page,'/ordenes-compra',{estado:'Aprobada',page:'1',pageSize:'100'}),warehouses=read(page,'/almacenes/activos');
 await create.click();await page.waitForURL(u=>u.origin===origin&&u.pathname===path+'/nueva');
 const orderData=await data(await orders,cfg),warehouseData=await data(await warehouses,cfg);
 check(Array.isArray(orderData.items)&&Array.isArray(warehouseData),'dependent catalogs');
 const form=page.locator(formSelector).locator('form');
 await expect(form).toBeVisible();await expect(form.getByTestId('guardar-recepcion')).toBeDisabled();
 await expect(form.getByRole('alert')).toHaveCount(0);await geometry(page,form);
 let orderBalance='NOT_RUN_NO_APPROVED_ORDER';
 if(orderData.items.length){
  stage='create_order_balance';
  const order=orderData.items[0];check(Number.isSafeInteger(order.id)&&order.id>0,'order identity');
  const selectOrder=form.getByTestId('orden-compra-select');
  await selectOrder.click();
  const options=page.getByRole('option');await expect(options).toHaveCount(orderData.items.length);
  pending=read(page,path+'/ordenes/'+order.id+'/saldo');await options.first().click();
  const saldo=await data(await pending,cfg);
  check(saldo.ordenCompraId===order.id&&Array.isArray(saldo.lineas),'selected order balance');
  await expect(form.locator('.line-card')).toHaveCount(saldo.lineas.length);
  await expect(form.locator('.summary')).toBeVisible();await geometry(page,form);
  if(saldo.completa||!saldo.lineas.length)await expect(form.getByTestId('guardar-recepcion')).toBeDisabled();
  if(saldo.lineas.length){
   await form.getByTestId('almacen-0').click();
   await expect(page.getByRole('option')).toHaveCount(warehouseData.length);
   await page.keyboard.press('Escape');
   await expect(form.getByTestId('almacen-0')).toHaveAttribute('aria-expanded','false');
  }
  orderBalance='PASS';
 }
 await form.getByRole('button',{name:'Cancelar',exact:true}).click();
 await page.waitForURL(u=>u.origin===origin&&u.pathname===path);
 console.log('QA_RECEIPT_LIVE_CREATE_CANCEL=PASS');
 return {form:'PASS',orderBalance};
}
async function main(){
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
  for(const route of [path,path+'/nueva',path+'/2147483647']){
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
  const list=await listCase(page,cfg);
  const details=await detailCase(page,cfg,list.candidates);
  const form=await formCase(page,cfg);
  stage='closure';check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:3,viewports:16,businessWrites:0,
    list:'PASS',negativeDetail:'PASS',pagination:list.pagination,pageSize:list.pageSize,
    populatedDetail:details.length?'PASS':'NOT_RUN_NO_RECORDS',details,createForm:form.form,orderBalance:form.orderBalance};
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-receipt-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_RECEIPT_LIVE_AUTHENTICATED=PASS mandatory=2');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(()=>{console.error('QA_RECEIPT_LIVE=FAIL stage='+stage);process.exitCode=1;});
