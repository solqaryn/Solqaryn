const { createHmac, randomBytes } = require('node:crypto');
const { VERCEL_PROJECT_BINDINGS } = require('./environment-binding');

const STORE_CONTEXT_HEADERS = Object.freeze({
  origin: 'x-solqaryn-store-origin',
  key: 'x-solqaryn-store-key',
  at: 'x-solqaryn-store-at',
  nonce: 'x-solqaryn-store-nonce',
  proof: 'x-solqaryn-store-proof'
});

function parsePublicStorePath(path) {
  const parts = String(path || '').split('/');
  if (parts[0] !== 'tiendas') return { path: '/' + path, storeKey: null, scoped: false };
  const key = parts[1];
  if (parts.length < 4 || parts[2] !== 'tienda' ||
      !/^[a-z][a-z0-9-]{0,46}[a-z0-9]$/.test(key || '') ||
      parts.slice(3).some(part => !part || part.includes('\\'))) return null;
  return { path: '/' + parts.slice(2).join('/'), storeKey: key, scoped: true };
}

function exactPublicHostname(raw) {
  if (typeof raw !== 'string' || raw.length < 4 || raw.length > 253 ||
      !raw.includes('.') || raw !== raw.trim() || raw.includes(':') ||
      raw.includes('/') || raw.includes('\\')) return null;
  const host = raw.toLowerCase();
  if (!host.split('.').every(label => label.length >= 1 && label.length <= 63 &&
      /^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?$/.test(label))) return null;
  return host;
}

function buildPublicStoreProxyContext(req, canonicalPath, environment = process.env, binding = null, nowSeconds = Math.floor(Date.now() / 1000)) {
  const route = parsePublicStorePath(canonicalPath);
  if (!route) return { error: 'INVALID_STORE_PATH', status: 400 };
  if (!route.path.startsWith('/tienda/') && route.path !== '/tienda') return { path: route.path, headers: {} };

  // Sólo identidad pública sin datos comerciales, además del binding previo.
  // No firmar catálogo, cuentas, carrito ni checkout de tiendas secundarias.
  const identityOnly = route.path === '/tienda/configuracion';
  const method = String(req.method || '').toUpperCase();
  if (route.scoped && !(
    (route.path === '/tienda/binding' && ['GET', 'HEAD'].includes(method)) ||
    (identityOnly && method === 'GET')
  )) return { error: 'STORE_ROUTE_NOT_YET_CERTIFIED', status: 503 };
  if (identityOnly && method !== 'GET')
    return { error: 'STORE_IDENTITY_READ_ONLY', status: 503 };

  const requireRootProof = environment.SOLQARYN_PUBLIC_STORE_PROOF_ENABLED === 'true';
  // La nueva identidad nunca usa el fallback legacy sin prueba, ni con un tenant.
  if (!route.scoped && !requireRootProof && !identityOnly)
    return { path: route.path, headers: {} };

  const secret = environment.SOLQARYN_PUBLIC_STORE_SIGNING_KEY;
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32)
    return { error: 'STORE_BINDING_NOT_CONFIGURED', status: 503 };

  // Sólo el Host de la solicitud HTTPS terminada por Vercel; nunca forwarded-host.
  const host = exactPublicHostname(req.headers?.host);
  if (!host) return { error: 'INVALID_PUBLIC_HOST', status: 400 };

  // Los aliases públicos adicionales deben autorizarse en la infraestructura
  // del proyecto Vercel (y por separado en HostBindings del backend).
  // Un Host enviado por un cliente no puede seleccionar un negocio arbitrario.
  const canonicalHost = binding?.publicOrigin
    ? exactPublicHostname(new URL(binding.publicOrigin).hostname)
    : null;
  const aliases = String(environment.SOLQARYN_PUBLIC_STORE_ALLOWED_HOSTS || '')
    .split(',').filter(Boolean).map(value => exactPublicHostname(value));
  // An alias cannot override the canonical environment boundary. A foreign
  // canonical hostname in configuration must not mint a proof for this API.
  const foreignHosts = new Set(Object.values(VERCEL_PROJECT_BINDINGS)
    .filter(project => project.environment !== binding?.environment)
    .map(project => new URL(project.publicOrigin).hostname));
  if (!canonicalHost || foreignHosts.has(canonicalHost) ||
      aliases.some(alias => !alias || foreignHosts.has(alias)) ||
      (host !== canonicalHost && !aliases.includes(host)))
    return { error: 'UNRECOGNIZED_STORE_HOST', status: 403 };

  if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(method))
    return { error: 'INVALID_PUBLIC_METHOD', status: 400 };

  const key = route.storeKey ?? '-';
  const at = String(nowSeconds);
  // Every signed request gets a fresh cryptographically random nonce.
  const nonce = randomBytes(16).toString('hex');
  const canonical = ['v2', at, method, route.path, host, key, nonce].join('\n');
  const proof = createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
  return { path: route.path, scoped: route.scoped, identityOnly, headers: {
    [STORE_CONTEXT_HEADERS.origin]: host,
    [STORE_CONTEXT_HEADERS.key]: key,
    [STORE_CONTEXT_HEADERS.at]: at,
    [STORE_CONTEXT_HEADERS.nonce]: nonce,
    [STORE_CONTEXT_HEADERS.proof]: proof
  }};
}

module.exports = { STORE_CONTEXT_HEADERS, parsePublicStorePath, exactPublicHostname, buildPublicStoreProxyContext };
