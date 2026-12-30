'use strict';
const {chromium}=require('playwright');
const {writeFileSync,readFileSync,mkdirSync}=require('node:fs');
const {createHash,randomUUID}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const assert=require('node:assert/strict');
const ADMIN='https://solqarynqa-nu.vercel.app',API='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.AUD08_BACKEND_SHA,frontend=process.env.AUD08_FRONTEND_SHA;
const out=process.env.AUD08_EVIDENCE||'aud08-evidence';
const prefix='qa.aud08.20261230d.',mark='QA AUD08 TEMP 20261230D',secret=(()=>{try{return JSON.parse(process.env.QA_AUD08_EPHEMERAL||'{}')}catch{throw Error('SECRET_FORMAT')}})();
const f=secret.fixture||{},pw=secret.passwords||{};
const result={preflight:false,postflight:false,auth:0,negatives:0,visual:0,tenants:{},checks:{}};
let step='PREPARE';const stage=x=>{step=x;console.log('AUD08_STEP '+x)};const must=(v,k)=>{if(!v)throw Error(k)};const positive=x=>Number.isInteger(x)&&x>0;
must(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA_ONLY');
must(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'EXACT_SHA');
for(const [k,t] of Object.entries({A:f.A,B:f.B})){
 must(t&&['empresa','usuario','producto','variante','proveedor','almacen','ubicacion','pago'].every(x=>positive(t[x])),'FIXTURE_'+k);
 must(typeof t.proveedorNombre==='string'&&t.proveedorNombre.startsWith(mark)&&typeof t.pagoCodigo==='string'&&t.pagoCodigo.startsWith('AUD08')&&typeof t.pagoNombre==='string','FIXTURE_LABELS');
}
must(f.A.empresa!==f.B.empresa&&positive(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'FIXTURE_ACCOUNTS');
mkdirSync(out,{recursive:true});
const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const buy=/^\/api\/compras(?:\/calcular|\/\d+(?:\/(?:confirmar|anular))?)?$/;
const ledger=/^\/api\/asientos-contables(?:\/\d+(?:\/revertir)?)?$/;
const accounts=/^\/api\/cuentas-contables(?:\/\d+)?$/;
const periods=/^\/api\/api\/periodos-contables(?:\/\d+)?$/;
const allowedRead=p=>buy.test(p)||ledger.test(p)||accounts.test(p)||periods.test(p)||p==='/api/inventario/movimientos';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function health(){
 const opt={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)};
 const r=await fetch(API+'/health/ready',opt);const j=await r.json();must(r.status===200&&j.status==='ready'&&j.database==='connected','READY');
 const a=await fetch(ADMIN+'/api/health',opt);must(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'EXACT_RUNTIME');
 // Explicitly use the already authorized technical QA alias, not the unavailable canonical root.
 must((await fetch(PUBLIC+'/compras',opt)).status===404,'PUBLIC_PRIVATE_DENIED');
}
async function data(resp){
 must([200,201].includes(resp.status()),'HTTP_'+resp.status());
 const x=await resp.json();must(x.success===true,'API_CONTRACT');return x.data;
}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A,ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'}), state={compra:null};
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons'])&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();
   const h=rq.headers();for(const k of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[k];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 stage(k+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();
 const login=await data(await response);must(login.nombreUsuario===prefix+k&&!login.sesionPlataforma&&login.empresaEntradaId===t.empresa,'SESSION_SCOPE');
 await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 const list=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/asientos-contables'&&r.request().method()==='GET',{timeout:60000});
 await p.goto('/asientos-contables',{waitUntil:'domcontentloaded'});const rr=await list;await data(rr);
 const headers={...Object.fromEntries(Object.entries(await rr.request().allHeaders()).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/asientos-contables'};
 must(Boolean(headers.authorization)||Boolean(headers.cookie),'SESSION_HEADERS');result.auth++;persist();return{k,t,p,ctx,headers,state};
}
async function req(a,method,path,opt={}){
 const u=new URL(path,ADMIN);must(u.origin===ADMIN&&(method==='GET'?allowedRead(u.pathname):method==='POST'&&(buy.test(u.pathname)||ledger.test(u.pathname)||accounts.test(u.pathname)||periods.test(u.pathname))),'REQUEST_SCOPE');
 const headers={...a.headers};if(method==='POST'&&u.pathname==='/api/compras')headers['idempotency-key']=randomUUID();
 const expected=opt.expected||[200,201]; const init={method,headers,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(opt.body!==undefined)init.data=opt.body;
 const r=await a.ctx.request.fetch(u.href,init);
 if(!expected.includes(r.status()))console.log('AUD08_HTTP_UNEXPECTED',method,u.pathname.replace(/\d+/g,':id'),r.status());
 must(expected.includes(r.status()),'HTTP_'+method+'_'+r.status());if(expected.some(x=>x>=400)){result.negatives++;return r;}return data(r);
}
const get=(a,p)=>req(a,'GET',p);const post=(a,p,b,expected)=>req(a,'POST',p,{body:b,expected});
const deny=(a,m,p,b,expected=[400,403,404,409,422])=>req(a,m,p,{body:b,expected});
const list=a=>get(a,'/api/asientos-contables?pagina=1&tamano=50');
const journal=(a,n,amount,compra)=>({fecha:new Date().toISOString(),numero:n,concepto:mark+' COMPRA '+a.k,tipoDocumentoOrigen:'Compra',documentoOrigenId:compra,detalles:[{cuentaContableId:a.accounts.debe,debe:amount,haber:0},{cuentaContableId:a.accounts.haber,debe:0,haber:amount}]});
const pathBuy=id=>'/api/compras/'+id,pathJ=id=>'/api/asientos-contables/'+id;
const date=new Date();date.setUTCHours(12,0,0,0);const span={fechaInicio:new Date(date.getTime()-86400000).toISOString(),fechaFin:new Date(date.getTime()+86400000).toISOString()};
async function prep(a,k,costo){
 const t=a.t;must((await list(a)).total===0,'EMPTY_LEDGER');
 const periodo=await post(a,'/api/api/periodos-contables',span,[201]);must(positive(periodo.id),'PERIODO');
 const cuentas='/api/cuentas-contables';
 const debe=await post(a,cuentas,{codigo:'QA-AUD08-INV',nombre:mark+' INVENTARIO '+k,tipo:1,aceptaMovimientos:true,activa:true},[201]);
 const haber=await post(a,cuentas,{codigo:'QA-AUD08-CXP',nombre:mark+' CXP '+k,tipo:2,aceptaMovimientos:true,activa:true},[201]);
 must(positive(debe.id)&&positive(haber.id)&&debe.id!==haber.id,'CUENTAS');a.accounts={debe:debe.id,haber:haber.id};
 const l={productoId:t.producto,productoVarianteId:t.variante,almacenId:t.almacen,ubicacionAlmacenId:t.ubicacion,cantidad:2};
 const calc=await post(a,'/api/compras/calcular',{proveedorId:t.proveedor,detalles:[{...l,precioUnitario:costo}]});
 const draft=await post(a,'/api/compras',{proveedorId:t.proveedor,proveedorNombre:t.proveedorNombre,metodoPago:t.pagoCodigo,estadoPago:'Pendiente',documentoReferencia:mark+' '+a.k,notas:mark,detalles:[{...l,costoUnitario:costo}]});
 must(positive(draft.id)&&draft.estado==='Borrador'&&draft.estadoPago==='Pendiente'&&draft.total===calc.total&&draft.total===2*costo,'DRAFT');
 a.compra=draft.id;a.amount=draft.total; result.tenants[k]={empresa:t.empresa,compra:draft.id,total:draft.total,periodo:periodo.id,debe:debe.id,haber:haber.id};persist();
 const confirm=await post(a,pathBuy(a.compra)+'/confirmar',{});must(confirm.estado==='Confirmada'&&confirm.estadoPago==='Pendiente'&&confirm.total===a.amount,'CONFIRM');
 must((await list(a)).total===0,'NO_AUTO_JOURNAL');a.originalBody=journal(a,'QA-AUD08-ORIGINAL',a.amount,a.compra);
 await deny(a,'POST','/api/asientos-contables',{...a.originalBody,numero:'QA-AUD08-INCORRECTO',detalles:[{cuentaContableId:a.accounts.debe,debe:a.amount+1,haber:0},{cuentaContableId:a.accounts.haber,debe:0,haber:a.amount+1}]},[409]);
 a.original=await post(a,'/api/asientos-contables',a.originalBody,[201]);
 must(positive(a.original.id)&&a.original.documentoOrigenId===a.compra&&a.original.totalDebe===a.amount&&a.original.totalHaber===a.amount,'ORIGINAL');
 const replay=await post(a,'/api/asientos-contables',a.originalBody,[200]);must(replay.id===a.original.id,'ORIGINAL_REPLAY');
 await deny(a,'POST','/api/asientos-contables',{...a.originalBody,numero:'QA-AUD08-DUPLICADO'},[409]);must((await list(a)).total===1,'ONE_JOURNAL');
 result.tenants[k].original=a.original.id;persist();
}
async function cancel(a,k){
 const body={motivoAnulacion:mark+' ANULACION COMERCIAL '+k};
 const annul=await post(a,pathBuy(a.compra)+'/anular',body);must(annul.estado==='Anulada'&&annul.estadoPago==='Pendiente'&&annul.total===a.amount,'ANNUL');
 const replay=await post(a,pathBuy(a.compra)+'/anular',body);must(replay.id===a.compra&&replay.estado==='Anulada','ANNUL_REPLAY');
 must((await list(a)).total===1,'NO_AUTO_REVERSAL');must((await get(a,pathJ(a.original.id))).totalDebe===a.amount,'ORIGINAL_IMMUTABLE');
}
async function reverse(a,k){
 const body={fecha:a.originalBody.fecha,motivo:mark+' CONTRAASIENTO '+k};
 const r=await post(a,pathJ(a.original.id)+'/revertir',body,[201]);must(positive(r.id)&&r.tipoDocumentoOrigen==='Contraasiento'&&r.documentoOrigenId===a.original.id&&r.totalDebe===a.amount&&r.totalHaber===a.amount,'COUNTER');
 const o=a.original.detalles;must(o.length===r.detalles.length&&o.every(d=>r.detalles.some(x=>x.cuentaContableId===d.cuentaContableId&&x.debe===d.haber&&x.haber===d.debe)),'INVERSE_LINES');
 const again=await post(a,pathJ(a.original.id)+'/revertir',body,[200]);must(again.id===r.id,'COUNTER_REPLAY');
 await deny(a,'POST',pathJ(a.original.id)+'/revertir',{...body,motivo:mark+' OTRO'},[409]);
 await deny(a,'POST',pathJ(r.id)+'/revertir',body,[409]);
 must((await list(a)).total===2,'TWO_JOURNALS');must((await get(a,pathBuy(a.compra))).estado==='Anulada','NO_ACCOUNTING_CASCADE');
 result.tenants[k].contra=r.id;persist();return body;
}
async function visual(a,k){
 for(const width of [390,1280]){
  await a.p.setViewportSize({width,height:900});
  const response=a.p.waitForResponse(r=>new URL(r.url()).pathname==='/api/asientos-contables'&&r.request().method()==='GET',{timeout:60000});
  await a.p.goto('/asientos-contables',{waitUntil:'domcontentloaded'});await data(await response);
  await a.p.getByText('QA-AUD08-ORIGINAL',{exact:true}).first().waitFor({timeout:60000});
  const overflow=await a.p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);must(!overflow,'VISUAL_OVERFLOW_'+width);
  await a.p.screenshot({path:out+'/'+k+'-'+width+'.png',fullPage:true});result.visual++;persist();
 }
}
(async()=>{let browser;try{
 stage('HEALTH');await health();result.preflight=true;persist();
 browser=await chromium.launch({headless:true});const A=await login(browser,'companyA'),B=await login(browser,'companyB'),R=await login(browser,'readerA');
 stage('BASELINE_AND_CONFIRM');await prep(A,'A',10.13);await prep(B,'B',13.25);
 must(A.original.id!==B.original.id,'DISTINCT_JOURNALS');must(A.accounts.debe!==B.accounts.debe&&A.accounts.haber!==B.accounts.haber,'DISTINCT_ACCOUNTS');
 stage('NEGATIVES');await deny(A,'GET',pathBuy(B.compra),undefined,[403,404]);await deny(B,'GET',pathBuy(A.compra),undefined,[403,404]);
 await deny(A,'GET',pathJ(B.original.id),undefined,[404]);await deny(B,'GET',pathJ(A.original.id),undefined,[404]);
 await deny(B,'POST',pathJ(A.original.id)+'/revertir',{fecha:A.originalBody.fecha,motivo:mark+' CROSS'},[404]);
 must((await get(R,pathJ(A.original.id))).id===A.original.id,'READER_ALLOWED');
 await deny(R,'POST',pathJ(A.original.id)+'/revertir',{fecha:A.originalBody.fecha,motivo:mark+' READ'},[403]);
 await deny(R,'POST','/api/asientos-contables',A.originalBody,[403]);
 must((await list(R)).total===1,'READER_SCOPE');result.checks.isolation=true;result.checks.reader=true;persist();
 stage('A_ANULACION');await cancel(A,'A');must((await get(B,pathBuy(B.compra))).estado==='Confirmada'&&(await list(B)).total===1,'B_UNCHANGED_AFTER_A');
 stage('A_CONTRAASIENTO');await reverse(A,'A');must((await get(B,pathJ(B.original.id))).id===B.original.id&&(await list(B)).total===1,'B_UNCHANGED_AFTER_REVERSE');
 result.checks.separateReversal=true;result.checks.BUnaffected=true;persist();
 stage('B_NEUTRALIZACION');await cancel(B,'B');await reverse(B,'B');
 stage('VISUAL');await visual(A,'A-editor');await visual(B,'B-editor');await visual(R,'A-lector');
 must((await list(R)).total===2,'READER_TWO_JOURNALS');
 const anon=await fetch(ADMIN+'/api/asientos-contables',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});must([401,403].includes(anon.status),'ANON_DENIED');result.negatives++;
 await health();result.postflight=true;persist();stage('PASS');
}finally{persist();if(browser)await browser.close()}})().catch(e=>{console.error('AUD08_LIVE_FAIL',step,/^[A-Z0-9_]+$/.test(String(e?.message||''))?e.message:e?.name||'Error');process.exitCode=1;});
