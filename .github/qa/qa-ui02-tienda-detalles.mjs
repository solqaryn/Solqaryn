import { auditQaUi02 } from '../../frontend/e2e/qa-ui02-audit.ts';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Accesibilidad de detalles de Tienda');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='e2679a3640936671beb1f129f34b22c5a213d4a7'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect}=require('@playwright/test');
const e={head:pair.head,frontend:pair.front,backend:pair.back,checks:[],cases:[],unexpectedWrites:0,result:'FAIL'};
const bootstrap='/api/tienda/bootstrap', product='/api/tienda/productos', category='/api/tienda/categorias';
const slug='qa-ui02-demo',id=2147483646;
const item={id,nombre:'Producto sintético QA',slug,descripcion:'Detalle sintético de solo lectura',activo:true,precio:120,cantidadDisponible:3,categoriaId:id,categoriaNombre:'Categoría sintética QA',estadoDisponibilidad:'Disponible',estaAgotado:false,imagenes:[],modelos:[]};
const cat={id,nombre:'Categoría sintética QA',slug,descripcion:'Categoría de prueba de solo lectura',totalProductos:1,imagenes:[]};
const fixtures=new Map([[product+'/'+slug,item],[category+'/'+slug,cat],[category,[cat]],[product,{items:[item],totalCount:1,totalItems:1,page:1,pageSize:8,totalPages:1,hasNextPage:false,hasPreviousPage:false}]]);
const routes=[['producto','app-storefront-producto','#producto-title',product,item.nombre],['categoria','app-storefront-categoria','#categoria-title',category,cat.nombre]];
const browser=await chromium.launch({headless:true});
try {
  for(const width of [390,1280])for(const [kind,tag,title,endpoint,name] of routes){
    const row={route:'/tienda/'+kind+'/demo',width,fixture:'SIMULADO_GET_NO_PERSISTIDO',hits:0};e.cases.push(row);
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
    try {
      await ctx.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url());
        if(!['GET','HEAD','OPTIONS'].includes(req.method())){e.unexpectedWrites++;await route.abort();return;}
        if(u.origin!==base){await route.abort();return;}
        if(req.method()==='GET'&&fixtures.has(u.pathname)){
          if(u.pathname===endpoint+'/'+slug)row.hits++;
          await route.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:fixtures.get(u.pathname)})});
          return;
        }
        if(u.pathname.startsWith('/api/')&&u.pathname!==bootstrap){await route.abort();return;}
        await route.continue();
      });
      const page=await ctx.newPage(),url='/tienda/'+kind+'/'+slug;
      const [boot,doc]=await Promise.all([
        page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===base&&u.pathname===bootstrap&&r.request().method()==='GET';},{timeout:45000}),
        page.goto(base+url,{waitUntil:'domcontentloaded',timeout:45000})
      ]);
      assert(doc?.ok()&&boot.status()===200&&boot.headers()['x-solqaryn-environment']==='QA'&&(await boot.json()).success===true);
      if(!e.checks.includes('PUBLIC_BOOTSTRAP'))e.checks.push('PUBLIC_BOOTSTRAP');
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      await expect(page.locator(tag).locator(title)).toHaveText(name,{timeout:20000});
      assert(row.hits>0);
      row.fixtureVisible=true;
      row.measurement=await auditQaUi02(page);
    }catch(err){row.failure=err.name;}finally{await ctx.close();}
  }
  const measured=e.cases.filter(c=>c.measurement).length, affected=e.cases.filter(c=>c.measurement?.findings?.length).length;
  console.log('QAUI02_TIENDA expected=4 measured='+measured+' affected='+affected+' writes='+e.unexpectedWrites);
  for(const c of e.cases)console.log('QAUI02_TIENDA_CASE '+JSON.stringify({route:c.route,width:c.width,hits:c.hits,fixtureVisible:c.fixtureVisible,findings:c.measurement?.findings??null,failure:c.failure??null}));
  if(measured===4&&affected===0&&e.unexpectedWrites===0)e.result='PASS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(e)+'\n');}
