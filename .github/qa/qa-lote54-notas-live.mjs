import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/notas-credito-proveedor',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 54 notas proveedor LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa54-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA54_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


const draft={id:missing,facturaProveedorId:2147483611,devolucionProveedorId:null,numeroNotaCredito:'QA54-NC',
 fechaEmisionUtc:'2026-12-15T00:00:00.000Z',moneda:'HNL',motivo:'Ensayo QA54',observaciones:'QA54 borrador',
 subtotalCredito:25,impuestoCredito:0,estado:1,proveedorId:2147483612,proveedorNombreSnapshot:'QA54 proveedor'};
let stage='launch',controlled=false,planned=null;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(controlled&&u.origin===base){
   if((method==='GET'&&u.pathname===endpoint+'/'+missing)||(planned&&method===planned.method&&planned.path===u.pathname)){
    const h=await r.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(method==='GET'){await route.fulfill({status:200,json:{success:true,data:draft,message:'',errors:[]}});return;}
    const b=r.postDataJSON();assert(b.numeroNotaCredito===draft.numeroNotaCredito&&b.fechaEmisionUtc===draft.fechaEmisionUtc&&
      b.moneda===draft.moneda&&b.motivo===draft.motivo&&b.subtotalCredito===25&&b.impuestoCredito===0&&b.observaciones===planned.note);
    if(method==='POST'){assert(b.facturaProveedorId===draft.facturaProveedorId&&b.devolucionProveedorId===null);}
    else assert(b.facturaProveedorId===undefined&&b.devolucionProveedorId===undefined);
    planned=null;evidence.simulatedSaves++;
    await route.fulfill({status:200,json:{success:false,data:null,message:'QA54 rechazo controlado',errors:[]}});return;
   }
  }
  if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/notas-credito-proveedor',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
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


 const host=page.locator('app-nota-credito-proveedor-form'),form=host.locator('form'),save=host.getByRole('button',{name:'Guardar',exact:true});
 const alert=host.getByTestId('nota-proveedor-error-guardado');
 const control=n=>host.locator('[formcontrolname="'+n+'"]');
 const at=p=>page.waitForURL(u=>u.origin===base&&u.pathname===p),nav=p=>page.goto(base+p,{waitUntil:'domcontentloaded'});
 async function layout(){
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   await expect(host.locator('form')).toBeVisible();
   await save.scrollIntoViewIfNeeded();
   await expect.poll(()=>save.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;})).toBe(true);
  }
  await page.setViewportSize({width:390,height:844});
 }

 async function reject(method,target,where,text){
  await control('observaciones').fill(text);await expect(save).toBeEnabled();
  planned={method,path:target,note:text};
  const [r]=await Promise.all([page.waitForResponse(r=>isApi(r,target,method)),save.click()]);
  assert((await r.json()).success===false&&planned===null);
  await expect(alert).toHaveCount(1);await expect(alert).toHaveAttribute('role','alert');await expect(alert).toHaveText('El servidor rechazó el guardado de la nota.');
  await at(where);await expect(control('observaciones')).toHaveValue(text);await expect(save).toBeEnabled();
 }
 stage='authentic-reads';
 const list=await apiRead(endpoint+'?page=1&pageSize=10');assert(Array.isArray(list?.items));
 await apiRead(endpoint+'/'+missing,404);mark('AUTHENTIC_READS');
 controlled=true;
 stage='create-fill';await nav(createPath);
 await control('numeroNotaCredito').fill(draft.numeroNotaCredito);await control('facturaProveedorId').fill(String(draft.facturaProveedorId));
 await control('fechaEmisionUtc').fill(draft.fechaEmisionUtc.slice(0,10));await control('motivo').fill(draft.motivo);
 await control('subtotalCredito').fill('25');await control('impuestoCredito').fill('0');
 stage='create-layout';await layout();
 stage='create-rejection';await reject('POST',endpoint,createPath,'QA54 alta');mark('CONTROLLED_CREATE_REJECTION');
 stage='edit-read';await nav(editPath);await expect(control('numeroNotaCredito')).toHaveValue(draft.numeroNotaCredito);
 await expect(control('facturaProveedorId')).toHaveCount(0);await expect(control('devolucionProveedorId')).toHaveCount(0);
 stage='edit-layout';await layout();
 stage='edit-rejection';await reject('PUT',endpoint+'/'+missing,editPath,'QA54 edición');mark('CONTROLLED_EDIT_REJECTION');
 stage='logout';controlled=false;await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
 assert(evidence.unexpectedWrites===0&&evidence.simulatedSaves===2&&evidence.authenticReads===2);
 evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote54-notas-live\.mjs:(\d+):\d+/);
 evidence.failureLine=frame?Number(frame[1]):null;
 evidence.failureClass=['AssertionError','TimeoutError','TypeError','Error'].includes(error?.name)?error.name:'Other';
 console.error('QA54_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+evidence.failureClass+' reads='+evidence.authenticReads+' simulatedSaves='+evidence.simulatedSaves+' unexpectedWrites='+evidence.unexpectedWrites);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa54-evidence.json'),JSON.stringify(evidence)+'\n');}
