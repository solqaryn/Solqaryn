import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const { chromium, expect } = require('@playwright/test');
const origin='https://solqarynqa-nu.vercel.app';
const prefix=process.env.QA42_PREFIX;
const pid=Number(process.env.QA42_OFFER),rid=Number(process.env.QA42_REGULAR);
assert.match(prefix,/^QA42TEST[0-9]{1,14}[a-f0-9]{12}$/);
assert.ok([pid,rid].every(x=>Number.isSafeInteger(x)&&x>0)&&pid!==rid);
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const ev={lot:42,sha:process.env.GITHUB_SHA,browser:'FAIL',writes:0,widths:widths.length,checks:{}};
const browser=await chromium.launch({headless:true});
try {
  const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    if(!['GET','HEAD','OPTIONS'].includes(route.request().method())){ev.writes++;await route.abort();return;}
    if(new URL(route.request().url()).origin!==origin){await route.abort();return;}
    await route.continue();
  });
  const page=await ctx.newPage();
  const read=async(path,headers={})=>{
    const r=await ctx.request.get(origin+path,{headers:{'Cache-Control':'no-cache',...headers}});
    assert.equal(r.status(),200);assert.equal(r.headers()['x-solqaryn-environment'],'QA');
    const e=await r.json();assert.equal(e.success,true);assert.ok(e.data);return e.data;
  };
  const bootstrap=await read('/api/tienda/bootstrap');
  assert.ok(Array.isArray(bootstrap.categorias)&&Array.isArray(bootstrap.destacados));
  const selected=bootstrap.destacados.find(p=>[pid,rid].includes(p.id));
  assert.ok(selected&&selected.slug&&selected.nombre.startsWith(prefix));
  const catalog=await read('/api/tienda/productos?page=1&pageSize=12&search='+encodeURIComponent(prefix));
  const item=catalog.items.find(p=>p.id===pid);assert.ok(item&&item.slug);
  const detailPath=p=>'/api/tienda/productos/'+encodeURIComponent(p.slug);
  const uiPath=p=>'/tienda/producto/'+encodeURIComponent(p.slug);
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
    await expect(page.locator(selector).locator('[role=alert]')).toHaveCount(0);
    await expect(page.locator('.demo-note')).toHaveCount(0);
  };
  await page.goto(origin+'/tienda',{waitUntil:'domcontentloaded'});
  await ready('.categories-section');await ready('.featured-section');
  await expect(page.locator('#hero-title')).toBeVisible();
  const card=page.locator('.featured-card').filter({has:page.getByRole('heading',{name:selected.nombre,exact:true})});
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('button',{name:'Ver '+selected.nombre})).toBeVisible();
  await expect(page.locator('.categories-section .category-card')).toHaveCount(Math.min(6,bootstrap.categorias.length));
  await geometry('#contenido-principal');ev.checks.portada='PASS';
  const response=page.waitForResponse(r=>new URL(r.url()).pathname===detailPath(selected)&&r.request().method()==='GET');
  await Promise.all([page.waitForURL(origin+uiPath(selected)),card.getByRole('button',{name:'Ver '+selected.nombre}).click()]);
  assert.equal((await response).status(),200);
  await ready('#detalle-producto');await expect(page.locator('#producto-title')).toHaveText(selected.nombre);
  ev.checks.navegacion='PASS';
  const expected=await read(detailPath(item));
  assert.equal(expected.id,pid);assert.equal(expected.nombre,item.nombre);
  const override=await read(detailPath(item),{'X-Empresa-Id':'2147483647'});
  assert.equal(override.id,pid);assert.equal(override.nombre,expected.nombre);
  await page.goto(origin+uiPath(item),{waitUntil:'domcontentloaded'});
  await ready('#detalle-producto');await expect(page.locator('#producto-title')).toHaveText(item.nombre);
  await expect(page.locator('.add-main')).toBeDisabled();
  await expect(page.locator('.favorite-toggle')).toHaveText('Inicia sesión para guardar');
  await expect(page.locator('.price-block')).toBeVisible();
  await geometry('#detalle-producto');ev.checks.detalle='PASS';ev.checks.aislamiento='PASS';
  const missing={slug:prefix.toLowerCase()+'-no-existe'};
  const missingResponse=page.waitForResponse(r=>new URL(r.url()).pathname===detailPath(missing)&&r.request().method()==='GET');
  await page.goto(origin+uiPath(missing),{waitUntil:'domcontentloaded'});
  assert.equal((await missingResponse).status(),404);
  await expect(page.getByRole('heading',{name:'No encontramos este producto'})).toBeVisible();
  await expect(page.locator('#detalle-producto')).toHaveAttribute('aria-busy','false');
  await geometry('#detalle-producto');ev.checks.noEncontrado='PASS';
  let injected=0;
  const url=origin+detailPath(item);
  const temporaryFailure=async route=>{
    if(route.request().method()==='GET'&&injected++===0){await route.abort('failed');return;}
    await route.fallback();
  };
  await page.route(url,temporaryFailure);
  await page.goto(origin+uiPath(item),{waitUntil:'domcontentloaded'});
  const alert=page.locator('#detalle-producto .state-card[role=alert]');
  await expect(alert).toBeVisible();
  await page.unroute(url,temporaryFailure);
  const retry=page.waitForResponse(r=>new URL(r.url()).pathname===detailPath(item)&&r.request().method()==='GET');
  await alert.getByRole('button',{name:'Intentar de nuevo'}).click();
  assert.equal((await retry).status(),200);
  await ready('#detalle-producto');await expect(page.locator('#producto-title')).toHaveText(item.nombre);
  assert.equal(injected,1);ev.checks.recuperacionTransporte='PASS';
  assert.equal(ev.writes,0);ev.browser='PASS';console.log('QA_LOTE42_PUBLIC_POPULATED_BROWSER=PASS');
}finally{await browser.close();await writeFile(join(process.env.RUNNER_TEMP,'qa42-residual.json'),JSON.stringify(ev,null,2));}
