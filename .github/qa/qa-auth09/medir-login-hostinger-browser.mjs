import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
const origin='https://admin.solqarynqa.cloud';
const backend='d85feca9dcdcea63c2214e99b86118c0c201bb06',frontend='6761f805f11c4fb95fa6a9c0be5e504d8544335a';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const report={budget:{p95Ms:2500,journeyMaxMs:5000},sample:3,scope:'synthetic_company',readiness:null,preflight:null,samples:[],result:'NOT_RUN'};
function finish(reason){report.result=reason;writeFileSync(join(process.env.RUNNER_TEMP,'qa-auth09-browser.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('QA_AUTH09_BROWSER='+JSON.stringify(report));process.exitCode=reason==='PASS_COMPANY_SCOPE_ONLY'?0:1;}
function binding(r){const h=r.headers();return h['x-solqaryn-qa-origin-revision']===backend&&h['x-solqaryn-qa-frontend-revision']===frontend;}
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa')throw Error('QA scope required');
const user=process.env.QA_LIVE_USERNAME||'',password=process.env.QA_LIVE_PASSWORD||'',company=process.env.QA_LIVE_EXPECTED_COMPANY||'';
if(!user.startsWith('qa_auth09_')||!password||!company.startsWith('QA CERT ')){finish('DESIGNATED_IDENTITY_REQUIRED');process.exit()}
const browser=await chromium.launch({headless:true,timeout:30000});
const pathIs=(r,path)=>{const u=new URL(r.url());return u.origin===origin&&u.pathname===path};
const response=(p,predicate)=>p.waitForResponse(predicate,{timeout:20000}).catch(()=>null);
async function prepare(){
 const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
 const page=await ctx.newPage();
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url()),m=req.method();return ['GET','HEAD','OPTIONS'].includes(m)||(u.origin===origin&&m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))?r.continue():r.abort();});
 const nav=await page.goto(origin+'/login',{waitUntil:'domcontentloaded',timeout:30000});
 if(!nav||nav.status()!==200||!String(nav.headers()['x-robots-tag']??'').includes('noindex')||new URL(page.url()).origin!==origin||new URL(page.url()).pathname!=='/login'){await ctx.close();return {status:nav?.status()??0,ok:false,stage:'document_contract'};}
 const form=page.locator('app-login form[aria-labelledby="login-title"]');
 try{await form.waitFor({state:'visible',timeout:20000});await form.locator('input[autocomplete="username"]').fill(user);await form.locator('input[autocomplete="current-password"]').fill(password);const submit=form.locator('button[type="submit"]');if(!(await submit.isEnabled()))throw Error('form');return {ok:true,ctx,page,submit};}
 catch{await ctx.close();return {status:nav.status(),ok:false,stage:'form_not_ready'};}
}
async function journey(prepared,expectedTenant=null,verifyProfile=false){
 const {page,submit,ctx}=prepared;
 const result={loginStatus:null,loginMs:null,contextStatus:null,contextMs:null,verified:false,identityVerified:false,profileVerified:null};
 try{
  const loginPromise=response(page,r=>pathIs(r,'/api/auth/login')&&r.request().method()==='POST');
  const ctxPromise=response(page,r=>new URL(r.url()).origin===origin&&/^\/api\/tenant-context\/\d+$/.test(new URL(r.url()).pathname)&&r.request().method()==='GET');
  const identPromise=response(page,r=>new URL(r.url()).origin===origin&&/^\/api\/tenant-context\/\d+\/identidad$/.test(new URL(r.url()).pathname)&&r.request().method()==='GET');
  const start=performance.now();await submit.click();const login=await loginPromise;result.loginMs=Math.round(performance.now()-start);result.loginStatus=login?.status()??0;
  if(!login||result.loginStatus!==200)return result;
  if((await login.request().allHeaders()).origin!==origin)return result;
  const data=await login.json();let tenant=data?.data?.empresaEntradaId;
  if(data?.success!==true||!Number.isSafeInteger(tenant)||tenant<=0||data.data.sesionPlataforma===true||data.data.nombreUsuario?.toLocaleLowerCase()!==user.toLocaleLowerCase()||(expectedTenant!==null&&expectedTenant!==tenant))return result;
  const loginContext=await ctxPromise;result.contextMs=Math.round(performance.now()-start)-result.loginMs;result.contextStatus=loginContext?.status()??0;
  if(!loginContext||result.contextStatus!==200||!pathIs(loginContext,'/api/tenant-context/'+tenant))return result;
  const context=await loginContext.json();
  if(context?.success!==true||context.data?.empresaId!==tenant||!(context.data?.rolId>0))return result;
  result.verified=true;result.tenantId=tenant;
  if(verifyProfile){
   const ident=await identPromise;
   if(ident?.status()===200&&pathIs(ident,'/api/tenant-context/'+tenant+'/identidad')){const j=await ident.json();result.identityVerified=j?.success===true&&j.data?.empresaId===tenant&&j.data?.nombre===company;}
   if(result.identityVerified){
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login',{timeout:20000});
    const p=response(page,r=>pathIs(r,'/api/perfil')&&r.request().method()==='GET');
    await page.goto(origin+'/perfil',{waitUntil:'domcontentloaded',timeout:20000});
    const profile=await p;result.profileVerified=profile?.status()===200;
    if(result.profileVerified){const body=await profile.json();result.profileVerified=body?.success===true&&body.data?.id===context.data?.usuarioId;}
   }
  }
  return result;
 }catch{result.verified=false;return result;}finally{await ctx.close();}
}
try{
 const readinessContext=await browser.newContext({serviceWorkers:'block'});const readyPage=await readinessContext.newPage();
 const rr=await readyPage.goto(origin+'/api/health/ready',{waitUntil:'domcontentloaded',timeout:30000});
 const readyBody=rr?.status()===200?await rr.json().catch(()=>null):null;report.readiness={status:rr?.status()??0,exact:!!rr&&binding(rr)&&readyBody?.status==='ready'&&readyBody?.database==='connected'};await readinessContext.close();
 if(report.readiness.status!==200||!report.readiness.exact){finish('PREAUTH_READINESS_DENIED');}
 else{
  const p=await prepare();
  if(!p.ok){report.preflight={documentStatus:p.status,stage:p.stage};finish('LOGIN_DOCUMENT_DENIED');}
  else{
   const pre=await journey(p,null,true);const tenant=pre.tenantId;delete pre.tenantId;report.preflight=pre;
   if(!pre.verified||!pre.identityVerified){finish('SYNTHETIC_IDENTITY_NOT_CONFIRMED');}
   else{
    const prepared=await Promise.all([prepare(),prepare(),prepare()]);
    if(prepared.some(x=>!x.ok)){await Promise.all(prepared.filter(x=>x.ok).map(x=>x.ctx.close()));report.documents=prepared.map(x=>({ok:x.ok,status:x.status??200,stage:x.stage??'ready'}));finish('LOGIN_DOCUMENT_DENIED');}
    else{
     report.samples=(await Promise.all(prepared.map(p=>journey(p,tenant)))).map(({tenantId,...rest})=>rest);
     const valid=report.samples.every(s=>s.verified&&s.loginMs!==null&&s.contextMs!==null);
     if(valid){report.p95Ms=Math.max(...report.samples.map(s=>s.loginMs));report.journeyMaxMs=Math.max(...report.samples.map(s=>s.loginMs+s.contextMs));}
     const afterCtx=await browser.newContext({serviceWorkers:'block'});const afterPage=await afterCtx.newPage();const after=await afterPage.goto(origin+'/api/health/ready',{waitUntil:'domcontentloaded',timeout:30000});const afterBody=after?.status()===200?await after.json().catch(()=>null):null;report.postBinding={status:after?.status()??0,exact:!!after&&binding(after)&&afterBody?.status==='ready'&&afterBody?.database==='connected'};await afterCtx.close();
     finish(valid&&report.p95Ms<=2500&&report.journeyMaxMs<=5000&&pre.profileVerified&&report.postBinding.exact&&report.postBinding.status===200?'PASS_COMPANY_SCOPE_ONLY':'BUDGET_OR_CONTRACT_FAILED');
    }
   }
  }
 }
}catch{finish('BROWSER_OR_CONTRACT_FAILED');}finally{await browser.close();}
