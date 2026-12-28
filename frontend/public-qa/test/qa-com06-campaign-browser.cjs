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
let pausedA=false,reorderedA=false;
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
function campaigns(e){
 const product=summary(e);const first={id:e.id*10+1,titulo:'Colección '+e.brand,tipo:'Temporada',productos:[product]};
 const second={id:e.id*10+2,titulo:'Ranking '+e.brand,tipo:'MasVendido',productos:[product]};
 const inactive={id:e.id*10+3,titulo:'Sección sin productos '+e.brand,tipo:'Promocion',productos:[]};
 if(e.id===22)return [first,inactive];
 return [...(reorderedA?[second,...(pausedA?[]:[first])]:[...(pausedA?[]:[first]),second]),inactive];
}
function portada(e){return {campanas:campaigns(e),identidad:{nombreComercial:e.brand,logoUrl:'https://'+e.host+'/media/logo.svg',eslogan:'',moneda:'HNL',copyright:'',whatsApp:''},tema:{colorSecundario:e.secondary},categorias:categories(e),destacados:empty?[]:[summary(e)]};}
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

async function checkSections(page,e,origin,base,expected){
 const nav=page.getByRole('navigation',{name:'Navegación del catálogo'});
 const headings=page.locator('.campaign-section h2');
 await page.locator('.campaign-section').first().waitFor();
 assert.deepEqual((await headings.allTextContents()).map(x=>x.trim()),expected,'section order');
 assert.deepEqual((await nav.locator('a[href*="#campana-"]').allTextContents()).map(x=>x.trim()),expected,'navigation order');
 const links=await nav.locator('a[href*="#campana-"]').evaluateAll(els=>els.map(a=>a.getAttribute('href')));
 for(const v of links){
  const u=new URL(v,origin);
  assert.equal(u.origin,origin);
  assert.equal(u.pathname,base||'/');
  assert.match(u.hash,/^#campana-\d+$/);
 }
 assert.equal(await page.getByText('Sección sin productos '+e.brand,{exact:true}).count(),0);
 assert.equal(await page.locator('a[href^="/tienda"]').count(),0);
 assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'),'noindex,nofollow,noarchive');
 assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://'+root+'/'+e.slug);
 const offers=nav.getByRole('link',{name:'Ofertas',exact:true});assert.equal(await offers.count(),1);assert.equal(new URL(await offers.getAttribute('href'),origin).pathname,base+'/ofertas');
}
async function layout(page,expected){
 for(const width of widths){
  await page.setViewportSize({width,height:900});
  await page.clock.runFor(50);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow '+width);
  assert.equal(await page.locator('.campaign-section').count(),expected);
  for(const card of await page.locator('.campaign-card').all()){
   const box=await card.boundingBox(),title=await card.locator('h3 button').boundingBox();
   assert.ok(box&&title&&title.height>=24&&box.x>=-1&&box.x+box.width<=width+1&&title.x>=box.x-1&&title.x+title.width<=box.x+box.width+1,'card boundaries '+width);
  }
 }
}
async function expectAnchor(page,origin,base,e,mobile){
 await page.setViewportSize({width:mobile?320:1440,height:900});
 const nav=mobile?page.getByRole('navigation',{name:'Navegación móvil'}):page.getByRole('navigation',{name:'Navegación del catálogo'});
 if(mobile){await page.getByRole('button',{name:'Abrir navegación'}).click();assert.ok(await page.locator('dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile menu overflow');}
 const link=nav.getByRole('link',{name:'Colección '+e.brand,exact:true});
 await link.waitFor();
 await link.click();
 await page.waitForURL(u=>u.hash==='#campana-'+(e.id*10+1));
 assert.equal(new URL(page.url()).origin,origin);
 assert.equal(new URL(page.url()).pathname,base||'/');
 assert.equal(new URL(page.url()).search,'?qa=1','fragment preserves query');
 if(mobile)assert.equal(await page.locator('dialog[open]').count(),0);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'campana-'+(e.id*10+1),'focus moved to heading');
 await page.reload();
 await page.locator('#campana-'+(e.id*10+1)).waitFor();
 assert.equal(new URL(page.url()).hash,'#campana-'+(e.id*10+1));
}
async function detailViaCampaign(page,e,origin,base){
 const gallery=page.locator('.campaign-section').first().locator('.campaign-gallery').first();
 await ready(gallery);
 await gallery.getByRole('button',{name:'Ver '+e.product.nombre,exact:true}).click();
 await page.waitForURL(u=>u.pathname===base+'/producto/'+e.product.slug);
 await page.getByRole('heading',{name:e.product.nombre,exact:true}).waitFor();
 await page.reload();await page.getByRole('heading',{name:e.product.nombre,exact:true}).waitFor();
 assert.equal(new URL(page.url()).origin,origin);
 assert.equal(new URL(page.url()).pathname,base+'/producto/'+e.product.slug);
 assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://'+root+'/'+e.slug+'/producto/'+e.product.slug);
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],privateRequests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))privateRequests.push(r.url());});
  await attach(page);await page.clock.install();await mkdir('test-results/com06',{recursive:true});
  const a=entities[0],b=entities[1],expectedA=['Colección '+a.brand,'Ranking '+a.brand],expectedB=['Colección '+b.brand];
  let responsive=0,modalities=0;
  for(const [mode,origin,base] of modes(a)){
   await page.setViewportSize({width:1440,height:900});
   await home(page,a,origin,base);
   await page.goto(origin+(base||'/')+'?qa=1');await page.locator('.campaign-section').first().waitFor();
   await checkSections(page,a,origin,base,expectedA);
   await expectAnchor(page,origin,base,a,true);
   await page.setViewportSize({width:1440,height:900});
   await expectAnchor(page,origin,base,a,false);
   await layout(page,2);responsive+=widths.length;
   await page.setViewportSize({width:390,height:844});
   const g=page.locator('.campaign-section').first().locator('.campaign-gallery').first();
   await rotate(page,g,3,a.host);
   await detailViaCampaign(page,a,origin,base);
   await page.goto(origin+base+'/productos');await page.locator('.product-card').first().waitFor();assert.equal(await page.locator('a[href*="#campana-"]').count(),0);
   await page.goto(origin+base+'/categorias');await page.locator('.category-card').first().waitFor();assert.equal(await page.locator('a[href*="#campana-"]').count(),0);
   await page.goto(origin+base+'/ofertas');await page.getByRole('heading',{level:1}).waitFor();assert.equal(new URL(page.url()).pathname,base+'/ofertas');
   modalities++;
   console.log('QA_COM06_MODALITY_PASS '+mode);
  }
  const origin='https://'+root,base='/'+a.slug;
  await page.setViewportSize({width:1440,height:900});await home(page,b,origin,'/'+b.slug);
  await checkSections(page,b,origin,'/'+b.slug,expectedB);await layout(page,1);responsive+=widths.length;
  assert.equal(await page.getByText('Colección '+a.brand,{exact:true}).count(),0);
  await home(page,a,origin,base);const g=page.locator('.campaign-section').first().locator('.campaign-gallery').first();
  await g.scrollIntoViewIfNeeded();await ready(g);const ref=await current(g);
  await g.getByRole('button',{name:/Pausar imágenes/}).click();await page.mouse.move(1,1);await page.evaluate(()=>document.activeElement?.blur());await page.clock.runFor(6500);assert.equal(await current(g),ref,'manual pause');
  await g.getByRole('button',{name:/Reanudar imágenes/}).click();await page.mouse.move(1,1);await page.evaluate(()=>document.activeElement?.blur());await page.clock.runFor(5100);assert.notEqual(await current(g),ref,'resume');
  await g.hover();const hovered=await current(g);await page.clock.runFor(6500);assert.equal(await current(g),hovered,'hover pause');await page.mouse.move(1,1);
  await g.getByRole('button',{name:/Imagen siguiente/}).focus();const focused=await current(g);await page.clock.runFor(6500);assert.equal(await current(g),focused,'focus pause');
  await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>document.activeElement?.blur());const reduced=await current(g);await page.clock.runFor(6500);assert.equal(await current(g),reduced,'reduced motion');
  await g.getByRole('button',{name:/Imagen siguiente/}).click();await page.clock.runFor(100);await page.waitForFunction(old=>document.querySelector('.campaign-gallery img.gallery-frame')?.getAttribute('src')!==old,reduced);assert.notEqual(await current(g),reduced,'manual with reduced motion');
  single=true;await home(page,a,origin,base);await ready(g);assert.equal(await g.locator('app-storefront-gallery-controls button').count(),0);const fixed=await current(g);await page.clock.runFor(11000);assert.equal(await current(g),fixed,'single fixed');
  single=false;corrupt=true;await home(page,a,origin,base);await page.waitForFunction(()=>document.querySelector('.campaign-gallery img.gallery-frame')?.getAttribute('src')?.endsWith('/vertical.svg'));assert.equal(await g.locator('app-storefront-gallery-controls button').count(),0);corrupt=false;
  await page.emulateMedia({reducedMotion:'no-preference'});
  reorderedA=true;await home(page,a,origin,base);await checkSections(page,a,origin,base,[...expectedA].reverse());
  pausedA=true;await page.reload();await checkSections(page,a,origin,base,['Ranking '+a.brand]);
  assert.equal(await page.locator('a[href*="#campana-'+(a.id*10+1)+'"]').count(),0);
  await home(page,b,origin,'/'+b.slug);await checkSections(page,b,origin,'/'+b.slug,expectedB);
  await page.goto(origin+'/'+a.slug+'/ofertas');await page.getByRole('heading',{level:1}).waitFor();assert.equal(new URL(page.url()).pathname,base+'/ofertas');
  assert.deepEqual(errors,[]);assert.deepEqual(privateRequests,[]);
  for(const path of ['/admin','/dashboard','/api/usuarios','/tienda','/configuracion']) {
   const x=await dispatch({headers:{host:root},method:'GET',path,query:{}},{customHosts,fetchImpl:backend});assert.equal(x.status,404);
  }
  await page.setViewportSize({width:320,height:900});await home(page,a,origin,base);
  await page.screenshot({path:'test-results/com06/portada-a-320.png',fullPage:true});
  console.log('QA_COM06_DIRECTED=PASS MODALITIES='+modalities+' WIDTHS='+responsive+' NAV_ORDER=PASS HIDE=PASS GALLERY=PASS DEEP_LINK=PASS ISOLATION=PASS SEO=PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
