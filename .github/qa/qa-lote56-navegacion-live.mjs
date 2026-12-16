import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/ventas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 56 cambio de borrador LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa56-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA56_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


let stage='launch';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/ventas',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'?page=1&pageSize=10',{maxRedirects:0}),401);
 await page.goto(base+createPath,{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');
  stage='login';
  await login.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
  await login.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
  const [authenticated]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/auth/login','POST')),login.locator('button[type="submit"]').click()]);
  qa(authenticated);const auth=await authenticated.json();
  assert(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
  const enterprise=page.locator('#empresa-id');await expect(enterprise).toBeVisible();await enterprise.fill(tenant);
  const [membership,grants]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tenant-context/'+tenant),{timeout:90000}),
    page.waitForResponse(r=>isApi(r,'/api/permisos/mis-permisos/empresa/'+tenant),{timeout:90000}),
    page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  qa(membership);qa(grants);const m=await membership.json(),g=await grants.json();
  assert(m.success===true&&String(m.data?.empresaId)===tenant&&(await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos));
  const gh=await grants.request().allHeaders();assert(gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
  assert(['Ver','Crear','Editar'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Ventas:'+a)));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};

  const read=async(path,status=200)=>{
    const r=await ctx.request.get(base+path,{headers,maxRedirects:0,timeout:40000});qa(r,status);
    evidence.authenticReads++;
    if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  };
  stage='live-real-reads';
  const missingB=missing-1;
  const initial=await read(endpoint+'?page=1&pageSize=10');assert(Array.isArray(initial?.items));
  await read(endpoint+'/'+missing,404);await read(endpoint+'/'+missingB,404);
  mark('AUTHENTIC_READS');
  const productId=2147483611,variantId=2147483612,sku='QA56-SYNTHETIC-SKU';
  const input={productoId:productId,productoVarianteId:variantId,productoNombre:'QA56 Producto sintético controlado',marca:'QA',modelo:'56',esVarianteTecnica:false,sku,cantidadDisponible:30,precio:100,colorId:2147483613,colorNombre:'QA'};
  const variant={id:variantId,productoId:productId,sku,cantidad:30,costo:12,precio:100,activo:true,estaAgotada:false,colorNombre:'QA'};
  const p={id:productId,nombre:input.productoNombre,marca:'QA',modelo:'56',cantidad:30,costo:12,precio:100,activo:true,estaAgotado:false,usaVariantes:true,variantes:[variant]};
  const calc={importeBruto:100,importeProductos:100,subtotal:100,descuentosAplicados:[],totalDescuento:0,impuestosAplicados:[],totalImpuesto:0,impuestoIncluido:0,impuestoAdicional:0,costoEnvio:0,envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',total:100};
  const draft={...calc,id:missing,numeroVenta:'QA56-BORRADOR',clienteNombre:'QA56 Cliente controlado',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'Efectivo',notas:'QA56 borrador no persistido',detalles:[{productoId:productId,productoVarianteId:variantId,cantidad:1,precioUnitario:100}],descuento:0,impuesto:0};
  const draftB={...draft,id:missingB,numeroVenta:'QA56-BORRADOR-B',notas:'QA56 comprobación B'};
  let releaseA=()=>{},heldA=false,deliveredA=false,mode='none',planned=null,calcEdit=0;
  const waitA=new Promise(ok=>{releaseA=ok;});
  await ctx.route(u=>u.origin===base&&u.pathname.startsWith('/api/'),async route=>{
    const req=route.request(),u=new URL(req.url()),method=req.method();
    const matchSearch=mode==='create'&&method==='GET'&&u.pathname===endpoint+'/productos/buscar'&&u.searchParams.get('termino')===sku;
    const matchProduct=mode!=='none'&&method==='GET'&&u.pathname==='/api/productos/'+productId;
    const matchDraftA=mode==='edit'&&method==='GET'&&u.pathname===endpoint+'/'+missing;
    const matchDraftB=mode==='edit'&&method==='GET'&&u.pathname===endpoint+'/'+missingB;
    const matchCalcEdit=mode==='edit'&&method==='POST'&&u.pathname===endpoint+'/'+missingB+'/calcular';
    const matchSave=planned&&method===planned.method&&u.pathname===planned.path;
    if(!(matchSearch||matchProduct||matchDraftA||matchDraftB||matchCalcEdit||matchSave)){await route.fallback();return;}
    const h=await req.allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    if(matchDraftA){heldA=true;await waitA;}
    if(matchSave||matchCalcEdit){
      const b=req.postDataJSON();assert(b.detalles?.length===1&&b.detalles[0].productoId===productId&&b.detalles[0].productoVarianteId===variantId);
      if(matchSave){
        assert(b.notas===planned.note&&b.envioExonerado===true&&b.motivoExoneracionEnvio==='Retiro en mostrador QA');planned=null;evidence.simulatedSaves++;
        await route.fulfill({status:200,json:{success:false,data:null,message:'QA56 rechazo controlado en edición o alta',errors:[]}});return;
      }
      calcEdit++;
    }
    await route.fulfill({status:200,json:{success:true,data:matchSearch?[input]:matchProduct?p:matchDraftA?draft:matchDraftB?draftB:calc,message:'',errors:[]}});
    if(matchDraftA)deliveredA=true;
  });
  const host=page.locator('app-venta-form'),button=host.getByRole('button',{name:'Guardar borrador',exact:true});
  const notes=host.locator('[formcontrolname="notas"]'),qty=host.locator('[formcontrolname="cantidad"]');
  const alert=host.getByTestId('venta-error-guardado');
  async function responsive(){
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      await expect(button).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({width:1280,height:900});
  }
  async function reject(method,path,target,message){
    await notes.fill(message);await expect(button).toBeEnabled();
    planned={method,path,note:message};
    await button.click();await page.getByRole('dialog').getByRole('button',{name:'Guardar',exact:true}).click();
    await expect(alert).toHaveText('QA56 rechazo controlado en edición o alta');
    await expect(notes).toHaveValue(message);
    await expect(page).toHaveURL(u=>u.origin===base&&u.pathname===target);
    assert(planned===null);await expect(button).toBeEnabled();
  }
  stage='hold-edit-a';mode='edit';await page.goto(base+editPath,{waitUntil:'domcontentloaded'});
  await expect.poll(()=>heldA).toBe(true);await host.evaluate(e=>e.setAttribute('data-qa56-reuse','same-instance'));
  const editB=path+'/'+missingB+'/editar';
  stage='change-edit-b';await page.evaluate(next=>{history.pushState(history.state,'',next);window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},editB);
  await page.waitForURL(u=>u.origin===base&&u.pathname===editB);await expect(host).toHaveAttribute('data-qa56-reuse','same-instance');
  await expect(notes).toHaveValue(draftB.notas);releaseA();await expect.poll(()=>deliveredA).toBe(true);await expect(notes).toHaveValue(draftB.notas);
  await expect(qty).toHaveValue('1');await qty.fill('2');await expect(button).toBeEnabled();
  await responsive();await reject('PUT',endpoint+'/'+missingB,editB,'QA56 rechazo controlado del borrador B');mark('CONTROLLED_ROUTE_EDIT_REJECTION');
  stage='recheck';mode='none';await read(endpoint+'/'+missing,404);await read(endpoint+'/'+missingB,404);
  assert(calcEdit>0&&evidence.simulatedSaves===1&&evidence.authenticReads===5&&evidence.unexpectedWrites===0);
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote56-navegacion-live\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA56_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa56-evidence.json'),JSON.stringify(evidence)+'\n');}
