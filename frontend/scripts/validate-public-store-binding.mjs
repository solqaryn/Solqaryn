import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { buildPublicStoreProxyContext } = require('../server/public-store-proxy-context');
const { VERCEL_PROJECT_BINDINGS, resolveEnvironmentBinding } = require('../server/environment-binding');
const secret = 'ci-public-binding-not-a-live-secret-32-bytes-abcdef';
const environment = { SOLQARYN_PUBLIC_STORE_SIGNING_KEY: secret, SOLQARYN_PUBLIC_STORE_PROOF_ENABLED: 'true' };
const binding = { environment: 'DEV', publicOrigin: 'https://solqaryn-dev.vercel.app', apiUpstream: 'https://solqaryn-api-dev-fxx8.onrender.com' };
const now = 1792130000;
const fake = (host, method='GET', headers={}) => ({ method, headers: { host, ...headers } });
const sign = (at, method, route, host, key, nonce) =>
  createHmac('sha256', secret).update(['v2', at, method, route, host, key, nonce].join('\n')).digest('hex');

// Same hostname, different store keys -> different signed contexts.
const a = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app', 'GET',
  { 'x-solqaryn-store-key': 'otra', 'x-forwarded-host': 'evil.example.test' }),
  'tiendas/comercio-a/tienda/binding', environment, binding, now);
const b = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/comercio-b/tienda/binding', environment, binding, now);
assert.equal(a.path, '/tienda/binding');
assert.equal(b.path, '/tienda/binding');
assert.equal(a.headers['x-solqaryn-store-key'], 'comercio-a');
assert.equal(b.headers['x-solqaryn-store-key'], 'comercio-b');
assert.equal(a.headers['x-solqaryn-store-origin'], 'solqaryn-dev.vercel.app');
assert.match(a.headers['x-solqaryn-store-nonce'], /^[a-f0-9]{32}$/);
assert.notEqual(a.headers['x-solqaryn-store-nonce'], b.headers['x-solqaryn-store-nonce']);
assert.equal(a.headers['x-solqaryn-store-proof'],
  sign(String(now), 'GET', '/tienda/binding', 'solqaryn-dev.vercel.app', 'comercio-a', a.headers['x-solqaryn-store-nonce']));
assert.notEqual(a.headers['x-solqaryn-store-proof'], b.headers['x-solqaryn-store-proof']);
// La identidad pública es la única lectura adicional certificada por tienda.
const identityA = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/comercio-a/tienda/configuracion', environment, binding, now);
const identityB = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/comercio-b/tienda/configuracion', environment, binding, now);
assert.equal(identityA.path, '/tienda/configuracion');
assert.equal(identityB.path, '/tienda/configuracion');
assert.equal(identityA.identityOnly, true);
assert.equal(identityA.headers['x-solqaryn-store-key'], 'comercio-a');
assert.equal(identityB.headers['x-solqaryn-store-key'], 'comercio-b');
assert.notEqual(identityA.headers['x-solqaryn-store-proof'],
  identityB.headers['x-solqaryn-store-proof']);
assert.equal(buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app', 'POST'),
  'tiendas/comercio-a/tienda/configuracion', environment, binding, now).status, 503);
const rootIdentity = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tienda/configuracion', environment, binding, now);
assert.equal(rootIdentity.identityOnly, true);
assert.equal(rootIdentity.headers['x-solqaryn-store-key'], '-');
assert.equal(buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tienda/configuracion', {}, binding, now).status, 503);
const anotherA = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/comercio-a/tienda/binding', environment, binding, now);
assert.notEqual(anotherA.headers['x-solqaryn-store-proof'], a.headers['x-solqaryn-store-proof']);
assert.equal(buildPublicStoreProxyContext(fake('evil.example.test'),
  'tiendas/comercio-a/tienda/binding', environment, binding, now).status, 403);
assert.equal(buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/../tienda/bootstrap', environment, binding, now).status, 400);
assert.equal(buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/%2f/tienda/bootstrap', environment, binding, now).status, 400);
assert.equal(buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/comercio-a/secret-admin', environment, binding, now).status, 400);
assert.equal(buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tiendas/comercio-a/tienda/binding', {}, binding, now).status, 503);

// La ruta con StoreKey NO puede abrir comercio o checkout antes de las fases 2/3.
for (const route of [
  'tiendas/comercio-a/tienda/bootstrap',
  'tiendas/comercio-a/tienda/categorias',
  'tiendas/comercio-a/tienda/carrito',
  'tiendas/comercio-a/tienda/checkout',
  'tiendas/comercio-a/tienda/cuenta'
]) {
  const result = buildPublicStoreProxyContext(
    fake('solqaryn-dev.vercel.app'), route, environment, binding, now);
  assert.equal(result.status, 503, route + ' must stay closed');
  assert.equal(result.headers, undefined, 'Never sign an uncertified route');
}
assert.equal(buildPublicStoreProxyContext(
  fake('solqaryn-dev.vercel.app', 'POST'),
  'tiendas/comercio-a/tienda/binding', environment, binding, now).status, 503);
assert.equal(buildPublicStoreProxyContext(
  fake('solqaryn-dev.vercel.app', 'GET'),
  'tiendas/comercio-a/tienda/binding', environment, binding, now).headers['x-solqaryn-store-key'],
  'comercio-a');

// Compatibilidad legacy hasta activar prueba obligatoria: /api/tienda permanece intacto.
const legacy = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tienda/bootstrap', {}, binding, now);
assert.equal(legacy.path, '/tienda/bootstrap');
assert.deepEqual(legacy.headers, {});

// Con opt-in firmado, el modo legacy mantiene su ruta pero lleva prueba del host real.
const legacySigned = buildPublicStoreProxyContext(fake('solqaryn-dev.vercel.app'),
  'tienda/bootstrap', environment, binding, now);
assert.equal(legacySigned.headers['x-solqaryn-store-key'], '-');
assert.equal(legacySigned.headers['x-solqaryn-store-proof'],
  sign(String(now), 'GET', '/tienda/bootstrap', 'solqaryn-dev.vercel.app', '-', legacySigned.headers['x-solqaryn-store-nonce']));

// A configured alias cannot authorize a canonical hostname from another environment.
for (const [projectId, own] of Object.entries(VERCEL_PROJECT_BINDINGS)) {
  for (const current of [
    resolveEnvironmentBinding({ VERCEL_PROJECT_ID: projectId }),
    resolveEnvironmentBinding({ SOLQARYN_ENV: own.environment, API_UPSTREAM: own.apiUpstream,
      PUBLIC_ORIGIN: 'https://custom-' + own.environment.toLowerCase() + '.example',
      SEO_INDEXING_ENABLED: 'false' })
  ]) {
    const canonical = new URL(current.publicOrigin).hostname;
    for (const [route, method] of [
      ['tienda/configuracion', 'GET'], ['tiendas/comercio-a/tienda/binding', 'GET'],
      ['tiendas/comercio-a/tienda/binding', 'HEAD'],
      ['tiendas/comercio-a/tienda/configuracion', 'GET'], ['tienda/productos', 'GET']
    ]) {
      for (const other of Object.values(VERCEL_PROJECT_BINDINGS).filter(project => project.environment !== current.environment)) {
        const foreign = new URL(other.publicOrigin).hostname;
        for (const alias of [foreign, foreign.toUpperCase(), 'alias.example,' + foreign]) {
          for (const host of [foreign, canonical]) {
            const denied = buildPublicStoreProxyContext(fake(host, method), route,
              { ...environment, SOLQARYN_PUBLIC_STORE_ALLOWED_HOSTS: alias }, current, now);
            assert.equal(denied.status, 403);
            assert.equal(denied.headers, undefined, 'Foreign canonical alias must never mint a proof');
          }
        }
      }
      for (const host of [canonical, 'alias.example']) {
        const valid = buildPublicStoreProxyContext(fake(host, method), route,
          { ...environment, SOLQARYN_PUBLIC_STORE_ALLOWED_HOSTS: 'alias.example' }, current, now);
        assert.match(valid.headers['x-solqaryn-store-proof'], /^[a-f0-9]{64}$/);
        assert.equal(valid.headers['x-solqaryn-store-origin'], host);
      }
    }
  }
}

// Proxy integrado: los headers falsificados nunca alcanzan Render.
const source = readFileSync(path.join(root, 'api/backend-proxy.js'), 'utf8');
let captured = null;
const https = {
  request(url, options, callback) {
    captured = { url, headers: options.headers, method: options.method };
    return { setTimeout() {}, end() {}, pipe() {}, on() {} };
  }
};
const module = { exports: {} };
vm.runInNewContext(source, {
  module, Buffer, URL,
  process: { env: environment },
  require(name) {
    if (name === 'node:https') return https;
    if (name === '../server/environment-binding')
      return { resolveEnvironmentBinding: () => binding };
    if (name === '../server/public-store-proxy-context')
      return { buildPublicStoreProxyContext };
    throw new Error('Require desconocido: ' + name);
  },
  console: { warn: () => {} }
});
const req = {
  query: { path: 'tiendas/comercio-a/tienda/binding', page: '1' },
  headers: {
    host: 'solqaryn-dev.vercel.app',
    'x-solqaryn-store-origin': 'evil.example.test',
    'x-solqaryn-store-proof': 'fake',
    'x-solqaryn-store-key': 'comercio-b',
    'x-solqaryn-store-at': '123',
    'x-solqaryn-store-nonce': '00000000000000000000000000000000',
    'x-forwarded-host': 'evil.example.test',
    'x-empresa-id': '999',
    authorization: 'Bearer public-test-placeholder',
    cookie: 'shared-session=must-not-leak',
    'x-storefront-session': 'foreign-store-token'
  },
  method: 'GET',
  pipe() {}
};
const response = { headersSent: false, setHeader() {}, end() {}, statusCode: 200 };
module.exports(req, response);
assert.equal(captured.url.pathname, '/tienda/binding');
assert.equal(captured.url.searchParams.get('page'), '1');
assert.equal(captured.method, 'GET');
assert.equal(captured.headers['x-solqaryn-store-origin'], 'solqaryn-dev.vercel.app');
assert.equal(captured.headers['x-solqaryn-store-key'], 'comercio-a');
assert.match(captured.headers['x-solqaryn-store-nonce'], /^[a-f0-9]{32}$/);
assert.equal(captured.headers['x-forwarded-host'], undefined);
assert.equal(captured.headers['x-solqaryn-environment'], 'DEV');
assert.equal(captured.headers['x-empresa-id'], undefined, 'Cabecera tenant ERP hostil nunca llega a binding.');
assert.equal(captured.headers.authorization, undefined, 'No reenviar JWT al binding anónimo.');
assert.equal(captured.headers.cookie, undefined, 'No reenviar cookies de otro negocio.');
assert.equal(captured.headers['x-storefront-session'], undefined, 'No reenviar sesiones de tienda ajenas.');
assert.notEqual(captured.headers['x-solqaryn-store-proof'], 'fake');
assert.equal(captured.headers['x-solqaryn-store-proof'].length, 64);

// Actual proxy boundary: rejected alias configuration must not contact upstream.
environment.SOLQARYN_PUBLIC_STORE_ALLOWED_HOSTS = 'solqaryn-qa.vercel.app';
try {
  captured = null;
  module.exports({ ...req, headers: { ...req.headers, host: 'solqaryn-qa.vercel.app' } }, response);
  assert.equal(response.statusCode, 403);
  assert.equal(captured, null);
} finally {
  delete environment.SOLQARYN_PUBLIC_STORE_ALLOWED_HOSTS;
}

console.log('PUBLIC_STORE_BINDING_PROXY PASS: hosts, rutas, prueba HMAC, headers hostiles y legacy.');
