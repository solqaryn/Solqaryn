'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY05_BACKEND_SHA,frontend=process.env.PHY05_FRONTEND_SHA,out=process.env.PHY05_EVIDENCE||'phy05-evidence';
const mark='QA PHY05 TEMP 20261229R',prefix='qa.phy05.20261229r.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY05_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const result={backend,frontend,preflight:false,postflight:false,auth:0,visual:0,tenantIsolation:false,readerReadOnly:false,spanishPicker:false};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY05_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.empresa)&&pos(t.usuario)&&pos(t.producto)&&pos(t.variante)&&pos(t.proveedor)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY05-20261229R-'+k+'1'&&pos(t['2']?.almacen),'FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);

const stage=e=>{const s=String(e?.message||'');return /^[A-Z0-9_]+$/.test(s)?s:/Timeout/i.test(s)?'TIMEOUT':'ASSERTION_FAILED'};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function health(){
 const get=async(url,label,recover=false)=>{
  step(label);
  for(let attempt=0;attempt<=(recover?1:0);attempt++){
   let r;try{r=await fetch(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(55000)});}catch(e){throw Error(label+'_NETWORK');}
   const ct=(r.headers.get('content-type')||'').split(';')[0];
   console.log('QA_PHY05_PROBE '+label+' HTTP_'+r.status+' CONTENT_'+(ct==='application/json'?'JSON':ct==='text/html'?'HTML':'OTHER'));
   if(recover&&attempt===0&&[502,503,504].includes(r.status)){await r.body?.cancel();await pause(5000);continue}
   return r;
  }
 };
 const r=await get(RENDER+'/health/ready','RENDER_READY',true);
 need(r.status===200,'RENDER_HTTP_'+r.status);
 let j;try{j=await r.json()}catch{throw Error('RENDER_READY_NON_JSON')}
 need(j.status==='ready'&&j.database==='connected','READY');
 const a=await get(ADMIN+'/api/health','QA_ALIAS_READY',true);
 need(a.status===200,'QA_ALIAS_HTTP_'+a.status);
 need(a.headers.get('x-solqaryn-environment')==='QA'&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_RUNTIME');
 const p=await get(PUBLIC+'/activos-fijos','PUBLIC_DENIAL');
 need(p.status===404,'PUBLIC_ROUTE_HTTP_'+p.status);
}

async function login(browser,k){
 const t=k==='companyB'?f.B:f.A;const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&u.searchParams.getAll('family').length===2&&u.searchParams.getAll('family').includes('Material Icons')&&u.searchParams.getAll('family').includes('Inter:wght@400;500;600;700')&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();const h=rq.headers();for(const key of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[key];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);step(k+'_LOGIN_PAGE');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 step(k+'_AUTH_REQUEST');const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();const login=await data(await pr);need(login.nombreUsuario===prefix+k&&!login.sesionPlataforma&&login.empresaEntradaId===t.empresa,'LOGIN_SCOPE');
 step(k+'_LOGIN_SCOPE_CONFIRMED');await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 step(k+'_OPEN_ASSETS');const response=p.waitForResponse(r=>new URL(r.url()).pathname===`/api/empresas/${t.empresa}/activos-fijos`,{timeout:60000});
 await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
 const res=await response;await data(res);step(k+'_ASSETS_AUTHORIZED');const h=await res.request().allHeaders();
 const headers={...Object.fromEntries(Object.entries(h).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/activos-fijos'};
 need(Boolean(headers.authorization)||Boolean(headers.cookie),'AUTH_HEADERS');
 result.auth++;step(k+'_AUTH');return {k,t,ctx,p,headers};
}

async function data(r){need([200,201].includes(r.status()),'HTTP_'+r.status());const j=await r.json();need(j.success===true,'API_CONTRACT');return j.data}
async function capturar(page,name,w){
 await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
 const good=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');c.font='24px "Material Icons"';return [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded')&&c.measureText('folder_open').width<28&&document.documentElement.scrollWidth-innerWidth<=2;});
 need(good,'VISUAL_FONT_OR_OVERFLOW');
 await page.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);await page.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});result.visual++;
}


async function listVisual(a,w){
 const p=a.p;await p.setViewportSize({width:w,height:900});
 await p.getByText('AF-01',{exact:true}).waitFor({timeout:60000});
 const action=p.getByRole('button',{name:'Consultar activo',exact:true});await action.waitFor();
 const box=await action.boundingBox();need(box&&box.x>=0&&box.x+box.width<=w+2&&box.width>=44&&box.height>=44,'ACTION_GEOMETRY');
 if(w<=1100){const labels=p.locator('tbody .etiqueta-celda');need(await labels.first().isVisible(),'MOBILE_LABELS');need(await p.locator('.tabla-scroll').evaluate(e=>e.scrollWidth-e.clientWidth)<=2,'MOBILE_TABLE_NO_SCROLL');}
 await capturar(p,a.k+'-runtime-'+w,w);
}
async function verify(a,w){
 const p=a.p,t=a.t;await p.setViewportSize({width:w,height:900});
 const row=p.getByText('AF-01',{exact:true});await row.waitFor({timeout:60000});need(await row.count()===1,'EXACT_ASSET');
 const scope=a.k==='companyB'?'QA Vehículo B':'QA Vehículo A actualizado';
 await p.getByText(scope,{exact:true}).waitFor({timeout:60000});need(await p.getByText(a.k==='companyB'?'QA Vehículo A actualizado':'QA Vehículo B',{exact:true}).count()===0,'NO_OTHER_TENANT');
 if(a.k!=='companyA')need(await p.getByRole('button',{name:'Crear registro',exact:true}).count()===0&&await p.getByRole('button',{name:'Editar activo',exact:true}).count()===0,'READER_ONLY');
 if(a.k==='readerA')result.readerReadOnly=true;
 if(a.k==='companyA'){for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560])await listVisual(a,width);await p.setViewportSize({width:390,height:900});}
 else await listVisual(a,w);
 await p.getByRole('button',{name:'Consultar activo',exact:true}).click();
 await p.getByText('Anexo sintético QA',{exact:true}).waitFor({timeout:60000});await p.getByText(/Retirado/).waitFor({timeout:60000});
 await p.locator('app-registro-galeria').getByText('0 de 5',{exact:true}).waitFor({timeout:60000});
 if(a.k==='companyA'){
  const picker=p.getByRole('button',{name:'Seleccionar archivo privado',exact:true});await picker.waitFor();await p.getByText('Ningún archivo seleccionado',{exact:true}).waitFor();
  const chooserPromise=p.waitForEvent('filechooser');await picker.click();const chooser=await chooserPromise;
  await chooser.setFiles({name:'anexo-sintetico-qa.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% synthetic selection only\n%%EOF\n')});
  await p.getByText('anexo-sintetico-qa.pdf',{exact:true}).waitFor({timeout:60000});need(await p.locator('#nombre-archivo-patrimonial').innerText()==='anexo-sintetico-qa.pdf','SPANISH_ATTACHMENT_SELECTION');
  result.spanishPicker=true;await capturar(p,a.k+'-selector-espanol',390);
 }else need(await p.getByRole('button',{name:'Adjuntar documento',exact:true}).count()===0,'READER_DOC_ONLY');
 await capturar(p,a.k+'-detalle-runtime',a.k==='companyA'?390:w);
}
(async()=>{let browser;try{await health();result.preflight=true;step('PREFLIGHT_RUNTIME');
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const a=await login(browser,'companyA'),b=await login(browser,'companyB'),r=await login(browser,'readerA');
 await verify(a,390);await verify(b,1280);await verify(r,390);result.tenantIsolation=true;await health();result.postflight=true;step('RUNTIME_EQUIVALENT');}
 catch(e){console.log('QA_PHY05_FAILURE '+checkpoint+' '+stage(e));process.exitCode=1;}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}})();
