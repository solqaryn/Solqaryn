'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='9052f937f463cd4894fb21bd8bf471c9a215bc91',frontend='9052f937f463cd4894fb21bd8bf471c9a215bc91';
const mark='QA COM02 TEMP 20261228C',prefix='qa.com02.20261228c.',route='/admin/vitrina-comercial';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const result={backend,frontend,preflight:false,postflight:false,platform:null,empresaA:null,empresaB:null,reader:null,crossTenant:false,publicPrivate:false};
const actors=['companyA','companyB','readerA'];
result.priorPlatformArtifact=18061976236;result.lastStep='PREFLIGHT';
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){result.lastStep=scope+'_'+stage;console.log('QA_COM02_STEP '+result.lastStep);}
const path=id=>'/api/empresas/'+id+'/vitrina/campanas';
const listPage=p=>p.getByRole('region',{name:'Listado de campañas'});
const editor=p=>p.getByRole('region',{name:'Editor de campaña'});
async function data(r){need(r.status()===200,'API_STATUS_'+r.status());const j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'API_RESPONSE');return j.data??j;}
async function health(){
 const opts={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(35000)};
 const ready=await fetch(RENDER+'/health/ready',opts);const j=await ready.json();
 need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
 const h=await fetch(ADMIN+'/api/health',opts);
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===backend&&h.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_MISMATCH');
 const pub=await fetch(PUBLIC+'/',opts);need(pub.status===200&&(pub.headers.get('x-robots-tag')||'').includes('noindex'),'PUBLIC_NOT_READY');
 const denied=await fetch(PUBLIC+route,opts);need(denied.status===404,'PUBLIC_ADMIN_EXPOSED');
}
async function login(browser,key,password,fixture){
 const plat=key==='platform',t=key==='companyB'?fixture.B:fixture.A;
 const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});const writes=[];
 try{
  await ctx.route('**/*',async rt=>{
   const r=rt.request(),u=new URL(r.url()),m=r.method();
   if(u.origin!==ADMIN)return rt.abort();
   if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return rt.continue();
   writes.push(m+' '+u.pathname);
   if(plat||key==='readerA')return rt.abort();
   const allowed=m==='POST'&&u.pathname===path(t.empresa)||m==='PUT'&&u.pathname.startsWith(path(t.empresa)+'/')&&/^\d+$/.test(u.pathname.slice(path(t.empresa).length+1));
   if(!allowed)return rt.abort();
   const v=r.postDataJSON(),k=key==='companyA'?'A':'B';
   if(v?.titulo!==mark+' CAMPANA '+k||!Array.isArray(v.productos)||!Array.isArray(v.categorias)||
      v.productos.length!==1||v.productos[0]!==t.producto||v.categorias.length!==1||v.categorias[0]!==t.categoria)return rt.abort();
   return rt.continue();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(90000);
  ck(key,'LOGIN_FORM');await p.goto('/login',{waitUntil:'domcontentloaded'});
  await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+key);
  await p.locator('input[formcontrolname="password"]').fill(password);
  const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:90000});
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
  ck(key,'AUTHENTICATED');return{ctx,p,headers,fixture:t,key,writes};
 }catch(e){await ctx.close();throw e;}
}
async function read(actor,url,allow=[200]){
 need(url==='/api/saas/plataforma/catalogo-modulos'||/^\/api\/empresas\/\d+\/vitrina\/campanas(?:\/pagina|\/opciones)?(?:\?.*)?$/.test(url),'ROUTE_DENIED');
 const r=await actor.ctx.request.get(ADMIN+url,{headers:actor.headers,timeout:45000,failOnStatusCode:false,maxRedirects:0});
 need(allow.includes(r.status()),'READ_'+actor.key+'_'+r.status());return r;
}
async function list(actor,id){return await data(await read(actor,path(id)));}
async function resp(actor){
 for(const width of widths){
  await actor.p.setViewportSize({width,height:900});
  await actor.p.waitForFunction(()=>{const e=document.querySelector('app-vitrina-comercial');return !!e&&e.scrollWidth<=e.clientWidth+2&&document.documentElement.scrollWidth<=innerWidth+2;},{},{timeout:10000});
 }
 await actor.p.setViewportSize({width:1280,height:900});
}
async function modal(p,label){await p.getByRole('dialog').getByRole('button',{name:label,exact:true}).click();}
async function fillEditor(actor,k){
 const p=actor.p,e=editor(p),title=mark+' CAMPANA '+k;
 await e.getByLabel('Título',{exact:true}).fill(title);
 await e.getByRole('combobox',{name:/^Tipo/}).selectOption({label:'Temporada'});
 await e.getByLabel('Prioridad (menor = primero)',{exact:true}).fill('3');
 await e.getByLabel('Cantidad máxima',{exact:true}).fill('5');
 await e.getByLabel('Inicio UTC',{exact:true}).fill('2020-01-01T00:00');
 await e.getByLabel('Fin UTC',{exact:true}).fill('2099-01-01T00:00');
 await e.getByLabel('Buscar productos',{exact:true}).fill(mark+' PRODUCTO '+k);
 await e.getByRole('button',{name:'Seleccionar '+mark+' PRODUCTO '+k,exact:true}).click();
 await e.getByLabel('Buscar categorías',{exact:true}).fill(mark+' CATEGORIA '+k);
 await e.getByRole('button',{name:'Seleccionar '+mark+' CATEGORIA '+k,exact:true}).click();
 need(await e.getByText(mark+' PRODUCTO '+(k==='A'?'B':'A'),{exact:true}).count()===0,'CATALOG_CROSS_TENANT');
}
async function save(actor,method,expectedVersion,expectedState){
 const p=actor.p,b=editor(p).getByRole('button',{name:'Guardar campaña',exact:true});
 await b.waitFor({state:'visible'});await p.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Guardar campaña"]');return !!b&&!b.disabled;},{},{timeout:90000});
 await b.click();
 const res=p.waitForResponse(r=>r.request().method()===method&&new URL(r.url()).pathname.startsWith(path(actor.fixture.empresa)),{timeout:60000});
 await modal(p,'Guardar cambios');const c=await data(await res);
 need(c.version===expectedVersion&&c.estado===expectedState&&c.productos.length===1&&c.productos[0]===actor.fixture.producto&&c.categorias.length===1&&c.categorias[0]===actor.fixture.categoria,'SAVED_CONTRACT');
 await listPage(p).waitFor({state:'visible'});return c;
}
async function abrir(actor,title){await listPage(actor.p).getByRole('button',{name:'Editar '+title,exact:true}).click();await editor(actor.p).waitFor({state:'visible'});}
async function visit(actor){await actor.p.goto(route,{waitUntil:'domcontentloaded'});await listPage(actor.p).waitFor({state:'visible',timeout:90000});}
async function inspect(browser,s){
 const a=s.fixture.A,b=s.fixture.B;for(const x of [a,b])need(x&&Object.values(x).every(v=>Number.isInteger(v)&&v>0),'FIXTURE');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.categoria!==b.categoria,'FIXTURE_DUPLICATE');
 const opened=[];
 try{
  const A=await login(browser,'companyA',s.companyA,s.fixture);opened.push(A.ctx);ck('A','VISIT');await visit(A);
  ck('A','EMPTY_LIST');await listPage(A.p).getByText('No hay campañas para mostrar.',{exact:true}).waitFor({state:'visible',timeout:90000});
  need((await list(A,a.empresa)).length===0,'A_BASELINE');ck('A','RESPONSIVE_LIST');await resp(A);
  const p=A.p,e=editor(p),newButton=p.getByRole('button',{name:'Nueva campaña',exact:true});
  ck('A','NEW_READY');await newButton.waitFor({state:'visible',timeout:90000});
  await p.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Nueva campaña"]');return !!b&&!b.disabled;},{},{timeout:90000});
  ck('A','NEW_KEYBOARD');await newButton.focus();need(await newButton.evaluate(b=>document.activeElement===b),'NEW_NOT_FOCUSED');await p.keyboard.press('Enter');
  await e.waitFor({state:'visible',timeout:90000});ck('A','EDITOR_OPEN');
  ck('A','PREVIEW_CANCEL');await e.getByLabel('Título',{exact:true}).fill(mark+' CANCELAR');await e.getByRole('button',{name:'Vista previa',exact:true}).click();
  need((await e.getByRole('region',{name:'Vista previa de campaña'}).innerText()).includes(mark+' CANCELAR'),'PREVIEW');
  await e.getByRole('button',{name:'Descartar cambios',exact:true}).click();await modal(p,'Continuar editando');await e.waitFor({state:'visible'});
  await e.getByRole('button',{name:'Descartar cambios',exact:true}).click();await modal(p,'Descartar cambios');await listPage(p).waitFor({state:'visible'});
  need(A.writes.length===0&&(await list(A,a.empresa)).length===0,'CANCEL_WROTE');ck('A','CANCEL_VERIFIED');
  await listPage(A.p).getByText('No hay campañas para mostrar.',{exact:true}).waitFor({state:'visible',timeout:90000});
  await newButton.click({timeout:90000});await e.waitFor({state:'visible',timeout:90000});ck('A','EDITOR_FIELDS');await fillEditor(A,'A');ck('A','RESPONSIVE_EDITOR');await resp(A);
  await e.getByLabel('Título',{exact:true}).focus();await p.keyboard.press('Tab');
  need(await p.evaluate(()=>document.activeElement?.matches(':focus-visible')),'KEYBOARD_FOCUS');
  await e.getByRole('button',{name:'Vista previa',exact:true}).click();need((await e.getByRole('region',{name:'Vista previa de campaña'}).innerText()).includes(mark+' PRODUCTO A'),'PREVIEW_REF');
  need(A.writes.length===0,'PREVIEW_WROTE');ck('A','SAVE_DRAFT');const ca=await save(A,'POST',1,1);
  await abrir(A,mark+' CAMPANA A');await e.getByRole('combobox',{name:/^Estado/}).selectOption({label:'Publicada'});ck('A','PUBLISH');const pub=await save(A,'PUT',2,2);need(pub.id===ca.id&&pub.vigente,'PUBLISH_RESULT');
  await abrir(A,mark+' CAMPANA A');await e.getByRole('combobox',{name:/^Estado/}).selectOption({label:'Pausada'});ck('A','PAUSE');const paused=await save(A,'PUT',3,3);need(paused.id===ca.id&&!paused.vigente&&A.writes.length===3,'PAUSE_RESULT');
  const actualA=await list(A,a.empresa);need(actualA.length===1&&actualA[0].id===ca.id&&actualA[0].version===3,'A_RELOAD');
  result.empresaA={login:true,id:ca.id,version:3,cancelNoWrites:true,previewNoWrites:true,keyboard:true,viewport:widths,mutations:3};
  const B=await login(browser,'companyB',s.companyB,s.fixture);opened.push(B.ctx);ck('B','VISIT');await visit(B);await listPage(B.p).getByText('No hay campañas para mostrar.',{exact:true}).waitFor({state:'visible',timeout:90000});
  need((await list(B,b.empresa)).length===0,'B_BASELINE');
  await read(A,path(b.empresa)+'/pagina',[403]);await read(B,path(a.empresa)+'/opciones?clase=productos',[403]);
  await B.p.getByRole('button',{name:'Nueva campaña',exact:true}).click();await editor(B.p).waitFor({state:'visible'});await fillEditor(B,'B');
  ck('B','SAVE_DRAFT');const cb=await save(B,'POST',1,1);
  need(B.writes.length===1,'B_WRITES');need((await list(B,b.empresa)).length===1&&(await list(A,a.empresa)).length===1,'AB_RELOAD');
  result.empresaB={login:true,id:cb.id,version:1,mutations:1,isolated:true};result.crossTenant=true;
  const R=await login(browser,'readerA',s.readerA,s.fixture);opened.push(R.ctx);ck('READER','VISIT');await visit(R);await listPage(R.p).getByText(mark+' CAMPANA A',{exact:true}).waitFor({state:'visible',timeout:90000});
  need(await R.p.getByRole('button',{name:'Nueva campaña',exact:true}).count()===0&&await listPage(R.p).getByRole('button',{name:'Editar '+mark+' CAMPANA A',exact:true}).count()===0,'READER_ACTIONS');
  need((await list(R,a.empresa)).length===1&&R.writes.length===0,'READER_READ');result.reader={login:true,read:true,writeControlsAbsent:true};
  const anon=await fetch(ADMIN+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  const pubdeny=await fetch(PUBLIC+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status)&&[401,403,404].includes(pubdeny.status),'PRIVATE_API_EXPOSED');result.publicPrivate=true;
 }finally{for(const ctx of opened)await ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM02_EPHEMERAL||'{}');delete process.env.QA_COM02_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 need(new Set(actors.map(k=>s[k])).size===3,'SECRET_REUSE');let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;console.log('QA_COM02_RECOVERY=PASS UI=PASS AB=PASS READER=PASS NO_CANCEL_WRITE=PASS WIDTHS=16');}
 catch(e){result.error=safe(e);console.error('QA_COM02_LIVE_FAIL '+result.error+' stage='+result.lastStep);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com02-live.json',JSON.stringify(result,null,2));}
})();
