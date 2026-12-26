'use strict';
const assert = require('node:assert/strict');
const { mkdir, readFile, stat } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const { chromium } = require('playwright');
const { dispatch } = require('../../server/public-edge');
const { dispatchJourneyApi } = require('../../server/public-journey-api');
const dist = resolve(__dirname, '../../dist/solqaryn-public-qa/browser');
const root = 'solqarynqa.cloud';
const entities = [
  { slug:'empresaa', host:'empresa-a.test', brand:'Empresa A', id:11, price:100, image:'a', secondary:'#19476a', key:'a'.repeat(64) },
  { slug:'empresab', host:'empresa-b.test', brand:'Empresa B', id:22, price:230, image:'b', secondary:'#f4d65e', key:'b'.repeat(64) }
];
const customHosts=entities.map(e=>e.host);
const byAddress=key=>entities.find(e=>e.slug===key||e.host===key);
const shapes={square:[200,200],vertical:[90,240],horizontal:[240,90]};
const markers=['#f00','#00ff00','#00f','#ff00ff'];
function svg(shape){const [w,h]=shapes[shape];const mx=w*.30,my=h*.30;return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/><rect width="${mx}" height="${my}" fill="${markers[0]}"/><rect x="${w-mx}" width="${mx}" height="${my}" fill="${markers[1]}"/><rect y="${h-my}" width="${mx}" height="${my}" fill="${markers[2]}"/><rect x="${w-mx}" y="${h-my}" width="${mx}" height="${my}" fill="${markers[3]}"/></svg>`;}
let activeShape='square';
const json=(data,status=200)=>new Response(JSON.stringify({success:status<400,data}),{status,headers:{'content-type':'application/json'}});
let empty=false, missingImage=false, missingCategory=false, broken=false; let single=false, corrupt=false; let productsMode='normal', categoriesMode='normal';
for(const e of entities){
  e.categories=[...Object.keys(shapes),...Object.keys(shapes)].map((shape,i)=>({id:e.id+100+i,slug:'categoria-'+e.id+'-'+shape+'-'+i,nombre:'Categoría '+e.brand+' '+shape+' '+i+' NombreComercialExtensoSinEspacios',totalProductos:1,imagenes:['https://'+e.host+'/media/'+shape+'.svg','https://'+e.host+'/media/'+Object.keys(shapes)[(i+1)%3]+'.svg']}));e.category=e.categories[0];
  const foto='https://'+e.host+'/media/square.svg';
  e.foto=foto;
  e.product={id:e.id,slug:'bolso-'+e.id,nombre:'Producto '+e.brand+' de prueba con nombre comercial extenso',descripcion:'Descripción amplia con características y detalle comercial de prueba. Información adicional para la ficha, no debe desplazar el precio principal.',categoriaId:e.category.id,categoriaNombre:e.category.nombre,precio:e.price,precioOferta:e.price-10,ofertaActiva:true,cantidadDisponible:5,estaAgotado:false,activo:true,esDestacado:true,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,precioOferta:e.price-10,ofertaActiva:true,cantidadDisponible:5,estaAgotado:false,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}]}]};
}
function summary(e, other=false){const foto=shape=>'https://'+e.host+'/media/'+shape+'.svg';const imgs=single?[foto('square')]:corrupt?[foto('broken'),foto('vertical')]:[foto('square'),foto('vertical'),foto('horizontal')];return {...e.product,id:other?e.id+1000:e.id,slug:other?'relacionado-'+e.id:e.product.slug,nombre:other?'Relacionado '+e.brand+' NombreComercialExtensoSinEspacios':e.product.nombre,imagenPrincipalUrl:imgs[0],imagenes:imgs,modelos:[{...e.product.modelos[0],imagenes:imgs},{...e.product.modelos[0],productoVarianteId:e.id*10+1,modeloId:2,modeloNombre:'Azul',imagenes:[foto('horizontal'),foto('square')]}]};}
function detail(e){const x=summary(e);return {...x,imagenes:x.imagenes.map((url,orden)=>({url,orden})),modelos:x.modelos.map(m=>({...m,imagenes:m.imagenes.map((url,orden)=>({url,orden}))}))};}
function product(e){const url='https://'+e.host+'/media/'+(broken?'broken':activeShape)+'.svg';return {...e.product,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}],modelos:e.product.modelos.map(m=>({...m,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}]}))};}
function categories(e){return e.categories.map(c=>({...c,imagenes:missingCategory?[]:broken?['https://'+e.host+'/media/broken.svg']:single?[c.imagenes[0]]:corrupt?['https://'+e.host+'/media/broken.svg',c.imagenes[1]]:c.imagenes}));}
function portada(e){return {identidad:{nombreComercial:e.brand,logoUrl:'https://'+e.host+'/media/logo.svg',eslogan:'',moneda:'HNL',copyright:'',whatsApp:''},tema:{colorSecundario:e.secondary},categorias:categories(e),destacados:empty?[]:[summary(e)]};}
async function backend(url,opts){
  const path=url.pathname;
  if(path==='/tiendas-publicadas/resolver'){const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.key,portada:portada(e)}):json(null,404);}
  const e=byAddress(opts.headers['x-solqaryn-public-address']);if(!e||opts.headers['x-storefront-scope']!==e.key)return json(null,404);
  if(path==='/tienda/bootstrap')return json(portada(e));
  if(path==='/tienda/productos'){
    if(productsMode==='error')return json(null,503);
    if(productsMode==='loading')await new Promise(r=>setTimeout(r,1400));
    const items=productsMode==='empty'?[]:[summary(e),...Array.from({length:5},(_,i)=>({...summary(e,true),id:e.id+1000+i,slug:'relacionado-'+e.id+'-'+i,nombre:'Relacionado '+e.brand+' '+i+' NombreComercialExtensoSinEspacios'}))];
    return json({items,totalCount:items.length,page:1,pageSize:48,totalPages:1});
  }
  if(path==='/tienda/productos/destacados')return json(portada(e).destacados);
  if(path==='/tienda/productos/contexto')return json([]);
  if(path==='/tienda/productos/'+e.product.slug)return json(detail(e));
  if(path==='/tienda/categorias'){if(categoriesMode==='error')return json(null,503);return json(categoriesMode==='empty'?[]:categories(e));}
  if(path.startsWith('/tienda/categorias/'))return json(categories(e).find(c=>path.endsWith('/'+c.slug)));
  return json(null,404);
}
async function attach(page){
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.protocol!=='https:'||!(url.hostname===root||url.hostname.endsWith('.'+root)||customHosts.includes(url.hostname)))return route.abort();
  if(url.pathname.startsWith('/media/')){const shape=url.pathname.split('/').pop().split('.')[0];if(shape==='broken')return route.fulfill({status:404});return route.fulfill({status:200,contentType:'image/svg+xml',body:svg(shapes[shape]?shape:'square')});}
  const input={headers:{...req.headers(),host:url.hostname},method:req.method(),path:url.pathname,query:Object.fromEntries(url.searchParams)};
  if(url.pathname==='/servicio-publicacion-direccion'){const r=await dispatch(input,{customHosts,fetchImpl:backend});return route.fulfill({status:r.status,contentType:'application/json',body:r.status===200?JSON.stringify(r):''});}
  if(url.pathname.startsWith('/servicio-publico/')){const r=await dispatchJourneyApi({...input,query:{...input.query,operacion:url.pathname.slice('/servicio-publico/'.length)},body:req.postDataJSON()},{customHosts,fetchImpl:backend});return route.fulfill({status:r.status,contentType:'application/json',body:r.body!==null?JSON.stringify(r.body):''});}
  if(url.pathname.startsWith('/api/'))return route.fulfill({status:404});
  const f=resolve(dist,'.'+url.pathname);
  if(!f.startsWith(dist+'/')&&f!==dist)return route.fulfill({status:404});
  if(await stat(f).then(s=>s.isFile(),()=>false)){const types={'.js':'application/javascript','.css':'text/css','.html':'text/html'};return route.fulfill({status:200,contentType:types[extname(f)]||'application/octet-stream',body:await readFile(f)});}
  const r=await dispatch(input,{customHosts,fetchImpl:backend});return route.fulfill({status:r.status,contentType:'text/html',body:await readFile(resolve(dist,'index.html'))});
 });
}
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const modes=e=>[['slug','https://'+root,'/'+e.slug],['subdominio','https://'+e.slug+'.'+root,''],['dominio','https://'+e.host,'']];
async function home(page,e,origin,base){await page.goto(origin+(base||'/'));await page.getByRole('link',{name:e.brand+', inicio',exact:true}).waitFor();await page.locator('#categorias .category-card').first().waitFor();assert.equal(await page.title(),e.brand);assert.equal(new URL(page.url()).pathname,base||'/');}


const surfaces=[
 ['inicio','', '.category-grid','.category-gallery',null,'.category-copy strong','.category-art'],
 ['categorías','/categorias','.categories-grid','.category-card',null,'.category-copy strong','.category-circle'],
 ['catálogo','/productos','.product-grid','.product-card','.price-copy strong','.product-body h2','.product-media'],
 ['ofertas','/ofertas','.product-grid','.product-card','.price-copy strong','.product-body h2','.product-media'],
 ['categoría','/categoria/{category}','.category-products-grid','.category-product-card','.category-product-price','.category-product-body h3','.category-product-media'],
 ['relacionados','/producto/{product}','.related-grid','.related-card','.related-body strong','.related-body h3','.related-media'],
];
function routePath(path,e){return path.replace('{category}',e.category.slug).replace('{product}',e.product.slug);}
async function goto(page,e,origin,base,path,card){
 await page.goto(origin+base+(routePath(path,e)||(!base?'/':'')));
 await page.getByRole('link',{name:e.brand+', inicio',exact:true}).waitFor();
 await page.locator(card).first().waitFor();
 assert.equal(new URL(page.url()).pathname,base+routePath(path,e)||'/');
 assert.equal(await page.title(),e.brand);
}
async function geometry(page,grid,card,price,name,media,width,label){
 const result=await page.evaluate(({grid,card,price,name,media})=>{
   const g=document.querySelector(grid), gs=getComputedStyle(g), gb=g.getBoundingClientRect();
   const rows=[...g.querySelectorAll(card)].map(el=>{
     const r=el.getBoundingClientRect(), n=el.querySelector(name)?.getBoundingClientRect(),p=price?el.querySelector(price)?.getBoundingClientRect():null,m=el.querySelector(media)?.getBoundingClientRect(), im=el.querySelector(media+' img'), ir=im?.getBoundingClientRect();
     const desc=el.querySelector('.description,.category-product-body p')?.getBoundingClientRect();
     const controls=[...el.querySelectorAll('button,a,select')].filter(c=>c.getClientRects().length).map(c=>{const b=c.getBoundingClientRect();return {x:b.x,right:b.right,w:b.width,h:b.height,y:b.y,bottom:b.bottom,graph:c.closest('app-storefront-gallery-controls')!==null,display:getComputedStyle(c).display}});
     return {r:{x:r.x,right:r.right,w:r.width,y:r.y,bottom:r.bottom},n:n?{x:n.x,right:n.right,y:n.y,bottom:n.bottom}:null,p:p?{x:p.x,right:p.right,y:p.y,bottom:p.bottom}:null,m:m?{x:m.x,right:m.right,y:m.y,bottom:m.bottom}:null,im:ir?{x:ir.x,right:ir.right,y:ir.y,bottom:ir.bottom,fit:getComputedStyle(im).objectFit,transform:getComputedStyle(im).transform}:null,desc:desc?{y:desc.y}:null,controls,overflow:el.scrollWidth-el.clientWidth};
   });
   return {columns:gs.gridTemplateColumns.split(' ').filter(x=>x.endsWith('px')).length,scroll:document.documentElement.scrollWidth-innerWidth,rows,gwidth:gb.width};
 },{grid,card,price,name,media});
 assert.ok(result.rows.length>=2,label+' requires multiple actual cards');
 assert.ok(result.scroll<=1,label+' page overflow '+width+':'+result.scroll);
 if(width<=480 && width>=320)assert.equal(result.columns,2,label+' mobile columns '+width+' '+JSON.stringify({w:result.gwidth,c:result.columns}));
 if(width>=1280)assert.ok(result.columns>=3,label+' desktop columns '+width);
 for(const x of result.rows){
  assert.ok(x.overflow<=1,label+' card overflow '+width);
  assert.ok(x.r.w>=134||width<320,label+' usable width '+width+'/'+x.r.w);
  assert.ok(x.n&&x.m,label+' media/name present');
  assert.ok(x.m.bottom<=x.n.y+1,label+' media first '+width);
  assert.ok(x.n.x>=x.r.x-1&&x.n.right<=x.r.right+1,label+' name inside');
  if(x.p){assert.ok(x.n.bottom<=x.p.y+1,label+' price after name');assert.ok(x.p.x>=x.r.x-1&&x.p.right<=x.r.right+1,label+' price inside');if(x.desc)assert.ok(x.p.bottom<=x.desc.y+1,label+' price before description');}
  if(x.im){assert.equal(x.im.fit,'contain');assert.equal(x.im.transform,'none');assert.ok(x.im.x>=x.m.x-1&&x.im.right<=x.m.right+1&&x.im.y>=x.m.y-1&&x.im.bottom<=x.m.bottom+1,label+' photo stays inside');}
  for(const c of x.controls){assert.ok(c.x>=x.r.x-1&&c.right<=x.r.right+1,label+' control containment '+width+' '+JSON.stringify(c));if(c.graph)continue;assert.ok(c.h>=26,label+' control usable');}
 }
}
async function snapshot(card,selector){
 return card.evaluate((el,selector)=>{const s=getComputedStyle(el),m=new DOMMatrix(s.transform==='none'?'matrix(1,0,0,1,0,0)':s.transform),frame=el.querySelector(selector),im=frame?.querySelector('img'); return {scale:m.a,y:m.f,shadow:s.boxShadow,transition:s.transitionDuration,frame:frame?{w:frame.offsetWidth,h:frame.offsetHeight}:null,image:im?{w:im.offsetWidth,h:im.offsetHeight,transform:getComputedStyle(im).transform,fit:getComputedStyle(im).objectFit}:null};},selector);
}
async function hoverCheck(page,card,media,label){
 await card.scrollIntoViewIfNeeded(); await page.mouse.move(1,1); await page.waitForTimeout(280);
 const before=await snapshot(card,media);
 await card.hover({position:{x:6,y:6}});await page.waitForTimeout(320);
 const over=await snapshot(card,media);assert.ok(Math.abs(over.scale-1.03)<.002,label+' scale '+over.scale);assert.ok(Math.abs(over.y+4)<.15,label+' translation '+over.y);assert.notEqual(over.shadow,before.shadow,label+' shadow');assert.deepEqual(over.frame,before.frame,label+' no frame size change');assert.deepEqual(over.image,before.image,label+' no internal image enlargement');
 const action=card.locator('button:not([disabled]),a.button').first();
 if(await action.count()&&await action.isVisible()){
   await action.hover();await page.waitForTimeout(300);
   assert.equal(await action.evaluate(el=>getComputedStyle(el).scale),'none',label+' nested action does not multiply scale');
   assert.equal(await action.evaluate(el=>getComputedStyle(el).translate),'none',label+' nested action does not multiply lift');
   const nested=await snapshot(card,media);assert.ok(Math.abs(nested.scale-1.03)<.002,label+' parent hover preserved');
 }
 await page.mouse.move(1,1);await page.waitForTimeout(300);let rest=await snapshot(card,media);assert.ok(Math.abs(rest.scale-1)<.002&&Math.abs(rest.y)<.1,label+' leaves hover');
}
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 await mkdir('test-results/brand-cards-p4',{recursive:true});
 if(process.env.QA_UX05_REDUCED_ONLY==='1'){
   const e=entities[0],origin='https://'+root,base='/'+e.slug;
   const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await attach(page);
   await goto(page,e,origin,base,'','.category-gallery');const cart=page.locator('.cart-trigger');await cart.scrollIntoViewIfNeeded();const b=await cart.boundingBox();const cdp=await page.context().newCDPSession(page);const point={x:b.x+b.width/2,y:b.y+b.height/2};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.waitForFunction(()=>Math.abs(Number(getComputedStyle(document.querySelector('.cart-trigger')).scale)-.985)<.003);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
   await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await cart.evaluate(el=>getComputedStyle(el).transitionProperty),'none');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});assert.equal(await cart.evaluate(el=>getComputedStyle(el).scale),'none');await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await cdp.detach();
   assert.equal(await cart.getAttribute('data-action-pressed'),null);await page.close();console.log('QA_UX05_PUBLIC_REDUCED=PASS');return;
 }

 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});const errs=[];page.on('pageerror',e=>errs.push(e.message));await attach(page);
 let cells=0;
 for(const e of entities)for(const [mode,origin,base] of modes(e)){
   for(const [label,path,grid,card,price,name,media] of surfaces){
    await page.setViewportSize({width:390,height:844});await goto(page,e,origin,base,path,card);
    if(price){const text=await page.locator(card+' '+price).first().innerText();assert.ok(text.includes((e.price-10).toFixed(2)),label+' precio de empresa '+text);}
    for(const width of widths){await page.setViewportSize({width,height:920});await geometry(page,grid,card,price,name,media,width,label);cells++;}
    if(mode==='slug'){for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await page.screenshot({path:'test-results/brand-cards-p4/'+e.slug+'-'+label.replace('í','i')+'-'+width+'.png',fullPage:true});}}
   }
   console.log('BRAND_P4_RESPONSIVE_PASS',e.slug,mode);
 }
 console.log('BRAND_P4_RESPONSIVE_CELLS',cells);
 const e=entities[0],origin='https://'+root,base='/'+e.slug;
 await page.emulateMedia({reducedMotion:'no-preference'});await page.setViewportSize({width:1280,height:900});
 await goto(page,e,origin,base,'','.category-gallery');
 await hoverCheck(page,page.locator('.hero[data-commercial-card]'),'.hero-visual','destacado');
 for(const [label,path,grid,card,price,name,media] of surfaces){
   await goto(page,e,origin,base,path,card);await hoverCheck(page,page.locator(card+'[data-commercial-card]').first(),media,label);
   await page.emulateMedia({reducedMotion:'reduce'});await page.locator(card).first().hover({position:{x:6,y:6}});await page.waitForTimeout(50);const reduce=await snapshot(page.locator(card).first(),media);assert.equal(reduce.scale,1);assert.equal(reduce.y,0);await page.mouse.move(1,1);await page.emulateMedia({reducedMotion:'no-preference'});
 }
 console.log('BRAND_P4_HOVER_AND_REDUCED_PASS');
 const touch=await browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});await attach(touch);
 for(const [label,path,grid,card,price,name,media] of surfaces){
   await goto(touch,e,origin,base,path,card);await geometry(touch,grid,card,price,name,media,320,label+' touch');
   const el=touch.locator(card+'[data-commercial-card]').first();await el.scrollIntoViewIfNeeded();
   const btn=el.locator('app-storefront-gallery-controls button').last();await btn.waitFor();await btn.scrollIntoViewIfNeeded();let box=await btn.boundingBox();assert.ok(await btn.evaluate((el,xy)=>el.contains(document.elementFromPoint(xy.x,xy.y)),{x:box.x+box.width/2,y:box.y+box.height/2}),label+' touch target visible');assert.ok(box.height>=44&&box.width>=44,label+' touch targets');
   const before=await el.locator('img.gallery-frame').first().getAttribute('src');
   const cdp=await touch.context().newCDPSession(touch);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
   await touch.waitForTimeout(300);const active=await snapshot(el,media);assert.ok(Math.abs(active.scale-.985)<.003,label+' tap feedback '+active.scale);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.waitForTimeout(350);const released=await snapshot(el,media);assert.equal(released.scale,1,label+' touch not sticky');assert.notEqual(await el.locator('img.gallery-frame').first().getAttribute('src'),before,label+' touch carousel remains functional');await cdp.detach();
 }
 await touch.setViewportSize({width:1280,height:900});await goto(touch,e,origin,base,'/productos','.product-card');assert.ok(await touch.locator('.product-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length<=2),'touch wide does not densify desktop');
 await touch.setViewportSize({width:390,height:844});await goto(touch,e,origin,base,'/productos','.product-card');const cancelCard=touch.locator('.product-card').first(),cancelBtn=cancelCard.locator('app-storefront-gallery-controls button').first();
 await cancelBtn.scrollIntoViewIfNeeded();let bb=await cancelBtn.boundingBox();let tx=bb.x+bb.width/2,ty=bb.y+bb.height/2;const cc=await touch.context().newCDPSession(touch);
 await cc.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tx,y:ty}]});
 await touch.waitForTimeout(300);assert.equal(await cancelCard.getAttribute('data-commercial-pressed'),'true');
 await cc.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await touch.waitForTimeout(300);assert.equal(await cancelCard.getAttribute('data-commercial-pressed'),null);
 await touch.emulateMedia({reducedMotion:'reduce'});await cancelBtn.scrollIntoViewIfNeeded();bb=await cancelBtn.boundingBox();tx=bb.x+bb.width/2;ty=bb.y+bb.height/2;
 await cc.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tx,y:ty}]});await touch.waitForTimeout(100);assert.equal((await snapshot(cancelCard,'.product-media')).scale,1);await cc.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await cc.detach();
 await touch.emulateMedia({reducedMotion:'no-preference'});await goto(touch,e,origin,base,'','.category-gallery');const cart=touch.locator('.cart-trigger');await cart.scrollIntoViewIfNeeded();const cb=await cart.boundingBox();const ct=await touch.context().newCDPSession(touch);const touchPoint={x:cb.x+cb.width/2,y:cb.y+cb.height/2};const initialUrl=touch.url();
 await ct.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint]});
 await touch.waitForFunction(()=>{const el=document.querySelector('.cart-trigger');return el?.getAttribute('data-action-pressed')==='true'&&Math.abs(Number(getComputedStyle(el).scale)-.985)<.003;});
 await ct.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 await touch.waitForFunction(()=>{const el=document.querySelector('.cart-trigger');return !el?.hasAttribute('data-action-pressed')&&getComputedStyle(el).scale==='none';});
 assert.equal(touch.url(),initialUrl);
 await touch.emulateMedia({reducedMotion:'reduce'});await ct.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint]});assert.equal(await cart.evaluate(el=>getComputedStyle(el).scale),'none');await ct.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await ct.detach();
 console.log('QA_UX05_PUBLIC_TOUCH=PASS');
 await touch.close();console.log('BRAND_P4_TOUCH_PASS');
 await page.setViewportSize({width:320,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 productsMode='empty';await page.goto(origin+base+'/productos');await page.getByText('Aún no hay productos públicos disponibles').waitFor();assert.equal(await page.locator('.product-card').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 productsMode='error';await page.goto(origin+base+'/productos');await page.getByRole('heading',{name:'No pudimos cargar el catálogo',exact:true}).waitFor();assert.equal(await page.locator('.product-card').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 productsMode='loading';await page.goto(origin+base+'/productos',{waitUntil:'domcontentloaded'});await page.locator('.product-grid .skeleton').first().waitFor();assert.equal(await page.locator('.product-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);await page.locator('.product-card').first().waitFor();
 productsMode='normal';await goto(page,e,origin,base,'/productos','.product-card');const first=page.locator('.product-card').first();await first.locator('select').selectOption({index:1});await first.locator('img.gallery-frame').first().waitFor();assert.ok((await first.locator('img.gallery-frame').first().getAttribute('src')).endsWith('/horizontal.svg'));
 const view=first.getByRole('link',{name:'Ver producto',exact:true});await view.click();await page.waitForURL('**/producto/'+e.product.slug);await page.locator('.main-image-button').waitFor();await page.locator('.main-image-button').click();await page.locator('dialog[open]').waitFor();await page.getByRole('button',{name:'Cerrar imagen ampliada'}).click();assert.ok(await page.locator('.main-image-button').evaluate(el=>document.activeElement===el));
 assert.deepEqual(errs,[]);console.log('BRAND_P4_STATES_VARIANT_NAVIGATION_PASS');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
