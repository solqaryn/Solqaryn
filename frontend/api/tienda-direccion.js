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
  // A custom host and a subdomain open at the root, not an arbitrary path.
  if (req.headers.host !== new URL(binding.publicOrigin).hostname && ruta !== '/')
    return res.status(404).end();

  const result = await resolvePublication(req, ruta, {
    binding, subdomainRoot: process.env.QA_TIENDA_SUBDOMINIO_RAIZ,
  });
  if (result.status !== 200) return res.status(result.status).end();
  return res.status(200).json({ slug: result.slug, basePath: result.basePath, portada: result.portada });
};
