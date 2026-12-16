import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/conciliacion/ordenes-compra';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 52 conciliacion ordenes LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa52-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA52_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';
let stage='launch',failPath=null,controlledPath=null,controlledData=null;
const browser=await chromium.launch({headless:true});
try {
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(method==='GET'&&u.origin===base&&u.pathname===failPath){
   failPath=null;
   await route.fulfill({status:503,json:{success:false,data:null,message:'QA52 fallo controlado',errors:[]}});
   return;
  }
  if(method==='GET'&&u.origin===base&&u.pathname===controlledPath){
   const h=await r.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
   await route.fulfill({status:200,json:{success:true,data:controlledData,message:'',errors:[]}});return;
  }
  if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/ordenes-compra';
 const matchUi=id=>path+'/'+id+'/three-way-match',matchApi=id=>endpoint+'/'+id+'/three-way-match';
 stage='anonymous';
 qa(await ctx.request.get(base+matchApi(1),{maxRedirects:0}),401);
 await page.goto(base+matchUi(1),{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');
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
  assert(g.data.esAdministrador||g.data.permisos.includes('Compras:Ver'));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};
 async function apiRead(p){
   const r=await ctx.request.get(base+p,{headers,maxRedirects:0,timeout:45000});qa(r);evidence.authenticReads++;
   const j=await r.json();assert(j.success===true);return j.data;
 }
 stage='fixtures';
 const list=await apiRead('/api/ordenes-compra?page=1&pageSize=10');
 assert(Array.isArray(list?.items));
 if(list.items.length===0)assert(list.totalCount===0);
 const existing=list.items.find(x=>Number.isInteger(x?.id)&&x.id>0&&x.id<=2147483647);
 assert(existing||list.items.length===0);
 const id=existing?.id??2147483647;
 const url=matchApi(id);
 let expected;
 if(existing){
   expected=await apiRead(url);
   evidence.populationMode='authentic';
 }else{
   const missing=await ctx.request.get(base+url,{headers,maxRedirects:0,timeout:45000});
   qa(missing,404);evidence.authenticReads++;
   expected={ordenCompraId:id,estado:2,discrepancias:[{ordenCompraDetalleId:27,tipo:1,esperadoOrdenado:4,valorRecepcion:0,valorFacturado:0,mensaje:'Diferencia de cantidad (fixture QA)'}]};
   controlledPath=url;controlledData=expected;
   evidence.populationMode='controlled';
 }
 assert(expected?.ordenCompraId===id&&[0,1,2].includes(expected.estado)&&Array.isArray(expected.discrepancias));
 const label=['Pendiente','Aprobado','Discrepancia'][expected.estado],host=page.locator('app-three-way-match');
 async function assertResult(response){
   if(existing){qa(response);evidence.authenticReads++;}
   else assert(response.status()===200);
   const h=await response.request().allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
   const r=await response.json();assert(r.success===true&&r.data?.ordenCompraId===id&&r.data.estado===expected.estado);
   await expect(host.getByText(label,{exact:true})).toBeVisible();
   await expect(host.getByText('Orden de Compra #'+id,{exact:true})).toBeVisible();
 }
 stage='order-ui';
 const [first]=await Promise.all([page.waitForResponse(r=>isApi(r,url)),page.goto(base+matchUi(id),{waitUntil:'domcontentloaded'})]);
 await assertResult(first);mark('ORDER_UI');
 stage='retry';failPath=url;
 const [fail]=await Promise.all([page.waitForResponse(r=>isApi(r,url)),page.reload({waitUntil:'domcontentloaded'})]);
 assert(fail.status()===503&&!failPath);
 await expect(host.getByRole('alert')).toHaveCount(1);await expect(host.getByRole('alert')).toHaveText('No fue posible cargar la conciliación.');
 const [recovered]=await Promise.all([page.waitForResponse(r=>isApi(r,url)),host.getByRole('button',{name:'Reintentar',exact:true}).click()]);
 await assertResult(recovered);await expect(host.getByRole('alert')).toHaveCount(0);mark('READ_RECOVERY');
 stage='responsive';
 for(const width of widths){
   await page.setViewportSize({width,height:900});
   await expect(host.getByRole('heading',{name:'Conciliación de orden de compra'})).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 }
 mark('RESPONSIVE_16');
 stage='invalid';
 let invalidReads=0;
 const guard=request=>{if(new URL(request.url()).pathname===matchApi('12abc'))invalidReads++;};
 page.on('request',guard);
 await page.goto(base+matchUi('12abc'),{waitUntil:'domcontentloaded'});
 await expect(host.getByRole('alert')).toHaveText('El identificador de la orden no es válido.');
 await expect(host.getByRole('button',{name:'Reintentar',exact:true})).toHaveCount(0);
 assert(invalidReads===0);page.off('request',guard);mark('INVALID_ID');
 stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
 assert(evidence.unexpectedWrites===0&&evidence.authenticReads===(evidence.populationMode==='authentic'?4:2));
 evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 evidence.failureClass=['AssertionError','TimeoutError','TypeError','Error'].includes(error?.name)?error.name:'Other';
 console.error('QA52_FAILURE_STAGE='+stage+' class='+evidence.failureClass+' reads='+evidence.authenticReads);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa52-evidence.json'),JSON.stringify(evidence)+'\n');}
