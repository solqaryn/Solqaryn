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
const estado=new Map(),desafios=new Map();let intentos=0;
async function backend(url,opts){
 const path=url.pathname;
 if(path==='/tiendas-publicadas/resolver'){
  const mode=url.searchParams.get('modalidad'),e=byAddress(url.searchParams.get('direccion'));
  return e?json({slug:e.slug,modalidad:mode,principal:'slug',ambito:e.ambito,portada:e.portada}):json(null,404);
 }
 const e=byAddress(opts.headers['x-solqaryn-public-address']);
 if(!e||opts.headers['x-storefront-scope']!==e.ambito)return json(null,404);
 if(path==='/tienda/bootstrap')return json(e.portada);
 if(path==='/tienda/productos')return json({items:[],totalCount:0,page:1,pageSize:48,totalPages:0});
 if(path==='/tienda/productos/contexto'||path==='/tienda/categorias'||path==='/tienda/productos/destacados')return json([]);
 if(path==='/tienda/cuenta/acceso')return json({tipo:'cliente',sesion:{token:e.token,expiraUtc:new Date(Date.now()+3600000).toISOString(),perfil:{id:1,nombre:'Cliente '+e.letter,correo:'igual@example.invalid'}}});
 if(path==='/tienda/cuenta/logout')return json({});
 if(opts.headers['x-storefront-session']!==e.token)return json(null,401);
 if(path==='/tienda/cuenta')return json({id:1,nombre:'Cliente '+e.letter,correo:'igual@example.invalid'});
 if(['/tienda/cuenta/direcciones','/tienda/cuenta/pedidos','/tienda/cuenta/favoritos','/tienda/cuenta/notificaciones'].includes(path))return json([]);
 const contacto={canal:1,proposito:1,verificado:estado.get(e.slug)===true,disponible:estado.get(e.slug)===true,entregaHabilitada:e.letter==='A',destinoEnmascarado:estado.get(e.slug)?'i***@e***':null,verificadoUtc:null,consentimientoUtc:null};
 if(path==='/tienda/cuenta/contactos-recuperacion')return json([contacto,{...contacto,canal:2,verificado:false,disponible:false,entregaHabilitada:false,destinoEnmascarado:null},{...contacto,canal:3,verificado:false,disponible:false,entregaHabilitada:false,destinoEnmascarado:null}]);
 if(path==='/tienda/cuenta/contactos-recuperacion/solicitar'&&opts.method==='POST'){
   assert.equal(e.letter,'A');const payload=JSON.parse(opts.body);assert.equal(payload.passwordActual,'qa-sintetica');assert.equal(payload.correo,'igual@example.invalid');assert.equal(payload.consentimiento,true);assert.equal(payload.canal,1);assert.ok(!('empresaId'in payload));intentos++;
   const referencia='00000000-0000-4000-8000-000000000001';desafios.set(e.slug,referencia);return json({referencia,canal:1,destinoEnmascarado:'i***@e***',expiraUtc:new Date(Date.now()+600000).toISOString()});
 }
 if(path==='/tienda/cuenta/contactos-recuperacion/confirmar'&&opts.method==='POST'){
  const payload=JSON.parse(opts.body);assert.equal(payload.referencia,desafios.get(e.slug));assert.equal(payload.comprobante,'123456');assert.equal(e.letter,'A');estado.set(e.slug,true);desafios.delete(e.slug);return json({...contacto,verificado:true,disponible:true,destinoEnmascarado:'i***@e***'});
 }
 return json(null,404);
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

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});await attachFixture(page);
  async function login(e){
   await page.goto('https://'+root+'/'+e.slug+'/cuenta');
   await page.getByLabel('Correo o usuario').fill('igual@example.invalid');
   await page.getByLabel('Contraseña',{exact:true}).fill('qa-sintetica');
   await page.locator('form.auth-form button[type=submit]').click();
   const abrir=page.getByRole('button',{name:'Gestionar contactos de recuperación',exact:true});
   await abrir.waitFor();await abrir.click();
   await page.getByRole('region',{name:'Contactos de recuperación'}).waitFor();
  }
  await login(entities[0]);
  const region=page.getByRole('region',{name:'Contactos de recuperación'});
  const verificar=region.getByRole('button',{name:'Verificar Correo'});
  await verificar.waitFor();assert.equal(await verificar.isEnabled(),true);
  assert.equal(await region.getByRole('button',{name:'Verificar SMS'}).isDisabled(),true);
  await verificar.click();
  const form=page.getByRole('dialog',{name:'Gestionar contacto de recuperación'});
  await form.waitFor();await form.getByLabel('Correo',{exact:true}).fill('igual@example.invalid');
  await form.getByLabel('Autorizo el uso de este destino',{exact:false}).check();
  await form.getByLabel('Contraseña actual').fill('qa-sintetica');
  const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   assert.ok(await form.evaluate(e=>e.scrollWidth<=e.clientWidth+1),String(width));
   assert.ok(await form.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1}),String(width));
   assert.ok(await form.getByRole('button',{name:'Confirmar acción'}).evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;}));
  }
  await form.getByRole('button',{name:'Confirmar acción'}).click();await form.getByLabel('Código de verificación').fill('123456');
  assert.equal(await form.locator('input[type=password]').count(),0);
  await form.getByRole('button',{name:'Confirmar acción'}).click();
  await page.getByRole('dialog',{name:'Resultado de contacto'}).getByText('Contacto verificado.').waitFor();
  await page.getByRole('dialog',{name:'Resultado de contacto'}).getByRole('button',{name:'Aceptar'}).click();
  await region.getByText('i***@e***',{exact:false}).waitFor();
  assert.equal(intentos,1);
  const storage=await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));
  assert.ok(!storage.includes('qa-sintetica')&&!storage.includes('123456'));
  await login(entities[1]);
  await region.getByRole('button',{name:'Verificar Correo'}).waitFor();
  assert.equal(await region.getByRole('button',{name:'Verificar Correo'}).isDisabled(),true);
  assert.ok(!(await region.innerText()).includes('i***@e***'));
  for(const width of widths){await page.setViewportSize({width,height:900});assert.ok(await region.evaluate(e=>e.scrollWidth<=e.clientWidth+1),String(width));}
  console.log('QA_AUTH01_PUBLIC_BROWSER_32_WIDTHS=PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
