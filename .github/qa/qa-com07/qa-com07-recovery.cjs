'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='eaaaba06d18e3d8c592553b42b8b419a876d6e97',frontend='984fcaa74ccfb1700811a9014222324779be3e4a';
const mark='QA COM07 TEMP 20261228L',prefix='qa.com07.20261228l.',route='/admin/vitrina-comercial';
const sameTitle=mark+" <b>literal</b> & comercial";
const result={backend,frontend,preflight:false,postflight:false,auth:0,negative:0,concurrency:false,retry:false,publicPrivate:false,expiry:false,hidden:false,spoof:false,performance:[],writes:0};
const actors=['platform','companyA','companyB'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){console.log('QA_COM07_STEP '+scope+'_'+stage);}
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
   if(v?.titulo!==sameTitle||v.tipo!==4||v.modo!==1||![2,3].includes(v.estado)||![5,6,7,20].includes(v.prioridad)||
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
  ck(key,'AUTHENTICATED');result.auth++;return{ctx,p,headers,fixture:t,key,writes};
 }catch(e){await ctx.close();throw e;}
}
async function read(actor,url,allow=[200]){
 need(url==='/api/saas/plataforma/catalogo-modulos'||/^\/api\/empresas\/\d+\/vitrina\/campanas(?:\/pagina|\/opciones)?(?:\?.*)?$/.test(url),'ROUTE_DENIED');
 const r=await actor.ctx.request.get(ADMIN+url,{headers:actor.headers,timeout:45000,failOnStatusCode:false,maxRedirects:0});
 need(allow.includes(r.status()),'READ_'+actor.key+'_'+r.status());return r;
}
async function list(actor,id){return await data(await read(actor,path(id)));}
async function modal(p,label){await p.getByRole('dialog').getByRole('button',{name:label,exact:true}).click();}
async function saveUi(actor,priority){
 const p=actor.p,b=editor(p).getByRole('button',{name:'Guardar campaña',exact:true});
 await b.waitFor({state:'visible'});
 await p.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Guardar campaña"]');return !!b&&!b.disabled;},{},{timeout:50000});
 await editor(p).getByRole('spinbutton',{name:/Prioridad/}).fill(String(priority));
 await b.click();
 const res=p.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===path(actor.fixture.empresa)+'/'+actor.fixture.campanas.TEMPORADA,{timeout:60000});
 await modal(p,'Guardar cambios');const response=await res, status=response.status();
 need([200,409].includes(status),'UI_SAVE_STATUS_'+status);
 if(status===409){
  await p.getByText('No se pudo confirmar la escritura. Descarta y recarga antes de volver a guardar.',{exact:true}).waitFor({timeout:30000});
  need(!await b.isEnabled(),'STALE_SAVE_NOT_DISABLED');return {status};
 }
 const c=await data(response);need(c.id===actor.fixture.campanas.TEMPORADA&&c.prioridad===priority&&c.titulo===sameTitle,'UI_SAVE_CONTRACT');
 await listPage(p).waitFor({state:'visible'});return {status,c};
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
const compare=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function bodyFrom(c,over={}){return {version:c.version,tipo:c.tipo,estado:c.estado,modo:c.modo,titulo:c.titulo,
 prioridad:c.prioridad,limite:c.limite,inicio:c.inicio,fin:c.fin,productos:c.productos,categorias:c.categorias,
 rankingDias:c.rankingDias??null,rankingCanal:c.rankingCanal??null,rankingCriterio:c.rankingCriterio??null,...over};}
function row(c,id){const x=c.filter(y=>y.id===id);need(x.length===1,'CAMPAIGN_ROW_ID');return x[0];}
async function requestPut(actor,empresa,id,body,allowed,fixture){
 // Never issue mutations outside the exact synthetic tenants/campaign IDs supplied by the lease.
 const t=[fixture.A,fixture.B].find(x=>x.empresa===empresa);
 need(t&&[fixture.A.campanas.TEMPORADA,fixture.B.campanas.TEMPORADA].includes(id),'WRITE_TARGET_DENIED');
 need(body.titulo===sameTitle&&body.tipo===4&&[1,2].includes(body.modo)&&[2,3].includes(body.estado)&&
   Number.isInteger(body.version)&&body.version>=1&&body.version<=6&&[0,5,6,7,20].includes(body.prioridad)&&body.limite===5&&
   body.productos.every(x=>[fixture.A.producto,fixture.B.producto].includes(x))&&
   body.categorias.every(x=>[fixture.A.categoria,fixture.B.categoria].includes(x)),'WRITE_PAYLOAD_DENIED');
 const r=await actor.ctx.request.put(ADMIN+path(empresa)+'/'+id,{headers:{...actor.headers,'content-type':'application/json'},data:body,timeout:45000,failOnStatusCode:false,maxRedirects:0});
 need(allowed.includes(r.status()),'PUT_'+actor.key+'_'+r.status());
 if(r.status()===200){result.writes++;return await data(r);}
 result.negative++;
 // Denials may not leak tenant names, product IDs, raw SQL or internal stack details.
 const msg=await r.text();
 need(!msg.includes(mark+' EMPRESA B')&&!msg.includes(mark+' PRODUCTO B')&&!/StackTrace|MySqlException|SELECT\s+FROM/i.test(msg),'DENIAL_LEAK');
 return null;
}
function dataPrivacy(o){
 if(!o||typeof o!=='object')return;
 for(const [k,v] of Object.entries(o)){
    need(!/^(empresaId|usuarioId|clienteId|costo|costoUnitario|facturaId|ventaId|valoresAnteriores|valoresNuevos|rankingDias|rankingCanal|rankingCriterio|passwordHash|token|emailPrivado)$/i.test(k),'PUBLIC_PRIVATE_FIELD');
    dataPrivacy(v);
 }
}
async function publicCheck(t,k,hidden=false,measure=false){
 const url=PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+t.slug),start=performance.now();
 const r=await fetch(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});
 need(r.status===200&&(r.headers.get('cache-control')||'').includes('no-store'),'PUBLIC_BINDING_'+k);
 let j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'PUBLIC_RESPONSE');j=j.data??j;
 need(j.slug===t.slug&&/^[0-9a-f]{64}$/.test(j.ambito)&&j.portada.errorCampanas!==true,'PUBLIC_TENANT_'+k);
 const c=j.portada.campanas;
 need(Array.isArray(c)&&c.length===(k==='B'?1:hidden?1:2),'PUBLIC_COUNT_'+k);
 const temp=c.find(x=>x.id===t.campanas.TEMPORADA);
 need(Boolean(temp)===!hidden,'SAME_TITLE_VISIBILITY_'+k);
 if(temp)need(temp.titulo===sameTitle&&temp.productos.length===1&&temp.productos[0].id===t.producto,'SAME_TITLE_SCOPE_'+k);
 for(const x of c){
  need(compare(Object.keys(x).sort(),['id','productos','tipo','titulo']),'CAMPAIGN_DTO_ALLOWLIST');
  const p=x.productos[0];need(x.productos.length===1&&p.id===t.producto&&p.precio===(k==='A'?100:120)&&p.cantidadDisponible===8&&!p.estaAgotado,'PUBLIC_STOCK_PRICE_'+k);
  const fields=new Set(['id','slug','nombre','descripcionResumen','categoriaId','categoriaNombre','marcaNombre','modeloNombre','precio','precioOferta','ofertaActiva','ofertaNombre','ahorro','porcentajeAhorro','cantidadDisponible','estaAgotado','estadoDisponibilidad','esDestacado','fechaCreacion','imagenes','imagenPrincipalUrl','modelos']);
  const variantFields=new Set(['productoVarianteId','imagenes','modeloId','modeloNombre','marcaNombre','sku','precio','precioOferta','ofertaActiva','ofertaNombre','ahorro','porcentajeAhorro','cantidadDisponible','estaAgotado','estadoDisponibilidad']);
  need(Object.keys(p).every(k=>fields.has(k))&&p.modelos.every(m=>Object.keys(m).every(k=>variantFields.has(k))),'PRODUCT_PUBLIC_ALLOWLIST');
  dataPrivacy(x);
 }
 if(measure)result.performance.push({tenant:k,ms:Math.round(performance.now()-start)});
 return j;
}
async function publicDom(browser,t,k,hidden=false,capture=false){
 const ctx=await browser.newContext({baseURL:PUBLIC,viewport:{width:390,height:844}});
 try{
  const p=await ctx.newPage(),bad=[];p.on('pageerror',()=>bad.push('pageerror'));
  p.on('request',req=>{const u=new URL(req.url());if(u.origin===PUBLIC&&u.pathname.startsWith('/api/'))bad.push('private');});
  await p.goto('/'+t.slug,{waitUntil:'domcontentloaded'});
  await p.locator('.campaign-section').first().waitFor({timeout:60000});
  const heading=p.locator('#campana-'+t.campanas.TEMPORADA);
  need(await heading.count()===(hidden?0:1),'DOM_VISIBILITY');
  if(!hidden){
   need((await heading.textContent()).trim()===sameTitle&&await heading.locator('b').count()===0,'LITERAL_MARKUP_NOT_ESCAPED');
  }
  await p.getByRole('button',{name:'Abrir navegación'}).click();
  const nav=p.getByRole('navigation',{name:'Navegación móvil'});
  const link=nav.locator('a[href*="#campana-'+t.campanas.TEMPORADA+'"]');
  need(await link.count()===(hidden?0:1),'DYNAMIC_LINK_VISIBILITY');
  if(!hidden)need((await link.textContent()).trim()===sameTitle&&await link.locator('b').count()===0,'DYNAMIC_LINK_LITERAL');
  await p.getByRole('button',{name:'Cerrar navegación'}).click();
  need(bad.length===0,'PRIVATE_OR_JS_ERROR');
  if(capture)await p.screenshot({path:process.env.RUNNER_TEMP+'/qa-com07-'+k+'-'+(hidden?'hidden':'visible')+'.png',fullPage:true});
 }finally{await ctx.close();}
}
async function inspect(browser,s){
 const a=s.fixture.A,b=s.fixture.B;
 for(const t of [a,b])need(t&&['empresa','producto','categoria','variant'].every(k=>Number.isInteger(t[k])&&t[k]>0)&&t.campanas&&/^qa-com07-20261228l-[ab]$/.test(t.slug),'FIXTURE');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.campanas.TEMPORADA!==b.campanas.TEMPORADA,'FIXTURE_SCOPE');
 const A=await login(browser,'companyA',s.companyA,s.fixture);let A2,B,P;
 try{
  B=await login(browser,'companyB',s.companyB,s.fixture);P=await login(browser,'platform',s.platform,s.fixture);
  await visit(A);await visit(B);
  const la=await list(A,a.empresa),lb=await list(B,b.empresa),ca=row(la,a.campanas.TEMPORADA),cb=row(lb,b.campanas.TEMPORADA);
  need(ca.titulo===sameTitle&&cb.titulo===sameTitle&&ca.version===1&&cb.version===1,'INITIAL_CONTRACT');
  ck('AB','NEGATIVE_ROLES_IDS');
  for(const [actor,id] of [[A,b.empresa],[B,a.empresa],[P,a.empresa],[P,b.empresa]]){await read(actor,path(id),[401,403,404]);result.negative++;}
  await requestPut(B,b.empresa,cb.id,bodyFrom(cb,{prioridad:7}),[401,403],s.fixture);
  await requestPut(P,a.empresa,ca.id,bodyFrom(ca,{prioridad:7}),[401,403],s.fixture);
  await requestPut(A,a.empresa,cb.id,bodyFrom(ca,{prioridad:7}),[400,404,422],s.fixture);
  await requestPut(A,b.empresa,cb.id,bodyFrom(cb,{prioridad:7}),[401,403,404],s.fixture);
  await requestPut(A,a.empresa,ca.id,bodyFrom(ca,{prioridad:0}),[400,422],s.fixture);
  await requestPut(A,a.empresa,ca.id,bodyFrom(ca,{productos:[b.producto]}),[400,422],s.fixture);
  await requestPut(A,a.empresa,ca.id,bodyFrom(ca,{categorias:[b.categoria]}),[400,422],s.fixture);
  const options=path(a.empresa)+'/opciones?clase=productos&pagina=1&tamano=12';
  const opt=await data(await read(A,options+'&seleccionados='+b.producto));
  need(Array.isArray(opt.pagina.items)&&opt.pagina.items.length>0&&opt.pagina.items.every(x=>x.id!==b.producto)&&Array.isArray(opt.seleccionadas)&&opt.seleccionadas.length===0,'FOREIGN_SELECTION');
  result.normalSelection=true;
  const probe=await read(A,options+'&termino='+encodeURIComponent("' OR 1=1 --"),[200,403]);
  if(probe.status()===200){
   const x=await data(probe);need(x.pagina.items.length===0&&x.seleccionadas.length===0,'INJECTION_NONEMPTY');
  }else{
   const raw=await probe.text();need(!raw.includes(mark+' EMPRESA B')&&!raw.includes(mark+' PRODUCTO B')&&!/StackTrace|MySqlException|SELECT\s+FROM/i.test(raw),'INJECTION_DENIAL_LEAK');
  }
  result.injectionStatus=probe.status();result.negative++;
  ck('AB','SEPARATE_SELECTION_AND_INJECTION');
  need(row(await list(A,a.empresa),ca.id).version===1&&row(await list(B,b.empresa),cb.id).version===1,'NEGATIVE_MUTATED');
  const editB=listPage(B.p).getByRole('button',{name:'Editar '+sameTitle,exact:true});
  need(await editB.count()===0||!await editB.isEnabled(),'READER_UI_MUTATION');
  ck('AB','WARM_PUBLIC');const ja=await publicCheck(a,'A');const jb=await publicCheck(b,'B');need(ja.ambito!==jb.ambito,'PUBLIC_SCOPE');
  // This request targets only the temporary A slug. Tenant headers supplied by the client must not select B.
  const forged=await fetch(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+a.slug),{headers:{'x-empresa-id':String(b.empresa),'x-solqaryn-public-mode':'slug','x-solqaryn-public-address':b.slug,'authorization':'Bearer qa-invalid-synthetic'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});
  need([200,400,401,403,404].includes(forged.status),'SPOOF_STATUS');
  if(forged.status===200){let j=await forged.json();j=j.data??j;need(j.slug===a.slug&&j.ambito===ja.ambito&&j.portada.campanas.every(x=>x.productos.every(p=>p.id===a.producto)),'FORGED_TENANT_SCOPE');}
  result.spoof=true;
  await publicDom(browser,a,'A',false,true);await publicDom(browser,b,'B',false,true);
  for(let i=0;i<3;i++){await publicCheck(a,'A',false,true);await publicCheck(b,'B',false,true);}
  ck('A','CONCURRENT_EDITOR');
  A2=await login(browser,'companyA',s.companyA,s.fixture);await visit(A2);
  await abrir(A,sameTitle);await abrir(A2,sameTitle);
  const concurrent=await Promise.all([saveUi(A,5),saveUi(A2,6)]);
  need(compare(concurrent.map(x=>x.status).sort(),[200,409]),'CONCURRENT_200_409');
  const winner=concurrent.find(x=>x.status===200),loser=concurrent[0].status===409?A:A2;
  need(winner.c.version===2,'WINNER_VERSION');result.concurrency=true;
  ck('A','RETRY');
  await visit(loser);await abrir(loser,sameTitle);
  const retried=await saveUi(loser,7);need(retried.status===200&&retried.c.version===3,'RETRY_VERSION');result.retry=true;
  let current=row(await list(A,a.empresa),ca.id);need(current.version===3,'SERVER_RETRY_VERSION');
  ck('AB','PAUSE');
  current=await requestPut(A,a.empresa,ca.id,bodyFrom(current,{estado:3}),[200],s.fixture);need(current.version===4&&!current.vigente,'PAUSE_VERSION');
  await publicCheck(a,'A',true);await publicCheck(b,'B');await publicDom(browser,a,'A',true,true);result.hidden=true;
  ck('AB','RESTORE');
  current=await requestPut(A,a.empresa,ca.id,bodyFrom(current,{estado:2,prioridad:20}),[200],s.fixture);need(current.version===5&&current.vigente,'RESTORE_VERSION');
  await publicCheck(a,'A');await publicCheck(b,'B');
  ck('AB','EXPIRE');
  const fin=new Date(Date.now()-60000).toISOString();
  current=await requestPut(A,a.empresa,ca.id,bodyFrom(current,{fin}),[200],s.fixture);need(current.version===6&&!current.vigente,'EXPIRY_VERSION');
  await publicCheck(a,'A',true);await publicCheck(b,'B');await publicDom(browser,a,'A',true);
  current=await requestPut(A,a.empresa,ca.id,bodyFrom(current,{fin:null}),[200],s.fixture);need(current.version===7&&current.vigente&&current.prioridad===20,'FINAL_RESTORE_VERSION');
  await publicCheck(a,'A');await publicCheck(b,'B');result.expiry=true;
  need(row(await list(B,b.empresa),cb.id).version===1,'B_VERSION_MUTATED');
  const anon=await fetch(ADMIN+path(a.empresa),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  const denied=await fetch(PUBLIC+path(a.empresa),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status)&&[401,403,404].includes(denied.status),'PUBLIC_PRIVATE');result.publicPrivate=true;
  result.writes+=3;need(result.writes===7,'INVALID_WRITE_COUNT');need(result.performance.length===6,'PERFORMANCE_SAMPLE_COUNT'); // three UI attempts, two commits and one 409; four API writes
 }finally{await A.ctx.close();if(A2)await A2.ctx.close();if(B)await B.ctx.close();if(P)await P.ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM07_LIVE_EPHEMERAL||'{}');delete process.env.QA_COM07_LIVE_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 let browser;
 try{
  await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;
  console.log('QA_COM07_LIVE=PASS AUTH_CONTEXTS='+result.auth+' NEGATIVE='+result.negative+' CONCURRENCY_200_409=PASS RETRY=PASS EXPIRY=PASS NO_STORE=PASS PUBLIC_PRIVATE=PASS SPOOF=PASS');
 }catch(e){result.error=safe(e);console.error('QA_COM07_LIVE_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com07-live.json',JSON.stringify(result,null,2));}
})();
