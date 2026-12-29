'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY06_BACKEND_SHA,frontend=process.env.PHY06_FRONTEND_SHA,out=process.env.PHY06_EVIDENCE||'phy06-evidence';
const mark='QA PHY06 TEMP 20261229S',prefix='qa.phy06.20261229s.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY06_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const result={backend,frontend,preflight:false,postflight:false,auth:0,assets:0,eventsA:0,eventsB:0,negative:0,visual:0,documents:0,historyPreserved:false,dependencyBlocked:false,readerReadOnly:false,uiMutation:false};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY06_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.empresa)&&pos(t.usuario)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY06-20261229S-'+k+'1'&&pos(t['2']?.almacen),'FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
let autorizadoUI=null;
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);

const assets=/^\/api\/empresas\/\d+\/activos-fijos(?:\/(?:tipos(?:\/\d+(?:\/(?:activar|desactivar))?)?|opciones|referencias\/(?:sucursales|almacenes|ubicaciones|custodios|compras)|\d+(?:\/(?:activar|desactivar|ciclo(?:\/(?:historial|eventos|disposicion))?))?))?$/;
const files=/^\/api\/activos-fijos\/\d+\/(?:galeria|documentos)\/empresas\/\d+(?:\/(?:imagenes\/[a-f0-9]{32}|[a-f0-9]{32}\/(?:archivo|retirar)))?$/;

const assetIds=new Set(),typeIds=new Set(),docIds=new Set(),galleryIds=new Set(),tenantIds=new Set([f.A.empresa,f.B.empresa]);
function allowed(path){
 const q=path.split('/').filter(Boolean);
 if(q[1]==='empresas'){if(!tenantIds.has(+q[2]))return false;return !q[4]||q[4]==='opciones'||q[4]==='referencias'||(q[4]==='tipos'?(!q[5]||typeIds.has(+q[5])):assetIds.has(+q[4]));}
 if(q[1]==='activos-fijos'){if(!assetIds.has(+q[2])||!tenantIds.has(+q[5]))return false;return !q[6]||(q[6]==='imagenes'?galleryIds.has(q[7]):docIds.has(q[6]));}

 return false;
}
const stage=e=>{const s=String(e?.message||'');return /^[A-Z0-9_]+$/.test(s)?s:/Timeout/i.test(s)?'TIMEOUT':'ASSERTION_FAILED'};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function health(){
 const get=async(url,label,recover=false)=>{
  step(label);
  for(let attempt=0;attempt<=(recover?1:0);attempt++){
   let r;try{r=await fetch(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(55000)});}catch(e){throw Error(label+'_NETWORK');}
   const ct=(r.headers.get('content-type')||'').split(';')[0];
   console.log('QA_PHY06_PROBE '+label+' HTTP_'+r.status+' CONTENT_'+(ct==='application/json'?'JSON':ct==='text/html'?'HTML':'OTHER'));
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
  if(k==='companyA'&&m==='POST'&&autorizadoUI&&u.pathname===autorizadoUI.path){
   let d;try{d=rq.postDataJSON()}catch{return rt.abort()}
   if(d.tipo!==7||d.version!==autorizadoUI.version||d.kilometros!==10||d.proximosKilometros!==20||d.motivo!=='Programación QA desde interfaz'||!(/^[a-f0-9]{32}$/.test(d.operacionId)))return rt.abort();
   autorizadoUI=null;return rt.continue();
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
async function req(a,m,path,body,expected=[200,201]){
 const u=new URL(path,ADMIN);need(u.origin===ADMIN&&(assets.test(u.pathname)||files.test(u.pathname))&&['GET','POST','PUT'].includes(m)&&allowed(u.pathname),'REQUEST_SCOPE');
 const h={...a.headers};
 const opts={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(body instanceof FormData){delete h['content-type'];opts.multipart=body;}else if(body!==undefined){opts.data=body;}
 const r=await a.ctx.request.fetch(u.href,opts);
 if(!expected.includes(r.status()))console.log('QA_PHY06_HTTP_REJECT '+m+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status());
 need(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());if(expected.some(x=>x>=400)){result.negative++;return r.status();}return r;
}
const get=async(a,p)=>data(await req(a,'GET',p));
const post=async(a,p,b)=>data(await req(a,'POST',p,b));
const put=async(a,p,b)=>data(await req(a,'PUT',p,b));
const deny=async(a,m,p,b)=>req(a,m,p,b,[400,401,403,404,409,422]);
const hash=b=>createHash('sha256').update(b).digest('hex');
const base=t=>'/api/empresas/'+t.empresa+'/activos-fijos';
const fp=(t,a,kind)=>'/api/activos-fijos/'+a.id+'/'+kind+'/empresas/'+t.empresa;
function pdf(){const lines=['%PDF-1.4\n'];const offsets=[0];const stream='BT /F1 12 Tf 30 100 Td (QA synthetic patrimonial document) Tj ET\n';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];for(let i=0;i<objects.length;i++){offsets.push(lines.join('').length);lines.push((i+1)+' 0 obj\n'+objects[i]+'\nendobj\n');}const x=lines.join('').length;lines.push('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n');return Buffer.from(lines.join(''));}
const id=()=>randomUUID().replace(/-/g,'');
async function capturar(page,name,w){
 await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
 const good=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');c.font='24px "Material Icons"';return [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded')&&c.measureText('folder_open').width<28&&document.documentElement.scrollWidth-innerWidth<=2;});
 need(good,'VISUAL_FONT_OR_OVERFLOW');
 await page.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);await page.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});result.visual++;
}

const dia=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Tegucigalpa',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const diaAnterior=()=>new Date(Date.now()-3*86400000).toISOString().slice(0,10);
const fechaSiguiente=()=>new Date(Date.now()+30*86400000).toISOString().slice(0,10);
const ciclo=(t,a)=>base(t)+'/'+a.id+'/ciclo';
const form=(id)=>{const f=new FormData();f.append('Id',id);f.append('Nombre','Evidencia de evento QA');f.append('Tipo','5');f.append('RetencionDias','0');f.append('Archivo',new File([pdf()],'evento.pdf',{type:'application/pdf'}));return f};
async function create(a,k){
 const t=a.t,p=base(t);const tipo=await post(a,p+'/tipos',{codigo:'VEH',nombre:'Flota QA '+k,clase:1,exigeSerie:true,exigePlaca:true,version:0});
 need(pos(tipo.id)&&tipo.empresaId===t.empresa,'CATEGORY');typeIds.add(tipo.id);
 const entrada={tipoId:tipo.id,codigo:'AF-01',nombre:'Activo ciclo '+k,serie:'CICLO-SERIE',placa:'CICLO-PLACA',fechaAdquisicion:diaAnterior(),valorAdquisicion:200,condicion:2,sucursalId:t['1'].sucursal,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,custodioUsuarioId:t.usuario,garantiaHasta:null,compraId:null,referenciaOrigen:'QA-REFERENCIA-'+k,descripcion:mark,version:0};
 const asset=await post(a,p,entrada);assetIds.add(asset.id);need(asset.empresaId===t.empresa&&asset.compraId===null&&asset.moneda===(k==='A'?'HNL':'USD'),'ASSET_CREATED');result.assets++;
 const id=randomUUID().replaceAll('-','');docIds.add(id);const d=await post(a,fp(t,asset,'documentos'),form(id));need(d.estado===1&&d.id===id&&d.empresaId===t.empresa&&d.activoFijoId===asset.id,'PRIVATE_EVIDENCE');
 const file=await req(a,'GET',fp(t,asset,'documentos')+'/'+id+'/archivo');need(hash(await file.body())===hash(pdf())&&(file.headers()['cache-control']||'').includes('private'),'PRIVATE_EVIDENCE_HASH');result.documents++;
 return {asset,tipo,entrada,doc:d};
}
const ev=(version,tipo,fields={})=>({operacionId:id(),version,tipo,fecha:dia(),motivo:'Evento patrimonial sintético QA',sucursalId:null,almacenId:null,ubicacionAlmacenId:null,custodioUsuarioId:null,condicion:null,garantiaHasta:null,kilometros:null,horas:null,proximaFecha:null,proximosKilometros:null,proximasHoras:null,costo:null,documentoId:null,...fields});
async function event(a,x,d){
 const e=await post(a,ciclo(a.t,x.asset)+(d.tipo===10?'/disposicion':'/eventos'),d);
 need(e.empresaId===a.t.empresa&&e.activoFijoId===x.asset.id&&e.versionOrigen===d.version&&e.versionResultado===d.version+1,'EVENT_SCOPE_VERSION');
 if(a.k==='companyA')result.eventsA++;else result.eventsB++;return e;
}
async function programarUI(a,x,version){
 const p=a.p;step('UI_LIST');await p.setViewportSize({width:390,height:900});await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
 await p.getByText('AF-01',{exact:true}).waitFor({timeout:60000});step('UI_DETAIL');await p.getByRole('button',{name:'Consultar activo',exact:true}).click();
 await p.getByRole('heading',{name:'Ciclo de vida y mantenimiento',exact:true}).waitFor({timeout:60000});step('UI_EVENT_SELECT');
 const sel=p.locator('app-activo-ciclo .acciones-evento select');await sel.waitFor({state:'visible',timeout:60000});
 await sel.selectOption({label:'Programar mantenimiento'});need(await sel.locator('option:checked').innerText()==='Programar mantenimiento','UI_EVENT_TYPE');
 step('UI_PREPARE');await p.getByRole('button',{name:'Preparar evento patrimonial',exact:true}).click();
 step('UI_FIELDS');await p.locator('input[name="fechaEvento"]').fill(dia());await p.locator('textarea[name="motivoEvento"]').fill('Programación QA desde interfaz');
 await p.locator('input[name="kmEvento"]').fill('10');await p.locator('input[name="kmProximo"]').fill('20');
 step('UI_CAPTURE');await capturar(p,'companyA-programar-formulario-390',390);
 autorizadoUI={path:ciclo(a.t,x.asset)+'/eventos',version};
 const autorizadoRuta=ciclo(a.t,x.asset)+'/eventos';
 const response=p.waitForResponse(r=>new URL(r.url()).pathname===autorizadoRuta&&r.request().method()==='POST',{timeout:60000});
 step('UI_SAVE');await p.getByRole('button',{name:'Guardar evento patrimonial',exact:true}).click();
 step('UI_CONFIRM');await p.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 step('UI_RESPONSE');const e=await data(await response);need(!autorizadoUI&&e.tipo===7&&e.empresaId===a.t.empresa&&e.activoFijoId===x.asset.id&&e.versionResultado===version+1,'UI_PROGRAMMING');
 result.eventsA++;result.uiMutation=true;return e;
}
async function history(a,x){return (await get(a,ciclo(a.t,x.asset)+'/historial?pagina=1&tamano=20')).items}
async function opVisual(a,x,detail,full){
 const p=a.p;await p.setViewportSize({width:390,height:900});await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
 await p.getByText('AF-01',{exact:true}).waitFor({timeout:60000});await p.getByRole('button',{name:'Consultar activo',exact:true}).click();
 await p.getByRole('heading',{name:'Ciclo de vida y mantenimiento',exact:true}).waitFor({timeout:60000});
 await p.getByRole('heading',{name:'Historial de eventos',exact:true}).waitFor({timeout:60000});
 if(detail==='disposed')await p.getByText('Dispuesto',{exact:true}).first().waitFor({timeout:60000});
 if(a.k==='readerA')need(await p.getByRole('button',{name:'Preparar evento patrimonial',exact:true}).count()===0,'UI_READER_ONLY');
 if(detail==='disposed')need(await p.getByRole('button',{name:'Preparar evento patrimonial',exact:true}).count()===0,'UI_DISPOSED');
 const ws=full?[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]:[a.k==='companyB'?1280:390];
 for(const w of ws){await p.setViewportSize({width:w,height:900});await capturar(p,a.k+'-'+detail+'-'+w,w);}
}
(async()=>{let browser;try{
 await health();result.preflight=true;step('PREFLIGHT');browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const a=await login(browser,'companyA'),b=await login(browser,'companyB'),reader=await login(browser,'readerA');
 step('RESUME_EXACT_EXISTING_FIXTURE');
 async function leerExistente(actor,k){
  const pagina=await get(actor,base(actor.t));need(pagina.totalCount===1&&pagina.items.length===1,'RESUME_ASSET_COUNT');
  const asset=pagina.items[0];need(asset.codigo==='AF-01'&&asset.empresaId===actor.t.empresa&&asset.descripcion===mark&&asset.compraId===null&&asset.moneda===(k==='A'?'HNL':'USD'),'RESUME_ASSET_OWNER');
  assetIds.add(asset.id);typeIds.add(asset.tipoId);
  const docs=await get(actor,fp(actor.t,asset,'documentos'));need(docs.length===1,'RESUME_DOCUMENT_COUNT');
  const doc=docs[0];need(doc.empresaId===actor.t.empresa&&doc.activoFijoId===asset.id&&doc.estado===1&&doc.nombre==='Evidencia de evento QA','RESUME_DOCUMENT_OWNER');docIds.add(doc.id);
  return {asset,doc};
 }
 const x=await leerExistente(a,'A'),y=await leerExistente(b,'B');
 const ap=ciclo(a.t,x.asset),bp=ciclo(b.t,y.asset);
 const anterior=await history(a,x),anteriorB=await history(b,y);need(anterior.length===3&&anteriorB.length===0&&anterior.map(v=>v.tipo).join(',')==='4,2,1'&&anterior.map(v=>v.versionResultado).join(',')==='4,3,2'&&x.asset.version===4&&y.asset.version===1&&anterior.every(v=>v.empresaId===a.t.empresa&&v.activoFijoId===x.asset.id),'RESUME_PRIOR_HISTORY');
 result.resumed={assets:2,documents:2,eventsA:3,negative:12,priorRun:52527696041,priorArtifactSha256:'af38133727e6affbb361dc444b78d997c040bc090c6ae5d121c948d2d411b5a8'};
 let e=anterior[0];step('RESUME_PRIOR_HISTORY_CONFIRMED');
 e=await programarUI(a,x,e.versionResultado);
 need(!(await get(a,ap)).mantenimientoVencido,'NO_EARLY_ALERT');
 const r1=ev(e.versionResultado,3,{kilometros:20,condicion:2,documentoId:x.doc.id});
 const r2=ev(e.versionResultado,3,{kilometros:21,condicion:2,documentoId:x.doc.id});
 const rr=await Promise.all([a.ctx.request.post(ADMIN+ap+'/eventos',{data:r1,headers:a.headers,failOnStatusCode:false,maxRedirects:0}),a.ctx.request.post(ADMIN+ap+'/eventos',{data:r2,headers:a.headers,failOnStatusCode:false,maxRedirects:0})]);
 need(rr.filter(r=>[200,201].includes(r.status())).length===1&&rr.filter(r=>r.status()===409).length===1,'CONCURRENCY');result.eventsA++;result.negative++;
 e=await data(rr.find(r=>[200,201].includes(r.status())));
 need((await get(a,ap)).mantenimientoVencido,'DUE_ALERT');
 await deny(a,'POST',ap+'/eventos',ev(e.versionResultado,3,{kilometros:5,condicion:2,documentoId:x.doc.id}));
 e=await event(a,x,ev(e.versionResultado,5));
 await deny(a,'POST',ap+'/disposicion',ev(e.versionResultado,10,{documentoId:x.doc.id}));
 await deny(a,'POST',base(a.t)+'/'+x.asset.id+'/desactivar',{version:e.versionResultado});result.dependencyBlocked=true;
 e=await event(a,x,ev(e.versionResultado,6,{documentoId:x.doc.id,costo:12.34,condicion:1}));need(e.costo===12.34&&e.moneda==='HNL','DECLARATIVE_COST');
 e=await event(a,x,ev(e.versionResultado,8));
 e=await event(a,x,ev(e.versionResultado,9,{documentoId:x.doc.id,proximaFecha:fechaSiguiente()}));need(!(await get(a,ap)).mantenimientoVencido,'RESCHEDULE_ALERT');
 const eb=await event(b,y,ev(y.asset.version,3,{condicion:2,documentoId:y.doc.id,kilometros:5}));need(eb.moneda==='USD','OTHER_TENANT_MONEY');
 step('ALL_TRANSITIONS_EXCEPT_DISPOSAL');
 await opVisual(a,x,'operativo',false);
 e=await event(a,x,ev(e.versionResultado,10,{documentoId:x.doc.id}));need(e.proyeccionNueva.estado===4&&!e.fichaNueva.activo,'DISPOSAL');
 await deny(a,'POST',base(a.t)+'/'+x.asset.id+'/activar',{version:e.versionResultado});await deny(a,'POST',ap+'/eventos',ev(e.versionResultado,5));
 const all=await history(a,x),allB=await history(b,y);need(all.length===10&&allB.length===1&&all[0].tipo===10&&all[9].tipo===1&&all.every(v=>v.empresaId===a.t.empresa&&v.activoFijoId===x.asset.id),'HISTORICAL_REPLAY');
 need((await history(reader,x)).length===10,'READER_HISTORY');result.readerReadOnly=true;
 await opVisual(a,x,'disposed',true);await opVisual(b,y,'activo',false);await opVisual(reader,x,'disposed',false);
 // Retire only the synthetic zero-retention evidence; event metadata must remain readable.
 const ra=await post(a,fp(a.t,x.asset,'documentos')+'/'+x.doc.id+'/retirar',{}),rb=await post(b,fp(b.t,y.asset,'documentos')+'/'+y.doc.id+'/retirar',{});
 need(ra.estado===3&&rb.estado===3,'RETIRED_EVIDENCE');need((await history(a,x)).some(v=>v.documentoId===x.doc.id&&v.documentoNombre==='Evidencia de evento QA'),'HISTORIC_DOCUMENT_META');
 result.historyPreserved=true;await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY06_FAILURE '+checkpoint+' '+stage(e));if(browser&&checkpoint.startsWith('UI_')){try{const pages=browser.contexts()[0]?.pages()??[];if(pages.length){const p=pages[0];console.log('QA_PHY06_UI_DIAG '+JSON.stringify(await p.evaluate(()=>({path:location.pathname,cycle:!!document.querySelector('app-activo-ciclo'),select:!!document.querySelector('app-activo-ciclo .acciones-evento select'),fields:!!document.querySelector('input[name=fechaEvento]'),alerts:document.querySelectorAll('app-activo-ciclo [role=alert]').length}))));await p.screenshot({path:out+'/diagnostico-ui-sintetico.png',fullPage:true});}}catch{}}process.exitCode=1;}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
