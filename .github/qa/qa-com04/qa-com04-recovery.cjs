'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='63d26dca25cbca91200037db8c29ccae3120e3e9',frontend='63d26dca25cbca91200037db8c29ccae3120e3e9';
const mark='QA COM04 TEMP 20261228F',prefix='qa.com04.20261228f.',route='/admin/vitrina-comercial';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const result={backend,frontend,preflight:false,postflight:false,priorRun:52348217796,editor:false,pause:false,restore:false,publicPrivate:false};
const actors=['companyA'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){console.log('QA_COM04_STEP '+scope+'_'+stage);}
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
   if(key!=='companyA'||m!=='PUT'||u.pathname!==path(t.empresa)+'/'+t.campanas.TEMPORADA)return rt.abort();
   const v=r.postDataJSON();
   if(v?.titulo!==mark+' TEMPORADA A'||v.tipo!==4||v.modo!==1||![2,3].includes(v.estado)||
      !Array.isArray(v.productos)||!Array.isArray(v.categorias)||
      v.productos.length!==1||v.productos[0]!==t.producto||v.categorias.length!==1||v.categorias[0]!==t.categoria)return rt.abort();
   return rt.continue();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(45000);
  ck(key,'LOGIN_FORM');await p.goto('/login',{waitUntil:'domcontentloaded'});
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
  ck(key,'AUTHENTICATED');return{ctx,p,headers,fixture:t,key,writes};
 }catch(e){await ctx.close();throw e;}
}
async function read(actor,url,allow=[200]){
 need(url==='/api/saas/plataforma/catalogo-modulos'||/^\/api\/empresas\/\d+\/vitrina\/campanas(?:\/pagina|\/opciones)?(?:\?.*)?$/.test(url),'ROUTE_DENIED');
 const r=await actor.ctx.request.get(ADMIN+url,{headers:actor.headers,timeout:45000,failOnStatusCode:false,maxRedirects:0});
 need(allow.includes(r.status()),'READ_'+actor.key+'_'+r.status());return r;
}
async function list(actor,id){return await data(await read(actor,path(id)));}
async function modal(p,label){await p.getByRole('dialog').getByRole('button',{name:label,exact:true}).click();}
async function save(actor,method,expectedVersion,expectedState){
 const p=actor.p,b=editor(p).getByRole('button',{name:'Guardar campaña',exact:true});
 await b.waitFor({state:'visible'});await p.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Guardar campaña"]');return !!b&&!b.disabled;},{},{timeout:50000});
 await b.click();
 const res=p.waitForResponse(r=>r.request().method()===method&&new URL(r.url()).pathname.startsWith(path(actor.fixture.empresa)),{timeout:60000});
 await modal(p,'Guardar cambios');const c=await data(await res);
 need(c.version===expectedVersion&&c.estado===expectedState&&c.productos.length===1&&c.productos[0]===actor.fixture.producto&&c.categorias.length===1&&c.categorias[0]===actor.fixture.categoria,'SAVED_CONTRACT');
 await listPage(p).waitFor({state:'visible'});return c;
}
async function abrir(actor,title){
 const p=actor.p;
 ck('A','ROW_VISIBLE');
 const row=listPage(p).locator('li').filter({has:p.getByRole('heading',{name:title,exact:true})});
 await row.waitFor({state:'visible',timeout:45000});
 need(await row.count()===1,'DUPLICATE_ROW');
 const button=row.getByRole('button',{name:'Editar '+title,exact:true});
 ck('A','EDIT_BUTTON');
 await button.waitFor({state:'visible',timeout:15000}); await button.click();
 ck('A','EDITOR_VISIBLE');
 await editor(p).waitFor({state:'visible',timeout:15000});
 const control=editor(p).getByRole('combobox',{name:/^Estado/});
 ck('A','STATE_COMBOBOX');
 need(await control.count()===1,'STATE_COMBOBOX_COUNT');
 return control;
}
async function visit(actor){await actor.p.goto(route,{waitUntil:'domcontentloaded'});await listPage(actor.p).waitFor({state:'visible',timeout:60000});}
async function publication(t,k,paused=false){
 const r=await fetch(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+t.slug),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});
 need(r.status===200&&(r.headers.get('cache-control')||'').includes('no-store'),'PUBLIC_BINDING');
 let j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'PUBLIC_RESPONSE');j=j.data??j;
 need(j.slug===t.slug&&/^[0-9a-f]{64}$/.test(j.ambito)&&j.portada.errorCampanas!==true,'PUBLIC_TENANT');
 const c=j.portada.campanas,expected=k==='A'?(paused?['LIQUIDACION']:['LIQUIDACION','TEMPORADA']):['TEMPORADA'];
 need(Array.isArray(c)&&c.length===expected.length,'COLLECTION_COUNT_'+k);
 for(let i=0;i<c.length;i++){
  const type=expected[i],x=c[i],p=x.productos[0],precio=k==='A'?100:120;
  need(x.id===t.campanas[type]&&x.titulo===mark+' '+type+' '+k&&x.tipo===(type==='LIQUIDACION'?'Liquidacion':'Temporada'),'COLLECTION_PRIORITY_'+k);
  need(x.productos.length===1&&p.id===t.producto&&p.cantidadDisponible===8&&!p.estaAgotado,'COLLECTION_STOCK_'+k);
  need(p.precio===precio&&!p.ofertaActiva&&p.precioOferta==null,'NORMAL_PRICE_'+k);
  need(p.modelos.length===1&&p.modelos[0].productoVarianteId===t.variant&&p.modelos[0].cantidadDisponible===8&&!p.modelos[0].ofertaActiva,'VARIANT_STOCK_'+k);
  need(!t.excluidos.includes(p.id),'EXCLUDED_PRODUCT');
 }
 return j;
}
async function inspect(browser,s){
 const a=s.fixture.A,b=s.fixture.B;
 for(const x of [a,b])need(x&&['empresa','producto','categoria','variant'].every(k=>Number.isInteger(x[k])&&x[k]>0)&&Array.isArray(x.excluidos)&&x.campanas&&/^qa-com04-20261228f-[ab]$/.test(x.slug),'FIXTURE');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.categoria!==b.categoria&&a.excluidos.length===2&&b.excluidos.length===0,'FIXTURE_DUPLICATE');
 const A=await login(browser,'companyA',s.companyA,s.fixture);
 try{
  ck('A','LOAD_PAGE'); await visit(A);
  const la=await list(A,a.empresa);need(la.length===4&&la.every(x=>Object.values(a.campanas).includes(x.id)),'A_CAMPAIGN_SCOPE');
  ck('AB','PUBLIC_BASE');await publication(a,'A');await publication(b,'B');
  ck('A','PAUSE_OPEN');const c=await abrir(A,mark+' TEMPORADA A');
  ck('A','PAUSE_SELECT');await c.selectOption({label:'Pausada'});result.editor=true;
  ck('A','PAUSE_SAVE');const pa=await save(A,'PUT',2,3);need(pa.id===a.campanas.TEMPORADA&&!pa.vigente,'PAUSE');
  ck('AB','PAUSED_PUBLIC');await publication(a,'A',true);await publication(b,'B');result.pause=true;
  ck('A','RESTORE_OPEN');const d=await abrir(A,mark+' TEMPORADA A');
  ck('A','RESTORE_SELECT');await d.selectOption({label:'Publicada'});
  ck('A','RESTORE_SAVE');const re=await save(A,'PUT',3,2);need(re.id===a.campanas.TEMPORADA&&re.vigente,'RESTORE');
  ck('AB','RESTORED_PUBLIC');await publication(a,'A');await publication(b,'B');result.restore=true;
  need(A.writes.length===2,'UNEXPECTED_MUTATION');
  const anon=await fetch(ADMIN+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  const pubdeny=await fetch(PUBLIC+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status)&&[401,403,404].includes(pubdeny.status),'PRIVATE_API_EXPOSED');result.publicPrivate=true;
 }finally{await A.ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM04_RECOVERY_EPHEMERAL||'{}');delete process.env.QA_COM04_RECOVERY_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;console.log('QA_COM04_RECOVERY=PASS EDITOR=PASS PAUSED_RESTORED=PASS AB_PUBLIC=PASS PRIVATE_ISOLATION=PASS EXACT_POSTFLIGHT=PASS');}
 catch(e){result.error=safe(e);console.error('QA_COM04_RECOVERY_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com04-recovery.json',JSON.stringify(result,null,2));}
})();
