import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/recepciones-compra';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 55 datos sinteticos empresa 1');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&env.QA_LIVE_TENANT==='1');
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa55-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QA55_FIXTURE_'+n+'=PASS');};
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
 const createPath='/recepciones-compra/nueva';
 stage='anonymous';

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
  assert(['Ver','Crear','Editar'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Compras:'+a)));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};


 const run=env.GITHUB_RUN_ID;
 assert(/^\d{8,18}$/.test(run));
 const tag='QA55-'+run, code='Q55'+run.slice(-7), manifest={run,head:env.GITHUB_SHA,tenant:1,tag,orders:[],writes:0,result:'FAIL'};
 const file=resolve(env.RUNNER_TEMP,'qa55-synthetic-manifest.json');
 const checkpoint=()=>writeFileSync(file,JSON.stringify(manifest)+'\n',{mode:0o600});
 const id=x=>Number.isSafeInteger(x)&&x>0&&x<=2147483647;
 const needPerm=['Compras:Ver','Compras:Crear','Compras:Confirmar','Compras:Aprobar','Proveedores:Crear','Colores:Crear','Productos:Crear','Productos:Ver','Sucursales:Crear','Almacenes:Crear','Almacenes:Ver'];
 assert(needPerm.every(x=>g.data.esAdministrador||g.data.permisos.includes(x)));
 const expire=Date.parse(auth.data.expiraEn);assert(expire-Date.now()>300000);
 const safeApi=async(method,path,code,body,key)=>{
   assert(['GET','POST'].includes(method)&&/^\/api\/(?:sucursales|almacenes|proveedores|colores|productos|ordenes-compra|recepciones-compra)(?:[/?]|$)/.test(path));
   if(method==='POST')assert(/^\/api\/(?:sucursales|almacenes|proveedores|colores|productos|ordenes-compra|recepciones-compra|ordenes-compra\/\d+\/(?:enviar-aprobacion|aprobar))$/.test(path));
   const opt={method,headers:{...headers,...(key?{'Idempotency-Key':key}:{})},maxRedirects:0,maxRetries:0,timeout:40000};
   if(body)Object.assign(opt,path==='/api/productos'?{multipart:body}:{data:body});
   const r=await ctx.request.fetch(base+path,opt);
   if(r.status()!==code||r.headers()['x-solqaryn-environment']!=='QA'){console.error('QA55_SYNTHETIC_HTTP stage='+stage+' status='+r.status());throw Error('Unexpected QA response');}
   if(method==='POST'){manifest.writes++;checkpoint();}
   const j=await r.json();assert(j.success===true&&j.data!==null&&j.data!==undefined);return j.data;
 };
 try{
   stage='verify-empty-test-scope';
   const [oldOrders,oldReceipts,types]=await Promise.all([safeApi('GET','/api/ordenes-compra?estado=Aprobada&page=1&pageSize=100',200),safeApi('GET',endpoint+'?page=1&pageSize=20',200),safeApi('GET','/api/almacenes/tipos',200)]);
   assert(oldOrders.totalCount===0&&oldReceipts.totalCount===0&&Array.isArray(types)&&types.length>0);
   const warehouseType=types[0].codigo;assert(typeof warehouseType==='string'&&warehouseType.length>0&&warehouseType.length<40);
   checkpoint();
   stage='synthetic-branch';const branch=await safeApi('POST','/api/sucursales',201,{empresaId:1,codigo:code+'S',nombre:tag+' Sucursal de prueba',zonaHoraria:'America/Tegucigalpa'});assert(id(branch.id)&&Number(branch.empresaId)===1);manifest.branch=branch.id;checkpoint();
   stage='synthetic-warehouse';const warehouse=await safeApi('POST','/api/almacenes',201,{sucursalId:branch.id,codigo:code+'A',nombre:tag+' Almacén de prueba',tipo:warehouseType});assert(id(warehouse.id)&&warehouse.sucursalId===branch.id);manifest.warehouse=warehouse.id;checkpoint();
   stage='synthetic-supplier';const supplier=await safeApi('POST','/api/proveedores',201,{nombre:tag+' Proveedor sintético',correo:'qa55@example.invalid'});assert(id(supplier.id));manifest.provider=supplier.id;checkpoint();
   stage='synthetic-color';const color=await safeApi('POST','/api/colores',201,{nombre:tag+' Color de prueba',codigoVisual:'#355C7D'});assert(id(color.id));manifest.color=color.id;checkpoint();
   stage='synthetic-product';const sku=code+'P';
   const product=await safeApi('POST','/api/productos',201,{Nombre:tag+' Producto sintético',Descripcion:'Dato sintético para QA-UI-01 lote 55, empresa de pruebas',AlmacenInicialId:String(warehouse.id),Cantidad:'0',Costo:'100',Precio:'180',UmbralStockBajo:'1','Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'0','Variantes[0].Costo':'100','Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'});
   assert(id(product.id));manifest.product=product.id;checkpoint();
   const variants=await safeApi('GET','/api/productos/'+product.id+'/variantes',200);const allowed=variants.filter(v=>v.productoId===product.id&&v.sku===sku&&v.activo===true);assert(allowed.length===1&&id(allowed[0].id));const variant=allowed[0].id;
   const due=new Date(Date.now()+7*86400000).toISOString();
   for(let i=1;i<=101;i++){
     assert(Date.now()<expire-90000);
     const note=tag+' orden sintética '+String(i).padStart(3,'0');
     stage='order-create-'+i;const order=await safeApi('POST','/api/ordenes-compra',201,{proveedorId:supplier.id,moneda:'HNL',observaciones:note,fechaEsperadaUtc:due,detalles:[{productoId:product.id,productoVarianteId:variant,cantidadOrdenada:4,precioUnitario:100,descuento:0,impuesto:0}]},tag+'-OC-'+i);
     assert(id(order.id)&&order.proveedorId===supplier.id);const item={id:order.id,stage:'created'};manifest.orders.push(item);checkpoint();
     stage='order-submit-'+i;const sent=await safeApi('POST','/api/ordenes-compra/'+order.id+'/enviar-aprobacion',200);assert(sent.id===order.id);item.stage='submitted';checkpoint();
     stage='order-approve-'+i;const approved=await safeApi('POST','/api/ordenes-compra/'+order.id+'/aprobar',200);
     assert(approved.id===order.id&&[3,'Aprobada'].includes(approved.estado)&&approved.detalles.length===1&&id(approved.detalles[0].id));item.stage='approved';checkpoint();
     if(i===1){
       stage='draft-receipt';const receipt=await safeApi('POST',endpoint,201,{ordenCompraId:order.id,observaciones:tag+' recepción borrador, sin confirmar',detalles:[{ordenCompraDetalleId:approved.detalles[0].id,almacenId:warehouse.id,ubicacionAlmacenId:null,cantidadRecibida:1,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]},tag+'-RC');
       assert(id(receipt.id)&&receipt.ordenCompraId===order.id&&[1,'Borrador'].includes(receipt.estado));manifest.receipt=receipt.id;checkpoint();
       const rr=await safeApi('GET',endpoint+'/'+receipt.id,200);assert(rr.id===receipt.id&&rr.ordenCompraId===order.id&&rr.observaciones.includes(tag));
     }
     if(i%20===0)console.log('QA55_SYNTHETIC_APPROVED='+i);
     await new Promise(ok=>setTimeout(ok,550));
   }
   stage='page-two-and-balance';
   const second=await safeApi('GET','/api/ordenes-compra?estado=Aprobada&page=2&pageSize=100&sortBy=numero&sortDirection=desc',200);
   assert(second.page===2&&second.totalCount===101&&second.items.length===1&&manifest.orders.some(o=>o.id===second.items[0].id));
   const saldo=await safeApi('GET',endpoint+'/ordenes/'+second.items[0].id+'/saldo',200);
   assert(saldo.ordenCompraId===second.items[0].id&&!saldo.completa&&saldo.lineas.some(x=>x.cantidadPendiente>0));
   assert(evidence.unexpectedWrites===0);
   manifest.result='PASS';checkpoint();console.log('QA55_SYNTHETIC_READY=PASS approved=101 draft_receipts=1 tenant=1');
 }finally{checkpoint();}
 stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await ctx.close();
}catch(e){console.error('QA55_SYNTHETIC_STOP stage='+stage+' class='+e.name);process.exitCode=1;}
finally{await browser.close();}
