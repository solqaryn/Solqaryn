const {
  publicOrigin,
  isIndexableHost,
  fetchVerifiedStoreJson,
  escapeXml,
  safeSlug
} = require('../server/seo-utils');

const MAX_SITEMAP_URLS = 50000;
const MAX_CATALOG_ID = 2147483647;
const SITEMAP_PAGE_SIZE = 96;

function xmlUrl(loc, lastmod) {
  const mod = lastmod && Number.isFinite(Date.parse(lastmod))
    ? `<lastmod>${escapeXml(new Date(lastmod).toISOString())}</lastmod>`
    : '';
  return `<url><loc>${escapeXml(loc)}</loc>${mod}</url>`;
}

function emptySitemap() {
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';
}

// PublicSlug.Create binds each canonical URL to the DTO's positive numeric ID.
// Preserve the existing routable-slug filter, but never publish a different ID
// or a coerced/trimmed URL as if it were the canonical resource.
function canonicalCatalogSlug(item) {
  const slug = safeSlug(item.slug);
  if (!slug) return '';
  const suffix = `-${item.id}`;
  if (typeof item.slug !== 'string' || item.slug !== slug ||
      !slug.endsWith(suffix) || slug.length <= suffix.length) {
    throw new Error('Inconsistent canonical catalog identity.');
  }
  return slug;
}

async function loadCategories(req) {
  const payload = await fetchVerifiedStoreJson(req, 'tienda/categorias');
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error('Respuesta de categorías no válida para sitemap.');
  }
  const seenIds = new Set();
  return payload.data.filter(item => {
    if (!Number.isSafeInteger(item?.id) || item.id <= 0 || item.id > MAX_CATALOG_ID || seenIds.has(item.id)) {
      throw new Error('Invalid or repeated category identity.');
    }
    seenIds.add(item.id);
    return canonicalCatalogSlug(item);
  });
}

async function loadProducts(req) {
  const all = [];
  let page = 1;
  let totalPages = 1;
  let expectedPageSize;
  let expectedTotalCount;
  const seenProductIds = new Set();

  while (page <= totalPages) {
    const payload = await fetchVerifiedStoreJson(req, 'tienda/productos', `?page=${page}&pageSize=${SITEMAP_PAGE_SIZE}`);
    const data = payload?.success === true ? payload.data : null;
    if (!data
      || !Array.isArray(data.items)
      || data.page !== page
      || !Number.isSafeInteger(data.pageSize)
      || data.pageSize <= 0
      || data.pageSize > SITEMAP_PAGE_SIZE
      || !Number.isSafeInteger(data.totalCount)
      || data.totalCount < 0) {
      throw new Error('Respuesta de productos no válida para sitemap.');
    }

    const pageSize = data.pageSize;
    const totalCount = data.totalCount;
    if (page === 1) {
      expectedPageSize = pageSize;
      expectedTotalCount = totalCount;
      totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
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
      if (!Number.isSafeInteger(item?.id) || item.id <= 0 || item.id > MAX_CATALOG_ID || seenProductIds.has(item.id)) {
        throw new Error('Identidad de producto inválida o repetida en sitemap.');
      }
      seenProductIds.add(item.id);
      // The current public summary omits activo; legacy responses may send a boolean.
      if (Object.hasOwn(item, 'activo') && typeof item.activo !== 'boolean') {
        throw new Error('Estado de producto inválido para sitemap.');
      }
      if (item.activo !== false && canonicalCatalogSlug(item)) all.push(item);
    }
    page += 1;
  }

  return all;
}

module.exports = async function handler(req, res) {
  if (!isIndexableHost(req)) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.end(emptySitemap());
    return;
  }

  const origin = publicOrigin(req);

  try {
    const [categories, products] = await Promise.all([loadCategories(req), loadProducts(req)]);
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

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.end(body);
  } catch {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '300');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.end(emptySitemap());
  }
};
