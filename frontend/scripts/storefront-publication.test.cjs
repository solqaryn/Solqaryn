'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolvePublication } = require('../server/storefront-publication');
const binding = { environment: 'QA', provider: 'hostinger-vps', publicOrigin: 'https://plataforma.example', apiUpstream: 'https://api.plataforma.example' };
const subdomainRoot = 'tiendas.example';
const ambito = 'a'.repeat(64);
const principal = 'https://plataforma.example/empresa-a';
const portada = { identidad: { nombreComercial: 'Empresa A' }, tema: {}, categorias: [], destacados: [] };
const lookup = (headers, path, fetchImpl) => resolvePublication({ headers }, path, { binding, subdomainRoot, fetchImpl });

test('three verified forms keep the same store, including slug prefix', async () => {
  for (const [host, path, mode, key, prefix] of [
    ['plataforma.example', '/empresa-a', 'slug', 'empresa-a', '/empresa-a'],
    ['empresa-a.tiendas.example', '/', 'subdominio', 'empresa-a', ''],
    ['tienda-externa.example', '/', 'dominio', 'tienda-externa.example', ''],
  ]) {
    const result = await lookup({host}, path, async (url, opts) => {
      assert.equal(url.origin, 'https://api.plataforma.example');
      assert.equal(url.searchParams.get('modalidad'), mode);
      assert.equal(url.searchParams.get('direccion'), key);
      assert.equal(opts.redirect, 'error');
      assert.equal(opts.cache, 'no-store');
      return Response.json({ data: { modalidad: mode, slug: 'empresa-a', ambito, principal: 'slug', portada } });
    });
    assert.deepEqual(result, { status: 200, slug: 'empresa-a', ambito, basePath: prefix, portada, principal });
  }
});
test('ignored forwarding headers never change the company', async () => {
  const result = await lookup({
    host: 'plataforma.example', 'x-forwarded-host': 'empresa-b.tiendas.example',
    origin: 'https://empresa-b.tiendas.example', 'x-empresa-id': '2'
  }, '/empresa-a', async url => {
    assert.equal(url.searchParams.get('direccion'), 'empresa-a');
    return Response.json({ data: { modalidad: 'slug', slug: 'empresa-a', ambito, principal: 'slug', portada } });
  });
  assert.equal(result.status, 200);
  assert.equal(result.slug, 'empresa-a');
  assert.equal(result.ambito, ambito);
  assert.equal(result.principal, principal);
});
test('unknown or disabled publication returns no store data', async () => {
  assert.deepEqual(await lookup({host:'desconocido.example'}, '/', async () =>
    new Response(null,{status:404})), {status:404});
});
test('backend errors, a mismatched slug or unavailable JSON never fall back', async () => {
  for (const upstream of [
    async () => Response.json({data:{modalidad:'slug',slug:'empresa-b'}}),
    async () => new Response(null,{status:500}),
    async () => { throw new Error('upstream unavailable'); },
  ]) assert.deepEqual(await lookup({host:'plataforma.example'}, '/empresa-a', upstream), {status:503});
});
test('ERP paths do not trigger a public lookup', async () => {
  let count = 0;
  const fetcher = async () => { count++; return new Response(null,{status:404}); };
  assert.deepEqual(await lookup({host:'plataforma.example'}, '/login', fetcher), {status:404});
  assert.equal(count, 0);
});
