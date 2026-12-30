/** Fail-closed route accreditation for AUD10. No write operations.
 *  Do not run until QA publication and synthetic addresses are authorized.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const root = 'solqarynqa.cloud';
const technical = 'solqarynqapublica.vercel.app';
const safeSlug = /^qa-aud10-[a-z0-9-]+$/;
const dns = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,63}$/;
export const tenantScope = id => {
  assert(Number.isSafeInteger(id) && id > 0, 'TENANT_ID');
  return createHash('sha256').update('solqaryn-public-scope-v1:'+id).digest('hex');
};
export function modes(tenant, accreditation, technicalOnly=false) {
  assert(safeSlug.test(tenant.slug), 'SYNTHETIC_SLUG');
  const scope = tenantScope(tenant.empresa);
  if (technicalOnly) return [{mode:'slug-tecnico',origin:'https://'+technical,base:'/'+tenant.slug,scope}];
  const host=tenant.customHost;
  assert(typeof host==='string' && dns.test(host) && accreditation?.includes(host), 'CUSTOM_HOST_NOT_ACCREDITED');
  assert(host.split('.')[0] === tenant.slug && ![root,technical,'solqaryn.com'].includes(host)
    && !['.solqaryn.com','.solqarynqa.cloud','.vercel.app','.onrender.com','.internal','.local'].some(s=>host.endsWith(s)), 'CUSTOM_HOST_OUT_OF_SCOPE');
  return [
    {mode:'slug',origin:'https://'+root,base:'/'+tenant.slug,scope},
    {mode:'subdominio',origin:'https://'+tenant.slug+'.'+root,base:'',scope},
    {mode:'dominio',origin:'https://'+host,base:'',scope},
  ];
}
export async function verifyAddresses(fixtures, accredited, technicalOnly=false) {
  assert(fixtures.A.empresa!==fixtures.B.empresa && fixtures.A.slug!==fixtures.B.slug, 'TENANT_COLLISION');
  if(!technicalOnly) assert(fixtures.A.customHost!==fixtures.B.customHost, 'DOMAIN_COLLISION');
  const all={};
  for(const k of ['A','B']) {
    const tenant=fixtures[k]; all[k]=modes(tenant,accredited,technicalOnly);
    for(const r of all[k]) {
      const url=new URL('/servicio-publicacion-direccion',r.origin);
      url.searchParams.set('ruta',r.base+'/productos');
      const response=await fetch(url,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(45000)});
      assert.equal(response.status,200,'QA_ADDRESS_NOT_READY_'+k+'_'+r.mode);
      const body=await response.json();
      assert(body.slug===tenant.slug && body.ambito===r.scope && body.basePath===r.base,'QA_ADDRESS_TENANT_MISMATCH');
      assert(/noindex/i.test(response.headers.get('x-robots-tag')??''),'QA_INDEXING_DISABLED_REQUIRED');
      if(!technicalOnly){
        const principal='https://'+root+'/'+tenant.slug;
        assert.equal(body.principal,principal,'QA_CANONICAL_PRINCIPAL_MISMATCH');
        const page=await fetch(r.origin+r.base+'/productos',{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(45000)});
        assert.equal(page.status,200,'QA_PUBLIC_PAGE_NOT_READY_'+k+'_'+r.mode);
        assert(/noindex/i.test(page.headers.get('x-robots-tag')??''),'QA_PAGE_INDEXING_DISABLED_REQUIRED');
        const html=await page.text();
        assert(html.includes('<link rel="canonical" href="'+principal+'/productos">'),'QA_CANONICAL_PAGE_MISMATCH');
      }
    }
  }
  return {routes:all,full:!technicalOnly};
}
export function publicRequestAllowed(url,method,headers,route,allowOrder=false) {
  const u=new URL(url);
  if(u.origin!==route.origin)return false;
  const scopedPath=p=>typeof p==='string'&&(route.base===''?p.startsWith('/')&&!p.startsWith('//'):p===route.base||p.startsWith(route.base+'/'));
  if(u.pathname==='/servicio-publicacion-direccion')return method==='GET'&&scopedPath(u.searchParams.get('ruta'));
  if(u.pathname.startsWith('/servicio-publico/')) {
    if(!scopedPath(u.searchParams.get('ruta'))||headers['x-storefront-scope']!==route.scope||headers.authorization||headers['x-empresa-id'])return false;
    if(method==='GET')return true;
    const allowed=['/servicio-publico/catalogo/productos/contexto','/servicio-publico/catalogo/checkout/validar','/servicio-publico/cuenta/registrar','/servicio-publico/cuenta/acceso','/servicio-publico/cuenta/logout'];
    return method==='POST' && headers.origin===route.origin && (allowed.includes(u.pathname)||(allowOrder&&u.pathname==='/servicio-publico/cuenta/pedidos/checkout'));
  }
  if(method!=='GET'||u.pathname.startsWith('/api/'))return false;
  // The public package's same-origin assets and synthetic journey only.
  return (route.base!==''&&scopedPath(u.pathname))||/^\/(?:[A-Za-z0-9_-]+\.(?:js|css|ico|woff2|svg)|assets\/[A-Za-z0-9_./-]+)$/.test(u.pathname)||
    (route.base===''&&(u.pathname==='/'||/^\/(?:productos(?:\/[A-Za-z0-9_-]+)?|categorias(?:\/[A-Za-z0-9_-]+)?|carrito|checkout|cuenta(?:\/[A-Za-z0-9_-]+)?)\/?$/.test(u.pathname)));
}
