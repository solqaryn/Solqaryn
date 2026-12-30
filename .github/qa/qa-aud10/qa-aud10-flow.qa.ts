import {test,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {ensureSeedAdminTenantMembershipForCi} from './tenant-bootstrap';
const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200',root='solqarynqa.cloud';
if(process.env.SOLQARYN_P1_API_FIXTURE!=='1'||process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||process.env.ConnectionStrings__DefaultConnection!=='Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;')throw Error('QA local only');
const req=createRequire(resolve('package.json'));
const {dispatch}=req('./server/public-edge.js'),{dispatchJourneyApi}=req('./server/public-journey-api.js');
const binding={...req('./server/hosting-publication-binding.js').QA,apiUpstream:api};
const dist=resolve('dist/solqaryn-public-qa/browser'), out=resolve(process.env.RUNNER_TEMP!,'qa-aud10-flow');
const entities=[{id:1,k:'A',slug:'aud10-local-a',host:'aud10-a.example.com',price:100},{id:2,k:'B',slug:'aud10-local-b',host:'aud10-b.example.com',price:230}];
const customHosts=entities.map(e=>e.host);
const name=(e:typeof entities[number])=>'QA AUD10 LOCAL PRODUCTO '+e.k;
const sku=(e:typeof entities[number])=>'AUD10LOCAL-'+e.k;
const sql=(q:string)=>execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',q],{env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();
const report:any={scope:'isolated-local-real-API-browser-mysql',sha:process.env.GITHUB_SHA,result:'FAIL',events:[],addressModes:[],negatives:0};
async function localFetch(url:URL,o:RequestInit){if(new URL(url).origin!==api)throw Error('outside local API');return fetch(url,o);}
function modeRoutes(e:typeof entities[number]){return [['slug','https://'+root,'/'+e.slug],['subdominio','https://'+e.slug+'.'+root,''],['dominio','https://'+e.host,'']];}
async function attachPublic(ctx:any,origin:string,allowOrder=false){ctx.setDefaultTimeout(30000);ctx.setDefaultNavigationTimeout(45000);await ctx.route('**/*',async rt=>{
      const r=rt.request(),u=new URL(r.url());if(u.origin!==origin)return rt.abort('blockedbyclient');
      const input={headers:{...r.headers(),host:u.hostname},method:r.method(),path:u.pathname,query:Object.fromEntries(u.searchParams)};
      if(u.pathname==='/servicio-publicacion-direccion'){const v=await dispatch(input,{binding,customHosts,fetchImpl:localFetch});return rt.fulfill({status:v.status,contentType:'application/json',body:JSON.stringify(v)});}
      if(u.pathname.startsWith('/servicio-publico/')){
       const op=u.pathname.slice('/servicio-publico/'.length);
       if(r.method()!=='GET'&&!(r.method()==='POST'&&['catalogo/productos/contexto','catalogo/checkout/validar','cuenta/registrar','cuenta/acceso','cuenta/logout','cuenta/pedidos/checkout'].includes(op)))return rt.abort('blockedbyclient');
       if(op==='cuenta/pedidos/checkout'&&(!allowOrder||r.method()!=='POST'))return rt.abort('blockedbyclient');
       const v=await dispatchJourneyApi({...input,query:{...input.query,operacion:op},body:r.method()==='POST'?r.postDataJSON():undefined},{binding,customHosts,fetchImpl:localFetch});
       return rt.fulfill({status:v.status,contentType:'application/json',body:JSON.stringify(v.body)});
      }
      if(u.pathname.startsWith('/api/')||r.method()!=='GET')return rt.fulfill({status:404});
      const f=resolve(dist,'.'+u.pathname);if(f!==dist&&!f.startsWith(dist+'/'))return rt.fulfill({status:404});
      if(await stat(f).then(s=>s.isFile(),()=>false)){const m:Record<string,string>={'.js':'application/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.svg':'image/svg+xml'};return rt.fulfill({status:200,contentType:m[extname(f)]||'application/octet-stream',body:await readFile(f)});}
      const v=await dispatch(input,{binding,customHosts,fetchImpl:localFetch});return rt.fulfill({status:v.status,contentType:'text/html',body:v.status===200?await readFile(resolve(dist,'index.html')):''});
     });}
async function attachErp(ctx:any){ctx.setDefaultTimeout(30000);ctx.setDefaultNavigationTimeout(45000);await ctx.route('**/*',(rt:any)=>{const u=new URL(rt.request().url());return [front,api,'http://localhost:5005'].includes(u.origin)||['blob:','data:'].includes(u.protocol)?rt.continue():rt.abort('blockedbyclient');});}
async function prepareCheckoutFixture(){
  const auth=await fetch(api+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nombreUsuario:process.env.SeedAdmin__Username,password:process.env.SeedAdmin__Password,accesoDirecto:true})});
  expect(auth.status,'plataforma fixture login').toBe(200);const session=(await auth.json()).data;expect(session.sesionPlataforma).toBe(true);expect(session.empresaEntradaId??null).toBeNull();
  async function authorized(path:string,method='GET',body?:unknown){
    const res=await fetch(api+path,{method,headers:{authorization:'Bearer '+session.token,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    expect(res.status,path+' '+method).toBe(200);const j=await res.json();expect(j.success,path).toBe(true);return j.data;
  }
  console.log('QA_AUD10_FLOW_STAGE=PLATFORM_LOGIN_PASS');
  const source=await authorized('/geografia/plataforma/fuentes','POST',{proveedor:'Fixture sintético QA AUD10 CI',version:'1',documento:'AUD10 local, no normativo',licencia:'Prueba interna',sha256:'d'.repeat(64)});
  expect(Number.isInteger(source.id)&&source.id>0).toBe(true);
  async function reference(type:string,codigo:string,nombre:string|null){
    const items=(await authorized('/geografia/plataforma/referencias/'+type+'?buscar='+encodeURIComponent(codigo)+'&activo=true&pagina=1&tamano=25')).items;
    const exact=items.filter((x:any)=>x.codigo===codigo);expect(exact.length).toBeLessThanOrEqual(1);
    if(exact.length)return exact[0].id;
    return (await authorized('/geografia/plataforma/referencias/'+type,'POST',{codigo,nombre,fuenteId:source.id,revision:null})).id;
  }
  const region=await reference('Region','029','Región QA'),prefix=await reference('Prefijo','77',null),language=await reference('Idioma','en','Inglés'),currency=await reference('Moneda','HNL','Lempira'),zone=await reference('ZonaHoraria','America/Tegucigalpa','Tegucigalpa');
  const link=(i:number)=>({referenciaId:i,fuenteId:source.id});
  const country=await authorized('/geografia/plataforma/paises','POST',{isoAlfa2:'XX',isoAlfa3:'XXX',nombre:'País AUD10 local',regionId:region,fuenteId:source.id,revision:null,prefijos:[link(prefix)],idiomas:[link(language)],monedas:[link(currency)],zonasHorarias:[link(zone)]});
  const rule=await authorized('/geografia/telefonia/plataforma','POST',{paisId:country.pais.id,prefijoId:prefix,fuenteId:source.id,rangos:[{prefijoNacional:'2',longitudMin:8,longitudMax:8,troncal:null}]});
  const active=await authorized('/geografia/telefonia/plataforma/'+rule.regla.id+'/activar','PATCH',{revision:rule.regla.revision});
  expect(active.activa).toBe(true);
  console.log('QA_AUD10_FLOW_STAGE=PHONE_FIXTURE_PASS');
  const phone=active.regla.id;expect(Number.isInteger(phone)&&phone>0).toBe(true);
  sql("UPDATE ConfigEmpresas SET WhatsAppE164='+7721234567',WhatsAppReglaId="+phone+",Version=Version+1 WHERE EmpresaId=1");
  expect(sql("SELECT COUNT(*) FROM ConfigEmpresas WHERE EmpresaId=1 AND WhatsAppReglaId="+phone)).toBe('1');
  return{phone,syntheticNumber:'21234567'};
}
const endpoint=(r:any)=>new URL(r.url()).pathname.replace(/^\/api(?=\/)/,'');
const unwrap=async(r:any,label:string,status=200)=>{expect(r.status(),label).toBe(status);const j=await r.json();expect(j.success,label).toBe(true);return j.data;};
const cents=(n:number)=>Math.round(n*100);
async function checkoutAtPublic(p:any,origin:string,base:string,fixture:any,phone:number,number:string,buyer:string,email:string){
 await p.goto(origin+base+'/productos');const card=p.locator('article.product-card').filter({hasText:fixture.productName});await expect(card).toHaveCount(1);
 await card.getByRole('link',{name:'Ver producto',exact:true}).click();await expect(p.getByRole('heading',{name:fixture.productName,exact:true})).toBeVisible();await p.locator('.add-main').click();
 await p.goto(origin+base+'/carrito');await expect(p.getByRole('heading',{name:fixture.productName,exact:true})).toBeVisible();await p.getByRole('link',{name:/continuar (?:con la compra|al checkout)/i}).click();
 await p.waitForURL(u=>u.origin===origin&&u.pathname===base+'/checkout');
 await p.locator('[formcontrolname="nombre"]').fill(buyer);await p.locator('[formcontrolname="correo"]').fill(email);await p.locator('[formcontrolname="telefono"]').fill(number);
 const selector=p.locator('app-telefono-regla-selector');await selector.getByLabel('Buscar país o prefijo').fill('XX');await selector.getByLabel('Buscar país o prefijo').press('Enter');
 const rule=selector.getByLabel('Regla vigente');await expect(rule.locator('option[value="'+phone+'"]')).toHaveCount(1);await rule.selectOption(String(phone));await expect(rule).toHaveValue(String(phone));
 for(const [field,value] of Object.entries({departamento:'QA Departamento',ciudad:'QA Ciudad',zona:'QA Zona',modalidad:'Entrega'}))await p.locator('[formcontrolname="'+field+'"]').fill(value);
 // Hold only this local quote request to test the pending-state contract before letting the real gateway/API resolve it.
 let release!:()=>void,started=false;const gate=new Promise<void>(r=>release=r);
 const quoteRoute=(u:URL)=>u.origin===origin&&u.pathname==='/servicio-publico/catalogo/checkout/validar';
 const handleQuote=async(rt:any)=>{if(rt.request().method()!=='POST')return rt.fallback();started=true;await gate;await rt.fallback();};
 await p.route(quoteRoute,handleQuote);
 const quoteResponse=p.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/catalogo/checkout/validar'&&r.request().method()==='POST');
 try{
  await p.getByRole('button',{name:'Actualizar costo de envío'}).click();
  await expect.poll(()=>started).toBe(true);await expect(p.getByText('Actualizando precios, existencias y envío…',{exact:true})).toBeVisible();
  await expect(rule).toHaveValue(String(phone));await expect(p.locator('.summary-lines')).toHaveCount(0);await expect(p.locator('.totals')).toHaveCount(0);await expect(p.locator('[formcontrolname="departamento"]')).toBeDisabled();await expect(p.getByRole('button',{name:'Preparar pedido por WhatsApp'})).toHaveCount(0);await expect(p.getByRole('button',{name:'Registrar pedido',exact:true})).toHaveCount(0);
 }finally{release();}
 const quote=await unwrap(await quoteResponse,'checkout quote');await p.unroute(quoteRoute,handleQuote);
 expect(quote.lineas).toHaveLength(1);expect(quote.lineas[0].productoId).toBe(fixture.product);expect(quote.lineas[0].productoVarianteId).toBe(fixture.variant);expect(quote.lineas[0].unidades).toBe(1);expect(cents(quote.lineas[0].precioUnitario)).toBe(cents(fixture.price));expect(cents(quote.costoEnvio)).toBe(cents(fixture.shipping));expect(quote.huellaFiscal).toMatch(/^[a-f0-9]{64}$/);
 await expect(rule).toHaveValue(String(phone));await expect(p.locator('[formcontrolname="telefono"]')).toHaveValue(number);await expect(p.locator('[formcontrolname="departamento"]')).toBeEnabled();
 console.log('QA_AUD10_CHECKOUT_REQUOTE_PRESERVES_PHONE_AND_FAILS_CLOSED=PASS');
 console.log('QA_AUD10_FLOW_STAGE=SHIPPING_QUOTE_AND_PHONE_PASS');
 await p.getByRole('button',{name:'Preparar pedido por WhatsApp'}).click();
 if(await p.locator('.inline-error').isVisible()){const error=await p.locator('.inline-error').innerText();throw Error('Checkout preparation: '+error);}
 await expect(p.getByRole('button',{name:'Registrar pedido',exact:true})).toBeEnabled();
 const orderResponse=p.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/pedidos/checkout'&&r.request().method()==='POST');await p.getByRole('button',{name:'Registrar pedido',exact:true}).click();
 const observed=await orderResponse;expect(Boolean(observed.request().headers()['x-storefront-session'])).toBe(true);const payload=observed.request().postDataJSON();expect(payload.huellaFiscalEsperada).toBe(quote.huellaFiscal);expect(payload.checkout.items[0].productoVarianteId).toBe(fixture.variant);
 const order=await unwrap(observed,'public order',201);expect(Number.isInteger(order.id)&&order.id>0).toBe(true);expect(order.estado).toBe('Borrador');expect(cents(order.total)).toBe(cents(quote.total));
 // Never open WhatsApp or any external URL; this button navigates internally.
 const receiptResponse=p.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/pedidos/checkout/'+order.id&&r.request().method()==='GET');await p.getByRole('button',{name:'Ver pedido registrado'}).click();const receipt=await unwrap(await receiptResponse,'public receipt');expect(receipt.id).toBe(order.id);expect(cents(receipt.total)).toBe(cents(order.total));await expect(p.getByRole('heading',{name:'Tu pedido quedó registrado'})).toBeVisible();
 await p.screenshot({path:resolve(out,'A-checkout-receipt.png'),fullPage:true});
 return{order:order.id,total:order.total,buyer,mail:email};
}
async function directLogin(p:any,username:string,empresa:number){
 const response=p.waitForResponse((r:any)=>endpoint(r)==='/auth/login'&&r.request().method()==='POST');
 await p.goto(front+'/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(username);await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD);await p.locator('button[type="submit"]').click();
 const auth=await unwrap(await response,'ERP direct login');expect(auth.sesionPlataforma??false).toBe(false);if(auth.empresaEntradaId!==null&&auth.empresaEntradaId!==undefined)expect(auth.empresaEntradaId).toBe(empresa);const scope=await fetch(api+'/tenant-context/'+empresa,{headers:{authorization:'Bearer '+auth.token,'X-Empresa-Id':String(empresa)}});expect(scope.status).toBe(200);expect((await scope.json()).data.empresaId).toBe(empresa);
 await p.waitForURL((u:URL)=>u.origin===front&&u.pathname==='/dashboard',{timeout:45000});await expect(p.locator('app-tenant-selector')).toHaveCount(0);
 return auth.token;
}
async function erpFlow(p:any,fixture:any,order:any){
 const orderPath='/pedidos-venta/'+order.order;await p.goto(front+orderPath);await expect(p.getByRole('heading',{name:'Pedido PED-'+order.order,exact:true})).toBeVisible();
 await p.getByLabel('Almacén ID',{exact:true}).fill(String(fixture.warehouse));await p.getByLabel('Cantidad',{exact:true}).fill('1');await p.getByRole('button',{name:'Confirmar y reservar',exact:true}).click();const confirmation=p.getByRole('dialog');await expect(confirmation).toContainText('Se reservarán las existencias');const c=p.waitForResponse((r:any)=>endpoint(r)===orderPath+'/confirmar'&&r.request().method()==='POST');await confirmation.getByRole('button',{name:'Confirmar y reservar',exact:true}).click();
 const confirmed=await unwrap(await c,'confirm and reserve');expect(confirmed.id).toBe(order.order);expect([2,'Confirmado']).toContain(confirmed.estado);
 await p.screenshot({path:resolve(out,'A-reserved.png'),fullPage:true});
 expect(sql("SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId=1 AND ProductoVarianteId="+fixture.variant+" AND StockFisico=3 AND StockReservado=1")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Facturas WHERE EmpresaId=1")).toBe('0');
 await p.locator('app-metodo-pago-select mat-select').click();await p.getByRole('option',{name:fixture.methodName,exact:true}).click();await p.getByRole('button',{name:'Facturar pedido',exact:true}).click();await expect(p.getByRole('dialog')).toContainText('No se efectuará ningún cobro');
 const f=p.waitForResponse((r:any)=>endpoint(r)===orderPath+'/facturar'&&r.request().method()==='POST');await p.getByRole('button',{name:'Emitir factura',exact:true}).click();const invoice=await unwrap(await f,'issue invoice');expect(Number.isInteger(invoice.facturaId)&&invoice.facturaId>0).toBe(true);expect(cents(invoice.total)).toBe(cents(order.total));await expect(p.getByRole('heading',{name:'Pedido facturado',exact:true})).toBeVisible();await p.screenshot({path:resolve(out,'A-invoiced.png'),fullPage:true});
 expect(sql("SELECT COUNT(*) FROM Facturas WHERE Id="+invoice.facturaId+" AND EmpresaId=1 AND TotalPagado=0 AND SaldoPendiente=Total")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId=1 AND ProductoVarianteId="+fixture.variant+" AND StockFisico=2 AND StockReservado=0")).toBe('1');
 const payments='/facturas/'+invoice.facturaId+'/pagos';await p.goto(front+payments);await expect(p.getByRole('heading',{name:/^Pagos de /})).toBeVisible();
 const amount=25;expect(order.total).toBeGreaterThan(amount);const form=p.locator('mat-card.formulario').filter({has:p.getByRole('heading',{name:'Registrar pago',exact:true})});
 await form.locator('mat-select').first().click();await p.getByRole('option',{name:fixture.methodName,exact:true}).click();await form.locator('input[type="number"]').fill(String(amount));await form.locator('input[maxlength="120"]').fill('AUD10-LOCAL-'+process.env.GITHUB_RUN_ID);
 const button=form.getByRole('button',{name:'Registrar pago',exact:true});await expect(button).toBeEnabled();
 // Confirm mutation in the UI, then drop only the successful local API response.
 let posts=0,key='',paidId=0,failed=false;
 await p.route((u:URL)=>u.origin===api&&endpoint({url:()=>u.href})===payments||u.origin==='http://localhost:5005'&&endpoint({url:()=>u.href})===payments,async(rt:any)=>{
   if(rt.request().method()!=='POST')return rt.continue();
   posts++;try{
    const b=rt.request().postDataJSON();expect(b.monto).toBe(amount);expect(cents(b.saldoEsperado)).toBe(cents(order.total));key=b.claveIdempotencia;expect(key).toMatch(/^[a-f0-9-]{36}$/i);
    const res=await rt.fetch({maxRetries:0,maxRedirects:0,timeout:45000});const result=await unwrap(res,'internal payment');expect(result.id).toBe(invoice.facturaId);expect(cents(result.totalPagado)).toBe(cents(amount));expect(cents(result.saldoPendiente)).toBe(cents(order.total-amount));expect(result.pagos).toHaveLength(1);paidId=result.pagos[0].id;
   }catch{failed=true;}await rt.abort('failed');
 });
 await button.click();
 // The current component has a confirmation dialogue; accept only its exact payment button if shown.
 const dialog=p.getByRole('dialog');await expect(dialog).toContainText('Confirmar cobro');await dialog.getByRole('button',{name:'Registrar cobro',exact:true}).click();
 await expect.poll(()=>paidId>0||failed,{timeout:60000}).toBe(true);expect(failed).toBe(false);expect(posts).toBe(1);
 const recover=p.waitForResponse((r:any)=>endpoint(r)===payments+'/recuperar'&&r.request().method()==='POST',{timeout:60000});await p.reload();const recoveredResponse=await recover;expect(recoveredResponse.request().postDataJSON().claveIdempotencia).toBe(key);const restored=await unwrap(recoveredResponse,'recover same payment');expect(restored.id).toBe(invoice.facturaId);expect(restored.pagos).toHaveLength(1);expect(restored.pagos[0].id).toBe(paidId);expect(cents(restored.totalPagado)).toBe(cents(amount));expect(cents(restored.saldoPendiente)).toBe(cents(order.total-amount));expect(posts).toBe(1);await p.screenshot({path:resolve(out,'A-payment-recovered.png'),fullPage:true});
 return{invoice:invoice.facturaId,payment:paidId,total:order.total,paid:amount};
}
test('AUD10 recorrido comercial único con MySQL descartable A/B',async({browser})=>{
 test.setTimeout(600000);await mkdir(out,{recursive:true});
 ensureSeedAdminTenantMembershipForCi('1');ensureSeedAdminTenantMembershipForCi('2');
 const ids:Record<string,number>={};
 for(const e of entities){
  expect(sql("SELECT COUNT(*) FROM Empresas WHERE Id="+e.id+" AND Activa=1 AND Eliminado=0")).toBe('1');
  expect(sql("SELECT COUNT(*) FROM TiendasPublicadas WHERE EmpresaId="+e.id)).toBe('0');
  expect(sql("SELECT COUNT(*) FROM Productos WHERE EmpresaId="+e.id+" AND Nombre='"+name(e)+"'")).toBe('0');
  const statements=[
   "START TRANSACTION",
   "UPDATE Empresas SET Nombre='QA AUD10 LOCAL EMPRESA "+e.k+"',FechaActualizacion=UTC_TIMESTAMP() WHERE Id="+e.id+" AND Activa=1 AND Eliminado=0",
   "INSERT INTO TiendasPublicadas(EmpresaId,Slug,Publicada,SlugAutorizado,SubdominioAutorizado,DominioPropioAutorizado,SlugHabilitado,SubdominioHabilitado,DominioPropioHabilitado,DominioPropio,DominioProveedorVerificado,DominioVerificadoUtc,DominioValidoHastaUtc,Principal,Version) VALUES("+e.id+",'"+e.slug+"',1,1,1,1,1,1,1,'"+e.host+"','vercel-qa',UTC_TIMESTAMP()-INTERVAL 1 MINUTE,UTC_TIMESTAMP()+INTERVAL 1 HOUR,'slug',REPLACE(UUID(),'-',''))",
   "INSERT INTO Categorias(EmpresaId,Nombre,Activa,Eliminada,FechaCreacion,FechaActualizacion) VALUES("+e.id+",'QA AUD10 LOCAL CATEGORIA "+e.k+"',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @c=LAST_INSERT_ID()",
   "INSERT INTO Sucursales(EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion) VALUES("+e.id+",'"+sku(e)+"S','QA AUD10 LOCAL SUCURSAL "+e.k+"',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @s=LAST_INSERT_ID()",
   "INSERT INTO Almacenes(SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES(@s,'"+sku(e)+"W','QA AUD10 LOCAL ALMACEN "+e.k+"',1,1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @w=LAST_INSERT_ID()",
   "INSERT INTO Productos(EmpresaId,CategoriaId,Nombre,Marca,Modelo,Descripcion,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion) VALUES("+e.id+",@c,'"+name(e)+"','','','QA sintético aislado',1,3,30,"+e.price+",1,1,1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @p=LAST_INSERT_ID()",
   "INSERT INTO ProductoVariantes(EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES("+e.id+",@p,'"+sku(e)+"',3,1,30,"+e.price+",1,0,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @v=LAST_INSERT_ID()",
   "INSERT INTO ExistenciasVariante(EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion) VALUES("+e.id+",@v,@w,3,0,0,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())","COMMIT","SELECT @p"
  ]; const id=Number(sql(statements.join(';')+';'));expect(Number.isSafeInteger(id)&&id>0).toBe(true);ids[e.k]=id;
 }

 try{
  const {phone,syntheticNumber}=await prepareCheckoutFixture();
  const e=entities[0],variant=Number(sql("SELECT Id FROM ProductoVariantes WHERE EmpresaId=1 AND Sku='"+sku(e)+"'")),warehouse=Number(sql("SELECT a.Id FROM Almacenes a JOIN Sucursales s ON s.Id=a.SucursalId WHERE s.EmpresaId=1 AND a.Codigo='"+sku(e)+"W'"));
  expect([variant,warehouse].every(x=>Number.isSafeInteger(x)&&x>0)).toBe(true);
  const method=sql("SELECT CONCAT(Codigo,'|',Nombre) FROM MetodosPago WHERE EmpresaId=1 AND Tipo='Efectivo' AND Activo=1 AND Eliminado=0 ORDER BY Orden,Id LIMIT 1").split('|');
  expect(method).toHaveLength(2);expect(method.every(x=>x.length>0)).toBe(true);
  const shipping=37.25;
  sql("START TRANSACTION; INSERT INTO CostosEnvio(EmpresaId,Nombre,Departamento,Ciudad,Zona,Modalidad,Monto,Prioridad,EsPredeterminado,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES(1,'QA AUD10 LOCAL tarifa','QA Departamento','QA Ciudad','QA Zona','Entrega',37.25,0,0,1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP()); COMMIT;");
  const policy=sql("SELECT Metodo FROM PoliticasCosteoInventario WHERE EmpresaId=1 AND VigenteHastaUtc IS NULL");
  if(policy==='')sql("INSERT INTO PoliticasCosteoInventario(EmpresaId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion) VALUES(1,2,UTC_TIMESTAMP()-INTERVAL 1 HOUR,'Apertura sintética CI AUD10',UTC_TIMESTAMP(),UTC_TIMESTAMP());");
  const fifo=sql("SELECT Metodo FROM PoliticasCosteoInventario WHERE EmpresaId=1 AND VigenteHastaUtc IS NULL")==='2';
  expect(fifo,'politica FIFO activa en fixture desechable').toBe(true);
  if(fifo){
    expect(sql("SELECT COUNT(*) FROM CapasCostoInventario WHERE ProductoVarianteId="+variant)).toBe('0');
    sql("INSERT INTO CapasCostoInventario(ProductoVarianteId,AlmacenId,EsApertura,MotivoApertura,CantidadOriginal,CantidadRestante,CostoUnitario,FechaOrigenUtc,CorrelationId,FechaCreacion,FechaActualizacion) VALUES("+variant+","+warehouse+",1,'Saldo de apertura sintético CI AUD10',3,3,30,UTC_TIMESTAMP()-INTERVAL 1 MINUTE,'AUD10-LOCAL-APERTURA',UTC_TIMESTAMP(),UTC_TIMESTAMP());");
  }
  const fiscalProfile=sql("SELECT COALESCE(PerfilFiscalRegionalId,0) FROM ConfigEmpresas WHERE EmpresaId=1");expect(fiscalProfile).toBe('0');
  const fixture={product:ids.A,variant,warehouse,price:e.price,shipping,productName:name(e),methodCode:method[0],methodName:method[1]};
  const buyer='QA AUD10 LOCAL CLIENTE',email='aud10-'+process.env.GITHUB_RUN_ID+'@example.invalid',password='Qa!'+randomBytes(18).toString('hex');
  const [mode,origin,base]=modeRoutes(e)[0];
  const customer=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  let order:any,erp:any;
  try{
    await attachPublic(customer,origin,true);const p=await customer.newPage();await p.goto(origin+base+'/cuenta');
    await p.getByRole('tab',{name:'Crear cuenta'}).click();const form=p.locator('form').filter({has:p.locator('[formcontrolname="nombre"]')});
    await form.locator('[formcontrolname="nombre"]').fill(buyer);await form.locator('[formcontrolname="correo"]').fill(email);await form.locator('[formcontrolname="clave"]').fill(password);
    const registered=p.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/registrar'&&r.request().method()==='POST');await form.getByRole('button',{name:'Crear cuenta',exact:true}).click();await unwrap(await registered,'create local customer account');await expect(p.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();
    try{order=await checkoutAtPublic(p,origin,base,fixture,phone,syntheticNumber,buyer,email);}catch(e){await p.screenshot({path:resolve(out,'A-checkout-failure.png'),fullPage:true});throw e;}
    console.log('QA_AUD10_FLOW_STAGE=PUBLIC_DRAFT_PASS');report.events.push('PUBLIC_CHECKOUT_DRAFT_ACCOUNT');report.addressModes.push({mode,order:order.order});
    expect(sql("SELECT COUNT(*) FROM PedidosVenta p JOIN PedidoVentaDetalles d ON d.PedidoVentaId=p.Id JOIN Clientes c ON c.Id=p.ClienteId WHERE p.EmpresaId=1 AND p.Id="+order.order+" AND p.Estado=1 AND c.Correo='"+email+"' AND d.ProductoVarianteId="+variant+" AND d.Cantidad=1")).toBe('1');
    expect(sql("SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId=1 AND ProductoVarianteId="+variant+" AND StockFisico=3 AND StockReservado=0")).toBe('1');
    expect(sql("SELECT COUNT(*) FROM Facturas WHERE EmpresaId=1")).toBe('0');
    const readerB=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});try{
      await attachErp(readerB);const bp=await readerB.newPage();const tokenB=await directLogin(bp,process.env.PHASE7_BROWSER_ADMIN_USERNAME+'_2',2);
      const foreign=await fetch(api+'/pedidos-venta/'+order.order,{headers:{authorization:'Bearer '+tokenB,'X-Empresa-Id':'2'}});expect([403,404]).toContain(foreign.status);report.negatives++;
    }finally{await readerB.close();}
    const admin=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});try{
      await attachErp(admin);const ap=await admin.newPage();await directLogin(ap,process.env.PHASE7_BROWSER_ADMIN_USERNAME!,1);erp=await erpFlow(ap,fixture,order);console.log('QA_AUD10_FLOW_STAGE=ERP_PAYMENT_REPLAY_PASS');report.events.push('ERP_RESERVED_INVOICED_NO_PAYMENT_PARTIAL_REPLAY');
    }finally{await admin.close();}
    for(const [m,o,b] of modeRoutes(e).slice(1)){
      const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});try{
        await attachPublic(c,o);const cp=await c.newPage();await cp.goto(o+b+'/cuenta');const login=cp.locator('form').filter({has:cp.locator('[formcontrolname="clave"]')});
        await login.locator('[formcontrolname="correo"]').fill(email);await login.locator('[formcontrolname="clave"]').fill(password);
        const lr=cp.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/acceso'&&r.request().method()==='POST');await login.getByRole('button',{name:'Iniciar sesión',exact:true}).click();const sesion=await unwrap(await lr,'same account via '+m);expect(sesion.tipo).toBe('cliente');
        await expect(cp.locator('.orders-list summary').filter({hasText:'Pedido #'+order.order})).toBeVisible({timeout:45000});
        await cp.screenshot({path:resolve(out,'A-account-'+m+'.png'),fullPage:true});report.addressModes.push({mode:m,order:order.order});console.log('QA_AUD10_FLOW_STAGE=SAME_ORDER_'+m.toUpperCase()+'_PASS');
      }finally{await c.close();}
    }
    const b=entities[1], [,bo,bb]=modeRoutes(b)[0],other=await browser.newContext({serviceWorkers:'block'});try{
      await attachPublic(other,bo);const bp=await other.newPage();await bp.goto(bo+bb+'/cuenta');const login=bp.locator('form').filter({has:bp.locator('[formcontrolname="clave"]')});
      await login.locator('[formcontrolname="correo"]').fill(email);await login.locator('[formcontrolname="clave"]').fill(password);const lr=bp.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/acceso'&&r.request().method()==='POST');await login.getByRole('button',{name:'Iniciar sesión',exact:true}).click();expect((await lr).status()).toBe(401);report.negatives++;console.log('QA_AUD10_FLOW_STAGE=FOREIGN_ACCOUNT_DENIED');
    }finally{await other.close();}
    // Independent final DB reconciliation scoped to synthetic A/B only.
    expect(sql("SELECT COUNT(*) FROM Facturas WHERE EmpresaId=1 AND Id="+erp.invoice+" AND TotalPagado="+erp.paid+" AND SaldoPendiente=Total-"+erp.paid)).toBe('1');
    expect(sql("SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId="+erp.invoice+" AND Id="+erp.payment+" AND Anulado=0 AND Monto="+erp.paid)).toBe('1');
    expect(sql("SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId="+erp.invoice)).toBe('1');
    expect(sql("SELECT COUNT(*) FROM ReservasInventario WHERE PedidoVentaId="+order.order+" AND VentaId IS NOT NULL")).toBe('1');
    expect(sql("SELECT COUNT(*) FROM PedidosVenta WHERE EmpresaId=1")).toBe('1');
    expect(sql("SELECT COUNT(*) FROM Facturas WHERE EmpresaId=1")).toBe('1');
    expect(sql("SELECT COUNT(*) FROM PedidosVenta WHERE EmpresaId=2")).toBe('0');
    expect(sql("SELECT COUNT(*) FROM Facturas WHERE EmpresaId=2")).toBe('0');
    expect(sql("SELECT COUNT(*) FROM ExistenciasVariante e JOIN ProductoVariantes v ON v.Id=e.ProductoVarianteId WHERE e.EmpresaId=2 AND v.Sku='AUD10LOCAL-B' AND e.StockFisico=3 AND e.StockReservado=0")).toBe('1');
    const cap=sql("SELECT CONCAT(CantidadOriginal,'|',CantidadRestante,'|',CAST(CostoUnitario AS DECIMAL(12,2))) FROM CapasCostoInventario WHERE ProductoVarianteId="+variant+" AND AlmacenId="+warehouse+" AND EsApertura=1");
    const valuation=sql("SELECT COUNT(*) FROM AsignacionesCostoMovimientoInventario a JOIN MovimientosInventario m ON m.Id=a.MovimientoInventarioId JOIN CapasCostoInventario c ON c.Id=a.CapaCostoInventarioId JOIN Facturas f ON f.VentaId=m.VentaId WHERE m.EmpresaId=1 AND f.Id="+erp.invoice+" AND a.ProductoVarianteId="+variant+" AND a.Metodo=2 AND a.Cantidad=1 AND a.CostoUnitario=30 AND c.ProductoVarianteId="+variant+" AND c.CantidadRestante=2");
    const saleCost=sql("SELECT CAST(v.CostoTotal AS DECIMAL(12,2)) FROM Ventas v JOIN Facturas f ON f.VentaId=v.Id WHERE f.EmpresaId=1 AND f.Id="+erp.invoice);
    console.log('QA_AUD10_FIFO_RECONCILIATION='+JSON.stringify({cap,valuation,saleCost}));
    expect(cap,'capa FIFO apertura y saldo').toBe('3|2|30.00');expect(valuation,'asignacion valorada de la misma factura').toBe('1');expect(saleCost,'costo total de la venta').toBe('30.00');
    report.reconciled={order:order.order,invoice:erp.invoice,payment:erp.payment,total:erp.total,paid:erp.paid,saldo:erp.total-erp.paid,stockA:2,stockB:3,paidRows:1,externalMoney:0,fifo,cap,valuation,saleCost};report.result='PASS';
  }finally{await customer.close();}
 }finally{await writeFile(resolve(out,'result.json'),JSON.stringify(report,null,2)+'\n');}
});
