import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require=createRequire(new URL('../../frontend/package.json',import.meta.url));
const {chromium,expect}=require('@playwright/test');
const {prefix,pid,vid,oid,tokenA,tokenB}=JSON.parse(readFileSync(0,'utf8'));
assert.match(prefix,/^QA44TEST[0-9]{1,14}[a-f0-9]{12}$/);
assert.ok([pid,vid,oid].every(x=>Number.isSafeInteger(x)&&x>0));
assert.ok([tokenA,tokenB].every(t=>typeof t==='string'&&/^[A-Za-z0-9_-]{32,128}$/.test(t))&&tokenA!==tokenB);
const origin='https://solqarynqa-nu.vercel.app';
const account=origin+'/tienda/cuenta',order=origin+'/tienda/pedido/erp-'+oid;
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const key='storefront:cuenta:session:v1';
const ev={lot:44,sha:process.env.GITHUB_SHA,browser:'FAIL',widths:widths.length,writes:0,checks:{},stage:'setup'};
const browser=await chromium.launch({headless:true});
try {
  let fail=false,aborts=0,logoutPosts=0;
  const context=async token=>{
    const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),method=req.method();
      if(url.origin!==origin){if(!['GET','HEAD','OPTIONS'].includes(method))ev.writes++;await route.abort();return;}
      if(['GET','HEAD','OPTIONS'].includes(method)){
        if(fail&&token===tokenA&&method==='GET'&&url.pathname==='/api/tienda/cuenta/pedidos/checkout/'+oid){fail=false;aborts++;await route.abort('failed');return;}
        await route.continue();return;
      }
      if(method==='POST'&&url.pathname==='/api/tienda/productos/contexto'){
        const ids=req.postDataJSON()?.productoIds;
        if(Array.isArray(ids)&&ids.length===1&&ids[0]===pid){await route.continue();return;}
      }
      if(method==='POST'&&url.pathname==='/api/tienda/cuenta/logout'&&token===tokenA&&req.headers()['x-storefront-session']===tokenA){logoutPosts++;await route.continue();return;}
      ev.writes++;await route.abort();
    });
    return ctx;
  };
  const ready=async(page,selector)=>await expect(page.locator(selector)).toHaveAttribute('aria-busy','false',{timeout:30000});
  const geometry=async(page,selector)=>{
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      await expect(page.locator(selector)).toBeVisible();
      ev.lastWidth=width;
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({width:1280,height:900});
  };
  const seed=async(page,token)=>{
    await page.goto(account,{waitUntil:'domcontentloaded'});await ready(page,'.account-main');
    await page.evaluate(({key,token})=>sessionStorage.setItem(key,token),{key,token});
    await page.reload({waitUntil:'domcontentloaded'});await ready(page,'.account-main');
  };
  const a=await context(tokenA),page=await a.newPage();
  ev.stage='anonymous';
  await page.goto(account,{waitUntil:'domcontentloaded'});await ready(page,'.account-main');
  await expect(page.locator('.account-summary')).toHaveCount(0);
  await geometry(page,'.account-main');
  await page.goto(origin+'/tienda/pedido/erp-2147483648',{waitUntil:'domcontentloaded'});await ready(page,'#pedido-principal');
  await expect(page.locator('.confirmation-card')).toHaveCount(0);
  await geometry(page,'#pedido-principal');
  ev.checks.anonymous='PASS';
  ev.stage='account restore';
  await seed(page,tokenA);
  ev.stage='account profile';
  await expect(page.locator('.account-summary h2')).toHaveText(prefix+' A');
  ev.stage='account history list';
  await expect(page.locator('.orders-list details')).toHaveCount(1);
  ev.stage='account history detail';
  await page.locator('.orders-list details summary').filter({hasText:'Pedido #'+oid}).click();
  await expect(page.locator('.order-lines')).toContainText(prefix+' historico');
  ev.stage='account history geometry';
  await geometry(page,'.account-main');
  ev.checks.accountHistory='PASS';
  console.log('QA_LOTE44_ACCOUNT_HISTORY=PASS widths=16');
  ev.stage='receipt retry';fail=true;
  await page.goto(order,{waitUntil:'domcontentloaded'});
  await expect(page.getByRole('heading',{name:'No pudimos cargar tu referencia'})).toBeVisible({timeout:30000});
  await expect(page.locator('.confirmation-card')).toHaveCount(0);
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/tienda/cuenta/pedidos/checkout/'+oid&&r.status()===200);
  await page.getByRole('button',{name:'Reintentar consulta'}).click();
  assert.equal((await response).headers()['x-solqaryn-environment'],'QA');
  await ready(page,'#pedido-principal');
  await expect(page.getByRole('heading',{name:'Tu pedido quedó registrado'})).toBeVisible();
  await expect(page.locator('.reference-box strong')).toHaveText('erp-'+oid);
  await expect(page.locator('.order-lines')).toContainText(prefix+' historico');
  const total=await page.evaluate(()=>new Intl.NumberFormat('es-HN',{style:'currency',currency:'HNL'}).format(107.25));
  await expect(page.locator('.total-box strong')).toHaveText(total);
  await geometry(page,'#pedido-principal');assert.equal(aborts,1);
  ev.checks.receipt='PASS';
  ev.stage='reorder';
  await page.goto(account,{waitUntil:'domcontentloaded'});await ready(page,'.account-main');
  await page.locator('.orders-list details summary').filter({hasText:'Pedido #'+oid}).click();
  await Promise.all([page.waitForURL(origin+'/tienda/carrito'),page.getByRole('button',{name:'Recomprar con stock y precio actuales'}).click()]);
  await ready(page,'#carrito-principal');
  const cart=page.locator('.cart-item');
  await expect(cart).toHaveCount(1);
  await expect(cart.getByRole('heading',{name:prefix+' Producto',exact:true})).toBeVisible();
  await expect(cart.getByRole('spinbutton')).toHaveValue('2');
  await expect(cart.getByRole('spinbutton')).toHaveAttribute('max','3');
  const refs=await page.evaluate(()=>JSON.parse(localStorage.getItem('storefront:carrito:v2:0:bd')||'[]'));
  assert.deepEqual(refs,[{productoId:pid,modeloClave:'variante:'+vid,unidades:2}]);
  // Actual catalog price is 100; historical snapshot is 50. Match the amount independent of currency formatting.
  const current=await cart.locator('.item-price strong').innerText();
  assert.match(current,/(^|\D)100(?:[.,]00)?(\D|$)/);
  ev.checks.reorder='PASS';
  ev.stage='cross account';
  const b=await context(tokenB),other=await b.newPage();
  await seed(other,tokenB);
  ev.stage='cross account profile';
  await expect(other.locator('.account-summary h2')).toHaveText(prefix+' B');
  await expect(other.locator('.orders-list details')).toHaveCount(0);
  await other.goto(order,{waitUntil:'domcontentloaded'});
  await expect(other.getByRole('heading',{name:'No pudimos cargar tu referencia'})).toBeVisible({timeout:30000});
  await expect(other.locator('.confirmation-card')).toHaveCount(0);
  await expect(other.getByText(prefix+' historico',{exact:true})).toHaveCount(0);
  await b.close();ev.checks.isolation='PASS';
  ev.stage='logout';
  await page.goto(account,{waitUntil:'domcontentloaded'});await ready(page,'.account-main');
  const logout=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/tienda/cuenta/logout'&&r.status()===200);
  await page.getByRole('button',{name:'Cerrar sesión'}).click();await logout;
  await expect(page.locator('.account-summary')).toHaveCount(0);
  assert.ok(await page.evaluate(key=>sessionStorage.getItem(key)===null,key));
  await page.goto(order,{waitUntil:'domcontentloaded'});
  await expect(page.getByRole('heading',{name:'No pudimos cargar tu referencia'})).toBeVisible({timeout:30000});
  await expect(page.locator('.confirmation-card')).toHaveCount(0);
  assert.equal(logoutPosts,1);assert.equal(ev.writes,0);
  ev.checks.logout='PASS';ev.browser='PASS';ev.stage='complete';
  console.log('QA_LOTE44_BROWSER=PASS widths=16 writes=0');
} finally {
  await browser.close();
  await writeFile(join(process.env.RUNNER_TEMP,'qa44-residual.json'),JSON.stringify(ev,null,2));
}
