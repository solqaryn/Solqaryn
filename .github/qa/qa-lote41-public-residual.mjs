import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const { chromium, expect } = require('@playwright/test');
const origin = 'https://solqarynqa-nu.vercel.app';
const prefix = process.env.QA41_PREFIX;
const cid = Number(process.env.QA41_CATEGORY), eid = Number(process.env.QA41_EMPTY);
const pid = Number(process.env.QA41_OFFER), rid = Number(process.env.QA41_REGULAR);
assert.match(prefix,/^QA41TEST[0-9]{1,14}[a-f0-9]{12}$/);
assert.ok([cid,eid,pid,rid].every(x=>Number.isSafeInteger(x)&&x>0)&&cid!==eid&&pid!==rid);
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const ev={lot:41,sha:process.env.GITHUB_SHA,browser:'FAIL',writes:0,widths:widths.length,checks:{}};
const browser=await chromium.launch({headless:true});
try {
  const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    if (!['GET','HEAD','OPTIONS'].includes(route.request().method())) {ev.writes++;await route.abort();return;}
    if (new URL(route.request().url()).origin!==origin) {await route.abort();return;}
    await route.continue();
  });
  const page=await ctx.newPage();
  const catRes=await ctx.request.get(origin+'/api/tienda/categorias',{headers:{'Cache-Control':'no-cache'}});
  assert.equal(catRes.status(),200);
  const data=await catRes.json();assert.equal(data.success,true);
  const cat=data.data.find(x=>x.id===cid),empty=data.data.find(x=>x.id===eid);
  assert.ok(cat&&empty&&cat.nombre===prefix+' Categoria'&&empty.nombre===prefix+' Vacia');
  const path=c=>'/tienda/categoria/'+encodeURIComponent(c.slug);
  const geometry=async selector=>{
    for(const width of widths){
      await page.setViewportSize({width,height:900});await expect(page.locator(selector)).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({width:1280,height:900});
  };
  const ready=async selector=>{
    await expect(page.locator(selector)).toHaveAttribute('aria-busy','false',{timeout:30000});
    await expect(page.locator(selector).locator('[role=alert]')).toHaveCount(0);
    await expect(page.locator('.demo-note')).toHaveCount(0);
  };
  const catalog=async (url,offers,ids,category=null,search=prefix)=>{
    const pending=page.waitForResponse(r=>{
      const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api/tienda/productos'&&r.request().method()==='GET'
        &&u.searchParams.get('pageSize')==='12'&&(u.searchParams.get('search')??'')===search
        &&(u.searchParams.get('soloOfertas')==='true')===offers&&(u.searchParams.get('categoriaId')??'')===(category===null?'':String(category));
    },{timeout:30000});
    await Promise.all([page.goto(origin+url,{waitUntil:'domcontentloaded'}),pending]);
    const r=await pending;assert.equal(r.status(),200);const envelope=await r.json();assert.equal(envelope.success,true);
    assert.equal(envelope.data.totalCount,ids.length);assert.deepEqual(envelope.data.items.map(x=>x.id).sort((a,b)=>a-b),[...ids].sort((a,b)=>a-b));
    await ready('#catalogo-productos');
    const cards=page.locator('#catalogo-productos article.product-card');await expect(cards).toHaveCount(ids.length);
    for(const id of ids){const name=prefix+(id===pid?' Oferta':' Regular');const card=cards.filter({has:page.getByRole('heading',{name,exact:true})});await expect(card).toHaveCount(1);await expect(card.getByRole('button',{name:'Agregar '+name})).toBeDisabled();}
    if(offers)await expect(cards.locator('.discount-badge')).toHaveCount(1);
    await geometry('#catalogo-productos');
  };
  await catalog('/tienda/productos?q='+encodeURIComponent(prefix),false,[pid,rid]);ev.checks.productos='PASS';
  await catalog('/tienda/ofertas?q='+encodeURIComponent(prefix),true,[pid]);ev.checks.ofertas='PASS';
  await page.goto(origin+'/tienda/categorias',{waitUntil:'domcontentloaded'});await ready('.categories-page');
  const catLink=page.locator('.category-card a').filter({hasText:cat.nombre});const emptyLink=page.locator('.category-card a').filter({hasText:empty.nombre});
  await expect(catLink).toHaveAttribute('href',path(cat));await expect(emptyLink).toHaveAttribute('href',path(empty));
  await geometry('.categories-page');ev.checks.categorias='PASS';
  await Promise.all([page.waitForURL(origin+path(cat)),catLink.click()]);await ready('.category-page');
  await expect(page.locator('#categoria-title')).toHaveText(cat.nombre);await ready('.category-products');
  const names=page.locator('.category-product-card h3');await expect(names).toHaveCount(2);
  assert.deepEqual((await names.allTextContents()).map(x=>x.trim()).sort(),[prefix+' Oferta',prefix+' Regular'].sort());
  await geometry('.category-page');ev.checks.categoriaPoblada='PASS';
  const href=await page.getByRole('link',{name:'Ver productos de esta categoría',exact:true}).getAttribute('href');
  assert.ok(href&&new URL(href,origin).searchParams.get('categoria')===cat.slug);
  await catalog(href,false,[pid,rid],cid,'');ev.checks.filtroCategoria='PASS';
  await page.goto(origin+path(empty),{waitUntil:'domcontentloaded'});await ready('.category-page');await ready('.category-products');
  await expect(page.locator('#categoria-title')).toHaveText(empty.nombre);await expect(page.locator('.category-product-card')).toHaveCount(0);
  await expect(page.getByText('Aún no hay productos publicados en esta categoría')).toBeVisible();await geometry('.category-page');ev.checks.categoriaVacia='PASS';
  assert.equal(ev.writes,0);ev.browser='PASS';console.log('QA_LOTE41_PUBLIC_POPULATED_BROWSER=PASS');
}finally{await browser.close();await writeFile(join(process.env.RUNNER_TEMP,'qa41-residual.json'),JSON.stringify(ev,null,2));}
