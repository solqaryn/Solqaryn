import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptsDir, '..');
const read = relative => readFile(path.join(frontendDir, relative), 'utf8');
const require = createRequire(import.meta.url);

const [
  indexHtml,
  appComponent,
  seoService,
  productoTs,
  categoriaTs,
  homeHtml,
  productosHtml,
  categoriasHtml,
  productoHtml,
  carritoHtml,
  headerHtml,
  categoriaHtml,
  vercelRaw,
  seoUtilsSource,
  sitemapSource
] = await Promise.all([
  read('src/index.html'),
  read('src/app/app.component.ts'),
  read('src/app/features/storefront/storefront-seo.service.ts'),
  read('src/app/features/storefront/storefront-producto.component.ts'),
  read('src/app/features/storefront/storefront-categoria.component.ts'),
  read('src/app/features/storefront/storefront.component.html'),
  read('src/app/features/storefront/storefront-productos.component.html'),
  read('src/app/features/storefront/storefront-categorias.component.html'),
  read('src/app/features/storefront/storefront-producto.component.html'),
  read('src/app/features/storefront/storefront-carrito.component.html'),
  read('src/app/features/storefront/storefront-header.component.html'),
  read('src/app/features/storefront/storefront-categoria.component.html'),
  read('vercel.json'),
  read('server/seo-utils.js'),
  read('api/sitemap.js')
]);

const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

expect(!/<title>[^<]*administrativ/i.test(indexHtml), 'El shell público no debe titularse como sistema administrativo.');
expect(indexHtml.includes('SOLQARYN | Plataforma empresarial'), 'El shell base debe identificar a SOLQARYN, no a un cliente.');
expect(indexHtml.includes('name="description"'), 'El shell debe incluir descripción SEO base.');
expect(!indexHtml.includes('assets/storefront-logo.png'), 'El shell base no debe usar el logo de Storefront como favicon global.');
expect(indexHtml.includes('name="robots" content="noindex,nofollow,noarchive"'), 'El shell base debe fallar cerrado para indexación.');
expect(indexHtml.includes('fonts.gstatic.com') && indexHtml.includes('crossorigin'), 'Las fuentes deben usar preconnect a gstatic para reducir bloqueo de render.');

for (const token of ['Title', 'Meta', 'link[rel="canonical"]', 'og:title', 'og:image', 'twitter:card', 'application/ld+json']) {
  expect(seoService.includes(token), `SEO dinámico debe conservar ${token}.`);
}
expect(seoService.includes('noindex,nofollow,noarchive'), 'SEO dinámico debe poder bloquear rutas privadas y entornos no publicados.');
expect(seoService.includes("return host === 'solqaryn-prod.vercel.app'"), 'El cliente solo debe habilitar indexación en el host productivo autorizado.');
expect(seoUtilsSource.includes("resolveEnvironmentBinding") && seoUtilsSource.includes("binding.seoIndexingEnabled") && seoUtilsSource.includes("new URL(binding.publicOrigin).hostname"), 'El SEO server-side debe usar binding explícito y fallar cerrado para cualquier host no autorizado.');
expect(!seoUtilsSource.includes('nombreComercial || data?.nombreVisibleSistema'), 'El SEO server-side nunca debe caer al nombre interno si falta la marca comercial.');
expect(!appComponent.includes('nombreComercial || this.identidad.nombreSistema()'), 'El SEO cliente nunca debe caer al nombre interno si falta la marca comercial.');
expect(!productoTs.includes('nombreComercial || this.identidad.nombreSistema()'), 'Producto público nunca debe caer al nombre interno.');
expect(!categoriaTs.includes('nombreComercial || this.identidad.nombreSistema()'), 'Categoría pública nunca debe caer al nombre interno.');
expect(sitemapSource.includes("res.statusCode = 503"), 'El sitemap debe responder 503 si no puede construir el catálogo completo.');
expect(sitemapSource.includes("Retry-After"), 'El sitemap incompleto debe pedir reintento y evitar cachear un 200 parcial.');
expect(seoService.includes("path === STOREFRONT_PATHS.productos"), 'Catálogo debe tener metadata propia.');
expect(seoService.includes("path === STOREFRONT_PATHS.ofertas"), 'Ofertas debe tener metadata propia.');
expect(seoService.includes("path === STOREFRONT_PATHS.categorias"), 'Categorías debe tener metadata propia.');
expect(appComponent.includes('this.aplicarContextoRuta(event.urlAfterRedirects)'), 'El router debe aplicar identidad, tema y SEO según el contexto de cada navegación.');
expect(appComponent.includes('StorefrontIdentidadService'), 'El storefront debe usar una identidad distinta del shell SOLQARYN.');
expect(appComponent.includes("this.seo.aplicarNoIndex('SOLQARYN')"), 'Las rutas de plataforma no deben heredar SEO/branding de un cliente.');
for (const [name, html] of [
  ['header público', headerHtml],
  ['home público', homeHtml],
  ['catálogo público', productosHtml],
  ['categorías públicas', categoriasHtml],
  ['categoría pública', categoriaHtml],
  ['producto público', productoHtml]
]) {
  expect(!html.includes('identidad.nombreSistema()'), `${name} no debe renderizar el nombre interno del sistema.`);
}
expect(productoTs.includes('this.seo.aplicarProducto('), 'Producto debe publicar title/description/canonical/OG propios.');
expect(categoriaTs.includes('this.seo.aplicarCategoria('), 'Categoría debe publicar metadata propia.');
expect(productoTs.includes('this.seo.aplicarNoIndex('), 'Producto no encontrado/error debe quedar noindex.');
expect(categoriaTs.includes('this.seo.aplicarNoIndex('), 'Categoría no encontrada/error debe quedar noindex.');

for (const [name, html] of [
  ['home', homeHtml],
  ['catálogo', productosHtml],
  ['categorías', categoriasHtml],
  ['producto', productoHtml],
  ['carrito', carritoHtml]
]) {
  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map(match => match[0]);
  expect(images.every(tag => /\bwidth\s*=/.test(tag) && /\bheight\s*=/.test(tag)), `Las imágenes de ${name} deben reservar width/height para evitar CLS.`);
}
expect(homeHtml.includes('fetchpriority="high"'), 'La imagen LCP de portada debe conservar fetchpriority high.');
expect(productosHtml.includes('loading="lazy"') && productosHtml.includes('decoding="async"'), 'Imágenes de catálogo deben mantener lazy loading y decoding async.');
expect(productoHtml.includes('loading="lazy"') && productoHtml.includes('fetchpriority="high"'), 'Detalle debe separar imagen LCP de imágenes lazy.');

let vercel;
try { vercel = JSON.parse(vercelRaw); } catch { vercel = null; }
expect(Boolean(vercel), 'vercel.json debe ser JSON válido.');
if (vercel) {
  const rewrites = Array.isArray(vercel.rewrites) ? vercel.rewrites : [];
  expect(rewrites.some(item => item.source === '/robots.txt' && item.destination === '/api/robots'), 'Vercel debe exponer /robots.txt dinámico.');
  expect(rewrites.some(item => item.source === '/sitemap.xml' && item.destination === '/api/sitemap'), 'Vercel debe exponer /sitemap.xml dinámico.');
  expect(rewrites.some(item => item.source === '/tienda/producto/:slug' && String(item.destination).includes('kind=product')), 'Bots de producto deben recibir HTML OG server-side.');
  expect(rewrites.some(item => item.source === '/tienda/categoria/:slug' && String(item.destination).includes('kind=category')), 'Bots de categoría deben recibir HTML SEO server-side.');
  expect(rewrites.some(item => item.source === '/api/:path*'), 'El proxy API existente debe preservarse.');
  expect(!rewrites.some(item => item.source === '/' && String(item.destination).includes('kind=home')), 'La raiz SOLQARYN no debe reescribirse al SEO del cliente Storefront.');
  expect(rewrites.some(item => item.source === '/api/:path*' && item.destination === '/api/backend-proxy?path=:path*'), 'El proxy API debe usar la frontera project-bound local y no seleccionar Render por hostname.');
  expect(!rewrites.some(item => String(item.destination).includes('onrender.com')), 'Vercel no debe contener fallback directo a Render DEV/PROD.');
  expect(rewrites.at(-1)?.source === '/(.*)' && rewrites.at(-1)?.destination === '/index.html', 'El fallback SPA debe permanecer al final.');
}

const previousBindingEnv = {
  SOLQARYN_ENV: process.env.SOLQARYN_ENV,
  API_UPSTREAM: process.env.API_UPSTREAM,
  PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN,
  SEO_INDEXING_ENABLED: process.env.SEO_INDEXING_ENABLED,
  SOLQARYN_PUBLIC_STORE_SIGNING_KEY: process.env.SOLQARYN_PUBLIC_STORE_SIGNING_KEY,
  SOLQARYN_PUBLIC_STORE_PROOF_ENABLED: process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED
};
process.env.SOLQARYN_ENV = 'PROD';
process.env.API_UPSTREAM = 'https://solqaryn-api-prod.onrender.com';
process.env.PUBLIC_ORIGIN = 'https://solqaryn-prod.vercel.app';
process.env.SEO_INDEXING_ENABLED = 'true';
process.env.SOLQARYN_PUBLIC_STORE_SIGNING_KEY =
  'TEST_ONLY_PUBLIC_IDENTITY_SEO_HMAC_SECRET_2026';
process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED = 'true';

const seoHandler = require('../api/seo.js');
const robotsHandler = require('../api/robots.js');
const sitemapHandler = require('../api/sitemap.js');

function responseMock() {
  const headers = new Map();
  return {
    statusCode: 200,
    body: '',
    setHeader(name, value) { headers.set(String(name).toLowerCase(), String(value)); },
    end(value = '') { this.body = String(value); },
    header(name) { return headers.get(String(name).toLowerCase()) || ''; }
  };
}

const originalFetch = globalThis.fetch;
const invalidPublicImageUrls = [
  'javascript:alert(1)', 'data:image/svg+xml,%3Csvg%3E', 'file:///tmp/private',
  'ftp://cdn.example.com/x.png', 'https://fixture:secret@cdn.example.com/x.png',
  '//fixture:secret@cdn.example.com/x.png', 'https://', 'https:relative.png',
  'https://cdn.example.com/a\nb.png', '\\cdn.example.com\\x.png', '?q=1', '#fragment'
];
const validPublicImageUrls = [
  ['/assets/logo.png', 'https://solqaryn-prod.vercel.app/assets/logo.png'],
  ['assets/a.png', 'https://solqaryn-prod.vercel.app/assets/a.png'],
  ['https://cdn.example.com/a%2Fb.png?sig=a%2Bb%3D', 'https://cdn.example.com/a%2Fb.png?sig=a%2Bb%3D'],
  ['http://cdn.example.com/x.png', 'http://cdn.example.com/x.png'],
  ['//cdn.example.com/a.png', 'https://cdn.example.com/a.png'],
  ['  /assets/a.png  ', 'https://solqaryn-prod.vercel.app/assets/a.png']
];
const withoutImageMetadata = response => response.statusCode === 200 &&
  response.body.includes('name="twitter:card" content="summary"') &&
  !response.body.includes('property="og:image"') && !response.body.includes('property="og:image:alt"') &&
  !response.body.includes('name="twitter:image"') && !response.body.includes('name="twitter:image:alt"') &&
  !response.body.includes('"image":');
let forceSitemapFailure = false;
let redirectedUpstreamPath = null;
let sitemapProductPageOverride = null;
let sitemapCategoryOverride = null;
let sitemapProductSuccess = true;
let sitemapCategorySuccess = true;
let forceMissingCommercial = false;
let brandOverride = null;
let detailOverride = null;
let transportOverride = null;
const { createHmac } = await import('node:crypto');
const signedCatalogCalls = [];
let upstreamCalls = 0;
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  upstreamCalls++;
  const path = new URL(url).pathname;
  expect(options.redirect === 'error', 'SEO no debe reenviar una prueba HMAC a un destino redirigido.');
  if (redirectedUpstreamPath === path) {
    if (options.redirect === 'error') throw new TypeError('Redirect refused by fetch');
    throw new Error('SEO intentó seguir una redirección no autorizada.');
  }
  if (path.startsWith('/tienda/productos') || path.startsWith('/tienda/categorias')) {
    const h = options.headers || {};
    const canonical = ['v2', h['x-solqaryn-store-at'], 'GET', path,
      'solqaryn-prod.vercel.app', '-', h['x-solqaryn-store-nonce']].join('\n');
    const expected = createHmac('sha256', process.env.SOLQARYN_PUBLIC_STORE_SIGNING_KEY)
      .update(canonical, 'utf8').digest('hex');
    expect(h['x-solqaryn-store-origin'] === 'solqaryn-prod.vercel.app' &&
      h['x-solqaryn-store-key'] === '-' && h['x-solqaryn-store-proof'] === expected &&
      /^[0-9a-f]{32}$/.test(h['x-solqaryn-store-nonce'] || ''),
      'El catálogo SEO debe usar firma HMAC v2 exacta del path y host verificado.');
    signedCatalogCalls.push({ path, nonce: h['x-solqaryn-store-nonce'] });
  }
  if (forceSitemapFailure && url.includes('/tienda/')) {
    return new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } });
  }
  let payload;
  if (url.includes('/empresa-configuracion/publica')) {
    throw new Error('SEO no puede consultar la ruta pública global sin empresa.');
  }
  if (url.includes('/tienda/configuracion')) {
    expect(typeof options.headers?.['x-solqaryn-store-proof'] === 'string' &&
      /^[a-f0-9]{64}$/.test(options.headers['x-solqaryn-store-proof']),
      'El metadata SEO requiere firma HMAC v2 generada por el servidor.');
    payload = brandOverride ?? (forceMissingCommercial
      ? { success: true, data: { nombreComercial: '', nombreVisibleSistema: 'Sistema Interno', eslogan: 'Compra en línea', logoUrl: '/assets/storefront-logo.png', moneda: 'USD' } }
      : { success: true, data: { nombreComercial: 'Storefront', nombreVisibleSistema: 'Sistema Interno', eslogan: 'Compra en línea', logoUrl: '/assets/storefront-logo.png', moneda: 'USD' } });
  } else if (detailOverride && /^\/tienda\/(productos|categorias)\/[^/]+$/.test(path)) {
    payload = detailOverride;
  } else if (url.includes('/tienda/productos/producto-seo-11')) {
    payload = {
      success: true,
      data: {
        id: 11, slug: 'producto-seo-11', nombre: 'Producto SEO 11', descripcion: 'Descripción SEO verificable.',
        categoriaNombre: 'Tecnología', marcaNombre: 'Marca SEO', precio: 1299, precioOferta: 999, ofertaActiva: true,
        cantidadDisponible: 3, estaAgotado: false, activo: true, sku: 'SEO-11',
        imagenPrincipalUrl: 'https://cdn.example.com/producto-seo-11.jpg',
        imagenes: [{ url: 'https://cdn.example.com/producto-seo-11.jpg', orden: 1, esPrincipal: true }],
        modelos: []
      }
    };
  } else if (url.includes('/tienda/categorias/tecnologia-11')) {
    payload = { success: true, data: { id: 11, slug: 'tecnologia-11', nombre: 'Tecnología SEO', descripcion: 'Categoría SEO.', totalProductos: 1 } };
  } else if (url.endsWith('/tienda/categorias')) {
    payload = { success: sitemapCategorySuccess, data: sitemapCategoryOverride ?? [{ id: 11, slug: 'tecnologia-11', nombre: 'Tecnología SEO', descripcion: 'Categoría SEO.', totalProductos: 1 }] };
  } else if (url.includes('/tienda/productos?page=') && sitemapProductPageOverride) {
    payload = { success: sitemapProductSuccess, data: sitemapProductPageOverride(Number(new URL(url).searchParams.get('page'))) };
  } else if (url.includes('/tienda/productos?page=')) {
    payload = {
      success: true,
      data: {
        items: [{ id: 11, slug: 'producto-seo-11', nombre: 'Producto SEO 11', activo: true, fechaCreacion: '2026-09-18T00:00:00Z' }],
        page: 1, pageSize: 96, totalCount: 1
      }
    };
  } else {
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
  }
  if (transportOverride?.path === path) {
    return new Response(transportOverride.raw ?? JSON.stringify(payload), { status: transportOverride.status, headers: transportOverride.headers });
  }
  return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
};

try {
  const prodReq = { method: 'GET', headers: { host: 'solqaryn-prod.vercel.app' }, query: { kind: 'product', slug: 'producto-seo-11' } };
  const seoRes = responseMock();
  await seoHandler(prodReq, seoRes);
  expect(seoRes.statusCode === 200, 'HTML SEO de producto debe responder 200.');
  expect(seoRes.body.includes('property="og:title" content="Producto SEO 11 | Storefront"'), 'Open Graph debe exponer el nombre real del producto.');
  expect(seoRes.body.includes('property="og:image" content="https://cdn.example.com/producto-seo-11.jpg"'), 'Open Graph debe exponer la imagen real del producto.');
  expect(seoRes.body.includes('rel="canonical" href="https://solqaryn-prod.vercel.app/tienda/producto/producto-seo-11"'), 'HTML SEO debe usar canonical por slug.');
  expect(seoRes.body.includes('"@type":"Product"'), 'HTML SEO de producto debe incluir Product JSON-LD.');
  expect(seoRes.body.includes('"priceCurrency":"USD"'), 'JSON-LD server-side debe respetar la moneda pública configurada.');
  expect(seoRes.header('x-robots-tag').startsWith('index,follow'), 'Producción debe permitir indexación del producto.');

  // The public C# DTOs use Int32 for identities, availability and pagination.
  // Test original JSON tokens so Number rounding cannot manufacture an integer.
  const exactProduct = {
    id: 11, slug: 'producto-seo-11', nombre: 'Producto SEO 11', precio: 1299,
    precioOferta: 999, ofertaActiva: true, cantidadDisponible: 3,
    estaAgotado: false, activo: true, imagenes: []
  };
  const exactCategory = { id: 11, slug: 'tecnologia-11', nombre: 'Tecnologia SEO' };
  const exactPage = { items: [{ id: 11, slug: 'producto-seo-11', activo: true }],
    page: 1, pageSize: 96, totalCount: 1 };
  try {
    const productPath = '/tienda/productos/producto-seo-11';
    const categoryPath = '/tienda/categorias/tecnologia-11';
    const categoriesPath = '/tienda/categorias';
    const pagePath = '/tienda/productos';
    const p = (patch) => ({ ...exactProduct, ...patch });
    const c = (patch) => ({ ...exactCategory, ...patch });
    const page = (patch) => ({ ...exactPage, ...patch });
    const roundedId = '11.00000000000000001';
    const cases = [
      [productPath, 'product', p({ id: 'TOKEN' }), roundedId, false],
      [productPath, 'product', p({ id: 'TOKEN' }), '1.1e1', false],
      [productPath, 'product', p({ cantidadDisponible: 'TOKEN' }), '3.00000000000000001', false],
      [productPath, 'product', p({ cantidadDisponible: 'TOKEN', estaAgotado: true }), '1e-999', false],
      [productPath, 'product', p({ cantidadDisponible: 'TOKEN', estaAgotado: true }), '-0', false],
      [categoryPath, 'category', c({ id: 'TOKEN' }), roundedId, false],
      [categoriesPath, 'sitemap', [c({ id: 'TOKEN' })], roundedId, false],
      [pagePath, 'sitemap', page({ items: [{ ...exactPage.items[0], id: 'TOKEN' }] }), roundedId, false],
      [pagePath, 'sitemap', page({ page: 'TOKEN' }), '1.00000000000000001', false],
      [pagePath, 'sitemap', page({ pageSize: 'TOKEN' }), '96.000000000000001', false],
      [pagePath, 'sitemap', page({ totalCount: 'TOKEN' }), '1.00000000000000001', false],
      [pagePath, 'sitemap', page({ items: [], totalCount: 'TOKEN' }), '1e-999', false],
      [productPath, 'product', p({ id: 'TOKEN' }), '11', true],
      [productPath, 'product', p({ cantidadDisponible: 'TOKEN', estaAgotado: true }), '0', true],
      [productPath, 'product', p({ cantidadDisponible: 'TOKEN' }), '2147483647', true],
      [categoryPath, 'category', c({ id: 'TOKEN' }), '11', true],
      [categoriesPath, 'sitemap', [c({ id: 'TOKEN' })], '11', true],
      [pagePath, 'sitemap', page({ pageSize: 'TOKEN' }), '96', true],
      [pagePath, 'sitemap', page({ items: [], totalCount: 'TOKEN' }), '0', true]
    ];
    for (const [path, kind, data, token, accepted] of cases) {
      const raw = JSON.stringify({ success: true, data }).replace('"TOKEN"', token);
      transportOverride = { path, status: 200, headers: { 'content-type': 'application/json' }, raw };
      const response = responseMock();
      if (kind === 'sitemap') await sitemapHandler(prodReq, response);
      else await seoHandler({ ...prodReq, query: { kind, slug: kind === 'product' ? 'producto-seo-11' : 'tecnologia-11' } }, response);
      expect(accepted ? response.statusCode === 200 &&
          (kind === 'sitemap' ? response.body.includes('<loc>') : response.body.includes('rel="canonical"')) :
        response.statusCode === 503 && response.header('cache-control') === 'no-store' &&
          response.header('x-robots-tag').startsWith('noindex') && !response.body.includes('<loc>') &&
          !response.body.includes('rel="canonical"') && !response.body.includes('application/ld+json'),
        'El entero original del catalogo debe conservar el contrato Int32: ' + path + ' ' + token);
    }
  } finally {
    transportOverride = null;
  }

  // A signed, syntactically valid DTO is not a complete representation if
  // the upstream returns a partial/non-200 response or a non-JSON media type.
  // Exercise all five public upstream GET boundaries using the real handlers.
  try {
    const invalidTransport = [
      { status: 206, headers: { 'content-type': 'application/json', 'content-range': 'bytes 0-60/100' } },
      { status: 200, headers: { 'content-type': 'application/json', 'content-range': 'bytes 0-60/100' } },
      { status: 201, headers: { 'content-type': 'application/json' } },
      { status: 202, headers: { 'content-type': 'application/json' } },
      { status: 200, headers: { 'content-type': 'text/html' } },
      { status: 200, headers: { 'content-type': 'text/plain' } },
      { status: 200, headers: { 'content-type': 'application/json, text/html' } },
      { status: 200, headers: { 'content-type': 'application/json; charset=utf-8, text/plain' } },
      { status: 200, headers: { 'content-type': 'application/json; charset=utf-8, application/json' } },
      { status: 200, headers: { 'content-type': 'application/json; charset=iso-8859-1' } },
      { status: 200, headers: { 'content-type': 'application/json; charset=utf-8; charset=iso-8859-1' } }
    ];
    const boundaries = [
      ['/tienda/configuracion', seoHandler, prodReq, false],
      ['/tienda/configuracion', sitemapHandler, prodReq, true],
      ['/tienda/productos/producto-seo-11', seoHandler, prodReq, false],
      ['/tienda/categorias/tecnologia-11', seoHandler,
        { ...prodReq, query: { kind: 'category', slug: 'tecnologia-11' } }, false],
      ['/tienda/productos', sitemapHandler, prodReq, true],
      ['/tienda/categorias', sitemapHandler, prodReq, true]
    ];
    for (const [path, handler, request, sitemap] of boundaries) {
      for (const fixture of invalidTransport) {
        transportOverride = { path, ...fixture };
        const denied = responseMock();
        await handler(request, denied);
        expect(denied.statusCode === 503 && denied.header('cache-control') === 'no-store' &&
          denied.header('x-robots-tag').startsWith('noindex') &&
          (sitemap ? denied.header('retry-after') === '300' && !denied.body.includes('<loc>') :
            !denied.body.includes('rel="canonical"') && !denied.body.includes('application/ld+json')),
          'Transporte parcial, no integral o no JSON debe fallar cerrado en ' + path + '.');
      }
      for (const contentType of ['application/json', 'Application/JSON; charset=UTF-8', 'application/json; charset="utf-8"']) {
        transportOverride = { path, status: 200, headers: { 'content-type': contentType } };
        const positive = responseMock();
        await handler(request, positive);
        expect(positive.statusCode === 200 && (sitemap ? positive.body.includes('<loc>') :
          positive.body.includes('rel="canonical"')), 'JSON 200 UTF-8 conserva metadata en ' + path + '.');
      }
    }
  } finally {
    transportOverride = null;
  }

  // Direct endpoint access and repeated query parameters must not create
  // inherited/phantom canonicals or fetch a different catalog identity.
  for (const query of [
    { kind: 'constructor' }, { kind: '__proto__' }, { kind: 'unknown' },
    { kind: ['home'] }, { kind: ['home', 'product'] }, {},
    { kind: 'product', slug: ['producto-seo-11'] },
    { kind: 'category', slug: ['tecnologia-11', 'otra-12'] },
    { kind: 'product', slug: 'invalid' }, { kind: 'category', slug: '2147483648' }
  ]) {
    const before = upstreamCalls;
    const rejected = responseMock();
    await seoHandler({ ...prodReq, query }, rejected);
    expect(rejected.statusCode === 404 && rejected.header('cache-control') === 'no-store' &&
      rejected.header('x-robots-tag').startsWith('noindex') &&
      !rejected.body.includes('rel="canonical"') && !rejected.body.includes('application/ld+json') &&
      upstreamCalls === before,
      'Ruta SEO desconocida o selector ambiguo no debe consultar upstream ni emitir canonical.');
  }
  for (const [kind, route] of [
    ['home', '/tienda'], ['products', '/tienda/productos'],
    ['offers', '/tienda/ofertas'], ['categories', '/tienda/categorias']
  ]) {
    const valid = responseMock();
    await seoHandler({ ...prodReq, query: { kind } }, valid);
    expect(valid.statusCode === 200 && valid.body.includes('rel="canonical" href="https://solqaryn-prod.vercel.app' + route + '"') &&
      valid.header('x-robots-tag').startsWith('index,follow'),
      'Las cuatro rutas SEO estáticas declaradas conservan canonical e indexación.');
  }

  forceMissingCommercial = true;
  const noCommercialRes = responseMock();
  await seoHandler(prodReq, noCommercialRes);
  expect(noCommercialRes.statusCode === 503 && noCommercialRes.header('x-robots-tag').startsWith('noindex'),
    'Sin identidad comercial verificada, el SEO debe fallar cerrado con 503 y noindex.');
  expect(!noCommercialRes.body.includes('Sistema Interno'), 'El nombre interno no debe filtrarse al HTML SEO.');
  const missingBrandBefore = upstreamCalls;
  const missingBrandSitemap = responseMock();
  await sitemapHandler(prodReq, missingBrandSitemap);
  expect(missingBrandSitemap.statusCode === 503 && missingBrandSitemap.header('cache-control') === 'no-store' &&
    missingBrandSitemap.header('retry-after') === '300' && !missingBrandSitemap.body.includes('<loc>') &&
    upstreamCalls === missingBrandBefore + 1, 'Sin identidad comercial, sitemap no debe descubrir catálogo ni cachear URLs.');
  forceMissingCommercial = false;

  // Signed transport cannot turn a malformed upstream identity into verified metadata.
  try {
    const identity = { nombreComercial: 'Storefront', moneda: 'USD', eslogan: 'Compra', logoUrl: null };
    // A verified brand may omit an invalid optional logo, never publish it.
    for (const logoUrl of invalidPublicImageUrls) {
      brandOverride = { success: true, data: { ...identity, logoUrl } };
      const response = responseMock();
      await seoHandler({ ...prodReq, query: { kind: 'home' } }, response);
      expect(withoutImageMetadata(response) && response.body.includes('Storefront'),
        'Logo público inválido debe omitirse sin filtrar datos ni romper identidad.');
    }
    for (const [logoUrl, expected] of validPublicImageUrls) {
      brandOverride = { success: true, data: { ...identity, logoUrl } };
      const response = responseMock();
      await seoHandler({ ...prodReq, query: { kind: 'home' } }, response);
      expect(response.statusCode === 200 && response.body.includes('property="og:image" content="' + expected + '"'),
        'Logo HTTP(S) o relativo válido conserva metadata.');
    }
    brandOverride = null;
    const malformedIdentities = [
      { success: 'false', data: identity },
      { success: 1, data: identity },
      { success: true, data: { ...identity, nombreComercial: 42 } },
      { success: true, data: { ...identity, nombreComercial: true } },
      { success: true, data: { ...identity, nombreComercial: { name: 'Internal' } } },
      { success: true, data: { ...identity, nombreComercial: ['Storefront'] } },
      { success: true, data: { ...identity, eslogan: { text: 'Internal' } } },
      { success: true, data: { ...identity, logoUrl: ['https://example.com/x.png'] } },
      { success: true, data: { ...identity, moneda: ['USD'] } },
      ...['US', 'US$', 'USDOLLAR', '123', '\u0131SD', '\u00dfD', 'U\u017fD'].map(moneda =>
        ({ success: true, data: { ...identity, moneda } }))
    ];
    for (const fixture of malformedIdentities) {
      brandOverride = fixture;
      for (const query of [{ kind: 'home' }, prodReq.query]) {
        const before = upstreamCalls;
        const denied = responseMock();
        await seoHandler({ ...prodReq, query }, denied);
        expect(denied.statusCode === 503 && denied.header('cache-control') === 'no-store' &&
          denied.header('x-robots-tag').startsWith('noindex') &&
          !denied.body.includes('rel="canonical"') && !denied.body.includes('application/ld+json') &&
          upstreamCalls === before + 1,
          'Identidad mal tipada no debe publicar metadata ni iniciar lectura de catálogo.');
      }
      const before = upstreamCalls;
      const deniedSitemap = responseMock();
      await sitemapHandler(prodReq, deniedSitemap);
      expect(deniedSitemap.statusCode === 503 && deniedSitemap.header('cache-control') === 'no-store' &&
        deniedSitemap.header('retry-after') === '300' && deniedSitemap.header('x-robots-tag') === 'noindex' &&
        !deniedSitemap.body.includes('<loc>') && upstreamCalls === before + 1,
        'Identidad mal tipada no debe permitir sitemap ni iniciar lectura de catálogo.');
    }
    for (const fixture of [
      { success: true, data: identity },
      { success: true, data: { nombreComercial: 'Storefront' } },
      ...[null, ' ', 'usd', ' HNL ', 'EUR'].map(moneda =>
        ({ success: true, data: { ...identity, moneda } })),
      { success: true, data: { ...identity, nombreComercial: ' Storefront ', logoUrl: 'https://cdn.example.com/logo.png' } }
    ]) {
      brandOverride = fixture;
      for (const query of [{ kind: 'home' }, prodReq.query]) {
        const valid = responseMock();
        await seoHandler({ ...prodReq, query }, valid);
        expect(valid.statusCode === 200 && valid.body.includes('rel="canonical"') &&
          valid.body.includes('Storefront') && valid.header('x-robots-tag').startsWith('index,follow'),
          'Identidad tipada válida, opcionales ausentes/nulos y espacios exteriores deben conservar compatibilidad.');
        if (query.kind === 'product') {
          const expectedCurrency = fixture.data.moneda?.trim().toUpperCase() || 'HNL';
          expect(valid.body.includes('"priceCurrency":"' + expectedCurrency + '"'),
            'La moneda pública válida debe conservarse sin reclasificación.');
        }
      }
      const validSitemap = responseMock();
      await sitemapHandler(prodReq, validSitemap);
      expect(validSitemap.statusCode === 200 && validSitemap.header('cache-control').startsWith('public,') &&
        validSitemap.body.includes('<loc>https://solqaryn-prod.vercel.app/tienda</loc>'),
        'Identidad tipada válida debe conservar sitemap público y cacheable.');
    }
  } finally {
    brandOverride = null;
  }

  const customHostRes = responseMock();
  await seoHandler({ method: 'GET', headers: { host: 'staging.example.com' }, query: { kind: 'product', slug: 'producto-seo-11' } }, customHostRes);
  expect(customHostRes.header('x-robots-tag').startsWith('noindex'), 'Un dominio custom no autorizado debe permanecer noindex.');
  expect(customHostRes.statusCode === 503 &&
    !customHostRes.body.includes('rel="canonical"'),
    'Un host no autorizado nunca debe publicar canonical ni contenido empresarial.');

  const robotsProd = responseMock();
  await robotsHandler({ method: 'GET', headers: { host: 'solqaryn-prod.vercel.app' }, query: {} }, robotsProd);
  // Evaluate the emitted rules with longest literal-path precedence, not merely substrings.
  function robotsAllows(body,path){const rules=body.split("\n").map(l=>/^(Allow|Disallow): (.+)$/.exec(l)).filter(Boolean).map(m=>{let pattern=m[2];const end=pattern.endsWith("$");if(end)pattern=pattern.slice(0,-1);return {allow:m[1]==="Allow",specificity:pattern.replaceAll("*","").length,rx:new RegExp("^"+pattern.split("*").map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join(".*")+(end?"$":""))}}).filter(r=>r.rx.test(path)).sort((a,b)=>b.specificity-a.specificity||Number(b.allow)-Number(a.allow));return rules[0]?.allow??true}
  const publicRobotPaths = ["/","/tienda","/tienda/","/tienda/productos","/tienda/ofertas","/tienda/categorias","/tienda/producto/teclado-11","/tienda/categoria/perifericos-4","/tienda/producto/caf%C3%A9-1","/tienda/producto/11","/tienda/categoria/4"];
  const blockedRobotPaths = ["/tienda/pedido","/tienda/pedido/7","/tienda/carrito","/tienda/checkout","/tienda/cuenta","/tienda/desconocida","/tienda/productos/privado","/tienda/producto/teclado-11/privado","/tienda/producto/teclado-11?token=fixture","/tienda/categoria/perifericos-4/privado","/tienda/categoria/perifericos-4?token=fixture","/dashboard","/tienda/producto/unknown/private-11","/tienda/producto/unknown?test=private-11","/tienda/productos?token=fixture"];
  for (const path of publicRobotPaths) expect(robotsAllows(robotsProd.body, path), 'Ruta pública bloqueada: ' + path);
  for (const path of blockedRobotPaths) expect(!robotsAllows(robotsProd.body, path), 'Ruta fuera de allowlist: ' + path);
  expect(!robotsProd.body.split('\n').includes('Allow: /tienda/'), 'No permitir prefijo arbitrario de tienda.');
  expect(robotsProd.body.includes('Disallow: /tienda/checkout'), 'robots debe bloquear checkout.');
  expect(robotsProd.body.includes('Disallow: /tienda/pedido'), 'robots debe bloquear referencias de pedido.');

  const robotsPreview = responseMock();
  await robotsHandler({ method: 'GET', headers: { host: 'solqaryn-dev-preview.vercel.app' }, query: {} }, robotsPreview);
  expect(robotsPreview.body.trim() === 'User-agent: *\nDisallow: /', 'Preview/dev debe bloquear toda indexación.');

  const robotsCustom = responseMock();
  await robotsHandler({ method: 'GET', headers: { host: 'staging.example.com' }, query: {} }, robotsCustom);
  expect(robotsCustom.body.trim() === 'User-agent: *\nDisallow: /', 'Hosts custom no autorizados también deben bloquear toda indexación.');

  // The public proxy's strict direct Host boundary must also govern SEO.
  // These requests must not fetch a catalog or publish a cacheable sitemap.
  const deniedHosts = [
    { host: 'staging.example.com' },
    { host: 'solqaryn-prod.vercel.app:443' },
    { host: 'solqaryn-prod.vercel.app.evil.example' },
    { host: ' solqaryn-prod.vercel.app' },
    { host: ['solqaryn-prod.vercel.app'] },
    { host: 'solqaryn-prod.vercel.app, evil.example' },
    {}
  ];
  const savedFetch = globalThis.fetch;
  let deniedFetches = 0;
  globalThis.fetch = async () => {
    deniedFetches++;
    throw new Error('Unexpected upstream request from denied SEO host');
  };
  try {
    for (const headers of deniedHosts) {
      const req = {
        method: 'GET',
        headers: { ...headers, 'x-forwarded-host': 'solqaryn-prod.vercel.app' },
        query: { kind: 'product', slug: 'producto-seo-11' }
      };
      const deniedRobots = responseMock();
      const deniedSitemap = responseMock();
      const deniedSeo = responseMock();
      await robotsHandler(req, deniedRobots);
      await sitemapHandler(req, deniedSitemap);
      await seoHandler(req, deniedSeo);
      expect(deniedRobots.body.trim() === 'User-agent: *\nDisallow: /' &&
        deniedRobots.header('cache-control') === 'no-store',
        'Host directo inválido no puede permitir robots mediante forwarded-host.');
      expect(deniedSitemap.statusCode === 200 &&
        !deniedSitemap.body.includes('<loc>') &&
        deniedSitemap.header('cache-control') === 'no-store',
        'Host directo inválido no puede descubrir URLs mediante forwarded-host.');
      expect(deniedSeo.statusCode === 503 &&
        deniedSeo.header('x-robots-tag').startsWith('noindex') &&
        !deniedSeo.body.includes('rel="canonical"'),
        'Host directo inválido no puede publicar metadata empresarial.');
    }
    expect(deniedFetches === 0, 'Hosts SEO denegados no deben consultar upstream.');
  } finally {
    globalThis.fetch = savedFetch;
  }
  const ignoredForwarded = responseMock();
  await robotsHandler({ method: 'GET', headers: {
    host: 'SOLQARYN-PROD.VERCEL.APP',
    'x-forwarded-host': 'staging.example.com'
  } }, ignoredForwarded);
  expect(robotsAllows(ignoredForwarded.body, '/tienda/productos'),
    'El Host directo canónico válido no debe depender de forwarded-host.');

  const sitemapRes = responseMock();
  await sitemapHandler({ method: 'GET', headers: { host: 'solqaryn-prod.vercel.app' }, query: {} }, sitemapRes);
  expect(sitemapRes.body.includes('/tienda/producto/producto-seo-11'), 'Sitemap debe descubrir productos por slug.');
  expect(sitemapRes.body.includes('/tienda/categoria/tecnologia-11'), 'Sitemap debe descubrir categorías por slug.');
  expect(!sitemapRes.body.includes('/dashboard') && !sitemapRes.body.includes('/checkout'), 'Sitemap no debe incluir rutas privadas/transaccionales.');

  expect(signedCatalogCalls.some(call => call.path === '/tienda/productos/producto-seo-11') &&
    signedCatalogCalls.some(call => call.path === '/tienda/categorias') &&
    signedCatalogCalls.some(call => call.path === '/tienda/productos'),
    'La prueba cubre detalle de producto y ambas lecturas del sitemap.');
  expect(new Set(signedCatalogCalls.map(call => call.nonce)).size === signedCatalogCalls.length,
    'Cada lectura de catálogo debe usar nonce nuevo.');
  const categorySeo = responseMock();
  await seoHandler({ ...prodReq, query: { kind: 'category', slug: 'tecnologia-11' } }, categorySeo);
  expect(categorySeo.statusCode === 200 &&
    signedCatalogCalls.some(call => call.path === '/tienda/categorias/tecnologia-11'),
    'Detalle SEO de categoría también debe llevar prueba propia.');

  // Verified transport does not replace validation of the DTO identity.
  try {
    const detail = { id: 11, slug: 'catalogo-11', nombre: 'Detalle verificable', activo: true,
      precio: 1299, precioOferta: null, ofertaActiva: false, cantidadDisponible: 3, estaAgotado: false };
    for (const kind of ['product', 'category']) {
      for (const fixture of [
        { success: true, data: { ...detail, id: 12, slug: 'otro-12' } },
        { success: true, data: { ...detail, slug: 'otro-12' } },
        { success: 'true', data: detail },
        { success: true, data: { ...detail, id: '11' } },
        { success: true, data: { ...detail, slug: ' catalogo-11 ' } },
        { success: true, data: { ...detail, slug: '-11' } },
        ...['--11', '-catalogo-11', 'catalogo--11', 'catalogo---11', 'Catalogo-11', 'café-11', 'CAFÉ-11', 'Товар-11', 'Δοκιμη-11', '한글-11'].map(slug =>
          ({ success: true, data: { ...detail, slug } }))
      ]) {
        detailOverride = fixture;
        const denied = responseMock();
        await seoHandler({ ...prodReq, query: { kind, slug: 'anterior-11' } }, denied);
        expect(denied.statusCode === 503 && denied.header('cache-control') === 'no-store' &&
          denied.header('x-robots-tag').startsWith('noindex') && !denied.body.includes('rel="canonical"') &&
          !denied.body.includes('application/ld+json'),
          'Detalle SEO con identidad o contrato inválido no puede publicarse ni cachearse.');
      }
      detailOverride = { success: true, data: detail };
      for (const slug of ['anterior-11', '11']) {
        const valid = responseMock();
        await seoHandler({ ...prodReq, query: { kind, slug } }, valid);
        const segment = kind === 'product' ? 'producto' : 'categoria';
        expect(valid.statusCode === 200 && valid.body.includes('/tienda/' + segment + '/catalogo-11"'),
          'Alias numérico o nombre anterior debe resolver al canonical válido del mismo ID.');
      }
    }
    // Backend PublicSlug.Create allows non-Latin BMP letters and decimal digits.
    for (const kind of ['product', 'category']) {
      for (const slug of ['手机-11', 'товар-11', 'منتج-11', '商品-11', 'δοκιμη-11', 'item-11', '1-11', 'a-b-11', 'cafe-11', '한글-11', 'ος-11', 'οσ-11', 'ß-11', 'ı-11', '١-11']) {
        detailOverride = { success: true, data: { ...detail, slug } };
        for (const requested of [slug, '11']) {
          const valid = responseMock();
          await seoHandler({ ...prodReq, query: { kind, slug: requested } }, valid);
          const segment = kind === 'product' ? 'producto' : 'categoria';
          expect(valid.statusCode === 200 &&
            valid.body.includes('/tienda/' + segment + '/' + encodeURIComponent(slug) + '"'),
            'El detalle SEO y alias numérico deben conservar canonical Unicode del mismo ID.');
        }
      }
    }
    // A valid identity and signature still do not authorize coercion of price or stock.
    for (const patch of [
      { precio: true }, { precio: '1299' }, { precio: -1 }, { precio: null }, { precio: undefined },
      { precioOferta: [999], ofertaActiva: true }, { precioOferta: '999', ofertaActiva: true },
      { precioOferta: null, ofertaActiva: true }, { precioOferta: -1 }, { ofertaActiva: 'true' },
      { precioOferta: 1299, ofertaActiva: true }, { precioOferta: 1300, ofertaActiva: true },
      { precio: 0, precioOferta: 1, ofertaActiva: true },
      { precio: 0.01, precioOferta: 0.02, ofertaActiva: true },
      { precio: 0.001 }, { precio: 1e21 },
      { precio: 10.004, precioOferta: 10.003, ofertaActiva: true },
      { precioOferta: 0.001, ofertaActiva: true },
      { cantidadDisponible: '3' }, { cantidadDisponible: 1.5 }, { cantidadDisponible: -1 },
      { cantidadDisponible: 2147483648 }, { estaAgotado: 'false' }, { estaAgotado: true }
    ]) {
      detailOverride = { success: true, data: { ...detail, ...patch } };
      const rejected = responseMock();
      await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, rejected);
      expect(rejected.statusCode === 503 && rejected.header('cache-control') === 'no-store' &&
        rejected.header('x-robots-tag').startsWith('noindex') &&
        !rejected.body.includes('rel="canonical"') && !rejected.body.includes('application/ld+json'),
        'Oferta o disponibilidad mal tipada/inconsistente debe fallar cerrado.');
    }
    for (const [patch, price, stock] of [
      [{}, '1299.00', 'InStock'],
      [{ ofertaActiva: true, precioOferta: 999 }, '999.00', 'InStock'],
      [{ precio: 0.02, precioOferta: 0.01, ofertaActiva: true }, '0.01', 'InStock'],
      [{ ofertaActiva: true, precioOferta: 999, cantidadDisponible: 0, estaAgotado: true }, '999.00', 'OutOfStock'],
      [{ cantidadDisponible: 0, estaAgotado: true }, '1299.00', 'OutOfStock'],
      [{ precio: 0.01 }, '0.01', 'InStock'],
      [{ precio: 100.1 }, '100.10', 'InStock'],
      [{ precio: 0 }, null, null]
    ]) {
      detailOverride = { success: true, data: { ...detail, ...patch } };
      const valid = responseMock();
      await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, valid);
      expect(valid.statusCode === 200 &&
        (price === null ? !valid.body.includes('"offers"') :
          valid.body.includes('"price":"' + price + '"') &&
          valid.body.includes('https://schema.org/' + stock)),
        'Precios, oferta y disponibilidad válidos deben mantener JSON-LD sin inventar precios.');
    }
    // Send original numeric JSON tokens; JSON.stringify(Number(...)) would hide
    // the precision defect before the real handler could exercise it.
    try {
      for (const [normal, offer, active, expected] of [
        ['100000000000000.01', 'null', false, '100000000000000.01'],
        ['100000000000000.02', '100000000000000.01', true, '100000000000000.01'],
        ['9999999999999999.99', 'null', false, '9999999999999999.99'],
        ['999.0100', 'null', false, '999.01'],
        ['0', 'null', false, null],
        ['1299', '999', true, '999.00'],
        ['0.02', '0.01', true, '0.01'],
        ['0.1', 'null', false, '0.10'],
        ['100000000000000.01', '100000000000000.02', true, false],
        ['100000000000000.01', '100000000000000.01', true, false],
        ['1.00000000000000001', 'null', false, false],
        ['10000000000000000', 'null', false, false],
        ['1e21', 'null', false, false],
        ['-1', 'null', false, false],
        ['"1299"', 'null', false, false],
        ['true', 'null', false, false],
        ['null', 'null', false, false],
        ['0', '1', true, false],
        ['1', 'null', true, false],
        ['1', '0.001', true, false],
        ['1', '"0.5"', true, false]
      ]) {
        detailOverride = { success: true, data: { ...detail, precio: 'PRICE_BASE', precioOferta: 'PRICE_OFFER', ofertaActiva: active } };
        const raw = JSON.stringify(detailOverride).replace('"PRICE_BASE"', normal).replace('"PRICE_OFFER"', offer);
        transportOverride = { path: '/tienda/productos/11', status: 200, headers: { 'content-type': 'application/json' }, raw };
        const response = responseMock();
        await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, response);
        expect(expected === false
          ? response.statusCode === 503 && response.header('cache-control') === 'no-store' &&
            response.header('x-robots-tag').startsWith('noindex') && !response.body.includes('application/ld+json')
          : response.statusCode === 200 && (expected === null
            ? !response.body.includes('"offers"')
            : response.body.includes('"price":"' + expected + '"')),
          'SEO debe preservar centavos originales y rechazar precios incompatibles: ' + normal + '/' + offer);
      }
    } finally {
      transportOverride = null;
    }
    // Optional media cannot leak credentials or non-HTTP(S) schemes through public SEO.
    for (const url of invalidPublicImageUrls) {
      for (const patch of [{ imagenPrincipalUrl: url }, { imagenPrincipalUrl: null, imagenes: [{ url, esPrincipal: true }] }]) {
        detailOverride = { success: true, data: { ...detail, ...patch } };
        const response = responseMock();
        await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, response);
        expect(withoutImageMetadata(response) && response.body.includes('"@type":"Product"'),
          'Imagen opcional inválida no debe aparecer en OG, Twitter ni JSON-LD.');
      }
    }
    for (const [url, expected] of validPublicImageUrls) {
      detailOverride = { success: true, data: { ...detail, imagenPrincipalUrl: url } };
      const response = responseMock();
      await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, response);
      expect(response.statusCode === 200 && response.body.includes('property="og:image" content="' + expected + '"') &&
        response.body.includes('"image":"' + expected + '"'),
        'Imagen HTTP(S) o relativa válida conserva OG y JSON-LD.');
    }
    // Optional public string fields and selected gallery data must not be coerced
    // into cacheable descriptions, arbitrary JSON-LD nodes or image URLs.
    for (const [kind, patch] of [
      ['product', { descripcion: { private: 'fixture' } }],
      ['category', { descripcion: [] }],
      ['product', { sku: { '@type': 'Person' } }],
      ['product', { marcaNombre: [] }],
      ['product', { categoriaNombre: 4 }],
      ['product', { imagenPrincipalUrl: { url: '/invalid' } }],
      ['product', { imagenes: 'invalid' }],
      ['product', { imagenes: null }],
      ['product', { imagenes: [null] }],
      ['product', { imagenes: [{ url: '/a.jpg', esPrincipal: 'false' }] }],
      ['product', { imagenes: [{ url: {}, esPrincipal: true }] }],
      ['product', { imagenes: [{ url: ' ', esPrincipal: true }] }]
    ]) {
      detailOverride = { success: true, data: { ...detail, ...patch } };
      const rejected = responseMock();
      await seoHandler({ ...prodReq, query: { kind, slug: '11' } }, rejected);
      expect(rejected.statusCode === 503 && rejected.header('cache-control') === 'no-store' &&
        rejected.header('x-robots-tag').startsWith('noindex') &&
        !rejected.body.includes('rel="canonical"') && !rejected.body.includes('application/ld+json'),
        'Metadata textual o galería inválida no debe publicar contenido cacheable.');
    }
    for (const [kind, patch] of [
      ['product', {}],
      ['product', { descripcion: null, sku: null, marcaNombre: null, categoriaNombre: null,
        imagenPrincipalUrl: null, imagenes: [] }],
      ['product', { descripcion: 'Texto', sku: 'SKU', marcaNombre: 'Marca',
        categoriaNombre: 'Categoría', imagenes: [{ url: '/a.jpg', orden: 1, esPrincipal: true }] }],
      ['category', { descripcion: null }]
    ]) {
      detailOverride = { success: true, data: { ...detail, ...patch } };
      const valid = responseMock();
      await seoHandler({ ...prodReq, query: { kind, slug: '11' } }, valid);
      expect(valid.statusCode === 200 && valid.body.includes('rel="canonical"') &&
        (patch.sku !== 'SKU' || (valid.body.includes('"sku":"SKU"') &&
          valid.body.includes('https://solqaryn-prod.vercel.app/a.jpg'))),
        'Metadatos opcionales válidos o nulos y fallback de galería deben conservar compatibilidad.');
    }
    detailOverride = { success: true, data: { ...detail, activo: 'false' } };
    const invalidState = responseMock();
    await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, invalidState);
    expect(invalidState.statusCode === 503 && invalidState.header('cache-control') === 'no-store' &&
      invalidState.header('x-robots-tag').startsWith('noindex') && !invalidState.body.includes('rel="canonical"'),
      'Estado de producto mal tipado no puede publicar metadata.');
    detailOverride = { success: true, data: { ...detail, activo: false } };
    const inactive = responseMock();
    await seoHandler({ ...prodReq, query: { kind: 'product', slug: '11' } }, inactive);
    expect(inactive.statusCode === 404 && inactive.header('cache-control') === 'no-store',
      'Producto inactivo válido debe permanecer no publicado.');
  } finally {
    detailOverride = null;
  }

  // No usar fallback global para SEO cuando no hay prueba de catálogo.
  const savedProofFlag = process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED;
  const savedKey = process.env.SOLQARYN_PUBLIC_STORE_SIGNING_KEY;
  try {
    process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED = 'false';
    const before = upstreamCalls;
    const denied = responseMock();
    await sitemapHandler(prodReq, denied);
    expect(denied.statusCode === 503 && denied.header('cache-control') === 'no-store' &&
      !denied.body.includes('<loc>') && upstreamCalls === before,
      'Sitemap sin prueba de catálogo no consulta upstream ni publica URLs.');
    const deniedDetail = responseMock();
    await seoHandler(prodReq, deniedDetail);
    expect(deniedDetail.statusCode === 503 && !deniedDetail.body.includes('rel="canonical"'),
      'Detalle sin prueba de catálogo no publica metadata aunque la marca esté firmada.');
    process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED = 'true';
    delete process.env.SOLQARYN_PUBLIC_STORE_SIGNING_KEY;
    const beforeNoKey = upstreamCalls;
    const deniedKey = responseMock();
    await sitemapHandler(prodReq, deniedKey);
    expect(deniedKey.statusCode === 503 && !deniedKey.body.includes('<loc>') &&
      upstreamCalls === beforeNoKey, 'Sitemap sin clave no consulta upstream.');
  } finally {
    process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED = savedProofFlag;
    process.env.SOLQARYN_PUBLIC_STORE_SIGNING_KEY = savedKey;
  }

  // A redirect is not a new verified origin/path. The signed request must fail closed.
  try {
    for (const route of ['/tienda/configuracion', '/tienda/productos/producto-seo-11']) {
      redirectedUpstreamPath = route;
      const rejected = responseMock();
      await seoHandler(prodReq, rejected);
      expect(rejected.statusCode === 503 && rejected.header('cache-control') === 'no-store' &&
        rejected.header('x-robots-tag').startsWith('noindex') && !rejected.body.includes('rel="canonical"'),
        'Una redirección de marca o detalle no puede producir metadata verificable ni cacheable.');
    }
    redirectedUpstreamPath = '/tienda/productos';
    const rejectedSitemap = responseMock();
    await sitemapHandler(prodReq, rejectedSitemap);
    expect(rejectedSitemap.statusCode === 503 && rejectedSitemap.header('cache-control') === 'no-store' &&
      rejectedSitemap.header('retry-after') === '300' && !rejectedSitemap.body.includes('<loc>'),
      'Una redirección de catálogo no puede producir sitemap parcial ni cacheable.');
  } finally {
    redirectedUpstreamPath = null;
  }

  // The upstream count/page contract must not allow incomplete cached XML.
  const pageProduct = id => ({ id, slug: 'sitemap-product-' + id, activo: true });
  const pageData = (page, items, totalCount = 3, pageSize = 2) =>
    ({ page, pageSize, totalCount, items });
  const malformedSlugs = ['--1', '-catalogo-1', 'catalogo--1', 'catalogo---1', 'Catalogo-1', 'café-1', 'CAFÉ-1', 'Товар-1', 'Δοκιμη-1', '한글-1', null, undefined, '', 'a/b-1', 'a%2Fb-1', 'a?x-1', ['a-1'], '😀-1', 'a\u0000-1'];
  const fullFirst = pageData(1, [pageProduct(1), pageProduct(2)]);
  const fullLast = pageData(2, [pageProduct(3)]);
  try {
    sitemapProductPageOverride = page => page === 1 ? fullFirst : fullLast;
    const complete = responseMock();
    await sitemapHandler(prodReq, complete);
    expect(complete.statusCode === 200 && [1, 2, 3].every(id =>
      complete.body.includes('/tienda/producto/sitemap-product-' + id + '</loc>')),
      'Sitemap multipágina íntegro debe conservar todos los productos, incluida la última página parcial.');
    // Do not amplify the requested 96-item page into tens of thousands of requests.
    let excessivePageCalls = 0;
    sitemapProductPageOverride = page => {
      excessivePageCalls++;
      if (page !== 1) throw new Error('Unexpected additional catalog request');
      return pageData(1, [pageProduct(1)], 49996, 1);
    };
    const excessivePages = responseMock();
    await sitemapHandler(prodReq, excessivePages);
    expect(excessivePageCalls === 1 && excessivePages.statusCode === 503 &&
      excessivePages.header('cache-control') === 'no-store' &&
      excessivePages.header('retry-after') === '300' && !excessivePages.body.includes('<loc>'),
      'Sitemap debe rechazar el exceso de páginas antes de una segunda petición.');
    let boundaryPageCalls = 0;
    sitemapCategoryOverride = [];
    sitemapProductPageOverride = page => {
      boundaryPageCalls++;
      const start = (page - 1) * 96;
      return pageData(page, Array.from({ length: Math.min(96, 49996 - start) },
        (_, index) => pageProduct(start + index + 1)), 49996, 96);
    };
    const maxPages = responseMock();
    try {
      await sitemapHandler(prodReq, maxPages);
      expect(boundaryPageCalls === 521 && maxPages.statusCode === 200 &&
        maxPages.body.includes('/tienda/producto/sitemap-product-49996</loc>'),
        'Sitemap completo conserva el límite de 50,000 URLs con 521 páginas.');
    } finally {
      sitemapCategoryOverride = null;
    }
    // Categories and products consume the same protocol budget. Stop when
    // overflow is certain, without excluding explicitly inactive legacy DTOs
    // from the valid boundary or returning a partial cacheable sitemap.
    const categoriesForBudget = count => Array.from({ length: count }, (_, i) =>
      ({ id: i + 1, slug: 'budget-category-' + (i + 1) }));
    const expectBudgetResult = (res, status) => {
      if (status === 503) {
        expect(res.statusCode === 503 && res.header('cache-control') === 'no-store' &&
          res.header('retry-after') === '300' && !res.body.includes('<loc>'),
          'Combined overflow must reject the whole sitemap without caching.');
      } else {
        expect(res.statusCode === 200 && (res.body.match(/<loc>/g) || []).length === 50000,
          'The exact combined 50,000 URL limit must remain valid.');
      }
    };
    try {
      for (const fixture of [
        { categories: 49995, items: [1, 2, 3, 4].map(pageProduct), calls: 1, status: 503 },
        { categories: 49993, items: [1, 2, 3, 4, 5, 6].map(pageProduct), calls: 2, status: 503 },
        { categories: 49993, items: [1, 2, 3].map(pageProduct), calls: 2, status: 200 },
        { categories: 49994, items: [pageProduct(1), { ...pageProduct(2), activo: false }, pageProduct(3)], calls: 2, status: 200 },
        { categories: 49996, items: [], calls: 1, status: 200 }
      ]) {
        let calls = 0;
        sitemapCategoryOverride = categoriesForBudget(fixture.categories);
        sitemapProductPageOverride = page => {
          calls++;
          return pageData(page, fixture.items.slice((page - 1) * 2, page * 2), fixture.items.length, 2);
        };
        const res = responseMock();
        await sitemapHandler(prodReq, res);
        expect(calls === fixture.calls, 'Combined budget must not request pages after confirmed overflow.');
        expectBudgetResult(res, fixture.status);
        if (fixture.items.some(item => item.activo === false)) {
          expect(!res.body.includes('/tienda/producto/sitemap-product-2</loc>'),
            'Legacy inactive products must not consume a sitemap URL.');
        }
      }

      // Slow categories must not let the product paginator run ahead.
      const savedFetch = globalThis.fetch;
      let releaseCategories;
      const categoriesGate = new Promise(resolve => { releaseCategories = resolve; });
      let calls = 0;
      sitemapCategoryOverride = categoriesForBudget(49995);
      sitemapProductPageOverride = page => {
        calls++;
        return pageData(page, [1, 2, 3, 4].map(pageProduct).slice((page - 1) * 2, page * 2), 4, 2);
      };
      globalThis.fetch = async (input, options) => {
        if (new URL(input).pathname === '/tienda/categorias') await categoriesGate;
        return savedFetch(input, options);
      };
      const res = responseMock();
      const pending = sitemapHandler(prodReq, res);
      try {
        await new Promise(resolve => setImmediate(resolve));
        expect(calls === 1, 'Pending categories must gate pagination after the first verified product page.');
      } finally {
        releaseCategories();
        try { await pending; } finally { globalThis.fetch = savedFetch; }
      }
      expect(calls === 1, 'Overflow must stop the paginator after delayed categories are verified.');
      expectBudgetResult(res, 503);
    } finally {
      sitemapCategoryOverride = null;
      sitemapProductPageOverride = null;
    }

    sitemapProductPageOverride = page => pageData(page, [], 0, 2);
    const empty = responseMock();
    await sitemapHandler(prodReq, empty);
    expect(empty.statusCode === 200 && !empty.body.includes('/tienda/producto/'),
      'Catálogo realmente vacío debe conservar sitemap válido sin productos.');

    sitemapProductPageOverride = page => pageData(page, [
      { id: 1, slug: 'sitemap-product-1' },
      { ...pageProduct(2), activo: false },
      pageProduct(3)
    ], 3, 3);
    const optionalActive = responseMock();
    await sitemapHandler(prodReq, optionalActive);
    expect(optionalActive.statusCode === 200 && optionalActive.body.includes('/tienda/producto/sitemap-product-1</loc>') &&
      !optionalActive.body.includes('/tienda/producto/sitemap-product-2</loc>') &&
      optionalActive.body.includes('/tienda/producto/sitemap-product-3</loc>'),
      'Resumen DTO sin activo y booleanos legacy válidos conservan el filtro de publicación.');

    sitemapProductPageOverride = page => pageData(page, [pageProduct(2147483647)], 1, 96);
    const maxInt32 = responseMock();
    await sitemapHandler(prodReq, maxInt32);
    expect(maxInt32.statusCode === 200 && maxInt32.body.includes('/tienda/producto/sitemap-product-2147483647</loc>'),
      'El máximo Int32 y el tamaño de página solicitado son válidos.');

    for (const slug of ['手机-1', 'товар-1', 'منتج-1', '商品-1', 'δοκιμη-1', 'cafe-1', '한글-1', 'ος-1', 'οσ-1', 'ß-1', 'ı-1', '١-1']) {
      sitemapProductPageOverride = page => pageData(page, [{ id: 1, slug }], 1, 96);
      const valid = responseMock();
      await sitemapHandler(prodReq, valid);
      expect(valid.statusCode === 200 && valid.body.includes('/tienda/producto/' + encodeURIComponent(slug) + '</loc>'),
        'Sitemap conserva slug Unicode válido del producto.');
    }
    for (const slug of malformedSlugs) {
      sitemapProductPageOverride = page => pageData(page, [{ id: 1, slug }], 1, 96);
      const rejected = responseMock();
      await sitemapHandler(prodReq, rejected);
      expect(rejected.statusCode === 503 && rejected.header('cache-control') === 'no-store' &&
        rejected.header('retry-after') === '300' && !rejected.body.includes('<loc>'),
        'Slug publicado inválido no debe desaparecer silenciosamente de un sitemap cacheable.');
    }
    // Optional sitemap lastmod must not convert malformed DTO values into
    // cacheable invented timestamps or infer the server's timezone.
    for (const value of [1,["2026-01-01"],"2026-02-30T01:00:00Z","2026-09-18T00:00:00","2025-02-29T00:00:00Z","2026-04-31T00:00:00Z","2026-01-01T24:00:00Z","2026-01-01T00:00:00+14:01","2026-01-01T00:00:00Z\n",null]) {
      sitemapProductPageOverride = page => pageData(page, [
        { ...pageProduct(1), fechaCreacion: value }
      ], 1, 96);
      const safe = responseMock();
      await sitemapHandler(prodReq, safe);
      expect(safe.statusCode === 200 && safe.body.includes('/tienda/producto/sitemap-product-1</loc>') &&
        !safe.body.includes('<lastmod>'),
        'Fecha de creación inválida o sin zona explícita no debe inventar lastmod; conserva loc válido.');
    }
    for (const [value, expected] of [["2026-09-18T00:00:00Z","2026-09-18T00:00:00.000Z"],["2024-02-29T01:02:03.1234567-06:00","2024-02-29T07:02:03.123Z"],["2026-12-31T23:59:59Z","2026-12-31T23:59:59.000Z"],["2026-08-31T00:00:00+00:00","2026-08-31T00:00:00.000Z"]]) {
      sitemapProductPageOverride = page => pageData(page, [
        { ...pageProduct(1), fechaCreacion: value }
      ], 1, 96);
      const safe = responseMock();
      await sitemapHandler(prodReq, safe);
      expect(safe.statusCode === 200 && safe.body.includes('/tienda/producto/sitemap-product-1</loc>') &&
        safe.body.includes('<lastmod>' + expected + '</lastmod>'),
        'Timestamp ISO DateTime válido debe conservar lastmod UTC.');
    }

    const invalidPages = [
      () => pageData(true, [], 0, 2),
      () => pageData('1', [], 0, 2),
      () => pageData(1, [], null, 2),
      () => pageData(1, [], '0', 2),
      () => pageData(1, [], false, 2),
      () => pageData(1, [], 0, '2'),
      () => pageData(1, [pageProduct(1)], 1, true),
      () => pageData(1, [pageProduct(1)], 1, 97),
      () => pageData(1, [], 0, 2147483648),
      () => pageData(1, [pageProduct(2147483648)], 1, 96),
      page => page === 1 ? fullFirst : pageData(2, [pageProduct(2147483648)]),
      page => page === 1 ? fullFirst : pageData(2, [{ ...pageProduct(3), activo: 'false' }]),
      page => page === 1 ? fullFirst : pageData(2, [{ ...pageProduct(3), activo: null }]),
      page => page === 1 ? pageData(1, [pageProduct(1)]) : fullLast,
      page => page === 1 ? fullFirst : pageData(2, []),
      page => page === 1 ? fullFirst : pageData(2, [], 2),
      page => page === 1 ? fullFirst : pageData(2, [pageProduct(3)], 3, 1),
      page => page === 1 ? fullFirst : pageData(2, [pageProduct(2)]),
      page => page === 1 ? fullFirst : pageData(2, [pageProduct(0)]),
      page => page === 1 ? fullFirst : pageData(2, [{ ...pageProduct(3), slug: 'sitemap-product-2' }]),
      page => page === 1 ? fullFirst : pageData(2, [{ ...pageProduct(3), slug: 'sitemap-product-91' }]),
      page => page === 1 ? fullFirst : pageData(2, [{ ...pageProduct(3), slug: ' sitemap-product-3 ' }]),
      page => page === 1 ? fullFirst : pageData(2, [{ ...pageProduct(3), slug: 3 }])
    ];
    for (const fixture of invalidPages) {
      sitemapProductPageOverride = fixture;
      const rejected = responseMock();
      await sitemapHandler(prodReq, rejected);
      expect(rejected.statusCode === 503 && rejected.header('cache-control') === 'no-store' &&
        rejected.header('retry-after') === '300' && !rejected.body.includes('<loc>'),
        'Página corta, count/size cambiante o identidad repetida/inválida no puede publicar sitemap parcial.');
    }
    sitemapProductPageOverride = page => pageData(page, [], 0, 2);
    for (const invalidSuccess of ['false', 1]) {
      sitemapProductSuccess = invalidSuccess;
      const badProducts = responseMock();
      await sitemapHandler(prodReq, badProducts);
      expect(badProducts.statusCode === 503 && badProducts.header('cache-control') === 'no-store' &&
        badProducts.header('retry-after') === '300' && !badProducts.body.includes('<loc>'),
        'Success de productos no booleano debe fallar cerrado.');
      sitemapProductSuccess = true;
      sitemapCategorySuccess = invalidSuccess;
      const badCategories = responseMock();
      await sitemapHandler(prodReq, badCategories);
      expect(badCategories.statusCode === 503 && badCategories.header('cache-control') === 'no-store' &&
        badCategories.header('retry-after') === '300' && !badCategories.body.includes('<loc>'),
        'Success de categorías no booleano debe fallar cerrado.');
      sitemapCategorySuccess = true;
    }
  } finally {
    sitemapProductPageOverride = null;
    sitemapProductSuccess = true;
    sitemapCategorySuccess = true;
  }

  // The backend PublicSlug contract binds the path to the numeric identity.
  // Reject category aliases or duplicated identities rather than caching a partial XML.
  try {
    const invalidCategories = [
      ...malformedSlugs.map(slug => [{ id: 1, slug }]),
      [{ id: 11, slug: 'category-12' }],
      [{ id: 11, slug: 'category-11' }, { id: 11, slug: 'renamed-11' }],
      [{ id: 11, slug: ' category-11 ' }],
      [{ id: 0, slug: 'category-0' }],
      [{ id: 2147483648, slug: 'category-2147483648' }],
      [{ id: 11, slug: 11 }]
    ];
    for (const fixture of invalidCategories) {
      sitemapCategoryOverride = fixture;
      const rejected = responseMock();
      await sitemapHandler(prodReq, rejected);
      expect(rejected.statusCode === 503 && rejected.header('cache-control') === 'no-store' &&
        rejected.header('retry-after') === '300' && !rejected.body.includes('<loc>'),
        'Identidad canónica de categoría inconsistente o repetida no puede publicar sitemap.');
    }
    for (const slug of ['手机-1', 'товар-1', 'منتج-1', '商品-1', 'δοκιμη-1', 'cafe-1', '한글-1', 'ος-1', 'οσ-1', 'ß-1', 'ı-1', '١-1']) {
      sitemapCategoryOverride = [{ id: 1, slug }];
      const valid = responseMock();
      await sitemapHandler(prodReq, valid);
      expect(valid.statusCode === 200 && valid.body.includes('/tienda/categoria/' + encodeURIComponent(slug) + '</loc>'),
        'Sitemap conserva slug Unicode válido de la categoría.');
    }
    sitemapCategoryOverride = [{ id: 11, slug: 'category-11' }, { id: 12, slug: 'category-12' },
      { id: 2147483647, slug: 'category-2147483647' }];
    const valid = responseMock();
    await sitemapHandler(prodReq, valid);
    expect(valid.statusCode === 200 && [11, 12, 2147483647].every(id =>
      valid.body.includes('/tienda/categoria/category-' + id + '</loc>')),
      'Categorías con identidades canónicas distintas conservan sus URLs.');
  } finally {
    sitemapCategoryOverride = null;
  }

  // A failed parallel discovery must abort the other response body, rather
  // than leave a product paginator running after sending the 503.
  {
    const savedFetch = globalThis.fetch;
    const jsonHeaders = { 'content-type': 'application/json' };
    const invalid = () => new Response(JSON.stringify({ success: true, data: null }), { headers: jsonHeaders });
    try {
      for (const failurePath of ['/tienda/categorias', '/tienda/productos']) {
        const siblingPath = failurePath.endsWith('categorias') ? '/tienda/productos' : '/tienda/categorias';
        let siblingCalls = 0;
        let siblingAborted = false;
        let siblingFinished = false;
        let finishSibling = () => {};
        globalThis.fetch = async (input, options) => {
          const path = new URL(input).pathname;
          if (path === failurePath) return invalid();
          if (path !== siblingPath) return savedFetch(input, options);
          siblingCalls++;
          const signal = options.signal;
          return new Response(new ReadableStream({
            start(controller) {
              const abort = () => {
                if (siblingFinished) return;
                siblingAborted = true;
                controller.error(signal.reason);
              };
              if (signal.aborted) abort();
              else signal.addEventListener('abort', abort, { once: true });
              finishSibling = () => {
                if (siblingAborted || siblingFinished) return;
                siblingFinished = true;
                const data = siblingPath.endsWith('productos')
                  ? { page: 1, pageSize: 1, totalCount: 2, items: [{ id: 1, slug: 'producto-1' }] }
                  : [{ id: 1, slug: 'categoria-1' }];
                controller.enqueue(new TextEncoder().encode(JSON.stringify({ success: true, data })));
                controller.close();
              };
            }
          }), { headers: jsonHeaders });
        };
        const denied = responseMock();
        await sitemapHandler(prodReq, denied);
        expect(denied.statusCode === 503 && denied.header('cache-control') === 'no-store' &&
          denied.header('retry-after') === '300' && !denied.body.includes('<loc>'),
          'La falla de una rama de descubrimiento debe mantener sitemap 503 sin caché.');
        expect(siblingCalls === 1 && siblingAborted && !siblingFinished,
          'La rama hermana de catálogo debe abortarse antes de finalizar la respuesta 503.');
        // Release a deliberately un-aborted fixture if the regression fails.
        // Reject additional pages immediately to avoid a hanging test.
        if (!siblingAborted) {
          const activeFetch = globalThis.fetch;
          globalThis.fetch = async (input, options) =>
            new URL(input).pathname === siblingPath ? (siblingCalls++, invalid()) : activeFetch(input, options);
        }
        finishSibling();
        await new Promise(resolve => setImmediate(resolve));
        expect(siblingCalls === 1, 'No iniciar páginas adicionales tras fallo de la rama hermana.');
        globalThis.fetch = savedFetch;
      }
    } finally {
      globalThis.fetch = savedFetch;
    }
  }

  // A shared deadline must cover the identity request and every catalog page.
  // Fire only the total-budget timer deterministically; retain per-request timers.
  {
    const savedFetch = globalThis.fetch;
    const savedSetTimeout = globalThis.setTimeout;
    const savedClearTimeout = globalThis.clearTimeout;
    const token = Symbol('sitemap-deadline');
    try {
      sitemapProductPageOverride = page => ({
        page, pageSize: 1, totalCount: 3, items: [{ id: page, slug: 'deadline-' + page }]
      });
      for (const [expireAt, method, expectedCalls] of [
        ['brand', 'GET', ['brand']],
        ['p1', 'GET', ['brand', 'categories', 'p1']],
        ['p2', 'GET', ['brand', 'categories', 'p1', 'p2']],
        ['p2', 'HEAD', ['brand', 'categories', 'p1', 'p2']],
        [null, 'GET', ['brand', 'categories', 'p1', 'p2', 'p3']],
        [null, 'HEAD', ['brand', 'categories', 'p1', 'p2', 'p3']]
      ]) {
        let expire, cleared = false, aborted = false;
        const calls = [], signals = [];
        globalThis.setTimeout = (callback, delay, ...args) => {
          if (delay !== 30000) return savedSetTimeout(callback, delay, ...args);
          expire = callback;
          return token;
        };
        globalThis.clearTimeout = handle => {
          if (handle === token) cleared = true;
          else savedClearTimeout(handle);
        };
        globalThis.fetch = async (input, options) => {
          const url = new URL(input);
          const name = url.pathname.endsWith('/tienda/configuracion') ? 'brand' :
            url.pathname.endsWith('/tienda/categorias') ? 'categories' : 'p' + url.searchParams.get('page');
          calls.push(name);
          signals.push(options.signal);
          if (name === expireAt) {
            expire?.();
            aborted = signals.every(signal => signal.aborted);
          }
          return savedFetch(input, options);
        };
        const result = responseMock();
        await sitemapHandler({ ...prodReq, method }, result);
        expect(cleared && calls.join(',') === expectedCalls.join(','),
          'Presupuesto sitemap: limpiar timer y no consultar páginas posteriores al plazo.');
        if (expireAt) {
          expect(aborted && result.statusCode === 503 &&
            result.header('cache-control') === 'no-store' &&
            result.header('retry-after') === '300' && !result.body.includes('<loc>') &&
            (method !== 'HEAD' || !result.body),
            'Presupuesto sitemap: abortar transporte y fallar cerrado sin XML parcial.');
        } else {
          expect(result.statusCode === 200 &&
            (method === 'HEAD' ? !result.body : result.body.includes('/tienda/producto/deadline-3</loc>')),
            'Presupuesto sitemap: mantener catálogo completo y paridad HEAD sin expiración.');
        }
      }
    } finally {
      sitemapProductPageOverride = null;
      globalThis.fetch = savedFetch;
      globalThis.setTimeout = savedSetTimeout;
      globalThis.clearTimeout = savedClearTimeout;
    }
  }

  forceSitemapFailure = true;
  const sitemapFailure = responseMock();
  await sitemapHandler({ method: 'GET', headers: { host: 'solqaryn-prod.vercel.app' }, query: {} }, sitemapFailure);
  expect(sitemapFailure.statusCode === 503, 'Un catálogo incompleto debe producir sitemap 503, no un 200 parcial cacheable.');
  expect(sitemapFailure.header('cache-control') === 'no-store', 'El sitemap fallido no debe cachearse.');
  expect(sitemapFailure.header('retry-after') === '300', 'El sitemap fallido debe indicar reintento.');
  forceSitemapFailure = false;
  // All three public representations reject unsupported methods before any
  // upstream lookup; HEAD must preserve GET headers/status but omit its body.
  for (const handler of [seoHandler, sitemapHandler, robotsHandler]) {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE', undefined]) {
      const before = upstreamCalls;
      const denied = responseMock();
      await handler({ ...prodReq, method }, denied);
      expect(denied.statusCode === 405 && denied.header('allow') === 'GET, HEAD' &&
        denied.header('cache-control') === 'no-store' &&
        denied.header('x-robots-tag').startsWith('noindex') && upstreamCalls === before,
        'SEO debe rechazar metodos no permitidos antes de consultar upstream.');
    }
    for (const req of [prodReq, { ...prodReq, headers: { host: 'staging.example.com' } }]) {
      const get = responseMock();
      const head = responseMock();
      await handler(req, get);
      await handler({ ...req, method: 'HEAD' }, head);
      expect(head.statusCode === get.statusCode && head.body === '' && get.body.length > 0 &&
        ['content-type', 'cache-control', 'x-robots-tag'].every(key => head.header(key) === get.header(key)),
        'HEAD debe conservar estado y cabeceras GET sin cuerpo.');
    }
  }
  const invalidHead = responseMock();
  await seoHandler({ ...prodReq, method: 'HEAD', query: { kind: 'invalid' } }, invalidHead);
  expect(invalidHead.statusCode === 404 && invalidHead.body === '' &&
    invalidHead.header('cache-control') === 'no-store', 'HEAD SEO 404 debe omitir cuerpo.');
  forceMissingCommercial = true;
  try {
    for (const handler of [seoHandler, sitemapHandler]) {
      const unavailable = responseMock();
      await handler({ ...prodReq, method: 'HEAD' }, unavailable);
      expect(unavailable.statusCode === 503 && unavailable.body === '' &&
        unavailable.header('cache-control') === 'no-store', 'HEAD SEO 503 debe omitir cuerpo y cache.');
    }
  } finally {
    forceMissingCommercial = false;
  }
} finally {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries(previousBindingEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

// Exercise the real fetchJson using Web Streams, with no network or real credentials.
{
  const { fetchJson } = require('../server/seo-utils');
  const url = 'https://example.invalid/test';
  const encoder = new TextEncoder();
  const savedFetch = globalThis.fetch;
  const streaming = (chunks, { status = 200, headers = {} } = {}) => {
    let index = 0;
    let cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (index < chunks.length) controller.enqueue(chunks[index++]);
        else controller.close();
      },
      cancel() { cancelled = true; }
    });
    return { response: new Response(body, { status, headers: { 'content-type': 'application/json', ...headers } }), stats: () => ({ index, cancelled }) };
  };
  try {
    // Invalid UTF-8 must not silently become a replacement character.
    globalThis.fetch = async () => new Response(Uint8Array.from([34, 255, 34]),
      { headers: { 'content-type': 'application/json' } });
    await assert.rejects(fetchJson(url));

    const chunk = new Uint8Array(1024 * 1024).fill(32);
    const oversized = streaming([encoder.encode('{}'), ...Array(54).fill(chunk)],
      { headers: { 'content-length': '2' } });
    globalThis.fetch = async () => oversized.response;
    await assert.rejects(fetchJson(url), /byte limit/);
    assert(oversized.stats().index < 55);
    assert(oversized.stats().cancelled);

    const rejected = streaming(Array(4).fill(encoder.encode('unused')), { status: 403 });
    globalThis.fetch = async () => rejected.response;
    await assert.rejects(fetchJson(url), error => error.status === 403);
    assert(rejected.stats().cancelled);

    for (const fixture of [
      { status: 206, headers: { 'content-range': 'bytes 0-1/100' } },
      { status: 201 }, { status: 202 },
      { headers: { 'content-range': 'bytes 0-1/100' } },
      { headers: { 'content-type': 'text/html' } },
      { headers: { 'content-type': '' } },
      { headers: { 'content-type': 'application/json, text/html' } },
      { headers: { 'content-type': 'application/json; charset=utf-8, text/plain' } },
      { headers: { 'content-type': 'application/json; charset=utf-8, application/json' } },
      { headers: { 'content-type': 'application/json; charset=iso-8859-1' } },
      { headers: { 'content-type': 'application/json; charset=utf-8; charset=iso-8859-1' } }
    ]) {
      const incomplete = streaming(Array(4).fill(encoder.encode('{}')), fixture);
      globalThis.fetch = async () => incomplete.response;
      await assert.rejects(fetchJson(url));
      assert(incomplete.stats().cancelled);
    }

    const value = { name: 'Tegucigalpa ☀' };
    const split = streaming(Array.from(encoder.encode(JSON.stringify(value)), byte => Uint8Array.of(byte)));
    globalThis.fetch = async (actual, options) => {
      assert.equal(actual, url);
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers['x-solqaryn-store-proof'], 'test-proof');
      return split.response;
    };
    assert.deepEqual(await fetchJson(url, 6000, { 'x-solqaryn-store-proof': 'test-proof' }), value);

    const exact = streaming([encoder.encode('{}'), ...Array(49).fill(chunk),
      new Uint8Array(1024 * 1024 - 2).fill(32)]);
    globalThis.fetch = async () => exact.response;
    assert.deepEqual(await fetchJson(url), {});

    // A real native Response/UTF-8 decoder/JSON parser can finish in a
    // microtask chain before a due timer callback runs. Late data must not pass.
    const bufferedBytes = encoder.encode('[' + '0,'.repeat(3000000) + '0]');
    let buffered = new Response(bufferedBytes, { headers: { 'content-type': 'application/json' } });
    globalThis.fetch = async () => buffered;
    await assert.rejects(fetchJson(url, 5), error => error.name === 'AbortError');
    buffered = new Response(bufferedBytes, { headers: { 'content-type': 'application/json' } });
    assert.equal((await fetchJson(url, 6000)).length, 3000001);

    // Simulate an occupied event loop at the response-header boundary; the
    // timer is due but cannot run until the current JS turn yields.
    const late = streaming([encoder.encode('{}')]);
    globalThis.fetch = async () => {
      const until = performance.now() + 20;
      while (performance.now() < until) {}
      return late.response;
    };
    await assert.rejects(fetchJson(url, 5), error => error.name === 'AbortError');
    assert(late.stats().cancelled);

    const parent = new AbortController();
    parent.abort();
    let contacted = false;
    globalThis.fetch = async () => {
      contacted = true;
      return new Response('{}', { headers: { 'content-type': 'application/json' } });
    };
    await assert.rejects(fetchJson(url, 6000, {}, parent.signal), error => error.name === 'AbortError');
    assert.equal(contacted, false);

    globalThis.fetch = async () => new Response('{', { headers: { 'content-type': 'application/json' } });
    await assert.rejects(fetchJson(url));

    globalThis.fetch = async (_url, { signal }) => new Response(new ReadableStream({
      start(controller) {
        signal.addEventListener('abort', () => controller.error(signal.reason), { once: true });
      }
    }), { headers: { 'content-type': 'application/json' } });
    await assert.rejects(fetchJson(url, 20), error => error.name === 'AbortError');
  } finally {
    globalThis.fetch = savedFetch;
  }
}


// Native HTTP loopback: decoded JSON alone cannot prove compressed stream integrity.
{
  const { fetchJson } = require('../server/seo-utils');
  const { createServer } = await import('node:http');
  const { gzipSync, deflateSync, brotliCompressSync } = await import('node:zlib');
  const raw = Buffer.from(JSON.stringify({ success: true }));
  const invalid = ['unknown', 'gzip, unknown', 'identity, gzip', 'gzip,', '',
    'gzip', 'br', 'deflate', 'gzip, br', 'x-gzip'];
  const truncated = [['gzip', 1], ['gzip', 2], ['gzip', 4], ['gzip', 8],
    ['deflate', 1], ['deflate', 2], ['deflate', 4], ['br', 1]];
  let negotiated = true;
  const server = createServer((req, res) => {
    negotiated &&= req.headers['accept-encoding'] === 'identity';
    const [encodedCoding, cut = '0'] = req.url.slice(1).split('/');
    const coding = decodeURIComponent(encodedCoding);
    res.setHeader('content-type', 'application/json');
    if (coding !== 'none') res.setHeader('content-encoding', coding);
    const bytes = coding === 'gzip' || coding === 'x-gzip' ? gzipSync(raw) :
      coding === 'deflate' ? deflateSync(raw) : coding === 'br' ? brotliCompressSync(raw) :
      coding === 'gzip, br' ? brotliCompressSync(gzipSync(raw)) : raw;
    res.end(cut === '0' ? bytes : bytes.subarray(0, -Number(cut)));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    for (const coding of invalid)
      await assert.rejects(fetchJson(url + encodeURIComponent(coding)), /Incomplete or non-JSON SEO response/);
    for (const [coding, cut] of truncated)
      await assert.rejects(fetchJson(url + coding + '/' + cut), /Incomplete or non-JSON SEO response/);
    for (const coding of ['none', 'identity', 'IDENTITY'])
      assert.deepEqual(await fetchJson(url + encodeURIComponent(coding)), { success: true });
    assert.equal(negotiated, true);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

if (failures.length) {
  console.error('Fase 11 — validación SEO/URLs/rendimiento FALLÓ:');
  failures.forEach(failure => console.error(`- ${failure}`));
  process.exit(1);
}

assert.ok(true);
console.info('Fase 11 — SEO, Open Graph server-side, canonical, robots, sitemap, imágenes y aislamiento privado aprobados.');
