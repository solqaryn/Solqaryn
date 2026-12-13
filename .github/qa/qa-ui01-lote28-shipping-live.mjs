import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const frontend = resolve('frontend');
const require = createRequire(resolve(frontend, 'package.json'));
const { chromium } = require('playwright');
const { expect: baseExpect } = require('@playwright/test');
const expect = baseExpect.configure({ timeout: 30000 });
const FRONT = 'https://solqarynqa-nu.vercel.app';
const BACKEND = 'https://solqaryn.onrender.com';
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function check(value, label) { if (!value) throw Error('QA_LOTE28_LIVE_NO_GO:' + label); }
function scope() {
  check(process.env.CI === 'true' && process.env.GITHUB_REPOSITORY === 'solqaryn/Solqaryn' &&
    process.env.GITHUB_REF === 'refs/heads/qa' && process.env.GITHUB_RUN_ATTEMPT === '1' &&
    process.env.GITHUB_EVENT_NAME === 'push' && process.env.GITHUB_WORKFLOW === 'QA - Lote 28 envios LIVE', 'strict qa runner');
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
let simulations=0;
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
    if (!['GET','HEAD','OPTIONS'].includes(method) &&
        !(method==='POST' && url.origin===FRONT &&
          ['/api/auth/login','/api/auth/renovar','/api/costos-envio/resolver'].includes(url.pathname))) {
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
    if(method==='POST'&&apiMatch(url,'/costos-envio/resolver')) simulations++;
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
async function listData(response,c) {
  const data=await envelope(response,c.path);
  const items=c.paged?data.items:data;
  check(Array.isArray(items) && items.every(x=>x && Number.isSafeInteger(x.id) && x.id>0 &&
    typeof x.nombre==='string' && typeof x[c.field]==='boolean' &&
    (!c.codeSelector || typeof x.codigo==='string')), 'list contract '+c.path);
  check(new Set(items.map(x=>x.id)).size===items.length,'unique ids '+c.path);
  if(c.paged)check(Number.isSafeInteger(data.total) && data.total>=items.length &&
    Number.isSafeInteger(data.pagina) && data.pagina>=1,'pagination '+c.path);
  return {items,total:c.paged?data.total:items.length};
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
      console.log('QA_LOTE28_LIVE_STAGE=login_form_valid PASS attempt='+attempt);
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
      console.log('QA_LOTE28_LIVE_STAGE=login_request_observed PASS');
      stage='login response';
      const request=requests[offset];
      let timer;
      try {
        response=await Promise.race([
          request.response(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QA_LOTE28_LIVE_NO_GO:login response deadline')),90000);})
        ]);
      } finally {clearTimeout(timer);}
      if(response)console.log('QA_LOTE28_LIVE_STAGE=login_response HTTP_'+response.status());
      else console.log('QA_LOTE28_LIVE_STAGE=login_transport_no_response');
      // No retry on denial, invalid credentials, ambiguous deadline or any
      // non-transient HTTP result. A transport failure/502/503/504 may recover
      // once, through the same real login form; no token or storage injection.
      if(attempt===1&&(!response||[502,503,504].includes(response.status()))) {
        console.log('QA_LOTE28_LIVE_STAGE=login_transient_recovery');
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
    waitGet(page,tenantPath,{},null,90000).catch(()=>{throw Error('QA_LOTE28_LIVE_NO_GO:membership response absent');}),
    waitGet(page,grantsPath,{},null,90000).catch(()=>{throw Error('QA_LOTE28_LIVE_NO_GO:permissions response absent');}),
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
  console.log('QA_LOTE28_LIVE_CONTEXT=PASS');
  return grants;
}


async function waitIdentity(ctx) {
  for(let i=0;i<20;i++){
    try {
      const result=await identity(ctx);
      console.log('QA_LOTE28_LIVE_IDENTITY=PASS');
      return result;
    } catch {
      if(i===19)break;
      await new Promise(resolve=>setTimeout(resolve,15000));
    }
  }
  throw Error('QA_LOTE28_LIVE_NO_GO:deployed source equivalence not established');
}

async function geometry(page,label,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    await page.setViewportSize({width,height:width<768?900:1080});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await expect(control).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE28_LIVE_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}


const path='/costos-envio';
const listPath=path+'/administracion';
async function modalGeometry(page,label,dialog,control){
  await page.evaluate(async()=>{await document.fonts.ready;});
  for(const width of widths){
    stage=label+' responsive '+width;
    const height=width<768?900:1080;
    await page.setViewportSize({width,height});
    await expect(dialog).toBeVisible();
    await expect(control).toBeVisible();
    await expect.poll(async()=>{
      const b=await dialog.boundingBox();
      return !!b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=width+2&&b.y+b.height<=height+2;
    }).toBe(true);
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    console.log('QA_LOTE28_MODAL_WIDTH=PASS scope='+label+' width='+width);
  }
  await page.setViewportSize({width:1280,height:900});
}
async function listRead(response){
  const rows=await envelope(response,listPath);
  check(Array.isArray(rows)&&rows.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0&&
    typeof x.nombre==='string'&&typeof x.monto==='number'&&Number.isFinite(x.monto)&&
    typeof x.activo==='boolean'&&typeof x.esPredeterminado==='boolean'&&typeof x.estaVigente==='boolean'),
    'administrative list contract');
  check(new Set(rows.map(x=>x.id)).size===rows.length,'unique tariff ids');
  return rows;
}
async function shipping(page,grants){
  check(can(grants,{module:'Facturacion'},'Administrar')&&can(grants,{module:'Facturacion'},'Ver'),'shipping grants');
  const host=page.locator('app-costos-envio');
  const newButton=host.getByRole('button',{name:'Nueva tarifa',exact:true});
  const simulator=host.getByRole('button',{name:'Simular tarifa',exact:true});
  const table=host.getByRole('table',{name:'Costos de envío de la empresa'});
  const go=()=>page.goto(FRONT+path,{waitUntil:'domcontentloaded'});
  const listMatch=url=>apiMatch(url,listPath);
  const fail=async route=>{if(route.request().method()!=='GET')return route.fallback();await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,data:null})});};
  stage='list recovery';
  await page.route(listMatch,fail);
  try{
    await Promise.all([waitGet(page,listPath,{},503),go()]);
    await expect(host.getByRole('alert')).toBeVisible();
    await expect(newButton).toBeDisabled();
    await expect(table).toHaveCount(0);
  }finally{await page.unroute(listMatch,fail);}
  const [resp]=await Promise.all([waitGet(page,listPath,{},200),host.getByRole('button',{name:'Reintentar conexión',exact:true}).click()]);
  const rows=await listRead(resp);
  await expect(newButton).toBeEnabled();
  await expect(table).toBeVisible();
  await geometry(page,'shipping list',newButton);
  const dialog=page.getByRole('dialog');
  const cancel=()=>dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  stage='create cancel';
  await newButton.click();
  await expect(dialog.getByRole('heading',{name:'Nuevo costo de envío',exact:true})).toBeVisible();
  const name=dialog.locator('input[formcontrolname="nombre"]');
  const amount=dialog.locator('input[formcontrolname="monto"]');
  const create=dialog.getByRole('button',{name:'Crear',exact:true});
  await expect(name).toBeEditable();
  await expect(create).toBeDisabled();
  await name.fill('QA borrador descartado');
  await amount.fill('12.50');
  await expect(create).toBeEnabled();
  await modalGeometry(page,'shipping create',dialog,name);
  await cancel();await expect(dialog).toHaveCount(0);
  await expect(newButton).toBeFocused();
  const result={path,responsive:16,createWidths:16,simulatorWidths:0,populated:rows.length>0,editWidths:0,historyWidths:0,
    recovery:true,createCancel:true,unchanged:false,editCancel:false,history:false,simulatorStatus:0};
  if(rows.length){
    const record=rows[0];
    const row=table.getByRole('row').filter({has:page.getByText(record.nombre,{exact:true})});
    stage='populated edit';
    await expect(row).toHaveCount(1);
    await row.getByRole('button',{name:'Editar costo de envío',exact:true}).click();
    await expect(dialog.getByRole('heading',{name:'Editar costo de envío',exact:true})).toBeVisible();
    await expect(name).toHaveValue(record.nombre);
    await expect(name).toBeEditable();
    await name.fill('QA borrador de edicion');
    await modalGeometry(page,'shipping edit',dialog,name);
    await cancel();await expect(dialog).toHaveCount(0);
    result.editCancel=true;result.editWidths=16;
    stage='populated history';
    const historyPath=path+'/'+record.id+'/historial';
    const [historyResponse]=await Promise.all([waitGet(page,historyPath,{page:'1',pageSize:'20'},200),row.getByRole('button',{name:'Ver historial de tarifa',exact:true}).click()]);
    const data=await envelope(historyResponse,historyPath);
    check(data&&data.page===1&&Array.isArray(data.items)&&data.items.length<=data.pageSize&&
      Number.isSafeInteger(data.totalCount)&&data.totalCount>=data.items.length,'history contract');
    const title=dialog.getByRole('heading',{name:'Historial: '+record.nombre,exact:true});
    await expect(title).toBeVisible();
    await expect(dialog.locator('.history-row')).toHaveCount(data.items.length);
    if(!data.items.length)await expect(dialog.getByText('No hay eventos registrados para esta tarifa.',{exact:true})).toBeVisible();
    await modalGeometry(page,'shipping history',dialog,title);
    await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    result.history=true;result.historyWidths=16;
  }else{
    await expect(host.getByText('No hay tarifas registradas para esta empresa.',{exact:true})).toBeVisible();
  }
  stage='read-only simulation';
  await simulator.click();
  await expect(dialog.getByRole('heading',{name:'Simular tarifa',exact:true})).toBeVisible();
  const simForm=dialog.locator('form[data-form-contract="shipping-simulator-v2"]');
  await expect(simForm).toHaveAttribute('data-form-ready','true');
  const city=simForm.locator('input[formcontrolname="ciudad"]');
  await expect(city).toBeEditable();
  const candidate=rows.find(x=>x.activo&&x.estaVigente);
  for(const key of ['departamento','ciudad','zona','modalidad']){
    if(candidate&&typeof candidate[key]==='string')await simForm.locator('input[formcontrolname="'+key+'"]').fill(candidate[key]);
  }
  const resolve=dialog.getByRole('button',{name:'Resolver tarifa',exact:true});
  const simWait=page.waitForResponse(r=>apiMatch(new URL(r.url()),path+'/resolver')&&r.request().method()==='POST',{timeout:45000});
  const [simResponse]=await Promise.all([simWait,resolve.click()]);
  result.simulatorStatus=simResponse.status();
  check([200,404].includes(result.simulatorStatus),'simulator status');
  if(result.simulatorStatus===200){
    const resolved=await envelope(simResponse,path+'/resolver');
    check(rows.some(x=>x.id===resolved.id&&x.nombre===resolved.nombre&&x.monto===resolved.monto),'resolved tariff belongs to list');
    await expect(dialog.getByRole('status')).toContainText(resolved.nombre);
  }else{
    check(header(simResponse,'x-solqaryn-environment')==='QA','simulation denial environment');
    await expect(dialog.getByRole('alert')).toBeVisible();
    check(!candidate,'unexpected missing eligible tariff');
  }
  await modalGeometry(page,'shipping simulator',dialog,city);
  result.simulatorWidths=16;
  await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();await expect(dialog).toHaveCount(0);
  stage='independent readback';
  const [afterResp]=await Promise.all([waitGet(page,listPath,{},200),go()]);
  const after=await listRead(afterResp);
  const canonical=items=>JSON.stringify([...items].sort((a,b)=>a.id-b.id));
  check(canonical(rows)===canonical(after),'tariffs unchanged after cancel and simulation');
  await expect(table).toBeVisible();
  result.unchanged=true;
  console.log('QA_LOTE28_LIVE_ROUTE=PASS populated='+result.populated+' list_widths=16 create_widths=16 simulator_widths=16 edit_widths='+result.editWidths+' history_widths='+result.historyWidths);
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
        await expect(page.locator('app-costos-envio')).toHaveCount(0);
        check(reads===0,'anonymous administrative read');
      }finally{await anon.close();}
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
      const grants=await login(page);
      const route=await shipping(page,grants);
      stage='final identity and evidence';
      const end=await identity(ctx);
      check(start.back===end.back&&start.front===end.front,'stable served identity');
      check(businessWrites===0&&simulations===1&&route.unchanged&&route.recovery&&route.createCancel,'read-only completeness');
      const report={repository:'solqaryn/Solqaryn',branch:'qa',head:process.env.GITHUB_SHA,start,end,
        authenticated:true,anonymousGuard:true,tenantVerified:true,route,businessWrites,simulations};
      writeFileSync('qa-ui01-lote28-shipping-live.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
      console.log('QA_LOTE28_LIVE=PASS populated='+route.populated+' writes=0 simulations=1');
    }finally{await ctx.close();}
  }finally{await browser.close();}
}
run().catch(e=>{
  const reason=typeof e?.message==='string'&&e.message.startsWith('QA_LOTE28_LIVE_NO_GO:')?e.message:'assertion or transport '+(e?.name||'Error');
  console.error('QA_LOTE28_LIVE=FAIL stage='+stage+' '+reason);
  process.exitCode=1;
});
