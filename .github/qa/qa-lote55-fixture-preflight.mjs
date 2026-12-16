import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/notas-credito-proveedor',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 55 preflight de datos');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa55-fixture-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA55_FIXTURE_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


const draft={id:missing,facturaProveedorId:2147483611,devolucionProveedorId:null,numeroNotaCredito:'QA55_FIXTURE-NC',
 fechaEmisionUtc:'2026-12-15T00:00:00.000Z',moneda:'HNL',motivo:'Ensayo QA55_FIXTURE',observaciones:'QA55_FIXTURE borrador',
 subtotalCredito:25,impuestoCredito:0,estado:1,proveedorId:2147483612,proveedorNombreSnapshot:'QA55_FIXTURE proveedor'};
let stage='launch',controlled=false,planned=null;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const createPath='/recepciones-compra/nueva';
 stage='anonymous';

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
 
 stage='platform-permissions';
 const p=await ctx.request.get(base+'/api/permisos/mis-permisos',{headers:{Authorization:headers.Authorization,'Cache-Control':'no-cache'},maxRedirects:0,timeout:30000});
 qa(p);const pp=await p.json();assert(pp.success===true&&Array.isArray(pp.data?.permisos));
 evidence.platformCreate=pp.data.permisos.includes('ConfiguracionPlataforma:Crear');
 evidence.platformAdmin=pp.data.esAdministrador===true;
 evidence.purchaseCreate=g.data.esAdministrador||g.data.permisos.includes('Compras:Crear');
 stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
 assert(evidence.unexpectedWrites===0);evidence.result='PASS';await ctx.close();
}catch(error){console.error('QA55_FIXTURE_PREFLIGHT_ERROR stage='+stage+' class='+error.name);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa55-fixture-evidence.json'),JSON.stringify(evidence)+'\n');}
