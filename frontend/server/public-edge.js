'use strict';
// Candidato de aislamiento P2: sólo selección de portada, no proxy genérico.
const { classifyStorefrontAddress } = require('./storefront-address');
const { resolvePublication } = require('./storefront-publication');
const ROOT = 'solqarynqa.cloud';
const BINDING = Object.freeze({environment:'QA',publicOrigin:`https://${ROOT}`,apiUpstream:'https://solqaryn.onrender.com',seoIndexingEnabled:false});
const ENDPOINT = '/servicio-publicacion-direccion';
const RESERVED = new Set(['api','admin','login','dashboard','tienda','tiendas','assets','robots.txt','sitemap.xml','configuracion','usuarios','roles','health','www','mx-qa']);
function allowed(req, path, customHosts) {
  const host = req.headers?.host;
  if (typeof host !== 'string' || host !== host.toLowerCase() || typeof path !== 'string' || !/^\/(?:[a-z0-9-]{0,63}\/?$)/.test(path)) return null;
  const part = path.slice(1).replace(/\/$/,'');
  if (RESERVED.has(part)) return null;
  const match = classifyStorefrontAddress({host,pathname:path},{platformHost:ROOT,subdomainRoot:ROOT});
  if (!match || (match.slug && RESERVED.has(match.slug))) return null;
  if (match.mode !== 'slug' && path !== '/') return null;
  if (match.mode === 'custom' && !customHosts.has(match.host)) return null;
  return match;
}
async function dispatch(req, options = {}) {
  const customHosts = new Set(options.customHosts || []);
  const no = {status:404};
  if (req.method !== 'GET') return {status:405};
  if (req.path !== ENDPOINT) return allowed(req,req.path,customHosts) ? {status:200,kind:'public-shell'} : no;
  const path = req.query?.ruta;
  if (!allowed(req,path,customHosts)) return no;
  const result = await resolvePublication(req,path,{binding:BINDING,subdomainRoot:ROOT,fetchImpl:options.fetchImpl});
  return result.status === 200 ? {status:200,kind:'publication',slug:result.slug,basePath:result.basePath,portada:result.portada} : {status:result.status};
}
module.exports = {dispatch};
