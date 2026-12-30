'use strict';
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {mkdirSync,writeFileSync}=require('node:fs');
const {chromium}=createRequire(resolve('frontend/package.json'))('playwright');
const admin='https://solqarynqa-nu.vercel.app',api='https://solqaryn.onrender.com',publica='https://solqarynqapublica.vercel.app';
const frontend='c536eb6903fda8aa42cde3246768358d97d71550',backend='63003d3426dc0f894c005c1eca7f01899cd6102d';
const out=resolve(process.env.RUNNER_TEMP,'aud04-close');mkdirSync(out,{recursive:true});
const ev={frontend,backend,ready:false,database:false,anonymousDenied:false,publicDenied:false,publicNoindex:false,publicNoScope:false,loginVisible:false,authAttempt:false,businessOperations:0};
(async()=>{
 let browser;
 try{
  assert.equal(process.env.CI,'true');assert.equal(process.env.GITHUB_REPOSITORY,'solqaryn/Solqaryn');assert.equal(process.env.GITHUB_REF,'refs/heads/qa');
  const r=await fetch(api+'/health/ready',{cache:'no-store',signal:AbortSignal.timeout(85000)});assert.equal(r.status,200);const j=await r.json();assert.equal(j.status,'ready');assert.equal(j.database,'connected');ev.database=true;
  const a=await fetch(admin+'/api/health',{cache:'no-store',signal:AbortSignal.timeout(85000)});assert.equal(a.status,200);assert.equal(a.headers.get('x-solqaryn-environment'),'QA');assert.equal(a.headers.get('x-solqaryn-backend-commit'),backend);assert.equal(a.headers.get('x-solqaryn-frontend-commit'),frontend);ev.ready=true;
  const p=await fetch(publica+'/activos-fijos',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});assert.equal(p.status,404);ev.publicDenied=true;
  // La dirección institucional del portal público QA, no el alias técnico de Vercel.
  const canon='https://solqarynqa.cloud';
  const robots=await fetch(publica+'/robots.txt',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
  ev.robotsAlias={status:robots.status,header:robots.headers.get('x-robots-tag'),text: /User-agent:/i.test(await robots.text())};
  const root=await fetch(canon+'/',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});
  const rootBody=await root.text();
  const header=root.headers.get('x-robots-tag')||'';
  const meta=/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(rootBody)||/<meta\b[^>]*content=["'][^"']*noindex[^"']*["'][^>]*name=["']robots["']/i.test(rootBody);
  ev.publicCanonical={status:root.status,noindexHeader:/noindex/i.test(header),noindexMeta:meta};
  console.log('AUD04_PUBLIC_CANONICAL',JSON.stringify(ev.publicCanonical),'ROBOTS_ALIAS',JSON.stringify(ev.robotsAlias));
  assert.equal(root.status,200);assert.ok(ev.publicCanonical.noindexHeader||ev.publicCanonical.noindexMeta);ev.publicNoindex=true;
  const noScope=await fetch(canon+'/servicio-publico/cuenta?ruta=%2Faud04-no-publicada%2Fcuenta',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
  ev.publicNoScopeStatus=noScope.status;assert.ok([403,404].includes(noScope.status));ev.publicNoScope=true;
  const deny=await fetch(admin+'/api/empresa-configuracion/plataforma/capacidades',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)});assert.ok([401,403].includes(deny.status));ev.anonymousDenied=true;
  browser=await chromium.launch({headless:true,...(process.env.QA_AUD04_CHROME?{executablePath:process.env.QA_AUD04_CHROME}:{})});
  const context=await browser.newContext({viewport:{width:1280,height:900},baseURL:admin,serviceWorkers:'block',acceptDownloads:false});
  await context.route('**/*',async route=>{
    const q=route.request(),u=new URL(q.url()),m=q.method();
    if(u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&q.resourceType()==='stylesheet'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons']))return route.continue();
    if(u.origin==='https://fonts.gstatic.com'&&q.resourceType()==='font'&&u.pathname.startsWith('/s/'))return route.continue();
    if(u.origin!==admin)return route.abort();
    if(!['GET','HEAD','OPTIONS'].includes(m))return route.abort();
    if(u.pathname.startsWith('/api/')&&!['/api/health','/api/empresa-configuracion/publica','/api/tema-visual','/api/configuracion-publica','/api/identidad-publica'].includes(u.pathname))return route.abort();
    return route.continue();
  });
  const page=await context.newPage();await page.goto('/plataforma/configuracion',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForURL(u=>u.origin===admin&&u.pathname==='/login',{timeout:60000});
  await page.locator('input[formcontrolname="nombreUsuario"]').waitFor({timeout:60000});
  await page.screenshot({path:resolve(out,'login-protegido.png')});ev.loginVisible=true;
  console.log('QA_AUD04_LIVE_FRONTEND_READY=PASS; ANONYMOUS_DENIAL=PASS; NO_AUTH_ATTEMPT=PASS');
 }finally{if(browser)await browser.close();writeFileSync(resolve(out,'live-readonly.json'),JSON.stringify(ev,null,2)+'\n');}
})().catch(e=>{console.error('AUD04_LIVE_PREFLIGHT_FAIL',e?.name??'Error');process.exitCode=1;});
