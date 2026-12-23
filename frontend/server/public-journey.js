'use strict';
// QA P3 route grammar only. A route match does not authorize data access.
// Callers must resolve the matching published tenant in the backend before
// executing any catalog, account, order or legacy redirect operation.
const { classifyStorefrontAddress } = require('./storefront-address');
const ROOT = 'solqarynqa.cloud';
const RESERVED = new Set(['api','admin','login','dashboard','tienda','tiendas','assets','configuracion','usuarios','roles','health','www','mx-qa','productos','producto','categorias','categoria','carrito','checkout','cuenta','pedido','ofertas','robots.txt','sitemap.xml','servicio-publicacion-direccion','servicio-publico']);
const SINGLE = new Set(['productos','ofertas','categorias','carrito','checkout','cuenta']);
const PRODUCT = /^[a-z0-9](?:[a-z0-9-]{0,178}[a-z0-9])?$/i;
const ORDER = /^(?:erp-)?([1-9][0-9]{0,9})$/;
const RECEIPT = /^[A-Za-z0-9_-]{8,80}$/;
const validOrder = value => { const match=ORDER.exec(value); return match ? Number(match[1])<=2147483647 : !/^erp-|^[0-9]+$/.test(value)&&RECEIPT.test(value); };
function classifyJourney({host,pathname}, {customHosts=[], root=ROOT}={}) {
  if (typeof host !== 'string' || host !== host.toLowerCase() || typeof pathname !== 'string' ||
      pathname.length > 512 || !pathname.startsWith('/') || pathname.includes('//') ||
      /[%\\?#\x00-\x20\x7f]/.test(pathname)) return null;
  const address = classifyStorefrontAddress({host,pathname}, {platformHost:root,subdomainRoot:root});
  if (!address || (address.slug && RESERVED.has(address.slug)) ||
      (address.mode === 'custom' && !customHosts.includes(address.host))) return null;
  const remainder = pathname.slice(address.basePath.length);
  if (remainder && !remainder.startsWith('/')) return null;
  let parts = remainder.replace(/^\//,'').replace(/\/$/,'').split('/').filter(Boolean);
  const legacy = parts[0] === 'tienda';
  if (legacy) parts.shift();
  if (parts.length === 0) return {...address,page:'inicio',legacy,canonical:address.basePath || '/'};
  let page = parts[0], id;
  if (parts.length === 1 && SINGLE.has(page)) {
    return {...address,page,legacy,canonical:address.basePath + '/' + page};
  }
  if (parts.length !== 2) return null;
  id = parts[1];
  if (!( (page === 'producto' || page === 'categoria') && PRODUCT.test(id) ||
         page === 'pedido' && validOrder(id) )) return null;
  return {...address,page,id,legacy,canonical:address.basePath + '/' + page + '/' + id};
}
function verifiedLegacyDestination(route, publication) {
  if (!route?.legacy || !publication || !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(publication.slug) ||
      typeof publication.basePath !== 'string' ||
      publication.basePath !== route.basePath ||
      (route.slug && publication.slug !== route.slug)) return null;
  return route.canonical;
}
module.exports = {classifyJourney,verifiedLegacyDestination};
