'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='2d4935058a5c8c5028e1b4b4500ccbf6abd29566',frontend='984fcaa74ccfb1700811a9014222324779be3e4a';
const mark='QA COM06 TEMP 20261228J',prefix='qa.com06.20261228j.',route='/admin/vitrina-comercial';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const result={backend,frontend,preflight:false,postflight:false,candidateRun:52366428928,releaseRun:52367520776,editor:false,pause:false,restore:false,publicPrivate:false,priorLiveRun:52368596223,priorActorsScope:3,priorResponsiveA:16,responsive:0,publicChecks:0,deepLinks:0};
const actors=['companyA'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){console.log('QA_COM06_STEP '+scope+'_'+stage);}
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
   if(v?.titulo!==mark+' TEMPORADA A'||v.tipo!==4||v.modo!==1||![2,3].includes(v.estado)||![5,20].includes(v.prioridad)||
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
async function save(actor,method,expectedVersion,expectedState,expectedPriority){
 const p=actor.p,b=editor(p).getByRole('button',{name:'Guardar campaña',exact:true});
 await b.waitFor({state:'visible'});await p.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Guardar campaña"]');return !!b&&!b.disabled;},{},{timeout:50000});
 await b.click();
 const res=p.waitForResponse(r=>r.request().method()===method&&new URL(r.url()).pathname.startsWith(path(actor.fixture.empresa)),{timeout:60000});
 await modal(p,'Guardar cambios');const c=await data(await res);
 need(c.version===expectedVersion&&c.estado===expectedState&&c.prioridad===expectedPriority&&c.productos.length===1&&c.productos[0]===actor.fixture.producto&&c.categorias.length===1&&c.categorias[0]===actor.fixture.categoria,'SAVED_CONTRACT');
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
async function publication(t,k,expected){
 const r=await fetch(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+t.slug),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});
 need(r.status===200&&(r.headers.get('cache-control')||'').includes('no-store'),'PUBLIC_BINDING');
 let j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'PUBLIC_RESPONSE');j=j.data??j;
 need(j.slug===t.slug&&/^[0-9a-f]{64}$/.test(j.ambito)&&j.portada.errorCampanas!==true,'PUBLIC_TENANT');
 const c=j.portada.campanas;
 need(Array.isArray(c)&&c.length===expected.length,'COLLECTION_COUNT_'+k);
 for(let i=0;i<c.length;i++){
  const type=expected[i],x=c[i],p=x.productos[0],precio=k==='A'?100:120;
  need(x.id===t.campanas[type]&&x.titulo===mark+' '+type+' '+k&&x.tipo===(type==='LIQUIDACION'?'Liquidacion':'Temporada'),'COLLECTION_PRIORITY_'+k);
  need(x.productos.length===1&&p.id===t.producto&&p.cantidadDisponible===8&&!p.estaAgotado,'COLLECTION_STOCK_'+k);
  need(p.precio===precio&&!p.ofertaActiva&&p.precioOferta==null,'NORMAL_PRICE_'+k);
  need(p.modelos.length===1&&p.modelos[0].productoVarianteId===t.variant&&p.modelos[0].cantidadDisponible===8&&!p.modelos[0].ofertaActiva,'VARIANT_STOCK_'+k);
  need(!t.excluidos.includes(p.id),'EXCLUDED_PRODUCT');
 }
 result.publicChecks++;return j;
}
async function visible(page,t,k,expected){
 const names=expected.map(v=>mark+' '+v+' '+k), mobile=page.viewportSize().width<=768;
 await page.locator('.campaign-section').first().waitFor({state:'visible',timeout:60000});
 if(mobile)await page.getByRole('button',{name:'Abrir navegación'}).click();
 const nav=page.getByRole('navigation',{name:mobile?'Navegación móvil':'Navegación del catálogo'});
 await page.locator('.campaign-section').first().waitFor({state:'visible',timeout:60000});
 const headings=await page.locator('.campaign-section h2').allTextContents();
 need(JSON.stringify(headings.map(x=>x.trim()))===JSON.stringify(names),'SECTION_ORDER_'+k);
 const links=nav.locator('a[href*="#campana-"]');
 need(JSON.stringify((await links.allTextContents()).map(x=>x.trim()))===JSON.stringify(names),'NAV_ORDER_'+k);
 for(let i=0;i<expected.length;i++){
  const u=new URL(await links.nth(i).getAttribute('href'),PUBLIC);
  need(u.origin===PUBLIC&&u.pathname==='/'+t.slug&&u.hash==='#campana-'+t.campanas[expected[i]],'NAV_LINK_SCOPE');
 }
 for(const forbidden of ['PAUSADA','VENCIDA','VACIA'])need(await page.getByText(mark+' '+forbidden+' A',{exact:true}).count()===0,'HIDDEN_SECTION_VISIBLE');
 need(await page.getByText(mark+' TEMPORADA '+(k==='A'?'B':'A'),{exact:true}).count()===0,'CROSS_TENANT_DOM');
 need(await page.locator('a[href^="/tienda"]').count()===0,'LEGACY_URL');
 need((await page.locator('meta[name="robots"]').getAttribute('content')).includes('noindex'),'ROBOTS');
 const canonical=new URL(await page.locator('link[rel="canonical"]').getAttribute('href'));
 need(['solqarynqa.cloud','solqarynqapublica.vercel.app'].includes(canonical.hostname)&&canonical.protocol==='https:'&&canonical.pathname==='/'+t.slug,'CANONICAL');
 need(await nav.getByRole('link',{name:'Ofertas',exact:true}).count()===1,'FIXED_OFFERS_MISSING');
 if(mobile){await page.getByRole('button',{name:'Cerrar navegación'}).click();need(await page.locator('dialog[open]').count()===0,'MOBILE_CLOSE');}
}
async function publicDom(browser,t,k,expected,full=false){
 const ctx=await browser.newContext({baseURL:PUBLIC,viewport:{width:1440,height:900}});
 try{
  const page=await ctx.newPage(),priv=[],errors=[];
  page.on('request',r=>{const u=new URL(r.url());if(u.origin===PUBLIC&&u.pathname.startsWith('/api/'))priv.push(u.pathname);});
  page.on('pageerror',()=>errors.push('PAGE_ERROR'));
  await page.goto('/'+t.slug+'?qa=1',{waitUntil:'domcontentloaded'});
  await visible(page,t,k,expected);
  if(full){
   for(const width of (k==='B'?widths:[])){
    await page.setViewportSize({width,height:900});
    const good=await page.locator('.campaign-section').evaluateAll(els=>document.documentElement.scrollWidth<=innerWidth+1&&els.every(el=>{const r=el.getBoundingClientRect();const cards=[...el.querySelectorAll('[data-commercial-card]')];return r.left>=-1&&r.right<=innerWidth+1&&r.width>0&&cards.length===1&&cards.every(c=>{const x=c.getBoundingClientRect(),b=c.querySelector('h3 button')?.getBoundingClientRect();return x.left>=-1&&x.right<=innerWidth+1&&x.width>0&&b&&b.height>=24&&b.left>=x.left-1&&b.right<=x.right+1;});}));
    need(good,'PUBLIC_OVERFLOW_'+k+'_'+width);result.responsive++;
    if([320,768,1440].includes(width))await page.screenshot({path:process.env.RUNNER_TEMP+'/qa-com06-'+k+'-'+width+'.png',fullPage:true});
   }
   for(const mobile of [true,false]){
    await page.setViewportSize({width:mobile?320:1440,height:900});
    if(mobile)await page.getByRole('button',{name:'Abrir navegación'}).click();
    const nav=page.getByRole('navigation',{name:mobile?'Navegación móvil':'Navegación del catálogo'});
    await nav.getByRole('link',{name:mark+' '+expected[0]+' '+k,exact:true}).click();
    await page.waitForURL(u=>u.hash==='#campana-'+t.campanas[expected[0]]);
    need(new URL(page.url()).search==='?qa=1','ANCHOR_QUERY');
    need(await page.evaluate(()=>document.activeElement?.id)==='campana-'+t.campanas[expected[0]],'ANCHOR_FOCUS');
    if(mobile)need(await page.locator('dialog[open]').count()===0,'MOBILE_DIALOG');
    await page.reload();ck(k,mobile?'MOBILE_RELOAD':'DESKTOP_RELOAD');await visible(page,t,k,expected);
    need(new URL(page.url()).hash==='#campana-'+t.campanas[expected[0]],'ANCHOR_RELOAD');
   }
   ck(k,'DETAIL_LINK');await page.locator('.campaign-section').first().locator('h3 button').click();
   await page.waitForURL(u=>u.pathname.startsWith('/'+t.slug+'/producto/'));
   const detail=page.getByRole('heading',{name:mark+' PRODUCTO '+k,exact:true});
   await detail.waitFor({state:'visible',timeout:60000});
   const detailPath=new URL(page.url()).pathname;
   await page.reload();await detail.waitFor({state:'visible',timeout:60000});
   need(new URL(page.url()).pathname===detailPath,'DETAIL_RELOAD');
   const canonical=new URL(await page.locator('link[rel="canonical"]').getAttribute('href'));
   need(['solqarynqa.cloud','solqarynqapublica.vercel.app'].includes(canonical.hostname)&&canonical.pathname===detailPath,'DETAIL_CANONICAL');result.deepLinks++;
   ck(k,'OTHER_ROUTES');for(const route of ['/productos','/categorias','/ofertas']){
    await page.goto('/'+t.slug+route,{waitUntil:'domcontentloaded'});
    if(route==='/productos')await page.locator('.product-card').first().waitFor({timeout:60000});
    else if(route==='/categorias')await page.locator('.category-card').first().waitFor({timeout:60000});
    else await page.getByRole('heading',{level:1}).waitFor({timeout:60000});
    need(new URL(page.url()).pathname==='/'+t.slug+route&&await page.locator('a[href*="#campana-"]').count()===0,'PUBLIC_ROUTE_REGRESSION');
   }
  }
  need(priv.length===0&&errors.length===0,'PRIVATE_OR_PAGE_ERROR');
 }finally{await ctx.close();}
}
async function inspect(browser,s){
 const a=s.fixture.A,b=s.fixture.B;
 for(const x of [a,b])need(x&&['empresa','producto','categoria','variant'].every(k=>Number.isInteger(x[k])&&x[k]>0)&&Array.isArray(x.excluidos)&&x.campanas&&/^qa-com06-20261228j-[ab]$/.test(x.slug),'FIXTURE');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.categoria!==b.categoria&&a.excluidos.length===2&&b.excluidos.length===0,'FIXTURE_DUPLICATE');
 const A=await login(browser,'companyA',s.companyA,s.fixture);
 try{
  await visit(A);
  const la=await list(A,a.empresa);
  need(la.length===5&&la.every(x=>Object.values(a.campanas).includes(x.id)),'CAMPAIGN_SCOPE');
  // Prior exact-deployment run proved all 3 actors and 4 cross-tenant rejections.
  // Only the editor must sign in again for the unreached mutation steps.
  const initial=['LIQUIDACION','TEMPORADA'],order=['TEMPORADA','LIQUIDACION'],only=['LIQUIDACION'],other=['TEMPORADA'];
  async function check(expected,full=false){await publication(a,'A',expected);await publication(b,'B',other);await publicDom(browser,a,'A',expected,full);await publicDom(browser,b,'B',other,full);}
  ck('AB','PUBLIC_BASE');await check(initial,true);
  let version=1;
  async function change(state,priority,expected){
   const c=await abrir(A,mark+' TEMPORADA A');
   await editor(A.p).getByRole('spinbutton',{name:/Prioridad/}).fill(String(priority));
   await c.selectOption({label:state===2?'Publicada':'Pausada'});
   const saved=await save(A,'PUT',++version,state,priority);need(saved.id===a.campanas.TEMPORADA,'SAVED_ID');
   await check(expected);
  }
  ck('A','REORDER');await change(2,5,order);result.editor=true;
  ck('A','PAUSE');await change(3,5,only);result.pause=true;
  ck('A','RESTORE');await change(2,20,initial);result.restore=true;
  need(A.writes.length===3,'UNEXPECTED_MUTATION');
  const anon=await fetch(ADMIN+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  const pubdeny=await fetch(PUBLIC+path(a.empresa)+'/pagina',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status)&&[401,403,404].includes(pubdeny.status),'PRIVATE_API_EXPOSED');
  for(const route of ['/admin','/dashboard','/api/usuarios','/tienda','/configuracion']){
    const r=await fetch(PUBLIC+route,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});need(r.status===404,'PUBLIC_PRIVATE_ROUTE');
  }
  result.publicPrivate=true;
 }finally{await A.ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM06_RECOVERY_EPHEMERAL||'{}');delete process.env.QA_COM06_RECOVERY_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;console.log('QA_COM06_RECOVERY=PASS PRIOR_ACTORS=3 NEW_EDITOR=1 PRIOR_WIDTHS_A=16 NEW_WIDTHS_B='+result.responsive+' PUBLIC_CHECKS='+result.publicChecks+' DEEP_LINKS='+result.deepLinks+' ORDER_PAUSE_RESTORE=PASS ISOLATION=PASS EXACT_POSTFLIGHT=PASS');}
 catch(e){result.error=safe(e);console.error('QA_COM06_RECOVERY_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com06-recovery.json',JSON.stringify(result,null,2));}
})();
