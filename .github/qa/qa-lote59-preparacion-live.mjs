import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/preparaciones-pedido-venta',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 59 preparación LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa59-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA59_'+n+'=PASS');};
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
 const path='/preparaciones-pedido-venta',orderPath=id=>'/pedidos-venta/'+id+'/preparacion',byOrder=id=>endpoint+'/pedido/'+id;
 stage='anonymous';
 qa(await ctx.request.get(base+byOrder(missing),{maxRedirects:0}),401);
 await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');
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
  assert(['Ver','Crear','Editar'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Ventas:'+a)));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};

  const read=async(path,status=200)=>{
    const r=await ctx.request.get(base+path,{headers,maxRedirects:0,timeout:40000});qa(r,status);
    evidence.authenticReads++;
    if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  };
  stage='live-real-reads';
  const missingB=missing-1, prepId=missing-2;
  await read(byOrder(missing),404);await read(byOrder(missingB),404);await read(endpoint+'/'+prepId,404);
  mark('AUTHENTIC_READS');
  const host=page.locator('app-preparaciones-pedido-venta'),lookup=host.getByLabel('ID del pedido de venta');
  const query=host.getByRole('button',{name:'Consultar'}),start=host.getByRole('button',{name:'Iniciar preparación'});
  const picking=host.getByRole('button',{name:'Completar picking'}),packing=host.getByRole('button',{name:'Completar packing'});
  const retry=host.getByRole('button',{name:'Reintentar consulta'}),notice=host.getByTestId('preparacion-error');
  const row=(id,estado)=>({id:prepId,pedidoVentaId:id,reservaInventarioId:missing-3,estado,detalles:[{id:1,productoVarianteId:missing-4,almacenId:missing-5,ubicacionAlmacenId:null,cantidadPreparar:2,productoSkuSnapshot:'QA59-SINTETICO'}]});
  const fulfill=(r,status,data,message='')=>r.fulfill({status,headers:{'x-solqaryn-environment':'QA'},json:{success:status===200,data,message}});
  let mode='outage',phase=1,readsB=0,heldA=false,doneA=false,releaseA;
  const hold=new Promise(yes=>{releaseA=yes;});
  let tried=0;
  await page.route(u=>u.origin===base&&[byOrder(missing),byOrder(missingB),endpoint+'/'+prepId+'/picking'].includes(u.pathname),async r=>{
    const req=r.request(),u=new URL(req.url()),method=req.method();
    const h=await req.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(method==='GET'&&u.pathname===byOrder(missing)){
      if(mode==='outage'){await fulfill(r,503,null,'QA59 indisponible');return;}
      if(mode==='missing'){await fulfill(r,404,null,'QA59 ausencia');return;}
      if(mode==='navigate'){heldA=true;await hold;try{await fulfill(r,200,row(missing,1));}catch(e){if(!/abort|already handled|cancel/i.test(String(e)))throw e;}finally{doneA=true;}return;}
    }
    if(method==='GET'&&mode==='navigate'&&u.pathname===byOrder(missingB)){readsB++;await fulfill(r,200,row(missingB,phase));return;}
    if(method==='POST'&&mode==='navigate'&&u.pathname===endpoint+'/'+prepId+'/picking'){
      assert.deepEqual(req.postDataJSON(),{});assert.equal(phase,1);tried++;phase=2;evidence.simulatedSaves++;
      await fulfill(r,503,null,'QA59 respuesta no confirmada');return;
    }
    await r.fallback();
  });
  stage='lookup';await page.goto(base+path);
  await expect(query).toBeDisabled();
  await lookup.fill('2147483648');await expect(query).toBeDisabled();
  await lookup.fill(String(missing));await query.click();
  await expect(page).toHaveURL(u=>u.origin===base&&u.pathname===orderPath(missing));
  await expect(notice).toHaveText('No fue posible consultar la preparación. Vuelve a intentar.');
  await expect(start).toHaveCount(0);
  mark('LOOKUP_INVALID_AND_OUTAGE');
  stage='missing-then-outage';mode='missing';await retry.click();
  await expect(notice).toHaveText('No existe una preparación para este pedido.');
  await expect(start).toBeEnabled();
  await lookup.fill(String(missingB));await expect(start).toHaveCount(0);
  mark('CONFIRMED_MISSING_ONLY');
  stage='hold-old-order';mode='navigate';
  await page.goto(base+orderPath(missing));await expect.poll(()=>heldA).toBe(true);
  await host.evaluate(e=>e.setAttribute('data-qa59-reuse','same-instance'));
  await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},orderPath(missingB));
  await expect(host).toHaveAttribute('data-qa59-reuse','same-instance');await expect(lookup).toHaveValue(String(missingB));
  const current=host.locator('.summary').getByText('PED-'+missingB,{exact:true});
  await expect(current).toBeVisible();releaseA();await expect.poll(()=>doneA).toBe(true);
  await expect(current).toBeVisible();await expect(host.locator('.summary').getByText('PED-'+missing,{exact:true})).toHaveCount(0);
  await expect(host.getByRole('cell',{name:'QA59-SINTETICO',exact:true})).toBeVisible();
  stage='responsive';
  for(const width of widths){
    await page.setViewportSize({width,height:900});await expect(query).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
  mark('SAME_COMPONENT_RESPONSE_AND_WIDTHS');
  stage='uncertain-picking';await expect(packing).toHaveCount(0);
  await picking.click();
  await expect(notice).toHaveText('No se pudo verificar la operación. Vuelve a consultar antes de repetirla.');
  await expect(picking).toHaveCount(0);await expect(packing).toHaveCount(0);assert.equal(tried,1);
  const before=readsB;
  stage='reread';await retry.click();await expect.poll(()=>readsB).toBe(before+1);
  await expect(packing).toBeVisible();await expect(picking).toHaveCount(0);assert.equal(tried,1);
  mark('SIMULATED_PICKING_AND_REREAD');
  stage='recheck';await read(byOrder(missing),404);await read(byOrder(missingB),404);await read(endpoint+'/'+prepId,404);
  assert(evidence.simulatedSaves===1&&evidence.authenticReads===6&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote59-preparacion-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA59_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa59-evidence.json'),JSON.stringify(evidence)+'\n');}
