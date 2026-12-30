import {test,expect} from '@playwright/test';
import {randomBytes,createHash} from 'node:crypto';
import {verifyAddresses,publicRequestAllowed} from './route-guard.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const api='https://solqaryn.onrender.com',front='https://solqarynqa-nu.vercel.app',root='solqarynqa.cloud';
const out=resolve(process.env.RUNNER_TEMP!,'qa-aud10-live');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1')throw Error('QA ONLY');
const secret=JSON.parse(process.env.QA_AUD10_EPHEMERAL||'{}');const f=secret.fixture??{},pw=secret.passwords??{};
const pos=(x:any)=>Number.isSafeInteger(x)&&x>0;const tag=secret.marker;
if(typeof tag!=='string'||!/^QA AUD10 TEMP [0-9]{8}[A-Z]$/.test(tag)||typeof secret.prefix!=='string'||!/^qa\.aud10\.[0-9]{8}[a-z]\.$/.test(secret.prefix))throw Error('FIXTURE MARKER');
for(const k of ['A','B']){const t=f[k];if(!t||!['empresa','usuario','product','variant','warehouse','phone'].every(x=>pos(t[x]))||!t.productName.startsWith(tag)||!/^qa-aud10-[a-z0-9-]+$/.test(t.slug)||typeof t.iso!=='string'||!/^([A-Z]{2})$/.test(t.iso)||typeof t.syntheticNumber!=='string'||!/^\d{8,15}$/.test(t.syntheticNumber))throw Error('FIXTURE '+k)}
if(f.A.empresa===f.B.empresa||typeof pw.companyA!=='string'||typeof pw.companyB!=='string'||pw.companyA.length<24||pw.companyB.length<24)throw Error('FIXTURE ISOLATION');
const report:any={scope:'deployed QA only',sha:process.env.GITHUB_SHA,result:'FAIL',events:[],addressModes:[],negatives:0};
const endpoint=(r:any)=>new URL(r.url()).pathname.replace(/^\/api(?=\/)/,'');
const unwrap=async(r:any,label:string,status=200)=>{expect(r.status(),label).toBe(status);const j=await r.json();expect(j.success,label).toBe(true);return j.data;};
const cents=(n:number)=>Math.round(n*100);
async function attachPublic(ctx:any,route:{origin:string,base:string,scope:string},allowOrder=false){
 ctx.setDefaultTimeout(30000);ctx.setDefaultNavigationTimeout(45000);
 if(!route||typeof route.origin!=='string'||typeof route.base!=='string'||!/^[a-f0-9]{64}$/.test(route.scope))throw Error('SYNTHETIC_ROUTE_REQUIRED');
 await ctx.route('**/*',async(rt:any)=>{
  const r=rt.request(),headers=await r.allHeaders(),u=new URL(r.url());
  // Allow only the institutional font resources explicitly declared by the verified package, without credentials.
  if(u.href==='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Material+Icons&display=swap'||(u.origin==='https://fonts.gstatic.com'&&u.pathname.startsWith('/s/')&&/\.(?:woff2|woff)$/.test(u.pathname)))return r.method()==='GET'&&!headers.authorization&&!headers.cookie?rt.continue():rt.abort();
  return publicRequestAllowed(r.url(),r.method(),headers,route,allowOrder)?rt.continue():rt.abort();
 });
}
async function attachErp(ctx:any,allowMutation:boolean,writeScope?:{order:number,invoice:number|null}){ctx.setDefaultTimeout(30000);ctx.setDefaultNavigationTimeout(60000);await ctx.route('**/*',async(rt:any)=>{
 const r=rt.request(),u=new URL(r.url()),m=r.method();
 if(u.href==='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Material+Icons&display=swap'||(u.origin==='https://fonts.gstatic.com'&&u.pathname.startsWith('/s/')&&/\.(?:woff2|woff)$/.test(u.pathname))){
   const h=await r.allHeaders();if(m==='GET'&&!h.authorization&&!h.cookie)return rt.continue();return rt.abort();
 }
 if(u.origin!==front)return rt.abort();
 if(['GET','HEAD','OPTIONS'].includes(m))return rt.continue();
 if(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/actividad','/api/auth/logout'].includes(u.pathname))return rt.continue();
 if(allowMutation&&writeScope&&m==='POST'&&([`/api/pedidos-venta/${writeScope.order}/confirmar`,`/api/pedidos-venta/${writeScope.order}/facturar`].includes(u.pathname)||(writeScope.invoice!==null&&[`/api/facturas/${writeScope.invoice}/pagos`,`/api/facturas/${writeScope.invoice}/pagos/recuperar`].includes(u.pathname))))return rt.continue();
 return rt.abort();
});}
async function loginERP(p:any,k:string,t:any){
 const response=p.waitForResponse((r:any)=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST');
 await p.goto(front+'/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(secret.prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);await p.locator('button[type="submit"]').click();
 const auth=await unwrap(await response,'ERP direct login');expect(auth.empresaEntradaId).toBe(t.empresa);expect(auth.sesionPlataforma).toBe(false);expect(auth.nombreUsuario).toBe(secret.prefix+k);
 await p.waitForURL((u:URL)=>u.origin===front&&u.pathname!=='/login');await expect(p.locator('app-tenant-selector')).toHaveCount(0);return auth.token;
}
async function checkoutAtPublic(p:any,origin:string,base:string,fixture:any,phone:number,number:string,buyer:string,email:string){
 await p.goto(origin+base+'/productos');const card=p.locator('article.product-card').filter({hasText:fixture.productName});await expect(card).toHaveCount(1);
 await card.getByRole('link',{name:'Ver producto',exact:true}).click();await expect(p.getByRole('heading',{name:fixture.productName,exact:true})).toBeVisible();await p.locator('.add-main').click();
 await p.goto(origin+base+'/carrito');await expect(p.getByRole('heading',{name:fixture.productName,exact:true})).toBeVisible();await p.getByRole('link',{name:/continuar (?:con la compra|al checkout)/i}).click();
 await p.waitForURL(u=>u.origin===origin&&u.pathname===base+'/checkout');
 const title=p.getByRole('heading',{name:'Confirma tus datos y tu forma de compra',exact:true});await expect(title).toBeInViewport({ratio:0.95});
 await p.keyboard.press('Tab');const focused=await p.evaluate(()=>{const x=document.activeElement;return !!x&&x!==document.body&&x.getBoundingClientRect().width>0&&x.getBoundingClientRect().height>0;});expect(focused,'keyboard focus visible').toBe(true);
 await p.locator('[formcontrolname="nombre"]').fill(buyer);await p.locator('[formcontrolname="correo"]').fill(email);await p.locator('[formcontrolname="telefono"]').fill(number);
 const selector=p.locator('app-telefono-regla-selector');await selector.getByLabel('Buscar país o prefijo').fill(fixture.iso);await selector.getByLabel('Buscar país o prefijo').press('Enter');
 const rule=selector.getByLabel('Regla vigente');await expect(rule.locator('option[value="'+phone+'"]')).toHaveCount(1);await rule.selectOption(String(phone));await expect(rule).toHaveValue(String(phone));
 for(const [field,value] of Object.entries({departamento:'QA Departamento',ciudad:'QA Ciudad',zona:'QA Zona',modalidad:'Entrega'}))await p.locator('[formcontrolname="'+field+'"]').fill(value);
 // Hold only this authorized QA quote request to test the pending-state contract before letting the real gateway/API resolve it.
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
async function erpFlow(p:any,fixture:any,order:any,writeScope:{order:number,invoice:number|null}){
 const orderPath='/pedidos-venta/'+order.order;await p.goto(front+orderPath);await expect(p.getByRole('heading',{name:'Pedido PED-'+order.order,exact:true})).toBeVisible();
 await p.getByLabel('Almacén ID',{exact:true}).fill(String(fixture.warehouse));await p.getByLabel('Cantidad',{exact:true}).fill('1');await p.getByRole('button',{name:'Confirmar y reservar',exact:true}).click();const confirmation=p.getByRole('dialog');await expect(confirmation).toContainText('Se reservarán las existencias');const c=p.waitForResponse((r:any)=>endpoint(r)===orderPath+'/confirmar'&&r.request().method()==='POST');await confirmation.getByRole('button',{name:'Confirmar y reservar',exact:true}).click();
 const confirmed=await unwrap(await c,'confirm and reserve');expect(confirmed.id).toBe(order.order);expect([2,'Confirmado']).toContain(confirmed.estado);
 await p.screenshot({path:resolve(out,'A-reserved.png'),fullPage:true});
 await p.locator('app-metodo-pago-select mat-select').click();await p.getByRole('option',{name:fixture.methodName,exact:true}).click();await p.getByRole('button',{name:'Facturar pedido',exact:true}).click();await expect(p.getByRole('dialog')).toContainText('No se efectuará ningún cobro');
 const f=p.waitForResponse((r:any)=>endpoint(r)===orderPath+'/facturar'&&r.request().method()==='POST');await p.getByRole('button',{name:'Emitir factura',exact:true}).click();const invoice=await unwrap(await f,'issue invoice');expect(Number.isInteger(invoice.facturaId)&&invoice.facturaId>0).toBe(true);expect(cents(invoice.total)).toBe(cents(order.total));await expect(p.getByRole('heading',{name:'Pedido facturado',exact:true})).toBeVisible();await p.screenshot({path:resolve(out,'A-invoiced.png'),fullPage:true});
 writeScope.invoice=invoice.facturaId;const payments='/facturas/'+invoice.facturaId+'/pagos';await p.goto(front+payments);await expect(p.getByRole('heading',{name:/^Pagos de /})).toBeVisible();
 const amount=25;expect(order.total).toBeGreaterThan(amount);const form=p.locator('mat-card.formulario').filter({has:p.getByRole('heading',{name:'Registrar pago',exact:true})});
 await form.locator('mat-select').first().click();await p.getByRole('option',{name:fixture.methodName,exact:true}).click();await form.locator('input[type="number"]').fill(String(amount));await form.locator('input[maxlength="120"]').fill('AUD10-LIVE-'+process.env.GITHUB_RUN_ID);
 const button=form.getByRole('button',{name:'Registrar pago',exact:true});await expect(button).toBeEnabled();
 // Confirm mutation in the UI, then drop only the successful local API response.
 let posts=0,key='',paidId=0,failed=false;
 await p.route((u:URL)=>u.origin===front&&u.pathname==='/api'+payments,async(rt:any)=>{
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

async function requireExactRuntime(){
 const opts={redirect:'manual' as const,cache:'no-store' as const,signal:AbortSignal.timeout(85000)};
 const apiReady=await fetch(api+'/health/ready',opts);expect(apiReady.status).toBe(200);const readiness=await apiReady.json();expect(readiness.status).toBe('ready');expect(readiness.database).toBe('connected');
 const adminReady=await fetch(front+'/api/health',opts);expect(adminReady.status).toBe(200);const expectedBackend=process.env.QA_EXPECT_BACKEND_SHA;expect(['01f5357c8a92e2f45304abc21a5046202fc7e3eb','6d536bd5b34601fe5dc3274ee46a3bf68d07d19f']).toContain(expectedBackend);expect(adminReady.headers.get('x-solqaryn-backend-commit')).toBe(expectedBackend);expect(adminReady.headers.get('x-solqaryn-frontend-commit')).toBe('d6b45339a4f7bcab578d1dfc4886b0691e5e75f2');
 const publicAsset=await fetch('https://solqarynqa.cloud/main-4CL4RKRM.js',opts);expect(publicAsset.status).toBe(200);expect(publicAsset.headers.get('x-robots-tag')).toMatch(/noindex/i);expect(createHash('sha256').update(Buffer.from(await publicAsset.arrayBuffer())).digest('hex')).toBe('4b4bf255d30343bf9f94b8844edfff2d23b47d24b623ff1f08d904a5d0ac0ea5');
}
test('AUD10 deployed QA real three modes, same synthetic order',async({browser})=>{
 test.setTimeout(600000);await mkdir(out,{recursive:true});
 let stage='PREFLIGHT';
 try{
   await requireExactRuntime();
   // Deliberately fail before any mutation if full canonical accreditation is missing.
   const accreditation=await verifyAddresses(f,secret.accreditedCustomHosts,false);expect(accreditation.full).toBe(true);
   expect(accreditation.routes.A).toHaveLength(3);expect(accreditation.routes.B).toHaveLength(3);
   stage='REGISTER_CUSTOMER';const buyer=tag+' CLIENTE',email='aud10-'+process.env.GITHUB_RUN_ID+'@example.invalid',password='Qa!'+randomBytes(18).toString('hex');
   const ra=accreditation.routes.A[0];const customer=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
   let order:any,erp:any;
   try{
     await attachPublic(customer,ra,true);const p=await customer.newPage();await p.goto(ra.origin+ra.base+'/cuenta');
     await p.getByRole('tab',{name:'Crear cuenta'}).click();const form=p.locator('form').filter({has:p.locator('[formcontrolname="nombre"]')});
     await form.locator('[formcontrolname="nombre"]').fill(buyer);await form.locator('[formcontrolname="correo"]').fill(email);await form.locator('[formcontrolname="clave"]').fill(password);
     const registered=p.waitForResponse((rr:any)=>endpoint(rr)==='/servicio-publico/cuenta/registrar'&&rr.request().method()==='POST');await form.getByRole('button',{name:'Crear cuenta',exact:true}).click();await unwrap(await registered,'synthetic account registration');await expect(p.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();
     stage='PUBLIC_CHECKOUT';order=await checkoutAtPublic(p,ra.origin,ra.base,f.A,f.A.phone,f.A.syntheticNumber,buyer,email);report.events.push('PUBLIC_CHECKOUT_DRAFT_ACCOUNT');report.addressModes.push({mode:ra.mode,order:order.order});
     stage='ERP_FOREIGN_ORDER_DENIAL';const reader=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});try{
       await attachErp(reader,false);const bp=await reader.newPage();const token=await loginERP(bp,'companyB',f.B);
       const foreign=await fetch(api+'/pedidos-venta/'+order.order,{headers:{authorization:'Bearer '+token,'X-Empresa-Id':String(f.B.empresa)},redirect:'manual'});expect([403,404]).toContain(foreign.status);report.negatives++;
     }finally{await reader.close();}
     stage='ERP_FLOW';const admin=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});try{
       const writeScope={order:order.order,invoice:null as number|null};await attachErp(admin,true,writeScope);const ap=await admin.newPage();await loginERP(ap,'companyA',f.A);erp=await erpFlow(ap,f.A,order,writeScope);report.events.push('ERP_RESERVED_INVOICED_NO_PAYMENT_PARTIAL_REPLAY');
     }finally{await admin.close();}
     stage='SAME_ORDER_ALL_MODES';
     for(const rr of accreditation.routes.A.slice(1)){
       const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});try{
         await attachPublic(c,rr);const cp=await c.newPage();await cp.goto(rr.origin+rr.base+'/cuenta');const login=cp.locator('form').filter({has:cp.locator('[formcontrolname="clave"]')});await login.locator('[formcontrolname="correo"]').fill(email);await login.locator('[formcontrolname="clave"]').fill(password);
         const lr=cp.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/acceso'&&r.request().method()==='POST');await login.getByRole('button',{name:'Iniciar sesión',exact:true}).click();const session=await unwrap(await lr,'same account across accredited routes');expect(session.tipo).toBe('cliente');
         await expect(cp.locator('.orders-list summary').filter({hasText:'Pedido #'+order.order})).toBeVisible({timeout:45000});await cp.screenshot({path:resolve(out,'A-account-'+rr.mode+'.png'),fullPage:true});report.addressModes.push({mode:rr.mode,order:order.order});
       }finally{await c.close();}
     }
     stage='FOREIGN_CUSTOMER_DENIAL';const rb=accreditation.routes.B[0];const other=await browser.newContext({serviceWorkers:'block'});try{
       await attachPublic(other,rb);const bp=await other.newPage();await bp.goto(rb.origin+rb.base+'/cuenta');const login=bp.locator('form').filter({has:bp.locator('[formcontrolname="clave"]')});await login.locator('[formcontrolname="correo"]').fill(email);await login.locator('[formcontrolname="clave"]').fill(password);
       const lr=bp.waitForResponse((r:any)=>endpoint(r)==='/servicio-publico/cuenta/acceso'&&r.request().method()==='POST');await login.getByRole('button',{name:'Iniciar sesión',exact:true}).click();expect((await lr).status()).toBe(401);report.negatives++;
     }finally{await other.close();}
     stage='FINAL_RUNTIME';await requireExactRuntime();
     report.reconciled={order:order.order,invoice:erp.invoice,payment:erp.payment,total:order.total,paid:erp.paid,saldo:order.total-erp.paid,externalMoney:0};
     expect(report.addressModes).toHaveLength(3);expect(report.negatives).toBe(2);expect(report.addressModes.every((r:any)=>r.order===order.order)).toBe(true);
     // This is browser success only. Independent QA DB reconciliation + server cleanup remain mandatory.
     report.result='PASS';
   }finally{await customer.close();}
 }catch{report.stage=stage;throw Error('AUD10_LIVE_FAILED_'+stage);}finally{await writeFile(resolve(out,'result.json'),JSON.stringify(report,null,2)+'\n');}
});

