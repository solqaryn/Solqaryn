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
let empty=false, missingImage=false, missingCategory=false, broken=false;
for(const e of entities){
  e.categories=Object.keys(shapes).map((shape,i)=>({id:e.id+100+i,slug:'categoria-'+e.id+'-'+shape,nombre:'Categoría '+e.brand+' '+shape,totalProductos:1,imagenes:['https://'+e.host+'/media/'+shape+'.svg','https://'+e.host+'/media/'+Object.keys(shapes)[(i+1)%3]+'.svg']}));e.category=e.categories[0];
  const foto='https://'+e.host+'/media/square.svg';
  e.foto=foto;
  e.product={id:e.id,slug:'bolso-'+e.id,nombre:'Producto '+e.brand+' de prueba con nombre comercial extenso',descripcion:'Descripción de producto',categoriaId:e.category.id,categoriaNombre:e.category.nombre,precio:e.price,cantidadDisponible:5,estaAgotado:false,activo:true,esDestacado:true,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,cantidadDisponible:5,estaAgotado:false,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}]}]};
}
function product(e){const url='https://'+e.host+'/media/'+(broken?'broken':activeShape)+'.svg';return {...e.product,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}],modelos:e.product.modelos.map(m=>({...m,imagenPrincipalUrl:missingImage?null:url,imagenes:missingImage?[]:[{url,orden:0}]}))};}
function categories(e){return e.categories.map(c=>({...c,imagenes:missingCategory?[]:broken?['https://'+e.host+'/media/broken.svg']:c.imagenes}));}
function portada(e){return {identidad:{nombreComercial:e.brand,logoUrl:'https://'+e.host+'/media/logo.svg',eslogan:'',moneda:'HNL',copyright:'',whatsApp:''},tema:{colorSecundario:e.secondary},categorias:categories(e),destacados:empty?[]:[product(e)]};}
async function backend(url,opts){
  const path=url.pathname;
  if(path==='/tiendas-publicadas/resolver'){const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.key,portada:portada(e)}):json(null,404);}
  const e=byAddress(opts.headers['x-solqaryn-public-address']);if(!e||opts.headers['x-storefront-scope']!==e.key)return json(null,404);
  if(path==='/tienda/bootstrap')return json(portada(e));
  if(path==='/tienda/productos')return json({items:[e.product],totalCount:1,page:1,pageSize:48,totalPages:1});
  if(path==='/tienda/productos/destacados')return json(portada(e).destacados);
  if(path==='/tienda/productos/contexto')return json([]);
  if(path==='/tienda/productos/'+e.product.slug)return json(e.product);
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
async function geometry(frame,expected,withImage=true){
 await frame.waitFor();const r=await frame.evaluate(el=>{const s=getComputedStyle(el),b=el.getBoundingClientRect(),img=el.querySelector('img'),im=img?.getBoundingClientRect(),i=img?getComputedStyle(img):null;return {w:b.width,h:b.height,r:s.borderTopLeftRadius,radii:[s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius],bg:s.backgroundColor,overflow:s.overflow,d:im?{w:im.width,h:im.height,x:im.x-b.x,y:im.y-b.y,nw:img.naturalWidth,nh:img.naturalHeight,fit:i.objectFit,position:i.objectPosition}:null};});
 const hex=expected.match(/\w\w/g).map(x=>parseInt(x,16));assert.equal(r.bg,`rgb(${hex.join(', ')})`);assert.ok(Math.abs(r.w-r.h)<=1,`circle ${r.w}x${r.h}`);assert.equal(r.r,'50%');assert.ok(r.radii.every(x=>x==='50%'));assert.equal(r.overflow,'hidden');
 if(withImage){const d=r.d;assert.ok(d&&d.nw&&d.nh);assert.equal(d.fit,'contain');assert.equal(d.position,'50% 50%');assert.ok(Math.abs(d.w-d.h)<=1);assert.ok(Math.abs(d.x-(r.w-d.w)/2)<1.1);assert.ok(Math.abs(d.y-(r.h-d.h)/2)<1.1);assert.ok(Math.hypot(d.w/2,d.h/2)<=r.w/2-0.2,`corners cut: ${JSON.stringify(r)}`);}
 return r;
}
async function decode(frame){await frame.locator('img').evaluate(async img=>{await img.decode()});}
async function corners(page,frame,expected,shape){
 await decode(frame);const g=await geometry(frame,expected),d=g.d;const scale=Math.min(d.w/d.nw,d.h/d.nh);const w=d.nw*scale,h=d.nh*scale;assert.equal(d.nw,shapes[shape][0]);assert.equal(d.nh,shapes[shape][1]);
 const image=await frame.screenshot();const samples=await page.evaluate(async ({base,w,h})=>{const i=new Image();i.src='data:image/png;base64,'+base;await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(i,0,0);const points=[[.15,.15],[.85,.15],[.15,.85],[.85,.85]];return points.map(([x,y])=>{const left=(c.width-w)/2,top=(c.height-h)/2;const px0=Math.max(0,Math.floor(left+w*(x-.10))),px1=Math.min(c.width-1,Math.ceil(left+w*(x+.10))),py0=Math.max(0,Math.floor(top+h*(y-.10))),py1=Math.min(c.height-1,Math.ceil(top+h*(y+.10)));const result=[];for(let ix=px0;ix<=px1;ix++)for(let iy=py0;iy<=py1;iy++)result.push(Array.from(ctx.getImageData(ix,iy,1,1).data).slice(0,3));return result;})},{base:image.toString('base64'),w,h});
 const colors=[[255,0,0],[0,255,0],[0,0,255],[255,0,255]];samples.forEach((sample,i)=>assert.ok(sample.some(pixel=>pixel.every((v,ch)=>Math.abs(v-colors[i][ch])<=18)),`corner ${i} not visible ${shape} ${sample}`));
}
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});const errors=[],privateRequests=[];page.on('pageerror',x=>errors.push(x.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))privateRequests.push(r.url());});await attach(page);await mkdir('test-results/brand-circle-p2',{recursive:true});
 for(const e of entities)for(const [mode,origin,base] of modes(e)){
  for(const shape of Object.keys(shapes)){
   activeShape=shape;await home(page,e,origin,base);const feature=page.locator('.hero-visual'),cards=page.locator('#categorias .category-art');assert.equal(await cards.count(),3);await decode(feature);for(const c of await cards.all())await decode(c);
   for(const width of widths){await page.setViewportSize({width,height:900});await geometry(feature,e.secondary);for(const c of await cards.all())await geometry(c,e.secondary);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);}
   for(const width of [320,1280]){await page.setViewportSize({width,height:900});await corners(page,feature,e.secondary,shape);for(let i=0;i<3;i++)await corners(page,cards.nth(i),e.secondary,Object.keys(shapes)[i]);}
   if(shape==='square'){await page.reload();await feature.waitFor();await decode(feature);await geometry(feature,e.secondary);assert.equal(new URL(page.url()).pathname,base||'/');}
   if(mode==='slug'&&shape==='square'){await page.setViewportSize({width:390,height:844});await page.screenshot({path:`test-results/brand-circle-p2/${e.slug}-portada.png`,fullPage:true});}
  }
  await page.setViewportSize({width:390,height:844});await page.goto(origin+base+'/categorias');const list=page.locator('.category-circle');await list.first().waitFor();assert.equal(await list.count(),3);for(let i=0;i<3;i++)await corners(page,list.nth(i),e.secondary,Object.keys(shapes)[i]);
  for(const width of widths){await page.setViewportSize({width,height:900});for(const c of await list.all())await geometry(c,e.secondary);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  for(const [i,shape] of Object.keys(shapes).entries()){await page.goto(origin+base+'/categoria/'+e.categories[i].slug);const detail=page.locator('.category-circle');await decode(detail);for(const width of [320,390,1280,2560]){await page.setViewportSize({width,height:900});await corners(page,detail,e.secondary,shape);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}const next=Object.keys(shapes)[(i+1)%3];await page.getByRole('button',{name:'Ver fotografía 2',exact:true}).click();await page.waitForFunction(expected=>{const img=document.querySelector('.category-circle img');return img?.getAttribute('src')?.endsWith('/'+expected+'.svg')&&img.complete&&img.naturalWidth>0;},next);await corners(page,detail,e.secondary,next);}
  console.log('BRAND_CIRCLE_P2_PASS',e.slug,mode,16,3);
 }
 await page.setViewportSize({width:320,height:844});missingImage=true;missingCategory=true;await home(page,entities[0],'https://'+root,'/empresaa');await page.getByRole('img',{name:/Imagen no disponible/}).waitFor();await geometry(page.locator('.hero-visual'),entities[0].secondary,false);for(const c of await page.locator('.category-art').all())await geometry(c,entities[0].secondary,false);
 missingImage=false;missingCategory=false;broken=true;await home(page,entities[0],'https://'+root,'/empresaa');await page.getByRole('img',{name:/Imagen no disponible/}).waitFor();await page.locator('.category-art app-store-art').first().waitFor();await geometry(page.locator('.hero-visual'),entities[0].secondary,false);broken=false;
 empty=true;await home(page,entities[1],'https://'+root,'/empresab');assert.equal(await page.locator('.hero').count(),0);assert.equal(await page.locator('main > section').first().getAttribute('id'),'categorias');await geometry(page.locator('.category-art').first(),entities[1].secondary);
 assert.deepEqual(errors,[]);assert.deepEqual(privateRequests,[]);console.log('BRAND_CIRCLE_P2_BROWSER_PASS');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
