import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { bind } from './browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
export const cases=[
 {tag:'facturas',path:'/facturas-proveedor',list:'app-facturas-proveedor-list',detail:'app-factura-proveedor-detail',form:'app-factura-proveedor-form',field:'numeroFactura',prefix:'Factura ',empty:'Sin resultados.',create:'Nueva factura',bad:'Identificador de factura de proveedor inválido.',missing:'No se encontró la factura de proveedor o no está disponible.',kind:'invoice',pageSize:10},
 {tag:'devoluciones',path:'/devoluciones-proveedor',list:'app-devoluciones-proveedor-list',detail:'app-devolucion-proveedor-detail',form:'app-devolucion-proveedor-form',field:'numeroDevolucion',prefix:'',empty:'No hay devoluciones para los filtros seleccionados.',create:'Nueva devolución',bad:'Identificador de devolución a proveedor inválido.',missing:'No se encontró la devolución a proveedor o no está disponible.',kind:'return',pageSize:20},
 {tag:'notas',path:'/notas-credito-proveedor',list:'app-notas-credito-proveedor-list',detail:'app-nota-credito-proveedor-detail',form:'app-nota-credito-proveedor-form',field:'numeroNotaCredito',prefix:'Nota de crédito ',empty:'Sin resultados.',create:'Nueva nota',bad:'Identificador de nota de crédito de proveedor inválido.',missing:'No se encontró la nota de crédito de proveedor o no está disponible.',kind:'note',pageSize:10}
];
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
function validateList(c,result){
 check(Array.isArray(result.items)&&Number.isSafeInteger(result.totalCount)&&result.totalCount>=result.items.length&&result.items.length<=c.pageSize,'page envelope');
 const ids=new Set();
 for(const d of result.items){
  check(Number.isSafeInteger(d.id)&&d.id>0&&!ids.has(d.id)&&typeof d[c.field]==='string'&&d[c.field].length>0,'document identity');
  ids.add(d.id);
 }
 return result;
}
async function render(c,host,result,pageNo=1){
 validateList(c,result);
 const table=host.locator('table');
 await expect(table).toBeVisible();
 const rows=table.locator('tbody tr');
 await expect(rows).toHaveCount(result.items.length||1);
 if(!result.items.length)await expect(rows.first()).toHaveText(c.empty);
 for(let i=0;i<result.items.length;i++){
  const item=result.items[i],row=rows.nth(i);
  await expect.poll(async()=>(await row.locator('td').first().textContent())?.trim()===item[c.field]).toBe(true);
  await expect(row.locator('a[href="'+c.path+'/'+item.id+'"]')).toHaveCount(1);
 }
 await expect(host.locator('footer').getByText(String(result.totalCount)+' registro(s)',{exact:true})).toBeVisible();
 await expect(host.locator('footer').getByText('Página '+pageNo,{exact:true})).toBeVisible();
 const previous=host.getByRole('button',{name:'Anterior',exact:true}),next=host.getByRole('button',{name:'Siguiente',exact:true});
 if(pageNo===1)await expect(previous).toBeDisabled();else await expect(previous).toBeEnabled();
 if(pageNo*c.pageSize>=result.totalCount)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
}
async function stateSelect(page,host,state){
 const select=host.locator('mat-select');
 await select.click();await page.getByRole('option',{name:state,exact:true}).click();
 await expect(select).toHaveAttribute('aria-expanded','false');
}
async function cancel(page,c){
 await page.locator(c.form).getByRole(c.kind==='return'?'button':'link',{name:'Cancelar',exact:true}).click();
 await page.waitForURL(u=>u.origin===origin&&u.pathname===c.path);
}
async function createForm(page,c,host){
 const link=host.getByRole('link',{name:c.create,exact:true});
 if(await link.count()===0)return 'NOT_RUN_NO_CREATE_LINK';
 await expect(link).toBeVisible();await link.click();
 await page.waitForURL(u=>u.origin===origin&&u.pathname===c.path+'/nueva');
 const form=page.locator(c.form).locator('form');
 await expect(form).toBeVisible();await expect(form.locator('button[type="submit"]')).toBeVisible();
 await geometry(page,form);
 await cancel(page,c);
 return 'PASS';
}
export async function listCase(page,cfg,c,listOnly=false){
 stage=c.tag+'_list_recovery';
 const host=page.locator(c.list);
 const first=validateList(c,await recovery(page,cfg,c.path,host,host.locator('table')));
 await render(c,host,first);await geometry(page,host.locator('table'));
 stage=c.tag+'_pagination';
 let pagination='NOT_APPLICABLE_SINGLE_PAGE';
 if(first.totalCount>c.pageSize){
  const next=read(page,c.path,{page:'2'});await host.getByRole('button',{name:'Siguiente',exact:true}).click();
  await render(c,host,await data(await next,cfg),2);
  const back=read(page,c.path,{page:'1'});await host.getByRole('button',{name:'Anterior',exact:true}).click();
  await render(c,host,await data(await back,cfg));pagination='PASS';
 }
 stage=c.tag+'_state';
 const filtered=read(page,c.path,{estado:'Borrador',page:'1'});await stateSelect(page,host,'Borrador');
 const drafts=validateList(c,await data(await filtered,cfg));
 check(drafts.items.every(d=>d.estado===1||d.estado==='Borrador'),'draft filter');
 await render(c,host,drafts);
 const cleared=read(page,c.path,{estado:null,page:'1'});await stateSelect(page,host,'Todos');
 await render(c,host,await data(await cleared,cfg));
 stage=c.tag+'_empty_filter';
 let field,params,trigger;
 if(c.kind==='return'){
  field=host.getByRole('spinbutton',{name:'Proveedor ID',exact:true});
  params={proveedorId:'2147483647',page:'1'};
  trigger=async value=>{await field.fill(value);await host.getByRole('button',{name:'Aplicar',exact:true}).click();};
 }else{
  field=host.getByRole('textbox',{name:'Buscar',exact:true});
  params={search:'QA-NO-EXISTE-'+randomUUID(),page:'1'};
  trigger=async value=>{await field.fill(value);};
 }
 const key=c.kind==='return'?'proveedorId':'search';
 const empty=read(page,c.path,params);await trigger(params[key]);
 const noRows=validateList(c,await data(await empty,cfg));
 check(noRows.items.length===0&&noRows.totalCount===0,'real empty result');
 await render(c,host,noRows);await geometry(page,host.locator('table'));
 const reset=read(page,c.path,{[key]:null,page:'1'});await trigger('');
 const restored=validateList(c,await data(await reset,cfg));await render(c,host,restored);
 stage=c.tag+'_create_form';
 const candidate=drafts.items[0]??restored.items[0]??null;
 const create=listOnly?'NOT_SELECTED':await createForm(page,c,host);
 console.log('QA_SUPPLIER_LIVE_LIST_'+c.tag.toUpperCase()+'=PASS');
 return {candidate,pagination,create,population:restored.items.length?'POPULATED':'EMPTY'};
}
async function detailCase(page,cfg,c,candidate,detailOnly=false){
 const host=page.locator(c.detail);
 let populated='NOT_RUN_NO_RECORDS',edit='NOT_RUN_NO_EDITABLE_RECORD';
 if(candidate){
  stage=c.tag+'_detail_recovery';
  const path=c.path+'/'+candidate.id,card=host.locator('mat-card').first();
  const item=await recovery(page,cfg,path,host,host.locator('mat-card'));
  check(item.id===candidate.id&&item[c.field]===candidate[c.field],'detail identity');
  await expect(host.getByRole('heading',{name:c.prefix+item[c.field],exact:true})).toBeVisible();
  await expect(card).toBeVisible();await geometry(page,card);
  populated='PASS';
  stage=c.tag+'_edit_form';
  const editLink=host.getByRole('link',{name:'Editar',exact:true});
  if(!detailOnly&&await editLink.count()>0){
   const pending=read(page,path);
   await editLink.click();await page.waitForURL(u=>u.origin===origin&&u.pathname===path+'/editar');
   const loaded=await data(await pending,cfg);check(loaded.id===item.id,'edit document identity');
   const form=page.locator(c.form).locator('form');
   await expect(form).toBeVisible();
   if(c.kind!=='return')await expect(form.locator('[formcontrolname="'+c.field+'"]')).toHaveValue(item[c.field]);
   await geometry(page,form);await cancel(page,c);
   edit='PASS';
  }
 }
 stage=c.tag+'_invalid_detail';
 const invalidReads=[];
 const listener=r=>{const u=new URL(r.url());if(u.origin===origin&&u.pathname.startsWith('/api'+c.path+'/')&&r.method()==='GET')invalidReads.push(u.pathname);};
 page.on('request',listener);
 try{
  for(const invalid of ['0','abc','2147483648']){
   await go(page,c.path+'/'+invalid);
   await expect(host.getByRole('alert')).toContainText(c.bad);
   await expect(host.locator('mat-card')).toHaveCount(0);
   await expect(host.getByRole('button',{name:'Reintentar',exact:true})).toHaveCount(0);
   check(!invalidReads.includes('/api'+c.path+'/'+invalid),'invalid identifier must not reach API');
  }
 }finally{page.off('request',listener);}
 stage=c.tag+'_missing_detail';
 const missingPath=c.path+'/2147483647',pending=read(page,missingPath);
 await go(page,missingPath);await identity(await pending,cfg,404);
 await expect(host.getByRole('alert')).toContainText(c.missing);
 await expect(host.locator('mat-card')).toHaveCount(0);
 const retry=host.getByRole('button',{name:'Reintentar',exact:true});
 const repeat=read(page,missingPath);await retry.click();await identity(await repeat,cfg,404);
 await expect(host.getByRole('alert')).toContainText(c.missing);
 await expect(host.locator('mat-card')).toHaveCount(0);
 await geometry(page,host.getByRole('alert'));
 console.log('QA_SUPPLIER_LIVE_DETAIL_'+c.tag.toUpperCase()+'=PASS populated='+populated+' edit='+edit);
 return {populated,edit};
}
export async function supplierDetailCase(page,cfg,c){
 const pending=read(page,c.path,{page:'1'});
 await go(page,c.path);
 const listed=validateList(c,await data(await pending,cfg));
 await render(c,page.locator(c.list),listed);
 return detailCase(page,cfg,c,listed.items[0]??null,true);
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
  for(const c of cases){
   await go(page,c.path);await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
   await expect(page.locator('input[autocomplete="username"]')).toBeVisible();
   await go(page,c.path+'/2147483647');await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
   await expect(page.locator('input[autocomplete="current-password"]')).toBeVisible();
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
  const families=[];
  for(const c of cases){
   const l=await listCase(page,cfg,c);
   const d=await detailCase(page,cfg,c,l.candidate);
   families.push({family:c.tag,list:'PASS',negativeDetail:'PASS',pagination:l.pagination,createForm:l.create,populatedDetail:d.populated,editForm:d.edit});
  }
  stage='closure';
  check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:6,viewports:16,businessWrites:0,families};
  // Evidence deliberately contains no credential or document data.
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-supplier-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_SUPPLIER_LIVE_AUTHENTICATED=PASS mandatory=6');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('QA_SUPPLIER_LIVE=FAIL stage='+stage);process.exitCode=1;});
