import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Glosario de cuenta en QA');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='a13e5ac702d06d11fe5d3a84c96156c26975f8e6'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect}=require('@playwright/test');
const e={head:pair.head,frontend:pair.front,backend:pair.back,checks:[],cases:[],unexpectedWrites:0,result:'FAIL'};

const bootstrap='/api/tienda/bootstrap',account='/api/tienda/cuenta';
const signed='qa_simulacion_cliente_sin_sesion_de_servidor';
const correo='qa-caracteres@example.invalid',clave='SoloEnElNavegador123';
const perfil={id:2147483646,nombre:'Cliente sintético QA',correo};
const pedido={id:2147483645,fechaUtc:'2026-12-17T12:00:00Z',estado:'Confirmado',total:120,lineas:[{productoId:2147483644,nombre:'Producto sintético QA',cantidad:1,precioUnitario:120}]};
const browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1280])for(const hasOrder of [false,true]){
  const row={route:hasOrder?'CUENTA_CON_PEDIDO':'CUENTA_SIN_PEDIDOS',width,checks:[]};e.cases.push(row);
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
  let phase='bootstrap',auth=0,history=0;
  try{
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),method=req.method();
    const send=data=>route.fulfill({status:200,headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},json:{success:true,data}});
    if(u.origin===base&&u.pathname===account+'/login'&&method==='POST'){
      let data;try{data=req.postDataJSON();}catch{}
      if(u.search||data?.correo!==correo||data?.clave!==clave||Object.keys(data).length!==2){
       e.unexpectedWrites++;return route.abort();
      }
      auth++;
      return send({token:signed,expiraUtc:new Date(Date.now()+1200000).toISOString(),perfil});
    }
    if(!['GET','HEAD','OPTIONS'].includes(method)){e.unexpectedWrites++;return route.abort();}
    if(u.origin!==base)return route.abort();
    if(u.pathname===bootstrap&&method==='GET')return route.continue();
    if(u.pathname.startsWith(account+'/')&&method==='GET'&&!u.search&&(await req.allHeaders())['x-storefront-session']===signed){
     if(u.pathname===account+'/pedidos'){history++;return send(hasOrder?[pedido]:[]);}
     if(['direcciones','favoritos','notificaciones'].some(x=>u.pathname===account+'/'+x))return send([]);
    }
    if(u.pathname.startsWith('/api/'))return route.abort();
    return route.continue();
   });
   const page=await ctx.newPage();
   const [boot,doc]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).origin===base&&new URL(r.url()).pathname===bootstrap&&r.request().method()==='GET',{timeout:45000}),page.goto(base+'/tienda/cuenta',{waitUntil:'domcontentloaded',timeout:45000})]);
   assert(doc?.ok()&&boot.status()===200&&boot.headers()['x-solqaryn-environment']==='QA'&&(await boot.json()).success===true);
   if(!e.checks.length)e.checks.push('PUBLIC_BOOTSTRAP');
   phase='acceso-simulado';
   const main=page.locator('main.account-main'),form=main.locator('form.auth-form');
   await form.getByLabel('Correo',{exact:true}).fill(correo);
   await form.getByLabel('Contraseña',{exact:true}).fill(clave);
   await form.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
   await expect(main.getByRole('heading',{name:perfil.nombre,exact:true})).toBeVisible();
   assert.equal(auth,1);
   row.checks.push('ACCESO_SIMULADO');
   phase='aviso-acceso';
   await expect(main.getByRole('status').getByText('Iniciaste sesión. Puedes seguir comprando.',{exact:true})).toBeVisible();
   row.checks.push('AVISO_DE_ACCESO');
   phase='historial';
   const section=main.locator('[aria-labelledby="pedidos-title"]');
   await expect(section.getByRole('heading',{name:'Tus pedidos',exact:true})).toBeVisible();
   assert.equal(history,1);
   if(hasOrder){
     await section.locator('summary').click();
     await expect(section.getByRole('button',{name:'Volver a comprar con existencias y precios actuales',exact:true})).toBeVisible();
   }else await expect(section.getByText('Todavía no hay pedidos asociados a esta cuenta. Puedes seguir comprando como invitado.',{exact:true})).toBeVisible();
   row.checks.push('TEXTO_HISTORIAL');row.pass=true;
  }catch(error){row.phase=phase;row.failure=error.name;}
  finally{await ctx.close();}
  console.log('QAUI04_ROUTE_CASE '+JSON.stringify(row));
 }
 if(e.cases.length===4&&e.cases.every(c=>c.pass)&&e.unexpectedWrites===0)e.result='PASS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(e)+'\n');}
