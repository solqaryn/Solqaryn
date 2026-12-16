import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/cotizaciones',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 57 cotizaciones LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa57-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA57_'+n+'=PASS');};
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
 const path='/cotizaciones',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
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

  const clienteId=2147483610,productoId=2147483611,clienteNombre='QA57 cliente sintético',nombre='QA57 producto sintético';
  const cliente={id:clienteId,nombre:clienteNombre},producto={id:productoId,nombre,precio:12.50,activo:true};
  const draft=(id,observaciones,estado=1)=>({id,clienteId,clienteNombreSnapshot:clienteNombre,estado,total:25,observaciones,detalles:[
    {id:31,productoId,productoNombreSnapshot:nombre,cantidad:2,precioUnitario:12.50,total:25}]});
  const host=page.locator('app-cotizacion-form'),detail=page.locator('app-cotizacion-detail');
  const notes=host.getByLabel('Observaciones'),button=host.getByRole('button',{name:'Guardar',exact:true}),alert=host.getByTestId('cotizacion-guardado-error');
  const exact=(u,p)=>u.origin===base&&u.pathname===p;
  const fake=(r,data)=>r.fulfill({status:200,json:{success:true,data,message:'',errors:[]},headers:{'x-solqaryn-environment':'QA'}});
  let mode='none',planned=null,held=false,delivered=false,release=null,detailReads=0;
  const pause=new Promise(r=>{release=r;});
  await page.route(u=>u.origin===base&&['/api/clientes/activos','/api/productos',endpoint,endpoint+'/'+missing,endpoint+'/'+missingB,endpoint+'/'+missingB+'/enviar'].includes(u.pathname),async r=>{
    const req=r.request(),u=new URL(req.url()),method=req.method();
    if(mode==='none'){await r.fallback();return;}
    const h=await req.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(method==='GET'&&exact(u,'/api/clientes/activos')){await fake(r,[cliente]);return;}
    if(method==='GET'&&exact(u,'/api/productos')){assert(u.searchParams.get('page')==='1'&&u.searchParams.get('pageSize')==='100');await fake(r,{items:[producto],page:1,pageSize:100,totalCount:1,totalPages:1});return;}
    if(method==='GET'&&exact(u,endpoint+'/'+missing)&&mode==='edit'){held=true;await pause;try{await fake(r,draft(missing,'QA57 versión A'));}catch(error){if(!/aborted|already handled|canceled/i.test(String(error)))throw error;}finally{delivered=true;}return;}
    if(method==='GET'&&exact(u,endpoint+'/'+missingB)&&['edit','detail'].includes(mode)){if(mode==='detail')detailReads++;await fake(r,draft(missingB,'QA57 versión B'));return;}
    if(planned&&planned.method===method&&planned.path===u.pathname){
      if(planned.note!==undefined){const body=req.postDataJSON();assert(body.clienteId===clienteId&&body.observaciones===planned.note);if(method==='PUT')assert(body.id===missingB);}
      const message=planned.message;planned=null;evidence.simulatedSaves++;
      await r.fulfill({status:200,json:{success:false,data:null,message,errors:[]},headers:{'x-solqaryn-environment':'QA'}});return;
    }
    await r.fallback();
  });
  const reject=async(method,p,target,note)=>{
    const message='QA57 rechazo controlado '+method;
    planned={method,path:p,note,message};
    await button.click();await expect(alert).toHaveText(message);await expect(notes).toHaveValue(note);
    await expect(page).toHaveURL(u=>u.origin===base&&u.pathname===target);assert(planned===null);await expect(button).toBeEnabled();
  };
  const geometry=async locator=>{
    for(const width of widths){await page.setViewportSize({width,height:900});await expect(locator).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);}
    await page.setViewportSize({width:1280,height:900});
  };
  stage='create';mode='create';await page.goto(base+createPath);
  await host.getByRole('combobox',{name:'Cliente',exact:true}).click();await page.getByRole('option',{name:clienteNombre,exact:true}).click();
  await host.getByRole('combobox',{name:'Producto',exact:true}).click();await page.getByRole('option',{name:nombre,exact:true}).click();
  await notes.fill('QA57 alta preservada');await geometry(button);
  await reject('POST',endpoint,createPath,'QA57 alta preservada');mark('CONTROLLED_CREATE_REJECTION');
  stage='edit-a';mode='edit';await page.goto(base+editPath);
  await expect.poll(()=>held).toBe(true);await host.evaluate(e=>e.setAttribute('data-qa57-editor','same-instance'));
  const editB=path+'/'+missingB+'/editar';
  stage='edit-b';await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},editB);
  await expect(host).toHaveAttribute('data-qa57-editor','same-instance');await expect(notes).toHaveValue('QA57 versión B');
  release();await expect.poll(()=>delivered).toBe(true);await expect(notes).toHaveValue('QA57 versión B');
  await notes.fill('QA57 edición preservada');await geometry(button);
  await reject('PUT',endpoint+'/'+missingB,editB,'QA57 edición preservada');mark('CONTROLLED_EDIT_REJECTION');
  stage='detail';mode='detail';await page.goto(base+path+'/'+missingB);
  const title=detail.getByRole('heading',{name:'Cotización COT-'+missingB,exact:true});
  stage='detail-responsive';await geometry(title);
  stage='detail-observations';const observation=detail.locator('p').filter({has:page.locator('strong').filter({hasText:/^Observaciones:$/})});
  await expect(observation).toHaveCount(1);await expect(observation).toHaveText(/^Observaciones:\s*QA57 versión B$/);
  stage='detail-permitted-action';
  const allowSend=g.data.esAdministrador||g.data.permisos.includes('Ventas:Confirmar');
  const send=detail.getByRole('button',{name:'Enviar',exact:true});
  if(allowSend){
    planned={method:'POST',path:endpoint+'/'+missingB+'/enviar',message:'QA57 transición rechazada'};
    await send.click();
    await expect.poll(()=>planned===null).toBe(true);
    stage='detail-uncertain-after-send';
    await expect(detail.getByText('No fue posible verificar el resultado de la operación. Consulta el documento antes de volver a realizarla.',{exact:true})).toBeVisible();
    await expect(send).toHaveCount(0);
    const antes=detailReads;
    stage='detail-reread';
    await detail.getByRole('button',{name:'Reintentar',exact:true}).click();
    await expect.poll(()=>detailReads).toBe(antes+1);
    await expect(title).toBeVisible();
    await expect(observation).toHaveText(/^Observaciones:\s*QA57 versión B$/);
    await expect(send).toBeEnabled();
  }else await expect(send).toHaveCount(0);
  await expect(detail.getByRole('button',{name:'Aceptar',exact:true})).toHaveCount(0);
  evidence.detailCanSend=allowSend;mark('CONTROLLED_DETAIL');
  stage='recheck';mode='none';await read(endpoint+'/'+missing,404);await read(endpoint+'/'+missingB,404);
  assert(evidence.simulatedSaves===(allowSend?3:2)&&evidence.authenticReads===5&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote57-cotizaciones-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA57_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa57-evidence.json'),JSON.stringify(evidence)+'\n');}
