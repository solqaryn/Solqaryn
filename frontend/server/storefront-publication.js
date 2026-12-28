'use strict';

const { classifyStorefrontAddress } = require('./storefront-address');
const { resolveEnvironmentBinding } = require('./environment-binding');
const {canonicalBase}=require('./public-directory');
const MODES = Object.freeze({ slug: 'slug', subdomain: 'subdominio', custom: 'dominio' });

// Only classifies a public lookup; the browser or resolver result must never be
// treated as a credential for checkout, account, or access to private records.
async function resolvePublication(req, pathname, options = {}) {
  const { binding = resolveEnvironmentBinding(), subdomainRoot, fetchImpl = fetch, customHosts=[], managedDomains=false } = options;
  // The standard HTTP host is used by the edge; do not consume a client's
  // forwarded-host, Origin, Referer or company selector as store authority.
  const address = classifyStorefrontAddress({
    host: req.headers?.host,
    pathname,
  }, { platformHost: new URL(binding.publicOrigin).hostname, subdomainRoot });
  if (address === null) return { status: 404 };
  const modality = MODES[address.mode];
  const key = address.slug || address.host;
  const api = new URL('./tiendas-publicadas/resolver', binding.apiUpstream.replace(/\/+$/, '') + '/');
  api.searchParams.set('modalidad', modality);
  api.searchParams.set('direccion', key);
  let res;
  try {
    res = await fetchImpl(api, {
      headers: { accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(18000),
    });
    if (res.status === 404) return { status: 404 };
    if (!res.ok) return { status: 503 };
    const data = (await res.json())?.data;
    if (data?.modalidad !== modality || typeof data.slug !== 'string' ||
        typeof data.ambito !== 'string' || !/^[0-9a-f]{64}$/.test(data.ambito) ||
        !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(data.slug) ||
        (address.slug && address.slug !== data.slug)) return { status: 503 };
    const portada = data.portada;
    if (!portada || typeof portada.identidad?.nombreComercial !== 'string' ||
        !portada.identidad.nombreComercial.trim() || !portada.tema ||
        !Array.isArray(portada.categorias) || !Array.isArray(portada.destacados) ||
        (portada.errorCategorias !== undefined && typeof portada.errorCategorias !== 'boolean') ||
        (portada.errorDestacados !== undefined && typeof portada.errorDestacados !== 'boolean'))
      return { status: 503 };
    const isPublicQa=binding.environment==='QA' && (binding.provider==='hostinger-vps'||binding.publicOrigin==='https://solqarynqa.cloud'||(binding.previewSlugOnly===true&&binding.publicOrigin==='https://solqarynqapublica.vercel.app'));
    const principal=isPublicQa?canonicalBase(data,customHosts,managedDomains,binding):undefined;
    if(isPublicQa&&!principal)return {status:503};
    return { status: 200, slug: data.slug, ambito: data.ambito, basePath: address.basePath, portada, principal };
  } catch {
    return { status: 503 };
  }
}

module.exports = { resolvePublication };
