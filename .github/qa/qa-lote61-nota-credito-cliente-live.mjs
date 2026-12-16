import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/notas-credito-cliente',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 61 notas de crédito de cliente LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa61-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA61_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


let stage='launch';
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
 const path='/notas-credito-cliente',createPath=path+'/nueva';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'/'+missing,{maxRedirects:0}),401);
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
  assert(['Ver','Crear'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Ventas:'+a)));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};

  const read=async(path,status=200)=>{
    const r=await ctx.request.get(base+path,{headers,maxRedirects:0,timeout:40000});qa(r,status);
    evidence.authenticReads++;
    if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  };

  const missingB=missing-1, pathA=endpoint+'/'+missing, pathB=endpoint+'/'+missingB;
  stage='live-real-reads';
  await read(pathA,404);await read(pathB,404);mark('AUTHENTIC_READS');
  const home=page.locator('app-notas-credito-cliente-home'),form=page.locator('app-nota-credito-cliente-form'),detail=page.locator('app-nota-credito-cliente-detail');
  const geometry=async locator=>{
    for(const width of widths){await page.setViewportSize({width,height:900});await expect(locator).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);}
    await page.setViewportSize({width:1280,height:900});
  };
  stage='home';await page.goto(base+path);await geometry(home);
  const idInput=home.getByLabel('Identificador de la nota');const consult=home.getByRole('button',{name:'Consultar',exact:true});
  await idInput.fill('2147483648');await expect(consult).toBeDisabled();await idInput.fill(String(missing));
  await consult.click();await page.waitForURL(u=>u.pathname===path+'/'+missing);
  await expect(detail.getByRole('alert')).toHaveText('Nota de crédito no encontrada.');
  mark('HOME_VALIDATION_AND_REAL_ABSENCE');
  let attempts=0,phase='reject';
  const amount=3.125,facturaId=missing-5,ventaId=missing-6,motivo='QA61 sin escritura';
  const fake=(r,status,data)=>r.fulfill({status,json:data,headers:{'x-solqaryn-environment':'QA'}});
  await page.route(u=>u.origin===base&&u.pathname===endpoint,async r=>{
    if(r.request().method()!=='POST'){await r.fallback();return;}
    const req=r.request(),headers=await req.allHeaders();
    assert(headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===tenant);
    assert.deepEqual(req.postDataJSON(),{facturaId,montoCredito:amount,motivo,observaciones:null});
    attempts++;evidence.simulatedSaves++;
    if(phase==='reject'){await fake(r,400,{title:'Rechazo sintético'});return;}
    await r.abort('failed');
  });
  stage='form';await page.goto(base+createPath);await geometry(form);
  await form.getByLabel('Factura',{exact:true}).fill(String(facturaId));
  await form.getByLabel('Monto de crédito',{exact:true}).fill(String(amount));
  await form.getByLabel('Motivo',{exact:true}).fill(motivo);
  const save=form.getByRole('button',{name:'Crear nota',exact:true});
  await save.click();await expect(form.getByRole('alert')).toHaveText('No fue posible crear la nota de crédito. Revisa la factura y los datos ingresados.');
  await expect(save).toBeEnabled();assert.equal(attempts,1);
  phase='lost';await save.click();
  await expect(form.getByRole('alert')).toHaveText('No se pudo confirmar si la nota fue creada. Verifica el resultado antes de volver a enviarla.');
  await expect(save).toBeDisabled();await expect(form.getByLabel('Motivo',{exact:true})).toHaveValue(motivo);
  await expect(form.getByLabel('Motivo',{exact:true})).toBeDisabled();assert.equal(attempts,2);
  await expect(page).toHaveURL(base+createPath);mark('CREATE_REJECT_AND_LOST_RESPONSE');
  const draft=(id,label)=>({id,facturaId,ventaId,moneda:'HNL',montoCredito:amount,motivo:label,fechaCreacion:'2026-12-16T00:00:00Z',fechaActualizacion:'2026-12-16T00:00:00Z'});
  let held=false,done=false,release,readsB=0;
  const wait=new Promise(r=>{release=r;});
  const mockPaths=u=>u.origin===base&&[pathA,pathB].includes(u.pathname);
  await page.route(mockPaths,async r=>{
    const u=new URL(r.request().url());
    if(r.request().method()!=='GET'){await r.fallback();return;}
    if(u.pathname===pathA){
      held=true;await wait;
      try{await fake(r,200,{success:true,data:draft(missing,'QA61 nota anterior')});}catch{}finally{done=true;}
      return;
    }
    readsB++;
    if(readsB===1){await fake(r,503,{title:'Temporal'});return;}
    await fake(r,200,{success:true,data:draft(missingB,'QA61 nota actual')});
  });
  stage='detail-navigation';await page.goto(base+path+'/'+missing);
  await expect.poll(()=>held).toBe(true);await expect(detail.getByRole('status')).toHaveText('Cargando nota…');
  await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},path+'/'+missingB);
  await expect(detail.getByRole('alert')).toContainText('No fue posible cargar la nota de crédito.');
  await detail.getByRole('button',{name:'Reintentar consulta',exact:true}).click();
  await expect(detail.getByRole('article')).toContainText('QA61 nota actual');
  release();await expect.poll(()=>done).toBe(true);
  await expect(detail.getByRole('article')).toContainText('QA61 nota actual');
  await expect(detail.getByText('QA61 nota anterior',{exact:true})).toHaveCount(0);
  assert.equal(readsB,2);await geometry(detail);mark('DETAIL_NAVIGATION_AND_RECOVERY');
  await page.unroute(mockPaths);await read(pathA,404);await read(pathB,404);
  assert(evidence.simulatedSaves===2&&evidence.authenticReads===4&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote61-nota-credito-cliente-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA61_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa61-evidence.json'),JSON.stringify(evidence)+'\n');}
