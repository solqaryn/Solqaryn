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

const CATALOG_NUMERIC_KEYS = new Set(['id', 'cantidadDisponible', 'page', 'pageSize', 'totalCount', 'precio', 'precioOferta']);

// Keep numeric tokens tied to their exact parsed holder. Only consumers validate
// the fields they actually use; no coercion or mutation of other DTO fields.
function collectCatalogNumberSources(sources) {
  return function (key, value, context) {
    if (CATALOG_NUMERIC_KEYS.has(key) && typeof value === 'number') {
      if (!sources.has(this)) sources.set(this, new Map());
      sources.get(this).set(key, context?.source);
    }
    return value;
  };
}

function hasExactCatalogInteger(sources, holder, key) {
  const value = holder?.[key];
  const raw = sources.get(holder)?.get(key);
  return Number.isSafeInteger(value) && value >= 0 && value <= 2147483647 &&
    typeof raw === 'string' && /^(0|[1-9]\d*)$/.test(raw);
}

// Bound decoded upstream bytes, independently of Content-Length or compression.
// The existing sitemap protocol ceiling is 50 MiB; do not accept an unbounded JSON input.
const MAX_SEO_JSON_BYTES = 50 * 1024 * 1024;

async function readSeoJson(response, checkDeadline, reviver) {
  if (!response.body) throw new Error('Missing SEO JSON response body');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  const parts = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      checkDeadline();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_SEO_JSON_BYTES) throw new Error('SEO JSON response exceeds byte limit');
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    checkDeadline();
    return JSON.parse(parts.join(''), reviver);
  } catch (error) {
    // Do not await cancellation: an upstream may never acknowledge it.
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

async function fetchJson(url, timeoutMs = 6000, trustedHeaders = {}, parentSignal, reviver) {
  const controller = new AbortController();
  const signal = parentSignal ? AbortSignal.any([parentSignal, controller.signal]) : controller.signal;
  // A timer cannot interrupt synchronous decoding/JSON.parse or a long microtask chain.
  // Enforce the same monotonic budget at each boundary before accepting metadata.
  const deadline = performance.now() + timeoutMs;
  const checkDeadline = () => {
    if (performance.now() >= deadline) controller.abort();
    signal.throwIfAborted();
  };
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    checkDeadline();
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'SOLQARYN-SEO/1.0', ...trustedHeaders, 'accept-encoding': 'identity' },
      // A proof authenticates only this exact upstream path and host. Never forward it on a redirect.
      redirect: 'error',
      signal
    });
    // Only a complete HTTP 200 JSON representation can authorize SEO metadata.
    // A syntactically valid partial response is still not a verified public DTO.
    try { checkDeadline(); } catch (error) {
      if (response.body) void response.body.cancel().catch(() => {});
      throw error;
    }
    if (response.status !== 200) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      if (response.body) void response.body.cancel().catch(() => {});
      throw error;
    }
    const contentType = (response.headers.get('content-type') || '').trim();
    const isUtf8Json = /^application\/json(?:[\t ]*;[\t ]*charset[\t ]*=[\t ]*(?:utf-8|"utf-8"))?[\t ]*$/i.test(contentType);
    // Native fetch exposes decoded bytes, not the original compression trailer.
    // A truncated gzip/deflate stream can therefore appear to be complete JSON.
    // Negotiate identity for SEO only, and fail closed if the upstream ignores it.
    const coding = response.headers.get('content-encoding');
    const supportedCoding = coding === null || /^identity$/i.test(coding.trim());
    if (response.headers.has('content-range') || !isUtf8Json || !supportedCoding) {
      if (response.body) void response.body.cancel().catch(() => {});
      throw new Error('Incomplete or non-JSON SEO response');
    }
    const data = await readSeoJson(response, checkDeadline, reviver);
    checkDeadline();
    return data;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

// Catalog SEO must use the same verified public-store boundary as its brand.
 // Each upstream GET obtains a fresh proof for its canonical path (not its query).
async function fetchVerifiedStoreJson(req, canonicalPath, query = '', signal, reviver) {
  signal?.throwIfAborted();
  const binding = currentBinding();
  const proof = buildPublicStoreProxyContext(
    { headers: req.headers, method: 'GET' }, canonicalPath, process.env, binding);
  if (proof.error || !proof.headers?.['x-solqaryn-store-proof'])
    throw new Error('PUBLIC_STORE_CONTEXT_REQUIRED');
  return fetchJson(`${binding.apiUpstream}${proof.path}${query}`, 6000, proof.headers, signal, reviver);
}

async function loadBrand(req, signal) {
  try {
    const proof = buildPublicStoreProxyContext(
      { headers: req.headers, method: 'GET' }, 'tienda/configuracion', process.env, currentBinding());
    // No consultar la configuración global desde SEO; sin HMAC verificado,
    // fallar con identidad neutra y sin capacidad de indexación.
    if (proof.error || !proof.headers?.['x-solqaryn-store-proof'])
      throw new Error('PUBLIC_STORE_CONTEXT_REQUIRED');
    const payload = await fetchJson(
      `${apiBase(req)}/tienda/configuracion`, 3500, proof.headers, signal);
    const data = payload?.data;
    // A successful signed transport is not proof of a well-formed public DTO.
    // Never stringify malformed identity fields into cacheable SEO metadata.
    if (payload?.success !== true || !data || typeof data !== 'object' || Array.isArray(data) ||
        typeof data.nombreComercial !== 'string' || !data.nombreComercial.trim() ||
        ['eslogan', 'logoUrl', 'moneda'].some(field => data[field] != null && typeof data[field] !== 'string')) {
      throw new Error('STORE_PUBLIC_IDENTITY_INVALID');
    }
    const rawCurrency = (data.moneda ?? '').trim();
    // Preserve the legacy absent-currency default, but never relabel a malformed
    // explicit currency as HNL or accept Unicode case-folded lookalikes.
    if (rawCurrency && !/^[A-Za-z]{3}$/.test(rawCurrency)) {
      throw new Error('STORE_PUBLIC_CURRENCY_INVALID');
    }
    const rawName = data.nombreComercial.trim();
    const name = rawName && !/administrativ[oa]/i.test(rawName) ? rawName : 'Tienda';
    return {
      verified: true,
      name,
      slogan: String(data?.eslogan || '').trim(),
      logo: absoluteUrl(String(data?.logoUrl || ''), publicOrigin(req)),
      currency: rawCurrency ? rawCurrency.toUpperCase() : 'HNL'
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

// Public SEO endpoints expose read representations only. HEAD uses the
// same verified GET upstream data but never sends a response body.
function allowSeoRead(req, res) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  res.statusCode = 405;
  res.setHeader('Allow', 'GET, HEAD');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex,nofollow,noarchive');
  res.end('Metodo no permitido.');
  return false;
}

function sendSeoBody(req, res, body) {
  res.end(req.method === 'HEAD' ? undefined : body);
}

function sendNoIndex(res, status, message, headOnly = false) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex,nofollow,noarchive');
  res.setHeader('Cache-Control', 'no-store');
  res.end(headOnly ? undefined : `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Tienda</title></head><body><p>${escapeHtml(message)}</p></body></html>`);
}

function isCanonicalCatalogSlug(value, id) {
  // PublicSlug.Create emits non-empty letter/digit segments separated by single hyphens.
  // Incoming legacy aliases still use safeSlug; only published slugs are stricter.
  return typeof value === 'string' && safeSlug(value) === value &&
    Number.isInteger(id) && id > 0 && id <= 2147483647 &&
    value.endsWith('-' + id) && /^[\p{L}\p{Nd}]+(?:-[\p{L}\p{Nd}]+)*$/u.test(value) &&
    // PublicSlug.Create decomposes before removing marks and lowercases each BMP character.
    // Check published identity without rewriting it or restricting valid legacy input aliases.
    value.normalize('NFD') === value && [...value].every(c => c === c.toLowerCase());
}

module.exports = {
  apiBase,
  publicOrigin,
  isIndexableHost,
  fetchJson,
  fetchVerifiedStoreJson,
  collectCatalogNumberSources,
  hasExactCatalogInteger,
  loadBrand,
  absoluteUrl,
  escapeHtml,
  escapeXml,
  cleanText,
  safeSlug,
  isCanonicalCatalogSlug,
  sendNoIndex,
  allowSeoRead,
  sendSeoBody
};
