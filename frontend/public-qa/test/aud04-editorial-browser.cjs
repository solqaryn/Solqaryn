'use strict';
const assert=require('node:assert/strict');
const {readFile,stat}=require('node:fs/promises');
const {resolve,extname}=require('node:path');
const {chromium}=require('playwright');
const {dispatch}=require('../../server/public-edge');
const {dispatchJourneyApi}=require('../../server/public-journey-api');
const {classifyJourney}=require('../../server/public-journey');
const {dispatchLegacy}=require('../../server/public-legacy');
const http=require('node:http');
const dist=resolve(__dirname,'../../dist/solqaryn-public-qa/browser');
const root='solqarynqa.cloud',customHosts=['empresa-a.test','empresa-b.test'];
const entities=[{slug:'empresaa',host:customHosts[0],brand:'Empresa A',id:11,cat:1,letter:'A'},{slug:'empresab',host:customHosts[1],brand:'Empresa B',id:22,cat:2,letter:'B'}];
for(const e of entities){
 e.price=e.letter==='A'?1234.5:987.65; e.stock=e.letter==='A'?5:8;
 e.category={id:e.cat,slug:'bolsos-'+e.cat,nombre:'Categoría '+e.letter,totalProductos:1,imagenes:[]};
 e.product={id:e.id,slug:'bolso-negro',nombre:'Bolso edición Ñandú '+e.letter,descripcion:'Producto '+e.letter,categoriaId:e.cat,categoriaNombre:e.category.nombre,precio:e.price,cantidadDisponible:e.stock,estaAgotado:false,activo:true,esDestacado:true,imagenes:[],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,cantidadDisponible:e.stock,estaAgotado:false,imagenes:[]}]};
 e.portada={identidad:{nombreComercial:e.brand,eslogan:'',moneda:e.letter==='A'?'HNL':'USD',simboloMoneda:e.letter==='A'?'L':'$',decimalesMoneda:2,locale:e.letter==='A'?'es-HN':'en-US',copyright:'',whatsApp:'50499999999'},tema:{},categorias:[e.category],destacados:[e.product]};
 e.token=e.letter.toLowerCase().repeat(43); e.ambito=e.letter.toLowerCase().repeat(64);
}
let reassigned=false, checkoutFailure=0;
const entradas=[];const admin='https://solqarynqa-nu.vercel.app';const code='d'.repeat(64);
const byAddress=key=>reassigned&&key==='empresaa'?{...entities[1],slug:'empresaa'}:entities.find(e=>e.slug===key||e.host===key);
const json=(data,status=200)=>new Response(JSON.stringify({success:status<400,data,message:status<400?'':'No autorizado'}),{status,headers:{'content-type':'application/json'}});
const authEvents=[],requests=[],orders=new Map(),addresses=new Map();
async function backend(url,opts){
 const path=url.pathname;
 if(path==='/tiendas-publicadas/resolver'){
   const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));
   return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.ambito,portada:e.portada}):json(null,404);
 }
 const e=byAddress(opts.headers['x-solqaryn-public-address']);
 assert.ok(e,'No tenant from transport'); if(opts.headers['x-storefront-scope']!==e.ambito)return json(null,404);requests.push({slug:e.slug,path,method:opts.method});
 const payload=opts.body?JSON.parse(opts.body):{};
 if(path==='/tienda/bootstrap')return json(e.portada);
 if(path==='/tienda/productos')return json({items:[e.product],totalCount:1,page:1,pageSize:48,totalPages:1});
 if(path==='/tienda/productos/destacados')return json([e.product]);
 if(path==='/tienda/productos/contexto')return json(payload.productoIds?.includes(e.id)?[e.product]:[]);
 if(path==='/tienda/productos/bolso-negro')return json(e.product);
 if(path.startsWith('/tienda/productos/'))return json(null,404);
 if(path==='/tienda/categorias')return json([e.category]);
 if(path==='/tienda/categorias/'+e.category.slug)return json(e.category);
 if(path.startsWith('/tienda/categorias/'))return json(null,404);
 if(path==='/tienda/checkout/validar'){
   if(checkoutFailure===403)return new Response(JSON.stringify({success:false,message:'No se pudo verificar la empresa de la tienda.'}),{status:403,headers:{'content-type':'application/json'}});
   if(checkoutFailure===503)return new Response('diagnóstico interno',{status:503});
   if(!Array.isArray(payload.items)||payload.items.some(i=>i.productoId!==e.id))return json(null,400);
   const lineas=payload.items.map(i=>({productoId:e.id,productoVarianteId:e.id*10,modeloId:1,nombre:e.product.nombre,modelo:'Negro',unidades:i.unidades,stockDisponible:e.stock,precioUnitario:e.price,total:e.price*i.unidades}));
   const subtotal=lineas.reduce((a,i)=>a+i.total,0);
   return json({validacionId:'1'.repeat(32),expiraUtc:new Date(Date.now()+600000).toISOString(),subtotal,total:subtotal+20,costoEnvio:20,tarifaEnvio:'Prueba',lineas});
 }
 if(path==='/tienda/cuenta/acceso'){
   if(payload.correo==='editorial-qa')return new Response(JSON.stringify({success:false,message:'No se pudo verificar la empresa de la tienda.'}),{status:403,headers:{'content-type':'application/json'}});
   if(payload.correo==='transporte-qa')return new Response('diagnóstico interno',{status:503});
   if(payload.correo==='personal-qa')return json({tipo:'personal',codigo:code});
   if(payload.correo==='ambiguo-qa')return json(null,401);
   authEvents.push(e.slug);return json({tipo:'cliente',sesion:{token:e.token,expiraUtc:new Date(Date.now()+3600000).toISOString(),perfil:{id:e.id,nombre:'Cliente '+e.letter,correo:'cliente@example.test'}}});
 }
 if(path==='/tienda/cuenta/logout')return json({});
 if(path.startsWith('/tienda/cuenta')){
   const key=opts.headers['x-storefront-order-key'];
   if(path==='/tienda/cuenta/pedidos/checkout'&&opts.method==='POST'){
     assert.ok(key);assert.ok(payload.checkout.items.every(i=>i.productoId===e.id));
     const created={id:43,estado:'Borrador',total:payload.subtotalEsperado+payload.envioEsperado,subtotal:payload.subtotalEsperado,costoEnvio:payload.envioEsperado,moneda:'HNL',tarifaEnvio:'Prueba',fechaUtc:new Date().toISOString(),lineas:payload.checkout.items.map(i=>({productoId:e.id,nombre:e.product.nombre,cantidad:i.unidades,precioUnitario:e.price,total:e.price*i.unidades}))};
     orders.set(e.slug+':'+key,created);return json(created);
   }
   if(path==='/tienda/cuenta/pedidos/checkout/43')return orders.has(e.slug+':'+key)?json(orders.get(e.slug+':'+key)):json(null,404);
   if(opts.headers['x-storefront-session']!==e.token)return json(null,401);
   if(path==='/tienda/cuenta')return json({id:e.id,nombre:'Cliente '+e.letter,correo:'cliente@example.test'});
   if(path==='/tienda/cuenta/direcciones')return json(addresses.get(e.slug)||[]);
   if(path==='/tienda/cuenta/direcciones/5'&&opts.method==='DELETE'){const rows=addresses.get(e.slug)||[];if(!rows.some(d=>d.id===5))return json(null,404);addresses.set(e.slug,rows.filter(d=>d.id!==5));return json({});}
   if(path==='/tienda/cuenta/favoritos'||path==='/tienda/cuenta/notificaciones')return json([]);
   const order={id:42,estado:'Borrador',total:120,subtotal:100,costoEnvio:20,moneda:'HNL',tarifaEnvio:'Prueba',fechaUtc:new Date().toISOString(),lineas:[{productoId:e.id,nombre:e.product.nombre,cantidad:1,precioUnitario:100,total:100}]};
   if(path==='/tienda/cuenta/pedidos')return json([order]);
   if(path==='/tienda/cuenta/pedidos/42'||path==='/tienda/cuenta/pedidos/checkout/42')return json(order);
   return json(null,404);
 }
 throw Error('Unexpected upstream '+path);
}
async function attachFixture(page){
 await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===admin && url.pathname==='/entrada-empresa'){entradas.push({origin:req.headers().origin,method:req.method(),body:req.postData(),url:req.url()});return route.fulfill({status:200,contentType:'text/html',body:'<h1>Entrada administrativa de prueba</h1>'});}
    if(url.protocol!=='https:'||!(url.hostname===root||url.hostname.endsWith('.'+root)||customHosts.includes(url.hostname)||url.hostname==='unknown.test'))return route.abort();
    const headers={...req.headers(),host:url.hostname}; const q=Object.fromEntries(url.searchParams);
    const input={headers,method:req.method(),path:url.pathname,query:q};
    if(url.pathname==='/servicio-publicacion-direccion'){
      const result=await dispatch(input,{customHosts,fetchImpl:backend});return route.fulfill({status:result.status,contentType:'application/json',body:result.status===200?JSON.stringify(result):''});
    }
    if(url.pathname.startsWith('/servicio-publico/')){
      const result=await dispatchJourneyApi({...input,query:{...q,operacion:url.pathname.slice('/servicio-publico/'.length)},body:req.postDataJSON()},{customHosts,fetchImpl:backend});
      return route.fulfill({status:result.status,contentType:'application/json',body:result.body!==null?JSON.stringify(result.body):''});
    }
    if(url.pathname.startsWith('/api/'))return route.fulfill({status:404});
    const f=resolve(dist,'.'+url.pathname);
    if(!f.startsWith(dist+'/')&&f!==dist)return route.fulfill({status:404});
    if(await stat(f).then(s=>s.isFile(),()=>false)){const types={'.js':'application/javascript','.css':'text/css','.html':'text/html'};return route.fulfill({status:200,contentType:types[extname(f)]||'application/octet-stream',body:await readFile(f)});}
    const match=classifyJourney({host:url.hostname,pathname:url.pathname},{customHosts});
    if(match?.legacy){
      const result=await dispatchLegacy({method:req.method(),headers,query:{ruta:url.pathname}},{customHosts,fetchImpl:backend});
      return route.fulfill({status:result.status,body:JSON.stringify(result),contentType:'application/json'});
    }
    const result=await dispatch(input,{customHosts,fetchImpl:backend});
    return route.fulfill({status:result.status,contentType:'text/html',headers:{'referrer-policy':'strict-origin'},body:await readFile(resolve(dist,'index.html'))});
 });
}
async function verifyPage(page,origin,base,suffix,e,selector){
 const path=base+suffix||'/',link=origin+path;
 await page.goto(link); await page.locator(selector).waitFor({timeout:12000});
 assert.equal(new URL(page.url()).pathname,path);assert.equal(await page.title(),e.brand);assert.equal(await page.locator('app-storefront-header').count(),1);
 assert.doesNotMatch(await page.locator('body').innerText(),/\btiendas?\b/i);
 for(const aria of await page.locator('[aria-label]').evaluateAll(els=>els.map(x=>x.getAttribute('aria-label'))))assert.doesNotMatch(aria||'',/\btiendas?\b/i);
 for(const href of await page.locator('a[href]').evaluateAll(els=>els.map(x=>x.getAttribute('href')))){
    if(!href||!href.startsWith('/')||href.startsWith('//'))continue;
    assert.ok(!href.split(/[/?#]/).includes('tienda'),href);
    if(base)assert.ok(href===base||href.startsWith(base+'/')||href.startsWith(base+'#'),href);
 }
 await page.reload();await page.locator(selector).waitFor({timeout:12000});
 assert.equal(new URL(page.url()).pathname,path);assert.equal(await page.title(),e.brand);
}
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 let checks=0;
 const out=process.env.RUNNER_TEMP+'/aud04-public';
 await require('node:fs/promises').mkdir(out,{recursive:true});
 for(const e of entities)for(const [mode,origin,base] of [['slug','https://'+root,'/'+e.slug],['subdominio','https://'+e.slug+'.'+root,''],['dominio','https://'+e.host,'']])for(const width of [320,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await attachFixture(page);
  const label=e.letter+'-'+mode+'-'+width;
  const auditar=async()=>{const body=await page.locator('body').innerText();const aria=await page.locator('[aria-label]').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')).join(' '));assert.doesNotMatch(body+' '+aria,/\btiendas?\b|\bcheckout\b|empresa de la empresa|Http failure response|\uFFFD|Ã[\u0080-\u00bf]/iu);};
  await verifyPage(page,origin,base,'/producto/bolso-negro',e,'app-storefront-producto');
  await page.getByRole('heading',{name:e.product.nombre,exact:true}).waitFor();
  const price=await page.locator('.price-block strong').first().innerText();
  const identity=e.portada.identidad;
  assert.equal(price,identity.simboloMoneda+' '+new Intl.NumberFormat(identity.locale,{minimumFractionDigits:2,maximumFractionDigits:2}).format(e.price)+' '+identity.moneda);
  await page.getByRole('button',{name:'Agregar al carrito',exact:true}).first().click();
  await page.goto(origin+base+'/cuenta');
  const form=page.locator('form.auth-form');
  await form.locator('input[formcontrolname=correo]').fill('editorial-qa');
  await form.locator('input[formcontrolname=clave]').fill('ClaveSintetica123!');
  await form.locator('button[type=submit]').click();
  await page.getByText('No se pudo verificar la empresa solicitada.',{exact:true}).waitFor();await auditar();
  await page.screenshot({path:out+'/'+label+'-cuenta.png',fullPage:true});
  await form.locator('input[formcontrolname=correo]').fill('transporte-qa');
  await form.locator('button[type=submit]').click();
  await page.getByText('No pudimos completar la acción.',{exact:true}).waitFor();await auditar();
  checkoutFailure=403;await page.goto(origin+base+'/checkout');
  await page.getByText('No se pudo verificar la empresa solicitada.',{exact:true}).waitFor({timeout:15000});await auditar();
  await page.screenshot({path:out+'/'+label+'-compra.png',fullPage:true});
  checkoutFailure=503;await page.reload();
  await page.getByText('No pudimos validar precios y existencias para continuar. Tu carrito permanece guardado.',{exact:true}).waitFor({timeout:15000});
  checkoutFailure=0;
  assert.equal(new URL(page.url()).pathname,base+'/checkout');
  await auditar();
  assert.deepEqual(errors,[]);
  await page.close();checks++;
  console.log('AUD04_PUBLIC_CASE_PASS',label,price);
 }
 assert.equal(checks,12);assert.equal(authEvents.length,0);assert.equal(orders.size,0);assert.equal(addresses.size,0);
 console.log('AUD04_PUBLIC=PASS; CASES=12; LOCAL_POSTS_ONLY; NO_ORDERS_OR_ACCOUNTS');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
