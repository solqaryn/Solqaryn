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
let empty=false, missingImage=false, missingCategory=false, broken=false; let single=false, corrupt=false; let productsMode='normal', categoriesMode='normal'; let initialCategories='normal', initialFeatured='normal', featuredMode='normal', resolverMode='normal', invalidImages=false, detailMode='normal', categoryDetailMode='normal'; const calls=[];
for(const e of entities){
  e.categories=[...Object.keys(shapes),...Object.keys(shapes)].map((shape,i)=>({id:e.id+100+i,slug:'categoria-'+e.id+'-'+shape+'-'+i,nombre:'Categoría '+e.brand+' '+shape+' '+i+' NombreComercialExtensoSinEspacios',totalProductos:1,imagenes:['https://'+e.host+'/media/'+shape+'.svg','https://'+e.host+'/media/'+Object.keys(shapes)[(i+1)%3]+'.svg']}));e.category=e.categories[0];
  const foto='https://'+e.host+'/media/square.svg';
  e.foto=foto;
  e.product={id:e.id,slug:'bolso-'+e.id,nombre:'Producto '+e.brand+' de prueba con nombre comercial extenso',descripcion:'Descripción amplia con características y detalle comercial de prueba. Información adicional para la ficha, no debe desplazar el precio principal.',categoriaId:e.category.id,categoriaNombre:e.category.nombre,precio:e.price,precioOferta:e.price-10,ofertaActiva:true,cantidadDisponible:5,estaAgotado:false,activo:true,esDestacado:true,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,precioOferta:e.price-10,ofertaActiva:true,cantidadDisponible:5,estaAgotado:false,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}]}]};
}
function summary(e, other=false){const foto=shape=>'https://'+e.host+'/media/'+shape+'.svg';const imgs=invalidImages?['javascript:alert(1)','http://bad.test/file.jpg','https://a:b@bad.test/file.jpg',foto('broken')]:single?[foto('square')]:corrupt?[foto('broken'),foto('vertical')]:[foto('square'),foto('vertical'),foto('horizontal')];return {...e.product,id:other?e.id+1000:e.id,slug:other?'relacionado-'+e.id:e.product.slug,nombre:other?'Relacionado '+e.brand+' NombreComercialExtensoSinEspacios':e.product.nombre,imagenPrincipalUrl:imgs[0],imagenes:imgs,modelos:[{...e.product.modelos[0],imagenes:imgs},{...e.product.modelos[0],productoVarianteId:e.id*10+1,modeloId:2,modeloNombre:'Azul',imagenes:[foto('horizontal'),foto('square')]}]};}
function detail(e){const x=summary(e);return {...x,imagenes:x.imagenes.map((url,orden)=>({url,orden})),modelos:x.modelos.map(m=>({...m,imagenes:m.imagenes.map((url,orden)=>({url,orden}))}))};}
function product(e){const url='https://'+e.host+'/media/'+(broken?'broken':activeShape)+'.svg';return {...e.product,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}],modelos:e.product.modelos.map(m=>({...m,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}]}))};}
function categories(e){return e.categories.map(c=>({...c,imagenes:invalidImages?['http://bad.test/file.jpg','https://a:b@bad.test/file.jpg','https://'+e.host+'/media/broken.svg']:missingCategory?[]:broken?['https://'+e.host+'/media/broken.svg']:single?[c.imagenes[0]]:corrupt?['https://'+e.host+'/media/broken.svg',c.imagenes[1]]:c.imagenes}));}
function portada(e){return {identidad:{nombreComercial:e.brand,logoUrl:invalidImages?'http://bad.test/logo.jpg':'https://'+e.host+'/media/logo.svg',eslogan:'',moneda:'HNL',copyright:'',whatsApp:''},tema:{colorSecundario:e.secondary},categorias:initialCategories==='error'||initialCategories==='empty'?[]:initialCategories==='malformed'?[{id:0,nombre:'',slug:'',totalProductos:null}]:categories(e),destacados:initialFeatured==='error'||initialFeatured==='empty'?[]:initialFeatured==='malformed'?[null]:[summary(e)],errorCategorias:initialCategories==='error',errorDestacados:initialFeatured==='error'};}
async function backend(url,opts){
  const path=url.pathname;
  calls.push(path); if(path==='/tiendas-publicadas/resolver'){if(resolverMode==='error')return json(null,503);if(resolverMode==='loading')await new Promise(r=>setTimeout(r,800));const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.key,portada:portada(e)}):json(null,404);}
  const e=byAddress(opts.headers['x-solqaryn-public-address']);if(!e||opts.headers['x-storefront-scope']!==e.key)return json(null,404);
  if(path==='/tienda/bootstrap')return json(portada(e));
  if(path==='/tienda/productos'){
    if(productsMode==='error')return json(null,503);
    if(productsMode==='loading')await new Promise(r=>setTimeout(r,1400));
    const items=productsMode==='empty'?[]:[summary(e),...Array.from({length:5},(_,i)=>({...summary(e,true),id:e.id+1000+i,slug:'relacionado-'+e.id+'-'+i,nombre:'Relacionado '+e.brand+' '+i+' NombreComercialExtensoSinEspacios'}))];
    return json({items,totalCount:items.length,page:1,pageSize:48,totalPages:1});
  }
  if(path==='/tienda/productos/destacados'){if(featuredMode==='error')return json(null,503);if(featuredMode==='loading')await new Promise(r=>setTimeout(r,800));return json(featuredMode==='empty'?[]:[summary(e)]);}
  if(path==='/tienda/productos/contexto')return json([]);
  if(path==='/tienda/productos/'+e.product.slug)return detailMode==='normal'?json(detail(e)):json(null,detailMode==='missing'?404:503);
  if(path==='/tienda/categorias'){if(categoriesMode==='error')return json(null,503);if(categoriesMode==='loading')await new Promise(r=>setTimeout(r,800));return json(categoriesMode==='empty'?[]:categories(e));}
  if(path.startsWith('/tienda/categorias/'))return categoryDetailMode==='normal'?json(categories(e).find(c=>path.endsWith('/'+c.slug))):json(null,categoryDetailMode==='missing'?404:503);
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



const checkFit=async(page,label)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' desbordamiento');
const categoryError=page=>page.getByRole('heading',{name:'No pudimos cargar las categorías',exact:true});
const featuredError=page=>page.getByRole('heading',{name:'No pudimos cargar el destacado',exact:true});
const catRetry=page=>page.locator('#categorias').getByRole('button',{name:'Intentar de nuevo',exact:true});
const heroRetry=page=>page.locator('.featured-status').getByRole('button',{name:'Reintentar',exact:true});
const reset=()=>{initialCategories='normal';initialFeatured='normal';categoriesMode='normal';featuredMode='normal';resolverMode='normal';invalidImages=false;detailMode='normal';categoryDetailMode='normal';productsMode='normal';};
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 await mkdir('test-results/brand-quality-p5',{recursive:true});
 const page=await browser.newPage({viewport:{width:320,height:844},reducedMotion:'reduce'});const errs=[],badRequests=[];page.on('pageerror',e=>errs.push(e.message));page.on('request',r=>{if(r.url().includes('bad.test')||r.url().startsWith('javascript:'))badRequests.push(r.url());});await attach(page);
 let states=0, retry=0;
 for(const e of entities)for(const [mode,origin,base] of modes(e)){
  const url=origin+(base||'/');
  reset();initialCategories='error'; categoriesMode='error';
  await page.goto(url);await categoryError(page).waitFor();assert.equal(await page.locator('#categorias .category-card').count(),0);await page.locator('.hero h1').waitFor();const hero=await page.locator('.hero h1').innerText();assert.equal(hero,e.product.nombre);
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'categories failure '+width);states++;}
  const before=calls.length;await catRetry(page).focus();await catRetry(page).press('Enter');await categoryError(page).waitFor();assert.ok(calls.slice(before).includes('/tienda/categorias'));assert.ok(!calls.slice(before).includes('/tienda/productos/destacados'));assert.equal(await page.locator('.hero h1').innerText(),hero);
  categoriesMode='loading';await catRetry(page).focus();await catRetry(page).press('Enter');await page.locator('#categorias[aria-busy="true"]').waitFor();assert.equal(await page.locator('#categories-title').evaluate(el=>document.activeElement===el),true);await page.locator('#categorias .category-card').first().waitFor();assert.equal(await categoryError(page).count(),0);retry++;
  reset();initialFeatured='error';featuredMode='error';await page.goto(url);await featuredError(page).waitFor();await page.locator('#categorias .category-card').first().waitFor();assert.equal(await page.locator('.hero').count(),0);
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'featured failure '+width);states++;}
  const beforeFeatured=calls.length;await heroRetry(page).press('Enter');await featuredError(page).waitFor();assert.ok(calls.slice(beforeFeatured).includes('/tienda/productos/destacados'));assert.ok(!calls.slice(beforeFeatured).includes('/tienda/categorias'));
  featuredMode='loading';await heroRetry(page).press('Enter');await page.locator('.featured-status[aria-busy="true"]').waitFor();await page.locator('.hero h1').waitFor();assert.equal(await page.locator('.hero h1').innerText(),e.product.nombre);retry++;
  reset();initialCategories='empty';initialFeatured='empty';await page.goto(url);await page.getByRole('heading',{name:'Aún no hay categorías públicas',exact:true}).waitFor();assert.equal(await page.locator('.hero,.category-card').count(),0);assert.equal(await page.locator('[role="alert"]').count(),0);
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'real empty state '+width);states++;}
  reset();initialCategories='malformed';await page.goto(url);await categoryError(page).waitFor();assert.equal(await page.locator('.hero h1').innerText(),e.product.nombre);
  reset();initialFeatured='malformed';await page.goto(url);await featuredError(page).waitFor();assert.ok(await page.locator('.category-card').count()>0);
  reset();resolverMode='error';await page.goto(url);await page.locator('.publication-state h1').filter({hasText:'No pudimos cargar esta dirección'}).waitFor();assert.equal(await page.locator('.hero,.category-card').count(),0);
  resolverMode='loading';await page.getByRole('button',{name:'Reintentar',exact:true}).press('Enter');await page.locator('.publication-state h1').filter({hasText:'Cargando…'}).waitFor();await page.locator('#categorias .category-card').first().waitFor();assert.equal(new URL(page.url()).pathname,base||'/');retry++;
  reset();invalidImages=true;await page.goto(url);await page.getByRole('img',{name:/Imagen no disponible/}).waitFor();await page.locator('#categorias .category-art app-store-art').first().waitFor();assert.equal(await page.locator('.hero-gallery app-storefront-gallery-controls button').count(),0);assert.equal(await page.locator('.brand .brand-mark').count(),1);
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'invalid image and long name '+width);states++;}
  await page.setViewportSize({width:320,height:844});await page.keyboard.press('Tab');assert.equal(await page.locator('.skip-link').evaluate(el=>document.activeElement===el),true);await page.keyboard.press('Enter');assert.equal(await page.locator('#contenido-principal').evaluate(el=>document.activeElement===el),true);assert.equal(page.url(),url);
  await page.screenshot({path:'test-results/brand-quality-p5/'+e.slug+'-'+mode+'-320.png',fullPage:true});
  reset();categoriesMode='error';await page.goto(origin+base+'/categorias');await page.getByRole('heading',{name:'No pudimos cargar las categorías',exact:true}).waitFor();
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'categories list error '+width);states++;}
  categoriesMode='normal';await page.getByRole('button',{name:'Intentar de nuevo',exact:true}).press('Enter');await page.locator('.category-card').first().waitFor();retry++;
  reset();productsMode='error';await page.goto(origin+base+'/productos');await page.getByRole('heading',{name:'No pudimos cargar el catálogo',exact:true}).waitFor();
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'catalog error '+width);states++;}
  productsMode='normal';await page.getByRole('button',{name:'Intentar de nuevo',exact:true}).press('Enter');await page.locator('.product-card').first().waitFor();retry++;
  reset();categoryDetailMode='error';await page.goto(origin+base+'/categoria/'+e.category.slug);await page.getByRole('heading',{name:'No pudimos cargar esta categoría',exact:true}).waitFor();
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'category detail error '+width);states++;}
  categoryDetailMode='normal';await page.getByRole('button',{name:'Intentar de nuevo',exact:true}).press('Enter');await page.locator('.category-products-grid .category-product-card').first().waitFor();retry++;
  reset();detailMode='error';await page.goto(origin+base+'/producto/'+e.product.slug);await page.getByRole('heading',{name:'No pudimos cargar este producto',exact:true}).waitFor();
  for(const width of widths){await page.setViewportSize({width,height:844});await checkFit(page,'product detail error '+width);states++;}
  detailMode='normal';await page.getByRole('button',{name:'Intentar de nuevo',exact:true}).press('Enter');await page.locator('.main-image-button').waitFor();retry++;
  console.log('BRAND_P5_SECTIONS_RETRY_INVALID_WIDTHS_PASS',e.slug,mode);
 }
 reset();
 assert.deepEqual(errs,[]);assert.deepEqual(badRequests,[]); console.log('BRAND_P5_STATE_RESPONSIVE',states,'RETRIES',retry);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
