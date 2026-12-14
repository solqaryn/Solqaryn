import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { checkSurfaces } from './qa-ui01-lote30-surface-live.mjs';

const frontend = resolve('frontend');
const require = createRequire(resolve(frontend, 'package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const FRONT = 'https://solqarynqa-nu.vercel.app';
const BACKEND = 'https://solqaryn.onrender.com';
const surfaceMode = process.env.GITHUB_WORKFLOW === 'QA - Lote 30 superficies LIVE';
let whatsappReads = 0;
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_LOTE30_LIVE_NO_GO:' + label); }
function scope() {
  check(process.env.CI === 'true' && process.env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' &&
    process.env.GITHUB_REF === 'refs/heads/qa' && process.env.GITHUB_RUN_ATTEMPT === '1' &&
    process.env.GITHUB_EVENT_NAME === 'push' && (process.env.GITHUB_WORKFLOW === 'QA - Lote 30 configuracion LIVE' || surfaceMode), 'strict qa runner');
  check(process.env.QA_LIVE_USERNAME && process.env.QA_LIVE_PASSWORD &&
    /^[1-9]\d{0,14}$/.test(process.env.QA_LIVE_TENANT || ''), 'designated existing QA account');
}
function gitBlob(commit, input) {
  check(/^[a-f0-9]{40}$/.test(commit), 'git identity sha');
  return execFileSync('git', ['rev-parse', commit + ':' + input], { encoding: 'utf8' }).trim();
}
function header(resp, key) {
  const s = resp.headers()[key.toLowerCase()];
  check(typeof s === 'string' && s.length > 0 && !s.includes(','), 'missing/duplicated ' + key);
  return s;
}
async function identity(ctx) {
  const [direct, proxy] = await Promise.all([
    ctx.request.get(BACKEND + '/health', { headers: {'Cache-Control':'no-cache'}, timeout: 30000 }),
    ctx.request.get(FRONT + '/api/health', { headers: {'Cache-Control':'no-cache'}, timeout: 30000 })
  ]);
  check(direct.status() === 200 && proxy.status() === 200, 'qa backend/proxy readiness');
  const [a,b] = await Promise.all([direct.json(),proxy.json()]);
  check(a.status==='ok' && b.status==='ok' && a.service==='Solqaryn API' && b.service==='Solqaryn API',
    'health contract');
  const back = header(direct,'x-solqaryn-backend-commit');
  check(header(proxy,'x-solqaryn-backend-commit')===back, 'backend proxy equivalence');
  const front = header(proxy,'x-solqaryn-frontend-commit');
  check(header(proxy,'x-solqaryn-environment')==='QA','qa environment');
  const head=process.env.GITHUB_SHA;
  check(gitBlob(front,'frontend')===gitBlob(head,'frontend'), 'served frontend exact tree');
  check(gitBlob(back,'backend')===gitBlob(head,'backend'), 'served backend equals verified qa tree');
  return {back,front};
}

let stage='scope';
let businessWrites=0;
function apiMatch(url,path) {
  return url.origin===FRONT && url.pathname==='/api'+path;
}
function waitGet(page,path,params={},status=null,timeout=45000) {
  return page.waitForResponse(r=>{
    const url=new URL(r.url());
    return apiMatch(url,path) && r.request().method()==='GET' &&
      (status===null || r.status()===status) &&
      Object.entries(params).every(([key,value])=>url.searchParams.get(key)===value);
  },{timeout});
}
async function guard(ctx) {
  await ctx.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url()),method=r.method();
    if (surfaceMode && method === 'POST' && apiMatch(url,'/whatsapp/iniciar-whatsapp')) {
      let valid = false;
      try {
        const payload = r.postDataJSON();
        const headers = await r.allHeaders();
        valid = Object.keys(payload).length === 1 && String(payload.empresaId) === process.env.QA_LIVE_TENANT &&
          headers['x-empresa-id'] === process.env.QA_LIVE_TENANT && headers.authorization?.startsWith('Bearer ');
      } catch { /* fail closed */ }
      if (!valid || whatsappReads !== 0) { businessWrites++; await route.abort(); return; }
      whatsappReads++;
      await route.continue();
      return;
    }
    if (!['GET','HEAD','OPTIONS'].includes(method) &&
        !(method==='POST' && url.origin===FRONT &&
          ['/api/auth/login','/api/auth/renovar'].includes(url.pathname))) {
      businessWrites++;
      await route.abort();
      return;
    }
    // Repeat the corrected shell's real no-external-font scenario. No API,
    // auth, business payload, or application script is intercepted.
    if(url.origin!==FRONT) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}
async function envelope(response,path,status=200) {
  check(response.status()===status,'HTTP status '+path);
  check(header(response,'x-solqaryn-environment')==='QA','environment '+path);
  const h=await response.request().allHeaders();
  check(h.authorization?.startsWith('Bearer ') && h['x-empresa-id']===process.env.QA_LIVE_TENANT,
    'verified authorization '+path);
  const value=await response.json();
  check(value?.success===true && value.data!==null && value.data!==undefined,'success envelope '+path);
  return value.data;
}
function can(grants,c,action) {
  return grants.esAdministrador || grants.permisos.includes(c.module+':'+action);
}
async function login(page) {
  const user=process.env.QA_LIVE_USERNAME;
  const tenant=process.env.QA_LIVE_TENANT;
  const authPath='/auth/login';
  stage='login form';
  await page.goto(FRONT+'/login',{waitUntil:'domcontentloaded'});
  const form=page.locator('app-login form[aria-labelledby="login-title"]');
  const username=form.locator('input[autocomplete="username"]');
  const password=form.locator('input[autocomplete="current-password"]');
  const submit=form.locator('button[type="submit"]');
  await expect(form).toBeVisible();
  await expect(username).toBeEditable();
  await expect(password).toBeEditable();

  const requests=[];
  const collect=r=>{
    if(apiMatch(new URL(r.url()),authPath)&&r.method()==='POST')requests.push(r);
  };
  page.on('request',collect);
  try {
    let response;
    for(let attempt=1;attempt<=2;attempt++) {
      stage='login form ready';
      await expect(form).toBeVisible({timeout:45000});
      await username.fill(user);
      await password.fill(process.env.QA_LIVE_PASSWORD);
      await expect(submit).toBeEnabled();
      const offset=requests.length;
      console.log('QA_LOTE30_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
      stage='login request';
      // Use the native keyboard submit first. Recover once via the visible
      // button only when no authentication POST was observed.
      await password.press('Enter');
      try {
        await expect.poll(()=>requests.length-offset,{timeout:15000}).toBeGreaterThan(0);
      } catch {
        if(requests.length===offset) {
          await expect(form).toBeVisible();
          await expect(submit).toBeEnabled();
          if(requests.length===offset)await submit.click();
        }
        await expect.poll(()=>requests.length-offset,{timeout:15000}).toBeGreaterThan(0);
      }
      check(requests.length===offset+1,'one authentication request per attempt');
      console.log('QA_LOTE30_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE30_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE30_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE30_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE30_LIVE_STAGE=login_transient_recovery');
        continue;
      }
      break;
    }
    check(response&&response.status()===200,'authentication HTTP '+(response?.status()??'NO_RESPONSE'));
    check(header(response,'x-solqaryn-environment')==='QA','authentication environment');
    const body=await response.json();
    check(body?.success===true&&typeof body.data?.token==='string'&&body.data.token.length>0&&
      typeof body.data.nombreUsuario==='string'&&body.data.nombreUsuario.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),
      'authentication accepted by QA for designated account');
  } finally {page.off('request',collect);}

  stage='tenant selector';
  // A fresh context has no tenant preference. Require the explicit gate,
  // then start membership/grants timers only when this step can issue them.
  const tenantInput=page.locator('#empresa-id');
  const tenantButton=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
  await expect(tenantInput).toBeVisible({timeout:45000});
  await tenantInput.fill(tenant);
  await expect(tenantButton).toBeEnabled();
  const tenantPath='/tenant-context/'+tenant;
  const grantsPath='/permisos/mis-permisos/empresa/'+tenant;
  stage='tenant membership and grants';
  const [tenantResponse,grantResponse]=await Promise.all([
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE30_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE30_LIVE_NO_GO:permissions response absent');}),
    tenantButton.click()
  ]);
  check(tenantResponse.status()===200&&header(tenantResponse,'x-solqaryn-environment')==='QA','membership environment/status');
  const membershipHeaders=await tenantResponse.request().allHeaders();
  check(membershipHeaders.authorization?.startsWith('Bearer '),'authenticated membership request');
  const membership=await tenantResponse.json();
  check(membership?.success===true&&String(membership.data?.empresaId)===tenant,'verified membership');
  const grants=await envelope(grantResponse,grantsPath);
  check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&
    grants.permisos.every(p=>typeof p==='string'&&/^[^:\s]+:[^:\s]+$/.test(p)),'verified grants');
  stage='authenticated navigation';
  await page.waitForURL(u=>u.origin===FRONT&&u.pathname!=='/login',{timeout:45000});
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  await expect.poll(()=>page.evaluate(({tenant,user})=>
    localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
    localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),
    {tenant,user})).toBe(true);
  console.log('QA_LOTE30_LIVE_CONTEXT=PASS');
  return grants;
}


async function waitIdentity(ctx) {
  let previous=null, stable=0;
  const tries=surfaceMode?40:20;
  for(let i=0;i<tries;i++){
    try {
      const result=await identity(ctx);
      if(!surfaceMode){
        console.log('QA_LOTE30_LIVE_IDENTITY=PASS');
        return result;
      }
      // Vercel deploys a new QA frontend even for a test-only commit.
      // Render may wait for checks; its exact backend tree is already verified.
      // Do not begin the browser run against the outgoing frontend deployment.
      if(result.front===process.env.GITHUB_SHA){
        stable=previous?.back===result.back&&previous?.front===result.front?stable+1:1;
        previous=result;
        if(stable>=3){
          console.log('QA_LOTE30_LIVE_IDENTITY=PASS front='+result.front+' back='+result.back+' stableProbes='+stable);
          return result;
        }
      }else{
        previous=null; stable=0;
        console.log('QA_LOTE30_SURFACE_AWAIT_FRONT='+result.front);
      }
    } catch {previous=null; stable=0;}
    if(i+1<tries)await new Promise(resolve=>setTimeout(resolve,15000));
  }
  throw Error('QA_LOTE30_LIVE_NO_GO:deployed source equivalence or stability not established');
}

async function geometry(page,label,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(control).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE30_LIVE_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}


const path='/configuracion';
const listPath='/empresa-configuracion/tenant/'+process.env.QA_LIVE_TENANT;
function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(value && typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}
function equalData(a,b){
  return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
}
async function readConfig(resp){
  const v=await envelope(resp,listPath);
  check(String(v.empresaId)===process.env.QA_LIVE_TENANT&&Number.isSafeInteger(v.version)&&v.version>=0&&
    typeof v.nombre==='string'&&typeof v.moneda==='string'&&typeof v.zonaHoraria==='string'&&
    typeof v.impuestosJson==='string'&&typeof v.emisionJson==='string'&&typeof v.correoConfigurado==='boolean'&&
    Array.isArray(v.plantillasCorreo)&&v.plantillasCorreo.every(p=>p&&typeof p.tipoPlantilla==='string'&&
      typeof p.asunto==='string'&&typeof p.cuerpo==='string'&&typeof p.activa==='boolean'),'tenant configuration contract');
  check(new Set(v.plantillasCorreo.map(p=>p.tipoPlantilla)).size===v.plantillasCorreo.length,'unique templates');
  return v;
}
async function configuration(page,grants){
  check(can(grants,{module:'Configuracion'},'Ver'),'tenant configuration read grant');
  const editable=can(grants,{module:'Configuracion'},'Editar');
  const host=page.locator('app-configuracion');
  const config=host.locator('app-empresa-configuracion-tenant-card');
  const templates=host.locator('app-empresa-configuracion-plantillas-tenant-card');
  const cf=config.locator('form.tenant-form');
  const tf=templates.locator('form.editor');
  const name=cf.locator('input[formcontrolname="nombre"]');
  const tax=cf.locator('textarea[formcontrolname="impuestosJson"]');
  const configSave=cf.getByRole('button',{name:'Guardar configuración de la empresa',exact:true});
  const templateSave=tf.getByRole('button',{name:'Guardar plantilla',exact:true});
  const type=tf.locator('input[formcontrolname="tipoPlantilla"]');
  const subject=tf.locator('input[formcontrolname="asunto"]');
  const body=tf.locator('textarea[formcontrolname="cuerpo"]');
  const getButton=(card,label)=>card.getByRole('button',{name:label,exact:true});
  const go=()=>page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
  const capabilitiesPath='/empresa-configuracion/plataforma/capacidades';
  let capabilities;
  const matches=url=>apiMatch(url,listPath);
  let failures=0;
  const fail=async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    failures++;
    await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,data:null})});
  };
  stage='tenant configuration load recovery';
  await page.route(matches,fail);
  try{
    // The shell renders the global automation card only after a verified
    // platform read grant. Tenant administrator status is not that grant.
    stage='authenticated platform capabilities';
    const [capabilityResponse]=await Promise.all([waitGet(page,capabilitiesPath,{},null,90000),go()]);
    console.log('QA_LOTE30_LIVE_PLATFORM_CAPABILITIES_HTTP='+capabilityResponse.status());
    capabilities=await envelope(capabilityResponse,capabilitiesPath);
    check(['ver','editar','crear','activar','desactivar'].every(key=>typeof capabilities?.[key]==='boolean'),'platform capabilities contract');
    console.log('QA_LOTE30_LIVE_PLATFORM_VIEW='+String(capabilities.ver));
    stage='tenant configuration load recovery';
    await expect(config.getByRole('alert')).toBeVisible();
    await expect(templates.getByRole('alert')).toBeVisible();
    await expect(cf).toHaveCount(0);
    await expect(tf).toHaveCount(0);
    await expect(getButton(config,'Reintentar')).toBeEnabled();
    await expect(getButton(templates,'Reintentar')).toBeEnabled();
    check(failures>=2,'both tenant reads failed safely');
  }finally{await page.unroute(matches,fail);}
  // A status-filtered waiter obscured HTTP failures behind a 45s timeout.
  // Observe every real GET response, preserve the same contract and recover
  // once only from explicit transient upstream errors through the visible UI.
  const reload=async(card,label)=> {
    const cardName=card===config?'config':'templates';
    let action=label;
    for(let attempt=1;attempt<=2;attempt++){
      let response;
      let requests=0, failed=0;
      const matchesRead=r=>r.method()==='GET'&&matches(new URL(r.url()));
      const onRequest=r=>{if(matchesRead(r))requests++;};
      const onFailed=r=>{if(matchesRead(r))failed++;};
      page.on('request',onRequest);
      page.on('requestfailed',onFailed);
      try {
        [response]=await Promise.all([waitGet(page,listPath,{},null),getButton(card,action).click()]);
      } catch {
        throw Error('QA_LOTE30_LIVE_NO_GO:tenant read absent or UI action failed card='+cardName+' attempt='+attempt+' requests='+requests+' failed='+failed);
      } finally {
        page.off('request',onRequest);
        page.off('requestfailed',onFailed);
      }
      const status=response.status();
      console.log('QA_LOTE30_LIVE_TENANT_READ card='+cardName+' attempt='+attempt+' HTTP_'+status);
      if(status===200)return readConfig(response);
      if(attempt===1&&[502,503,504].includes(status)){
        check(businessWrites===0,'no writes during transient recovery');
        await expect(card.getByRole('alert')).toBeVisible();
        action='Reintentar';
        await expect(getButton(card,action)).toBeEnabled();
        continue;
      }
      throw Error('QA_LOTE30_LIVE_NO_GO:tenant read HTTP '+status+' card='+cardName+' attempt='+attempt);
    }
    throw Error('QA_LOTE30_LIVE_NO_GO:tenant read recovery exhausted');
  };
  stage='tenant config real read';
  const before=await reload(config,'Reintentar');
  stage='tenant templates real read';
  const templateBefore=await reload(templates,'Reintentar');
  check(equalData(before,templateBefore),'both cards have same verified configuration');
  stage='tenant config form visible';
  await expect(cf).toBeVisible();
  stage='tenant templates form visible';
  await expect(tf).toBeVisible();
  stage='tenant config fields readback';
  check(await name.inputValue()===before.nombre,'company name equals verified data');
  check(await cf.locator('input[formcontrolname="moneda"]').inputValue()===before.moneda,'company currency equals verified data');
  check(await cf.locator('input[formcontrolname="zonaHoraria"]').inputValue()===before.zonaHoraria,'company timezone equals verified data');
  check(await tax.inputValue()===(before.impuestosJson||'{}'),'company tax policy equals verified data');
  check(await cf.locator('textarea[formcontrolname="emisionJson"]').inputValue()===(before.emisionJson||'{}'),'company emission policy equals verified data');
  stage='tenant templates list count';
  await expect(templates.locator('button.template-item')).toHaveCount(before.plantillasCorreo.length);
  stage='tenant templates empty state';
  if(!before.plantillasCorreo.length)await expect(templates.getByText('No hay plantillas configuradas.',{exact:true})).toBeVisible();
  // Four tenant cards are unconditional. Platform automation is mandatory
  // only for a verified platform read grant; otherwise it MUST be absent.
  for(const selector of ['app-whatsapp-business-card','app-email-empresarial-card','app-suscripcion-saas-card','app-secuencia-documento-card']){
    stage='adjacent tenant card '+selector;
    await expect(host.locator(selector)).toHaveCount(1);
  }
  stage='platform automation card authorization';
  const platformAutomation=host.locator('app-automatizacion-configuracion-card');
  await expect(platformAutomation).toHaveCount(capabilities.ver?1:0);
  const platformAutomationPresent=(await platformAutomation.count())===1;
  check(platformAutomationPresent===capabilities.ver,'platform automation visibility matches verified grant');
  console.log('QA_LOTE30_LIVE_ADJACENT=PASS tenant=4 platformView='+String(capabilities.ver)+' platformCard='+String(platformAutomationPresent));
  await geometry(page,'company configuration',name);
  await geometry(page,'mail templates',type);
  const result={path,recovery:true,configWidths:16,templateWidths:16,populated:before.plantillasCorreo.length>0,
    editable,invalidJsonRejected:false,draftDiscarded:false,templateDraftDiscarded:false,templateReadback:false,unchanged:false,
    adjacentCards:4+Number(platformAutomationPresent),platformView:capabilities.ver,platformAutomationPresent};
  stage='tenant drafts without persistence';
  if(editable){
    await expect(name).toBeEditable();
    await expect(type).toBeEditable();
    await name.fill('QA borrador no persistido');
    await tax.fill('{');
    await expect(configSave).toBeEnabled();
    await configSave.click();
    await expect(config.getByRole('alert')).toContainText('La política de impuestos debe ser JSON válido.');
    await expect(configSave).toBeDisabled();
    check(businessWrites===0,'invalid JSON did not reach server');
    result.invalidJsonRejected=true;
    const reloaded=await reload(config,'Recargar');
    check(equalData(before,reloaded),'configuration unchanged after validation');
    check(await name.inputValue()===before.nombre,'company draft discarded on readback');
    result.draftDiscarded=true;
  }else{
    await expect(name).toBeDisabled();
    await expect(type).toBeDisabled();
    await expect(configSave).toHaveCount(0);
    await expect(templateSave).toHaveCount(0);
  }
  if(before.plantillasCorreo.length){
    stage='populated template readback';
    const item=before.plantillasCorreo[0];
    await templates.locator('button.template-item').first().click();
    check(await type.inputValue()===item.tipoPlantilla&&await subject.inputValue()===item.asunto&&await body.inputValue()===item.cuerpo,
      'selected template matches verified response');
    result.templateReadback=true;
  }
  if(editable){
    stage='template draft discard';
    await getButton(templates,'Nueva').click();
    await expect(templateSave).toBeDisabled();
    await type.fill('QA_BORRADOR_DESCARTADO');
    await subject.fill('Borrador no persistido');
    await body.fill('Contenido local sin envío');
    await expect(templateSave).toBeEnabled();
    const reloaded=await reload(templates,'Recargar');
    check(equalData(before,reloaded),'template draft did not persist');
    await expect(type).toHaveValue('');
    await expect(subject).toHaveValue('');
    await expect(body).toHaveValue('');
    await expect(templateSave).toBeDisabled();
    result.templateDraftDiscarded=true;
  }
  stage='independent configuration readback';
  const lastConfig=await reload(config,'Recargar');
  const lastTemplates=await reload(templates,'Recargar');
  check(equalData(before,lastConfig)&&equalData(before,lastTemplates),'verified tenant state unchanged');
  result.unchanged=true;
  check(businessWrites===0,'no non-auth writes');
  console.log('QA_LOTE30_LIVE_ROUTE=PASS editable='+result.editable+' populated='+result.populated+' widths=32 recovery=2 writes=0');
  return result;
}
async function run(){
  scope();
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    try{
      await guard(ctx);
      stage='initial deployed identity';
      const start=await waitIdentity(ctx);
      const anon=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
      try{
        await guard(anon);
        const page=await anon.newPage();let reads=0;
        page.on('request',r=>{if(apiMatch(new URL(r.url()),listPath))reads++;});
        await page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
        await page.waitForURL(u=>u.origin===FRONT&&u.pathname==='/login',{timeout:45000});
        await expect(page.locator('app-configuracion')).toHaveCount(0);
        check(reads===0,'anonymous administrative read');
      }finally{await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      if(surfaceMode){
        stage='corrected configuration surfaces';
        const route=await checkSurfaces({page,grants,FRONT,expect,check,header,waitGet,envelope,geometry,can});
        stage='surface final identity';
        const end=await identity(ctx);
        console.log('QA_LOTE30_SURFACE_FINAL_IDENTITY front='+end.front+' back='+end.back);
        check(start.back===end.back&&start.front===end.front,'stable served identity');
        check(businessWrites===0&&whatsappReads===1,'read-only WhatsApp contract and no business writes');
        const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
          authenticated:true,anonymousGuard:true,tenantVerified:true,route,businessWrites,whatsappReads};
        writeFileSync('qa-ui01-lote30-surfaces-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
        console.log('QA_LOTE30_SURFACES_LIVE=PASS writes=0 whatsappRead=1');
        return;
      }
      const route=await configuration(page,grants);
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(start.back===end.back&&start.front===end.front,'stable served identity');
      check(businessWrites===0&&route.unchanged&&route.recovery&&(!route.editable||(route.invalidJsonRejected&&route.draftDiscarded&&route.templateDraftDiscarded))&&(!route.populated||route.templateReadback)&&typeof route.platformView==='boolean'&&route.platformAutomationPresent===route.platformView&&route.adjacentCards===4+Number(route.platformView),'read-only completeness');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,route,businessWrites};
      writeFileSync('qa-ui01-lote30-config-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE30_LIVE=PASS editable='+route.editable+' populated='+route.populated+' writes=0');
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE30_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE30_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
