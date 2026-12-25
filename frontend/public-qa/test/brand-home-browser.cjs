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
  { slug:'empresaa', host:'empresa-a.test', brand:'Empresa A', id:11, price:100, image:'a', key:'a'.repeat(64) },
  { slug:'empresab', host:'empresa-b.test', brand:'Empresa B', id:22, price:230, image:'b', key:'b'.repeat(64) }
];
const customHosts=entities.map(e=>e.host);
const byAddress=key=>entities.find(e=>e.slug===key||e.host===key);
const pngs={a:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAPAAAAEYCAIAAADtV+yeAAADXUlEQVR42u3dwW2jUBiF0WC5K7fkFrxyC27JjdABG9YpIDaJ4ge8/3LOdiSLgU83D0uTGcZp/oIUJ7cAQYOgQdAgaAQNggZBg6BB0AgaBA2CBkGDoBE0CBoEDYIGQSNoEDQIGgQNgkbQIGgQNAgaBI2gQdCwqbNbsJ7L9fbuj56Pu/uzhsFv8N+yY2ULOrNjZQs6NmVZeynMrLn5pwma/fvTtCNHSMqOHxY6tmZTbaF7rPnlyvpeT9DFav5jhW0/DUG3r/kf8a30sYLmo+w+bG7tz/dSyKa1/foJ3hEFvZFW22mDBb3/PLetcPnTjLSgK9WsaUEnnDScPQS9/zyv3dzC5xtpQRerWdOCBkF3PM9GWtC1XwS9IAp6h3l2nYI2z0Za0GbPSAs6eCaNtKCPMnhGWtAlB9JICxpBO2+4ckE7bzh1CBoEvflP7d5G8d31OHUIGkGDoH1L4G8h6K4PrK5K0CBoEHSro2fPP9l9eSdoBA2CBkGDoI/6Rui9UNAIGgQNggZBg6ARdLK639ktX+eRv7mz0AgaBA2CBkFzYMM4zVWu1T/H2FGVb35qBC1lWYcELWVZ55yh1ey55AStZk3nBK1mTQceOSAhaPNspC00dBm0eTbSFhoEjaBB0CBoEDQIGkGDoEHQIGgEDYIGQYOgQdAIGgQNggZBg6ARNAgaBA2CBkEjaBA0CBoEDT+dK150lf8zL0C5325soXHkAEGDM3TIwQ4LDYJG0G4BggZBg6BB0AgaBA2CBkGDoBE0CBoEDYIGQSNoEDQIGgQNgkbQIGgQNAgaBI2gQdAgaBA0CBpBg6BB0CBoEDSCBkGDoEHQCBoEDYIGQYOgETQIGgQNggZBI2gQNAgaBA2CRtAgaBA0CBoEjaBB0CBoEDQIGkGDoEHQIGgQNIIGQYOgQdAgaAQNggZBg6ARNAgaBA2CBkEjaBA0CBoEDYJG0CBoEDQIGgSNoEHQIGhIDfr5uHsqhfT2vCw0FtpI0+uTstBYaCNNr8/o5H6R9HRO7hpJz2UYp7n/O3i53mQk5ZygZS3lwKCh9hkaBI2gQdAgaBA0CBpBg6BB0CBoEDSCBkGDoEHQIGgEDYIGQYOgQdAIGgQNggZBg6ARNAgaBA2CBkEjaBA0CBoEjaDdApJ8AwEf8BNUDKcZAAAAAElFTkSuQmCC','base64'),b:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAASwAAADICAIAAADdvUsCAAAC1UlEQVR42u3dwW3qUBCG0diiOgqgByqiBwqgIZY0wDIVhFiK4zv3n3PWT8I482l8Q8Rb3q/nFzDO6haACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhMD+Tm7BXG6X85Z/dr0/3KtZLL78N6M6TYqQcuEJUoSUy0+KImR8e2oUIYXyk2IRPqJQYK0rsQnpPvRWoggVuE8kB7wEImyU3x+rGPKiiDChwN0zGH4BiHCOAg8Y/VIXgwgLFXjwxPszVBEqsMSgF7+8DnxO2H3Et7y6TxFtwtgCS22Yua7WJiRwpn+9HvtQhArUoQhp8FynQxHmq3+ycvYTYfIanGW+P1+nZShCBepQhPR4xvNcKsKcNTjvNH+4cstQhCBC0tegZShCECHt16BlKMLY2fVeEOERa9AdQIQgQs+i3hEiBBF2PA6lLo2f3pdjoQhBhIAIQYQOhO4GIqwh+1f5PqgQIaRJ+/JfD0UeN0QoP6TYL0L5SdGZUIGYga4RKpCASVjdd3QoQmht1gitQWKmwiYEEVqD9J4NmxBECCIERAgiBEQIIgRECCIERAgiBEQIIgRECCIERAgiBEQIIgT+0Sn+HfqvvAJkf6uQTQgiBBECzoSOE9iEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEgAhBhIAIQYSACEGEIEK3AEQIIgRECCIERLjZ9f7wkyNmNmxCEKFlSO+psAlBhJYhvedhdd9RoAh1SOsZWN6vZ8ZP4nY5G0f5iVCKyK99hOBMCIgQRAiIEEQIiBBECIgQRAiIEEQIiBBECIgQRAiIEEQIiBBECIgQRAiIEEQIiBBECCIEhvoGnY7+VhxKVloAAAAASUVORK5CYII=','base64')};
const json=(data,status=200)=>new Response(JSON.stringify({success:status<400,data}),{status,headers:{'content-type':'application/json'}});
let empty=false, missingImage=false;
for(const e of entities){
  e.category={id:e.id+100,slug:'categoria-'+e.id,nombre:'Categoría '+e.brand,totalProductos:1,imagenes:[]};
  const foto='https://'+e.host+'/media/'+e.image+'.png';
  e.foto=foto;
  e.product={id:e.id,slug:'bolso-'+e.id,nombre:'Producto '+e.brand+' de prueba con nombre comercial extenso',descripcion:'Descripción de producto',categoriaId:e.category.id,categoriaNombre:e.category.nombre,precio:e.price,cantidadDisponible:5,estaAgotado:false,activo:true,esDestacado:true,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,cantidadDisponible:5,estaAgotado:false,imagenPrincipalUrl:foto,imagenes:[{url:foto,orden:0}]}]};
}
function portada(e){const p=missingImage?{...e.product,imagenPrincipalUrl:null,imagenes:[],modelos:e.product.modelos.map(m=>({...m,imagenPrincipalUrl:null,imagenes:[]}))}:e.product;return {identidad:{nombreComercial:e.brand,logoUrl:'https://'+e.host+'/media/logo.png',eslogan:'',moneda:'HNL',copyright:'',whatsApp:''},tema:{},categorias:[e.category],destacados:empty?[]:[p,{...p,id:99,slug:'segundo-99',nombre:'Segundo destacado no visible'}]};}
async function backend(url,opts){
  const path=url.pathname;
  if(path==='/tiendas-publicadas/resolver'){const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.key,portada:portada(e)}):json(null,404);}
  const e=byAddress(opts.headers['x-solqaryn-public-address']);if(!e||opts.headers['x-storefront-scope']!==e.key)return json(null,404);
  if(path==='/tienda/bootstrap')return json(portada(e));
  if(path==='/tienda/productos')return json({items:[e.product],totalCount:1,page:1,pageSize:48,totalPages:1});
  if(path==='/tienda/productos/destacados')return json(portada(e).destacados);
  if(path==='/tienda/productos/contexto')return json([]);
  if(path==='/tienda/productos/'+e.product.slug)return json(e.product);
  if(path==='/tienda/categorias')return json([e.category]);
  if(path==='/tienda/categorias/'+e.category.slug)return json(e.category);
  return json(null,404);
}
async function attach(page){
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.protocol!=='https:'||!(url.hostname===root||url.hostname.endsWith('.'+root)||customHosts.includes(url.hostname)))return route.abort();
  if(url.pathname.startsWith('/media/'))return route.fulfill({status:200,contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:pngs[url.hostname===entities[0].host?'a':'b']});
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
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[],privateRequests=[]; page.on('pageerror',x=>errors.push(x.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))privateRequests.push(r.url());}); await attach(page);
 for(const e of entities)for(const [mode,origin,base] of modes(e)){
  await home(page,e,origin,base);
  const hero=page.locator('.hero');await hero.getByRole('heading',{name:e.product.nombre,exact:true}).waitFor();
  assert.equal(await hero.count(),1);assert.equal(await page.locator('main h1').count(),1);
  assert.equal(await hero.locator('img').getAttribute('src'),e.foto);
  await hero.locator('img').evaluate(async img=>{await img.decode();}); // naturalWidth asserted independently
  assert.ok(await hero.locator('img').evaluate(img=>img.naturalWidth>0),'real image rendered');
  assert.equal(await hero.locator('.hero-price').innerText(),new Intl.NumberFormat('es-HN',{style:'currency',currency:'HNL'}).format(e.price));
  assert.equal(await page.getByText('Segundo destacado no visible',{exact:true}).count(),0);
  assert.equal(await page.locator('.hero-placeholder,.hero-checkout,.benefits,.purchase-path,.featured-grid,.container.contact').count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/Todo lo que buscas|\btiendas?\b/i);
  await page.locator('app-storefront-header .brand img').waitFor();
  await page.waitForFunction(()=>document.querySelector('.brand-frame img')?.getAttribute('src')?.startsWith('data:image/png;base64,') && document.querySelector('.brand-frame.brand-rendered'));
  assert.equal(await page.locator('.brand-frame').evaluate(el=>getComputedStyle(el).borderRadius),'50%');
  assert.ok(await page.locator('app-storefront-header .brand img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
  await page.getByRole('searchbox').waitFor(); await page.getByRole('button',{name:/Abrir carrito/}).first().waitFor();
  for(const width of widths){
    await page.setViewportSize({width,height:900});
    const box=await hero.boundingBox();assert.ok(box.height<420,'compact '+width);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
    for(const l of [hero.locator('h1'),hero.locator('.hero-price'),hero.getByRole('button',{name:'Ver producto'}),hero.locator('img')]){
      const b=await l.boundingBox();assert.ok(b.x>=box.x-1&&b.x+b.width<=box.x+box.width+1&&b.y+b.height<=box.y+box.height+1,'fit '+width);
    }
    assert.ok((await hero.getByRole('button',{name:'Ver producto'}).boundingBox()).height>=44);
  }
  if(mode==='slug'){await mkdir('test-results/brand-home-p1',{recursive:true});for(const width of [390,1280]){await page.setViewportSize({width,height:844});await page.screenshot({path:'test-results/brand-home-p1/'+e.slug+'-'+width+'.png',fullPage:true});}}
  await page.setViewportSize({width:390,height:844});await hero.getByRole('button',{name:'Ver producto'}).click();
  await page.waitForURL(origin+base+'/producto/'+e.product.slug);await page.getByRole('heading',{name:e.product.nombre,exact:true}).waitFor();
  await home(page,e,origin,base);const search=page.getByRole('searchbox');await search.fill('Producto');await search.press('Enter');await page.waitForURL(url=>url.origin===origin&&url.pathname===base+'/productos'&&url.searchParams.get('q')==='Producto');
  await home(page,e,origin,base);await page.getByRole('button',{name:/Abrir carrito/}).first().click();await page.waitForURL(origin+base+'/carrito');
  console.log('BRAND_HOME_REAL_FEATURED_PASS',e.slug,mode,widths.length);
 }
 empty=true;
 for(const e of entities)for(const [mode,origin,base] of modes(e)){
  await home(page,e,origin,base);assert.equal(await page.locator('.hero,.hero-placeholder,.featured-grid').count(),0);
  assert.equal(await page.locator('main > section').first().getAttribute('id'),'categorias');
  await page.getByRole('status').filter({hasText:'Aún no hay productos marcados como destacados'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Ver producto',exact:true}).count(),0);
  console.log('BRAND_HOME_NO_FEATURED_PASS',e.slug,mode);
 }
 empty=false;missingImage=true;await home(page,entities[0],'https://'+root,'/empresaa');
 await page.getByRole('img',{name:/Imagen no disponible: Producto Empresa A/}).waitFor();assert.equal(await page.locator('.hero app-store-art').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(privateRequests,[]);
 console.log('BRAND_HOME_P1_BROWSER_PASS');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
