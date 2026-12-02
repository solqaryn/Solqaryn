import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
function check(ok){if(!ok)throw Error('QA browser assertion');}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
 check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&typeof actor.password==='string');
}
check(spec.a.tenant!==spec.b.tenant);
const browser=await chromium.launch({headless:true});
let stage='LOGIN_A';
let unexpectedWrites=0;
const resources=['productos','marcas','modelos','colores','tallas','categorias','almacenes'];
async function login(actor,tag){
 stage='LOGIN_'+tag;
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:false});
 const page=await context.newPage();page.setDefaultTimeout(30000);
 await page.route(url=>url.origin===base&&resources.some(x=>url.pathname==='/api/'+x||url.pathname.startsWith('/api/'+x+'/')),async route=>{
  if(route.request().method()!=='GET'){unexpectedWrites++;await route.abort();return;}
  await route.continue();
 });
 await page.goto(base+'/login');
 await page.locator('input[autocomplete="username"]').fill(actor.user);
 await page.locator('input[autocomplete="current-password"]').fill(actor.password);
 await page.locator('button[type="submit"]').click();
 await page.locator('#empresa-id').fill(String(actor.tenant));
 await page.getByRole('button',{name:'Entrar a la empresa'}).click();
 await page.waitForURL(url=>url.origin===base&&url.pathname!=='/login',{timeout:45000});
 await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached({timeout:45000});
 await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user&&!!localStorage.getItem('solqaryn_token'),actor)).toBe(true);
 console.log('QA_PRODUCT_BROWSER_LOGIN_'+tag+'=PASS');
 return {context,page};
}
function read(page,path){
 return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===base&&u.pathname==='/api'+path&&r.request().method()==='GET';},{timeout:45000});
}
async function payload(response,actor){
 check(response.status()===200&&response.headers()['x-solqaryn-environment']==='QA');
 const headers=await response.request().allHeaders();
 check(headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(actor.tenant));
 const p=await response.json();check(p.success===true);return p.data;
}
async function products(page,actor){
 const pending=read(page,'/productos');
 await page.goto(base+'/productos');
 const p=await payload(await pending,actor);
 check(Array.isArray(p.items)&&p.items.length===0&&p.totalCount===0);
 await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
}
try{
 const a=await login(spec.a,'A');
 for(const width of [320,412,768,1920]){
  stage=width+'_FORM';
  const page=a.page;
  await page.setViewportSize({width,height:width<768?844:900});
  await products(page,spec.a);
  const open=page.getByRole('button',{name:'Nuevo producto',exact:true});
  const catalogs=['/categorias/activas','/colores/activos','/tallas/activos','/marcas/activas','/modelos'];
  const reads=catalogs.map(path=>read(page,path));
  await open.click();
  for(const pending of reads){const data=await payload(await pending,spec.a);check(Array.isArray(data)&&data.length===0);}
  const dialog=page.getByRole('dialog',{name:'Nuevo producto',exact:true});
  const form=dialog.locator('#producto-form-institucional');
  const variant=form.locator('.variant-card').first();
  const gen=form.locator('app-producto-combination-generator');
  await expect(variant).toBeVisible();
  await expect(form.locator('mat-select[formcontrolname="modeloId"]').first()).toHaveAttribute('aria-disabled','true');
  await expect(variant.locator('mat-select[formcontrolname="modeloId"]')).toHaveAttribute('aria-disabled','true');
  await expect(gen.locator('mat-select[formcontrolname="modeloIds"]')).toHaveAttribute('aria-disabled','true');
  await expect(dialog).toHaveAccessibleName('Nuevo producto');
  await expect.poll(()=>dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  for(const key of ['Tab','Tab','Tab','Shift+Tab']){
   await page.keyboard.press(key);
   await expect.poll(()=>dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  }
  const bounds=await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;});check(bounds);
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  check(unexpectedWrites===0);
  console.log('QA_PRODUCT_BROWSER_'+width+'_FORM=PASS');
 }
 await a.context.close();
 const b=await login(spec.b,'B');stage='READER';
 await products(b.page,spec.b);
 await expect(b.page.getByRole('button',{name:'Nuevo producto',exact:true})).toHaveCount(0);
 check(unexpectedWrites===0);
 console.log('QA_PRODUCT_BROWSER_READER=PASS');
 await b.context.close();
}catch(error){console.log('QA_PRODUCT_BROWSER_'+stage+'=FAIL');process.exitCode=1;}
finally{await browser.close();}
