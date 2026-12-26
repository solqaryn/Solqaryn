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
 e.price=e.letter==='A'?100:230; e.stock=e.letter==='A'?5:8;
 e.category={id:e.cat,slug:'bolsos-'+e.cat,nombre:'Categoría '+e.letter,totalProductos:1,imagenes:[]};
 e.product={id:e.id,slug:'bolso-negro',nombre:'Bolso '+e.letter,descripcion:'Producto '+e.letter,categoriaId:e.cat,categoriaNombre:e.category.nombre,precio:e.price,cantidadDisponible:e.stock,estaAgotado:false,activo:true,esDestacado:true,imagenes:[],modelos:[{productoVarianteId:e.id*10,modeloId:1,modeloNombre:'Negro',precio:e.price,cantidadDisponible:e.stock,estaAgotado:false,imagenes:[]}]};
 e.portada={identidad:{nombreComercial:e.brand,eslogan:'',moneda:'HNL',copyright:'',whatsApp:'50499999999'},tema:{},categorias:[e.category],destacados:[e.product]};
 e.token=e.letter.toLowerCase().repeat(43); e.ambito=e.letter.toLowerCase().repeat(64);
}
let reassigned=false;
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
   if(!Array.isArray(payload.items)||payload.items.some(i=>i.productoId!==e.id))return json(null,400);
   const lineas=payload.items.map(i=>({productoId:e.id,productoVarianteId:e.id*10,modeloId:1,nombre:e.product.nombre,modelo:'Negro',unidades:i.unidades,stockDisponible:e.stock,precioUnitario:e.price,total:e.price*i.unidades}));
   const subtotal=lineas.reduce((a,i)=>a+i.total,0);
   return json({validacionId:'1'.repeat(32),expiraUtc:new Date(Date.now()+600000).toISOString(),subtotal,total:subtotal+20,costoEnvio:20,tarifaEnvio:'Prueba',lineas});
 }
 if(path==='/tienda/cuenta/acceso'){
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
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[],privateRequests=[];page.on('pageerror',error=>errors.push(error.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))privateRequests.push(r.url());});await attachFixture(page);
  for(const e of entities) for(const [origin,base] of [['https://'+root,'/'+e.slug],['https://'+e.slug+'.'+root,''],['https://'+e.host,'']]){
    for(const [suffix,selector] of [['','app-storefront'],['/productos','app-storefront-productos'],['/ofertas','app-storefront-productos'],['/categorias','app-storefront-categorias'],['/categoria/'+e.category.slug,'app-storefront-categoria'],['/producto/bolso-negro','app-storefront-producto'],['/carrito','app-storefront-carrito'],['/checkout','app-storefront-checkout'],['/cuenta','app-storefront-cuenta'],['/pedido/erp-42','app-storefront-pedido']])
      await verifyPage(page,origin,base,suffix,e,selector);
    await page.goto(origin+base+'/producto/bolso-negro');
    await page.getByRole('heading',{name:e.product.nombre,exact:true}).waitFor();
    await page.getByRole('button',{name:'Agregar al carrito',exact:true}).first().click({timeout:12000});
    await page.goto(origin+base+'/carrito');
    await page.getByText(e.product.nombre,{exact:true}).first().waitFor({timeout:12000});
    await page.goto(origin+base+'/checkout');
    await page.getByRole('heading',{name:'Confirma tus datos y tu forma de compra'}).waitFor();
    await page.locator('input[formcontrolname=nombre]').waitFor({timeout:12000});
    await page.locator('input[formcontrolname=nombre]').fill('Cliente de prueba');
    await page.locator('input[formcontrolname=telefono]').fill('50499999999');
    await page.getByRole('button',{name:'Preparar pedido por WhatsApp'}).click();
    await page.getByRole('button',{name:'Registrar pedido',exact:true}).click();
    await page.getByRole('button',{name:'Ver pedido registrado'}).click({timeout:12000});
    await page.waitForURL(origin+base+'/pedido/erp-43');
    await page.getByRole('heading',{name:'Tu pedido quedó registrado'}).waitFor();
    await page.reload();await page.getByRole('heading',{name:'Tu pedido quedó registrado'}).waitFor();
    const target=base+'/pedido/erp-42';
    await page.goto(origin+base+'/cuenta?retorno='+encodeURIComponent(target));
    await page.locator('form.auth-form input[formcontrolname=correo]').fill('cliente@example.test');
    await page.locator('form.auth-form input[formcontrolname=clave]').fill('ClaveSegura123!');
    await page.locator('form.auth-form button[type=submit]').click();
    await page.waitForURL(origin+target,{timeout:12000});
    await page.getByRole('heading',{name:'Tu pedido quedó registrado'}).waitFor({timeout:12000});
    await page.getByText(e.product.nombre,{exact:true}).first().waitFor();
    await page.reload();await page.getByRole('heading',{name:'Tu pedido quedó registrado'}).waitFor();
    // Real 302 navigation in an isolated HTTP server, using the exact edge decision.
    const server=http.createServer(async(request,response)=>{
      if(request.url.startsWith(base+'/tienda/')){
        const result=await dispatchLegacy({method:'GET',headers:{host:new URL(origin).hostname},query:{ruta:request.url}},{customHosts,fetchImpl:backend});
        response.writeHead(result.status,result.location?{Location:result.location}:{});response.end();return;
      }
      response.writeHead(200,{'Content-Type':'text/plain'});response.end('REDIRECT_OK');
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    try {
      const p=await browser.newPage();
      try{await p.goto('http://127.0.0.1:'+server.address().port+base+'/tienda/producto/bolso-negro');
        assert.equal(new URL(p.url()).pathname,base+'/producto/bolso-negro');assert.equal(await p.locator('body').innerText(),'REDIRECT_OK');
      }finally{await p.close();}
    }finally{await new Promise(r=>server.close(r));}
    console.log('P3_BROWSER_MODE_PASS',e.slug,origin,base||'/');
  }
  for(const e of entities)addresses.set(e.slug,[{id:5,alias:'Dirección '+e.letter,recibe:'Cliente '+e.letter,telefono:'00000000',direccion:'Fixture '+e.letter,predeterminada:false}]);
  await page.goto('https://'+root+'/empresab/cuenta?retorno='+encodeURIComponent('/empresaa/pedido/erp-42'));
  await page.getByRole('heading',{name:'Compra como invitado o guarda tus preferencias'}).waitFor();
  const state=await page.evaluate(()=>Object.keys(sessionStorage));
  assert.ok(state.includes('tenant:v4:'+entities[0].ambito+':storefront:cuenta:session:v1'));
  assert.ok(state.includes('tenant:v4:'+entities[1].ambito+':storefront:cuenta:session:v1'));
  assert.ok(!state.includes('storefront:cuenta:session:v1'));
  await page.evaluate(key=>sessionStorage.removeItem(key),'tenant:v4:'+entities[1].ambito+':storefront:cuenta:session:v1');
  await page.reload();
  await page.locator('form.auth-form input[formcontrolname=correo]').fill('cliente@example.test');
  await page.locator('form.auth-form input[formcontrolname=clave]').fill('ClaveSegura123!');
  await page.locator('form.auth-form button[type=submit]').click();
  await page.getByRole('heading',{name:'Cliente B',exact:true}).waitFor({timeout:12000});
  assert.equal(new URL(page.url()).pathname,'/empresab/cuenta');
  assert.equal(await page.title(),'Empresa B');
  const address=page.locator('.address-card').filter({hasText:'Dirección B'});await address.waitFor();
  const deletes=()=>requests.filter(r=>r.method==='DELETE'&&r.path==='/tienda/cuenta/direcciones/5').length;
  const beforeDelete=deletes();
  await address.getByRole('button',{name:'Eliminar',exact:true}).click();
  const confirmAddress=page.getByRole('dialog',{name:'Eliminar dirección guardada'});await confirmAddress.waitFor();
  assert.equal(deletes(),beforeDelete);for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await confirmAddress.evaluate(e=>{const b=e.getBoundingClientRect();return b.x>=0&&b.right<=innerWidth+1&&b.width>0;}));}
  await page.keyboard.press('Escape');await confirmAddress.waitFor({state:'hidden'});assert.equal(deletes(),beforeDelete);assert.equal(await address.count(),1);
  await page.setViewportSize({width:390,height:844});await address.getByRole('button',{name:'Eliminar',exact:true}).click();
  await confirmAddress.getByRole('button',{name:'Conservar dirección'}).click();assert.equal(deletes(),beforeDelete);
  await address.getByRole('button',{name:'Eliminar',exact:true}).click();await confirmAddress.getByRole('button',{name:'Eliminar dirección',exact:true}).click();
  await address.waitFor({state:'hidden'});assert.equal(deletes(),beforeDelete+1);assert.equal(addresses.get('empresaa').length,1);assert.equal(addresses.get('empresab').length,0);
  console.log('QA_UX06_PUBLIC_ADDRESS_CONFIRM=PASS');
  // The same address can be reassigned: stale A scope cannot perform operations
  // for B, and after a fresh resolution A's old browser data is never loaded.
  reassigned=true;
  const stale=await dispatchJourneyApi({method:'GET',headers:{host:root,'x-storefront-scope':entities[0].ambito},query:{ruta:'/empresaa/producto/bolso-negro',operacion:'catalogo/productos/bolso-negro'}},{customHosts,fetchImpl:backend});
  assert.equal(stale.status,404);
  await page.goto('https://'+root+'/empresaa/producto/bolso-negro');
  await page.getByRole('heading',{name:entities[1].product.nombre,exact:true}).waitFor();
  assert.equal(await page.title(),'Empresa B');
  assert.equal(await page.getByRole('heading',{name:entities[0].product.nombre,exact:true}).count(),0);
  reassigned=false;
  const cartKeys=await page.evaluate(()=>Object.keys(localStorage));
  assert.ok(!cartKeys.includes('storefront:carrito:v3:bd'));
  assert.equal(orders.size,6);
  for(const bad of ['https://'+root+'/tienda/producto/bolso-negro','https://'+root+'/empresaa/admin','https://'+root+'/unknown/cart','https://unknown.test/']){
    await page.goto(bad);assert.equal(await page.locator('app-storefront-header').count(),0);
  }
  assert.deepEqual(privateRequests,[]);assert.deepEqual(errors,[]);assert.ok(requests.length>0);
  reassigned=false;
  for(const e of entities)for(const [origin,base] of [['https://'+root,'/'+e.slug],['https://'+e.slug+'.'+root,''],['https://'+e.host,'']]){
    const staffPage=await browser.newPage({viewport:{width:320,height:740}});await attachFixture(staffPage);
    try{await staffPage.goto(origin+base+'/cuenta');await staffPage.getByLabel('Correo o usuario').waitFor();assert.equal(await staffPage.locator('input[name=empresaId],app-tenant-selector,form.auth-form select').count(),0);assert.ok(await staffPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await staffPage.getByLabel('Correo o usuario').fill('ambiguo-qa');await staffPage.getByLabel('Contraseña',{exact:true}).fill('clave-invalida');await staffPage.locator('form.auth-form button[type=submit]').click();await staffPage.locator('[role=alert]').waitFor();assert.equal(new URL(staffPage.url()).origin,origin);
      await staffPage.getByLabel('Correo o usuario').fill('personal-qa');await staffPage.getByLabel('Contraseña',{exact:true}).fill('clave-correcta');await staffPage.locator('form.auth-form button[type=submit]').click();await staffPage.waitForURL(admin+'/entrada-empresa');
      const handoff=entradas.at(-1);assert.equal(handoff.origin,origin);assert.equal(handoff.method,'POST');assert.deepEqual(Object.fromEntries(new URLSearchParams(handoff.body)),{codigo:code});assert.ok(!handoff.url.includes(code));
      console.log('P5_STAFF_HANDOFF_PASS',origin,base||'/');
    }finally{await staffPage.close();}
  }
  assert.equal(entradas.length,6);
  console.log('P3_JOURNEY_CHROMIUM=PASS','api='+requests.length,'login='+authEvents.length);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
