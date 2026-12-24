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
let empty=false, missingImage=false, missingCategory=false, broken=false; let single=false, corrupt=false;
for(const e of entities){
  e.categories=Object.keys(shapes).map((shape,i)=>({id:e.id+100+i,slug:'categoria-'+e.id+'-'+shape,nombre:'Categoría '+e.brand+' '+shape,totalProductos:1,imagenes:['https://'+e.host+'/media/'+shape+'.svg','https://'+e.host+'/media/'+Object.keys(shapes)[(i+1)%3]+'.svg']}));e.category=e.categories[0];
  const foto='https://'+e.host+'/media/square.svg';
  e.foto=foto;
  e.product={id:e.id,slug:'bolso-'+e.id,nombre:'Producto '+e.brand+' de prueba con nombre comercial extenso',descripcion:'Descripción de producto',categoriaId:e.category.id,categoriaNombre:e.category.nombre,precio:e.price,cantidadDisponible:5,estaAgotado:false,activo:true,esDestacado:true,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,cantidadDisponible:5,estaAgotado:false,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}]}]};
}
function summary(e, other=false){const foto=shape=>'https://'+e.host+'/media/'+shape+'.svg';const imgs=single?[foto('square')]:corrupt?[foto('broken'),foto('vertical')]:[foto('square'),foto('vertical'),foto('horizontal')];return {...e.product,id:other?e.id+1000:e.id,slug:other?'relacionado-'+e.id:e.product.slug,nombre:other?'Relacionado '+e.brand:e.product.nombre,imagenPrincipalUrl:imgs[0],imagenes:imgs,modelos:[{...e.product.modelos[0],imagenes:imgs},{...e.product.modelos[0],productoVarianteId:e.id*10+1,modeloId:2,modeloNombre:'Azul',imagenes:[foto('horizontal'),foto('square')]}]};}
function detail(e){const x=summary(e);return {...x,imagenes:x.imagenes.map((url,orden)=>({url,orden})),modelos:x.modelos.map(m=>({...m,imagenes:m.imagenes.map((url,orden)=>({url,orden}))}))};}
function product(e){const url='https://'+e.host+'/media/'+(broken?'broken':activeShape)+'.svg';return {...e.product,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}],modelos:e.product.modelos.map(m=>({...m,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}]}))};}
function categories(e){return e.categories.map(c=>({...c,imagenes:missingCategory?[]:broken?['https://'+e.host+'/media/broken.svg']:single?[c.imagenes[0]]:corrupt?['https://'+e.host+'/media/broken.svg',c.imagenes[1]]:c.imagenes}));}
function portada(e){return {identidad:{nombreComercial:e.brand,logoUrl:'https://'+e.host+'/media/logo.svg',eslogan:'',moneda:'HNL',copyright:'',whatsApp:''},tema:{colorSecundario:e.secondary},categorias:categories(e),destacados:empty?[]:[summary(e)]};}
async function backend(url,opts){
  const path=url.pathname;
  if(path==='/tiendas-publicadas/resolver'){const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.key,portada:portada(e)}):json(null,404);}
  const e=byAddress(opts.headers['x-solqaryn-public-address']);if(!e||opts.headers['x-storefront-scope']!==e.key)return json(null,404);
  if(path==='/tienda/bootstrap')return json(portada(e));
  if(path==='/tienda/productos')return json({items:[summary(e),summary(e,true)],totalCount:2,page:1,pageSize:48,totalPages:1});
  if(path==='/tienda/productos/destacados')return json(portada(e).destacados);
  if(path==='/tienda/productos/contexto')return json([]);
  if(path==='/tienda/productos/'+e.product.slug)return json(detail(e));
  if(path==='/tienda/categorias')return json(categories(e));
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

async function current(el){return await el.locator('img.gallery-frame').first().getAttribute('src');}
async function ready(el){await el.locator('img.gallery-frame').first().waitFor();await el.locator('img.gallery-frame').first().evaluate(img=>img.decode());}
async function rotate(page,el,count,host){
 await el.scrollIntoViewIfNeeded();await page.mouse.move(1,1);await page.evaluate(()=>document.activeElement?.blur());await ready(el);
 await page.waitForTimeout(100);const initial=await current(el);assert.ok(initial.includes(host));

 const visited=new Set([initial]);for(let i=0;i<count;i++){await page.clock.runFor(5100);await ready(el);const now=await current(el);assert.ok(now.includes(host),'tenant image conflict');if(i<count-1)assert.ok(!visited.has(now));visited.add(now);}
 assert.equal(await current(el),initial,'last to first');
}
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await attach(page);await page.clock.install();await mkdir('test-results/brand-carousel-p3',{recursive:true});
 for(const e of entities)for(const [mode,origin,base] of modes(e)){
  await home(page,e,origin,base);
  await rotate(page,page.locator('.hero-gallery'),3,e.host);
  await rotate(page,page.locator('.category-gallery').first(),2,e.host);
  await page.goto(origin+base+'/categorias');await rotate(page,page.locator('.category-card').first(),2,e.host);
  await page.goto(origin+base+'/categoria/'+e.categories[0].slug);await rotate(page,page.locator('.category-art').first(),2,e.host);await rotate(page,page.locator('.category-product-card').first(),3,e.host);
  await page.goto(origin+base+'/productos');await rotate(page,page.locator('.product-card').first(),3,e.host);
  const card=page.locator('.product-card').first(); const variant=card.locator('select');await variant.selectOption({index:1});await ready(card);assert.ok((await current(card)).endsWith('/horizontal.svg'),'variant reset');
  await page.goto(origin+base+'/producto/'+e.product.slug);const gallery=page.locator('.gallery');await rotate(page,gallery,3,e.host);
  await gallery.locator('.main-image-button').click();await page.locator('dialog[open]').waitFor();const expanded=await page.locator('dialog[open] img').getAttribute('src');await page.clock.runFor(6200);assert.equal(await page.locator('dialog[open] img').getAttribute('src'),expanded,'lightbox paused');await page.getByRole('button',{name:'Cerrar imagen ampliada'}).click();
  await rotate(page,page.locator('.related-card').first(),3,e.host);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  console.log('BRAND_P3_SURFACES_PASS',e.slug,mode);
 }
 const e=entities[0], origin='https://'+root, base='/'+e.slug;
 await home(page,e,origin,base);const hero=page.locator('.hero-gallery');await hero.scrollIntoViewIfNeeded();await ready(hero);
 const start=await current(hero);const pause=hero.getByRole('button',{name:/Pausar imágenes/});await pause.click();await page.mouse.move(1,1);await page.evaluate(()=>document.activeElement?.blur());await page.clock.runFor(6500);assert.equal(await current(hero),start,'manual pause');
 await hero.getByRole('button',{name:/Reanudar imágenes/}).click();await page.mouse.move(1,1);await page.evaluate(()=>document.activeElement?.blur());await page.clock.runFor(5100);assert.notEqual(await current(hero),start,'resume');
 await hero.hover();const hovered=await current(hero);await page.clock.runFor(6500);assert.equal(await current(hero),hovered,'hover pause');
 await page.mouse.move(1,1);await hero.getByRole('button',{name:/Imagen siguiente/}).focus();const focused=await current(hero);await page.clock.runFor(6500);assert.equal(await current(hero),focused,'focus pause');
 await page.evaluate(()=>document.activeElement?.blur());await page.setViewportSize({width:320,height:400});await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));await page.clock.runFor(200);await page.waitForFunction(()=>document.querySelector('.hero-gallery').getBoundingClientRect().bottom<=0);await page.clock.runFor(200);const hidden=await current(hero);await page.clock.runFor(6500);assert.equal(await current(hero),hidden,'offscreen pause');
 await page.emulateMedia({reducedMotion:'reduce'});await hero.scrollIntoViewIfNeeded();await page.clock.runFor(200);const reduced=await current(hero);await page.clock.runFor(6500);assert.equal(await current(hero),reduced,'reduced motion');assert.equal(await hero.locator('img').evaluate(img=>getComputedStyle(img).animationName),'none');
 await hero.getByRole('button',{name:/Imagen siguiente/}).click();await page.clock.runFor(100);await page.waitForFunction(old=>document.querySelector('.hero-gallery img.gallery-frame')?.getAttribute('src')!==old,reduced);assert.notEqual(await current(hero),reduced,'manual with reduced motion');
 single=true;await home(page,e,origin,base);await ready(hero);const fixed=await current(hero);assert.equal(await hero.locator('app-storefront-gallery-controls button').count(),0);await page.clock.runFor(11000);assert.equal(await current(hero),fixed,'single fixed');
 single=false;corrupt=true;await home(page,e,origin,base);await page.waitForFunction(()=>document.querySelector('.hero-gallery img.gallery-frame')?.getAttribute('src')?.endsWith('/vertical.svg'));await ready(hero);assert.ok((await current(hero)).endsWith('/vertical.svg'));assert.equal(await hero.locator('app-storefront-gallery-controls button').count(),0,'broken removed');
 corrupt=false;await page.emulateMedia({reducedMotion:'no-preference'});await home(page,e,origin,base);await page.setViewportSize({width:320,height:844});await page.screenshot({path:'test-results/brand-carousel-p3/portada-320.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
 console.log('BRAND_P3_PAUSES_AND_VALIDITY_PASS');
} finally {await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});
