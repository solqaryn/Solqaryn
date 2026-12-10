const { resolveEnvironmentBinding } = require('./environment-binding');
const { buildPublicStoreProxyContext, exactPublicHostname } = require('./public-store-proxy-context');

function hostFromRequest(req) {
  // Same trust boundary as public-store proxy: direct exact Host only.
  return exactPublicHostname(req.headers?.host);
}
function currentBinding() { return resolveEnvironmentBinding(); }
function isIndexableHost(req) {
  let binding;
  try { binding = currentBinding(); } catch { return false; }
  return binding.seoIndexingEnabled && hostFromRequest(req) === new URL(binding.publicOrigin).hostname.toLowerCase();
}
function publicOrigin(_req) { return currentBinding().publicOrigin; }
function apiBase(_req) { return currentBinding().apiUpstream; }

async function fetchJson(url, timeoutMs = 6000, trustedHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'SOLQARYN-SEO/1.0', ...trustedHeaders },
      // A proof authenticates only this exact upstream path and host. Never forward it on a redirect.
      redirect: 'error',
      signal: controller.signal
    });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// Catalog SEO must use the same verified public-store boundary as its brand.
 // Each upstream GET obtains a fresh proof for its canonical path (not its query).
async function fetchVerifiedStoreJson(req, canonicalPath, query = '') {
  const binding = currentBinding();
  const proof = buildPublicStoreProxyContext(
    { headers: req.headers, method: 'GET' }, canonicalPath, process.env, binding);
  if (proof.error || !proof.headers?.['x-solqaryn-store-proof'])
    throw new Error('PUBLIC_STORE_CONTEXT_REQUIRED');
  return fetchJson(`${binding.apiUpstream}${proof.path}${query}`, 6000, proof.headers);
}

async function loadBrand(req) {
  try {
    const proof = buildPublicStoreProxyContext(
      req, 'tienda/configuracion', process.env, currentBinding());
    // No consultar la configuración global desde SEO; sin HMAC verificado,
    // fallar con identidad neutra y sin capacidad de indexación.
    if (proof.error || !proof.headers?.['x-solqaryn-store-proof'])
      throw new Error('PUBLIC_STORE_CONTEXT_REQUIRED');
    const payload = await fetchJson(
      `${apiBase(req)}/tienda/configuracion`, 3500, proof.headers);
    const data = payload?.data;
    // A successful signed transport is not proof of a well-formed public DTO.
    // Never stringify malformed identity fields into cacheable SEO metadata.
    if (payload?.success !== true || !data || typeof data !== 'object' || Array.isArray(data) ||
        typeof data.nombreComercial !== 'string' || !data.nombreComercial.trim() ||
        ['eslogan', 'logoUrl', 'moneda'].some(field => data[field] != null && typeof data[field] !== 'string')) {
      throw new Error('STORE_PUBLIC_IDENTITY_INVALID');
    }
    const rawName = data.nombreComercial.trim();
    const name = rawName && !/administrativ[oa]/i.test(rawName) ? rawName : 'Tienda';
    return {
      verified: true,
      name,
      slogan: String(data?.eslogan || '').trim(),
      logo: absoluteUrl(String(data?.logoUrl || ''), publicOrigin(req)),
      currency: /^[A-Z]{3}$/.test(String(data?.moneda || '').trim().toUpperCase())
        ? String(data.moneda).trim().toUpperCase()
        : 'HNL'
    };
  } catch {
    return {
      verified: false,
      name: 'Tienda',
      slogan: '',
      logo: '',
      currency: 'HNL'
    };
  }
}

function absoluteUrl(value, origin) {
  // Public metadata must not expose credentials or non-web resource schemes.
  if (typeof value !== 'string' || /[\x00-\x1f\x7f\\]/.test(value)) return '';
  const raw = value.trim();
  if (!raw || /^[?#]/.test(raw) || (/^[a-z][a-z\d+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw))) return '';
  try {
    const url = new URL(raw, origin + '/');
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.href : '';
  } catch { return ''; }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value) {
  return escapeHtml(value);
}

function cleanText(value, fallback = '', max = 160) {
  const text = String(value || '').replace(/\s+/g, ' ').trim() || fallback;
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function safeSlug(value) {
  // PublicSlug.Create uses BMP Unicode letters and decimal digits; reject coercion and surrogates.
  const slug = typeof value === 'string' ? value.trim() : '';
  return slug.length > 0
    && slug.length <= 180
    && !/[\uD800-\uDFFF]/.test(slug)
    && /^[\p{L}\p{Nd}-]+$/u.test(slug)
    ? slug
    : '';
}

function sendNoIndex(res, status, message) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex,nofollow,noarchive');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Tienda</title></head><body><p>${escapeHtml(message)}</p></body></html>`);
}

module.exports = {
  apiBase,
  publicOrigin,
  isIndexableHost,
  fetchJson,
  fetchVerifiedStoreJson,
  loadBrand,
  absoluteUrl,
  escapeHtml,
  escapeXml,
  cleanText,
  safeSlug,
  sendNoIndex
};
