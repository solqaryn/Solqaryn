'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='2d4935058a5c8c5028e1b4b4500ccbf6abd29566',frontend='2d4935058a5c8c5028e1b4b4500ccbf6abd29566';
const mark='QA COM05 TEMP 20261228G',prefix='qa.com05.20261228g.',route='/admin/vitrina-comercial';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const result={backend,frontend,preflight:false,postflight:false,editor:false,scope:false,publicPrivate:false,rankChecks:0,responsive:0};
const actors=['platform','companyA','companyB'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){console.log('QA_COM05_STEP '+scope+'_'+stage);}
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
   if(key!=='companyA'||m!=='PUT'||u.pathname!==path(t.empresa)+'/'+t.campanas.RANKING)return rt.abort();
   const v=r.postDataJSON();
   if(v?.titulo!==mark+' RANKING A'||v.tipo!==6||v.modo!==2||v.estado!==2||
      !Array.isArray(v.productos)||!Array.isArray(v.categorias)||v.productos.length||v.categorias.length||
      ![1,30].includes(v.rankingDias)||![1,2,3].includes(v.rankingCanal)||![1,2].includes(v.rankingCriterio))return rt.abort();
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
async function save(actor,version,days,channel,criterion){
 const p=actor.p,b=editor(p).getByRole('button',{name:'Guardar campaña',exact:true});
 await b.waitFor({state:'visible'});
 await p.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Guardar campaña"]');return !!b&&!b.disabled;},{},{timeout:50000});
 await b.click();
 const res=p.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===path(actor.fixture.empresa)+'/'+actor.fixture.campanas.RANKING,{timeout:60000});
 await modal(p,'Guardar cambios');const c=await data(await res);
 need(c.version===version&&c.estado===2&&c.tipo===6&&c.modo===2&&c.rankingDias===days&&c.rankingCanal===channel&&c.rankingCriterio===criterion&&c.productos.length===0&&c.categorias.length===0,'SAVED_RANK_CONTRACT');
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
 const control=editor(p).getByRole('combobox',{name:/^Criterio del ranking/});
 ck('A','STATE_COMBOBOX');
 need(await control.count()===1,'STATE_COMBOBOX_COUNT');
 return control;
}
async function visit(actor){await actor.p.goto(route,{waitUntil:'domcontentloaded'});await listPage(actor.p).waitFor({state:'visible',timeout:60000});}
async function publication(t,k,expected){
 const r=await fetch(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+t.slug),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});
 need(r.status===200&&(r.headers.get('cache-control')||'').includes('no-store'),'PUBLIC_BINDING');
 let j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'PUBLIC_RESPONSE');j=j.data??j;
 need(j.slug===t.slug&&/^[0-9a-f]{64}$/.test(j.ambito)&&j.portada.errorCampanas!==true,'PUBLIC_TENANT');
 const c=j.portada.campanas;
 need(Array.isArray(c)&&c.length===(expected.length?1:0),'RANK_SECTION_COUNT_'+k);
 if(expected.length){
  const x=c[0];need(x.id===t.campanas.RANKING&&x.titulo===mark+' RANKING '+k&&x.tipo==='MasVendido','RANK_SECTION_'+k);
  need(x.productos.map(p=>p.id).join(',')===expected.join(','),'RANK_ORDER_'+k);
  const prices=k==='A'?new Map([[t.producto,100],[t.ordenERP[0],50],[t.ordenERP[1],25]]):new Map([[t.producto,120]]);
  for(const p of x.productos){
   need(prices.has(p.id)&&p.precio===prices.get(p.id)&&p.cantidadDisponible===8&&!p.estaAgotado&&!p.ofertaActiva&&p.precioOferta==null,'PUBLIC_PRICE_STOCK_'+k);
   need(!Object.keys(p).some(z=>/ventas|ranking|importeNeto|unidadesNetas|cliente|factura/i.test(z)),'PUBLIC_PRIVATE_METRICS');
  }
 }
 result.rankChecks++;return j;
}
async function publicResponsive(browser,t,expected){
 const ctx=await browser.newContext({baseURL:PUBLIC,viewport:{width:320,height:900}});
 try{
  const page=await ctx.newPage();await page.goto('/'+t.slug,{waitUntil:'domcontentloaded'});
  const section=page.getByRole('region',{name:mark+' RANKING '+(t.slug.endsWith('-a')?'A':'B')});
  await section.waitFor({state:'visible',timeout:60000});
  need(await section.locator('[data-commercial-card]').count()===expected.length,'PUBLIC_VISIBLE_CARDS');
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   const good=await section.evaluate(el=>{const r=el.getBoundingClientRect();const cards=[...el.querySelectorAll('[data-commercial-card]')];return document.documentElement.scrollWidth<=innerWidth+1&&r.left>=-1&&r.right<=innerWidth+1&&r.width>0&&cards.every(c=>{const x=c.getBoundingClientRect(),b=c.querySelector('h3 button')?.getBoundingClientRect();return x.left>=-1&&x.right<=innerWidth+1&&x.width>0&&b&&b.height>=24&&b.left>=x.left-1&&b.right<=x.right+1;});});
   need(good,'PUBLIC_OVERFLOW_'+width);result.responsive++;
   if([320,768,1440].includes(width))await page.screenshot({path:process.env.RUNNER_TEMP+'/qa-com05-'+t.slug.slice(-1)+'-'+width+'.png',fullPage:true});
  }
 }finally{await ctx.close();}
}
async function inspect(browser,s){
 const a=s.fixture.A,b=s.fixture.B;
 for(const x of [a,b])need(x&&['empresa','producto','categoria','variant'].every(k=>Number.isInteger(x[k])&&x[k]>0)&&Array.isArray(x.excluidos)&&x.campanas&&/^qa-com05-20261228g-[ab]$/.test(x.slug),'FIXTURE');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.ordenERP.length===2&&a.excluidos.length===1&&b.ordenERP.length===0,'FIXTURE_DUPLICATE');
 const A=await login(browser,'companyA',s.companyA,s.fixture);
 let B,P;
 try{
  B=await login(browser,'companyB',s.companyB,s.fixture);
  P=await login(browser,'platform',s.platform,s.fixture);
  await visit(A);await visit(B);
  const la=await list(A,a.empresa),lb=await list(B,b.empresa);
  need(la.length===2&&lb.length===1&&la.every(x=>Object.values(a.campanas).includes(x.id))&&lb[0].id===b.campanas.RANKING,'CAMPAIGN_SCOPE');
  await read(A,path(b.empresa),[401,403,404]);await read(B,path(a.empresa),[401,403,404]);await read(P,path(a.empresa),[401,403,404]);await read(P,path(b.empresa),[401,403,404]);
  result.scope=true;
  const units=[...a.ordenERP,a.producto],amount=[a.producto,...a.ordenERP],other=[b.producto];
  await publication(a,'A',units);await publication(b,'B',other);
  await publicResponsive(browser,a,units);await publicResponsive(browser,b,other);
  let version=1;
  async function change(days,channel,criterion,expected){
   const c=await abrir(A,mark+' RANKING A');
   await editor(A.p).getByRole('spinbutton',{name:/Período del ranking/}).fill(String(days));
   await editor(A.p).getByRole('combobox',{name:/^Canal del ranking/}).selectOption({label:['','Todos','Web','ERP'][channel]});
   await c.selectOption({label:criterion===1?'Unidades netas':'Importe de mercancía neto de devolución'});
   await save(A,++version,days,channel,criterion);
   await publication(a,'A',expected);await publication(b,'B',other);
  }
  ck('A','AMOUNT');await change(30,1,2,amount);
  ck('A','WEB');await change(30,2,2,[a.producto]);
  ck('A','ERP');await change(30,3,2,a.ordenERP);
  ck('A','PERIOD_EMPTY');await change(1,1,2,[]);
  ck('A','RESTORE');await change(30,1,1,units);
  result.editor=true;
  need(A.writes.length===5&&B.writes.length===0&&P.writes.length===0,'UNEXPECTED_MUTATION');
  const anon=await fetch(ADMIN+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  const pubdeny=await fetch(PUBLIC+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status)&&[401,403,404].includes(pubdeny.status),'PRIVATE_API_EXPOSED');result.publicPrivate=true;
 }finally{await A.ctx.close();if(B)await B.ctx.close();if(P)await P.ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM05_LIVE_EPHEMERAL||'{}');delete process.env.QA_COM05_LIVE_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;console.log('QA_COM05_LIVE=PASS RANKINGS=PASS RESPONSIVE=PASS RBAC=PASS EXACT_POSTFLIGHT=PASS');}
 catch(e){result.error=safe(e);console.error('QA_COM05_LIVE_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com05-live.json',JSON.stringify(result,null,2));}
})();
