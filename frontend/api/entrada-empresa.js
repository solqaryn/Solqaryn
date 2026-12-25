'use strict';
const PROJECT='prj_BIjoIFQz2oSHCosjj7lcc5blck9E';
const {QA}=require('../server/hosting-publication-binding');
const CODE=/^[0-9a-f]{64}$/;
const PROOF=/^[A-Za-z0-9_-]{1,600}$/;
const BRIDGE_SCRIPT="const p=document.getElementById('p5-proof');try{sessionStorage.setItem('solqaryn_entrada_empresa_pendiente',p.value)}catch{}p.remove();location.replace('/login?acceso=empresa')";
const SCRIPT_HASH=require('node:crypto').createHash('sha256').update(BRIDGE_SCRIPT).digest('base64');
function validOrigin(value) {
  if(typeof value!=='string'||value.length>270)return false;
  try { const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password&&u.port===''; }
  catch{return false;}
}
function body(req) {
  if(req.body&&typeof req.body==='object'&&!Buffer.isBuffer(req.body)&&!Array.isArray(req.body))return req.body;
  const raw=Buffer.isBuffer(req.body)?req.body.toString('utf8'):req.body;
  if(typeof raw!=='string'||raw.length>1000)return null;
  if((req.headers['content-type']||'').startsWith('application/json')) {try{return JSON.parse(raw);}catch{return null;}}
  const p=new URLSearchParams(raw);if([...p.keys()].length!==1||p.getAll('codigo').length!==1)return null;
  return {codigo:p.get('codigo')};
}
async function call(path,data,fetchImpl,binding) {
  return fetchImpl(binding.apiUpstream+'/auth/entrada-publica/'+path,{method:'POST',redirect:'error',cache:'no-store',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(22000)});
}
async function handle(req,res,{env=process.env,fetchImpl=fetch,binding=QA}={}) {
  const ADMIN=binding.adminOrigin;
  res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Robots-Tag','noindex, nofollow');
  const deny=(status=401)=>res.status(status).end();
  if((binding.provider!=='hostinger-vps'&&env.VERCEL_PROJECT_ID!==PROJECT)||binding.environment!=='QA'||req.headers?.host!==new URL(ADMIN).host)return deny(404);
  if(req.method!=='POST')return deny(405);
  const origin=req.headers.origin;const data=body(req);
  if(!validOrigin(origin)||!data||typeof data!=='object'||Array.isArray(data))return deny(403);
  if(origin===ADMIN) {
    if(Object.keys(data).length!==2||data.canjear!==true||typeof data.prueba!=='string'||!PROOF.test(data.prueba)||!(req.headers['content-type']||'').startsWith('application/json'))return deny(403);
    try {
      const value=JSON.parse(Buffer.from(data.prueba,'base64url').toString('utf8'));
      if(!value||Object.keys(value).length!==2||!CODE.test(value.codigo)||!validOrigin(value.origen)||value.origen===ADMIN)return deny();
      const response=await call('canjear',value,fetchImpl,binding);
      if(!response.ok){console.warn('P5_ENTRADA_UPSTREAM_STATUS',response.status);return deny(response.status===429?429:401);}
      const result=await response.json();
      if(!result?.success||!Number.isSafeInteger(result.data?.empresaEntradaId)||result.data.empresaEntradaId<=0||typeof result.data?.token!=='string')return deny();
      return res.status(200).json(result);
    } catch{console.warn('P5_ENTRADA_EXCHANGE_ERROR');return deny();}
  }
  if(!(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded')||Object.keys(data).length!==1||typeof data.codigo!=='string'||!CODE.test(data.codigo))return deny(403);
  try {
    if((await call('preparar',{codigo:data.codigo,origen:origin},fetchImpl,binding)).status!==204)return deny();
    const value=Buffer.from(JSON.stringify({codigo:data.codigo,origen:origin})).toString('base64url');
    // One-use proof, only in the administrative origin/tab. No credentials or
    // JWT enter a URL or public browser storage. The consumer removes the proof
    // before calling the API, which atomically burns it and rechecks membership.
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'sha256-${SCRIPT_HASH}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`);
    return res.status(200).end(`<!doctype html><html lang="es"><meta charset="utf-8"><title>Validando acceso</title><p>Validando acceso seguro…</p><input type="hidden" id="p5-proof" value="${value}"><script>${BRIDGE_SCRIPT}</script></html>`);
  } catch{return deny();}
}
module.exports=handle;
module.exports.handle=handle;
