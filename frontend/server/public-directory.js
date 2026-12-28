'use strict';
// QA public registry only. No caller-supplied host, ID, redirect or private data.
const {QA}=require('./hosting-publication-binding');
const ROOT=new URL(QA.publicOrigin).hostname;
const SLUG=/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;
const HOST=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RESERVED=new Set(['api','admin','login','dashboard','tienda','tiendas','assets','configuracion','usuarios','roles','health','www','mx-qa','productos','producto','categorias','categoria','carrito','checkout','cuenta','pedido','ofertas','servicio-publicacion-direccion','servicio-publico','robots','sitemap']);
function canonicalBase(entry,customHosts=[],managedDomains=false,binding=QA) {
 const ROOT=new URL(binding.publicOrigin).hostname;
 if(!entry||!SLUG.test(entry.slug)||RESERVED.has(entry.slug)||!['slug','subdominio','dominio'].includes(entry.principal))return null;
 if(entry.principal==='subdominio')return `https://${entry.slug}.${binding.previewSlugOnly?'solqarynqa.cloud':ROOT}`;
 if(entry.principal==='dominio'){
  const h=entry.dominioPrincipal;
  if(typeof h==='string'&&HOST.test(h)&&(managedDomains||customHosts.includes(h))&&h!==ROOT&&!h.endsWith('.'+ROOT)&&!h.endsWith('.vercel.app')&&!h.endsWith('.onrender.com'))return `https://${h}`;
  // No asumir que el slug esté contratado o habilitado.
  return null;
 }
 return `https://${ROOT}/${entry.slug}`;
}
function safeEntry(entry,customHosts,managedDomains=false,binding=QA) {
 const principal=canonicalBase(entry,customHosts,managedDomains,binding);
 if(!principal||typeof entry.nombreComercial!=='string'||!entry.nombreComercial.trim()||entry.nombreComercial.length>200)return null;
 return {slug:entry.slug,nombreComercial:entry.nombreComercial,principal};
}
async function fetchRegistry(endpoint,params,fetchImpl=fetch,binding=QA) {
 try{
  const url=new URL('/tiendas-publicadas/'+endpoint,binding.apiUpstream);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const r=await fetchImpl(url,{headers:{accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)});
  if(r.status===404)return {status:404};if(r.status===429)return {status:429};if(!r.ok)return {status:503};
  const b=await r.json();return b?.success===true&&b.data?{status:200,data:b.data}:{status:503};
 }catch{return {status:503};}
}
async function dispatchDirectory(req,{customHosts=[],managedDomains=false,fetchImpl=fetch,binding=QA}={}) {
 if(req.headers?.host!==new URL(binding.publicOrigin).hostname)return {status:404};if(req.method!=='GET')return {status:405};
 const q=req.query?.q??'',pagina=req.query?.pagina??'1';
 if(typeof q!=='string'||q.length>80||/[\x00-\x1f\x7f]/.test(q)||typeof pagina!=='string'||!(/^[1-9][0-9]?$/).test(pagina)||Number(pagina)>50)return {status:400};
 if(Object.keys(req.query||{}).some(k=>!['q','pagina'].includes(k)))return {status:400};
 const r=await fetchRegistry('directorio',{q:q.trim(),pagina},fetchImpl,binding);if(r.status!==200)return r;
 if(!Array.isArray(r.data.empresas)||r.data.empresas.length>24||typeof r.data.hayMas!=='boolean')return {status:503};
 const empresas=r.data.empresas.map(x=>safeEntry(x,customHosts,managedDomains,binding));if(empresas.some(x=>!x))return {status:503};
 if(new Set(empresas.map(x=>x.slug)).size!==empresas.length)return {status:503};
 return {status:200,body:{empresas,hayMas:r.data.hayMas}};
}
async function resolvePublicIdentity(route,{customHosts=[],managedDomains=false,fetchImpl=fetch,binding=QA}={}){
 const modalidad={slug:'slug',subdomain:'subdominio',custom:'dominio'}[route.mode];
 if(!modalidad)return {status:404};
 const r=await fetchRegistry('direccion',{modalidad,direccion:route.slug||route.host},fetchImpl,binding);if(r.status!==200)return r;
 const entry=safeEntry(r.data,customHosts,managedDomains,binding);if(!entry||(route.slug&&entry.slug!==route.slug))return {status:503};
 return {status:200,entry};
}
module.exports={ROOT,canonicalBase,safeEntry,dispatchDirectory,resolvePublicIdentity};
