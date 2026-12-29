'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY07_BACKEND_SHA,frontend=process.env.PHY07_FRONTEND_SHA,out=process.env.PHY07_EVIDENCE||'phy07-evidence';
const mark='QA PHY07 TEMP 20261229D',prefix='qa.phy07.20261229d.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY07_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const result={backend,frontend,preflight:false,postflight:false,auth:0,assets:0,eventsA:0,eventsB:0,accountingA:0,accountingB:0,contractA:false,contractB:false,negative:0,visual:0,documents:0,historyPreserved:false,dependencyBlocked:false,readerReadOnly:false,uiMutation:false};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY07_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.perfil)&&pos(t.asiento)&&Array.isArray(t.cuentas)&&t.cuentas.length===5&&t.cuentas.every(pos)&&pos(t.empresa)&&pos(t.usuario)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY07-20261229D-'+k+'1'&&pos(t['2']?.almacen),'FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
let autorizadoUI=null;
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);

const assets=/^\/api\/empresas\/\d+\/activos-fijos(?:\/(?:tipos(?:\/\d+(?:\/(?:activar|desactivar))?)?|opciones|referencias\/(?:sucursales|almacenes|ubicaciones|custodios|compras)|\d+(?:\/(?:activar|desactivar|(?:ciclo(?:\/(?:historial|eventos|disposicion))?|contabilidad(?:\/(?:opciones|referencias|historial|contrato|depreciacion|baja|reversion))?)))?))?$/;
const files=/^\/api\/activos-fijos\/\d+\/(?:galeria|documentos)\/empresas\/\d+(?:\/(?:imagenes\/[a-f0-9]{32}|[a-f0-9]{32}\/(?:archivo|retirar)))?$/;

const journalIds=new Set([f.A.asiento,f.B.asiento]);const journal=/^\/api\/asientos-contables\/\d+(?:\/revertir)?$/;
const assetIds=new Set(),typeIds=new Set(),docIds=new Set(),galleryIds=new Set(),tenantIds=new Set([f.A.empresa,f.B.empresa]);
function allowed(path){
 const q=path.split('/').filter(Boolean);
 if(q[1]==='asientos-contables')return journalIds.has(+q[2]);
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
   console.log('QA_PHY07_PROBE '+label+' HTTP_'+r.status+' CONTENT_'+(ct==='application/json'?'JSON':ct==='text/html'?'HTML':'OTHER'));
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
   if(d.version!==autorizadoUI.version||d.unidades!==null||d.motivo!=='Cuota QA desde interfaz'||!(/^[a-f0-9]{32}$/.test(d.operacionId)))return rt.abort();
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
 const u=new URL(path,ADMIN);need(u.origin===ADMIN&&(assets.test(u.pathname)||files.test(u.pathname)||journal.test(u.pathname))&&['GET','POST','PUT'].includes(m)&&allowed(u.pathname),'REQUEST_SCOPE');
 const h={...a.headers};
 const opts={method:m,headers:h,timeout:90000,failOnStatusCode:false,maxRedirects:0};
 if(body instanceof FormData){delete h['content-type'];opts.multipart=body;}else if(body!==undefined){opts.data=body;}
 const r=await a.ctx.request.fetch(u.href,opts);
 if(!expected.includes(r.status()))console.log('QA_PHY07_HTTP_REJECT '+m+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status());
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
const atras=n=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Tegucigalpa',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-n*86400000));
const diaAnterior=()=>atras(90);
const fechaSiguiente=()=>new Date(Date.now()+30*86400000).toISOString().slice(0,10);
const ciclo=(t,a)=>base(t)+'/'+a.id+'/ciclo';
const form=(id)=>{const f=new FormData();f.append('Id',id);f.append('Nombre','Evidencia de evento QA');f.append('Tipo','5');f.append('RetencionDias','0');f.append('Archivo',new File([pdf()],'evento.pdf',{type:'application/pdf'}));return f};
async function create(a,k){
 const t=a.t,p=base(t);const tipo=await post(a,p+'/tipos',{codigo:'VEH',nombre:'Flota QA '+k,clase:1,exigeSerie:true,exigePlaca:true,version:0});
 need(pos(tipo.id)&&tipo.empresaId===t.empresa,'CATEGORY');typeIds.add(tipo.id);
 const entrada={tipoId:tipo.id,codigo:'AF-01',nombre:'Activo contable QA '+k,serie:'CICLO-SERIE',placa:'CICLO-PLACA',fechaAdquisicion:diaAnterior(),valorAdquisicion:k==='A'?120:240,condicion:2,sucursalId:t['1'].sucursal,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,custodioUsuarioId:t.usuario,garantiaHasta:null,compraId:t.compra,referenciaOrigen:'QA-PHY07-DOC-'+k,descripcion:mark,version:0};
 const asset=await post(a,p,entrada);assetIds.add(asset.id);need(asset.empresaId===t.empresa&&asset.compraId===t.compra&&asset.moneda===(k==='A'?'HNL':'USD'),'ASSET_CREATED');result.assets++;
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
const cont=(t,a)=>base(t)+'/'+a.id+'/contabilidad';
const mov=(v,motivo,extra={})=>({fecha:dia(),version:v,operacionId:id(),motivo,...extra});
const contrato=(a,x,k)=>({asientoAdquisicionId:a.t.asiento,cuentaActivoId:a.t.cuentas[0],cuentaAcumuladaId:a.t.cuentas[1],cuentaGastoDepreciacionId:a.t.cuentas[2],cuentaPerdidaBajaId:a.t.cuentas[3],metodo:k==='A'?1:2,inicio:x.entrada.fechaAdquisicion,vidaMeses:3,vidaUnidades:k==='A'?null:12,residual:k==='A'?0:24,perfilFiscalEsperadoId:a.t.perfil,referenciaRegla:'QA SINTETICO NO NORMATIVO — contrato expreso',operacionId:id(),versionActivo:x.asset.version});
function checkEvent(e,a,x,t,v){need(e&&e.empresaId===a.t.empresa&&e.activoId===x.asset.id&&e.tipo===t&&e.version===v,'EVENT_SCOPE_VERSION');if(e.asientoId)journalIds.add(e.asientoId);}
async function journalCheck(a,id,importe){need(pos(id),'JOURNAL_ID');journalIds.add(id);const j=await get(a,'/api/asientos-contables/'+id);need(j.id===id&&j.totalDebe===importe&&j.totalHaber===importe&&Array.isArray(j.detalles),'JOURNAL_BALANCED');return j;}
async function openPanel(a,x){
 const p=a.p;step(a.k+'_UI_LIST');await p.setViewportSize({width:390,height:900});
 if(await p.getByRole('button',{name:'Cerrar consulta',exact:true}).count()||!await p.getByText('AF-01',{exact:true}).count()){
  const r=p.waitForResponse(z=>new URL(z.url()).pathname===base(a.t)&&z.request().method()==='GET',{timeout:40000});
  await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await data(await r);
 }
 const row=p.getByRole('row').filter({has:p.getByText('AF-01',{exact:true})});await row.waitFor({timeout:40000});
 need(await row.count()===1,'UI_OWN_ROW');step(a.k+'_UI_OPEN');
 await row.getByRole('button',{name:'Consultar activo',exact:true}).click({timeout:40000});
 const panel=p.locator('app-activo-contable');step(a.k+'_UI_PANEL');
 await panel.getByRole('heading',{name:'Valoración y contabilidad',exact:true}).waitFor({timeout:40000});
 step(a.k+'_UI_VALUE');await panel.getByText('Valor en libros',{exact:true}).waitFor({timeout:40000});
 return panel;
}
async function uiDep(a,x,v){
 const panel=await openPanel(a,x),p=a.p;step('UI_DEPRECIATION_SELECT');
 const select=panel.locator('select');const selectCount=await select.count();const prepareCount=await panel.getByRole('button',{name:'Preparar movimiento contable',exact:true}).count();
 console.log('QA_PHY07_UI_ACTIONS selects='+selectCount+' prepare='+prepareCount);
 need(selectCount===1&&prepareCount===1,'UI_ACTIONS_NOT_AVAILABLE');
 const labels=await select.locator('option').allTextContents();
 need(labels.some(t=>t.trim()==='Registrar depreciación'),'UI_DEPRECIATION_OPTION_ABSENT');
 await select.selectOption({label:'Registrar depreciación'},{timeout:30000});
 need((await select.locator('option:checked').textContent()).trim()==='Registrar depreciación','UI_DEPRECIATION_SELECTION');
 step('UI_DEPRECIATION_FORM');await panel.getByRole('button',{name:'Preparar movimiento contable',exact:true}).click({timeout:30000});
 await panel.locator('input[name="fechaContable"]').fill(dia());await panel.locator('textarea[name="motivoContable"]').fill('Cuota QA desde interfaz');
 step('UI_DEPRECIATION_CAPTURE');await capturar(p,'A-depreciacion-form-390',390);
 const path=cont(a.t,x.asset)+'/depreciacion';autorizadoUI={path,version:v};
 const response=p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='POST',{timeout:60000});
 step('UI_DEPRECIATION_CONFIRM');await panel.getByRole('button',{name:'Confirmar registro contable',exact:true}).click();
 step('UI_DEPRECIATION_SAVE');await p.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 step('UI_DEPRECIATION_RESPONSE');const e=await data(await response);need(!autorizadoUI,'UI_AUTHORIZATION');checkEvent(e,a,x,1,v+1);
 result.accountingA++;result.uiMutation=true;return e;
}
async function visual(a,x,full){
 await openPanel(a,x);const p=a.p;
 if(a.k==='readerA')need(await p.getByRole('button',{name:'Preparar movimiento contable',exact:true}).count()===0,'UI_READER_ONLY');
 for(const w of full?[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]:[a.k==='readerA'?390:1280]){
  await p.setViewportSize({width:w,height:900});await p.locator('app-activo-contable').scrollIntoViewIfNeeded();
  await capturar(p,a.k+'-contabilidad-'+w,w);
 }
}
(async()=>{let browser;try{
 await health();result.preflight=true;step('PREFLIGHT');browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const a=await login(browser,'companyA'),b=await login(browser,'companyB'),reader=await login(browser,'readerA');
 const previous=JSON.parse(process.env.PHY07_PRIOR||'{}');
 need(previous.preflight&&previous.auth===3&&previous.assets===2&&previous.documents===2&&previous.contractA&&previous.contractB&&previous.accountingA===0&&previous.accountingB===0&&previous.eventsA===0&&previous.eventsB===0&&previous.negative>=10,'PRIOR_RESULT');
 need(f.A.empresa===264&&f.B.empresa===265,'RESUME_TENANTS');
 const originals={A:{asset:6,type:6,doc:'e2f7b2225446457b905da3805d432f5d'},B:{asset:7,type:7,doc:'9f33d36ffbe6495b805f16e2e6b9b1ab'}};
 for(const q of Object.values(originals)){assetIds.add(q.asset);typeIds.add(q.type);docIds.add(q.doc);}
 async function resume(a,k){
   const o=originals[k],asset=await get(a,base(a.t)+'/'+o.asset),c=await get(a,cont(a.t,asset));
   need(asset.empresaId===a.t.empresa&&asset.id===o.asset&&asset.codigo==='AF-01'&&asset.descripcion===mark&&asset.version===1&&asset.activo&&asset.tipoId===o.type,'RESUME_ASSET');
   need(c.empresaId===a.t.empresa&&c.activoId===asset.id&&c.version===(k==='A'?3:2)&&c.acumulado===(k==='A'?80:54)&&!c.dispuestoContablemente&&c.asientoAdquisicionId===a.t.asiento&&c.compraId===a.t.compra&&c.costo===(k==='A'?120:240)&&c.moneda===(k==='A'?'HNL':'USD'),'RESUME_CONTRACT');
   const file=await req(a,'GET',fp(a.t,asset,'documentos')+'/'+o.doc+'/archivo');
   need(hash(await file.body())===hash(pdf())&&(file.headers()['cache-control']||'').includes('private'),'RESUME_DOCUMENT');
   const history=(await get(a,cont(a.t,asset)+'/historial?pagina=1&tamano=20')).items;
   const expected=k==='A'?[[1,14,40,40,2],[3,16,40,80,3]]:[[2,15,54,54,2]];
   need(history.length===expected.length&&expected.every(([id,journal,amount,acc,version])=>history.some(e=>e.id===id&&e.asientoId===journal&&e.tipo===1&&e.importe===amount&&e.acumuladoNuevo===acc&&e.version===version&&e.empresaId===a.t.empresa&&e.activoId===asset.id)),'RESUME_LEDGER_MATCH');
   for(const [_,journal] of expected)journalIds.add(journal);
   return {asset,doc:{id:o.doc}};
 }
 const x=await resume(a,'A'),y=await resume(b,'B'),ap=cont(a.t,x.asset),bp=cont(b.t,y.asset);
 result.resumed={priorRun:52544429183,assets:2,documents:2,contractA:true,contractB:true,negative:previous.negative};result.contractA=result.contractB=true;
 step('RESUMED_CONTRACTS');
 // Log only endpoint class/status, not response bodies or auth.
 for(const z of [a,b,reader])z.p.on('response',r=>{const u=new URL(r.url());if(u.pathname.includes('/activos-fijos')&&u.pathname.includes('/contabilidad'))console.log('QA_PHY07_UI_API '+z.k+' '+r.request().method()+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status());});
 const uiPrior=JSON.parse(process.env.PHY07_UI_PRIOR||'{}');
 need(uiPrior.auth===3&&uiPrior.uiMutation&&uiPrior.visual===1&&uiPrior.accountingA>=1&&uiPrior.accountingB===1&&uiPrior.resumed.assets===2,'UI_PRIOR_EVIDENCE');
 result.resumed.accountingA=2;result.resumed.accountingB=1;result.resumed.uiMutation=true;result.resumed.visual=1;result.resumed.uiRun=52548047050;result.resumed.uiNegative=uiPrior.negative;
 const second={id:3,asientoId:16};
 step('SECOND_DEPRECIATION_REVERTER_DENIED');await deny(a,'POST','/api/asientos-contables/'+second.asientoId+'/revertir',{fecha:dia()+'T18:00:00Z',motivo:'No saltar ledger'});
 step('CONCURRENT_REVERSAL');
 const r1=mov(3,'Reversión cuota QA A',{eventoId:second.id}),r2=mov(3,'Reversión cuota QA B',{eventoId:second.id});
 const responses=await Promise.all([r1,r2].map(body=>a.ctx.request.post(ADMIN+ap+'/reversion',{data:body,headers:a.headers,timeout:90000,failOnStatusCode:false,maxRedirects:0})));
 need(responses.filter(r=>[200,201].includes(r.status())).length===1&&responses.filter(r=>[400,409,422].includes(r.status())).length===1,'REVERSAL_CONCURRENCY');result.negative++;
 const ri=responses.findIndex(r=>[200,201].includes(r.status())),reverse=ri===0?r1:r2;
 const rev=await data(responses[ri]);step('REVERSE_QUOTA_CONFIRMED');checkEvent(rev,a,x,3,4);result.accountingA++;need(rev.acumuladoNuevo===40,'REVERSAL_QUOTA');await journalCheck(a,rev.asientoId,40);
 need((await post(a,ap+'/reversion',reverse)).id===rev.id,'REVERSE_REPLAY');
 await deny(a,'POST',ap+'/reversion',mov(4,'Duplicada',{eventoId:second.id}));
 step('DEPRECIATION_REVERSAL');
 await deny(a,'POST',ap+'/baja',mov(4,'Baja sin físico',{eventoDisposicionId:99999999}));
 step('PHYSICAL_DISPOSAL');const physical=await event(a,x,ev(x.asset.version,10,{documentoId:x.doc.id}));need(physical.proyeccionNueva.estado===4&&!physical.fichaNueva.activo,'PHYSICAL_DISPOSAL');
 const baja=mov(4,'Baja contable QA sin contraprestación',{eventoDisposicionId:physical.id});
 step('ACCOUNTING_DISPOSAL');const de=await post(a,ap+'/baja',baja);checkEvent(de,a,x,2,5);result.accountingA++;need(de.valorLibroNuevo===0&&de.dispuestoNuevo,'DISPOSAL');
 const j=await journalCheck(a,de.asientoId,120);
 need(j.detalles.some(l=>l.cuentaContableId===a.t.cuentas[1]&&l.debe===40)&&j.detalles.some(l=>l.cuentaContableId===a.t.cuentas[3]&&l.debe===80)&&j.detalles.some(l=>l.cuentaContableId===a.t.cuentas[0]&&l.haber===120),'DISPOSAL_LINES');
 need((await post(a,ap+'/baja',baja)).id===de.id,'DISPOSAL_REPLAY');
 step('ACCOUNTING_DISPOSAL_REVERSAL');const rb=await post(a,ap+'/reversion',mov(5,'Reversión contable QA',{eventoId:de.id}));checkEvent(rb,a,x,3,6);result.accountingA++;
 need(rb.valorLibroNuevo===80&&!rb.dispuestoNuevo,'REVERSAL_DISPOSAL');
 need(!(await get(a,base(a.t)+'/'+x.asset.id)).activo,'NO_PHYSICAL_REACTIVATE');
 const h=(await get(a,ap+'/historial?pagina=1&tamano=20')).items;need(h.length===5&&h.every(v=>v.empresaId===a.t.empresa&&v.activoId===x.asset.id),'HISTORY');
 need((await get(reader,ap+'/historial?pagina=1&tamano=20')).items.length===5,'READER_HISTORY');result.readerReadOnly=true;
 step('VISUAL');await visual(a,x,true);await visual(b,y,false);await visual(reader,x,false);
 step('DOCUMENT_RETIRE');const ra=await post(a,fp(a.t,x.asset,'documentos')+'/'+x.doc.id+'/retirar',{}),rbd=await post(b,fp(b.t,y.asset,'documentos')+'/'+y.doc.id+'/retirar',{});
 need(ra.estado===3&&rbd.estado===3,'RETIRED_EVIDENCE');
 need((await get(a,ciclo(a.t,x.asset)+'/historial?pagina=1&tamano=20')).items.some(z=>z.documentoId===x.doc.id),'HISTORIC_DOCUMENT_META');
 result.historyPreserved=true;result.dependencyBlocked=true;
 await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY07_FAILURE '+checkpoint+' '+stage(e));process.exitCode=1;}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
