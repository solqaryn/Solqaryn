const {
  publicOrigin,
  isIndexableHost,
  fetchVerifiedStoreJson,
  collectCatalogNumberSources,
  hasExactCatalogInteger,
  loadBrand,
  escapeXml,
  isCanonicalCatalogSlug,
  allowSeoRead,
  sendSeoBody
} = require('../server/seo-utils');

const MAX_SITEMAP_URLS = 50000;
const SITEMAP_PAGE_SIZE = 96;
// Bound the entire build, not just individual upstream requests.
const MAX_SITEMAP_BUILD_MS = 30000;
const MAX_SITEMAP_PAGES = Math.ceil((MAX_SITEMAP_URLS - 4) / SITEMAP_PAGE_SIZE);

// DateTime from the public DTO is an ISO timestamp. lastmod is optional:
// never coerce numbers/arrays or infer a timezone for an unspecified value.
function verifiedLastmod(value) {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match || match[0] !== value) return '';
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone] = match;
  const [year, month, day, hour, minute, second] =
    [yearText, monthText, dayText, hourText, minuteText, secondText].map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1] ||
      hour > 23 || minute > 59 || second > 59) return '';
  if (zone !== 'Z') {
    const offsetHour = Number(zone.slice(1, 3));
    const offsetMinute = Number(zone.slice(4, 6));
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return '';
  }
  const epoch = Date.parse(value);
  if (!Number.isFinite(epoch)) return '';
  const iso = new Date(epoch).toISOString();
  return /^\d{4}-/.test(iso) && !iso.startsWith('0000-') ? iso : '';
}

function xmlUrl(loc, lastmod) {
  const timestamp = verifiedLastmod(lastmod);
  const mod = timestamp ? `<lastmod>${escapeXml(timestamp)}</lastmod>` : '';
  return `<url><loc>${escapeXml(loc)}</loc>${mod}</url>`;
}

function emptySitemap() {
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';
}

// PublicSlug.Create binds each canonical URL to the DTO's positive numeric ID.
// A malformed published catalog entry must not become a silently incomplete,
// cacheable sitemap. Explicit legacy inactive products remain excluded.
function canonicalCatalogSlug(item) {
  if (!isCanonicalCatalogSlug(item.slug, item.id)) {
    throw new Error('Inconsistent canonical catalog identity.');
  }
  return item.slug;
}

async function loadCategories(req, signal) {
  const sources = new WeakMap();
  const payload = await fetchVerifiedStoreJson(req, 'tienda/categorias', '', signal, collectCatalogNumberSources(sources));
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error('Respuesta de categorías no válida para sitemap.');
  }
  const seenIds = new Set();
  if (payload.data.length + 4 > MAX_SITEMAP_URLS) {
    throw new Error('El catálogo de categorías excede el límite de URLs.');
  }
  return payload.data.map(item => {
    if (!hasExactCatalogInteger(sources, item, 'id') || item.id <= 0 || seenIds.has(item.id)) {
      throw new Error('Invalid or repeated category identity.');
    }
    seenIds.add(item.id);
    return { slug: canonicalCatalogSlug(item) };
  });
}

async function loadProducts(req, signal, categoriesPromise, checkDeadline) {
  const all = [];
  let page = 1;
  let totalPages = 1;
  let expectedPageSize;
  let expectedTotalCount;
  let maxPublishedProducts;
  const seenProductIds = new Set();

  while (page <= totalPages) {
    checkDeadline();
    const sources = new WeakMap();
    const payload = await fetchVerifiedStoreJson(req, 'tienda/productos', `?page=${page}&pageSize=${SITEMAP_PAGE_SIZE}`, signal,
      collectCatalogNumberSources(sources));
    const data = payload?.success === true ? payload.data : null;
    if (!data
      || !Array.isArray(data.items)
      || !hasExactCatalogInteger(sources, data, 'page') || data.page !== page
      || !hasExactCatalogInteger(sources, data, 'pageSize')
      || data.pageSize <= 0
      || data.pageSize > SITEMAP_PAGE_SIZE
      || !hasExactCatalogInteger(sources, data, 'totalCount')) {
      throw new Error('Respuesta de productos no válida para sitemap.');
    }

    const pageSize = data.pageSize;
    const totalCount = data.totalCount;
    if (page === 1) {
      expectedPageSize = pageSize;
      expectedTotalCount = totalCount;
      totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      if (totalPages > MAX_SITEMAP_PAGES) {
        throw new Error('El catálogo excede el límite de páginas del sitemap.');
      }
    } else if (pageSize !== expectedPageSize || totalCount !== expectedTotalCount) {
      throw new Error('El catálogo cambió durante la construcción del sitemap.');
    }

    if (totalCount + 4 > MAX_SITEMAP_URLS) {
      throw new Error('El catálogo requiere sitemap index por exceder el límite de URLs.');
    }

    // A short or duplicated page must not become a complete cacheable sitemap.
    const expectedItems = Math.min(pageSize, Math.max(0, totalCount - (page - 1) * pageSize));
    if (data.items.length !== expectedItems) {
      throw new Error('Página incompleta de productos para sitemap.');
    }
    for (const item of data.items) {
      if (!hasExactCatalogInteger(sources, item, 'id') || item.id <= 0 || seenProductIds.has(item.id)) {
        throw new Error('Identidad de producto inválida o repetida en sitemap.');
      }
      seenProductIds.add(item.id);
      // The current public summary omits activo; legacy responses may send a boolean.
      if (Object.hasOwn(item, 'activo') && typeof item.activo !== 'boolean') {
        throw new Error('Estado de producto inválido para sitemap.');
      }
      if (item.activo !== false) {
        all.push({ slug: canonicalCatalogSlug(item), fechaCreacion: verifiedLastmod(item.fechaCreacion) });
      }
    }
    // Validate the first product page independently so a malformed response can
    // still cancel a pending category request. Before further pagination,
    // account for the shared URL budget using verified category identities.
    if (page === 1) {
      maxPublishedProducts = MAX_SITEMAP_URLS - 4 - (await categoriesPromise).length;
      signal.throwIfAborted();
    }
    // Only published products consume URL slots; legacy inactive DTOs remain
    // excluded. Stop immediately once overflow is certain, not after all pages.
    if (all.length > maxPublishedProducts) {
      throw new Error('Combined sitemap URL limit exceeded.');
    }
    page += 1;
  }

  return all;
}

module.exports = async function handler(req, res) {
  if (!allowSeoRead(req, res)) return;
  if (!isIndexableHost(req)) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    sendSeoBody(req, res, emptySitemap());
    return;
  }

  const origin = publicOrigin(req);
  const discovery = new AbortController();
  const deadline = performance.now() + MAX_SITEMAP_BUILD_MS;
  const timer = setTimeout(() => discovery.abort(), MAX_SITEMAP_BUILD_MS);
  const checkDeadline = () => {
    if (performance.now() >= deadline) discovery.abort();
    discovery.signal.throwIfAborted();
  };

  try {
    // Catalog discovery requires the same verified commercial identity as SEO pages.
    // Do not contact upstream when catalog proof is disabled.
    if (process.env.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED !== 'true') {
      throw new Error('Public store proof disabled.');
    }
    const brand = await loadBrand({ headers: req.headers, method: 'GET' }, discovery.signal);
    checkDeadline();
    if (!brand.verified) throw new Error('Public store identity unavailable.');
    // One deadline covers identity, parallel discovery, pagination and XML.
    // Per-request limits remain in force; never publish a partial sitemap.
    const categoriesPromise = loadCategories(req, discovery.signal);
    const [categories, products] = await Promise.all([
      categoriesPromise, loadProducts(req, discovery.signal, categoriesPromise, checkDeadline)
    ]);
    checkDeadline();
    const urls = new Map();

    for (const path of ['/tienda', '/tienda/productos', '/tienda/ofertas', '/tienda/categorias']) {
      urls.set(`${origin}${path}`, '');
    }
    for (const category of categories) {
      urls.set(`${origin}/tienda/categoria/${encodeURIComponent(category.slug)}`, '');
    }
    for (const product of products) {
      urls.set(
        `${origin}/tienda/producto/${encodeURIComponent(product.slug)}`,
        product.fechaCreacion || ''
      );
    }

    if (urls.size > MAX_SITEMAP_URLS) {
      throw new Error('El sitemap excede el límite de 50,000 URLs.');
    }

    const body = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...[...urls.entries()].map(([loc, lastmod]) => xmlUrl(loc, lastmod)),
      '</urlset>'
    ].join('');

    // Percent-encoded Unicode names can grow beyond the XML protocol byte cap.
    if (Buffer.byteLength(body, 'utf8') > 50 * 1024 * 1024) {
      throw new Error('Sitemap byte limit exceeded.');
    }

    checkDeadline();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.setHeader('X-Robots-Tag', 'noindex');
    sendSeoBody(req, res, body);
  } catch {
    discovery.abort();
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '300');
    res.setHeader('X-Robots-Tag', 'noindex');
    sendSeoBody(req, res, emptySitemap());
  } finally {
    clearTimeout(timer);
    discovery.abort();
  }
};
