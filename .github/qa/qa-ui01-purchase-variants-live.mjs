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
 console.log('QA_PURCHASE_BROWSER_LOGIN_'+tag+'=PASS');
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
async function list(page,actor,k,canCreate){
 const pending=read(page,k.list);
 await page.goto(base+k.list);
 emptyPage(await payload(await pending,actor));
 await expect(page.getByRole('heading',{name:k.listTitle,exact:true})).toBeVisible();
 await expect(page.getByText(k.empty,{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:k.newButton,exact:true})).toHaveCount(canCreate?1:0);
}
async function lineState(line){
 await expect(line.locator('mat-select')).toHaveCount(2);
 const product=line.locator('mat-select').nth(0),variant=line.locator('mat-select').nth(1);
 await expect(product).toHaveAccessibleName(/Producto/i);
 await expect(variant).toHaveAccessibleName(/Variante/i);
 await expect(product).toBeVisible();
 await expect(variant).toHaveAttribute('aria-disabled','true');
}
async function form(page,actor,k){
 stage=k.tag+'_CATALOGS';
 const products=read(page,'/productos',{page:'1',pageSize:'100',activo:'true'});
 const suppliers=read(page,'/proveedores/activos');
 const approved=k.tag==='ORDER'?read(page,'/solicitudes-compra',{estado:'Aprobada'}):null;
 await page.goto(base+k.form);
 emptyPage(await payload(await products,actor));
 check(JSON.stringify(await payload(await suppliers,actor))==='[]','empty-suppliers');
 if(approved)emptyPage(await payload(await approved,actor));
 const host=page.locator(k.host),lines=host.locator(k.line);
 await expect(host.getByRole('heading',{name:k.title,exact:true})).toBeVisible();
 await expect(host.getByText(k.loading,{exact:true})).toHaveCount(0);
 await expect(lines).toHaveCount(1);
 for(const viewport of viewports){
  stage=viewport.width+'_'+k.tag;
  await page.setViewportSize(viewport);
  await lineState(lines.first());
  await host.getByRole('button',{name:'Agregar línea',exact:true}).click();
  await expect(lines).toHaveCount(2);
  await lineState(lines.nth(1));
  await lines.nth(1).getByRole('button',{name:'Eliminar línea 2',exact:true}).click();
  await expect(lines).toHaveCount(1);
  await lineState(lines.first());
  await lines.first().scrollIntoViewIfNeeded();
  await expect.poll(()=>lines.first().evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;})).toBe(true);
  check(unexpectedWrites===0,'unexpected-write');
  console.log('QA_PURCHASE_BROWSER_'+viewport.width+'_'+k.tag+'=PASS');
 }
 stage=k.tag+'_INVALID';
 if(k.tag==='REQUEST'){
  await expect(host.getByRole('button',{name:'Guardar borrador',exact:true})).toBeDisabled();
 }else{
  await host.getByRole('button',{name:'Crear orden',exact:true}).click();
  await expect(host.getByRole('alert')).toContainText('Revise los campos obligatorios y las líneas de la orden.');
 }
 check(unexpectedWrites===0,'invalid-write');
 stage=k.tag+'_CANCEL';
 await host.getByRole('button',{name:'Cancelar',exact:true}).click();
 await expect(page.getByRole('heading',{name:k.listTitle,exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:k.title,exact:true})).toHaveCount(0);
}
try{
 const a=await login(spec.a,'A');
 for(const k of kinds){
  stage=k.tag+'_LIST_A';await list(a.page,spec.a,k,true);
  await form(a.page,spec.a,k);
 }
 console.log('QA_PURCHASE_BROWSER_INVALID=PASS');
 await a.context.close();
 const b=await login(spec.b,'B');
 for(const k of kinds){stage=k.tag+'_LIST_B';await list(b.page,spec.b,k,false);}
 stage='READER';
 await b.page.goto(base+kinds[0].form);
 await expect(b.page.getByRole('heading',{name:kinds[0].listTitle,exact:true})).toBeVisible();
 await expect(b.page.getByRole('heading',{name:kinds[0].title,exact:true})).toHaveCount(0);
 await b.page.goto(base+kinds[1].form);
 await b.page.waitForURL(u=>u.origin===base&&u.pathname!=='/ordenes-compra/nueva'&&u.pathname!=='/login');
 await expect(b.page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
 await expect(b.page.locator(kinds[1].host)).toHaveCount(0);
 console.log('QA_PURCHASE_BROWSER_READER=PASS');
 await b.context.close();
 check(unexpectedWrites===0,'business-write');
 console.log('QA_PURCHASE_BROWSER_NO_WRITES=PASS');
}catch(error){
 console.log('QA_PURCHASE_BROWSER_'+stage+'=FAIL');
 if(/^QA_ASSERT:[a-z-]+$/.test(error?.message||''))console.log(error.message);
 process.exitCode=1;
}finally{await browser.close();}
