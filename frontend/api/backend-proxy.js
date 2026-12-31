const https = require('node:https');
const { isDedicatedQaStoreHost } = require('../server/storefront-address');
const { resolveEnvironmentBinding } = require('../server/environment-binding');

const HOP_BY_HOP_HEADERS = new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade']);

function fail(res, statusCode, message) {
  if (res.headersSent) { res.destroy(); return; }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.end(JSON.stringify({ success: false, message }));
}

function normalizePath(raw) {
  const value = Array.isArray(raw) ? raw.join('/') : String(raw || '');
  const segments = value.split('/').filter(Boolean);
  if (!segments.length || segments.some(segment => segment === '.' || segment === '..' || segment.includes('\\'))) return null;
  return segments.map(segment => encodeURIComponent(segment)).join('/');
}

function requestBodyBuffer(req) {
  if (req.body === undefined || req.body === null) return null;
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body);
  return Buffer.from(JSON.stringify(req.body));
}

function requestHeaders(req, environment, bodyBuffer) {
  const headers = {};
  for (const [name, value] of Object.entries(req.headers || {})) {
    const lower = name.toLowerCase();
    if (lower === 'host' || lower === 'content-length' || HOP_BY_HOP_HEADERS.has(lower) || value === undefined) continue;
    headers[name] = value;
  }
  headers['x-solqaryn-environment'] = environment;
  if (bodyBuffer) headers['content-length'] = String(bodyBuffer.length);
  return headers;
}

function responseHeaders(upstreamRes, res, environment) {
  for (const [name, value] of Object.entries(upstreamRes.headers || {})) {
    if (HOP_BY_HOP_HEADERS.has(name.toLowerCase()) || value === undefined) continue;
    res.setHeader(name, value);
  }
  res.setHeader('x-solqaryn-environment', environment);
}

module.exports = function handler(req, res) {
  let binding;
  try { binding = resolveEnvironmentBinding(); }
  catch { fail(res, 503, 'Configuración de entorno no disponible.'); return; }

  // The exact administrative QA hostname belongs to the QA project, not a tenant.
  // Keep the dedicated store-host denial for every other hostname or project.
  const canonicalQaAdmin = binding.environment === 'QA' &&
    binding.projectId === 'prj_BIjoIFQz2oSHCosjj7lcc5blck9E' &&
    req.headers?.host === 'admin.solqarynqa.cloud';
  if (!canonicalQaAdmin && isDedicatedQaStoreHost(req.headers?.host, binding)) {
    fail(res, 404, 'Ruta API no disponible en esta dirección.'); return;
  }
  const path = normalizePath(req.query?.path);
  if (!path || path === 'backend-proxy') { fail(res, 400, 'Ruta API inválida.'); return; }

  const target = new URL(`/${path}`, `${binding.apiUpstream}/`);
  for (const [key, raw] of Object.entries(req.query || {})) {
    if (key === 'path') continue;
    for (const value of (Array.isArray(raw) ? raw : [raw])) {
      if (value !== undefined && value !== null) target.searchParams.append(key, String(value));
    }
  }

  const bodyBuffer = requestBodyBuffer(req);
  const upstreamReq = https.request(target, { method: req.method, headers: requestHeaders(req, binding.environment, bodyBuffer) }, upstreamRes => {
    res.statusCode = upstreamRes.statusCode || 502;
    responseHeaders(upstreamRes, res, binding.environment);
    res.removeHeader('x-solqaryn-frontend-commit');
    if (binding.environment === 'QA' && path === 'health' &&
        binding.projectId === 'prj_BIjoIFQz2oSHCosjj7lcc5blck9E' &&
        process.env.VERCEL_GIT_COMMIT_REF === 'qa' &&
        /^[a-fA-F0-9]{40}$/.test(process.env.VERCEL_GIT_COMMIT_SHA || '')) {
      res.setHeader('x-solqaryn-frontend-commit', process.env.VERCEL_GIT_COMMIT_SHA.toLowerCase());
      res.setHeader('cache-control', 'no-store');
    }
    upstreamRes.pipe(res);
  });
  // QA runs on a free Render instance: its first authentication can include
  // EF model initialization. Keep every other environment and endpoint bounded
  // by the existing timeout; never retry a POST inside this proxy.
  const qaLogin = binding.environment === 'QA' &&
    binding.projectId === 'prj_BIjoIFQz2oSHCosjj7lcc5blck9E' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'qa' &&
    req.method === 'POST' && path === 'auth/login';
  upstreamReq.setTimeout(qaLogin ? 80000 : 30000, () => upstreamReq.destroy(new Error('API upstream timeout')));
  upstreamReq.on('error', () => fail(res, 502, 'API upstream no disponible.'));
  if (bodyBuffer) upstreamReq.end(bodyBuffer); else req.pipe(upstreamReq);
};

