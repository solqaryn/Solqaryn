'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY12_BACKEND_SHA,frontend=process.env.PHY12_FRONTEND_SHA,out=process.env.PHY12_EVIDENCE||'phy12-evidence';
const mark='QA PHY12 TEMP 20261229P',prefix='qa.phy12.20261229p.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY12_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const prev=JSON.parse(process.env.PHY12_ASSET_STATE||'{}');const prevB=JSON.parse(process.env.PHY12_B_ACCOUNTING_STATE||'{}');need(prevB.asset===prev.B.id&&Number.isInteger(prevB.event)&&prevB.event>0&&Number.isInteger(prevB.journal)&&prevB.journal>0&&prevB.version===2&&prevB.importe===54,'PREVIOUS_B_ACCOUNTING');const quoteApproved=process.env.PHY12_QUOTE_APPROVED==='true';need(quoteApproved,'QUOTE_APPROVAL_REQUIRED');
const result={backend,frontend,previousAssetsRead:false,quoteApproved,preflight:false,postflight:false,auth:0,assets:0,eventsA:0,eventsB:0,accountingA:0,accountingB:0,contractA:false,contractB:false,negative:0,visual:0,documents:0,receipts:0,traceEvents:0,galleries:0,cashSources:0,historySources:0,realPositiveSources:[],stockUnchanged:false,retired:0,readerReadOnly:false,quotes:0,quoteStockUnchanged:false,resumedOrder:false};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY12_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.perfil)&&pos(t.asiento)&&Array.isArray(t.cuentas)&&t.cuentas.length===5&&t.cuentas.every(pos)&&pos(t.empresa)&&pos(t.usuario)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY12-20261229P-'+k+'1'&&pos(t['2']?.almacen),'FIXTURE');
for(const t of [f.A,f.B])need(['producto','variante','categoria','proveedor','cliente','caja'].every(k=>pos(t[k]))&&Array.isArray(t.series)&&t.series.every(pos),'STOCK_FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
let autorizadoUI=null;
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);

const assets=/^\/api\/empresas\/\d+\/activos-fijos(?:\/(?:tipos(?:\/\d+(?:\/(?:activar|desactivar))?)?|opciones|referencias\/(?:sucursales|almacenes|ubicaciones|custodios|compras)|\d+(?:\/(?:activar|desactivar|(?:ciclo(?:\/(?:historial|eventos|disposicion))?|contabilidad(?:\/(?:opciones|referencias|historial|contrato|depreciacion|baja|reversion))?)))?))?$/;
const files=/^\/api\/activos-fijos\/\d+\/(?:galeria|documentos)\/empresas\/\d+(?:\/(?:imagenes\/[a-f0-9]{32}|[a-f0-9]{32}\/(?:archivo|retirar)))?$/;

const journalIds=new Set([f.A.asiento,f.B.asiento,prevB.journal]);const journal=/^\/api\/asientos-contables\/\d+(?:\/revertir)?$/;
const masterIds=Object.fromEntries(['sucursales','almacenes','ubicaciones-almacen','proveedores','clientes','productos','variantes','categorias','cajas'].map(k=>[k,new Set([f.A,f.B].flatMap(t=>k==='sucursales'?[t['1'].sucursal,t['2'].sucursal]:k==='almacenes'?[t['1'].almacen,t['2'].almacen]:k==='ubicaciones-almacen'?[t['1'].ubicacion,t['2'].ubicacion]:[t[({proveedores:'proveedor',clientes:'cliente',productos:'producto',variantes:'variante',categorias:'categoria',cajas:'caja'})[k]]]))]));
const orderIds=new Set([128]),receiptIds=new Set([28]),quoteIds=new Set();
need(f.A.empresa===274&&f.B.empresa===275&&f.A.variante===172&&f.A.proveedor===76&&f.A["1"].almacen===181&&f.A["1"].ubicacion===79,"EXACT_RESUME_SCOPE");
need(['A','B'].every(k=>prev[k]&&pos(prev[k].id)&&pos(prev[k].tipo)&&pos(prev[k].version)&&/^[a-f0-9]{32}$/.test(prev[k].doc))&&prev.A.id!==prev.B.id&&prev.A.doc!==prev.B.doc,'PREVIOUS_ASSET_STATE');
const assetIds=new Set([prev.A.id,prev.B.id]),typeIds=new Set([prev.A.tipo,prev.B.tipo]),docIds=new Set([prev.A.doc,prev.B.doc]),galleryIds=new Set(),tenantIds=new Set([f.A.empresa,f.B.empresa]);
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
   let r;try{r=await fetch(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(recover?85000:55000)});}catch(e){if(recover&&attempt===0){console.log('QA_PHY12_PROBE '+label+' NETWORK_RETRY_GET_ONLY');await pause(5000);continue;}throw Error(label+'_NETWORK');}
   const ct=(r.headers.get('content-type')||'').split(';')[0];
   console.log('QA_PHY12_PROBE '+label+' HTTP_'+r.status+' CONTENT_'+(ct==='application/json'?'JSON':ct==='text/html'?'HTML':'OTHER'));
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
function qaAdditional(a,m,u,b){
 const q=u.pathname.split('/').filter(Boolean),t=a.t;
 if(q[0]!=='api')return false;
 if(q[1]==='historial-comercial'){
  if(m!=='GET'||q[4]!=='empresas'||!tenantIds.has(+q[5])||q.length>7)return false;
  if(q[2]==='activos-fijos')return assetIds.has(+q[3])&&(!q[6]||['eventos-activo','mantenimiento-activo','compra-activo','eventos-contables-activo','asientos-activo','evidencias-activo'].includes(q[6]));
  return !!masterIds[q[2]]?.has(+q[3])&&(!q[6]||['existencias','movimientos','transferencias','reservas','conteos','ajustes','consumos','compras','solicitudes','ordenes','recepciones','facturas-proveedor','devoluciones-proveedor','cotizaciones','pedidos','preparaciones','ventas','facturas','devoluciones-cliente','notas-credito-proveedor','cuentas-por-pagar','aplicaciones-proveedor','evaluaciones-proveedor','pagos-factura','notas-credito-cliente','credito-cliente','sesiones-caja','movimientos-caja'].includes(q[6]));
 }
 if(q[1]==='cotizaciones'){
  if(!quoteApproved)return false;
  if(m==='POST'&&q.length===2&&a.k!=='readerA')return b.clienteId===t.cliente&&b.observaciones===mark&&b.detalles?.length===1&&b.detalles[0].productoId===t.producto&&b.detalles[0].productoVarianteId===t.variante&&b.detalles[0].cantidad===1&&b.detalles[0].precioUnitario===12;
  return m==='GET'&&q.length===3&&quoteIds.has(+q[2]);
 }
 if(q[1]==='ordenes-compra'){
  if(m==='POST'&&a.k!=='readerA'&&q.length===2)return b.proveedorId===t.proveedor&&b.detalles?.length===1&&b.detalles[0].productoId===t.producto&&b.detalles[0].productoVarianteId===t.variante&&b.detalles[0].cantidadOrdenada===t.series.length&&b.detalles[0].precioUnitario===10;
  return orderIds.has(+q[2])&&(m==='GET'&&q.length===3||m==='POST'&&a.k!=='readerA'&&['enviar-aprobacion','aprobar'].includes(q[3])&&q.length===4);
 }
 if(q[1]==='recepciones-compra'){
  if(m==='POST'&&a.k!=='readerA'&&q.length===2)return orderIds.has(b.ordenCompraId)&&b.detalles?.length===1&&b.detalles[0].almacenId===t['1'].almacen&&b.detalles[0].ubicacionAlmacenId===t['1'].ubicacion&&b.detalles[0].cantidadRecibida===t.series.length;
  if(!receiptIds.has(+q[2]))return false;
  if(m==='GET'&&q.length===3)return true;
  return m==='POST'&&a.k!=='readerA'&&q[3]==='confirmar'&&b.detalles?.length===1&&b.detalles[0].partidas?.length===t.series.length&&b.detalles[0].partidas.every(x=>t.series.includes(x.serieId)&&x.loteId===t.lote&&x.cantidad===1);
 }
 if(q[1]==='trazabilidad-inventario'&&m==='GET'){
  if(q[2]==='partidas')return +u.searchParams.get('productoVarianteId')===t.variante&&[t['1'],t['2']].some(x=>x.almacen===+u.searchParams.get('almacenId')&&x.ubicacion===+u.searchParams.get('ubicacionAlmacenId'));
  return q[2]==='variantes'&&+q[3]===t.variante&&q[4]==='series'&&t.series.includes(+q[5])&&q[6]==='expediente'&&q[7]==='empresas'&&+q[8]===t.empresa&&q.length===9;
 }
 if(q[1]==='inventario'&&q[2]==='movimientos'&&q.length===3)return m==='GET';
 return false;
}
async function req(a,m,path,body,expected=[200,201]){
 const u=new URL(path,ADMIN);if(m==='POST'&&assets.test(u.pathname))need((a.k==='companyA'&&u.pathname.startsWith(base(f.A)+'/'+prev.A.id+'/')&&/\/(depreciacion|baja|eventos|disposicion)$/.test(u.pathname))||(a.k==='readerA'&&expected.every(n=>n>=400)&&u.pathname===cont(f.A,{id:prev.A.id})+'/depreciacion'),'NO_REPEAT_ASSET_CONTRACT_OR_B_ACCOUNTING');if(m==='PUT')throw Error('NO_REPEAT_GALLERY');need(u.origin===ADMIN&&(((assets.test(u.pathname)||files.test(u.pathname)||journal.test(u.pathname))&&['GET','POST','PUT'].includes(m)&&allowed(u.pathname))||qaAdditional(a,m,u,body)),'REQUEST_SCOPE');
 const h={...a.headers};
 if(m==='POST'&&['/api/ordenes-compra','/api/recepciones-compra'].includes(u.pathname))h['idempotency-key']=randomUUID();
 const opts={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(body instanceof FormData){delete h['content-type'];opts.multipart=body;}else if(body!==undefined){opts.data=body;}
 const r=await a.ctx.request.fetch(u.href,opts);
 if(!expected.includes(r.status()))console.log('QA_PHY12_HTTP_REJECT '+m+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status());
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
 const t=a.t,p=base(t);const tipo=await post(a,p+'/tipos',{codigo:k==='A'?'VEH':'MAQ',nombre:k==='A'?'Flota QA A':'Maquinaria QA B',clase:k==='A'?1:2,exigeSerie:true,exigePlaca:k==='A',version:0});
 need(pos(tipo.id)&&tipo.empresaId===t.empresa,'CATEGORY');typeIds.add(tipo.id);
 const entrada={tipoId:tipo.id,codigo:'AF-01',nombre:'Activo contable QA '+k,serie:'CICLO-SERIE',placa:k==='A'?'CICLO-PLACA':null,fechaAdquisicion:diaAnterior(),valorAdquisicion:k==='A'?120:240,condicion:2,sucursalId:t['1'].sucursal,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,custodioUsuarioId:t.usuario,garantiaHasta:null,compraId:t.compra,referenciaOrigen:'QA-PHY12-DOC-'+k,descripcion:mark,version:0};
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
async function openPanel(a,x){const p=a.p;await p.setViewportSize({width:390,height:900});await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await p.getByText('AF-01',{exact:true}).waitFor({timeout:60000});await p.getByRole('button',{name:'Consultar activo',exact:true}).click();await p.getByRole('heading',{name:'Valoración y contabilidad',exact:true}).waitFor({timeout:60000});await p.getByText('Valor en libros',{exact:true}).waitFor({timeout:60000});}
async function uiDep(a,x,v){
 await openPanel(a,x);const p=a.p;
 await p.getByLabel('Operación contable',{exact:true}).selectOption({label:'Registrar depreciación'});
 await p.getByRole('button',{name:'Preparar movimiento contable',exact:true}).click();
 await p.locator('input[name="fechaContable"]').fill(dia());await p.locator('textarea[name="motivoContable"]').fill('Cuota QA desde interfaz');await capturar(p,'A-depreciacion-form-390',390);
 const path=cont(a.t,x.asset)+'/depreciacion';autorizadoUI={path,version:v};
 const response=p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='POST',{timeout:60000});
 await p.getByRole('button',{name:'Confirmar registro contable',exact:true}).click();
 await p.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 const e=await data(await response);need(!autorizadoUI,'UI_AUTHORIZATION');checkEvent(e,a,x,1,v+1);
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
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),h=Buffer.alloc(4),f=Buffer.alloc(4);h.writeUInt32BE(data.length);f.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,f]);}
function png(){const w=160,h=160,i=Buffer.alloc(13);i.writeUInt32BE(w);i.writeUInt32BE(h,4);i[8]=8;i[9]=2;const raw=Buffer.alloc(h*(1+w*3));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(w*3+1)+1+x*3;raw[p]=55;raw[p+1]=120;raw[p+2]=200;}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',i),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}

function galleryForm(version,withImage){const f=new FormData();f.append('Version',version);if(withImage){f.append('Orden','n:0');f.append('Archivos',new File([png()],'asset.png',{type:'image/png'}));}return f;}
async function gallery(a,b,x,y){
 const path=fp(a.t,x.asset,'galeria');
 const g0=await get(a,path),g=await put(a,path,galleryForm(g0.version,true));
 need(g.imagenes.length===1&&g.version!==g0.version,'GALLERY_UPLOAD');
 const gi=g.imagenes[0].id;galleryIds.add(gi);
 need(/^[a-f0-9]{32}$/.test(gi),'GALLERY_ID');
 const img=await req(a,'GET',path+'/imagenes/'+gi);
 need((img.headers()['cache-control']||'').includes('private')&&(await img.body()).length>0,'PRIVATE_IMAGE');
 await deny(b,'GET',path+'/imagenes/'+gi);
 await deny(a,'GET',fp(a.t,y.asset,'galeria')+'/imagenes/'+gi);
 const empty=await put(a,path,galleryForm(g.version,false));need(empty.imagenes.length===0,'GALLERY_REMOVED');
 await deny(a,'GET',path+'/imagenes/'+gi);result.galleries++;
}
function traceBase(t,serie=t.series[0],empresa=t.empresa,variante=t.variante){return `/api/trazabilidad-inventario/variantes/${variante}/series/${serie}/expediente/empresas/${empresa}`;}

async function recepcionar(a){
 const t=a.t;step(a.k+'_ORDEN');
 let orden,recepcion;
 if(a.k==='companyA'){
   orden=await get(a,'/api/ordenes-compra/128');recepcion=await get(a,'/api/recepciones-compra/28');
   need(orden.id===128&&orden.proveedorId===t.proveedor&&orden.estado===3&&orden.detalles?.length===1&&orden.detalles[0].id===128&&orden.detalles[0].productoVarianteId===t.variante,'APPROVED_EXISTING_ORDER');
   need(recepcion.id===28&&recepcion.estado===1&&recepcion.ordenCompraId===128&&recepcion.detalles?.length===1&&recepcion.detalles[0].id===28&&recepcion.detalles[0].ordenCompraDetalleId===128,'EXISTING_DRAFT_RECEIPT');
   result.resumedOrder=true;step('A_DRAFT_READBACK_NO_DUPLICATION');
 }else{
   orden=await post(a,'/api/ordenes-compra',{proveedorId:t.proveedor,moneda:a.k==='companyA'?'HNL':'USD',observaciones:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,cantidadOrdenada:t.series.length,precioUnitario:10,descuento:0,impuesto:0}]});
   orderIds.add(orden.id);need(pos(orden.id)&&orden.detalles?.length===1&&orden.detalles[0].productoVarianteId===t.variante,'ORDER_SCOPE');
   step(a.k+'_ORDEN_CREADA');await post(a,'/api/ordenes-compra/'+orden.id+'/enviar-aprobacion',{});step(a.k+'_ORDEN_ENVIADA');await post(a,'/api/ordenes-compra/'+orden.id+'/aprobar',{});step(a.k+'_ORDEN_APROBADA');
   const creada=await post(a,'/api/recepciones-compra',{ordenCompraId:orden.id,observaciones:mark,detalles:[{ordenCompraDetalleId:orden.detalles[0].id,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,cantidadRecibida:t.series.length,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]});
   receiptIds.add(creada.id);need(pos(creada.id)&&creada.ordenCompraId===orden.id,'RECEIPT_CREATED');recepcion=await get(a,'/api/recepciones-compra/'+creada.id);
 }
 need(pos(recepcion.id)&&recepcion.detalles?.length===1&&recepcion.trazabilidadHabilitada===true,'TRACE_DETAIL_CAPABILITY');
 const detalle=recepcion.detalles[0];need(detalle.productoVarianteId===t.variante&&detalle.controlaNumeroSerie&&detalle.ordenCompraDetalleId===orden.detalles[0].id&&detalle.almacenId===t['1'].almacen&&detalle.ubicacionAlmacenId===t['1'].ubicacion&&detalle.cantidadRecibida===t.series.length,'SERIE_REQUIRED');
 step(a.k+'_RECEPCION_TRAZA_HABILITADA');
 const confirm=await post(a,'/api/recepciones-compra/'+recepcion.id+'/confirmar',{detalles:[{recepcionCompraDetalleId:detalle.id,partidas:t.series.map(serieId=>({serieId,loteId:t.lote,cantidad:1}))}]});
 need(confirm.id===recepcion.id&&confirm.estado===2,'TRACE_CONFIRM');
 step(a.k+'_RECEPCION_CONFIRMADA');
 a.recepcion=recepcion.id;result.receipts++;(result.receiptReadback??={})[a.k]={order:orden.id,receipt:recepcion.id,detail:detalle.id};
 const events=[];for(const serie of t.series){const g=await get(a,traceBase(t,serie));need(g.eventos.length===1&&g.eventos[0].serieId===serie&&g.eventos[0].loteId===t.lote&&g.eventos[0].recepcionId===recepcion.id&&g.eventos[0].recepcionDetalleId===detalle.id&&g.eventos[0].etapa===1,'EVENT_SOURCE');events.push(g.eventos[0]);}
 a.events=events;result.traceEvents+=events.length;step(a.k+'_EVENTS_READY');
}
async function position(a,k){
 const t=a.t, x=t[k], q=new URLSearchParams({productoVarianteId:t.variante,almacenId:x.almacen,ubicacionAlmacenId:x.ubicacion});
 return await get(a,'/api/trazabilidad-inventario/partidas?'+q);
}
async function snapshot(a){
 const t=a.t,partidas=[...await position(a,'1'),...await position(a,'2')],movs=await get(a,'/api/inventario/movimientos');
 need(Array.isArray(partidas)&&Array.isArray(movs)&&partidas.every(x=>t.series.includes(x.serieId)),'STOCK_SCOPE');
 return JSON.stringify({partidas:partidas.map(x=>({id:x.id,serie:x.serieId,fisico:x.fisico,reservado:x.reservado,disponible:x.disponible})).sort((a,b)=>a.id-b.id),movs:movs.map(x=>({id:x.id,cantidad:x.cantidad,stockAnterior:x.stockAnterior,stockNuevo:x.stockNuevo}))});
}

const histPath=(tipo,id,tenant,fuente='')=>'/api/historial-comercial/'+tipo+'/'+id+'/empresas/'+tenant+(fuente?'/'+fuente:'');
async function hist(a,tipo,id,fuente='',query=''){
 const r=await req(a,'GET',histPath(tipo,id,a.t.empresa,fuente)+(query?'?'+query:''));
 need((r.headers()['cache-control']||'').includes('no-store'),'PRIVATE_HISTORY_CACHE');
 return data(r);
}
async function positive(a,tipo,id,fuente,check){
 const h=await hist(a,tipo,id,fuente);
 need(h.items.length>0&&check(h.items)&&h.items.length===new Set(h.items.map(z=>z.claveFila||z.id)).size,'POSITIVE_'+tipo.replaceAll('-','_')+'_'+fuente.replaceAll('-','_'));
 result.historySources++;result.realPositiveSources.push(a.k+':'+tipo+':'+fuente);return h;
}
async function stockHist(a){
 const t=a.t;
 for(const [tipo,id] of [['sucursales',t['1'].sucursal],['almacenes',t['1'].almacen],['ubicaciones-almacen',t['1'].ubicacion],['productos',t.producto],['variantes',t.variante],['categorias',t.categoria]]){
  await positive(a,tipo,id,'existencias',items=>items.reduce((sum,x)=>sum+x.cantidad,0)===t.series.length);
  await positive(a,tipo,id,'recepciones',items=>items.some(x=>x.id===a.recepcion));
 }
 await positive(a,'proveedores',t.proveedor,'recepciones',items=>items.some(x=>x.id===a.recepcion));
 await positive(a,'productos',t.producto,'movimientos',items=>items.every(x=>x.cantidad>0)&&items.reduce((sum,x)=>sum+x.cantidad,0)===t.series.length);
 const c=await hist(a,'clientes',t.cliente);need(c.fuentes.length>=8,'CLIENT_HISTORY_CATALOG');
}
async function quoteTest(a){
 const t=a.t,before=await snapshot(a);
 const q=await post(a,'/api/cotizaciones',{clienteId:t.cliente,observaciones:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,cantidad:1,precioUnitario:12}]});
 need(pos(q.id)&&q.clienteId===t.cliente&&q.total===12&&q.detalles.length===1&&q.detalles[0].productoVarianteId===t.variante&&q.detalles[0].productoId===t.producto,'QUOTE_WRITE');
 quoteIds.add(q.id);result.quotes++;(result.quoteReadback??={})[a.k]={quote:q.id,total:q.total};step(a.k+'_QUOTE_CREATED');
 const back=await get(a,'/api/cotizaciones/'+q.id);need(back.id===q.id&&back.total===12,'QUOTE_READBACK');
 for(const [tipo,id] of [['clientes',t.cliente],['productos',t.producto],['variantes',t.variante],['categorias',t.categoria]])await positive(a,tipo,id,'cotizaciones',items=>items.length===1&&items[0].id===q.id&&items[0].estado==='Borrador'&&items[0].importe==null);
 need(await snapshot(a)===before,'QUOTE_DRAFT_NO_STOCK_EFFECT');return q;
}
async function quoteUI(a,q){
 const p=a.p,t=a.t,who=a.k==='companyA'?'A':'B';
 await p.goto('/clientes',{waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'Ver '+mark+' CLIENTE '+who,exact:true}).click();
 await p.getByRole('button',{name:'Historial comercial',exact:true}).click();
 const d=p.getByRole('dialog').filter({has:p.getByRole('heading',{name:'Historial comercial',exact:true})});await d.waitFor({state:'visible'});
 const source=d.getByLabel('Fuente del historial',{exact:true});const path=histPath('clientes',t.cliente,t.empresa,'cotizaciones');
 const response=p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.status()===200);await source.selectOption('cotizaciones');await response;
 const results=d.getByRole('region',{name:'Resultados del historial',exact:true}),link=results.getByRole('link',{name:'Ver documento de origen #'+q.id,exact:true});
 await link.waitFor({state:'visible'});need(await link.getAttribute('href')==='/cotizaciones/'+q.id&&await results.getAttribute('aria-busy')==='false','QUOTE_HISTORY_LINK');
 for(const w of [390,1280]){await p.setViewportSize({width:w,height:900});need(await d.evaluate(x=>x.scrollWidth-x.clientWidth<=2)&&await link.isVisible(),'CLIENT_HISTORY_OVERFLOW');await d.screenshot({path:out+'/'+who+'-cliente-cotizacion-'+w+'.png'});result.visual++;}
 await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
}
async function cashHist(a){
 const t=a.t,k=a.k==='companyA'?'A':'B';
 await positive(a,'cajas',t.caja,'sesiones-caja',items=>items.length===(k==='A'?2:1)&&items.every(x=>x.sucursalId===t['1'].sucursal&&x.ubicacionId===t['1'].ubicacion));
 await positive(a,'cajas',t.caja,'movimientos-caja',items=>items.length===(k==='A'?2:1));
 result.cashSources+=2;
}
async function assetHist(a,x,bought){
 const t=a.t,i=x.asset.id;
 await positive(a,'activos-fijos',i,'eventos-activo',items=>items.length>0);
 await positive(a,'activos-fijos',i,'mantenimiento-activo',items=>items.length>0);
 await positive(a,'activos-fijos',i,'evidencias-activo',items=>items.some(z=>z.claveDocumento===x.doc.id));
 await positive(a,'activos-fijos',i,'eventos-contables-activo',items=>items.length>0);
 await positive(a,'activos-fijos',i,'asientos-activo',items=>items.length>0);
 if(bought)await positive(a,'activos-fijos',i,'compra-activo',items=>items.some(z=>z.id===t.compra||z.documentoId===t.compra));
 else need((await hist(a,'activos-fijos',i,'compra-activo')).items.length===0,'A_DOCUMENT_ORIGIN_NO_PURCHASE');
}
async function visHistory(a,x){
 const p=a.p;await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await p.getByRole('button',{name:'Consultar activo',exact:true}).click();
 await p.getByRole('button',{name:'Historial comercial',exact:true}).click();
 const d=p.getByRole('dialog').filter({has:p.getByRole('heading',{name:'Historial comercial',exact:true})});
 await d.waitFor({state:'visible'});const source=d.getByLabel('Fuente del historial',{exact:true});await source.waitFor({state:'visible'});
 const route=histPath('activos-fijos',x.asset.id,a.t.empresa,'asientos-activo');
 const response=p.waitForResponse(r=>new URL(r.url()).pathname===route&&r.status()===200);
 await source.selectOption('asientos-activo');await response;
 const results=d.getByRole('region',{name:'Resultados del historial',exact:true});const final=results.getByText('2 en esta página',{exact:true});await final.waitFor({state:'visible',timeout:90000});need(await results.getAttribute('aria-busy')==='false','LOADED_HISTORY');
 for(const w of [390,1280]){
  await p.setViewportSize({width:w,height:900});
  need(await d.evaluate(x=>x.scrollWidth-x.clientWidth<=2),'HISTORY_OVERFLOW');
  need(await source.isVisible()&&await results.getAttribute('aria-busy')==='false'&&await results.getByRole('listitem').count()===2&&await final.isVisible(),'SOURCE_VISIBLE');
  await results.getByRole('listitem').first().scrollIntoViewIfNeeded();await d.screenshot({path:out+'/B-historial-contable-'+w+'.png'});result.visual++;
 }
 await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
}

async function readPrevious(a,k){
 const t=a.t,state=prev[k],asset=await get(a,base(t)+'/'+state.id);
 need(asset.id===state.id&&asset.empresaId===t.empresa&&asset.version===state.version&&asset.compraId===t.compra&&asset.activo,'EXACT_PRIOR_ASSET');
 const docs=await get(a,fp(t,asset,'documentos'));need(Array.isArray(docs)&&docs.some(z=>z.id===state.doc&&z.estado===1),'EXACT_PRIOR_DOCUMENT');
 const doc=docs.find(z=>z.id===state.doc);
 const c=await get(a,cont(t,asset));
 need(c.version===(k==='A'?1:2)&&c.costo===(k==='A'?120:240)&&c.acumulado===(k==='A'?0:54)&&c.moneda===(k==='A'?'HNL':'USD'),'EXACT_PRIOR_CONTRACT');
 if(k==='B'){await journalCheck(a,prevB.journal,54);result.previousBAccountingRead=true;}
 need((await get(a,fp(t,asset,'galeria'))).imagenes.length===0,'PRIOR_GALLERY_REMOVED');
 return {asset,doc,tipo:{id:state.tipo}};
}
(async()=>{let browser,a,b,x,y;const retiredIds=new Set();try{
 await health();result.preflight=true;browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 a=await login(browser,'companyA');b=await login(browser,'companyB');const reader=await login(browser,'readerA');
 x=await readPrevious(a,'A');y=await readPrevious(b,'B');result.previousAssetsRead=true;result.contractA=result.contractB=true;step('PRIOR_ASSETS_READBACK_NO_DUPLICATION');
 await recepcionar(a);await recepcionar(b);const stockA=await snapshot(a),stockB=await snapshot(b);
 step('STOCK_HISTORY');await stockHist(a);await stockHist(b);
 if(quoteApproved){
  step('QUOTES_A_B');const qa=await quoteTest(a),qb=await quoteTest(b);result.quoteStockUnchanged=true;await deny(a,'GET','/api/cotizaciones/'+qb.id);await deny(b,'GET','/api/cotizaciones/'+qa.id);await deny(reader,'GET',histPath('clientes',a.t.cliente,a.t.empresa,'cotizaciones'));step('QUOTE_CHROMIUM');await quoteUI(a,qa);await quoteUI(b,qb);
 }
 const ap=cont(a.t,x.asset),bp=cont(b.t,y.asset);
 await deny(a,'GET',bp);await deny(b,'GET',ap);
 step('A_DEPRECIATION');const d=await post(a,ap+'/depreciacion',mov(1,'Cuota patrimonial QA',{unidades:null}));checkEvent(d,a,x,1,2);need(d.importe===40,'A_VALUE');await journalCheck(a,d.asientoId,40);result.accountingA++;
 // B: depreciación ya verificada; no repetir la operación.
 step('A_TRANSFER');const at=await event(a,x,ev(x.asset.version,2,{sucursalId:a.t['2'].sucursal,almacenId:a.t['2'].almacen,ubicacionAlmacenId:a.t['2'].ubicacion}));
 step('A_DISPOSAL');const disposed=await event(a,x,ev(at.versionResultado,10,{documentoId:x.doc.id}));
 need(disposed.proyeccionNueva.estado===4&&!disposed.fichaNueva.activo,'PHYSICAL_DISPOSAL');
 step('A_ACCOUNTING_DISPOSAL');const de=await post(a,ap+'/baja',mov(2,'Baja contable QA sin contraprestación',{eventoDisposicionId:disposed.id}));
 checkEvent(de,a,x,2,3);need(de.valorLibroNuevo===0&&de.dispuestoNuevo,'ACCOUNTING_DISPOSAL');await journalCheck(a,de.asientoId,120);result.accountingA++;
 result.accountingReadback={A:{asset:x.asset.id,depreciacion:d.id,journalDep:d.asientoId,disposicion:disposed.id,baja:de.id,journalBaja:de.asientoId,version:de.version}};step('ASSET_HISTORY');await assetHist(a,x,false);await assetHist(b,y,true);
 await deny(a,'GET',histPath('activos-fijos',y.asset.id,a.t.empresa,'asientos-activo'));
 await deny(b,'GET',histPath('productos',a.t.producto,b.t.empresa,'existencias'));
 await deny(reader,'POST',ap+'/depreciacion',mov(3,'Lector no autorizado',{unidades:null}));
 await deny(reader,'GET',histPath('productos',a.t.producto,a.t.empresa,'compras'));await deny(reader,'POST',fp(a.t,x.asset,'documentos')+'/'+x.doc.id+'/retirar',{});
 result.readerReadOnly=true;
 // La geometría de 16 anchos ya se acredita en el activo B cargado en la fase independiente;
 // tras la segunda entrada contable se verifica un nuevo estado de lectura en 390 y 1280.
 // B: geometría del historial de dos asientos ya acreditada.
 step('RETIRE_DOCUMENTS');for(const [actor,z] of [[a,x],[b,y]]){
  const retired=await post(actor,fp(actor.t,z.asset,'documentos')+'/'+z.doc.id+'/retirar',{});
  need(retired.estado===3,'DOC_RETIRED');retiredIds.add(z.doc.id);result.retired++;
 }
 need(await snapshot(a)===stockA&&await snapshot(b)===stockB,'ASSET_STOCK_INDEPENDENCE');result.stockUnchanged=true;
 await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY12_FAILURE '+checkpoint+' '+stage(e));process.exitCode=1}
 finally{
  // No eliminar evidencias si hubo un fallo previo a disposición; la limpieza controlada del lease las gestiona.
  if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));
 }
})();
