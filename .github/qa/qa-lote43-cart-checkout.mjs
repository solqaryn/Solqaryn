import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require=createRequire(new URL('../../frontend/package.json',import.meta.url));
const {chromium,expect}=require('@playwright/test');
const origin='https://solqarynqa-nu.vercel.app';
const proxy=origin+'/api', backend='https://solqaryn.onrender.com';
const prefix=process.env.QA43_PREFIX, pid=Number(process.env.QA43_PRODUCT), vid=Number(process.env.QA43_VARIANT);
assert.match(prefix,/^QA43TEST[0-9]{1,14}[a-f0-9]{12}$/);
assert.ok([pid,vid].every(i=>Number.isSafeInteger(i)&&i>0));
const missing=Array.from({length:100},(_,i)=>2147483500+i);
assert.ok(!missing.includes(pid));
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const ev={lot:43,sha:process.env.GITHUB_SHA,browser:'FAIL',widths:widths.length,writes:0,checks:{}};
const browser=await chromium.launch({headless:true});
try{
  const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  const contextPath='/api/tienda/productos/contexto', quotePath='/api/tienda/checkout/validar';
  let failContext=false,failQuote=false,contextAborts=0,quoteAborts=0;
  const requests=[];
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    if(url.origin!==origin){if(!['GET','HEAD','OPTIONS'].includes(method))ev.writes++;await route.abort();return;}
    if(['GET','HEAD','OPTIONS'].includes(method)){await route.continue();return;}
    if(method!=='POST'||![contextPath,quotePath].includes(url.pathname)){ev.writes++;await route.abort();return;}
    const body=req.postDataJSON();
    if(url.pathname===contextPath){
      const ids=body.productoIds;
      assert.ok(Array.isArray(ids)&&ids.length>0&&ids.length<=100&&ids.every(i=>i===pid||missing.includes(i)));
      requests.push(ids);
      if(failContext&&ids.includes(pid)){failContext=false;contextAborts++;await route.abort('failed');return;}
    }else{
      assert.equal(body.items.length,1);
      const line=body.items[0];
      assert.equal(line.productoId,pid);assert.equal(line.productoVarianteId,vid);assert.equal(line.unidades,2);
      assert.ok(!['precio','precioUnitario','stock','total'].some(k=>k in line));
      if(failQuote){failQuote=false;quoteAborts++;await route.abort('failed');return;}
    }
    await route.continue();
  });
  const api=async(base,path,data,status=200,headers={})=>{
    assert.ok([proxy,backend].includes(base)&&['/tienda/productos/contexto','/tienda/checkout/validar'].includes(path));
    const r=await ctx.request.post(base+path,{data,headers:{'Cache-Control':'no-cache',...headers},maxRedirects:0});
    assert.equal(r.status(),status);
    if(base===proxy)assert.equal(r.headers()['x-solqaryn-environment'],'QA');
    const e=await r.json();assert.equal(e.success,status===200);
    return e.data;
  };
  const boot=await ctx.request.get(proxy+'/tienda/bootstrap',{headers:{'Cache-Control':'no-cache'}});
  assert.equal(boot.status(),200);assert.equal(boot.headers()['x-solqaryn-environment'],'QA');
  const b=await boot.json();assert.equal(b.success,true);
  const cfg=b.data.identidad;
  // The public identity DTO intentionally has no id. The Angular identity
  // service retains its neutral id=0 for the public bootstrap. Read the key
  // actually created by the empty cart, never guess a tenant identifier.
  assert.ok(cfg&&typeof cfg.nombreComercial==='string'&&!Object.hasOwn(cfg,'id'));
  assert.equal(typeof cfg.moneda,'string');
  let key;
  const name=prefix+' Producto',ref={productoId:pid,modeloClave:'variante:'+vid,unidades:2};
  const item={productoId:pid,productoVarianteId:vid,unidades:2};
  const body={items:[item]};
  const verifyQuote=q=>{
    assert.ok(q&&/^[a-f0-9]{32}$/i.test(q.validacionId)&&Date.parse(q.expiraUtc)>Date.now());
    assert.equal(q.lineas.length,1);
    const l=q.lineas[0];
    assert.equal(l.productoId,pid);assert.equal(l.productoVarianteId,vid);assert.equal(l.unidades,2);
    assert.equal(l.stockDisponible,3);assert.equal(l.precioUnitario,100);assert.equal(l.total,200);
    assert.equal(q.subtotal,200);assert.match(q.huellaFiscal,/^[a-f0-9]{64}$/i);
    assert.ok(q.fiscal&&Number.isFinite(q.fiscal.impuestoAdicional));
    assert.ok(Math.abs(q.total-(q.subtotal+(q.costoEnvio??0)+q.fiscal.impuestoAdicional))<0.005);
  };
  for(const base of [backend,proxy]){
    const p=await api(base,'/tienda/productos/contexto',{productoIds:[pid]});
    assert.equal(p.length,1);assert.equal(p[0].id,pid);assert.equal(p[0].cantidadDisponible,3);
    assert.deepEqual(await api(base,'/tienda/productos/contexto',{productoIds:missing}),[]);
    verifyQuote(await api(base,'/tienda/checkout/validar',body));
  }
  const spoof=await api(proxy,'/tienda/productos/contexto',{productoIds:[pid]},200,{'X-Empresa-Id':'2147483647'});
  assert.equal(spoof.length,1);assert.equal(spoof[0].id,pid);
  verifyQuote(await api(proxy,'/tienda/checkout/validar',body,200,{'X-Empresa-Id':'2147483647'}));
  await api(proxy,'/tienda/productos/contexto',{productoIds:[...missing,pid]},400);
  await api(proxy,'/tienda/checkout/validar',{items:Array.from({length:51},()=>item)},400);
  await api(proxy,'/tienda/checkout/validar',{items:[]},400);
  await api(proxy,'/tienda/checkout/validar',{items:[{...item,unidades:4}]},409);
  ev.checks.apiBoundsAndIsolation='PASS';console.log('QA_LOTE43_API_LIMITS_AND_ISOLATION=PASS');
  const page=await ctx.newPage();
  const geometry=async selector=>{
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      await expect(page.locator(selector)).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({width:1280,height:900});
  };
  const ready=async selector=>{
    await expect(page.locator(selector)).toHaveAttribute('aria-busy','false',{timeout:30000});
    await expect(page.locator('.demo-note')).toHaveCount(0);
  };
  const stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  const money=amount=>page.evaluate(({currency,amount})=>new Intl.NumberFormat('es-HN',{style:'currency',currency}).format(amount),{currency:cfg.moneda||'HNL',amount});
  await page.goto(origin+'/tienda/carrito',{waitUntil:'domcontentloaded'});
  await ready('#carrito-principal');await expect(page.locator('.empty-cart')).toBeVisible();await geometry('#carrito-principal');
  await page.goto(origin+'/tienda/checkout',{waitUntil:'domcontentloaded'});
  await ready('#checkout-principal');await expect(page.getByRole('heading',{name:'Tu carrito está vacío'})).toBeVisible();await geometry('#checkout-principal');
  const keys=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('storefront:carrito:v2:')&&k.endsWith(':bd')));
  assert.deepEqual(keys,['storefront:carrito:v2:0:bd']);
  key=keys[0];
  assert.deepEqual(await stored(),[]);
  assert.deepEqual(requests,[]);
  ev.checks.publicIdentityAndPersistence='PASS';ev.checks.empty='PASS';
  console.log('QA_LOTE43_PUBLIC_IDENTITY_AND_EMPTY=PASS');
  const initial=[...missing.map(productoId=>({productoId,modeloClave:'base',unidades:1})),{...ref,precio:1,stock:999}];
  await page.evaluate(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});
  failContext=true;
  await page.goto(origin+'/tienda/carrito',{waitUntil:'domcontentloaded'});
  await expect(page.getByRole('heading',{name:'Tu selección permanece guardada'})).toBeVisible({timeout:30000});
  await expect(page.locator('.cart-item')).toHaveCount(0);
  assert.deepEqual(await stored(),initial);
  assert.deepEqual(requests,[missing,[pid]]);
  await geometry('#carrito-principal');
  await page.getByRole('button',{name:'Intentar de nuevo',exact:true}).click();
  await ready('#carrito-principal');
  await expect(page.locator('.cart-item')).toHaveCount(1);
  assert.deepEqual(requests,[missing,[pid],missing,[pid]]);
  const cart=page.locator('.cart-item');
  await expect(cart.getByRole('heading',{name,exact:true})).toBeVisible();
  const qty=cart.getByRole('spinbutton');
  await expect(qty).toHaveValue('2');await expect(qty).toHaveAttribute('max','3');
  await expect(cart.locator('.item-price strong')).toHaveText(await money(100));
  await expect(cart.locator('.item-total strong')).toHaveText(await money(200));
  await expect.poll(stored).toEqual([ref]);
  await cart.getByRole('button',{name:'Aumentar cantidad de '+name}).click();
  await expect(qty).toHaveValue('3');
  await expect(cart.getByRole('button',{name:'Aumentar cantidad de '+name})).toBeDisabled();
  await cart.getByRole('button',{name:'Disminuir cantidad de '+name}).click();
  await expect(qty).toHaveValue('2');await expect.poll(stored).toEqual([ref]);
  await geometry('#carrito-principal');
  ev.checks.atomicContextAndStock='PASS';console.log('QA_LOTE43_CART_RECOVERY=PASS');
  failQuote=true;
  await Promise.all([page.waitForURL(origin+'/tienda/checkout'),page.getByRole('link',{name:'Continuar al checkout'}).click()]);
  await expect(page.getByRole('heading',{name:'No podemos continuar todavía'})).toBeVisible({timeout:30000});
  await expect(page.getByRole('button',{name:'Preparar pedido por WhatsApp'})).toHaveCount(0);
  assert.deepEqual(await stored(),[ref]);await geometry('#checkout-principal');
  const response=page.waitForResponse(r=>new URL(r.url()).pathname===quotePath&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Reintentar validación'}).click();
  const quote=await response;assert.equal(quote.status(),200);assert.equal(quote.headers()['x-solqaryn-environment'],'QA');
  const envelope=await quote.json();assert.equal(envelope.success,true);verifyQuote(envelope.data);
  await ready('#checkout-principal');await expect(page.locator('.summary-lines li')).toHaveCount(1);
  await expect(page.locator('.summary-lines li')).toContainText(name);
  await expect(page.locator('.summary-lines li b')).toHaveText(await money(200));
  await expect(page.getByRole('button',{name:'Tarjeta no disponible'})).toBeDisabled();
  await expect(page.getByRole('textbox',{name:'Nombre completo'})).toHaveValue('');
  await geometry('#checkout-principal');
  assert.deepEqual(await stored(),[ref]);assert.equal(contextAborts,1);assert.equal(quoteAborts,1);
  assert.equal(ev.writes,0);
  ev.checks.checkoutRecoveryAndQuote='PASS';ev.browser='PASS';
  console.log('QA_LOTE43_CART_CHECKOUT_BROWSER=PASS widths=16 writes=0');
}finally{
  await browser.close();await writeFile(join(process.env.RUNNER_TEMP,'qa43-residual.json'),JSON.stringify(ev,null,2));
}
