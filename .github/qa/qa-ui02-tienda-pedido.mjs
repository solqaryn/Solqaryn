import { auditQaUi02 } from '../../frontend/e2e/qa-ui02-audit.ts';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Accesibilidad de recibo de Tienda');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='e2679a3640936671beb1f129f34b22c5a213d4a7'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect}=require('@playwright/test');
const e={head:pair.head,frontend:pair.front,backend:pair.back,checks:[],cases:[],unexpectedWrites:0,result:'FAIL'};
const bootstrap='/api/tienda/bootstrap';
const reference='qa-ui02-recibo';
const sample={referencia:reference,estado:'demo',moneda:'HNL',total:120,lineas:[{productoId:2147483646,nombre:'Artículo sintético QA',unidades:1,precioUnitario:120,total:120}]};
const browser=await chromium.launch({headless:true});
try {
  for(const width of [390,1280])for(const state of ['SIN_RECIBO','RECIBO_SIMULADO']){
    const filled=state==='RECIBO_SIMULADO';
    const row={route:'/tienda/pedido/1',width,state,fixture:'SIMULADO_GET_NO_PERSISTIDO'};e.cases.push(row);
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
    try{
      const url=filled?'/tienda/pedido/'+reference:'/tienda/pedido/1';
      if(filled)await ctx.addInitScript(({base,url,sample})=>{
        if(location.origin===base&&location.pathname===url&&window===window.top){
          const now=Date.now();
          sessionStorage.setItem('storefront:pedido:v1:'+sample.referencia,JSON.stringify({...sample,creadoUtc:new Date(now).toISOString(),expiraUtc:new Date(now+1200000).toISOString()}));
        }
      },{base,url,sample});
      await ctx.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url());
        if(!['GET','HEAD','OPTIONS'].includes(req.method())){e.unexpectedWrites++;await route.abort();return;}
        if(u.origin!==base||(u.pathname.startsWith('/api/')&&u.pathname!==bootstrap)){await route.abort();return;}
        await route.continue();
      });
      const page=await ctx.newPage();
      const [boot,doc]=await Promise.all([page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===base&&u.pathname===bootstrap&&r.request().method()==='GET';},{timeout:45000}),page.goto(base+url,{waitUntil:'domcontentloaded',timeout:45000})]);
      assert(doc?.ok()&&boot.status()===200&&boot.headers()['x-solqaryn-environment']==='QA'&&(await boot.json()).success===true);
      if(!e.checks.includes('PUBLIC_BOOTSTRAP'))e.checks.push('PUBLIC_BOOTSTRAP');
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      const main=page.locator('app-storefront-pedido'), heading=filled?'Vista previa completada':'No encontramos una confirmación vigente en esta sesión';
      await expect(main.getByRole('heading',{name:heading,exact:true,level:1})).toBeVisible({timeout:20000});
      if(filled){
        await expect(main.getByText(reference,{exact:true})).toBeVisible();
        await expect(main.getByText(sample.lineas[0].nombre,{exact:true})).toBeVisible();
      }
      row.fixtureVisible=true;
      row.measurement=await auditQaUi02(page);
    }catch(err){row.failure=err.name;}finally{await ctx.close();}
  }
  const measured=e.cases.filter(c=>c.measurement).length, affected=e.cases.filter(c=>c.measurement?.findings?.length).length;
  console.log('QAUI02_PEDIDO expected=4 measured='+measured+' affected='+affected+' writes='+e.unexpectedWrites);
  for(const c of e.cases)console.log('QAUI02_PEDIDO_CASE '+JSON.stringify({route:c.route,width:c.width,state:c.state,fixtureVisible:c.fixtureVisible,findings:c.measurement?.findings??null,failure:c.failure??null}));
  if(measured===4&&affected===0&&e.unexpectedWrites===0)e.result='PASS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(e)+'\n');}
