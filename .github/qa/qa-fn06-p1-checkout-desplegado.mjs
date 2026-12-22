
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const ui = 'https://solqarynqa-nu.vercel.app';
const api = ui + '/api';
assert.equal(process.env.GITHUB_REPOSITORY, 'solqaryn/Solqaryn');
assert.equal(process.env.GITHUB_REF, 'refs/heads/qa');
assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1');
const expectedSha = '7141606e52d9e0f3439e73487557358d57b5888e';
const health=await fetch(api+'/health',{redirect:'error'});
assert.equal(health.status,200,'health status');
assert.equal(health.headers.get('x-solqaryn-environment'),'QA','QA environment');
assert.equal(health.headers.get('x-solqaryn-backend-commit'),expectedSha,'deployed backend SHA');
assert.equal(health.headers.get('x-solqaryn-frontend-commit'),expectedSha,'deployed frontend SHA');
const readiness=await fetch(api+'/health/ready',{redirect:'error'});
assert.equal(readiness.status,200,'readiness status');
assert.equal((await readiness.json()).database,'connected','QA database');
const boot=await fetch(api+'/tienda/bootstrap',{redirect:'error'});
assert.equal(boot.status,200,'store bootstrap');
const identity=(await boot.json()).data?.identidad;
assert.ok(typeof identity?.nombreComercial==='string'&&identity.nombreComercial.trim(),'public store identity');
assert.ok(typeof identity.whatsApp==='string' && /^\+\d{8,15}$/.test(identity.whatsApp),'company-verified WhatsApp');
const [company,product,variant] = [1,104,100];
const productName = 'QA P1 SANDBOX D22';
const report = {scope:'deployed-QA-browser-and-public-API', commit: expectedSha, checkouts:[], result:'FAIL'};
const money = n => Math.round(Number(n)*100);
const endpoint = r => new URL(r.url()).pathname.replace(/^\/api(?=\/)/,'');
async function body(response, stage, statuses=[200]) {
  const status = typeof response.status === 'function' ? response.status() : response.status;
  assert.ok(statuses.includes(status), stage + ': status '+status);
  const payload=await response.json(); assert.equal(payload.success,true,stage); assert.ok(payload.data,stage);
  return payload.data;
}
const browser=await chromium.launch({headless:true});
const writes=new Set(['/tienda/productos/contexto','/tienda/checkout/validar','/tienda/cuenta/registrar','/tienda/cuenta/pedidos/checkout','/tienda/cuenta/logout']);
const identities=new Set();
try {
  for(const authenticated of [true]) {
    const persona=authenticated?'cuenta':'invitado';
    report.stage=persona;
    const ctx=await browser.newContext({viewport:{width:1280,height:920},serviceWorkers:'block'});
    let externalRequestsBlocked=0;
    let orderPosts=0;
    try {
      await ctx.route('**/*',async route=>{
        const req=route.request(), u=new URL(req.url()), verb=req.method();
        if(u.origin!==ui) {externalRequestsBlocked++; return route.abort('blockedbyclient');}
        if(verb==='GET'||verb==='OPTIONS'||verb==='HEAD') return route.continue();
        if(u.pathname.startsWith('/api/')&&verb==='POST'&&writes.has(endpoint(req))) {
          if(endpoint(req)==='/tienda/cuenta/pedidos/checkout') orderPosts++;
          return route.continue();
        }
        return route.abort('blockedbyclient');
      });
      const page=await ctx.newPage();
      const events=[];
      page.on('response',r=>{const path=endpoint(r);if(path.startsWith('/tienda/') && new URL(r.url()).pathname.startsWith('/api/')) events.push({path,status:r.status()});});
      const email='qa-fn06-'+persona+'-'+process.env.GITHUB_RUN_ID+'@example.invalid';
      const customerName='QA FN06 '+persona;
      if(authenticated) {
        await page.goto(ui+'/tienda/cuenta');
        await page.getByRole('tab',{name:'Crear cuenta'}).click();
        const form=page.locator('form').filter({has:page.locator('[formcontrolname="nombre"]')});
        await form.locator('[formcontrolname="nombre"]').fill(customerName);
        await form.locator('[formcontrolname="correo"]').fill(email);
        await form.locator('[formcontrolname="clave"]').fill('Qa!'+randomBytes(18).toString('hex'));
        const reg=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/registrar'&&r.request().method()==='POST');
        await form.getByRole('button',{name:'Crear cuenta',exact:true}).click();
        await body(await reg,'registro cuenta');
        await expect(page.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();
      }
      await page.goto(ui+'/tienda/productos');
      const card=page.locator('article.product-card').filter({hasText:productName});
      await expect(card).toHaveCount(1,{timeout:25000});
      await card.getByRole('link',{name:'Ver producto',exact:true}).click();
      await page.waitForURL('**/tienda/producto/*');
      await expect(page.getByRole('heading',{name:productName,exact:true})).toBeVisible();
      const add=page.locator('.add-main');
      await expect(add).toBeEnabled({timeout:20000});
      await add.click();
      // Real UI add; do not populate browser storage manually. Make a real
      // navigation to the cart and continue through its checkout action.
      await page.goto(ui+'/tienda/carrito');
      await expect(page.getByRole('heading',{name:productName,exact:true})).toBeVisible();
      await page.getByRole('link',{name:/continuar (?:con la compra|al checkout)/i}).click();
      await page.waitForURL('**/tienda/checkout');
      console.log('QA_P1_AUTH_CART_TO_CHECKOUT=PASS');
      try {
        await expect(page.getByRole('heading',{name:'Tus datos',exact:true})).toBeVisible({timeout:20000});
      } catch (error) {
        const main=page.locator('#checkout-principal');
        const notes=await main.getByRole('alert').allTextContents({timeout:5000});
        console.log('QA_P1_CHECKOUT_DIAGNOSTIC '+JSON.stringify({events:events.slice(-18),alerts:notes.map(v=>v.replace(/[^\p{L}\p{N} .,:;¿?!-]/gu,'').slice(0,160))}));
        throw error;
      }
      for(const [field,value] of Object.entries({nombre:customerName,correo:email,telefono:'00000000',departamento:'Francisco Morazan',ciudad:'Tegucigalpa',zona:'QAP1D22 Zona',modalidad:'Entrega'})) {
        await page.locator('[formcontrolname="'+field+'"]').fill(value);
      }
      const quotation=page.waitForResponse(r=>endpoint(r)==='/tienda/checkout/validar'&&r.request().method()==='POST');
      await page.getByRole('button',{name:'Actualizar costo de envío'}).click();
      const quote=await body(await quotation,'cotizacion entrega');
      assert.equal(quote.lineas.length,1);
      assert.equal(quote.lineas[0].productoId,product);
      assert.equal(quote.lineas[0].productoVarianteId,variant);
      assert.equal(quote.lineas[0].unidades,1);
      assert.equal(money(quote.lineas[0].precioUnitario),10000);
      assert.equal(money(quote.costoEnvio),3725);
      assert.ok(typeof quote.huellaFiscal==='string'&&quote.huellaFiscal.length===64);
      await page.getByRole('button',{name:'Preparar pedido por WhatsApp'}).click();
      const registered=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos/checkout'&&r.request().method()==='POST');
      await page.getByRole('button',{name:'Registrar pedido',exact:true}).click();
      const response=await registered;
      assert.equal(Boolean(response.request().headers()['x-storefront-session']),authenticated,'customer session mode');
      const posted=response.request().postDataJSON();
      assert.equal(posted.checkout.items[0].productoVarianteId,variant);
      assert.equal(posted.huellaFiscalEsperada,quote.huellaFiscal);
      const order=await body(response,'pedido nuevo',[201]);
      assert.ok(Number.isSafeInteger(order.id)&&order.id>0&&!identities.has(order.id),'independent order identity');
      identities.add(order.id);
      console.log('QA_P1_DRAFT_CREATED persona='+persona+' id='+order.id);
      assert.equal(order.estado,'Borrador');
      assert.equal(money(order.total),money(quote.total));
      assert.equal(money(order.costoEnvio),3725);
      const read=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos/checkout/'+order.id&&r.request().method()==='GET');
      await page.getByRole('button',{name:'Ver pedido registrado',exact:true}).click();
      await page.waitForURL('**/tienda/pedido/erp-'+order.id);
      const receipt=await body(await read,'recibo desde pantalla');
      assert.equal(receipt.id,order.id);
      assert.equal(money(receipt.total),money(quote.total));
      await expect(page.getByRole('heading',{name:'Tu pedido quedó registrado'})).toBeVisible();
      const receiptReload=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos/checkout/'+order.id&&r.status()===200);
      await page.reload(); assert.equal((await body(await receiptReload,'recibo recargado')).id,order.id);
      if(authenticated) {
        const history=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos'&&r.status()===200);
        await page.goto(ui+'/tienda/cuenta');
        assert.ok((await body(await history,'historial propio')).some(p=>p.id===order.id));
        await expect(page.locator('.orders-list summary').filter({hasText:'Pedido #'+order.id})).toBeVisible();
      }
      assert.equal(orderPosts,1);
      report.checkouts.push({persona, order:order.id, product,variant,subtotal:quote.subtotal,shipping:quote.costoEnvio,total:quote.total, currency:order.moneda,erp:'REQUIRES_RECONCILIATION',receipt:'PASS', externalRequestsBlocked});
      console.log('QA_FN06_P1_'+(authenticated?'ACCOUNT':'GUEST')+'=PASS');
    } finally { await ctx.close(); }
  }
  assert.equal(report.checkouts.length,1);
  report.result='PUBLIC_STAGE_PASS_ERP_REQUIRED';
} finally {
  await browser.close();
  await writeFile(process.env.RUNNER_TEMP+'/qa-fn06-p1-live-public.json',JSON.stringify(report,null,2)+'\n');
}
