'use strict';
const QA=Object.freeze({environment:'QA',provider:'vercel-qa',publicOrigin:'https://solqarynqa.cloud',adminOrigin:'https://solqarynqa-nu.vercel.app',apiUpstream:'https://solqaryn.onrender.com',seoIndexingEnabled:false});
function httpsOrigin(raw) {
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||!u.hostname.includes('.')||u.hostname.endsWith('.vercel.app')||u.hostname.endsWith('.onrender.com'))throw new Error('Origen VPS inválido');
  return u.origin;
}
function resolveVpsBinding(env=process.env) {
  // La selección se realiza exclusivamente por configuración del servidor.
  // Este proyecto QA no permite activar la configuración de producción.
  if(env.SOLQARYN_HOSTING!=='hostinger-vps'||env.SOLQARYN_ENV!=='QA'||env.VERCEL_PROJECT_ID)throw new Error('Binding VPS QA no autorizado');
  const publicOrigin=httpsOrigin(env.VPS_PUBLIC_ORIGIN);
  const adminOrigin=httpsOrigin(env.VPS_ADMIN_ORIGIN);
  if(publicOrigin===adminOrigin||new URL(publicOrigin).hostname==='solqaryn.com'||new URL(adminOrigin).hostname.endsWith('.solqaryn.com')||new URL(adminOrigin).hostname==='solqaryn.com')throw new Error('Origen QA y producción no se pueden mezclar');
  // Identidad DNS del servicio en la red privada Docker. No se admite upstream
  // tomado del Host, parámetros HTTP, URL del cliente o configuración empresarial.
  if(env.VPS_API_UPSTREAM!=='http://api:8080')throw new Error('Upstream VPS no autorizado');
  return Object.freeze({environment:'QA',provider:'hostinger-vps',publicOrigin,adminOrigin,apiUpstream:env.VPS_API_UPSTREAM,seoIndexingEnabled:false});
}
module.exports={QA,resolveVpsBinding};
