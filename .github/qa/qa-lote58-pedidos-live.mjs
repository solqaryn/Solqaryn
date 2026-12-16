import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/pedidos-venta',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 58 pedidos LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa58-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA58_'+n+'=PASS');};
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
 const path='/pedidos-venta',createPath=path+'/nuevo',editPath=path+'/'+missing+'/editar';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'?page=1&pageSize=10',{maxRedirects:0}),401);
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
  const missingB=missing-1;
  const initial=await read(endpoint+'?page=1&pageSize=10');assert(Array.isArray(initial?.items));
  await read(endpoint+'/'+missing,404);await read(endpoint+'/'+missingB,404);
  mark('AUTHENTIC_READS');

  const quoteId=2147483610,productId=2147483611,variantId=2147483612,warehouseId=2147483613;
  const draft=(id,observaciones)=>({id,cotizacionId:quoteId,clienteId:21,clienteNombreSnapshot:'QA58 Cliente sintético',estado:1,facturado:false,total:25,observaciones,detalles:[{id:31,productoId:productId,productoVarianteId:variantId,productoNombreSnapshot:'QA58 Producto sintético',cantidad:2,precioUnitario:12.5,total:25}]});
  const host=page.locator('app-pedido-venta-form'),detail=page.locator('app-pedido-venta-detail');
  const quote=host.getByLabel('ID de cotización aceptada'),notes=host.getByLabel('Observaciones'),button=host.getByRole('button',{name:'Guardar',exact:true}),alert=host.getByTestId('pedido-guardado-error');
  const fake=(r,data)=>r.fulfill({status:200,json:{success:true,data,message:'',errors:[]},headers:{'x-solqaryn-environment':'QA'}});
  let mode='none',planned=null,held=false,delivered=false,release=null,detailReads=0;
  const pause=new Promise(r=>{release=r;});
  const confirm=endpoint+'/'+missingB+'/confirmar';
  await page.route(u=>u.origin===base&&[endpoint,endpoint+'/'+missing,endpoint+'/'+missingB,confirm].includes(u.pathname),async r=>{
    const req=r.request(),u=new URL(req.url()),method=req.method(),p=u.pathname;
    if(mode==='none'){await r.fallback();return;}
    const h=await req.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(method==='GET'&&p===endpoint+'/'+missing&&mode==='edit'){held=true;await pause;try{await fake(r,draft(missing,'QA58 versión A'));}catch(error){if(!/aborted|already handled|canceled/i.test(String(error)))throw error;}finally{delivered=true;}return;}
    if(method==='GET'&&p===endpoint+'/'+missingB&&['edit','detail'].includes(mode)){if(mode==='detail')detailReads++;await fake(r,draft(missingB,'QA58 versión B'));return;}
    if(planned&&planned.method===method&&planned.path===p){
      const body=req.postDataJSON();
      if(mode==='create'){assert.deepEqual(body,{cotizacionId:quoteId,observaciones:planned.note});assert(h['idempotency-key']);}
      if(mode==='edit')assert.deepEqual(body,{id:missingB,observaciones:planned.note});
      if(mode==='detail')assert.deepEqual(body.asignaciones,[{productoVarianteId:variantId,almacenId:warehouseId,ubicacionAlmacenId:null,cantidad:2}]);
      const message=planned.message;planned=null;evidence.simulatedSaves++;
      await r.fulfill({status:200,json:{success:false,data:null,message,errors:[]},headers:{'x-solqaryn-environment':'QA'}});return;
    }
    await r.fallback();
  });
  const reject=async(method,p,target,note)=>{
    const message='QA58 rechazo controlado '+method;
    planned={method,path:p,note,message};await button.click();
    await expect(alert).toHaveText(message);await expect(notes).toHaveValue(note);
    await expect(page).toHaveURL(u=>u.origin===base&&u.pathname===target);assert(planned===null);await expect(button).toBeEnabled();
  };
  const geometry=async locator=>{
    for(const width of widths){await page.setViewportSize({width,height:900});await expect(locator).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);}
    await page.setViewportSize({width:1280,height:900});
  };
  stage='create';mode='create';await page.goto(base+createPath+'?cotizacionId='+quoteId);
  await expect(quote).toHaveValue(String(quoteId));await notes.fill('QA58 alta preservada');await geometry(button);
  await reject('POST',endpoint,createPath,'QA58 alta preservada');mark('CONTROLLED_CREATE_REJECTION');
  stage='edit-a';mode='edit';await page.goto(base+editPath);
  await expect.poll(()=>held).toBe(true);await host.evaluate(e=>e.setAttribute('data-qa58-editor','same-instance'));
  const editB=path+'/'+missingB+'/editar';
  stage='edit-b';await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},editB);
  await expect(host).toHaveAttribute('data-qa58-editor','same-instance');await expect(notes).toHaveValue('QA58 versión B');await expect(quote).toHaveJSProperty('readOnly',true);
  release();await expect.poll(()=>delivered).toBe(true);await expect(notes).toHaveValue('QA58 versión B');
  await notes.fill('QA58 edición preservada');await geometry(button);
  await reject('PUT',endpoint+'/'+missingB,editB,'QA58 edición preservada');mark('CONTROLLED_EDIT_REJECTION');
  stage='detail';mode='detail';await page.goto(base+path+'/'+missingB);
  const title=detail.getByRole('heading',{name:'Pedido PED-'+missingB,exact:true});
  await geometry(title);
  const observation=detail.locator('p').filter({has:page.locator('strong').filter({hasText:/^Observaciones:$/})});
  await expect(observation).toHaveCount(1);await expect(observation).toHaveText(/^Observaciones:\s*QA58 versión B$/);
  stage='detail-permitted-action';
  const allowSend=g.data.esAdministrador||g.data.permisos.includes('Ventas:Confirmar');
  const send=detail.getByRole('button',{name:'Confirmar y reservar',exact:true});
  if(allowSend){
    await detail.getByLabel('Almacén ID',{exact:true}).fill(String(warehouseId));
    await detail.getByLabel('Cantidad',{exact:true}).fill('2');
    planned={method:'POST',path:confirm,message:'QA58 transición rechazada'};
    await send.click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar y reservar',exact:true}).click();
    await expect.poll(()=>planned===null).toBe(true);
    stage='detail-uncertain-after-confirmation';
    await expect(detail.getByText('No fue posible verificar el resultado de la operación. Consulta el documento antes de volver a realizarla.',{exact:true})).toBeVisible();
    await expect(send).toHaveCount(0);
    const antes=detailReads;
    stage='detail-reread';
    await detail.getByRole('button',{name:'Reintentar',exact:true}).click();
    await expect.poll(()=>detailReads).toBe(antes+1);
    await expect(title).toBeVisible();
    await expect(observation).toHaveText(/^Observaciones:\s*QA58 versión B$/);
    await expect(send).toBeEnabled();
  }else await expect(send).toHaveCount(0);
  await expect(detail.getByRole('heading',{name:'Facturar pedido',exact:true})).toHaveCount(0);
  await expect(detail.getByRole('button',{name:'Anular',exact:true})).toHaveCount(0);
  evidence.detailCanSend=allowSend;mark('CONTROLLED_DETAIL');
  stage='recheck';mode='none';await read(endpoint+'/'+missing,404);await read(endpoint+'/'+missingB,404);
  assert(evidence.simulatedSaves===(allowSend?3:2)&&evidence.authenticReads===5&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote58-pedidos-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA58_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa58-evidence.json'),JSON.stringify(evidence)+'\n');}
