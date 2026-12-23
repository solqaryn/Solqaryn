'use strict';
const PROJECT='prj_BIjoIFQz2oSHCosjj7lcc5blck9E';
const ADMIN='https://solqarynqa-nu.vercel.app';
const UPSTREAM='https://solqaryn.onrender.com';
const COOKIE='__Host-solqaryn-entrada';
const CODE=/^[0-9a-f]{64}$/;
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
async function call(path,data,fetchImpl) {
  return fetchImpl(UPSTREAM+'/auth/entrada-publica/'+path,{method:'POST',redirect:'error',cache:'no-store',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(22000)});
}
async function handle(req,res,{env=process.env,fetchImpl=fetch}={}) {
  res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Robots-Tag','noindex, nofollow');
  const deny=(status=401)=>res.status(status).end();
  if(env.VERCEL_PROJECT_ID!==PROJECT||req.headers?.host!==new URL(ADMIN).host)return deny(404);
  if(req.method!=='POST')return deny(405);
  const origin=req.headers.origin;const data=body(req);
  if(!validOrigin(origin)||!data||typeof data!=='object'||Array.isArray(data))return deny(403);
  if(origin===ADMIN) {
    if(Object.keys(data).length!==1||data.canjear!==true||!(req.headers['content-type']||'').startsWith('application/json'))return deny(403);
    const list=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
    res.setHeader('Set-Cookie',`${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
    if(list.length!==1)return deny();
    try {
      const value=JSON.parse(Buffer.from(list[0].slice(COOKIE.length+1),'base64url').toString('utf8'));
      if(!CODE.test(value.codigo)||!validOrigin(value.origen)||value.origen===ADMIN)return deny();
      const response=await call('canjear',value,fetchImpl);
      if(!response.ok)return deny(response.status===429?429:401);
      const result=await response.json();
      if(!result?.success||!Number.isSafeInteger(result.data?.empresaEntradaId)||result.data.empresaEntradaId<=0||typeof result.data?.token!=='string')return deny();
      return res.status(200).json(result);
    } catch{return deny();}
  }
  if(!(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded')||Object.keys(data).length!==1||typeof data.codigo!=='string'||!CODE.test(data.codigo))return deny(403);
  try {
    // Only the legitimate origin for the one-use server ticket may set the
    // host-only cookie; a malicious site cannot initiate somebody else's login.
    if((await call('preparar',{codigo:data.codigo,origen:origin},fetchImpl)).status!==204)return deny();
    const value=Buffer.from(JSON.stringify({codigo:data.codigo,origen:origin})).toString('base64url');
    res.setHeader('Set-Cookie',`${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=120`);
    // Establish the administrator as the top-level document before navigating.
    // A cross-site POST redirect chain can suppress the handoff cookie in browsers.
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy',"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    return res.status(200).end('<!doctype html><html lang="es"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/login?acceso=empresa"><title>Validando acceso</title><p>Validando acceso seguro… <a href="/login?acceso=empresa">Continuar</a></p></html>');
  } catch{return deny();}
}
module.exports=handle;
module.exports.handle=handle;
