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
const path='/cuentas-por-cobrar';
const formSelector='app-cuentas-por-cobrar';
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

function validRows(rows){
 check(Array.isArray(rows),'list array');
 check(rows.every(x=>x&&[x.id,x.ventaId].every(n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647)
   &&typeof x.numeroFactura==='string'&&x.numeroFactura.trim()&&typeof x.clienteNombre==='string'
   &&['Borrador','Emitida','Pagada','ParcialmentePagada','Vencida'].includes(x.estado)
   &&typeof x.moneda==='string'&&/^[A-Z]{3}$/.test(x.moneda)
   &&(x.fechaVencimiento==null||(typeof x.fechaVencimiento==='string'&&Number.isFinite(Date.parse(x.fechaVencimiento))))
   &&[x.total,x.totalPagado,x.saldoPendiente].every(Number.isFinite)
   &&x.total>0&&x.totalPagado>=0&&x.saldoPendiente>0&&x.totalPagado<=x.total
   &&Math.abs(x.saldoPendiente-(x.total-x.totalPagado))<=Math.max(0.0000001,x.total*Number.EPSILON*8)),'authentic row contract');
 check(new Set(rows.map(x=>x.id)).size===rows.length,'unique row identity');
 return rows;
}
export async function cxcCase(page,cfg,grants){
 const host=page.locator(formSelector),table=host.getByRole('region',{name:'Tabla de cuentas por cobrar'}),rows=table.locator('tbody tr');
 const summary=host.locator('.summary'),error=host.getByRole('alert').filter({hasText:'No fue posible cargar las cuentas por cobrar.'});
 const retry=host.getByRole('button',{name:'Reintentar',exact:true}),refresh=host.getByRole('button',{name:'Actualizar',exact:true});
 const loading=host.locator('[role="status"][aria-busy="true"]'),empty=host.getByText('No hay saldos pendientes.',{exact:true});
 const pending=()=>read(page,path),listMatch=match(path);
 const permission=(name)=>grants.esAdministrador||grants.permisos.includes(name);
 check(permission('Facturacion:Ver'),'real invoice read grant');
 async function render(r){
  const value=validRows(await data(r,cfg));
  await expect(error).toHaveCount(0);await expect(loading).toHaveCount(0);await expect(summary).toBeVisible();
  await expect(summary.locator('.summary-card').first().locator('strong')).toHaveText(String(value.length));
  const currencies=[...new Set(value.map(x=>x.moneda))],totals=summary.getByLabel('Saldo pendiente por moneda').locator('strong');
  if(value.length){
   await expect(table).toBeVisible();await expect(rows).toHaveCount(value.length);
   await expect(rows.locator('td:first-child')).toHaveText(value.map(x=>x.numeroFactura));
   await expect(totals).toHaveCount(currencies.length);
   for(const [i,currency] of currencies.entries())await expect(totals.nth(i)).toContainText(currency+' ');
   for(const [i,row] of value.entries()){
    const current=rows.nth(i),endpoint='/facturas/'+row.id;
    await expect(current.locator('a.document-link')).toHaveAttribute('href',endpoint);
    await expect(current.locator('a.action-view')).toHaveAttribute('href',endpoint);
    await expect(current.locator('a[href="/ventas/'+row.ventaId+'"]')).toHaveCount(permission('Ventas:Ver')?1:0);
    await expect(current.locator('a[href="'+endpoint+'/pagos"]')).toHaveCount(permission('Facturacion:Aplicar')?1:0);
   }
  }else{
   await expect(table).toHaveCount(0);await expect(empty).toBeVisible();await expect(totals).toHaveText('—');
  }
  return value;
 }
 async function rejected(){
  await expect(error).toBeVisible();await expect(loading).toHaveCount(0);await expect(table).toHaveCount(0);
  await expect(summary).toHaveCount(0);await expect(empty).toHaveCount(0);
 }
 async function viewport(v,content,label){
  stage=label+'_'+v.width+'_resize';await page.setViewportSize(v);
  await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([v.width,v.height]);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  stage=label+'_'+v.width+'_visible';await expect(content).toBeVisible();
  stage=label+'_'+v.width+'_overflow';
  try{await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);}
  catch(err){console.error('QA_CXC_LIVE_GEOMETRY '+JSON.stringify(await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.clientWidth,document.documentElement.scrollWidth,document.body.scrollWidth])));throw err;}
 }
 stage='transport_loading';
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const reject=async r=>{
  if(r.request().method()!=='GET')return r.fallback();
  await gate;await r.fulfill({status:503,json:{success:false,data:null,message:'QA transporte controlado',errors:[]}});
 };
 await page.route(listMatch,reject);
 try{
  const p=pending();await go(page,path);
  await expect(loading).toBeVisible();await expect(summary).toHaveCount(0);await expect(table).toHaveCount(0);
  release();check((await p).status()===503,'controlled transport');await rejected();
 }finally{release();await page.unroute(listMatch,reject);}
 const errorWidths=[];
 for(const v of views()){await viewport(v,error,'error');errorWidths.push(v.width);}
 await page.setViewportSize({width:1280,height:900});
 const corruptions={
  rejected:body=>({...body,success:false}),
  shape:body=>({...body,data:{items:body.data}}),
  nullrow:body=>({...body,data:[null]})
 };
 async function inject(kind,control,mutate){
  stage='reject_'+kind;
  const handler=async r=>{
   if(r.request().method()!=='GET')return r.fallback();
   const actual=await r.fetch({maxRedirects:0,maxRetries:0});
   check(actual.status()===200&&actual.headers()['x-solqaryn-environment']==='QA','authentic read source');
   const body=await actual.json();check(body.success===true,'authentic envelope');validRows(body.data);
   await r.fulfill({response:actual,json:mutate(body)});
  };
  await page.route(listMatch,handler);
  try{
   const p=pending();await control.click();const r=await p;await identity(r,cfg,200);
   const body=await r.json();
   check(kind==='rejected'?body.success===false:kind==='shape'?!Array.isArray(body.data):kind==='nullrow'?body.data[0]===null:
      kind==='duplicate'?new Set(body.data.map(x=>x.id)).size<body.data.length:
      kind==='balance'?Math.abs(body.data[0].saldoPendiente-(body.data[0].total-body.data[0].totalPagado))>0.5:
      kind==='cancelled'?body.data[0].estado==='Anulada':false,'incompatible response delivered');
   await rejected();
  }finally{await page.unroute(listMatch,handler);}
 }
 for(const [kind,mutate] of Object.entries(corruptions))await inject(kind,retry,mutate);
 stage='authentic_recovery';
 let p=pending();await retry.click();let value=await render(await p);
 const population=value.length?'POPULATED':'EMPTY';
 let duplicate='NOT_RUN_NO_RECORDS',balance=duplicate,cancelled=duplicate,detail=duplicate,paymentLink=duplicate;
 if(value.length){
  for(const [kind,mutate] of Object.entries({
    duplicate:body=>{check(body.data.length>0,'populated duplicate source');return {...body,data:[...body.data,body.data[0]]};},
    balance:body=>{check(body.data.length>0,'populated balance source');return {...body,data:[{...body.data[0],saldoPendiente:body.data[0].saldoPendiente+1},...body.data.slice(1)]};},
    cancelled:body=>{check(body.data.length>0,'populated cancelled source');return {...body,data:[{...body.data[0],estado:'Anulada'},...body.data.slice(1)]};}
  })){
   await inject(kind,refresh,mutate);stage='recover_'+kind;p=pending();await retry.click();value=await render(await p);check(value.length>0,'population retained for directed read');
  }
  duplicate=balance=cancelled='PASS';
 }
 const validatedWidths=[];
 for(const v of views()){
  await viewport(v,value.length?table:empty,'responsive');
  await expect(summary).toBeVisible();
  validatedWidths.push(v.width);console.log('QA_CXC_LIVE_VIEWPORT=PASS width='+v.width);
 }
 await page.setViewportSize({width:1280,height:900});
 if(value.length){
  const row=value[0],endpoint='/facturas/'+row.id;
  stage='detail_navigation';
  const result=read(page,endpoint);await rows.first().locator('a.action-view').click();
  await page.waitForURL(u=>u.origin===origin&&u.pathname===endpoint);
  const actual=await data(await result,cfg);check(actual.id===row.id&&actual.ventaId===row.ventaId,'real invoice identity');
  await expect(page.locator('app-factura-view')).toBeVisible();detail='PASS';
  stage='return_to_list';p=pending();await go(page,path);const returned=await render(await p);
  if(permission('Facturacion:Aplicar')){
   const index=returned.findIndex(x=>x.id===row.id);
   check(index>=0,'invoice remains visible for permitted payment navigation');
   stage='payment_navigation';const d=read(page,endpoint);
   await rows.nth(index).locator('a[href="'+endpoint+'/pagos"]').click();
   await page.waitForURL(u=>u.origin===origin&&u.pathname===endpoint+'/pagos');
   check((await data(await d,cfg)).id===row.id,'real payment route identity');
   await expect(page.locator('app-factura-pagos')).toBeVisible();paymentLink='PASS';
   p=pending();await go(page,path);await render(await p);
  }else{paymentLink='NOT_AUTHORIZED';}
 }
 stage='reload';p=pending();await page.reload({waitUntil:'domcontentloaded'});await render(await p);
 stage='refresh';p=pending();await refresh.click();await render(await p);
 return {population,duplicate,balance,cancelled,detail,paymentLink,readGrant:'PASS',transport:'PASS',envelope:'PASS',shape:'PASS',nullrow:'PASS',reload:'PASS',refresh:'PASS',validatedWidths,errorWidths};
}
async function main(){
 check(process.env.GITHUB_WORKFLOW==='QA - Validacion LIVE de cuentas por cobrar'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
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
  let anonymousReads=0;
  const countAnonymous=r=>{if(r.method()==='GET'&&match(path)(new URL(r.url())))anonymousReads++;};
  page.on('request',countAnonymous);
  stage='anonymous';
  for(const route of [path]){
   await go(page,route);
   await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
   await expect(page.locator('input[autocomplete="username"]')).toBeVisible();
  }
  page.off('request',countAnonymous);check(anonymousReads===0,'no anonymous business reads');
  stage='login';
  await go(page,'/login');
  await page.locator('input[autocomplete="username"]').fill(user);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.locator('#empresa-id').fill(raw);
  const permissionReply=read(page,'/permisos/mis-permisos/empresa/'+cfg.tenant);
  await page.getByRole('button',{name:'Entrar a la empresa'}).click();
  const grants=await data(await permissionReply,cfg);
  check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&grants.permisos.every(x=>typeof x==='string'),'real grants');
  await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user,{tenant:cfg.tenant,user})).toBe(true);
  console.log('QA_CXC_LIVE_SESSION=PASS');
  const result=await cxcCase(page,cfg,grants);
  stage='closure';check(writes===0,'no attempted business mutations');
  const report={sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:1,viewports:16,businessWrites:0,...result};
  writeFileSync(join(process.env.RUNNER_TEMP,'qa-cxc-live-results.json'),JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});
  console.log('QA_CXC_LIVE_AUTHENTICATED=PASS mandatory=1');
  appendFileSync(process.env.GITHUB_OUTPUT,'authenticated=pass\n');
 }finally{if(ctx)await ctx.close();await browser.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{const kind=error?.name==='TimeoutError'?'TIMEOUT':error?.name==='Error'?'ASSERTION_OR_ERROR':'OTHER';console.error('QA_CXC_LIVE=FAIL stage='+stage+' kind='+kind);process.exitCode=1;});
