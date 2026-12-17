import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Glosario de Tienda en QA');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='a13e5ac702d06d11fe5d3a84c96156c26975f8e6'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect}=require('@playwright/test');
const e={head:pair.head,frontend:pair.front,backend:pair.back,checks:[],cases:[],unexpectedWrites:0,result:'FAIL'};
const bootstrap='/api/tienda/bootstrap', product='/api/tienda/productos', category='/api/tienda/categorias';
const slug='qa-ui02-demo',id=2147483646;
const item={id,nombre:'Producto sintético QA',slug,descripcion:'Detalle sintético de solo lectura',activo:true,precio:120,cantidadDisponible:3,categoriaId:id,categoriaNombre:'Categoría sintética QA',estadoDisponibilidad:'Disponible',estaAgotado:false,imagenes:[],modelos:[]};
const cat={id,nombre:'Categoría sintética QA',slug,descripcion:'Categoría de prueba de solo lectura',totalProductos:1,imagenes:[]};
const fixtures=new Map([[product+'/'+slug,item],[category+'/'+slug,cat],[category,[cat]],[product,{items:[item],totalCount:1,totalItems:1,page:1,pageSize:8,totalPages:1,hasNextPage:false,hasPreviousPage:false}]]);
const reference='qa-ui02-recibo';
const sample={referencia:reference,estado:'demo',moneda:'HNL',total:120,lineas:[{productoId:2147483646,nombre:'Artículo sintético QA',unidades:1,precioUnitario:120,total:120}]};
const paths=["/tienda/checkout","/tienda/cuenta","/tienda/producto/demo","/tienda/pedido/1"];
const browser=await chromium.launch({headless:true});
try {
 for(const width of [390,1280])for(const route of paths){
  const row={route,width,checks:[]};e.cases.push(row);
  let phase='bootstrap';
  try {
   for(const filled of route==='/tienda/pedido/1'?[false,true]:[false]){
    const url=filled?'/tienda/pedido/'+reference:route.endsWith('/demo')?route.replace(/\/demo$/,'/'+slug):route;
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
    try{
     if(filled)await ctx.addInitScript(({base,url,sample})=>{
      if(location.origin===base&&location.pathname===url&&window===window.top){
       const now=Date.now();
       sessionStorage.setItem('storefront:pedido:v1:'+sample.referencia,JSON.stringify({...sample,creadoUtc:new Date(now).toISOString(),expiraUtc:new Date(now+1200000).toISOString()}));
      }
     },{base,url,sample});
     let detailReads=0;
     await ctx.route('**/*',async handler=>{
      const req=handler.request(),u=new URL(req.url());
      if(!['GET','HEAD','OPTIONS'].includes(req.method())){e.unexpectedWrites++;await handler.abort();return;}
      if(u.origin!==base){await handler.abort();return;}
      if(req.method()==='GET'&&fixtures.has(u.pathname)){
       if(u.pathname===product+'/'+slug||u.pathname===category+'/'+slug)detailReads++;
       await handler.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:fixtures.get(u.pathname)})});return;
      }
      if(u.pathname.startsWith('/api/')&&u.pathname!==bootstrap){await handler.abort();return;}
      await handler.continue();
     });
     const page=await ctx.newPage();
     phase='bootstrap';
     const [boot,doc]=await Promise.all([
      page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===base&&u.pathname===bootstrap&&r.request().method()==='GET';},{timeout:45000}),
      page.goto(base+url,{waitUntil:'domcontentloaded',timeout:45000})
     ]);
     assert(doc?.ok()&&boot.status()===200&&boot.headers()['x-solqaryn-environment']==='QA'&&(await boot.json()).success===true);
     if(!e.checks.includes('PUBLIC_BOOTSTRAP'))e.checks.push('PUBLIC_BOOTSTRAP');
     await page.waitForURL(u=>u.origin===base&&u.pathname===url);
     const titles={'/tienda/productos':'Productos','/tienda/ofertas':'Ofertas','/tienda/categorias':'Categorías','/tienda/carrito':'Mi carrito','/tienda/checkout':'Confirma tus datos y tu forma de compra','/tienda/cuenta':'Compra como invitado o guarda tus preferencias','/tienda/producto/demo':item.nombre,'/tienda/categoria/demo':cat.nombre,'/tienda/pedido/1':filled?'Vista previa completada':'No encontramos una confirmación vigente en esta sesión'};
     phase='titulo';
     await expect(page.getByRole('heading',{name:titles[route],exact:true,level:1})).toBeVisible({timeout:20000});
     const main=page.locator('main').first();
     const exact=async label=>await expect(main.getByText(label,{exact:true})).toBeVisible({timeout:15000});
     phase='texto-o-estado';
     switch(route){
      case '/tienda/productos':await exact('CATÁLOGO PÚBLICO');row.checks.push('TITULO_Y_CONTEXTO');break;
      case '/tienda/ofertas':await exact('Promociones vigentes calculadas por la tienda. Cuando vence una oferta, el precio vuelve automáticamente a su valor normal.');row.checks.push('VIGENCIA_DE_OFERTA');break;
      case '/tienda/categorias':await exact('EXPLORA LA TIENDA');row.checks.push('TITULO_Y_CONTEXTO');break;
      case '/tienda/carrito':await exact('Encuentra algo que te encante');await expect(main.getByRole('link',{name:'Explorar productos',exact:true})).toBeVisible();row.checks.push('CARRITO_VACIO');break;
      case '/tienda/checkout':await exact('Tu carrito está vacío');await expect(main.getByRole('link',{name:'Volver al carrito',exact:true})).toBeVisible();await exact('Agrega al menos un producto antes de continuar con la compra.');await expect(main.locator('[aria-current=page]')).toHaveText('Finalizar compra');row.checks.push('COMPRA_SIN_ARTICULOS','TEXTO_CORREGIDO');break;
      case '/tienda/cuenta':
       await exact('Bienvenido de nuevo');await exact('La cuenta es opcional. Puedes consultar el catálogo y comprar como invitado.');
       await expect(main.locator('form').getByLabel('Contraseña',{exact:true})).toBeVisible();
       await main.getByRole('tab',{name:'Crear cuenta',exact:true}).click();
       await exact('Crear cuenta de cliente');await expect(main.locator('form').getByLabel('Correo',{exact:true})).toBeVisible();
       row.checks.push('ACCESO_Y_REGISTRO_SIN_ENVIO');break;
      case '/tienda/producto/demo':assert(detailReads>0);await exact('Descripción');await exact(item.descripcion);await exact('Comprobamos las existencias de la variante seleccionada. Agregarla al carrito no la reserva.');row.checks.push('DESCRIPCION_SIMULADA');break;
      case '/tienda/categoria/demo':assert(detailReads>0);await exact(cat.descripcion);row.checks.push('DESCRIPCION_SIMULADA');break;
      case '/tienda/pedido/1':
       if(filled){await exact(reference);await exact(sample.lineas[0].nombre);await exact('Este importe se validó al finalizar la compra. No confirma que la tienda haya aceptado el pedido ni que se haya realizado un pago.');}else{await exact('La confirmación pudo vencer o haberse abierto en otro navegador. Si no finalizaste la compra en este navegador, no podemos comprobar aquí el estado del pedido.');}
       row.checks.push(filled?'RECIBO_LOCAL_SIMULADO':'SIN_CONFIRMACION_EN_SESION');break;
     }
     assert(!/[\uFFFD]|[ÃÂ][\u0080-\u00BF]/u.test(await main.innerText()));
    }finally{await ctx.close();}
   }
   row.checks.push('SIN_CORRUPCION_VISIBLE');row.pass=true;
  }catch(error){row.phase=phase;row.failure=error.name;}
  console.log('QAUI04_ROUTE_CASE '+JSON.stringify(row));
 }
 if(e.cases.length===8&&e.cases.every(c=>c.pass)&&e.unexpectedWrites===0)e.result='PASS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(e)+'\n');}
