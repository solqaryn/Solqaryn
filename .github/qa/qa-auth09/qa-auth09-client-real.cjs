'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const {randomBytes}=require('node:crypto');
const {performance}=require('node:perf_hooks');
const ADMIN='https://solqarynqa-nu.vercel.app';
const ROOT='https://solqarynqapublica.vercel.app';
const RENDER='https://solqaryn.onrender.com';
const adminRelease='624063b0df00a5fbf83eb71d299e4228e3bdca26';
const publicRelease='03a1264991a04a7dd82d8c39b00ec8ec46487dff';
const apiRelease='e64f7073f998acf30e5835622384b8b172b2631e';
const correo='qa.auth09.customer.20261228d@example.invalid';
const nombre='Cliente sintético QA AUTH09 D';
const slug='qa-auth09-sintetica-20261228d';
const result={adminRelease,publicRelease,apiRelease,loginLimitMs:2500,journeyLimitMs:5000,performanceContext:'Render gratuito, observación no bloqueante autorizada; no constituye certificación VPS',registered:false,customer:null,preflight:false,postflight:false};
function need(ok,code){if(!ok)throw Error(code);}
function reportError(error){const m=String(error?.message??'');return m.match(/^[A-Z0-9_]+$/)?.[0]??(/strict mode violation/i.test(m)?'BROWSER_SELECTOR_NOT_UNIQUE':/timeout/i.test(m)?'BROWSER_TIMEOUT':/page.*closed/i.test(m)?'BROWSER_CLOSED':'BROWSER_OR_RUNTIME_CHECK_FAILED');}
const now=()=>performance.now();const ms=x=>Math.round(x);
function clientMatch(res,method,suffix){const u=new URL(res.url());return u.origin===ROOT&&res.request().method()===method&&u.pathname.startsWith('/servicio-publico/')&&u.pathname.endsWith(suffix);}
async function preflight(){
 const h=await fetch(ADMIN+'/api/health',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(60000)});
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===apiRelease&&h.headers.get('x-solqaryn-frontend-commit')===adminRelease,'REVISION_ADMIN_MISMATCH');
 const ready=await fetch(RENDER+'/health/ready',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(60000)});let j=await ready.json();need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
 const p=await fetch(ROOT+'/',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(60000)});need(p.status===200&&(p.headers.get('x-robots-tag')||'').includes('noindex'),'PUBLIC_ROOT_NOT_READY');
 const deny=await fetch(ROOT+'/api/health',{redirect:'manual'});need(deny.status===404,'PUBLIC_ADMIN_ISOLATION_FAILED');
 const resolved=await fetch(ROOT+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+slug+'/cuenta'),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(60000)});
 need(resolved.status===200,'PUBLICATION_HTTP_'+resolved.status);const raw=await resolved.json();const d=raw.data??raw;
 need(d.slug===slug&&d.basePath==='/'+slug&&d.principal===ROOT+'/'+slug,'PUBLICATION_PRINCIPAL_INVALID');
}
async function openClient(browser){const c=await browser.newContext({baseURL:ROOT,viewport:{width:390,height:844}});const p=await c.newPage();await p.goto('/'+slug+'/cuenta',{waitUntil:'domcontentloaded'});return {c,p};}
async function register(browser,password){
 const {c,p}=await openClient(browser);try{
  result.stage="REGISTER_FORM";await p.getByRole('tab',{name:'Crear cuenta',exact:true}).click();
  await p.locator('form.auth-form input[formcontrolname="nombre"]').fill(nombre);
  await p.locator('form.auth-form input[formcontrolname="correo"]').fill(correo);
  await p.locator('form.auth-form input[formcontrolname="clave"]').fill(password);
  const submit=p.locator('form.auth-form').getByRole('button',{name:'Crear cuenta',exact:true});
  need(await submit.count()===1,'REGISTER_SUBMIT_NOT_UNIQUE');
  need(await submit.isEnabled(),'REGISTER_FORM_INVALID');
  result.stage="REGISTER_HTTP";
  const [r]=await Promise.all([p.waitForResponse(r=>clientMatch(r,'POST','/registrar'),{timeout:60000}),submit.click({timeout:60000})]);need(r.status()===200,'CUSTOMER_REGISTER_HTTP_'+r.status());const j=await r.json();
  need(j.success===true&&j.data?.perfil?.correo===correo,'CUSTOMER_REGISTER_SCOPE');
  await p.locator('.account-summary').waitFor({state:'visible',timeout:60000});await p.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
  await p.getByRole('tab',{name:'Iniciar sesión',exact:true}).waitFor({state:'visible',timeout:60000});
 }finally{await c.close();}
}
async function customerJourney(browser,password){
 const {c,p}=await openClient(browser);
 try{
  await p.locator('form.auth-form input[formcontrolname="correo"]').fill(correo);await p.locator('form.auth-form input[formcontrolname="clave"]').fill(password);
  const submit=p.locator('form.auth-form').getByRole('button',{name:'Iniciar sesión',exact:true});
  need(await submit.count()===1,'LOGIN_SUBMIT_NOT_UNIQUE');need(await submit.isEnabled(),'LOGIN_FORM_INVALID');
  const a=now(),[r]=await Promise.all([p.waitForResponse(r=>clientMatch(r,'POST','/acceso'),{timeout:60000}),submit.click({timeout:60000})]);const loginMs=ms(now()-a);need(r.status()===200,'CUSTOMER_LOGIN_HTTP_'+r.status());const j=await r.json();need(j.success===true&&j.data?.tipo==='cliente'&&j.data?.sesion?.perfil?.correo===correo,'CUSTOMER_SCOPE_INVALID');
  await p.locator('.account-summary').waitFor({state:'visible',timeout:60000});need(new URL(p.url()).origin===ROOT&&new URL(p.url()).pathname==='/'+slug+'/cuenta','CUSTOMER_ROUTE_INVALID');const journeyMs=ms(now()-a);
  await p.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await p.getByRole('tab',{name:'Iniciar sesión',exact:true}).waitFor({state:'visible',timeout:60000});
  return {loginMs,journeyMs,verified:true,logout:true};
 }finally{await c.close();}
}

async function measured(fn){
 const all=await Promise.allSettled([0,1,2].map(fn));
 const samples=all.map(x=>x.status==='fulfilled'?x.value:{verified:false,error:reportError(x.reason)});
 const functionalPassed=samples.every(x=>x.verified===true&&x.logout===true),p95=functionalPassed?Math.max(...samples.map(x=>x.loginMs)):null,max=functionalPassed?Math.max(...samples.map(x=>x.journeyMs)):null;
 return {samples,p95,max,functionalPassed,performancePassed:functionalPassed&&p95<=2500&&max<=5000};
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 let password='Qa1!'+randomBytes(24).toString('hex'),browser;
 try{
  await preflight();result.preflight=true;
  browser=await chromium.launch({headless:true});
  await register(browser,password);result.registered=true;result.stage='CONCURRENT_LOGIN';
  result.customer=await measured(()=>customerJourney(browser,password));
  result.stage='POSTFLIGHT';await preflight();result.postflight=true;result.stage='COMPLETE';
 }catch(e){result.error=reportError(e);}finally{if(browser)await browser.close();password=null;writeFileSync(process.env.RUNNER_TEMP+'/qa-auth09-client.json',JSON.stringify(result,null,2));console.log('QA_AUTH09_CLIENT='+JSON.stringify(result));}
 if(!result.preflight||!result.postflight||!result.registered||!result.customer?.functionalPassed)process.exitCode=1;
})();
