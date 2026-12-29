'use strict';
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {mkdirSync,writeFileSync}=require('node:fs');
const {chromium}=createRequire(resolve('frontend/package.json'))('playwright');
const admin='https://solqarynqa-nu.vercel.app',api='https://solqaryn.onrender.com',publica='https://solqarynqapublica.vercel.app';
const front='482738f538d41ab11e8667880c73fa89ea35e560',backend='63003d3426dc0f894c005c1eca7f01899cd6102d',tenant=process.env.QA_LIVE_TENANT;
const out=resolve(process.env.RUNNER_TEMP,'aud01-live');mkdirSync(out,{recursive:true});
const ev={front,backend,checks:[],auth:false,scope:false,uiMocked:false,assetPermission:null,localSessionClosed:false,businessReads:0,businessWrites:0,result:'FAIL'};
const mark=x=>{ev.checks.push(x);console.log('QA_AUD01_LIVE_'+x+'=PASS')};
let stage='SCOPE';
function requireThat(v,label){if(!v)throw Error(label)}
async function health(){
  const r=await fetch(api+'/health/ready',{cache:'no-store',signal:AbortSignal.timeout(85000)});requireThat(r.status===200,'RENDER_READY');const j=await r.json();requireThat(j.status==='ready'&&j.database==='connected','DATABASE_CONNECTED');
  const a=await fetch(admin+'/api/health',{cache:'no-store',signal:AbortSignal.timeout(85000)});requireThat(a.status===200&&a.headers.get('x-solqaryn-environment')==='QA'&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===front,'EXACT_QA');
  const x=await fetch(publica+'/activos-fijos',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(25000)});requireThat(x.status===404,'PUBLIC_DENIAL');
}
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const assetPath='/api/empresas/'+tenant+'/activos-fijos';
const ok=(data)=>({success:true,data,message:'',errors:[]});
const authReads=/^\/api\/(?:auth\/|tenant-context\/|permisos\/|usuarios\/me(?:\/|$)|configuracion-publica(?:\/|$)|identidad-publica(?:\/|$))/;
let context,page,browser,mockMode=null,assetRequests=0,logged=false;
async function logout(){
  if(!logged||!page)return;
  const button=page.getByRole('button',{name:'Cerrar sesión',exact:true});
  requireThat(await button.count()===1,'LOGOUT_BUTTON');
  await button.click();
  await page.waitForURL(u=>u.origin===admin&&u.pathname==='/login',{timeout:30000});
  await page.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
  await page.waitForURL(u=>u.origin===admin&&u.pathname==='/login',{timeout:30000});
  ev.localSessionClosed=true;logged=false;mark('LOCAL_LOGOUT');
}
(async()=>{
  try{
    requireThat(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_EVENT_NAME==='push','SCOPE');
    requireThat(tenant==='1'&&!!process.env.QA_LIVE_USERNAME&&!!process.env.QA_LIVE_PASSWORD,'FIXTURE_AUTHORITY');
    stage='PREFLIGHT';await health();mark('EXACT_PREFLIGHT');
    browser=await chromium.launch({headless:true,...(process.env.QA_AUD01_CHROME?{executablePath:process.env.QA_AUD01_CHROME}:{})});
    console.log('QA_AUD01_BROWSER_VERSION '+browser.version());
    context=await browser.newContext({viewport:{width:1280,height:900},baseURL:admin,serviceWorkers:'block',acceptDownloads:false});
    await context.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),m=q.method();
      if(u.origin!==admin)return route.abort();
      if(m==='POST'&&authPaths.has(u.pathname))return route.continue();
      if(!['GET','HEAD','OPTIONS'].includes(m)){ev.businessWrites++;return route.abort();}
      if(!u.pathname.startsWith('/api/')||authReads.test(u.pathname))return route.continue();
      if(m==='GET'&&u.pathname===assetPath){
        assetRequests++;
        if(mockMode===null)return route.abort();
        if(mockMode==='error'){await new Promise(r=>setTimeout(r,600));return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,message:'Respuesta sintética de QA',errors:[]})});}
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(ok({items:[],page:1,pageSize:20,totalCount:0,totalPages:0}))});
      }
      return route.abort();
    });
    page=await context.newPage();page.setDefaultTimeout(60000);
    stage='ANONYMOUS';const anon=await context.request.get(admin+assetPath,{maxRedirects:0,timeout:60000});requireThat([401,403].includes(anon.status()),'ANONYMOUS_AUTHORITY');await page.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await page.waitForURL(u=>u.origin===admin&&u.pathname==='/login');await page.locator('input[formcontrolname="nombreUsuario"]').waitFor();mark('ANONYMOUS_DENIAL');
    stage='LOGIN';await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.QA_LIVE_USERNAME);await page.locator('input[formcontrolname="password"]').fill(process.env.QA_LIVE_PASSWORD);
    const auth=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:85000});
    const grants=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/permisos/mis-permisos/empresa/'+tenant,{timeout:85000}).catch(()=>null);
    await page.locator('form button[type="submit"]').click();
    const response=await auth;requireThat(response.status()===200,'LOGIN_HTTP');const login=await response.json();
    requireThat(login.success===true&&!login.data?.sesionPlataforma&&String(login.data?.empresaEntradaId)===tenant&&String(login.data?.nombreUsuario).toLowerCase()===process.env.QA_LIVE_USERNAME.toLowerCase(),'LOGIN_SCOPE');
    logged=true;ev.auth=true;mark('LOGIN');
    const g=await grants;requireThat(g?.status()===200,'GRANTS_HTTP');const grantsData=await g.json();requireThat(grantsData.success===true&&Array.isArray(grantsData.data?.permisos),'GRANTS_CONTRACT');
    const hdr=await g.request().allHeaders();requireThat(hdr['x-empresa-id']===tenant&&(!!hdr.authorization||!!hdr.cookie),'GRANTS_SCOPE');ev.scope=true;mark('TENANT_AUTHORITY');
    await page.waitForURL(u=>u.origin===admin&&u.pathname!=='/login');
    ev.assetPermission=grantsData.data.esAdministrador===true||grantsData.data.permisos.includes('ActivosFijos:Ver');
    stage='ASSET_PERMISSION';
    if(ev.assetPermission){
      mockMode='error';await page.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
      const el=page.locator('main.patrimonio');await el.getByText('No se pudo cargar el registro patrimonial.',{exact:true}).waitFor();
      requireThat(await el.getByText('No hay activos registrados para esta consulta.',{exact:true}).count()===0,'FALSE_EMPTY');
      await el.screenshot({path:resolve(out,'error-sintetico.png')});
      mockMode='empty';await el.getByRole('button',{name:'Actualizar listado',exact:true}).click();
      await el.getByText('No hay activos registrados para esta consulta.',{exact:true}).waitFor();
      requireThat(await el.locator('[role=alert]').count()===0&&assetRequests>=2,'RECOVERY');
      await el.screenshot({path:resolve(out,'vacio-sintetico.png')});ev.uiMocked=true;mark('SERVED_UI_SYNTHETIC_RESPONSES');
    }else{
      await page.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
      await page.waitForURL(u=>u.origin===admin&&u.pathname!=='/activos-fijos',{timeout:60000});
      requireThat(assetRequests===0,'PERMISSION_NEGATIVE');mark('EXISTING_ACTOR_DENIED');
    }
    requireThat(ev.businessReads===0&&ev.businessWrites===0,'NO_BUSINESS_OPERATIONS');
    stage='LOGOUT';await logout();
    stage='POSTFLIGHT';await health();mark('EXACT_POSTFLIGHT');ev.result='PASS';
  }catch(e){ev.failure=stage;ev.code=/^[A-Z0-9_]+$/.test(String(e?.message))?String(e.message):e?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_FAILED';console.error('QA_AUD01_LIVE_FAILURE '+ev.failure+' '+ev.code);process.exitCode=1;
  }finally{
    if(logged){try{await logout();}catch{ev.localSessionClosed=false;}}
    if(browser)await browser.close();
    writeFileSync(resolve(out,'evidence.json'),JSON.stringify(ev,null,2)+'\n');
  }
})();
