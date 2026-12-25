'use strict';
const { classifyStorefrontAddress } = require('./storefront-address');
const {QA}=require('./hosting-publication-binding');
const MODES=Object.freeze({slug:'slug',subdomain:'subdominio',custom:'dominio'});
const CODE=/^[0-9a-f]{64}$/;
const SCRIPT="document.getElementById('entrada').submit()";
const HASH=require('node:crypto').createHash('sha256').update(SCRIPT).digest('base64');
const headers=Object.freeze({'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Type':'text/html; charset=utf-8'});
function address(host,path,customHosts,binding=QA) {
  const ROOT=new URL(binding.publicOrigin).hostname;
  if(typeof host!=='string'||typeof path!=='string'||host!==host.toLowerCase())return null;
  const a=classifyStorefrontAddress({host,pathname:path},{platformHost:ROOT,subdomainRoot:ROOT});
  if(!a||a.mode==='custom'&&!customHosts.includes(a.host))return null;
  if(path!==(a.basePath||'')+'/acceso')return null;
  return {modalidad:MODES[a.mode],direccion:a.slug||a.host};
}
function body(req){
  if(!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(req.headers?.['content-type']||''))return null;
  let v=req.body;
  if(Buffer.isBuffer(v))v=v.toString('utf8');
  if(typeof v==='string'){
     if(Buffer.byteLength(v)>1024)return null;
     const x=new URLSearchParams(v);if(x.getAll('usuario').length!==1||x.getAll('clave').length!==1||[...x.keys()].length!==2)return null;
     v={usuario:x.get('usuario'),clave:x.get('clave')};
  }
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||typeof v.usuario!=='string'||typeof v.clave!=='string'||!v.usuario.trim()||v.usuario.length>150||!v.clave||v.clave.length>128)return null;
  return {usuario:v.usuario,clave:v.clave};
}
function page(fallo=false){
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso empresarial</title><style>body{font:16px system-ui;margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f8;color:#152235}main{max-width:360px;width:calc(100% - 48px);padding:24px;box-sizing:border-box;background:#fff;border:1px solid #ced5df;border-radius:12px}label,input,button{display:block;width:100%;box-sizing:border-box}label{margin:12px 0 4px}input,button{padding:10px;border:1px solid #8996a8;border-radius:6px;font:inherit}button{margin-top:20px;background:#173d65;color:white;cursor:pointer}p{overflow-wrap:anywhere}</style><main><h1>Acceso empresarial</h1><p>Ingreso privado autorizado para el personal.</p>'+(fallo?'<p role="alert">No fue posible validar el acceso. Comprueba tus credenciales.</p>':'')+'<form method="post"><label for="usr">Usuario</label><input id="usr" name="usuario" maxlength="150" autocomplete="username" required><label for="pw">Contraseña</label><input id="pw" name="clave" type="password" maxlength="128" autocomplete="current-password" required><button type="submit">Ingresar</button></form></main></html>';
}
async function handle(req,{customHosts=[],fetchImpl=fetch,binding=QA}={}){
  const UPSTREAM=binding.apiUpstream,ADMIN=binding.adminOrigin;
  const deny=status=>({status,headers:{...headers,'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"},html:''});
  const host=req.headers?.host;
  if(req.headers?.authorization!==undefined||req.headers?.['x-empresa-id']!==undefined||req.headers?.['x-solqaryn-public-mode']!==undefined||req.headers?.['x-solqaryn-public-address']!==undefined)return deny(403);
  const ruta=req.query?.ruta;
  if(Object.keys(req.query||{}).some(k=>k!=='ruta'))return deny(404);
  const scope=address(host,ruta,customHosts,binding);if(!scope)return deny(404);
  const pageHeaders={...headers,'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
  try{
    if(req.method==='GET'||req.method==='HEAD'){
      const url=new URL('/tiendas-publicadas/entrada-privada',UPSTREAM);url.searchParams.set('modalidad',scope.modalidad);url.searchParams.set('direccion',scope.direccion);
      const res=await fetchImpl(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(14000)});
      if(res.status!==204)return deny(res.status===404?404:503);
      return {status:200,headers:pageHeaders,html:req.method==='HEAD'?'':page()};
    }
    if(req.method!=='POST')return deny(405);
    if(req.headers?.origin!=='https://'+host)return deny(403);
    const payload=body(req);if(!payload)return deny(400);
    const res=await fetchImpl(UPSTREAM+'/auth/entrada-privada/iniciar',{method:'POST',headers:{'Content-Type':'application/json',accept:'application/json'},body:JSON.stringify({...scope,...payload}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
    if(res.status===401)return {status:401,headers:pageHeaders,html:page(true)};
    if(!res.ok)return deny(res.status===429?429:503);
    const data=(await res.json())?.data;
    if(!data||typeof data.codigo!=='string'||!CODE.test(data.codigo))return deny(503);
    return {status:200,headers:{...headers,'Content-Security-Policy':"default-src 'none'; script-src 'sha256-"+HASH+"'; form-action "+ADMIN+"; frame-ancestors 'none'; base-uri 'none'"},
      html:'<!doctype html><html lang="es"><meta charset="utf-8"><title>Acceso seguro</title><form id="entrada" method="post" action="'+ADMIN+'/entrada-empresa"><input type="hidden" name="codigo" value="'+data.codigo+'"><button type="submit">Continuar al administrativo</button></form><script>'+SCRIPT+'</script></html>'};
  }catch{return deny(503);}
}
module.exports={handle,address};
