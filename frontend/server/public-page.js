'use strict';
const {classifyJourney}=require('./public-journey');
const {resolvePublicIdentity}=require('./public-directory');
const {QA}=require('./hosting-publication-binding');
const PUBLIC=new Set(['inicio','productos','ofertas','categorias','categoria','producto']);
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function pageMetadata(html,{title,canonical}){
 // The build owns the HTML. All published names and addresses are escaped.
 const tags=(canonical?`<link rel="canonical" href="${escapeHtml(canonical)}"><meta property="og:url" content="${escapeHtml(canonical)}">`:'')+`<meta property="og:title" content="${escapeHtml(title)}">`;
 return html.replace(/<title>[^<]*<\/title>/i,()=>`<title>${escapeHtml(title)}</title>`).replace('</head>',()=>tags+'</head>');
}
async function dispatchPage(req,html,options={}){
 const path=req.query?.ruta;
 const binding=options.binding||QA,ROOT=new URL(binding.publicOrigin).hostname;
 if(req.method!=='GET'&&req.method!=='HEAD')return {status:405};
 if(typeof path!=='string')return {status:404};
 if(req.headers?.host===ROOT&&path==='/')return {status:200,html:pageMetadata(html,{title:'Directorio de empresas | SOLQARYN',canonical:`https://${ROOT}/`})};
 const route=classifyJourney({host:req.headers?.host,pathname:path},{customHosts:options.customHosts||[],root:ROOT});
 if(!route||route.legacy)return {status:404,html};
 const r=await resolvePublicIdentity(route,options);if(r.status!==200)return {status:r.status,html};
 const suffix=route.page==='inicio'?'':route.canonical.slice(route.basePath.length);
 // Private account, checkout, cart and order routes must not expose their identifiers to crawlers.
 const canonical=PUBLIC.has(route.page)?new URL(r.entry.principal+(suffix||'')).href:null;
 return {status:200,html:pageMetadata(html,{title:r.entry.nombreComercial,canonical})};
}
module.exports={dispatchPage,pageMetadata};
