'use strict';

// Path classification only. A classified URL is not proof of a published shop:
// the backend must resolve the associated registry row before delivering shop data.
const HOST =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
// Storefront address routing must never intercept platform paths. The broader
// ERP reserved-slug list is still enforced by the publication registry.
const INTERNAL = new Set(['api', 'login', 'admin', 'assets', 'tienda', 'robots.txt', 'sitemap.xml']);

function normalizedHost(value) {
  if (typeof value !== 'string') return null;
  const host = value.toLowerCase();
  return HOST.test(host) ? host : null;
}

function classifyStorefrontAddress({ host, pathname }, { platformHost, subdomainRoot }) {
  const actual = normalizedHost(host);
  const platform = normalizedHost(platformHost);
  const root = normalizedHost(subdomainRoot);
  if (!actual || !platform || typeof pathname !== 'string' ||
      !pathname.startsWith('/') || pathname.startsWith('//') ||
      /[%\\?#\x00-\x1f\x7f]/.test(pathname)) return null;

  if (actual === platform) {
    const slug = pathname.slice(1).split('/', 1)[0];
    return SLUG.test(slug) && !INTERNAL.has(slug)
      ? { mode: 'slug', slug, basePath: '/' + slug }
      : null;
  }
  // Infrastructure namespaces must not be reinterpreted as custom domains.
  if (root && (actual === root || actual.endsWith('.' + root))) {
    const slug = actual.slice(0, -(root.length + 1));
    return SLUG.test(slug) && !INTERNAL.has(slug)
      ? { mode: 'subdomain', slug, basePath: '' }
      : null;
  }
  return { mode: 'custom', host: actual, basePath: '' };
}

function isDedicatedQaStoreHost(value, binding) {
  const host = normalizedHost(value);
  return binding.environment === 'QA' && Boolean(host) &&
    host !== new URL(binding.publicOrigin).hostname && !host.endsWith('.vercel.app');
}

module.exports = { classifyStorefrontAddress, isDedicatedQaStoreHost };
