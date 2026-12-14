import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const { chromium, expect } = require('@playwright/test');
const origin = 'https://solqarynqa-nu.vercel.app';
const api = origin + '/api';
const backend = 'https://solqaryn.onrender.com';
const widths = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const evidence = { lot: 41, sha: process.env.GITHUB_SHA, environment: 'QA', routes: {}, writes: 0, result: 'FAIL' };
const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('**/*', async route => {
    if (['GET','HEAD','OPTIONS'].includes(route.request().method())) await route.continue();
    else { evidence.writes++; await route.abort(); }
  });
  const page = await ctx.newPage();
  const get = async (url, status=200) => {
    const res = await ctx.request.get(url, { maxRedirects: 0, timeout: 25000, headers: { 'Cache-Control': 'no-cache' } });
    assert.equal(res.status(), status, 'HTTP status mismatch');
    if (status !== 200) return null;
    const body = await res.json();
    assert.equal(body.success, true, 'Public API envelope');
    assert.ok(body.data != null, 'Public API payload');
    return body.data;
  };
  for (const base of [api, backend]) {
    const res = await ctx.request.get(base + '/productos', { maxRedirects: 0 });
    assert.ok([401,403].includes(res.status()), 'Private catalog accessible anonymously');
  }
  evidence.privateGuard = 'PASS';
  const categories = await get(api + '/tienda/categorias');
  assert.ok(Array.isArray(categories));
  const category = categories.find(c => c.totalProductos > 0) ?? categories[0];
  const pathFor = c => '/tienda/categoria/' + encodeURIComponent(c.slug);
  const geometry = async (selector) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(selector)).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };
  const visit = async (path, selector, heading) => {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator(selector)).toHaveAttribute('aria-busy','false', { timeout: 45000 });
    await expect(page.locator(selector).getByRole('heading',{ level: 1, name: heading, exact: true })).toBeVisible({ timeout: 45000 });
    await expect(page.locator('.demo-note')).toHaveCount(0);
    await expect(page.locator(selector).locator('[role=alert]')).toHaveCount(0);
  };
  const catalog = async (path, heading, search = '', offers = false, categoryId = null) => {
    const pending = page.waitForResponse(r => {
      const u = new URL(r.url());
      return u.origin === origin && u.pathname === '/api/tienda/productos' && r.request().method() === 'GET'
        && u.searchParams.get('pageSize') === '12' && (u.searchParams.get('search') ?? '') === search
        && (u.searchParams.get('soloOfertas') === 'true') === offers
        && (u.searchParams.get('categoriaId') ?? '') === (categoryId === null ? '' : String(categoryId));
    }, { timeout: 45000 });
    await Promise.all([visit(path, '#catalogo-productos', heading), pending]);
    const res = await pending;
    assert.equal(res.status(),200);
    const envelope = await res.json();
    assert.equal(envelope.success,true);
    const data = envelope.data;
    assert.ok(Array.isArray(data.items) && Number.isSafeInteger(data.totalCount) && data.totalCount >= data.items.length);
    const cards = page.locator('#catalogo-productos article.product-card h2');
    await expect(cards).toHaveCount(data.items.length, { timeout: 30000 });
    const normalize = x => x.trim().replace(/\s+/g,' ');
    assert.deepEqual((await cards.allTextContents()).map(normalize).sort(), data.items.map(p => normalize(p.nombre)).sort(), 'Public UI/API product reconciliation');
    if (!data.items.length) await expect(page.locator('#catalogo-productos .state-card')).toBeVisible();
    if (offers) for (const p of data.items) assert.ok(p.ofertaActiva === true || p.modelos?.some(m => m.ofertaActiva === true), 'Non-offer returned in offers');
    await geometry('#catalogo-productos');
    return { items: data.items.length, total: data.totalCount, widths: widths.length };
  };
  evidence.routes.productos = await catalog('/tienda/productos','Productos');
  evidence.routes.ofertas = await catalog('/tienda/ofertas','Ofertas','',true);
  const absent = 'qa-cert-no-match-' + process.env.GITHUB_RUN_ID;
  const empty = await catalog('/tienda/productos?q=' + encodeURIComponent(absent),'Productos',absent);
  assert.equal(empty.total,0);
  await expect(page.getByRole('heading',{ name:'No encontramos coincidencias' })).toBeVisible();
  evidence.emptySearch = 'PASS';
  await visit('/tienda/categorias','.categories-page','Categorías');
  const cards = page.locator('.category-card a');
  await expect(cards).toHaveCount(categories.length);
  const hrefs = await cards.evaluateAll(links => links.map(a => new URL(a.href).pathname).sort());
  assert.deepEqual(hrefs,categories.map(pathFor).sort());
  await geometry('.categories-page');
  evidence.routes.categorias = { items: categories.length, widths: widths.length };
  const missing = '/tienda/categoria/' + absent;
  await get(api + '/tienda/categorias/' + absent,404);
  await visit(missing,'.category-page','No encontramos esta categoría');
  evidence.notFound = 'PASS';
  if (!category) { evidence.routes.categoria = 'NOT_RUN_NO_PUBLISHED_CATEGORY'; throw Error('No published category; certification incomplete'); }
  const detail = await get(api + '/tienda/categorias/' + encodeURIComponent(category.slug));
  assert.equal(detail.id, category.id);
  await visit('/tienda/categorias','.categories-page','Categorías');
  const navigation = page.waitForURL(origin + pathFor(category));
  await page.locator('.category-card a').filter({ hasText: category.nombre }).first().click();
  await navigation;
  await expect(page.locator('.category-page')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#categoria-title')).toHaveText(detail.nombre);
  await expect(page.locator('.category-products')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('.category-products [role=alert]')).toHaveCount(0);
  const items = await get(api + '/tienda/productos?page=1&pageSize=8&categoriaId=' + category.id + '&sortBy=Nombre&sortDirection=asc');
  const names = page.locator('.category-product-card h3');
  await expect(names).toHaveCount(items.items.length);
  assert.deepEqual((await names.allTextContents()).map(x=>x.trim()).sort(),items.items.map(p=>p.nombre.trim()).sort());
  if (!items.items.length) await expect(page.getByText('Aún no hay productos publicados en esta categoría')).toBeVisible();
  await geometry('.category-page');
  evidence.routes.categoria = { items: items.items.length, widths: widths.length };
  const link = page.getByRole('link',{ name:'Ver productos de esta categoría',exact:true });
  const href = await link.getAttribute('href');
  assert.ok(href && new URL(href,origin).searchParams.get('categoria') === category.slug);
  evidence.categoryFilter = await catalog(href,'Productos','',false,category.id);
  assert.equal(evidence.writes,0,'Non-read browser requests blocked');
  assert.ok(evidence.routes.productos.items > 0 && items.items.length > 0,'Populated LIVE catalog/category not exercised');
  evidence.result = 'PASS';
  console.log('QA_LOTE41_PUBLIC_LIVE=PASS');
} finally {
  await browser.close();
  await writeFile(join(process.env.RUNNER_TEMP,'qa-lote41-public-live.json'),JSON.stringify(evidence,null,2));
}
