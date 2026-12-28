'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const {performance}=require('node:perf_hooks');
const ADMIN='https://solqarynqa-nu.vercel.app';
const ROOT='https://solqarynqapublica.vercel.app';
const RENDER='https://solqaryn.onrender.com';
const release='624063b0df00a5fbf83eb71d299e4228e3bdca26';
const apiRelease='e64f7073f998acf30e5835622384b8b172b2631e';
const actor='qa.auth09.platform.20261228b', correo='qa.auth09.customer.20261228b@example.invalid';
const nombre='Cliente sintético QA AUTH09';
const slug='qa-auth09-sintetica-20261228b';
const rol='QA AUTH09 Config lectura 20261228B';
const result={release,apiRelease,loginLimitMs:2500,journeyLimitMs:5000,platform:null,customer:null,identity:null,preflight:false,postflight:false};
function need(ok,code){if(!ok)throw Error(code);}
function reportError(error){return String(error?.message??'').match(/^[A-Z0-9_]+$/)?.[0]??'BROWSER_OR_RUNTIME_CHECK_FAILED';}
const now=()=>performance.now();const ms=x=>Math.round(x);
function responseMatch(res,method,path){const u=new URL(res.url());return res.request().method()===method && u.pathname===path;}
function clientMatch(res,method,suffix){const u=new URL(res.url());return u.origin===ROOT&&res.request().method()===method&&u.pathname.startsWith('/servicio-publico/')&&u.pathname.endsWith(suffix);}
function mark(p){need(typeof p==='string'&&p.length>=24,'SECRET_INVALID');console.log('::add-mask::'+p);}
async function preflight(){
 const h=await fetch(ADMIN+'/api/health',{redirect:'manual',cache:'no-store'});
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===apiRelease&&h.headers.get('x-solqaryn-frontend-commit')===release,'REVISION_ADMIN_MISMATCH');
 const ready=await fetch(RENDER+'/health/ready',{redirect:'manual',cache:'no-store'});let j=await ready.json();need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
 const p=await fetch(ROOT+'/',{redirect:'manual',cache:'no-store'});need(p.status===200&&(p.headers.get('x-robots-tag')||'').includes('noindex'),'PUBLIC_ROOT_NOT_READY');
 const deny=await fetch(ROOT+'/api/health',{redirect:'manual'});need(deny.status===404,'PUBLIC_ADMIN_ISOLATION_FAILED');
}
async function renderBrand(page){
 await page.goto(ADMIN+'/login',{waitUntil:'domcontentloaded'});
 const img=page.locator('img.intro-logo, img.brand-logo').first();
 await img.waitFor({state:'attached',timeout:20000});
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('img.intro-logo,img.brand-logo')).some(i=>i.complete&&i.naturalWidth>0),{},{timeout:20000});
 const href=await page.locator('link[rel~="icon"]').first().getAttribute('href');
 need(href,'FAVICON_MISSING');
 const icon=await page.request.get(new URL(href,ADMIN).href,{failOnStatusCode:false});
 need(icon.ok()&&/image\//i.test(icon.headers()['content-type']||''),'FAVICON_INVALID');
 return {logo:true,favicon:true};
}
async function platformJourney(browser,password,checkExtra){
 const c=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:800}});
 try{
  const p=await c.newPage(); await p.goto('/login',{waitUntil:'domcontentloaded'});
  await p.locator('input[formcontrolname="nombreUsuario"]').fill(actor);
  await p.locator('input[formcontrolname="password"]').fill(password);
  const a=now(), wait=p.waitForResponse(r=>responseMatch(r,'POST','/api/auth/login'),{timeout:20000});
  await p.locator('form button[type="submit"]').click();const r=await wait;const loginMs=ms(now()-a);
  need(r.status()===200,'PLATFORM_LOGIN_HTTP');const data=(await r.json()).data;
  need(data?.nombreUsuario===actor&&data?.sesionPlataforma===true&&!data?.empresaEntradaId&&typeof data?.token==='string','PLATFORM_SCOPE_INVALID');
  await p.waitForURL(u=>u.origin===ADMIN&&u.pathname==='/plataforma',{timeout:20000});const journeyMs=ms(now()-a);
  const observations={loginMs,journeyMs,verified:true};
  if(checkExtra){
   const headers={Authorization:'Bearer '+data.token};
   const profile=await c.request.get(ADMIN+'/api/perfil',{headers,failOnStatusCode:false});
   need(profile.status()===200&&(await profile.json()).success===true,'PROFILE_DENIED');
   const cfg=await c.request.get(ADMIN+'/api/empresa-configuracion',{headers,failOnStatusCode:false});
   need(cfg.status()===200&&(await cfg.json()).success===true,'CONFIG_DENIED');
   const denied=await c.request.get(ADMIN+'/api/usuarios/plataforma',{headers,failOnStatusCode:false});
   need(denied.status()===403,'EXCESS_PLATFORM_PERMISSION');
   await p.goto('/dashboard',{waitUntil:'domcontentloaded'});
   await p.waitForURL(u=>u.origin===ADMIN&&u.pathname==='/plataforma',{timeout:20000});
   observations.profile=true;observations.config=true;observations.excessDenied=true;observations.tenantRedirect=true;
  }
  return observations;
 }finally{await c.close();}
}
async function openClient(browser){const c=await browser.newContext({baseURL:ROOT,viewport:{width:390,height:844}});const p=await c.newPage();await p.goto('/'+slug+'/cuenta',{waitUntil:'domcontentloaded'});return {c,p};}
async function register(browser,password){
 const {c,p}=await openClient(browser);try{
  await p.getByRole('tab',{name:'Crear cuenta',exact:true}).click();
  await p.locator('input[formcontrolname="nombre"]').fill(nombre);
  await p.locator('input[formcontrolname="correo"]').fill(correo);
  await p.locator('input[formcontrolname="clave"]').fill(password);
  const w=p.waitForResponse(r=>clientMatch(r,'POST','/registrar'),{timeout:20000});await p.locator('form button[type="submit"]').click();
  const r=await w;need(r.status()===200,'CUSTOMER_REGISTER_HTTP');const j=await r.json();
  need(j.success===true&&j.data?.perfil?.correo===correo,'CUSTOMER_REGISTER_SCOPE');
  await p.locator('.account-summary').waitFor({state:'visible',timeout:20000});await p.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
  await p.getByRole('tab',{name:'Iniciar sesión',exact:true}).waitFor({state:'visible',timeout:20000});
 }finally{await c.close();}
}
async function customerJourney(browser,password){
 const {c,p}=await openClient(browser);
 try{
  await p.locator('input[formcontrolname="correo"]').fill(correo);await p.locator('input[formcontrolname="clave"]').fill(password);
  const a=now(),w=p.waitForResponse(r=>clientMatch(r,'POST','/acceso'),{timeout:20000});await p.locator('form button[type="submit"]').click();
  const r=await w;const loginMs=ms(now()-a);need(r.status()===200,'CUSTOMER_LOGIN_HTTP');const j=await r.json();need(j.success===true&&j.data?.tipo==='cliente'&&j.data?.sesion?.perfil?.correo===correo,'CUSTOMER_SCOPE_INVALID');
  await p.locator('.account-summary').waitFor({state:'visible',timeout:20000});need(new URL(p.url()).origin===ROOT&&new URL(p.url()).pathname==='/'+slug+'/cuenta','CUSTOMER_ROUTE_INVALID');const journeyMs=ms(now()-a);
  await p.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await p.getByRole('tab',{name:'Iniciar sesión',exact:true}).waitFor({state:'visible',timeout:20000});
  return {loginMs,journeyMs,verified:true,logout:true};
 }finally{await c.close();}
}
async function measured(fn){
 const all=await Promise.allSettled([0,1,2].map(fn));
 let samples=all.map(x=>x.status==='fulfilled'?x.value:{verified:false,error:reportError(x.reason)});
 let ok=samples.every(x=>x.verified===true),p95=ok?Math.max(...samples.map(x=>x.loginMs)):null,max=ok?Math.max(...samples.map(x=>x.journeyMs)):null;
 return {samples,p95,max,passed:ok&&p95<=2500&&max<=5000};
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_AUTH09_EPHEMERAL||'{}');delete process.env.QA_AUTH09_EPHEMERAL;
 mark(s.platform);mark(s.customer);need(s.platform!==s.customer,'SECRET_REUSED');
 let browser;try{
  await preflight();result.preflight=true;browser=await chromium.launch({headless:true});
  let c=await browser.newContext({viewport:{width:1280,height:800}});try{result.identity=await renderBrand(await c.newPage());}catch(e){result.identity={error:reportError(e)};}finally{await c.close();}
  result.platform=await measured(i=>platformJourney(browser,s.platform,i===0));
  try{await register(browser,s.customer);result.customer=await measured(()=>customerJourney(browser,s.customer));}catch(e){result.customer={passed:false,error:reportError(e)};}
  await preflight();result.postflight=true;
 }catch(e){result.error=reportError(e);}finally{if(browser)await browser.close();delete s.platform;delete s.customer;writeFileSync(process.env.RUNNER_TEMP+'/qa-auth09-scopes.json',JSON.stringify(result,null,2));console.log('QA_AUTH09_SCOPES='+JSON.stringify(result));}
 if(!result.preflight||!result.postflight||!result.platform?.passed||!result.customer?.passed||!result.identity?.logo||!result.identity?.favicon)process.exitCode=1;
})();
