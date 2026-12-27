'use strict';
const assert = require('node:assert/strict');
const { mkdir, readFile, stat, writeFile, mkdtemp, rm } = require('node:fs/promises');
const { resolve, extname, join } = require('node:path');
const { chromium } = require('playwright');
const os=require('node:os');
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
function portada(e){return {identidad:{nombreComercial:e.brand,logoUrl:'https://'+e.host+'/media/logo.svg',eslogan:'',moneda:'HNL',copyright:'© '+e.brand,mostrarCopyright:true,piePaginaActivo:true,piePaginaTexto:'Pie '+e.brand,whatsApp:''},tema:{colorSecundario:e.secondary},categorias:categories(e),destacados:empty?[]:[summary(e)]};}
async function backend(url,opts){
  const path=url.pathname;
  if(path==='/tiendas-publicadas/resolver'){const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.key,portada:portada(e)}):json(null,404);}
  const e=byAddress(opts.headers['x-solqaryn-public-address']);if(!e||opts.headers['x-storefront-scope']!==e.key)return json(null,404);
  if(path==='/tienda/bootstrap')return json(portada(e));
  if(path==='/tienda/productos'){
    if(productsMode==='error')return json(null,503);
    if(productsMode==='loading')await new Promise(r=>setTimeout(r,1400));
    const items=productsMode==='empty'?[]:[summary(e),...Array.from({length:5},(_,i)=>({...summary(e,true),id:e.id+1000+i,slug:'relacionado-'+e.id+'-'+i,nombre:'Relacionado '+e.brand+' '+i+' NombreComercialExtensoSinEspacios'}))];
    if(items.length>1){ const x=items[1]; items[1]={...x,cantidadDisponible:0,estaAgotado:true,modelos:x.modelos.map(m=>({...m,cantidadDisponible:0,estaAgotado:true}))}; }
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
(async()=>{
 const out='test-results/qa-auth09-consolidado';await mkdir(out,{recursive:true});
 const temp=await mkdtemp(join(os.tmpdir(),'qa-native-zoom-')),ext=join(temp,'extension');await mkdir(ext);
 await writeFile(join(ext,'manifest.json'),JSON.stringify({manifest_version:3,name:'QA isolated zoom',version:'1.0',permissions:['tabs'],background:{service_worker:'worker.js'}}));
 await writeFile(join(ext,'worker.js'),'chrome.runtime.onInstalled.addListener(()=>{});');
 let ctx;
 try{
 ctx=await chromium.launchPersistentContext(join(temp,'profile'),{channel:'chromium',headless:false,viewport:null,args:['--window-size=1440,900','--disable-extensions-except='+ext,'--load-extension='+ext]});
 const page=ctx.pages()[0]||await ctx.newPage();await attach(page);
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:15000});
 const setZoom=async factor=>{let actual=await worker.evaluate(async({url,factor})=>{const ts=await chrome.tabs.query({});const t=ts.find(t=>t.url===url);if(!t?.id)throw Error('tab');await chrome.tabs.setZoom(t.id,factor);return chrome.tabs.getZoom(t.id);},{url:page.url(),factor});assert.ok(Math.abs(actual-factor)<.001);return actual;};
 for(const e of entities){
  for(const [label,origin,basePath] of [['slug','https://'+root,'/'+e.slug],['subdominio','https://'+e.slug+'.'+root,''],['dominio','https://'+e.host,'']]){
   await page.goto(origin+basePath+'/productos');await page.locator('.product-card').first().waitFor({timeout:15000});
   await page.getByRole('link',{name:e.brand+', inicio',exact:true}).waitFor();
   await page.locator('.product-card .add-button:not([disabled])').first().waitFor({timeout:15000});
   for(const factor of [1,.90,.80,.75,.70]){
    await setZoom(factor);await page.waitForTimeout(200);
    const g=await page.locator('.products-page.container').first().evaluate(el=>({width:el.getBoundingClientRect().width,viewport:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth}));
    assert.ok(g.width/g.viewport>=.90,JSON.stringify({label,factor,...g}));assert.ok(g.overflow<=2);
    await page.screenshot({path:out+'/'+e.slug+'-'+label+'-'+Math.round(factor*100)+'.png'});
    const card=await page.locator('.product-card').first().boundingBox();assert.ok(card&&card.width<=285&&card.height<=580,JSON.stringify({label,factor,card}));
    const unavailable=page.locator('.product-card .add-button:disabled').first();
    assert.ok(await unavailable.isVisible());assert.ok((await unavailable.getAttribute('title')).startsWith('Sin unidades disponibles'));
    assert.equal(await unavailable.locator('svg').count(),1);
    assert.equal((await unavailable.innerText()).trim(),'');
    for(const action of await page.locator('.product-card .commercial-icon-action').all()){
      const g=await action.evaluate(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height,overflow:el.scrollWidth-el.clientWidth,label:el.getAttribute('aria-label'),title:el.getAttribute('title'),icons:el.querySelectorAll('svg').length})); 
      assert.ok(g.w>=43&&g.h>=43&&g.overflow<=1&&g.label&&g.title&&g.icons===1,JSON.stringify({label,factor,g}));
    }
    assert.equal(await page.locator('footer[app-storefront-catalog-footer]').count(),1);assert.ok((await page.locator('footer').innerText()).includes(e.brand));
    await page.screenshot({path:out+'/'+e.slug+'-'+label+'-'+Math.round(factor*100)+'.png'});
   }
   await setZoom(1);
   const url=origin+basePath+'/producto/'+e.product.slug;
   const media=page.locator('.product-card .product-media').first();assert.equal(await media.getAttribute('href'),basePath+'/producto/'+e.product.slug);
   await media.click();await page.waitForURL(url,{timeout:15000});await page.locator('.product-info h1').waitFor({timeout:15000});
   const box=await page.locator('.gallery-stage').boundingBox();assert.ok(box&&box.height<=380);assert.equal(await page.locator('footer[app-storefront-catalog-footer]').count(),1);assert.ok(await page.locator('.product-info h1').isVisible());
   await page.screenshot({path:out+'/'+e.slug+'-'+label+'-detalle.png'});
  }
 }
 // Cantidad sintética: agregar exactamente cinco veces y bloquear al agotar el saldo.
 await page.goto('https://empresa-a.test/productos');await page.locator('.product-card .add-button').first().waitFor({timeout:15000});
 const card=page.locator('.product-card').filter({hasText:'Producto Empresa A de prueba con nombre comercial extenso'}).first();
 const add=card.locator('.add-button');
 await card.locator('.add-button:not([disabled])').waitFor({timeout:15000});
 await page.getByRole('button',{name:'Abrir carrito con 0 unidades',exact:true}).waitFor({timeout:15000});
 assert.match(await card.locator('.product-meta').innerText(),/5 unidades disponibles/);
 for(let i=1;i<=5;i++){
   assert.ok(await add.isEnabled(),'unexpected block before unit '+i);
   await add.click();
   await page.getByRole('button',{name:'Abrir carrito con '+i+' unidades',exact:true}).waitFor({timeout:5000});
   console.log('QA_STOCK_UNIT_ADDED',i);
 }
 await card.locator('.add-button[disabled]').waitFor({timeout:5000});
 assert.ok((await add.getAttribute('title')).startsWith('Sin unidades disponibles'));
 assert.ok(await page.getByRole('button',{name:'Abrir carrito con 5 unidades',exact:true}).isVisible());
 console.log('QA_AUTH09_ACTIONS_NATIVE_ZOOM_AND_STOCK_CAP=PASS');
 }finally{await ctx?.close();await rm(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
