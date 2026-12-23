'use strict';
const { resolvePublication } = require('../server/storefront-publication');
const { resolveEnvironmentBinding } = require('../server/environment-binding');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  let binding;
  try { binding = resolveEnvironmentBinding(); } catch { return res.status(503).end(); }
  if (binding.environment !== 'QA') return res.status(404).end();

  const ruta = req.query?.ruta;
  if (typeof ruta !== 'string' || !/^\/(?:[a-z0-9-]{0,63}\/?$)/.test(ruta))
    return res.status(404).end();
  const host = req.headers.host;
  const subdomainRoot = process.env.QA_TIENDA_SUBDOMINIO_RAIZ;
  // The QA apex may resolve a slug on this endpoint only. Keep the canonical
  // environment binding unchanged for API proxying, administrative routes and SEO.
  const qaApex = binding.projectId === 'prj_BIjoIFQz2oSHCosjj7lcc5blck9E' &&
    subdomainRoot === 'solqarynqa.cloud' && host === 'solqarynqa.cloud';
  const publicationBinding = qaApex
    ? { ...binding, publicOrigin: 'https://solqarynqa.cloud' } : binding;
  // Custom domains and tenant subdomains may open only their own root.
  if (host !== new URL(publicationBinding.publicOrigin).hostname && ruta !== '/')
    return res.status(404).end();

  const diagnostic = process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'qa-dominio-p2' &&
    Boolean(process.env.SOLQARYN_QA_DOMAIN_TEST_SHA) &&
    process.env.VERCEL_GIT_COMMIT_SHA === process.env.SOLQARYN_QA_DOMAIN_TEST_SHA;
  let upstreamOutcome = 'not-called';
  const result = await resolvePublication(req, ruta, {
    binding: publicationBinding, subdomainRoot,
    fetchImpl: diagnostic ? async (url, options) => {
      try {
        const response = await fetch(url, options);
        upstreamOutcome = 'http-' + response.status;
        return response;
      } catch (error) {
        upstreamOutcome = error?.name === 'TimeoutError' || error?.name === 'AbortError'
          ? 'timeout' : 'transport-error';
        throw error;
      }
    } : undefined,
  });
  if (diagnostic && result.status === 503)
    res.setHeader('X-Solqaryn-QA-Resolver-Trace', upstreamOutcome);
  if (result.status !== 200) return res.status(result.status).end();
  return res.status(200).json({ slug: result.slug, basePath: result.basePath, portada: result.portada });
};
