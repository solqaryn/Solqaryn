import { auditQaUi02 } from '../../frontend/e2e/qa-ui02-audit.ts';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Accesibilidad por lectura en QA');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={cases:[],head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QAUI02_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>{const marker=r.headers()['x-solqaryn-environment']==='QA';if(r.status()!==status||!marker)console.error('QAUI02_HTTP_DIAG stage='+stage+' http='+r.status()+' expected='+status+' qaMarker='+marker);assert(r.status()===status&&marker);};
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


const stage='public-readonly';
const allowed=new Set(['/api/tienda/bootstrap','/api/empresa-configuracion/publica','/api/tema-visual','/api/whatsapp/publico']);
const browser=await chromium.launch({headless:true});
try {
  for(const width of [390,1280]){
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
    try{
      await ctx.route('**/*',async route=>{
        const request=route.request(),u=new URL(request.url()),method=request.method();
        if(!['GET','HEAD','OPTIONS'].includes(method)){evidence.unexpectedWrites++;return route.abort();}
        if(u.origin===base&&(!u.pathname.startsWith('/api/')||allowed.has(u.pathname)))return route.continue();
        return route.abort();
      });
      const page=await ctx.newPage();page.setDefaultTimeout(30000);
      for(const route of ['/','/tienda/cuenta']){
        const item={route,width,fixture:'QA_PUBLICO_SOLO_LECTURA',states:[]};evidence.cases.push(item);
        let phase='navigation';
        try{
          if(route==='/'){
            const doc=await page.goto(base+'/',{waitUntil:'domcontentloaded'});assert(doc?.ok());
            await page.waitForURL(loginUrl);
            await expect(page.locator('app-login form[aria-labelledby="login-title"] input[autocomplete="username"]')).toBeVisible();
            phase='audit-alias';item.measurement=await auditQaUi02(page);item.states.push('ALIAS_LOGIN');
          }else{
            const [bootstrap,doc]=await Promise.all([
              page.waitForResponse(r=>isApi(r,'/api/tienda/bootstrap'),{timeout:60000}),
              page.goto(base+route,{waitUntil:'domcontentloaded',timeout:60000})
            ]);
            qa(bootstrap);assert(doc?.ok());assert(!(await bootstrap.request().allHeaders()).authorization);
            await page.waitForURL(u=>u.origin===base&&u.pathname===route);
            const host=page.locator('app-storefront-cuenta'),panel=host.getByRole('region',{name:'Acceso de cliente',exact:true});
            await expect(host.getByRole('heading',{level:1,name:'Compra como invitado o guarda tus preferencias',exact:true})).toBeVisible();
            phase='audit-login';
            await expect(panel.getByRole('heading',{name:'Bienvenido de nuevo',exact:true})).toBeVisible();
            await expect(panel.getByRole('textbox',{name:'Correo',exact:true})).toBeVisible();
            const loginAudit=await auditQaUi02(page);item.states.push('INGRESO');
            phase='audit-register';
            await panel.getByRole('tab',{name:'Crear cuenta',exact:true}).click();
            await expect(panel.getByRole('heading',{name:'Crear cuenta de cliente',exact:true})).toBeVisible();
            await expect(panel.getByRole('textbox',{name:'Nombre',exact:true})).toBeVisible();
            await expect(panel.locator('button[type="submit"]')).toBeDisabled();
            const registerAudit=await auditQaUi02(page);item.states.push('REGISTRO');
            item.measurement={...loginAudit,findings:[...loginAudit.findings,...registerAudit.findings]};
          }
        }catch(error){item.failure=error.name;item.phase=phase;}
      }
    }finally{await ctx.close();}
  }
  const measured=evidence.cases.filter(c=>c.measurement).length, findings=evidence.cases.filter(c=>c.measurement?.findings.length).length;
  console.log('QAUI02_READONLY_SWEEP expected=4 measured='+measured+' affected='+findings+' writes='+evidence.unexpectedWrites);
  for(const c of evidence.cases)console.log('QAUI02_READONLY_ROUTE '+JSON.stringify({route:c.route,width:c.width,states:c.states,findings:c.measurement?.findings??null,failure:c.failure??null,phase:c.phase??null,fixture:c.fixture}));
  assert(evidence.cases.length===4&&evidence.unexpectedWrites===0);
  mark('QA_ANONIMO_SOLO_LECTURA');
  evidence.result=measured===4&&findings===0?'PASS':'FINDINGS';
}catch(error){evidence.failureStage=stage;console.error('QAUI02_FAILURE_STAGE='+stage+' class='+error.name);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
