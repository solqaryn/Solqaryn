'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com', PUBLIC='https://solqarynqapublica.vercel.app';
const backend='eaaaba06d18e3d8c592553b42b8b419a876d6e97',frontend='984fcaa74ccfb1700811a9014222324779be3e4a';
const mark='QA COM08 TEMP 20261228P',prefix='qa.com08.20261228p.',route='/admin/vitrina-comercial';
const kinds=["OFERTA","DESCUENTO","PROMOCION","TEMPORADA","LIQUIDACION","MASVENDIDO"];
const kindNames=["Oferta","Descuento","Promocion","Temporada","Liquidacion","MasVendido"];
const result={backend,frontend,priorProjectionRun:52404886005,priorDirectedRun:52400068041,preflight:false,postflight:false,auth:0,negative:0,gallery:[],domSections:{A:0,B:0},quotesUI:[],cart:false,expiry:false,cleaned:false};
const actors=['platform','companyA','companyB'];
function need(x,code){if(!x)throw Error(code);}
function safe(e){return String(e?.message||'').toUpperCase().match(/^[A-Z_0-9]+$/)?.[0]||(/timeout/i.test(String(e))?'TIMEOUT':'ASSERTION_FAILED');}
function ck(scope,stage){console.log('QA_COM08_STEP '+scope+'_'+stage);}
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
   writes.push(m+' '+u.pathname);return rt.abort();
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
const {deflateSync}=require('node:zlib');
function png(k,i){
 const w=256,h=256;const raw=Buffer.alloc(h*(1+w*3));const colors=k==='A'?[[30,130,180],[190,80,60]]:[[30,165,80],[120,50,170]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++)raw[y*(1+w*3)+1+3*x+c]=(colors[i][c]+((x^y)&15))%256;
 const crc=b=>{let n=0xffffffff;for(const x of b){n^=x;for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);}return(n^0xffffffff)>>>0;};
 const chunk=(name,b)=>{const t=Buffer.from(name);const l=Buffer.alloc(4),r=Buffer.alloc(4);l.writeUInt32BE(b.length);r.writeUInt32BE(crc(Buffer.concat([t,b])));return Buffer.concat([l,t,b,r]);};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const assertTenant=t=>need(t&&['empresa','producto','categoria','variant'].every(k=>Number.isInteger(t[k])&&t[k]>0)&&kinds.every(k=>Number.isInteger(t.campanas[k]))&&/^qa-com08-20261228p-[ab]$/.test(t.slug),'FIXTURE_SCOPE');
const gate=t=>'/api/productos/'+t.producto+'/variantes/'+t.variant+'/imagenes';
function headers(actor){const h={...actor.headers};delete h['content-type'];return h;}
async function gallery(actor,t){
 assertTenant(t);need(actor.fixture.empresa===t.empresa&&actor.key!=='platform','GALLERY_SCOPE');
 return await data(await actor.ctx.request.get(ADMIN+gate(t),{headers:headers(actor),timeout:40000,failOnStatusCode:false,maxRedirects:0}));
}
async function upload(actor,t,k){
 need((await gallery(actor,t)).length===0,'GALLERY_INITIAL_NOT_EMPTY');
 for(let i=0;i<2;i++){
  const resp=await actor.ctx.request.post(ADMIN+gate(t),{headers:headers(actor),multipart:{archivos:{name:'qa-com08-'+k+'-'+i+'.png',mimeType:'image/png',buffer:png(k,i)}},timeout:45000,failOnStatusCode:false,maxRedirects:0});
  const rows=await data(resp);need(rows.length===i+1&&rows.every(x=>Number.isInteger(x.id)&&x.productoVarianteId===t.variant),'GALLERY_UPLOAD_CONTRACT');
 }
 const rows=await gallery(actor,t);
 need(rows.length===2&&rows[0].esPrincipal===true&&rows[1].esPrincipal===false,'GALLERY_ORDER');
 return rows;
}
async function cleanupGallery(actor,t){
 if(!actor)return;
 const rows=await gallery(actor,t);
 need(rows.length<=2&&rows.every(x=>Number.isInteger(x.id)&&x.productoVarianteId===t.variant),'GALLERY_CLEANUP_SCOPE');
 for(const x of rows){
  const resp=await actor.ctx.request.delete(ADMIN+gate(t)+'/'+x.id,{headers:headers(actor),timeout:45000,failOnStatusCode:false,maxRedirects:0});
  need(resp.status()===200,'GALLERY_DELETE_STATUS_'+resp.status());
 }
 need((await gallery(actor,t)).length===0,'GALLERY_CLEANUP_READBACK');
}
async function json(response){need(response.status===200,'PUBLIC_STATUS_'+response.status);const j=await response.json();if(Object.hasOwn(j,'success'))need(j.success===true,'PUBLIC_JSON');return j.data??j;}
function fresh(){return{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)};}
async function publicRequest(url,opts,label){
  // Availability retry only for HTTP 503 on read-only public resolver and quotation. Other errors fail immediately.
  for(let i=0;i<3;i++){
    const response=await fetch(url,{...fresh(),...opts});
    console.log('QA_COM08_HTTP '+label+' ATTEMPT_'+(i+1)+' STATUS_'+response.status);
    if(response.status!==503||i===2)return response;
    if(response.body)await response.body.cancel();
    await new Promise(r=>setTimeout(r,i===0?2500:6000));
  }
}
function privacy(o){
 if(!o||typeof o!=='object')return;
 for(const[k,v]of Object.entries(o)){need(!/^(empresaId|usuarioId|clienteId|costo|costoUnitario|facturaId|ventaId|valoresAnteriores|valoresNuevos|rankingDias|rankingCanal|rankingCriterio|passwordHash|token|publicId)$/i.test(k),'DTO_PRIVATE');privacy(v);}
}
function prices(p,k){const normal=k==='A'?100:120,offer=k==='A'?75:108;need(p.precio===normal&&p.ofertaActiva===true&&p.precioOferta===offer&&p.cantidadDisponible===8&&!p.estaAgotado,'PRICE_STOCK_'+k);}
async function expiryProof(t,k,hidden=false){
 const r=await publicRequest(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+t.slug),{},'EXPIRY_RESOLVER_'+k);
 need((r.headers.get('cache-control')||'').includes('no-store'),'PUBLIC_CACHE');
 const pub=await json(r);
 need(pub.slug===t.slug&&/^[0-9a-f]{64}$/.test(pub.ambito)&&pub.portada.errorCampanas!==true,'PUBLIC_SCOPE');
 const expected=kinds.filter(x=>!hidden||x!=='TEMPORADA');
 const c=pub.portada.campanas;
 need(c.length===expected.length,'EXPIRE_SECTION_COUNT_'+k);
 for(let i=0;i<expected.length;i++){
  const type=expected[i],x=c[i];
  need(x.id===t.campanas[type]&&x.tipo===kindNames[kinds.indexOf(type)]&&x.titulo===mark+' '+type+' '+k&&x.productos.length===1&&x.productos[0].id===t.producto,'EXPIRE_SCOPE_'+k+'_'+type);
  prices(x.productos[0],k);privacy(x);
 }
 console.log('QA_COM08_EXPIRY '+k+' SECTIONS_'+c.length);
 return pub.ambito;
}
async function cambiarVigencia(actor,t,current,fin){
 assertTenant(t);need(actor.key==='companyA'&&actor.fixture.empresa===t.empresa&&current.id===t.campanas.TEMPORADA&&current.tipo===4&&[1,2].includes(current.version)&&current.titulo===mark+' TEMPORADA A','VIGENCIA_TARGET');
 const body={version:current.version,tipo:current.tipo,estado:current.estado,modo:current.modo,titulo:current.titulo,
 prioridad:current.prioridad,limite:current.limite,inicio:current.inicio,fin,productos:current.productos,categorias:current.categorias,rankingDias:null,rankingCanal:null,rankingCriterio:null};
 need(body.productos.length===1&&body.productos[0]===t.producto&&body.categorias.length===0,'VIGENCIA_PAYLOAD');
 const r=await actor.ctx.request.put(ADMIN+path(t.empresa)+'/'+current.id,{headers:{...actor.headers,'content-type':'application/json'},data:body,timeout:45000,failOnStatusCode:false,maxRedirects:0});
 const c=await data(r);need(c.id===current.id&&c.version===current.version+1,'VIGENCIA_VERSION');return c;
}
async function imageHash(p,url){
 const u=new URL(url,PUBLIC);need([PUBLIC,ADMIN,RENDER].includes(u.origin),'GALLERY_STORAGE_NOT_GATEWAY');
 const r=await p.request.get(u.href,{maxRedirects:0,timeout:40000,failOnStatusCode:false});
 need(r.status()===200&&/^image\//.test(r.headers()['content-type']||''),'GALLERY_READ');
 const bytes=await r.body();need(bytes.length>100,'GALLERY_BYTES');return require('node:crypto').createHash('sha256').update(bytes).digest('hex');
}
async function portal(browser,a,b){
 const ctx=await browser.newContext({baseURL:PUBLIC,viewport:{width:390,height:844}});let p;
 try{
  await ctx.route('**/*',rt=>{
   const r=rt.request(),u=new URL(r.url()),m=r.method();
   // Public storefront facade and read-only exact catalog media. Never allow orders, external messages, or charges.
   if([PUBLIC,ADMIN,RENDER].includes(u.origin)&&['GET','HEAD','OPTIONS'].includes(m))return rt.continue();
   if(u.origin===PUBLIC&&m==='POST'&&['/servicio-publico/catalogo/productos/contexto','/servicio-publico/catalogo/checkout/validar'].includes(u.pathname))return rt.continue();
   return rt.abort();
  });
  p=await ctx.newPage();p.setDefaultTimeout(90000);const galleryProof={};let statuses=[];
  p.on('response',r=>{const u=new URL(r.url());if(u.origin===PUBLIC&&['/servicio-publicacion-direccion','/servicio-publico/catalogo/productos/contexto','/servicio-publico/catalogo/checkout/validar'].includes(u.pathname)){
   statuses.push(r.status());console.log('QA_COM08_PORTAL_HTTP '+u.pathname+' '+r.status());
  }});
  const resolverRetry=p.getByRole('button',{name:'Reintentar',exact:true});
  async function ready(target,retry,stage){
   const candidates=target.or(resolverRetry).or(retry).first();
   await candidates.waitFor({state:'visible',timeout:90000});
   if(!(await target.isVisible())){
    need(statuses.includes(503)&&!statuses.some(x=>x>=400&&x!==503),'UNEXPECTED_UI_ERROR_'+stage);
    const button=(await resolverRetry.isVisible())?resolverRetry:retry;
    need(await button.isVisible(),'RETRY_UI_MISSING_'+stage);
    statuses=[];await button.click();
   }
   await target.waitFor({state:'visible',timeout:90000});ck(stage,'READY');
  }
  const cartRetry=p.getByRole('button',{name:'Intentar de nuevo',exact:true});
  const quoteRetry=p.getByRole('button',{name:'Reintentar validación',exact:true});
  const cartItems=p.getByRole('region',{name:'Productos en el carrito'});
  const quoteSummary=p.getByRole('complementary',{name:'Tu compra',exact:true});
  const quoteButton=p.getByRole('button',{name:'Actualizar precios y existencias',exact:true});
  for(const [t,k] of [[a,'A'],[b,'B']]){
   const resolver=r=>new URL(r.url()).origin===PUBLIC&&new URL(r.url()).pathname==='/servicio-publicacion-direccion'&&new URL(r.url()).searchParams.get('ruta')==='/'+t.slug&&r.request().method()==='GET';
   let resolverResult=p.waitForResponse(resolver,{timeout:60000});
   await p.goto('/'+t.slug,{waitUntil:'domcontentloaded'});
   let resolved=await resolverResult;
   console.log('QA_COM08_HTTP DOM_RESOLVER_'+k+' ATTEMPT_1 STATUS_'+resolved.status());
   if(resolved.status()===503){
    const retry=p.getByRole('button',{name:'Reintentar',exact:true});await retry.waitFor({state:'visible'});
    resolverResult=p.waitForResponse(resolver,{timeout:60000});await retry.click();resolved=await resolverResult;
    console.log('QA_COM08_HTTP DOM_RESOLVER_'+k+' ATTEMPT_2 STATUS_'+resolved.status());
   }
   need(resolved.status()===200,'DOM_RESOLVER_STATUS_'+resolved.status());
   const first=p.getByRole('region',{name:mark+' OFERTA '+k,exact:true});await first.waitFor({state:'visible'});
   need(await p.locator('.campaign-section').count()===6,'DOM_SIX_'+k);
   // O already certified six A DOM galleries; repeat only A OFERTA as cross-tenant byte reference.
   for(const type of (k==='A'?['OFERTA']:kinds)){
    ck(k,'DOM_'+type);
    const section=p.getByRole('region',{name:mark+' '+type+' '+k,exact:true});
    need(await section.count()===1,'DOM_SECTION_'+type);
    const card=section.locator('.campaign-card');need(await card.count()===1,'DOM_CARD');
    await card.scrollIntoViewIfNeeded();
    const img=card.locator('img').first();await img.waitFor({state:'visible'});await p.waitForFunction(e=>e.complete&&e.naturalWidth>0,await img.elementHandle(),{timeout:45000});
    const pause=card.getByRole('button',{name:'Pausar imágenes de '+mark+' PRODUCTO '+k,exact:true});
    if(await pause.isVisible())await pause.click();
    const currentSrc=await img.evaluate(x=>x.currentSrc);
    const next=card.getByRole('button',{name:'Imagen siguiente de '+mark+' PRODUCTO '+k,exact:true});
    await next.waitFor({state:'visible'});await next.click();
    await p.waitForFunction(({id,old})=>{const e=document.querySelector('section[aria-labelledby="campana-'+id+'"] .campaign-card img');return !!e&&e.currentSrc!==old&&e.complete&&e.naturalWidth>0;},{id:t.campanas[type],old:currentSrc},{timeout:45000});
    if(type==='OFERTA'){
      const h1=await imageHash(p,currentSrc),h2=await imageHash(p,await img.evaluate(x=>x.currentSrc));
      need(h1!==h2,'GALLERY_DISTINCT_BYTES');galleryProof[k]=[h1,h2];
    }
    need((await card.locator('.campaign-price strong').innerText()).includes(k==='A'?'75.00':'108.00'),'DOM_PRICE');result.domSections[k]++;
   }
   await p.screenshot({path:process.env.RUNNER_TEMP+'/qa-com08-'+k+'.png',fullPage:true});ck(k,k==='A'?'DOM_REFERENCE_PASS':'DOM_GALLERY_PASS');
   await p.setViewportSize({width:1280,height:900});
   const sec=p.getByRole('region',{name:mark+' OFERTA '+k,exact:true});
   const title=sec.getByRole('button',{name:mark+' PRODUCTO '+k,exact:true});
   ck(k,'PRODUCT_DETAIL');await title.focus();need(await title.evaluate(e=>e===document.activeElement),'FOCUS');
   await title.press('Enter');await p.waitForURL(u=>u.pathname.includes('/'+t.slug+'/producto/'));
   await p.getByRole('heading',{name:mark+' PRODUCTO '+k,exact:true}).waitFor();
   const add=p.getByRole('button',{name:'Agregar al carrito',exact:true});await add.waitFor({state:'visible'});
   const initial=p.getByRole('button',{name:'Abrir carrito con 0 unidades',exact:true});await initial.waitFor({state:'visible'});
   await add.click();
   const cartOpen=p.getByRole('button',{name:'Abrir carrito con 1 unidades',exact:true});
   await cartOpen.waitFor({state:'visible',timeout:90000});
   await p.getByText('1 unidad agregada de '+mark+' PRODUCTO '+k+'.',{exact:true}).waitFor({state:'visible'});
   ck(k,'CART_PERSISTED');
   statuses=[];await cartOpen.click();await p.waitForURL(u=>u.pathname==='/'+t.slug+'/carrito',{timeout:90000});
   ck(k,'CART_ROUTE');await ready(cartItems,cartRetry,k+'_CART');
   const cartContents=await cartItems.innerText();
   const currency=k==='A'?'75.00 HNL':'108.00 USD';
   need(cartContents.includes(mark+' PRODUCTO '+k)&&!cartContents.includes(mark+' PRODUCTO '+(k==='A'?'B':'A'))&&cartContents.includes(currency),'CART_PRODUCT_'+k);
   need(await cartItems.getByRole('spinbutton',{name:'Cantidad de '+mark+' PRODUCTO '+k,exact:true}).inputValue()==='1','CART_QUANTITY_'+k);
   ck(k,'CART_PASS');
   await p.screenshot({path:process.env.RUNNER_TEMP+'/qa-com08-cart-'+k+'.png',fullPage:true});
   statuses=[];await p.getByRole('link',{name:'Continuar con la compra',exact:true}).click();
   await p.waitForURL(u=>u.pathname==='/'+t.slug+'/checkout',{timeout:90000});
   ck(k,'QUOTE_ROUTE');await ready(quoteSummary,quoteRetry,k+'_QUOTE');
   const contents=await quoteSummary.innerText();need(contents.includes(mark+' PRODUCTO '+k)&&!contents.includes(mark+' PRODUCTO '+(k==='A'?'B':'A'))&&contents.includes(currency),'QUOTE_UI_SCOPE');
   await quoteButton.waitFor({state:'visible'});statuses=[];
   const revalidated=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/servicio-publico/catalogo/checkout/validar',{timeout:90000});
   await quoteButton.click();const qr=await revalidated;need([200,503].includes(qr.status()),'CHECKOUT_RETRY_'+k+'_'+qr.status());
   if(qr.status()===503){
    await quoteRetry.waitFor({state:'visible'});const second=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/servicio-publico/catalogo/checkout/validar',{timeout:90000});await quoteRetry.click();need((await second).status()===200,'CHECKOUT_RETRY_SECOND_'+k);
   }
   await quoteSummary.waitFor({state:'visible'});
   const confirmed=await quoteSummary.innerText();need(confirmed.includes(mark+' PRODUCTO '+k)&&confirmed.includes(currency)&&!confirmed.includes(mark+' PRODUCTO '+(k==='A'?'B':'A')),'QUOTE_REFRESH_SCOPE');
   await p.screenshot({path:process.env.RUNNER_TEMP+'/qa-com08-quote-'+k+'.png',fullPage:true});result.quotesUI.push(k);ck(k,'QUOTE_UI_PASS');
   await p.setViewportSize({width:390,height:844});
  }
  // Same browser, separate address scope: A retains its own item, never B.
  statuses=[];await p.goto('/'+a.slug+'/carrito',{waitUntil:'domcontentloaded'});
  const items=cartItems;await ready(items,cartRetry,'AB_CART_RETURN');
  const contents=await items.innerText();need(contents.includes(mark+' PRODUCTO A')&&!contents.includes(mark+' PRODUCTO B')&&contents.includes('75.00 HNL')&&await items.getByRole('spinbutton',{name:'Cantidad de '+mark+' PRODUCTO A',exact:true}).inputValue()==='1','CART_TENANT_ISOLATION');
  need(galleryProof.A.every(x=>!galleryProof.B.includes(x)),'GALLERY_TENANT_BYTES');result.galleryBytesDistinct=true;result.cart=true;
 }catch(e){if(p)await p.screenshot({path:process.env.RUNNER_TEMP+'/qa-com08-ui-failure.png',fullPage:true}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
async function inspeccionar(browser,s){
 const a=s.fixture.A,b=s.fixture.B;assertTenant(a);assertTenant(b);
 need(a.empresa!==b.empresa&&a.producto!==b.producto&&a.variant!==b.variant,'TENANT_COLLISION');
 let A,B;
 try{
  A=await login(browser,'companyA',s.companyA,s.fixture);B=await login(browser,'companyB',s.companyB,s.fixture);
  // Exact O artifact covers full ERP scope and all six negative checks; A is needed for expiry and both for upload.
  const aa=await list(A,a.empresa);
  need(aa.length===6&&aa.every(c=>Object.values(a.campanas).includes(c.id)),'ERP_SCOPE_A');
  ck('AB','GALLERY_UPLOAD');
  const ra=await upload(A,a,'A'),rb=await upload(B,b,'B');
  for(const [actor,t] of [[A,b],[B,a]]){const x=await actor.ctx.request.get(ADMIN+gate(t),{headers:headers(actor),timeout:45000,failOnStatusCode:false});need([401,403,404].includes(x.status()),'GALLERY_CROSS_SCOPE');result.negative++;}
  // O exact artifact contains 12 projected sections, 2 quotes and A gallery. Target only remaining UI/expiry.
  result.gallery.push(ra.length,rb.length);
  ck('AB','PUBLIC_CART_GALLERY');
  await portal(browser,a,b);
  ck('AB','EXPIRE_RESTORE');
  const current=aa.find(c=>c.id===a.campanas.TEMPORADA);need(Boolean(current),'EXPIRY_FIXTURE');
  const vencida=await cambiarVigencia(A,a,current,new Date(Date.now()-60000).toISOString());
  let expiredScopeA,scopeB;try{need(!vencida.vigente,'EXPIRY_STATE');expiredScopeA=await expiryProof(a,'A',true);scopeB=await expiryProof(b,'B');need(expiredScopeA!==scopeB,'PUBLIC_TENANT_BINDING');}finally{const restored=await cambiarVigencia(A,a,vencida,null);need(restored.vigente,'RESTORE_STATE');}
  need(await expiryProof(a,'A')===expiredScopeA&&await expiryProof(b,'B')===scopeB,'RESTORE_SCOPE');result.expiry=true;
  ck('AB','EXACT_POSTFLIGHT');
  await health();result.postflight=true;
 }finally{
  let failures=0;
  for(const [actor,t] of [[A,a],[B,b]])if(actor){try{await cleanupGallery(actor,t);}catch(_){failures++;}}
  result.cleaned=failures===0;
  if(A)await A.ctx.close();if(B)await B.ctx.close();
  need(result.cleaned,'GALLERY_CLEANUP_FAILED');
 }
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_COM08_LIVE_EPHEMERAL||'{}');delete process.env.QA_COM08_LIVE_EPHEMERAL;
 for(const k of actors){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 let browser;
 try{await health();result.preflight=true;browser=await chromium.launch({headless:true});
  if(process.env.QA_COM08_CLEANUP_ONLY==='true'){
    let failures=0;
    for(const [key,t] of [['companyA',s.fixture.A],['companyB',s.fixture.B]]){
      let actor;
      try{assertTenant(t);actor=await login(browser,key,s[key],s.fixture);await cleanupGallery(actor,t);}
      catch(_){failures++;}finally{if(actor)await actor.ctx.close();}
    }
    result.cleaned=failures===0;need(result.cleaned,'FALLBACK_GALLERY_CLEANUP_FAILED');console.log('QA_COM08_FALLBACK_GALLERY_CLEANUP=PASS');return;
  }
  await inspeccionar(browser,s);
  need(result.domSections.A===1&&result.domSections.B===6&&result.quotesUI.length===2&&result.cart&&result.expiry&&result.cleaned,'TARGETED_RESULT');console.log('QA_COM08_REMAINDER=PASS PRIOR_O=52404886005 A_GALLERY_REFERENCE=1 B_GALLERY=6 CART_AB=PASS QUOTE_UI_AB=PASS EXPIRY=PASS CLEANUP=PASS');
 }catch(e){result.error=safe(e);console.error('QA_COM08_LIVE_FAIL '+result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();for(const k of actors)delete s[k];writeFileSync(process.env.RUNNER_TEMP+(process.env.QA_COM08_CLEANUP_ONLY==='true'?'/qa-com08-cleanup.json':'/qa-com08-live.json'),JSON.stringify(result,null,2));}
})();
