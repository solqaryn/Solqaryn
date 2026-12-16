import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/compras',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 50 compras LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa50-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA50_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';
const envelope=data=>({success:true,data,message:'',errors:[]});
const rejection={success:false,data:null,message:'QA50 rechazo controlado',errors:[]};
const provider={id:2147483611,nombre:'QA50 Proveedor sintetico',activo:true};
const found={productoId:2147483612,productoVarianteId:2147483613,productoNombre:'QA50 Producto sintetico',esVarianteTecnica:true,sku:'QA50SKU',cantidadDisponible:20,costo:10,precio:15};
const product={id:found.productoId,nombre:found.productoNombre,activo:true,usaVariantes:true,variantes:[{id:found.productoVarianteId,productoId:found.productoId,sku:found.sku,activo:true,costo:10,cantidad:20}]};
const method={codigo:'QA50',nombre:'QA50 Metodo sintetico',activo:true,orden:1};
const draft={id:missing,estado:'Borrador',proveedorId:provider.id,proveedorNombre:provider.nombre,metodoPago:method.codigo,estadoPago:'Pendiente',detalles:[{productoId:found.productoId,productoVarianteId:found.productoVarianteId,cantidad:2,costoUnitario:10}]};
let stage='launch',simulation=false,editFail=false,nonDraft=false,expectedSave=null;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),m=r.method();
  if(simulation&&u.origin===base&&u.pathname.startsWith('/api/')){
   const h=await r.allHeaders();
   const reads={'/api/metodos-pago/activos':[method],'/api/proveedores/buscar':[provider],[endpoint+'/productos/buscar']:[found],['/api/productos/'+product.id]:product,[endpoint+'/'+missing]:{...draft,estado:nonDraft?'Confirmada':'Borrador'}};
   if(m==='GET'&&Object.hasOwn(reads,u.pathname)){
    assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(editFail&&u.pathname===endpoint+'/'+missing){ editFail=false;await route.fulfill({status:503,json:rejection});return; }
    await route.fulfill({status:200,json:envelope(reads[u.pathname])});return;
   }
   if(m==='POST'&&u.pathname===endpoint+'/calcular'){
    assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    const body=r.postDataJSON(),d=body.detalles?.[0];assert(body.proveedorId===provider.id&&body.detalles.length===1&&d.productoId===found.productoId&&d.productoVarianteId===found.productoVarianteId);
    const total=d.cantidad*d.precioUnitario;assert(Number.isFinite(total)&&total>0);
    await route.fulfill({status:200,json:envelope({subtotal:total,descuento:0,impuesto:0,total,impuestosAplicados:[]})});return;
   }
   if(expectedSave&&expectedSave.method===m&&expectedSave.path===u.pathname){
    assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    const body=r.postDataJSON(),d=body.detalles?.[0];
    assert(body.proveedorId===provider.id&&body.metodoPago===method.codigo&&body.detalles.length===1&&d.productoId===found.productoId&&d.productoVarianteId===found.productoVarianteId&&d.cantidad===expectedSave.qty&&d.costoUnitario===10);
    expectedSave=null;evidence.simulatedSaves++;await route.fulfill({status:200,json:rejection});return;
   }
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/compras',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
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

 const host=page.locator('app-compra-form'),form=host.locator('#compra-borrador-institucional');
 const save=host.getByRole('button',{name:'Guardar borrador',exact:true});
 const retry=host.getByRole('button',{name:'Reintentar carga del borrador',exact:true});
 const qty=form.locator('input[formcontrolname="cantidad"]');
 const nav=async p=>page.goto(base+p,{waitUntil:'domcontentloaded'});
 const at=p=>page.waitForURL(u=>u.origin===base&&u.pathname===p);
 async function layout(){
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   await expect(form).toBeVisible();
   await save.scrollIntoViewIfNeeded();
   await expect.poll(()=>save.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;})).toBe(true);
  }
  await page.setViewportSize({width:390,height:844});
 }
 async function rejectedSave(method,path,qtyValue){
  await expect(save).toBeEnabled();
  await save.click();
  const confirm=page.getByRole('dialog').getByRole('button',{name:'Guardar',exact:true});
  await expect(confirm).toBeVisible();
  expectedSave={method,path,qty:qtyValue};
  const [response]=await Promise.all([page.waitForResponse(r=>isApi(r,path,method)),confirm.click()]);
  assert((await response.json()).success===false);
  await expect(host.getByRole('alert')).toContainText(rejection.message);
  await expect(save).toBeEnabled();
 }
 stage='real-reads';
 const methods=await apiRead('/api/metodos-pago/activos');
 assert(Array.isArray(methods));
 await nav(createPath);await expect(host.getByRole('heading',{name:'Nueva compra',exact:true})).toBeVisible();await expect(save).toBeDisabled();
 await apiRead(endpoint+'/'+missing,404);await nav(editPath);await expect(retry).toBeVisible();await expect(form).toHaveCount(0);
 mark('REAL_READS_AND_MISSING_EDIT');
 stage='fixture-create';simulation=true;await nav(createPath);
 const inputs=form.locator('input[placeholder="Escribe al menos 2 caracteres..."]');
 await expect(inputs).toHaveCount(2);
 await inputs.nth(0).fill('QA50');await page.getByRole('option',{name:/QA50 Proveedor sintetico/}).click();
 await inputs.nth(1).fill('QA50');await page.getByRole('option',{name:/QA50 Producto sintetico/}).click();
 await expect(qty).toHaveCount(1);await qty.fill('2');await expect(save).toBeEnabled();
 await expect(host.locator('.total')).toContainText(/20[.,]00/);
 await layout();await rejectedSave('POST',endpoint,2);await at(createPath);await expect(qty).toHaveValue('2');
 mark('CONTROLLED_CREATE');
 stage='fixture-edit';editFail=true;await nav(editPath);await expect(retry).toBeVisible();await expect(form).toHaveCount(0);
 await retry.click();await expect(qty).toHaveValue('2');await qty.fill('3');await expect(save).toBeEnabled();
 await expect(host.locator('.total')).toContainText(/30[.,]00/);
 await layout();await rejectedSave('PUT',endpoint+'/'+missing,3);await at(editPath);await expect(qty).toHaveValue('3');
 mark('CONTROLLED_EDIT_RECOVERY');
 stage='non-draft';nonDraft=true;await nav(editPath);await expect(host.getByRole('alert')).toContainText('Solo se pueden editar borradores.');await expect(form).toHaveCount(0);mark('NON_DRAFT_DENIED');
 stage='logout';simulation=false;await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
 assert(evidence.unexpectedWrites===0&&evidence.simulatedSaves===2&&evidence.authenticReads===2);
 evidence.result='PASS';await ctx.close();
}catch{evidence.failureStage=stage;console.error('QA50_FAILURE_STAGE='+stage);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa50-evidence.json'),JSON.stringify(evidence)+'\n');}
