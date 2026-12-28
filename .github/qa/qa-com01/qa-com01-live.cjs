'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='589b9ed40dc19fe49017e1ff4c74c13edd01b55a',frontend='394384cae6561d1b6b77d942b8eac5e14223b067';
const mark='QA COM01 TEMP 20261228A',prefix='qa.com01.20261228a.';
const result={backend,frontend,preflight:false,postflight:false,platform:null,empresaA:null,empresaB:null,reader:null,crossTenant:false,anonymous:false};
const actors=['platform','companyA','companyB','readerA'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){console.log('QA_COM01_STEP '+scope+'_'+stage);}
const path=id=>'/api/empresas/'+id+'/vitrina/campanas';
async function data(r){need(r.status()===200,'API_STATUS_'+r.status());const j=await r.json();return j.data??j;}
async function health(){
 const opts={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(35000)};
 const ready=await fetch(RENDER+'/health/ready',opts);
 let j=await ready.json();need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
 const h=await fetch(ADMIN+'/api/health',opts);
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===backend&&h.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_MISMATCH');
 const p=await fetch(PUBLIC+'/',opts);need(p.status===200&&(p.headers.get('x-robots-tag')||'').includes('noindex'),'PUBLIC_NOT_READY');
}
async function login(browser,key,password,fixture){
 const plat=key==='platform',t=key==='companyB'?fixture.B:fixture.A;
 const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
 try{
  await ctx.route('**/*',async rt=>{
   const r=rt.request(),u=new URL(r.url()),m=r.method();
   if(u.origin!==ADMIN)return rt.abort();
   if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return rt.continue();
   return rt.abort();
  });
  const p=await ctx.newPage();ck(key,'LOGIN_FORM');await p.goto('/login',{waitUntil:'domcontentloaded'});
  await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+key);
  await p.locator('input[formcontrolname="password"]').fill(password);
  const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
  await p.locator('form button[type="submit"]').click();
  const log=await data(await pr);need(log.nombreUsuario===prefix+key&&Boolean(log.sesionPlataforma)===plat,'LOGIN_SCOPE');
  if(!plat)need(log.empresaEntradaId===t.empresa,'TENANT_MISMATCH');
  await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
  const conf=plat?'/api/tema-visual/base':'/api/empresa-configuracion/tenant/'+t.empresa;
  const ready=p.waitForResponse(r=>new URL(r.url()).pathname===conf&&r.request().method()==='GET',{timeout:60000});
  await p.goto(plat?'/plataforma/configuracion':'/configuracion',{waitUntil:'domcontentloaded'});
  const response=await ready;await data(response);
  const all=await response.request().allHeaders();
  const headers={...Object.fromEntries(Object.entries(all).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+(plat?'/plataforma/configuracion':'/configuracion')};
  need(Boolean(headers.authorization)||Boolean(headers.cookie),'AUTH_HEADER_MISSING');
  await p.locator('app-identidad-visual-editor').waitFor({state:'visible',timeout:45000});
  for(const width of [360,375,1280]){await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:8000});}
  ck(key,'AUTHENTICATED');return{ctx,p,headers,fixture:t,key};
 }catch(e){await ctx.close();throw e;}
}
function dto(x,k,over={}){
 return {version:0,tipo:4,estado:1,modo:1,titulo:mark+' CAMPANA '+k,prioridad:5,limite:8,inicio:null,fin:null,productos:[x.producto],categorias:[x.categoria],...over};
}
async function call(actor,method,url,payload,allow){
 need(url.startsWith('/api/empresas/')&&/^\/api\/empresas\/\d+\/vitrina\/campanas(?:\/\d+)?$/.test(url)||method==='GET'&&url==='/api/saas/plataforma/catalogo-modulos','ROUTE_DENIED');
 const opts={headers:actor.headers,failOnStatusCode:false,timeout:45000,maxRedirects:0};
 if(payload){need(payload.titulo===mark+' CAMPANA A'||payload.titulo===mark+' CAMPANA B','MARKER_DENIED');opts.data=payload;}
 const r=await actor.ctx.request.fetch(ADMIN+url,{...opts,method});
 need(allow.includes(r.status()),'HTTP_'+actor.key+'_'+method+'_'+r.status());
 return r;
}
async function list(actor,id){const r=await call(actor,'GET',path(id),null,[200]);const d=await data(r);need(Array.isArray(d),'LIST_CONTRACT');return d;}
async function inspect(browser,secret){
 const a=secret.fixture.A,b=secret.fixture.B;
 for(const t of [a,b])need(t&&Object.values(t).every(x=>Number.isInteger(x)&&x>0),'FIXTURE_INVALID');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.categoria!==b.categoria,'FIXTURE_DUPLICATE');
 const opened=[];
 try{
  const pl=await login(browser,'platform',secret.platform,secret.fixture);opened.push(pl.ctx);
  const cat=await data(await call(pl,'GET','/api/saas/plataforma/catalogo-modulos',null,[200]));
  need(cat.includes('VITRINACOMERCIAL'),'PLATFORM_CATALOG_MISSING');
  await call(pl,'GET',path(a.empresa),null,[403]);result.platform={login:true,catalog:true,directCompanyDenied:true,viewport:[360,375,1280]};
  const A=await login(browser,'companyA',secret.companyA,secret.fixture);opened.push(A.ctx);
  const B=await login(browser,'companyB',secret.companyB,secret.fixture);opened.push(B.ctx);
  const R=await login(browser,'readerA',secret.readerA,secret.fixture);opened.push(R.ctx);
  need((await list(A,a.empresa)).length===0&&(await list(B,b.empresa)).length===0,'BASELINE_NOT_EMPTY');
  ck('A','NEGATIVE');
  await call(A,'POST',path(a.empresa),dto(a,'A',{productos:[b.producto]}),[400,409]);
  await call(A,'POST',path(a.empresa),dto(a,'A',{categorias:[b.categoria]}),[400,409]);
  await call(A,'POST',path(a.empresa),dto(a,'A',{productos:[a.producto,a.producto]}),[400,409]);
  await call(A,'POST',path(a.empresa),dto(a,'A',{inicio:'2027-02-01T00:00:00Z',fin:'2027-01-01T00:00:00Z'}),[400,409]);
  await call(A,'GET',path(b.empresa),null,[403]);await call(B,'GET',path(a.empresa),null,[403]);
  need((await list(A,a.empresa)).length===0,'NEGATIVE_WROTE');
  ck('A','DRAFT');const ca=await data(await call(A,'POST',path(a.empresa),dto(a,'A'),[200]));
  need(Number.isInteger(ca.id)&&ca.id>0&&ca.version===1&&ca.estado===1&&!ca.vigente&&ca.productos.includes(a.producto)&&ca.categorias.includes(a.categoria),'DRAFT_RESULT');
  const cb=await data(await call(B,'POST',path(b.empresa),dto(b,'B'),[200]));
  need(Number.isInteger(cb.id)&&cb.id>0&&cb.version===1&&cb.estado===1&&!cb.vigente&&cb.productos.includes(b.producto)&&cb.categorias.includes(b.categoria),'B_DRAFT');
  need((await list(A,a.empresa)).length===1&&(await list(A,a.empresa))[0].id===ca.id&&(await list(B,b.empresa)).length===1&&(await list(B,b.empresa))[0].id===cb.id,'AB_LIST');
  await call(A,'PUT',path(b.empresa)+'/'+cb.id,dto(b,'B',{version:1,estado:3}),[403]);
  result.crossTenant=true;
  ck('A','PUBLISH');const active=await data(await call(A,'PUT',path(a.empresa)+'/'+ca.id,dto(a,'A',{version:1,estado:2}),[200]));
  need(active.id===ca.id&&active.version===2&&active.estado===2&&active.vigente,'PUBLICATION_STATE');
  ck('A','CONCURRENT_PAUSE');const pause=dto(a,'A',{version:2,estado:3});
  const rr=await Promise.all([call(A,'PUT',path(a.empresa)+'/'+ca.id,pause,[200,409]),call(A,'PUT',path(a.empresa)+'/'+ca.id,pause,[200,409])]);
  need(rr.map(x=>x.status()).sort().join(',')==='200,409','CONCURRENT_RESULT');
  const end=(await list(A,a.empresa))[0];need(end.id===ca.id&&end.version===3&&end.estado===3&&!end.vigente,'PAUSE_RESULT');
  const read=await list(R,a.empresa);need(read.length===1&&read[0].id===ca.id&&read[0].version===3,'READER_READ');
  await call(R,'POST',path(a.empresa),dto(a,'A'),[403]);await call(R,'PUT',path(a.empresa)+'/'+ca.id,dto(a,'A',{version:3,estado:2}),[403]);
  const anon=await fetch(ADMIN+path(a.empresa),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status),'ANON_PRIVATE_EXPOSED');
  const pub=await fetch(PUBLIC+path(a.empresa),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403,404].includes(pub.status),'PUBLIC_PRIVATE_EXPOSED');
  result.anonymous=true;result.empresaA={login:true,id:ca.id,version:3,negativeGuards:4,draft:true,publication:true,concurrentPause:true,viewport:[360,375,1280]};
  result.empresaB={login:true,id:cb.id,version:1,isolated:true,viewport:[360,375,1280]};result.reader={login:true,read:true,writeDenied:2};
 }finally{for(const ctx of opened)await ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM01_EPHEMERAL||'{}');delete process.env.QA_COM01_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 need(new Set(actors.map(k=>s[k])).size===4,'SECRET_REUSE');let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;console.log('QA_COM01_LIVE=PASS catalog=PASS AB=PASS concurrency=PASS RBAC=PASS public_private=PASS');}
 catch(e){result.error=safe(e);console.error('QA_COM01_LIVE_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com01-live.json',JSON.stringify(result,null,2));}
})();
