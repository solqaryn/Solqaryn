const {
  publicOrigin,
  isIndexableHost,
  fetchVerifiedStoreJson,
  loadBrand,
  absoluteUrl,
  escapeHtml,
  cleanText,
  safeSlug,
  isCanonicalCatalogSlug,
  sendNoIndex,
  allowSeoRead,
  sendSeoBody
} = require('../server/seo-utils');

function meta(name, content, property = false) {
  if (!content) return '';
  const attr = property ? 'property' : 'name';
  return `<meta ${attr}="${escapeHtml(name)}" content="${escapeHtml(content)}">`;
}

function renderPage({ title, description, canonical, brand, image, imageAlt, type = 'website', bodyTitle, bodyText, jsonLd, indexable }) {
  const robots = indexable
    ? 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'
    : 'noindex,nofollow,noarchive';
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title>
  ${meta('description', description)}
  ${meta('robots', robots)}
  ${meta('googlebot', robots)}
  <link rel="canonical" href="${escapeHtml(canonical)}">
  ${meta('og:locale', 'es_HN', true)}
  ${meta('og:type', type, true)}
  ${meta('og:site_name', brand, true)}
  ${meta('og:title', title, true)}
  ${meta('og:description', description, true)}
  ${meta('og:url', canonical, true)}
  ${meta('og:image', image, true)}
  ${meta('og:image:alt', image ? imageAlt || bodyTitle || title : '', true)}
  ${meta('twitter:card', image ? 'summary_large_image' : 'summary')}
  ${meta('twitter:title', title)}
  ${meta('twitter:description', description)}
  ${meta('twitter:image', image)}
  ${meta('twitter:image:alt', image ? imageAlt || bodyTitle || title : '')}
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
  <main>
    <h1>${escapeHtml(bodyTitle || title)}</h1>
    <p>${escapeHtml(bodyText || description)}</p>
    <p><a href="${escapeHtml(canonical)}">Abrir tienda</a></p>
  </main>
</body>
</html>`;
}

// Mirror the public backend's positive Int32 ID resolution, including legacy aliases.
function requestedCatalogId(slug) {
  if (!slug) return null;
  const suffix = slug.slice(slug.lastIndexOf('-') + 1);
  if (!/^\d+$/.test(suffix)) return null;
  const id = Number(suffix);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

function requireCatalogDetail(payload, id) {
  const detail = payload?.data;
  const slug = detail?.slug;
  if (payload?.success !== true || !detail || typeof detail !== 'object' || Array.isArray(detail) ||
      detail.id !== id || !isCanonicalCatalogSlug(slug, id) ||
      typeof detail.nombre !== 'string' || !detail.nombre.trim()) {
    throw new Error('Invalid public catalog detail');
  }
  return detail;
}

function validatePublicDetailMetadata(detail, kind) {
  const fields = kind === 'product'
    ? ['descripcion', 'sku', 'marcaNombre', 'categoriaNombre', 'imagenPrincipalUrl']
    : ['descripcion'];
  if (fields.some(field => detail[field] != null && typeof detail[field] !== 'string')) {
    throw new Error('Invalid public catalog metadata');
  }
  if (kind === 'product' && detail.imagenes !== undefined &&
      (!Array.isArray(detail.imagenes) || detail.imagenes.some(image =>
        !image || typeof image !== 'object' || Array.isArray(image) ||
        typeof image.url !== 'string' || !image.url.trim() ||
        typeof image.esPrincipal !== 'boolean'))) {
    throw new Error('Invalid public product gallery');
  }
}

// Capture only numeric tokens, scoped to their exact parsed holder. Never
// accept a price string or an object supplied by the upstream as a token.
function collectPriceSource(sources) {
  return function (key, value, context) {
    if ((key === 'precio' || key === 'precioOferta') && typeof value === 'number') {
      if (!sources.has(this)) sources.set(this, new Map());
      sources.get(this).set(key, context?.source);
    }
    return value;
  };
}

function priceCents(product, key, sources) {
  if (typeof product[key] !== 'number' || !Number.isFinite(product[key])) return null;
  const raw = sources.get(product)?.get(key);
  // Producto and ProductoVariante persist decimal(18,2). Allow exact trailing
  // zeroes from decimal serialization; never infer cents from a rounded Number.
  if (typeof raw !== 'string' || raw.length > 31) return null;
  const match = /^(0|[1-9]\d{0,15})(?:\.(\d{1,2})0*)?$/.exec(raw);
  if (!match) return null;
  return BigInt(match[1] + (match[2] || '').padEnd(2, '0'));
}

function formatPrice(cents) {
  const digits = cents.toString().padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

async function productPage(req, slug, brand) {
  const safe = safeSlug(slug);
  const id = requestedCatalogId(safe);
  if (id === null) return null;
  const priceSources = new WeakMap();
  const payload = await fetchVerifiedStoreJson(req, `tienda/productos/${encodeURIComponent(safe)}`, '', undefined,
    collectPriceSource(priceSources));
  const product = requireCatalogDetail(payload, id);
  validatePublicDetailMetadata(product, 'product');
  if (typeof product.activo !== 'boolean') throw new Error('Invalid public product state');
  if (!product.activo) return null;

  const origin = publicOrigin(req);
  const canonical = `${origin}/tienda/producto/${encodeURIComponent(product.slug)}`;
  const description = cleanText(product.descripcion, `Compra ${product.nombre} en ${brand.name}. Consulta precio, disponibilidad y opciones del producto.`);
  const images = Array.isArray(product.imagenes) ? product.imagenes : [];
  const primary = String(
    product.imagenPrincipalUrl
    || images.find(image => image && image.esPrincipal)?.url
    || images[0]?.url
    || ''
  );
  const image = absoluteUrl(primary, origin);
  // The public DTO declares numeric prices, boolean flags and an Int32 stock count.
  // Signed transport does not authorize coercing malformed commercial metadata.
  // Compare the original decimal cents rather than binary64 values that
  // can collapse distinct valid backend prices to the same number.
  const normal = priceCents(product, 'precio', priceSources);
  const offer = product.precioOferta == null ? null : priceCents(product, 'precioOferta', priceSources);
  if (normal === null ||
      typeof product.ofertaActiva !== 'boolean' ||
      (product.precioOferta != null && offer === null) ||
      (product.ofertaActiva && !(offer !== null && offer > 0n && offer < normal)) ||
      !Number.isInteger(product.cantidadDisponible) || product.cantidadDisponible < 0 ||
      product.cantidadDisponible > 2147483647 ||
      typeof product.estaAgotado !== 'boolean' ||
      product.estaAgotado !== (product.cantidadDisponible === 0)) {
    throw new Error('Invalid public product offer or availability');
  }
  const price = product.ofertaActiva ? offer : normal;
  const available = !product.estaAgotado;

  return {
    title: cleanText(`${product.nombre} | ${brand.name}`, '', 70),
    description,
    canonical,
    brand: brand.name,
    image,
    imageAlt: product.nombre,
    type: 'product',
    bodyTitle: product.nombre,
    bodyText: description,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.nombre,
      description,
      sku: product.sku || undefined,
      brand: product.marcaNombre ? { '@type': 'Brand', name: product.marcaNombre } : undefined,
      category: product.categoriaNombre || undefined,
      image: image || undefined,
      url: canonical,
      offers: price > 0n ? {
        '@type': 'Offer',
        priceCurrency: brand.currency || 'HNL',
        price: formatPrice(price),
        availability: available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        url: canonical
      } : undefined
    }
  };
}

async function categoryPage(req, slug, brand) {
  const safe = safeSlug(slug);
  const id = requestedCatalogId(safe);
  if (id === null) return null;
  const payload = await fetchVerifiedStoreJson(req, `tienda/categorias/${encodeURIComponent(safe)}`);
  const category = requireCatalogDetail(payload, id);
  validatePublicDetailMetadata(category, 'category');

  const canonical = `${publicOrigin(req)}/tienda/categoria/${encodeURIComponent(category.slug)}`;
  const description = cleanText(
    category.descripcion,
    `Explora productos de ${category.nombre} en ${brand.name}. Consulta disponibilidad y opciones del catálogo público.`
  );
  return {
    title: cleanText(`${category.nombre} | ${brand.name}`, '', 70),
    description,
    canonical,
    brand: brand.name,
    type: 'website',
    bodyTitle: category.nombre,
    bodyText: description
  };
}

function staticPage(req, kind, brand) {
  const origin = publicOrigin(req);
  const pages = {
    home: {
      path: '/tienda',
      title: `${brand.name} | Tecnología y compras en línea`,
      description: `Compra tecnología, accesorios y productos seleccionados en ${brand.name}. Explora categorías, ofertas y disponibilidad en línea.`,
      heading: brand.name
    },
    products: {
      path: '/tienda/productos',
      title: `Productos | ${brand.name}`,
      description: `Explora el catálogo público de ${brand.name}, consulta precios, disponibilidad, categorías y modelos.`,
      heading: 'Productos'
    },
    offers: {
      path: '/tienda/ofertas',
      title: `Ofertas vigentes | ${brand.name}`,
      description: `Descubre promociones vigentes de ${brand.name} con precios y disponibilidad actualizados.`,
      heading: 'Ofertas vigentes'
    },
    categories: {
      path: '/tienda/categorias',
      title: `Categorías | ${brand.name}`,
      description: `Explora las categorías públicas de ${brand.name} y encuentra productos por tipo de compra.`,
      heading: 'Categorías'
    }
  };
  if (!Object.hasOwn(pages, kind)) return null;
  const page = pages[kind];
  return {
    title: cleanText(page.title, '', 70),
    description: cleanText(page.description),
    canonical: `${origin}${page.path}`,
    brand: brand.name,
    image: brand.logo,
    imageAlt: brand.name,
    type: 'website',
    bodyTitle: page.heading,
    bodyText: page.description
  };
}

module.exports = async function handler(req, res) {
  if (!allowSeoRead(req, res)) return;
  // Only Vercel's six declared SEO routes may produce cacheable metadata.
  // Never coerce repeated query parameters or resolve inherited Object keys.
  const rawKind = req.query?.kind;
  const kind = typeof rawKind === 'string' ? rawKind.toLowerCase() : '';
  const slug = req.query?.slug;
  const detail = kind === 'product' || kind === 'category';
  if (!['home', 'products', 'offers', 'categories', 'product', 'category'].includes(kind) ||
      (detail && (typeof slug !== 'string' || requestedCatalogId(safeSlug(slug)) === null))) {
    sendNoIndex(res, 404, 'Contenido público no encontrado.', req.method === 'HEAD');
    return;
  }
  const indexable = isIndexableHost(req);

  try {
    const brand = await loadBrand(req);
    // No publicar metadatos/SEO de una empresa cuando el contexto no se verificó.
    if (!brand.verified) {
      sendNoIndex(res, 503, 'Identidad pública temporalmente no disponible.', req.method === 'HEAD');
      return;
    }
    let page;
    if (kind === 'product') page = await productPage(req, slug, brand);
    else if (kind === 'category') page = await categoryPage(req, slug, brand);
    else page = staticPage(req, kind, brand);

    if (!page) {
      sendNoIndex(res, 404, 'Contenido público no encontrado.', req.method === 'HEAD');
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', indexable ? 'public, s-maxage=300, stale-while-revalidate=3600' : 'no-store');
    res.setHeader('X-Robots-Tag', indexable ? 'index,follow,max-image-preview:large' : 'noindex,nofollow,noarchive');
    sendSeoBody(req, res, renderPage({ ...page, indexable }));
  } catch (error) {
    const status = Number(error && error.status) === 404 ? 404 : 503;
    sendNoIndex(res, status, status === 404 ? 'Contenido público no encontrado.' : 'Metadatos temporalmente no disponibles.', req.method === 'HEAD');
  }
};
