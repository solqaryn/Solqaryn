import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
function check(ok,label='assertion'){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&
 process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1','scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
 check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&
 Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&typeof actor.password==='string','fixture');
}
check(spec.a.tenant!==spec.b.tenant,'distinct-tenants');
const catalog=readFileSync('frontend/src/app/testing/qa-responsive-catalog.ts','utf8').split('export const RESPONSIVE_VIEWPORTS = [')[1].split('] as const;')[0];
const viewports=[...catalog.matchAll(/width:\s*(\d+),\s*height:\s*(\d+)/g)].map(m=>({width:Number(m[1]),height:Number(m[2])}));
check(viewports.map(v=>v.width).join(',')==='320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560','official-viewports');
const browser=await chromium.launch({headless:true});
let stage='LOGIN_A',unexpectedWrites=0;
async function login(actor,tag){
 stage='LOGIN_'+tag;
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:false});
 // Only login/session refresh may issue non-GET API requests; never allow business writes.
 await context.route(url=>url.origin===base&&url.pathname.startsWith('/api/'),async route=>{
  const request=route.request(), path=new URL(request.url()).pathname;
  if(!['GET','HEAD','OPTIONS'].includes(request.method())&&
      !(request.method()==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(path))){
   unexpectedWrites++;await route.abort();return;
  }
  await route.continue();
 });
 const page=await context.newPage();page.setDefaultTimeout(30000);
 await page.goto(base+'/login');
 await page.locator('input[autocomplete="username"]').fill(actor.user);
 await page.locator('input[autocomplete="current-password"]').fill(actor.password);
 await page.locator('button[type="submit"]').click();
 await page.locator('#empresa-id').fill(String(actor.tenant));
 await page.getByRole('button',{name:'Entrar a la empresa'}).click();
 await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login',{timeout:45000});
 await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached({timeout:45000});
 await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&
  localStorage.getItem('solqaryn_user')===user&&!!localStorage.getItem('solqaryn_token'),actor)).toBe(true);
 console.log('QA_EDITOR_BROWSER_LOGIN_'+tag+'=PASS');
 return {context,page};
}
function read(page,path,params={}){
 return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===base&&u.pathname==='/api'+path&&
  r.request().method()==='GET'&&Object.entries(params).every(([k,v])=>u.searchParams.get(k)===v);},{timeout:45000});
}
async function payload(response,actor){
 check(response.status()===200&&response.headers()['x-solqaryn-environment']==='QA','api-environment');
 const headers=await response.request().allHeaders();
 check(headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(actor.tenant),'api-tenant');
 const p=await response.json();check(p.success===true,'api-envelope');return p.data;
}
function emptyPage(data){check(Array.isArray(data?.items)&&data.items.length===0&&data.totalCount===0,'empty-paged');}
const kinds=[
 {tag:'REQUEST',list:'/solicitudes-compra',form:'/solicitudes-compra?modo=nueva',title:'Nueva solicitud de compra',
  listTitle:'Solicitudes de compra',newButton:'Nueva solicitud',host:'app-solicitudes-compra-shell',line:'.linea-card',
  loading:'Cargando catálogos…',empty:'No se encontraron solicitudes'},
 {tag:'ORDER',list:'/ordenes-compra',form:'/ordenes-compra/nueva',title:'Nueva orden de compra',
  listTitle:'Órdenes de compra',newButton:'Nueva orden',host:'app-orden-compra-form',line:'.line-card',
  loading:'Cargando editor…',empty:'No se encontraron órdenes'}
];
function isApi(path,params={}){
 return url=>url.origin===base&&url.pathname==='/api'+path&&Object.entries(params).every(([k,v])=>url.searchParams.get(k)===v);
}
async function rejectedRead(response,actor,expected){
 check(response.status()===expected&&response.headers()['x-solqaryn-environment']==='QA','real-rejection-environment');
 const headers=await response.request().allHeaders();
 check(headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(actor.tenant),'real-rejection-tenant');
}
async function bounds(locator){
 await locator.scrollIntoViewIfNeeded();
 await expect.poll(()=>locator.evaluate(el=>{
  const r=el.getBoundingClientRect();
  return r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1;
 })).toBe(true);
}
async function catalogRecovery(page,actor,k){
 stage=k.tag+'_CATALOG_TRANSPORT';
 const productQuery=isApi('/productos',{pageSize:'100',activo:'true'});
 const host=page.locator(k.host);
 const order=k.tag==='ORDER';
 const retry=host.getByRole('button',{name:order?'Reintentar carga del editor':'Reintentar catálogos',exact:true});
 const save=host.getByRole('button',{name:order?'Crear orden':'Guardar borrador',exact:true});
 const product=host.locator(k.line).first().locator('mat-select').nth(0);
 const variant=host.locator(k.line).first().locator('mat-select').nth(1);
 let loads=0;
 await page.route(productQuery,async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  loads++;
  if(loads===1)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,data:null,message:'QA transport probe',errors:[]})});
  if(loads===2)return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:false,data:{items:[{id:2147483647,nombre:'QA rejected probe'}]},message:'QA envelope probe',errors:[]})});
  await route.fallback();
 });
 const first=read(page,'/productos',{pageSize:'100',activo:'true'});
 await page.goto(base+k.form);
 check((await first).status()===503,'transport-probe');
 await expect(retry).toBeVisible();
 if(order)await expect(save).toHaveCount(0);else{
  await expect(save).toBeDisabled();
  await expect(product).toHaveAttribute('aria-disabled','true');
  await host.locator('textarea[name="notas"]').fill('QA conservar borrador sin guardar');
 }
 stage=k.tag+'_CATALOG_ENVELOPE';
 const second=read(page,'/productos',{pageSize:'100',activo:'true'});
 await retry.click();
 const refused=await second;
 check(refused.status()===200&&(await refused.json()).success===false,'envelope-probe');
 await expect(retry).toBeVisible();
 for(const viewport of viewports){
  stage=viewport.width+'_'+k.tag+'_ERROR';
  await page.setViewportSize(viewport);
  await expect(host.getByRole('alert')).toContainText(/No fue posible cargar/);
  await bounds(host.getByRole('alert'));await bounds(retry);
  if(order){
   await expect(host.locator('form')).toHaveCount(0);
   await expect(save).toHaveCount(0);
  }else{
   await expect(save).toBeDisabled();
   await expect(product).toHaveAttribute('aria-disabled','true');
   await expect(variant).toHaveAttribute('aria-disabled','true');
   await expect(host.locator('textarea[name="notas"]')).toHaveValue('QA conservar borrador sin guardar');
  }
  check(unexpectedWrites===0,'business-write');
  console.log('QA_EDITOR_BROWSER_'+viewport.width+'_'+k.tag+'_ERROR=PASS');
 }
 stage=k.tag+'_RECOVERED';
 await page.setViewportSize(viewports[4]);
 const recovered=read(page,'/productos',{pageSize:'100',activo:'true'});
 const suppliers=read(page,'/proveedores/activos');
 const approved=order?read(page,'/solicitudes-compra',{estado:'Aprobada'}):null;
 await retry.click();
 emptyPage(await payload(await recovered,actor));
 check(JSON.stringify(await payload(await suppliers,actor))==='[]','empty-suppliers');
 if(approved)emptyPage(await payload(await approved,actor));
 await expect(retry).toHaveCount(0);
 await expect(host.getByRole('alert')).toHaveCount(0);
 await expect(host.getByRole('heading',{name:k.title,exact:true})).toBeVisible();
 await expect(product).toBeVisible();
 await expect(product).not.toHaveAttribute('aria-disabled','true');
 await expect(variant).toHaveAttribute('aria-disabled','true');
 if(!order)await expect(host.locator('textarea[name="notas"]')).toHaveValue('QA conservar borrador sin guardar');
 await page.unroute(productQuery);
 await host.getByRole('button',{name:'Cancelar',exact:true}).click();
 await expect(page.getByRole('heading',{name:k.listTitle,exact:true})).toBeVisible();
 check(loads===3&&unexpectedWrites===0,'recovery-count');
 console.log('QA_EDITOR_BROWSER_'+k.tag+'_RECOVERED=PASS');
}
const missing=2147483647;
async function missingDetail(page,actor,k){
 stage=k.tag+'_MISSING_DETAIL';
 const order=k.tag==='ORDER',path=k.list+'/'+missing;
 const routeQuery=isApi(path);
 const host=page.locator(k.host);
 const retry=host.getByRole('button',{name:order?'Reintentar carga del editor':'Reintentar',exact:true});
 const editSave=host.getByRole('button',{name:order?'Guardar cambios':'Guardar borrador',exact:true});
 let reads=0;
 await page.route(routeQuery,async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  reads++;
  if(reads===1)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,data:null,message:'QA detail probe',errors:[]})});
  await route.fallback();
 });
 const failed=read(page,path);
 await page.goto(base+(order?path+'/editar':k.list+'?detalle='+missing+'&modo=editar'));
 check((await failed).status()===503,'detail-probe');
 await expect(retry).toBeVisible();
 await expect(editSave).toHaveCount(0);
 const actual=read(page,path);
 await retry.click();
 await rejectedRead(await actual,actor,404);
 await expect(retry).toBeVisible();
 await expect(editSave).toHaveCount(0);
 await expect(host.locator('form')).toHaveCount(0);
 check(reads===2&&unexpectedWrites===0,'missing-detail');
 await page.unroute(routeQuery);
 console.log('QA_EDITOR_BROWSER_'+k.tag+'_MISSING_DETAIL=PASS');
 stage=k.tag+'_INVALID_ID';
 await page.goto(base+(order?k.list+'/abc/editar':k.list+'?detalle=abc&modo=editar'));
 if(order){
  await expect(host.getByRole('alert')).toContainText('El identificador de la orden de compra no es válido.');
  await expect(host.locator('form')).toHaveCount(0);
  await expect(host.getByRole('button',{name:'Reintentar carga del editor',exact:true})).toHaveCount(0);
 }else{
  await expect(host.getByRole('heading',{name:k.listTitle,exact:true})).toBeVisible();
  await expect(host.getByRole('heading',{name:'Editar solicitud de compra',exact:true})).toHaveCount(0);
  await expect(host.getByRole('button',{name:'Guardar borrador',exact:true})).toHaveCount(0);
 }
 check(unexpectedWrites===0,'invalid-id-write');
 console.log('QA_EDITOR_BROWSER_'+k.tag+'_INVALID_ID=PASS');
}
try{
 const a=await login(spec.a,'A');
 for(const k of kinds){
  await catalogRecovery(a.page,spec.a,k);
  await missingDetail(a.page,spec.a,k);
 }
 await a.context.close();
 const b=await login(spec.b,'B');
 stage='READER';
 await b.page.goto(base+kinds[0].list+'?detalle='+missing+'&modo=editar');
 await expect(b.page.getByRole('button',{name:'Reintentar',exact:true})).toBeVisible();
 await expect(b.page.getByRole('heading',{name:'Editar solicitud de compra',exact:true})).toHaveCount(0);
 await expect(b.page.getByRole('button',{name:'Guardar borrador',exact:true})).toHaveCount(0);
 await b.page.goto(base+kinds[1].list+'/'+missing+'/editar');
 await b.page.waitForURL(u=>u.origin===base&&u.pathname!==kinds[1].list+'/'+missing+'/editar'&&u.pathname!=='/login');
 await expect(b.page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
 await expect(b.page.locator(kinds[1].host)).toHaveCount(0);
 console.log('QA_EDITOR_BROWSER_READER=PASS');
 await b.context.close();
 check(unexpectedWrites===0,'business-write');
 console.log('QA_EDITOR_BROWSER_NO_WRITES=PASS');
}catch(error){
 console.log('QA_EDITOR_BROWSER_'+stage+'=FAIL');
 if(/^QA_ASSERT:[a-z-]+$/.test(error?.message||''))console.log(error.message);
 process.exitCode=1;
}finally{await browser.close();}
