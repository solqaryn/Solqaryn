import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/devoluciones-clientes',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 60 devolución cliente LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa60-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA60_'+n+'=PASS');};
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
 const path='/devoluciones-clientes',createPath=path+'/nueva';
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
  assert(['Ver','Crear'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Ventas:'+a)));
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

  const ventaId=missing-3,facturaId=missing-4,lineId=missing-5,productoId=missing-6;
  const body={ventaId,facturaId,observaciones:'QA60 alta sintética',detalles:[{ventaDetalleId:lineId,cantidad:1,resolucion:3}]};
  const draft=(id,observaciones)=>({id,ventaId,facturaId,estado:1,observaciones,montoReferencia:12.5,fechaCreacion:'2026-12-16T00:00:00Z',detalles:[{id:1,ventaDetalleId:lineId,productoId,productoNombreSnapshot:'QA60 Producto',cantidad:1,resolucion:3,montoReferencia:12.5}]});
  const host=page.locator('app-devolucion-cliente-form'),detail=page.locator('app-devolucion-cliente-detail');
  const guardar=host.getByTestId('guardar-devolucion-cliente'),notes=host.getByLabel('Observaciones'),alert=host.getByTestId('devolucion-cliente-error');
  const geometry=async locator=>{
    for(const width of widths){await page.setViewportSize({width,height:900});await expect(locator).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);}
    await page.setViewportSize({width:1280,height:900});
  };
  const fake=(r,data)=>r.fulfill({status:200,json:{success:true,data,message:'',errors:[]},headers:{'x-solqaryn-environment':'QA'}});
  let mode='create',firstKey,submissions=0,held=false,done=false,release,detailReads=0,confirmed=0;
  const wait=new Promise(r=>{release=r;});
  const confirmation=endpoint+'/'+missingB+'/confirmar';
  await page.route(u=>u.origin===base&&[endpoint,endpoint+'/'+missing,endpoint+'/'+missingB,confirmation].includes(u.pathname),async r=>{
    if(mode==='none'){await r.fallback();return;}
    const req=r.request(),u=new URL(req.url()),m=req.method(),p=u.pathname,h=await req.allHeaders();
    assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(m==='POST'&&p===endpoint&&mode==='create'){
      const key=h['idempotency-key'];assert(key);assert.deepEqual(req.postDataJSON(),body);
      submissions++;evidence.simulatedSaves++;
      if(submissions===1){firstKey=key;await r.abort('failed');return;}
      assert(submissions===2&&key===firstKey);
      await fake(r,draft(missingB,body.observaciones));return;
    }
    if(m==='GET'&&p===endpoint+'/'+missing&&mode==='detail'){
      held=true;await wait;try{await fake(r,draft(missing,'QA60 versión anterior'));}catch(e){if(!/abort|already handled|cancel/i.test(String(e)))throw e;}finally{done=true;}return;
    }
    if(m==='GET'&&p===endpoint+'/'+missingB){
      if(mode==='detail')detailReads++;
      await fake(r,draft(missingB,mode==='create'?body.observaciones:'QA60 devolución actual'));return;
    }
    if(m==='POST'&&p===confirmation&&mode==='detail'){
      assert.deepEqual(req.postDataJSON(),{});confirmed++;evidence.simulatedSaves++;
      await r.fulfill({status:200,json:{success:false,data:null,message:'QA60 confirmación no verificada',errors:[]},headers:{'x-solqaryn-environment':'QA'}});return;
    }
    await r.fallback();
  });
  stage='create';await page.goto(base+createPath+'?ventaId='+ventaId);
  await expect(host.getByTestId('devolucion-venta-id')).toHaveValue(String(ventaId));
  await host.getByLabel('Factura ID (opcional)',{exact:true}).fill(String(facturaId));
  await host.getByLabel('Venta detalle ID',{exact:true}).fill(String(lineId));
  await host.getByRole('combobox',{name:'Resolución',exact:true}).click();
  await page.getByRole('option',{name:'Crédito a favor',exact:true}).click();
  await notes.fill(body.observaciones);await geometry(guardar);
  stage='uncertain-create';await guardar.click();
  await expect(alert).toHaveText('No se pudo confirmar el guardado. Reintenta el mismo envío sin cambiar sus datos.');
  await expect(notes).toBeDisabled();assert.equal(submissions,1);
  stage='same-payload-retry';await host.getByRole('button',{name:'Reintentar el mismo envío'}).click();
  const title=detail.getByRole('heading',{name:'Devolución #'+missingB,exact:true});
  await expect(title).toBeVisible();await expect(detail.getByText(body.observaciones,{exact:true})).toBeVisible();assert.equal(submissions,2);
  mark('CREATE_LOST_RESPONSE_AND_SAME_RETRY');
  stage='detail-a';mode='detail';await page.goto(base+path+'/'+missing);
  await expect.poll(()=>held).toBe(true);await detail.evaluate(e=>e.setAttribute('data-qa60-detail','same-instance'));
  stage='detail-b';await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},path+'/'+missingB);
  await expect(detail).toHaveAttribute('data-qa60-detail','same-instance');
  await expect(title).toBeVisible();release();await expect.poll(()=>done).toBe(true);await expect(title).toBeVisible();
  await expect(detail.getByText('QA60 devolución actual',{exact:true})).toBeVisible();
  await expect(detail.getByText('QA60 versión anterior',{exact:true})).toHaveCount(0);
  await expect(detail.getByRole('cell',{name:'#'+lineId,exact:true})).toBeVisible();
  await geometry(title);mark('DETAIL_NAVIGATION_AND_WIDTHS');
  const button=detail.getByTestId('confirmar-devolucion-cliente');
  const canConfirm=g.data.esAdministrador||g.data.permisos.includes('Ventas:Confirmar');
  if(canConfirm){
    stage='detail-uncertain';await button.click();await expect.poll(()=>confirmed).toBe(1);
    await expect(detail.getByText('No fue posible verificar el resultado de la operación. Consulta el documento antes de volver a realizarla.',{exact:true})).toBeVisible();
    await expect(button).toHaveCount(0);
    const before=detailReads;
    stage='reread';await detail.getByRole('button',{name:'Reintentar',exact:true}).click();
    await expect.poll(()=>detailReads).toBe(before+1);
    await expect(title).toBeVisible();await expect(button).toBeEnabled();assert.equal(confirmed,1);
  }else await expect(button).toHaveCount(0);
  await expect(detail.getByRole('button',{name:'Anular',exact:true})).toHaveCount(0);
  evidence.canConfirm=canConfirm;mark('DETAIL_PERMISSION_AND_RECOVERY');
  stage='recheck';mode='none';await read(endpoint+'/'+missing,404);await read(endpoint+'/'+missingB,404);
  assert(evidence.simulatedSaves===(canConfirm?3:2)&&evidence.authenticReads===5&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote60-devolucion-cliente-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA60_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa60-evidence.json'),JSON.stringify(evidence)+'\n');}
