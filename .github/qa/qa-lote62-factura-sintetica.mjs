import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 62 factura y pago sinteticos empresa 1');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&env.QA_LIVE_TENANT==='1');
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa62-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],writes:0,stage:'init',tenant:1,realExternalEffects:false,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA62_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


let stage='launch';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 const readPaths=new Set(['/api/facturas/formatos-pdf','/api/facturas/'+missing,'/api/facturas/correo/estado','/api/pagos-online','/api/metodos-pago','/api/bancos']);
 const rawId=env.QA62_FIXTURE_ID||'';
 const fixtureId=/^[1-9]\d{0,9}$/.test(rawId)&&Number(rawId)<missing?Number(rawId):null;
 if(rawId) assert(fixtureId!==null,'ID de fixture fuera de contrato');
 if(fixtureId){readPaths.add('/api/facturas/'+fixtureId);readPaths.add('/api/facturas/'+fixtureId+'/historial-envios');}
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  const localRead=u.origin===base&&['GET','HEAD','OPTIONS'].includes(method)&&(!u.pathname.startsWith('/api/')||readPaths.has(u.pathname)||/^(?:\/api\/)(?:tenant-context\/|permisos\/|sucursales\/|usuarios\/me|auth\/perfil)/.test(u.pathname));
  if(localRead||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  if(['GET','HEAD','OPTIONS'].includes(method)){await route.abort();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/facturas',createPath=path+'/'+missing+'/pagos';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'/'+missing,{maxRedirects:0}),401);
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
  assert(g.data.esAdministrador||g.data.permisos.includes('Facturacion:Ver'));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};


 const tag='QA62-'+env.GITHUB_RUN_ID,code='Q62'+env.GITHUB_RUN_ID.slice(-7);
 assert(/^QA62-[1-9][0-9]{5,15}$/.test(tag)&&String(m.data?.empresaId)===tenant&&tenant==='1');
 const permissions=['Ventas:Ver','Ventas:Crear','Ventas:Confirmar','Facturacion:Ver','Facturacion:Aplicar','Productos:Crear','Productos:Ver','Sucursales:Crear','Almacenes:Crear','Almacenes:Ver','Colores:Crear'];
 assert(permissions.every(p=>g.data.esAdministrador||g.data.permisos.includes(p)));
 const id=n=>Number.isInteger(n)&&n>0&&n<2147483647;
 const saveEvidence=()=>{evidence.stage=stage;writeFileSync(resolve(env.RUNNER_TEMP,'qa62-evidence.json'),JSON.stringify(evidence)+'\n');};
 const readSet=new Set(['/api/almacenes/tipos','/api/metodos-pago/activos']);
 const postSet=new Set(['/api/sucursales','/api/almacenes','/api/colores','/api/productos','/api/ventas']);
 const used=new Set();
 async function api(method,path,status,body,multipart=false) {
   assert(Date.parse(auth.data.expiraEn)-Date.now()>90000);
   assert((method==='GET'?readSet:postSet).has(path), 'Ruta no autorizada en arnés');
   assert(method==='GET'||method==='POST');
   if(method==='POST'){
      assert(!used.has(path)&&evidence.writes<7,'Escritura duplicada');
      used.add(path);evidence.pendingWrite=stage;saveEvidence();
   }
   const opt={method,headers,maxRedirects:0,maxRetries:0,timeout:40000};
   if(body)Object.assign(opt,multipart?{multipart:body}:{data:body});
   const r=await ctx.request.fetch(base+path,opt);
   if(r.status()!==status||r.headers()['x-solqaryn-environment']!=='QA'){
      console.error('QA62_FIXTURE_HTTP stage='+stage+' status='+r.status());
      throw Error('Respuesta QA inesperada');
   }
   const j=await r.json();assert(j.success===true&&j.data!==null&&j.data!==undefined);
   if(method==='POST'){evidence.writes++;delete evidence.pendingWrite;saveEvidence();}
   return j.data;
 }
 stage='sandbox-authority';
 const methods=await api('GET','/api/metodos-pago/activos',200);
 const cash=methods.filter(x=>x.activo===true&&/^efectivo$/i.test(x.tipo)&&!x.requiereBanco&&!x.requiereReferencia);
 assert(cash.length===1&&/^[a-z0-9_-]{1,32}$/i.test(cash[0].codigo));const method=cash[0].codigo;
 const types=await api('GET','/api/almacenes/tipos',200);const type=types[0]?.codigo;
 assert(typeof type==='string'&&type.length>0&&type.length<40);saveEvidence();
 stage='synthetic-branch';
 const br=await api('POST','/api/sucursales',201,{empresaId:1,codigo:code+'S',nombre:tag+' QA sucursal sintética',zonaHoraria:'America/Tegucigalpa'});
 assert(id(br.id)&&Number(br.empresaId)===1);evidence.branch=br.id;saveEvidence();
 stage='synthetic-warehouse';
 const wh=await api('POST','/api/almacenes',201,{sucursalId:br.id,codigo:code+'A',nombre:tag+' QA almacén sintético',tipo:type});
 assert(id(wh.id)&&wh.sucursalId===br.id);evidence.warehouse=wh.id;saveEvidence();
 stage='synthetic-color';
 const color=await api('POST','/api/colores',201,{nombre:tag+' QA color sintético',codigoVisual:'#355C7D'});
 assert(id(color.id));evidence.color=color.id;saveEvidence();
 stage='inventario-sintetico';
 const sku=code+'P',product=await api('POST','/api/productos',201,{Nombre:tag+' QA producto sintético, no comercial',Descripcion:'Fixture sintético de QA-UI-01 lote 62; no comercial',AlmacenInicialId:String(wh.id),Cantidad:'1',Costo:'1',Precio:'10',UmbralStockBajo:'0','Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'1','Variantes[0].Costo':'1','Variantes[0].Precio':'10','Variantes[0].UmbralStockBajo':'0','Variantes[0].Activo':'true'},true);
 assert(id(product.id)&&product.nombre.startsWith(tag));evidence.product=product.id;saveEvidence();
 const variantsPath='/api/productos/'+product.id+'/variantes';readSet.add(variantsPath);
 const variants=await api('GET',variantsPath,200),own=variants.filter(x=>x.sku===sku&&x.productoId===product.id&&x.activo===true);
 assert(own.length===1&&id(own[0].id));evidence.variant=own[0].id;saveEvidence();mark('INVENTARIO_SINTETICO');
 stage='synthetic-sale';
 const sale=await api('POST','/api/ventas',201,{clienteNombre:tag+' Cliente ficticio',metodoPago:method,estadoPago:'Pendiente',notas:tag+' dato de prueba sin efectos externos',envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',detalles:[{productoId:product.id,productoVarianteId:own[0].id,cantidad:1,precioUnitario:10}]});
 assert(id(sale.id)&&sale.clienteNombre.startsWith(tag)&&sale.estado==='Borrador'&&sale.estadoPago==='Pendiente');
 evidence.sale=sale.id;saveEvidence();
 stage='commercial-invoice-only';const confirm='/api/ventas/'+sale.id+'/confirmar';postSet.add(confirm);
 const confirmed=await api('POST',confirm,200);
 assert(confirmed.id===sale.id&&confirmed.estado==='Confirmada'&&confirmed.clienteNombre===sale.clienteNombre);
 const bySale='/api/facturas/venta/'+sale.id;readSet.add(bySale);
 const invoice=await api('GET',bySale,200);
 assert(id(invoice.id)&&invoice.ventaId===sale.id&&invoice.clienteNombre===sale.clienteNombre&&invoice.detalles.length===1&&
  invoice.detalles[0].productoId===product.id&&invoice.totalPagado===0&&invoice.total===invoice.saldoPendiente&&invoice.saldoPendiente>1&&invoice.cobroIdempotente===true);
 evidence.invoice=invoice.id;saveEvidence();mark('INTERNAL_INVOICE');
 stage='synthetic-manual-payment';
 const payPath='/api/facturas/'+invoice.id+'/pagos';postSet.add(payPath);
 const paid=await api('POST',payPath,200,{monto:1,metodoPago:method,saldoEsperado:invoice.saldoPendiente,
  claveIdempotencia:crypto.randomUUID(),observaciones:tag+' prueba manual de QA; no recibido'});
 assert(paid.id===invoice.id&&paid.pagos.length===1&&id(paid.pagos[0].id)&&paid.pagos[0].monto===1&&paid.pagos[0].anulado===false&&paid.totalPagado===1&&
    Math.round(paid.saldoPendiente*100)===Math.round(invoice.saldoPendiente*100)-100);
 evidence.payment=paid.pagos[0].id;saveEvidence();mark('SYNTHETIC_MANUAL_PAYMENT');
 stage='readback';
 const getPath='/api/facturas/'+invoice.id;readSet.add(getPath);readPaths.add(getPath);
 const readback=await api('GET',getPath,200);
 assert(readback.id===invoice.id&&readback.total===paid.total&&readback.totalPagado===1&&readback.saldoPendiente===paid.saldoPendiente&&
        readback.pagos.length===1&&readback.pagos[0].id===evidence.payment);
 mark('POPULATED_API_READBACK');
 stage='populated-browser';
 const geometry=async loc=>{for(const width of widths){await page.setViewportSize({width,height:900});await expect(loc).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);}};
 await page.goto(base+'/facturas/'+invoice.id,{waitUntil:'domcontentloaded'});await geometry(page.locator('p.numero').filter({hasText:readback.numeroFactura}));
 await page.goto(base+'/facturas/'+invoice.id+'/pagos',{waitUntil:'domcontentloaded'});await geometry(page.getByRole('heading',{name:'Pagos de '+readback.numeroFactura,exact:true}));
 const row=page.getByRole('button',{name:'Ver pago '+evidence.payment,exact:true});await expect(row).toBeVisible();
 const after=await api('GET',getPath,200);assert.deepEqual(after,readback);
 assert(evidence.writes===7&&evidence.unexpectedWrites===0);mark('POPULATED_BROWSER_READBACK');
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result='PASS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-lote62-factura-sintetica\.mjs:(\d+):\d+/);evidence.failureLine=frame?Number(frame[1]):null;
 console.error('QA62_FAILURE_STAGE='+stage+' line='+(evidence.failureLine??'unknown')+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa62-evidence.json'),JSON.stringify(evidence)+'\n');}
