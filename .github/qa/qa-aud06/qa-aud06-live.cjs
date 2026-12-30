'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const ADMIN='https://solqarynqa-nu.vercel.app',API='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.AUD06_BACKEND_SHA,frontend=process.env.AUD06_FRONTEND_SHA;
const out=process.env.AUD06_EVIDENCE||'aud06-evidence';
const prefix='qa.aud06.20261230b.',mark='QA AUD06 TEMP 20261230B',secret=(()=>{try{return JSON.parse(process.env.QA_AUD06_EPHEMERAL||'{}')}catch{throw Error('SECRET_FORMAT')}})();
const f=secret.fixture||{},pw=secret.passwords||{};
const result={preflight:false,postflight:false,auth:0,accounts:0,negatives:0,missingRates:0,transfers:0,replays:0,reversals:0,reader:false,reconciliations:0,periodGuards:0,uiFxGuard:0,visual:0,tenants:[]};
let step='PREPARE';const stage=x=>{step=x;console.log('AUD06_STEP '+x)};const must=(v,k)=>{if(!v)throw Error(k)};const positive=x=>Number.isInteger(x)&&x>0;
must(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA_ONLY');
must(backend==='cdbc5132ba5b43c5555e81c059b652c852916534'&&frontend==='294f81b726993efbe71eb625dd024b79bbadc956','EXACT_SHA');
for(const [k,t] of Object.entries({A:f.A,B:f.B})){
 must(t&&['empresa','usuario','banco'].every(x=>positive(t[x]))&&t.prefijo==='QA-AUD06-20261230B-'+k&&t.base===(k==='A'?'HNL':'GTQ'),'FIXTURE_'+k);
}
must(f.A.empresa!==f.B.empresa&&f.A.banco===f.B.banco&&positive(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'FIXTURE_ACCOUNTS');
mkdirSync(out,{recursive:true});const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const account=/^\/api\/cuentas-bancarias(?:\/(?:moneda-base|monedas-operativas|activas|[1-9][0-9]*))?$/;
const op=/^\/api\/operaciones-bancarias\/(?:transferencia(?:\/cotizar)?|documento\/cotizar|[1-9][0-9]*\/anular)$/;
const recon='/api/conciliaciones-bancarias';
const reconAllowed=new Set([recon+'/apertura-periodo',recon+'/importaciones-estado-cuenta',recon+'/matches',recon+'/cierre-periodo']);
const allowedRead=p=>account.test(p)||p==='/api/finanzas/movimientos';
async function health(){
 const opt={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)};
 const r=await fetch(API+'/health/ready',opt);const j=await r.json();must(r.status===200&&j.status==='ready'&&j.database==='connected','READY');
 const a=await fetch(ADMIN+'/api/health',opt);must(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'EXACT_RUNTIME');
 // Explicitly use the already authorized technical QA alias, not the unavailable canonical root.
 must((await fetch(PUBLIC+'/cuentas-bancarias',opt)).status===404,'PUBLIC_PRIVATE_DENIED');
}
async function data(resp){
 must([200,201].includes(resp.status()),'HTTP_'+resp.status());
 const x=await resp.json(),path=new URL(resp.url()).pathname;
 // Auth and FinanzasController return ApiResponse; banking/reconciliation controllers return typed DTOs directly.
 if(path==='/api/auth/login'||path==='/api/finanzas/movimientos'){must(x?.success===true&&Object.hasOwn(x,'data'),'API_ENVELOPE');return x.data;}
 must(x!==null&&typeof x==='object'&&!Object.hasOwn(x,'success'),'API_RAW_TYPED_CONTRACT');return x;
}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A,ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'}), state={};
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons'])&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();
   const h=rq.headers();for(const k of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[k];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  if(k!=='readerA'&&m==='POST'&&u.pathname===O+'/transferencia/cotizar'&&positive(state.c1?.id)&&positive(state.usd?.id)){
   let v;try{v=rq.postDataJSON()}catch{return rt.abort()}
   if(v.cuentaOrigenId===state.c1.id&&v.cuentaDestinoId===state.usd.id&&String(v.importeOrigen)==='10')return rt.continue();
  }
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 stage(k+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();
 const login=await data(await response);must(login.nombreUsuario===prefix+k&&!login.sesionPlataforma&&login.empresaEntradaId===t.empresa,'SESSION_SCOPE');
 await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 stage(k+'_BANK_LIST');const list=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/cuentas-bancarias'&&r.request().method()==='GET',{timeout:60000});
 await p.goto('/cuentas-bancarias',{waitUntil:'domcontentloaded'});const rr=await list;await data(rr);
 const headers={...Object.fromEntries(Object.entries(await rr.request().allHeaders()).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/cuentas-bancarias'};
 must(Boolean(headers.authorization)||Boolean(headers.cookie),'SESSION_HEADERS');result.auth++;persist();return{k,t,p,ctx,headers,state};
}
async function req(a,method,path,body,expected=[200,201,204]){
 const u=new URL(path,ADMIN);must(u.origin===ADMIN&&(method==='GET'?allowedRead(u.pathname):method==='POST'&&(u.pathname==='/api/cuentas-bancarias'||op.test(u.pathname)||reconAllowed.has(u.pathname))),'REQUEST_SCOPE');
 const r=await a.ctx.request.fetch(u.href,{method,headers:a.headers,data:body,timeout:60000,failOnStatusCode:false,maxRedirects:0});
 if(!expected.includes(r.status()))console.log('AUD06_HTTP_UNEXPECTED',method,u.pathname.replace(/\d+/g,':id'),r.status());
 must(expected.includes(r.status()),'HTTP_'+method+'_'+r.status());
 if(expected.every(x=>x>=400))result.negatives++;
 return r;
}
const get=async(a,p)=>data(await req(a,'GET',p));
const post=async(a,p,b)=>data(await req(a,'POST',p,b));
const deny=(a,m,p,b,status=[400,403,404,409,422])=>req(a,m,p,b,status);
const C='/api/cuentas-bancarias',O='/api/operaciones-bancarias';
async function accounts(a){
 const r=await get(a,C);must(Array.isArray(r.items),'ACCOUNT_LIST');return r.items;
}
function body(a,suffix,moneda=a.t.base,saldoInicial=0){
 return {bancoId:a.t.banco,nombre:a.t.prefijo+'-'+suffix,numeroCuenta:a.t.prefijo+'-'+suffix,moneda,saldoInicial,...(moneda==='USD'?{monedaEspecificacionId:3,monedaRevision:2}:{})};
}
async function create(a,suffix,currency,saldo){
 const payload=body(a,suffix,currency,saldo);
 const r=await post(a,C,payload);
 must(positive(r.id)&&r.bancoId===a.t.banco&&r.numeroCuenta===payload.numeroCuenta&&r.moneda===currency&&r.saldoInicial===saldo&&r.estado===1,'ACCOUNT_CONTRACT');result.accounts++;persist();return r;
}
async function movements(a){const x=await get(a,'/api/finanzas/movimientos');must(Array.isArray(x),'MOVEMENTS_LIST');return x}
async function noRate(a,p,b){
 const r=await deny(a,'POST',p,b,[409]);const j=await r.json();must(/tasa dirigida/i.test(JSON.stringify(j)),'MISSING_RATE_EXPLICIT');result.missingRates++;persist();
}
async function visual(a,label){
 await a.p.goto('/cuentas-bancarias',{waitUntil:'domcontentloaded'});
 await a.p.getByRole('heading',{name:'Cuentas bancarias',exact:true}).waitFor();
 await a.p.getByText(a.t.prefijo+'-C1',{exact:true}).first().waitFor();
 const scope=a.p.locator('.card.app-list-surface');
 for(const w of [320,1280]){
  await a.p.setViewportSize({width:w,height:900});await a.p.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready});
  must(await a.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'PAGE_OVERFLOW');
  await scope.screenshot({path:out+'/'+label+'-'+w+'.png'});result.visual++;persist();
 }
}
(async()=>{let browser;try{
 stage('HEALTH');await health();result.preflight=true;persist();
 browser=await chromium.launch({headless:true});const A=await login(browser,'companyA'),B=await login(browser,'companyB'),R=await login(browser,'readerA');
 stage('CATALOG_AND_ACCOUNTS');
 for(const a of [A,B]){
  must((await accounts(a)).length===0&&(await movements(a)).length===0,'FIXTURE_NOT_EMPTY');
  const base=await get(a,C+'/moneda-base'),curr=await get(a,C+'/monedas-operativas');
  must(base.codigo===a.t.base&&base.decimales===2&&Array.isArray(curr)&&curr.some(x=>x.codigo==='USD'&&x.especificacionId===3&&x.revision===2),'NORMALIZED_CATALOG');
  await deny(a,'POST',C,body(a,'REJECT-SALDO','USD',1));
  await deny(a,'POST',C,{...body(a,'REJECT-REV','USD'),monedaRevision:999999});
  a.state.c1=await create(a,'C1',a.t.base,50);a.state.c2=await create(a,'C2',a.t.base,0);a.state.usd=await create(a,'USD','USD',0);
  must((await accounts(a)).length===3,'ACCOUNT_COUNT');
  result.tenants.push({actor:a.k,empresa:a.t.empresa,base:a.t.base,accounts:[a.state.c1.id,a.state.c2.id,a.state.usd.id]});persist();
 }
 stage('ISOLATION_AND_MISSING_FX');
 for(const [a,b] of [[A,B],[B,A]]){
  const {c1,c2,usd}=a.state;
  await deny(a,'GET',C+'/'+b.state.c1.id,undefined,[403,404]);
  await deny(a,'POST',O+'/transferencia',{cuentaId:c1.id,cuentaDestinoId:b.state.c2.id,monto:1,referencia:mark,idempotencyKey:randomUUID()});
  for(const [src,dst] of [[c1,usd],[usd,c1]])await noRate(a,O+'/transferencia/cotizar',{cuentaOrigenId:src.id,cuentaDestinoId:dst.id,importeOrigen:'10'});
  await noRate(a,O+'/documento/cotizar',{cuentaId:usd.id,importeBase:'10'});
  await deny(a,'POST',O+'/transferencia',{cuentaId:c1.id,cuentaDestinoId:usd.id,monto:1,referencia:mark,idempotencyKey:randomUUID(),conversion:{tasaId:2147483647,revision:1,importeDestinoEsperado:'10'}});
  await deny(a,'POST',O+'/transferencia',{cuentaId:c1.id,cuentaDestinoId:c2.id,monto:500,referencia:mark,idempotencyKey:randomUUID()});
 }
 stage('ORDINARY_INTERNAL_TRANSFER');
 for(const a of [A,B]){
  const {c1,c2}=a.state,key=randomUUID(),payload={cuentaId:c1.id,cuentaDestinoId:c2.id,monto:10,referencia:mark+' '+a.k,idempotencyKey:key};
  await req(a,'POST',O+'/transferencia',payload);result.transfers++;
  await req(a,'POST',O+'/transferencia',payload);result.replays++;
  await deny(a,'POST',O+'/transferencia',{...payload,monto:11},[409]);
  const rows=await movements(a);
  must(rows.length===2&&rows.every(x=>x.moduloOrigen==='Bancos'&&x.monto===10&&x.estado==='Pagado'&&x.concepto.includes(payload.referencia))&&new Set(rows.map(x=>x.tipo)).size===2,'TRANSFER_TWO_LEGS');
  a.state.mov=rows.find(x=>x.tipo==='Egreso');must(a.state.mov&&positive(a.state.mov.id),'MOVEMENT_ID');persist();
 }
 stage('RBAC_AND_REVERSAL');
 must((await accounts(R)).length===3&&(await movements(R)).length===0,'READER_TENANT');
 await deny(R,'POST',C,body(R,'REJECT-READER'),[403]);
 await deny(R,'POST',O+'/transferencia',{cuentaId:A.state.c1.id,cuentaDestinoId:A.state.c2.id,monto:1,referencia:mark,idempotencyKey:randomUUID()},[403]);
 await deny(R,'POST',O+'/'+A.state.mov.id+'/anular',{motivo:mark},[403]);
 for(const [a,b] of [[A,B],[B,A]]){
  await deny(a,'POST',O+'/'+b.state.mov.id+'/anular',{motivo:mark});
  const p=O+'/'+a.state.mov.id+'/anular';
  await req(a,'POST',p,{motivo:mark});await req(a,'POST',p,{motivo:mark});
  await deny(a,'POST',p,{motivo:mark+' DIFFERENT'});
  const rows=await movements(a);must(rows.length===2&&rows.every(x=>x.estado==='Anulado'&&x.motivoAnulacion===mark),'REVERSAL_ONCE');
  result.reversals++;persist();
 }
 stage('RECONCILIATION_AND_PERIOD');
 for(const a of [A,B]){
  const {c1,c2,usd}=a.state,now=new Date(),mes=now.getUTCMonth()+1,anio=now.getUTCFullYear(),today=now.toISOString().slice(0,10);
  const prep=(cuentaBancariaId,saldoFinalBanco)=>({cuentaBancariaId,mes,anio,saldoInicialBanco:0,saldoFinalBanco});
  const secondaryPeriod=await post(a,recon+'/apertura-periodo',prep(usd.id,0));
  must(positive(secondaryPeriod.id)&&secondaryPeriod.cuentaBancariaId===usd.id,'SECONDARY_PERIOD');
  const imp=(cuentaBancariaId,monedaExtracto,id,monto)=>({cuentaBancariaId,idempotencyKey:randomUUID(),...(monedaExtracto?{monedaExtracto}:{}),movimientos:[{fechaOperacion:today,monto,referenciaExterna:mark,descripcion:mark,identificadorExternoTransaccion:id}]});
  for(const code of [undefined,a.t.base]){
   const reject=await post(a,recon+'/importaciones-estado-cuenta',imp(usd.id,code,a.t.prefijo+'-INVALID',1));
   must(reject.movimientosImportados===0&&reject.errores?.some(x=>/moneda/i.test(x)),'NATIVE_EXTRACT_GUARD');result.negatives++;
  }
  const ref=mark+' RECON '+a.k,payload={cuentaId:c1.id,cuentaDestinoId:c2.id,monto:7,referencia:ref,idempotencyKey:randomUUID()};
  await req(a,'POST',O+'/transferencia',payload);
  const rr=(await movements(a)).filter(x=>x.estado==='Pagado'&&x.monto===7&&x.concepto.includes(ref));
  must(rr.length===2&&rr.every(x=>x.moduloOrigen==='Bancos'),'RECON_MOVEMENTS');
  const incoming=rr.find(x=>x.tipo==='Ingreso');must(incoming&&positive(incoming.id),'RECON_INCOME');
  const period=await post(a,recon+'/apertura-periodo',prep(c2.id,7));must(positive(period.id)&&period.cuentaBancariaId===c2.id,'BASE_PERIOD');
  const id=a.t.prefijo+'-EXT-7',extract=imp(c2.id,a.t.base,id,7);
  const imported=await post(a,recon+'/importaciones-estado-cuenta',extract);
  must(imported.movimientosImportados===1&&!imported.errores?.length,'RECON_IMPORT');
  const replay=await post(a,recon+'/importaciones-estado-cuenta',extract);
  must(replay.movimientosImportados===0&&replay.movimientosDuplicadosIgnorados===1,'RECON_IMPORT_REPLAY');
  const matched=await post(a,recon+'/matches',{cuentaBancariaId:c2.id,idempotencyKey:randomUUID(),matches:[{movimientoInternoId:incoming.id,identificadorExternoTransaccion:id}]});
  must(matched.matchesExitosos===1&&!matched.errores?.length,'RECON_MATCH');
  const initial=await post(a,recon+'/cierre-periodo',{cuentaBancariaId:c2.id,mes,anio,saldoFinalEstadoCuenta:7,idempotencyKey:randomUUID()});
  must(initial.exitoso===true,'RECON_CLOSE');
  await deny(a,'POST',O+'/'+incoming.id+'/anular',{motivo:mark});
  await deny(a,'POST',O+'/transferencia',{...payload,idempotencyKey:randomUUID()});
  const final=await movements(a);must(final.length===4&&final.filter(x=>x.estado==='Anulado'&&x.monto===10).length===2&&final.filter(x=>x.estado==='Pagado'&&x.monto===7).length===2,'CLOSED_PERIOD_IMMUTABLE');
  result.reconciliations++;result.periodGuards+=2;persist();
 }
 stage('VISUAL');
 for(const a of [A,B,R]){
  await visual(a,a.k);const editor=a.k!=='readerA';
  must((await a.p.getByRole('button',{name:'Nueva Cuenta',exact:true}).count())===(editor?1:0),'CREATE_UI_RBAC');
  must((await a.p.getByRole('button',{name:'Registrar transferencia interna',exact:true}).count())===(editor?1:0),'TRANSFER_UI_RBAC');
  if(editor){
   await a.p.getByRole('button',{name:'Registrar transferencia interna',exact:true}).click();
   const modal=a.p.locator('section[aria-labelledby="transferencia-titulo"]');
   await modal.getByRole('combobox').nth(0).click();await a.p.getByRole('option',{name:a.state.c1.nombre+' · '+a.t.base,exact:true}).click();
   await modal.getByRole('combobox').nth(1).click();await a.p.getByRole('option',{name:a.state.usd.nombre+' · USD',exact:true}).click();
   await modal.locator('input[type=number]').fill('10');await modal.locator('input[maxlength="120"]').fill(mark+' UI');
   const submit=modal.getByRole('button',{name:'Registrar transferencia',exact:true});
   must(!(await submit.isEnabled()),'QUOTE_REQUIRED_UI');
   const quote=a.p.waitForResponse(r=>new URL(r.url()).pathname===O+'/transferencia/cotizar'&&r.request().method()==='POST');
   await modal.getByRole('button',{name:'Cotizar transferencia',exact:true}).click();
   must((await quote).status()===409,'QUOTE_REJECTED_UI');await modal.getByRole('alert').waitFor();
   must(/tasa dirigida/i.test(await modal.getByRole('alert').innerText())&&!(await submit.isEnabled()),'QUOTE_EXPLICIT_UI');
   await modal.screenshot({path:out+'/'+a.k+'-fx-fail-closed.png'});result.uiFxGuard++;result.visual++;persist();
  }
 }
 result.reader=true;await health();result.postflight=true;stage('PASS');
}finally{persist();if(browser)await browser.close()}})().catch(e=>{console.error('AUD06_LIVE_FAIL',step,/^[A-Z0-9_]+$/.test(String(e?.message||''))?e.message:e?.name||'Error');process.exitCode=1});
