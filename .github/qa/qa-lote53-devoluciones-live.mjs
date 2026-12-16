import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/devoluciones-proveedor',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 53 devoluciones proveedor LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa53-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA53_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';

const receipt={id:2147483611,ordenCompraId:2147483612,numeroRecepcion:'QA53 Recepción',estado:2,
 detalles:[{id:2147483613,productoId:2147483614,productoNombreSnapshot:'QA53 Producto',cantidadAceptada:4}]};
const invoice={id:2147483615,ordenCompraId:receipt.ordenCompraId,numeroFactura:'QA53-FACTURA',estado:2,
 proveedorNombreSnapshot:'QA53 Proveedor'};
const draft={id:missing,ordenCompraId:receipt.ordenCompraId,recepcionCompraId:receipt.id,facturaProveedorId:invoice.id,
 estado:1,numeroDevolucion:'QA53 Devolución',proveedorNombreSnapshot:'QA53 Proveedor',motivo:'Defecto de ensayo',
 observaciones:'QA53 Borrador',detalles:[{recepcionCompraDetalleId:receipt.detalles[0].id,cantidad:1}]};
const wrap=data=>({success:true,data,message:'',errors:[]});
const paged=items=>({items,page:1,pageSize:100,totalCount:items.length,totalPages:items.length?1:0});
let stage='launch', controlled=false, planned=null;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(controlled&&u.origin===base){
   const reads={'/api/recepciones-compra':paged([receipt]),'/api/facturas-proveedor':paged([invoice]),
    ['/api/recepciones-compra/'+receipt.id]:receipt,[endpoint+'/'+missing]:draft};
   if((method==='GET'&&Object.hasOwn(reads,u.pathname))||(planned&&planned.method===method&&planned.path===u.pathname)){
    const h=await r.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(method==='GET'){
      if(u.pathname==='/api/recepciones-compra'||u.pathname==='/api/facturas-proveedor'){
       assert(u.searchParams.get('page')==='1'&&u.searchParams.get('pageSize')==='100');
      }
      await route.fulfill({status:200,json:wrap(reads[u.pathname])});return;
    }
    const body=r.postDataJSON();
    assert(body.motivo===draft.motivo&&body.observaciones===planned.note&&body.detalles.length===1&&
      body.detalles[0].recepcionCompraDetalleId===receipt.detalles[0].id&&body.detalles[0].cantidad===1);
    if(method==='POST'){
      assert(body.recepcionCompraId===receipt.id&&body.facturaProveedorId===invoice.id&&
        h['idempotency-key']?.startsWith('devolucion-proveedor:'));
    }else{
      assert(body.recepcionCompraId===undefined&&body.facturaProveedorId===undefined);
    }
    planned=null;evidence.simulatedSaves++;
    await route.fulfill({status:200,json:{success:false,data:null,message:'QA53 rechazo controlado',errors:[]}});return;
   }
  }
  if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/devoluciones-proveedor',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'?page=1&pageSize=10',{maxRedirects:0}),401);
 await page.goto(base+createPath,{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');
  stage='login';
  await login.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
  await login.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
  const [authenticated]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/auth/login','POST')),login.locator('button[type="submit"]').click()]);
  qa(authenticated);const auth=await authenticated.json();
  assert(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
  const enterprise=page.locator('#empresa-id');await expect(enterprise).toBeVisible();await enterprise.fill(tenant);
  const [membership,grants]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tenant-context/'+tenant),{timeout:90000}),
    page.waitForResponse(r=>isApi(r,'/api/permisos/mis-permisos/empresa/'+tenant),{timeout:90000}),
    page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  qa(membership);qa(grants);const m=await membership.json(),g=await grants.json();
  assert(m.success===true&&String(m.data?.empresaId)===tenant&&(await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos));
  const gh=await grants.request().allHeaders();assert(gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
  assert(['Ver','Crear','Editar'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Compras:'+a)));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};
  async function liveData(r,status=200){
    qa(r,status);const h=await r.request().allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    evidence.authenticReads++;if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  }
  async function apiRead(p,status=200){
    const r=await ctx.request.get(base+p,{headers,maxRedirects:0,timeout:45000});qa(r,status);evidence.authenticReads++;
    if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  }

 const host=page.locator('app-devolucion-proveedor-form'),save=host.getByTestId('guardar-devolucion'),error=host.getByTestId('devolucion-form-error');
 const note=host.locator('textarea[formcontrolname="observaciones"]');
 const motive=host.locator('textarea[formcontrolname="motivo"]');
 const quantity=host.getByTestId('cantidad-devolver-0');
 const at=path=>page.waitForURL(u=>u.origin===base&&u.pathname===path);
 const nav=path=>page.goto(base+path,{waitUntil:'domcontentloaded'});
 async function choose(locator,text){
  await locator.locator('.mat-mdc-select-arrow-wrapper').click();
  await page.getByRole('option',{name:text,exact:true}).click();
 }
 async function layout(){
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   await expect(host.locator('form')).toBeVisible();
   await save.scrollIntoViewIfNeeded();
   await expect.poll(()=>save.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;})).toBe(true);
  }
  await page.setViewportSize({width:390,height:844});
 }
 async function reject(method,target,where,text,expected){
  await note.fill(text);await expect(save).toBeEnabled();
  planned={method,path:target,note:text};
  const [r]=await Promise.all([page.waitForResponse(r=>isApi(r,target,method)),save.click()]);
  assert((await r.json()).success===false&&planned===null);
  await expect(error).toHaveCount(1);await expect(error).toHaveAttribute('role','alert');await expect(error.locator('span')).toHaveText(expected);
  await at(where);await expect(note).toHaveValue(text);await expect(save).toBeEnabled();
 }
 stage='authentic-reads';
 const list=await apiRead(endpoint+'?page=1&pageSize=10');assert(Array.isArray(list?.items));
 await apiRead(endpoint+'/'+missing,404);
 mark('AUTHENTIC_READS');
 controlled=true;
 stage='create-catalog';await nav(createPath);await expect(host.getByRole('heading',{name:'Nueva devolución a proveedor'})).toBeVisible();
 await choose(host.getByTestId('recepcion-devolucion'),receipt.numeroRecepcion+' — Orden #'+receipt.ordenCompraId);
 await expect(quantity).toHaveValue('0');
 await choose(host.getByTestId('factura-devolucion'),invoice.numeroFactura+' — '+invoice.proveedorNombreSnapshot);
 await motive.fill(draft.motivo);await quantity.fill('1');
 stage='create-layout';await layout();
 stage='create-rejected';await reject('POST',endpoint,createPath,'QA53 Alta','El servidor rechazó el alta de la devolución.');mark('CONTROLLED_CREATE_REJECTION');
 stage='edit-read';await nav(editPath);await expect(motive).toHaveValue(draft.motivo);
 await expect(quantity).toHaveValue('1');await expect(host.getByTestId('recepcion-devolucion')).toHaveCount(0);
 await expect(host.getByTestId('factura-devolucion')).toHaveCount(0);
 stage='edit-layout';await layout();
 stage='edit-rejected';await reject('PUT',endpoint+'/'+missing,editPath,'QA53 Edición','El servidor rechazó la edición de la devolución.');mark('CONTROLLED_EDIT_REJECTION');
 stage='logout';controlled=false;await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
 assert(evidence.unexpectedWrites===0&&evidence.simulatedSaves===2&&evidence.authenticReads===2);
 evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 evidence.failureClass=['AssertionError','TimeoutError','TypeError','Error'].includes(error?.name)?error.name:'Other';
 const frame=String(error?.stack??'').match(/qa-lote53-devoluciones-live\.mjs:(\d+):\d+/);
 evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA53_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+evidence.failureClass+' reads='+evidence.authenticReads+' simulatedSaves='+evidence.simulatedSaves+' unexpectedWrites='+evidence.unexpectedWrites);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa53-evidence.json'),JSON.stringify(evidence)+'\n');}
