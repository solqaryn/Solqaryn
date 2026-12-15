import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const base='https://solqarynqa-nu.vercel.app', env=process.env;
const need=ok=>{if(!ok)throw Error('QA root assertion');};
need(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 46 raiz LIVE');
need(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||'')&&Number(env.QA_LIVE_TENANT)<=2147483647);
const tenant=env.QA_LIVE_TENANT;
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa46-pair.json'),'utf8'));
need(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],widths:0,writes:0,result:'FAIL'};
const mark=key=>{evidence.checks.push(key);console.log('QA_LOTE46_'+key+'=PASS');};
const memberPath='/api/tenant-context/'+tenant, grantsPath='/api/permisos/mis-permisos/empresa/'+tenant;
const loginPath=u=>u.origin===base&&u.pathname==='/login';
const api=(r,path,method='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===path&&r.request().method()===method;};
const qa200=r=>need(r.status()===200&&r.headers()['x-solqaryn-environment']==='QA');
let stage='browser',abortMember=false,aborted=0,grantReads=0,loginPosts=0;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),m=r.method();
   if(u.origin===base&&m==='GET'&&u.pathname===memberPath&&abortMember){abortMember=false;aborted++;await route.abort('failed');return;}
   if(u.origin===base&&m==='GET'&&u.pathname===grantsPath)grantReads++;
   if(['GET','HEAD','OPTIONS'].includes(m)){await route.continue();return;}
   if(m==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)){
     if(u.pathname==='/api/auth/login')loginPosts++;
     await route.continue();return;
   }
   evidence.writes++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(45000);
 const form=page.locator('app-login form[aria-labelledby="login-title"]');
 const input=page.locator('#empresa-id'),enter=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
 async function verified(action){
   const [member,grants]=await Promise.all([page.waitForResponse(r=>api(r,memberPath),{timeout:90000}),page.waitForResponse(r=>api(r,grantsPath),{timeout:90000}),action()]);
   qa200(member);qa200(grants);
   const m=await member.json(),g=await grants.json(),mh=await member.request().allHeaders(),gh=await grants.request().allHeaders();
   need(m.success===true&&String(m.data?.empresaId)===tenant&&mh.authorization?.startsWith('Bearer '));
   need(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos)&&g.data.permisos.every(p=>typeof p==='string'&&/^[^:\s]+:[^:\s]+$/.test(p))&&gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
   await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login'&&u.pathname!=='/');
   await expect.poll(()=>page.evaluate(t=>localStorage.getItem('solqaryn_empresa_solicitada_id')===t,tenant)).toBe(true);
   return new URL(page.url()).pathname;
 }
 stage='root-anonymous';
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();
 await expect(page.locator('nav[aria-label="Navegación principal"]')).toHaveCount(0);need(loginPosts===0&&grantReads===0);mark('ANONYMOUS_REDIRECT');
 stage='responsive';
 for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
   await page.setViewportSize({width,height:900});await expect(form.locator('input[autocomplete="username"]')).toBeVisible();await expect(form.locator('button[type="submit"]')).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);evidence.widths++;
 }
 mark('RESPONSIVE');await page.setViewportSize({width:390,height:844});
 stage='root-login';
 await form.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);await form.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
 const [login]=await Promise.all([page.waitForResponse(r=>api(r,'/api/auth/login','POST')),form.locator('button[type="submit"]').click()]);qa200(login);
 const auth=await login.json();need(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
 await expect(input).toBeVisible();await input.fill(tenant);
 const initial=await verified(()=>enter.click());need(loginPosts===1);mark('ROOT_LOGIN');
 stage='root-revalidation-denied';
 const before=grantReads;abortMember=true;
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);
 await expect(page.locator('#tenant-error')).toBeVisible();await expect(input).toBeEnabled();
 need(aborted===1&&grantReads===before&&loginPosts===1);mark('REVALIDATION_FAIL_CLOSED');
 stage='root-recovery';
 await input.fill(tenant);need(await verified(()=>enter.click())===initial&&loginPosts===1);mark('REVALIDATION_RECOVERY');
 stage='root-reentry';
 need(await verified(()=>page.goto(base+'/',{waitUntil:'domcontentloaded'}))===initial&&loginPosts===1);mark('AUTHENTICATED_REDIRECT');
 stage='logout';
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginPath);await expect(form).toBeVisible();
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();
 need(await page.evaluate(()=>localStorage.getItem('solqaryn_token')===null&&localStorage.getItem('solqaryn_expira_en')===null));
 await expect(page.locator('nav[aria-label="Navegación principal"]')).toHaveCount(0);await ctx.close();mark('LOGOUT_ROOT');
 need(evidence.writes===0&&evidence.widths===16&&loginPosts===1);evidence.result='PASS';
}catch{console.error('QA_LOTE46_STAGE_FAIL='+stage);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa46-evidence.json'),JSON.stringify(evidence)+'\n');}
