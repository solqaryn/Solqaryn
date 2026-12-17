import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Inicio de Tienda en QA');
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
const paths=['/tienda'];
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
     const titles={'/tienda':'Todo lo que buscas, sin complicar la compra.'};
     phase='titulo';
     await expect(page.getByRole('heading',{name:/Todo lo que buscas,\s*sin complicar la compra\./,level:1})).toBeVisible({timeout:20000});
     const main=page.locator('#contenido-principal');
     const section=main.locator('section[aria-labelledby="purchase-path-title"]');
     const exact=async label=>await expect(section.getByText(label,{exact:true})).toBeVisible({timeout:15000});
     phase='texto-o-estado';
     await exact('Explora el catálogo, revisa los detalles y agrega tus productos al carrito. Antes de continuar, comprobamos precios y existencias.');
     row.checks.push('DESCRIPCION_INICIO');
     phase='paso-cuatro';
     const step=section.getByRole('listitem').filter({has:page.getByText('Verifica tu compra',{exact:true})});
     await expect(step.getByText('04',{exact:true})).toBeVisible();
     await expect(step.getByText('Continúa',{exact:true})).toBeVisible();
     row.checks.push('PASO_CONTINUA');
     assert(!/[\uFFFD]|[ÃÂ][\u0080-\u00BF]/u.test(await main.innerText()));
    }finally{await ctx.close();}
   }
   row.checks.push('SIN_CORRUPCION_VISIBLE');row.pass=true;
  }catch(error){row.phase=phase;row.failure=error.name;}
  console.log('QAUI04_ROUTE_CASE '+JSON.stringify(row));
 }
 if(e.cases.length===2&&e.cases.every(c=>c.pass)&&e.unexpectedWrites===0)e.result='PASS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(e)+'\n');}
