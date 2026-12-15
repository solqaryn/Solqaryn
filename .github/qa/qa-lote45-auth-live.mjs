import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const base='https://solqarynqa-nu.vercel.app';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const need=(ok)=>{if(!ok)throw Error('QA assertion');};
const env=process.env;
need(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 45 autenticacion LIVE');
need(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,14}$/.test(env.QA_LIVE_TENANT||''));
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa45-pair.json'),'utf8'));
need(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],widths:0,writes:0,result:'FAIL'};
const mark=(key)=>{evidence.checks.push(key);console.log('QA_LOTE45_'+key+'=PASS');};
const apiMatch=(r,path,method)=>{const u=new URL(r.url());return u.origin===base&&u.pathname==='/api'+path&&r.request().method()===method;};
function headers(r,status){const h=r.headers();need(r.status()===status&&h['x-solqaryn-environment']==='QA');}
let stage='browser',abortLogin=false,aborted=0;
const browser=await chromium.launch({headless:true});
async function protect(ctx){
 await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),m=req.method();
   if(['GET','HEAD','OPTIONS'].includes(m)){await route.continue();return;}
   if(m==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)){
     if(abortLogin&&u.pathname==='/api/auth/login'){abortLogin=false;aborted++;await route.abort('failed');return;}
     await route.continue();return;
   }
   evidence.writes++;await route.abort();
 });
}
const loginPath=u=>u.origin===base&&u.pathname==='/login';
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await protect(ctx);
 const page=await ctx.newPage();page.setDefaultTimeout(45000);
 const form=page.locator('app-login form[aria-labelledby="login-title"]');
 const username=form.locator('input[autocomplete="username"]'),password=form.locator('input[autocomplete="current-password"]'),submit=form.locator('button[type="submit"]');
 stage='anonymous';
 await page.goto(base+'/perfil',{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();await expect(submit).toBeDisabled();
 mark('ANONYMOUS');
 stage='responsive';
 for(const width of widths){
   await page.setViewportSize({width,height:900});await expect(username).toBeVisible();await expect(password).toBeVisible();await expect(submit).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
   evidence.widths++;
 }
 await page.setViewportSize({width:390,height:844});
 await password.fill('synthetic-only');await page.getByRole('button',{name:'Mostrar contraseña',exact:true}).click();await expect(password).toHaveAttribute('type','text');
 await page.getByRole('button',{name:'Ocultar contraseña',exact:true}).click();await expect(password).toHaveAttribute('type','password');
 mark('RESPONSIVE');
 stage='invalid';
 await username.fill('QA45-'+randomUUID());await password.fill(randomUUID());
 const [denied]=await Promise.all([page.waitForResponse(r=>apiMatch(r,'/auth/login','POST')),submit.click()]);
 headers(denied,401);await expect(form.getByRole('alert')).toBeVisible();await expect(submit).toBeEnabled();
 need(await page.evaluate(()=>!localStorage.getItem('solqaryn_token')));mark('INVALID');
 stage='transport';
 await username.fill(env.QA_LIVE_USERNAME);await password.fill(env.QA_LIVE_PASSWORD);abortLogin=true;
 await submit.click();await expect(form.getByRole('alert')).toBeVisible();await expect(submit).toBeEnabled();
 need(aborted===1&&await page.evaluate(()=>!localStorage.getItem('solqaryn_token')));mark('TRANSPORT_RECOVERY');
 stage='valid';
 const [accepted]=await Promise.all([page.waitForResponse(r=>apiMatch(r,'/auth/login','POST')),submit.click()]);headers(accepted,200);
 const value=await accepted.json();need(value.success===true&&typeof value.data?.token==='string'&&value.data.token.trim()&&Date.parse(value.data.expiraEn)>Date.now()&&value.data.nombreUsuario?.toLowerCase()===env.QA_LIVE_USERNAME.trim().toLowerCase());
 const tenant=env.QA_LIVE_TENANT,tenantInput=page.locator('#empresa-id'),enter=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
 await expect(tenantInput).toBeVisible();await tenantInput.fill(tenant);await expect(enter).toBeEnabled();mark('VALID');
 stage='tenant';
 const [membership,grants]=await Promise.all([page.waitForResponse(r=>apiMatch(r,'/tenant-context/'+tenant,'GET'),{timeout:90000}),page.waitForResponse(r=>apiMatch(r,'/permisos/mis-permisos/empresa/'+tenant,'GET'),{timeout:90000}),enter.click()]);
 headers(membership,200);headers(grants,200);
 const member=await membership.json(),permissions=await grants.json(),mh=await membership.request().allHeaders(),gh=await grants.request().allHeaders();
 need(member.success===true&&String(member.data?.empresaId)===tenant&&mh.authorization?.startsWith('Bearer '));
 need(permissions.success===true&&typeof permissions.data?.esAdministrador==='boolean'&&Array.isArray(permissions.data?.permisos)&&permissions.data.permisos.every(p=>typeof p==='string'&&/^[^:\s]+:[^:\s]+$/.test(p))&&gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
 await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
 await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&localStorage.getItem('solqaryn_user')?.toLowerCase()===user.trim().toLowerCase(),{tenant,user:env.QA_LIVE_USERNAME})).toBe(true);
 mark('TENANT_PERMISSIONS');
 stage='expiry';
 // Duplicate only in memory; expiry is deliberately altered in a disposable browser.
 const expired=await browser.newContext({storageState:await ctx.storageState(),serviceWorkers:'block',acceptDownloads:false});
 try{
   await protect(expired);await expired.addInitScript(origin=>{if(location.origin===origin)localStorage.setItem('solqaryn_expira_en','2000-01-01T00:00:00.000Z');},base);
   const ep=await expired.newPage();await ep.goto(base+'/perfil',{waitUntil:'domcontentloaded'});await ep.waitForURL(loginPath);await expect(ep.locator('app-login form[aria-labelledby="login-title"]')).toBeVisible();
   await expect(ep.locator('nav[aria-label="Navegación principal"]')).toHaveCount(0);need(await ep.evaluate(()=>!localStorage.getItem('solqaryn_token')));
 }finally{await expired.close();}
 mark('CLIENT_EXPIRY');
 stage='logout';
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginPath);await expect(form).toBeVisible();
 need(await page.evaluate(()=>['solqaryn_token','solqaryn_user','solqaryn_expira_en','solqaryn_rol'].every(k=>localStorage.getItem(k)===null)));
 await page.goto(base+'/perfil',{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();await expect(page.locator('nav[aria-label="Navegación principal"]')).toHaveCount(0);
 await ctx.close();mark('LOGOUT');need(evidence.writes===0&&evidence.widths===16);evidence.result='PASS';
}catch{console.error('QA_LOTE45_STAGE_FAIL='+stage);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa45-evidence.json'),JSON.stringify(evidence)+'\n');}
