'use strict';
const PROJECT='prj_BIjoIFQz2oSHCosjj7lcc5blck9E';
const ADMIN='https://solqarynqa-nu.vercel.app';
const UPSTREAM='https://solqaryn.onrender.com';
const COOKIE='__Host-solqaryn-entrada';
const CODE=/^[0-9a-f]{64}$/;
const BRIDGE_SCRIPT="document.getElementById('p5-bridge').submit()";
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
  const p=new URLSearchParams(raw),keys=[...p.keys()];if(keys.length!==1||!['codigo','prueba'].includes(keys[0]))return null;
  return {[keys[0]]:p.get(keys[0])};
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
    // Same-site POST from the validated administrative landing document.
    // The proof is one-use, no URL or permanent browser storage.
    if((req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded')) {
      if(Object.keys(data).length!==1||typeof data.prueba!=='string'||!/^[A-Za-z0-9_-]{1,600}$/.test(data.prueba))return deny(403);
      try {
        const v=JSON.parse(Buffer.from(data.prueba,'base64url').toString('utf8'));
        if(!CODE.test(v.codigo)||!validOrigin(v.origen)||v.origen===ADMIN||Object.keys(v).length!==2)return deny();
        if((await call('preparar',v,fetchImpl)).status!==204)return deny();
        res.setHeader('Set-Cookie',`${COOKIE}=${data.prueba}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=120`);
        res.setHeader('Content-Type','text/html; charset=utf-8');
        res.setHeader('Content-Security-Policy',"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
        return res.status(200).end('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/login?acceso=empresa"><title>Validando acceso</title><a href="/login?acceso=empresa">Continuar</a>');
      } catch{return deny();}
    }
    if(Object.keys(data).length!==1||data.canjear!==true||!(req.headers['content-type']||'').startsWith('application/json'))return deny(403);
    const list=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
    res.setHeader('Set-Cookie',`${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
    if(list.length!==1){console.warn('P5_ENTRADA_COOKIE_ABSENT_OR_DUPLICATE');return deny();}
    try {
      const value=JSON.parse(Buffer.from(list[0].slice(COOKIE.length+1),'base64url').toString('utf8'));
      if(!CODE.test(value.codigo)||!validOrigin(value.origen)||value.origen===ADMIN){console.warn('P5_ENTRADA_COOKIE_FORMAT');return deny();}
      const response=await call('canjear',value,fetchImpl);
      if(!response.ok){console.warn('P5_ENTRADA_UPSTREAM_STATUS',response.status);return deny(response.status===429?429:401);}
      const result=await response.json();
      if(!result?.success||!Number.isSafeInteger(result.data?.empresaEntradaId)||result.data.empresaEntradaId<=0||typeof result.data?.token!=='string'){console.warn('P5_ENTRADA_RESPONSE_FORMAT');return deny();}
      return res.status(200).json(result);
    } catch{console.warn('P5_ENTRADA_EXCHANGE_ERROR');return deny();}
  }
  if(!(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded')||Object.keys(data).length!==1||typeof data.codigo!=='string'||!CODE.test(data.codigo))return deny(403);
  try {
    // Only the legitimate origin for the one-use server ticket may set the
    // host-only cookie; a malicious site cannot initiate somebody else's login.
    if((await call('preparar',{codigo:data.codigo,origen:origin},fetchImpl)).status!==204)return deny();
    const value=Buffer.from(JSON.stringify({codigo:data.codigo,origen:origin})).toString('base64url');
    // Establish a first-party context before setting the host-only cookie.
    // The form is same-origin, proof is opaque, and no credential enters a URL.
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'sha256-${SCRIPT_HASH}'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`);
    return res.status(200).end(`<!doctype html><html lang="es"><meta charset="utf-8"><title>Validando acceso</title><form id="p5-bridge" method="post" action="/entrada-empresa"><input type="hidden" name="prueba" value="${value}"><p>Validando acceso seguro… <button>Continuar</button></p></form><script>${BRIDGE_SCRIPT}</script></html>`);
  } catch{return deny();}
}
module.exports=handle;
module.exports.handle=handle;
