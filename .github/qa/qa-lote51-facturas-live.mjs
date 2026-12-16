import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas-proveedor',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 51 facturas proveedor LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa51-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA51_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';
const envelope=data=>({success:true,data,message:'',errors:[]});
const rejection={success:false,data:null,message:'QA51 rechazo controlado',errors:[]};

const provider={id:2147483611,nombre:'QA51 Proveedor sintetico',activo:true};
const line={id:2147483612,productoId:2147483613,productoNombreSnapshot:'QA51 Producto',cantidadOrdenada:4,precioUnitario:100,descuento:0,impuesto:0};
const order={id:2147483614,numeroOrden:'QA51 Orden',proveedorId:provider.id,moneda:'HNL',estado:'Aprobada',detalles:[line]};
const invoice={id:missing,proveedorId:provider.id,ordenCompraId:order.id,numeroFactura:'QA51-FACTURA',fechaEmisionUtc:'2026-12-15T00:00:00.000Z',moneda:'HNL',esEditable:true,detalles:[{ordenCompraDetalleId:line.id,cantidadFacturada:4,precioUnitario:100,descuento:0,impuesto:0}]};
let stage='launch',controlled=false,readFailure=false,readonlyInvoice=false,planned=null;
const browser=await chromium.launch({headless:true});
try {
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(controlled&&u.origin===base){
   const reads={'/api/proveedores/activos':[provider],'/api/ordenes-compra':{items:[order],page:1,pageSize:100,totalCount:1,totalPages:1},['/api/ordenes-compra/'+order.id]:order,[endpoint+'/'+missing]:{...invoice,esEditable:!readonlyInvoice}};
   if(method==='GET'&&Object.hasOwn(reads,u.pathname)){
    const h=await r.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(u.pathname==='/api/ordenes-compra')assert(u.searchParams.get('proveedorId')===String(provider.id));
    if(readFailure&&u.pathname===endpoint+'/'+missing){readFailure=false;await route.fulfill({status:503,json:rejection});return;}
    await route.fulfill({status:200,json:envelope(reads[u.pathname])});return;
   }
   if(planned&&planned.method===method&&planned.path===u.pathname){
    const h=await r.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    const body=r.postDataJSON(),d=body.detalles?.[0];
    assert(body.proveedorId===provider.id&&body.ordenCompraId===order.id&&body.numeroFactura===invoice.numeroFactura&&body.moneda==='HNL'&&body.observaciones===planned.note);
    assert(body.detalles.length===1&&d.ordenCompraDetalleId===line.id&&d.cantidadFacturada===4&&d.precioUnitario===100);
    const message=planned.message;planned=null;evidence.simulatedSaves++;
    await route.fulfill({status:200,json:{...rejection,message}});return;
   }
  }
  if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/facturas-proveedor',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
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


 const host=page.locator('app-factura-proveedor-form'),form=host.locator('form');
 const save=host.getByRole('button',{name:'Guardar',exact:true}),note=host.locator('textarea[formcontrolname="observaciones"]');
 const orderField=host.locator('mat-select[formcontrolname="ordenCompraId"]');
 const number=host.locator('input[formcontrolname="numeroFactura"]');
 const nav=async path=>page.goto(base+path,{waitUntil:'domcontentloaded'});
 const at=async path=>page.waitForURL(u=>u.origin===base&&u.pathname===path);
 async function select(locator,text){
  await locator.locator('.mat-mdc-select-arrow-wrapper').click();
  await page.getByRole('option',{name:text,exact:true}).click();
 }
 async function layout(){
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   await expect(form).toBeVisible();
   await save.scrollIntoViewIfNeeded();
   await expect.poll(()=>save.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;})).toBe(true);
  }
  await page.setViewportSize({width:390,height:844});
 }
 async function rejectSave(method,target,where,observaciones){
  stage=method+'-fill-observation';await note.fill(observaciones);
  stage=method+'-wait-save-ready';
  await expect(save).toBeEnabled();
  const message=method==='POST'?'QA51 rechazo de alta':'QA51 rechazo de edicion';
  planned={method,path:target,note:observaciones,message};
  stage=method+'-request-and-rejection';
  const [r]=await Promise.all([page.waitForResponse(r=>isApi(r,target,method)),save.click()]);
  assert((await r.json()).success===false);
  stage=method+'-reject-alert';
  const alert=host.getByTestId('factura-proveedor-error-guardado');
  await expect(alert).toHaveCount(1);
  await expect(alert).toHaveAttribute('role','alert');
  await expect(alert).toBeVisible();
  await expect(alert).toHaveText(message);
  stage=method+'-retain-route-and-draft';
  await at(where);await expect(note).toHaveValue(observaciones);await expect(save).toBeEnabled();
 }
 stage='real-reads';
 const available=await apiRead('/api/proveedores/activos');assert(Array.isArray(available));
 await nav(createPath);await expect(host.getByRole('heading',{name:'Nueva factura de proveedor',exact:true})).toBeVisible();await expect(form).toBeVisible();
 await apiRead(endpoint+'/'+missing,404);
 await nav(editPath);await at(path);await expect(host).toHaveCount(0);
 mark('REAL_READS_AND_MISSING_EDIT');
 stage='create-route';controlled=true;await nav(createPath);
 await expect(host.getByRole('heading',{name:'Nueva factura de proveedor',exact:true})).toBeVisible();
 stage='create-select-provider';
 await select(host.locator('mat-select[formcontrolname="proveedorId"]'),provider.nombre);
 stage='create-select-order';
 await select(orderField,order.numeroOrden);
 stage='create-line-hydration';
 await expect(host.locator('input[formcontrolname="cantidadFacturada"]')).toHaveValue('4');
 await number.fill(invoice.numeroFactura);
 stage='create-responsive';await layout();
 stage='create-save';await rejectSave('POST',endpoint,createPath,'QA51 alta conserva texto');mark('CONTROLLED_CREATE');
 stage='controlled-edit';readFailure=true;await nav(editPath);
 await expect(host.getByRole('alert')).toContainText('No fue posible cargar la factura');
 await expect(save).toBeDisabled();
 await host.getByRole('button',{name:'Reintentar',exact:true}).click();
 await expect(number).toHaveValue(invoice.numeroFactura);await expect(host.locator('input[formcontrolname="cantidadFacturada"]')).toHaveValue('4');
 await layout();await rejectSave('PUT',endpoint+'/'+missing,editPath,'QA51 edicion conserva texto');mark('CONTROLLED_EDIT_RECOVERY');
 stage='non-draft';readonlyInvoice=true;await nav(editPath);await at(path+'/'+missing);await expect(host).toHaveCount(0);mark('NON_DRAFT_DENIED');
 stage='logout';controlled=false;await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
 assert(evidence.unexpectedWrites===0&&evidence.simulatedSaves===2&&evidence.authenticReads===2);
 evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote51-facturas-live\.mjs:(\d+):\d+/);
 evidence.failureLine=frame?Number(frame[1]):null;
 evidence.failureClass=['AssertionError','TimeoutError','TypeError','Error'].includes(error?.name)?error.name:'Other';
 console.error('QA51_FAILURE_STAGE='+stage+' class='+evidence.failureClass+' line='+(evidence.failureLine??'unknown')+' reads='+evidence.authenticReads+' simulatedSaves='+evidence.simulatedSaves+' unexpectedWrites='+evidence.unexpectedWrites);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa51-evidence.json'),JSON.stringify(evidence)+'\n');}
