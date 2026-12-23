'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classifyStorefrontAddress } = require('../server/storefront-address');
const binding = { platformHost: 'plataforma.example', subdomainRoot: 'tiendas.example' };
const address = (host, pathname = '/') => classifyStorefrontAddress({ host, pathname }, binding);

test('platform slug preserves the store prefix', () => {
  assert.deepEqual(address('plataforma.example', '/empresa-a/'), {
    mode: 'slug', slug: 'empresa-a', basePath: '/empresa-a'
  });
});
test('subdomain is a single label and upper-case host normalizes', () => {
  assert.deepEqual(address('EMPRESA-A.TIENDAS.EXAMPLE'), {
    mode: 'subdomain', slug: 'empresa-a', basePath: ''
  });
  assert.equal(address('a.b.tiendas.example'), null);
  assert.equal(address('tiendas.example'), null);
});
test('custom host keeps root, without guessing a company from syntax', () => {
  assert.deepEqual(address('empresa-a.example'), {
    mode: 'custom', host: 'empresa-a.example', basePath: ''
  });
});
test('platform root, reserved routes and malformed paths never select a shop', () => {
  for (const route of ['/', '/api/op', '/login', '/admin', '/tienda', '/assets/x',
    '/%61', '/a%2Fb', '//empresa-a', '/empresa-a\\x', '/empresa-a?q=1', '/Empresa-a']) {
    assert.equal(address('plataforma.example', route), null, route);
  }
});
test('malformed authorities are not interpreted as custom domains', () => {
  for (const host of ['empresa-a.example:443', 'a.example,b.example', 'a.example.',
    'https://a.example', 'a.example@b.example', 'a..example', 'a.example/']) {
    assert.equal(address(host), null, host);
  }
});
