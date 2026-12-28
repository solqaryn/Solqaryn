'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend='2f921d9990158b57f780b4692ce150673c9dee61',frontend='2f921d9990158b57f780b4692ce150673c9dee61';
const mark='QA COM03 TEMP 20261228D',prefix='qa.com03.20261228d.',route='/descuentos';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const result={backend,frontend,preflight:false,postflight:false,platform:false,empresaA:false,empresaB:false,publicA:false,publicB:false,change:false,restore:false,crossTenant:false,publicPrivate:false};
const actors=['platform','companyA','companyB'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(stage){console.log('QA_COM03_STEP '+stage);}
const opts={redirect:'manual',cache:'no-store'};
const fresh=()=>({...opts,signal:AbortSignal.timeout(45000)});
async function health(){
 const ready=await fetch(RENDER+'/health/ready',fresh());const j=await ready.json();
 need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
 const h=await fetch(ADMIN+'/api/health',fresh());
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===backend&&h.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_MISMATCH');
 const pub=await fetch(PUBLIC+'/',fresh());need(pub.status===200&&(pub.headers.get('x-robots-tag')||'').includes('noindex'),'PUBLIC_NOT_READY');
 const denied=await fetch(PUBLIC+route,fresh());need(denied.status===404,'PUBLIC_ADMIN_EXPOSED');
}
async function data(r){need(r.status()===200,'API_STATUS_'+r.status());const j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'API_RESPONSE');return j.data??j;}
async function json(r){need(r.status===200,'PUBLIC_STATUS_'+r.status);need((r.headers.get('cache-control')||'').includes('no-store'),'PUBLIC_STALE_CACHE');const j=await r.json();if(Object.hasOwn(j,'success'))need(j.success===true,'PUBLIC_API_RESPONSE');return j.data??j;}
async function login(browser,key,password,fixture){
 const plat=key==='platform',t=key==='companyB'?fixture.B:fixture.A;
 const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});const writes=[];
 try{
  await ctx.route('**/*',async rt=>{
   const r=rt.request(),u=new URL(r.url()),m=r.method();
   if(u.origin!==ADMIN)return rt.abort();
   if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return rt.continue();
   writes.push(m+' '+u.pathname);
   const allowed=key==='companyA'&&m==='PATCH'&&['/api/descuentos/'+t.rules['10']+'/desactivar','/api/descuentos/'+t.rules['10']+'/activar'].includes(u.pathname);
   return allowed?rt.continue():rt.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(50000);
  ck(key+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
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
  ck(key+'_AUTHENTICATED');return{ctx,p,headers,fixture:t,key,writes};
 }catch(e){await ctx.close();throw e;}
}
async function read(actor,url,allowed=[200]){
 need(/^\/api\/descuentos(?:\/\d+)?$/.test(url),'ROUTE_DENIED');
 const r=await actor.ctx.request.get(ADMIN+url,{headers:actor.headers,timeout:45000,failOnStatusCode:false,maxRedirects:0});
 need(allowed.includes(r.status()),'READ_'+actor.key+'_'+r.status());return r;
}
async function list(actor){return await data(await read(actor,'/api/descuentos'));}
async function publication(t){
 const url=PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+t.slug);
 const d=await json(await fetch(url,fresh()));
 need(d.slug===t.slug&&typeof d.ambito==='string'&&/^[0-9a-f]{64}$/.test(d.ambito),'PUBLIC_BINDING');
 return d;
}
async function api(t,operation,scope,body,params=''){
 need(operation==='catalogo/productos'||operation.startsWith('catalogo/productos/')||operation==='catalogo/checkout/validar','PUBLIC_OPERATION_DENIED');
 const url=PUBLIC+'/servicio-publico/'+operation+'?ruta='+encodeURIComponent('/'+t.slug)+params;
 const h={'X-Storefront-Scope':scope,Accept:'application/json'};
 const options={...opts,signal:AbortSignal.timeout(45000),headers:h};
 if(body){options.method='POST';options.body=JSON.stringify(body);h.Origin=PUBLIC;h['Content-Type']='application/json';}
 return await fetch(url,options);
}
function price(item,expected,normal){
 need(item.precio===normal,'NORMAL_PRICE');
 need(expected===normal?(!item.ofertaActiva&&item.precioOferta==null):(item.ofertaActiva===true&&item.precioOferta===expected),'OFFER_PRICE');
}
async function publicProof(t,k,expectado){
 const pub=await publication(t),normal=k==='A'?100:120;
 need(pub.portada.errorCampanas!==true&&Array.isArray(pub.portada.campanas),'CAMPAIGN_LOAD');
 const c=pub.portada.campanas;
 need(c.length===1&&c[0].titulo===mark+' CAMPANA '+k&&c[0].productos.length===1&&c[0].productos[0].id===t.producto,'CAMPAIGN_SCOPE');
 price(c[0].productos[0],expectado,normal);
 need(!JSON.stringify(pub.portada).includes('COM03-QA-CODE')&&!JSON.stringify(pub.portada).includes('CUPO')&&!JSON.stringify(pub.portada).includes('VENCIDO'),'PRIVATE_RULE_LEAK');
 const r=await json(await api(t,'catalogo/productos',pub.ambito,null,'&page=1&pageSize=24'));
 need(r.items.length===1&&r.items[0].id===t.producto,'CATALOG_SCOPE');
 const p=r.items[0];price(p,expectado,normal);
 need(p.modelos.length===1&&p.modelos[0].productoVarianteId===t.variant,'EXACT_VARIANT');
 price(p.modelos[0],expectado,normal);
 const offers=await json(await api(t,'catalogo/productos',pub.ambito,null,'&page=1&pageSize=24&soloOfertas=true'));
 need(offers.items.length===(k==='A'?1:0),'OFFERS_FILTER');
 const quote=await json(await api(t,'catalogo/checkout/validar',pub.ambito,{items:[{productoId:t.producto,productoVarianteId:t.variant,unidades:1}]}));
 need(quote.lineas.length===1&&quote.lineas[0].productoId===t.producto&&quote.lineas[0].productoVarianteId===t.variant&&quote.lineas[0].precioUnitario===expectado&&quote.lineas[0].total===expectado,'QUOTE_PRICE');
 need(quote.subtotal===expectado&&typeof quote.huellaFiscal==='string'&&quote.huellaFiscal.length===64,'QUOTE_FISCAL');
 return {scope:pub.ambito,slug:p.slug,normal,price:expectado};
}
async function visual(browser,t,k,expected,normal){
 const ctx=await browser.newContext({baseURL:PUBLIC,viewport:{width:1280,height:900}});
 try{
  await ctx.route('**/*',rt=>{const r=rt.request(),u=new URL(r.url());return (u.origin===PUBLIC&&['GET','HEAD','OPTIONS'].includes(r.method()))?rt.continue():rt.abort();});
  const p=await ctx.newPage();p.setDefaultTimeout(60000);await p.goto('/'+t.slug,{waitUntil:'domcontentloaded'});
  const section=p.getByRole('region',{name:mark+' CAMPANA '+k,exact:true});await section.waitFor({state:'visible'});
  const card=section.locator('.campaign-card');need(await card.count()===1,'PUBLIC_CARD_COUNT');
  const title=card.getByRole('button',{name:mark+' PRODUCTO '+k,exact:true});await title.waitFor({state:'visible'});
  need(await card.locator('del').count()===(expected<normal?1:0),'CROSSED_PRICE_TRUTH');
  need((await card.locator('.campaign-price strong').innerText()).includes(expected.toFixed(2)),'PUBLIC_VISUAL_PRICE');
  for(const width of widths){
   await p.setViewportSize({width,height:900});
   await p.waitForFunction(()=>{const e=document.querySelector('.campaign-card'),b=e?.querySelector('h3 button');return !!e&&!!b&&e.scrollWidth<=e.clientWidth+2&&document.documentElement.scrollWidth<=innerWidth+2&&b.getBoundingClientRect().height>=43.5;},{},{timeout:15000});
  }
  await p.setViewportSize({width:1280,height:900});await title.focus();need(await title.evaluate(e=>e===document.activeElement),'FOCUS_MISSING');
  await title.press('Enter');await p.waitForURL(u=>u.pathname.includes('/producto/'),{timeout:60000});
  await p.getByRole('heading',{name:mark+' PRODUCTO '+k,exact:true}).waitFor({state:'visible'});
  return {widths:widths.length,price:expected,crossed:expected<normal,productNavigation:true};
 }finally{await ctx.close();}
}
async function toggle(a,activating){
 const p=a.p,t=a.fixture,action=activating?'Activar':'Desactivar',name=mark+' A 10';
 const sw=p.getByRole('switch',{name:action+' '+name,exact:true});await sw.waitFor({state:'visible'});
 await sw.click();
 const resp=p.waitForResponse(r=>r.request().method()==='PATCH'&&new URL(r.url()).pathname==='/api/descuentos/'+t.rules['10']+'/'+(activating?'activar':'desactivar'),{timeout:60000});
 await p.getByRole('dialog').getByRole('button',{name:action,exact:true}).click();
 const d=await data(await resp);need(d.id===t.rules['10']&&d.activo===activating,'MUTATION_RESULT');
 await p.getByRole('switch',{name:(activating?'Desactivar':'Activar')+' '+name,exact:true}).waitFor({state:'visible'});
}
async function inspect(browser,s){
 const a=s.fixture.A,b=s.fixture.B;for(const x of [a,b])need(x&&['empresa','producto','categoria','variant'].every(k=>Number.isInteger(x[k])&&x[k]>0)&&/^qa-com03-20261228d-[ab]$/.test(x.slug),'FIXTURE');
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.variant!==b.variant,'FIXTURE_DUPLICATE');
 const opened=[];
 try{
  ck('PLATFORM');const pl=await login(browser,'platform',s.platform,s.fixture);opened.push(pl.ctx);
  await read(pl,'/api/descuentos',[403]);await pl.p.goto(route,{waitUntil:'domcontentloaded'});await pl.p.waitForURL(u=>u.pathname!==route,{timeout:60000});
  need(await pl.p.locator('app-descuentos-list').count()===0&&pl.writes.length===0,'PLATFORM_PRIVATE_ACCESS');result.platform=true;
  const A=await login(browser,'companyA',s.companyA,s.fixture);opened.push(A.ctx);await A.p.goto(route,{waitUntil:'domcontentloaded'});
  await A.p.getByRole('region',{name:'Tabla de descuentos'}).waitFor({state:'visible'});
  const ar=await list(A);need(ar.length===5&&ar.every(d=>Object.values(a.rules).includes(d.id)),'A_RULES');
  need(await A.p.getByText(mark+' A 10',{exact:true}).count()===1,'A_VISIBLE');result.empresaA=true;
  const B=await login(browser,'companyB',s.companyB,s.fixture);opened.push(B.ctx);await B.p.goto(route,{waitUntil:'domcontentloaded'});
  await B.p.getByRole('region',{name:'Tabla de descuentos'}).waitFor({state:'visible'});
  const br=await list(B);need(br.length===1&&br[0].id===b.rules.CUPON,'B_RULES');
  need(await B.p.getByRole('button',{name:'Editar '+mark+' B CUPON',exact:true}).count()===0,'B_WRITE_CONTROL');
  await read(B,'/api/descuentos/'+a.rules['10'],[403,404]);await read(A,'/api/descuentos/'+b.rules.CUPON,[403,404]);
  result.empresaB=true;
  ck('PUBLIC_A_B_BASE');const ap=await publicProof(a,'A',75),bp=await publicProof(b,'B',120);
  const cross=await api(b,'catalogo/productos/'+ap.slug,bp.scope);need(cross.status===404,'CROSS_CATALOG');
  const wrong=await api(b,'catalogo/productos',ap.scope);need([403,404].includes(wrong.status),'CROSS_PUBLIC_SCOPE');result.crossTenant=true;
  const anon=await fetch(ADMIN+'/api/descuentos',{...opts,signal:AbortSignal.timeout(20000)}),denied=await fetch(PUBLIC+'/api/descuentos',{...opts,signal:AbortSignal.timeout(20000)});
  need([401,403].includes(anon.status)&&[401,403,404].includes(denied.status),'PRIVATE_API_EXPOSED');result.publicPrivate=true;
  ck('PUBLIC_VISUAL_A_B');result.publicA=await visual(browser,a,'A',75,100);result.publicB=await visual(browser,b,'B',120,120);
  ck('A_CHANGE');await toggle(A,false);await publicProof(a,'A',85);await publicProof(b,'B',120);result.change=true;
  ck('A_RESTORE');await toggle(A,true);await publicProof(a,'A',75);await publicProof(b,'B',120);result.restore=true;
  need(A.writes.length===2&&B.writes.length===0&&pl.writes.length===0,'UNEXPECTED_MUTATION');
 }finally{for(const ctx of opened)await ctx.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM03_EPHEMERAL||'{}');delete process.env.QA_COM03_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 need(new Set(actors.map(k=>s[k])).size===3,'SECRET_REUSE');let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});await inspect(browser,s);await health();result.postflight=true;console.log('QA_COM03_LIVE=PASS UI=PASS A_B=PASS PRICING=PASS QUOTE=PASS WIDTHS=16 CHANGED_RESTORED=PASS');}
 catch(e){result.error=safe(e);console.error('QA_COM03_LIVE_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+'/qa-com03-live.json',JSON.stringify(result,null,2));}
})();
