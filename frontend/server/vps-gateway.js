'use strict';
const http=require('node:http'),fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),net=require('node:net');
const crypto=require('node:crypto');
const {resolveVpsBinding}=require('./hosting-publication-binding');
const {dispatch}=require('./public-edge'),{dispatchDirectory}=require('./public-directory'),{dispatchJourneyApi}=require('./public-journey-api'),{dispatchLegacy}=require('./public-legacy'),{dispatchPage}=require('./public-page'),{handle:privateEntry,address:privateAddress}=require('./private-entry');
const adminEntry=require('../api/entrada-empresa').handle;
const {approvedLogo,platformIdentity,logoResponse}=require('./public-branding');
const DNS=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const MAX=32*1024*1024;
const MIME={'.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8'};
const HOP=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade']);
const ADMIN_HEADERS=new Set(['authorization','content-type','content-length','accept','accept-language','if-match','if-none-match','idempotency-key','x-empresa-id','x-correlation-id','x-request-id','range','origin']);
const reservedPublic=/^\/(?:api|admin|login|dashboard|configuracion|usuarios|roles|health|entrada-empresa)(?:\/|$)/i;
function normalPath(raw){
 if(typeof raw!=='string'||raw.length>8192||!raw.startsWith('/')||raw.startsWith('//')||/[\\#\x00-\x20\x7f]/.test(raw))return null;
 const p=raw.split('?',1)[0];if(p.includes('//'))return null;
 try{for(const segment of p.split('/')){const d=decodeURIComponent(segment);if(d==='.'||d==='..'||/[\\/\x00-\x20\x7f%]/.test(d))return null;}return new URL(raw,'https://gateway.invalid');}catch{return null;}
}
function parseQuery(params){
 const q=Object.create(null);let count=0;
 for(const [k,v] of params){if(++count>32||k.length>100||v.length>2048||Object.hasOwn(q,k)||['__proto__','constructor','prototype'].includes(k))return null;q[k]=v;}
 return q;
}
function write(res,status,body,headers={}){
 if(res.headersSent){res.destroy();return;}
 res.statusCode=status;
 for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
 if(body===undefined||body===null)return res.end();
 if(typeof body==='string'||Buffer.isBuffer(body))return res.end(body);
 res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(JSON.stringify(body));
}
function secure(res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
}
function transportHost(req,proxyIp){
 const remote=(req.socket?.remoteAddress||'').replace(/^::ffff:/,'');
 if(remote!==proxyIp)return null;
 const h=req.headers?.host;
 if(typeof h!=='string'||!DNS.test(h)||h!==h.toLowerCase())return null;
 if(Array.isArray(req.rawHeaders)&&req.rawHeaders.filter((_,i)=>!(i%2)&&req.rawHeaders[i].toLowerCase()==='host').length!==1)return null;
 // Traefik debe eliminar forwarded headers no confiables. Se acepta una sola IP.
 const forwarded=req.headers['x-forwarded-for'];
 const ip=typeof forwarded==='string'&&net.isIP(forwarded)?forwarded:undefined;
 return {host:h,ip};
}
async function getAllowed(file,now=Date.now()){
 try{
  const stat=await fsp.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>256*1024)return [];
  const obj=JSON.parse(await fsp.readFile(file,'utf8'));
  if(!Number.isFinite(Date.parse(obj.hastaUtc))||Date.parse(obj.hastaUtc)<=now||Date.parse(obj.hastaUtc)>now+15*60*1000||!Array.isArray(obj.hosts)||obj.hosts.length>2048||obj.hosts.some(h=>typeof h!=='string'||!DNS.test(h)))return [];
  return [...new Set(obj.hosts)];
 }catch{return [];}
}
function trustedFetch(ip,fetchImpl=fetch){
 return (url,opts={})=>{
  const headers=new Headers(opts.headers||{});
  // Never propagate the visitor's forwarded headers or arbitrary upstream.
  for(const k of ['x-forwarded-host','x-forwarded-for','x-forwarded-proto','forwarded'])headers.delete(k);
  if(ip)headers.set('x-forwarded-for',ip);
  headers.set('x-forwarded-proto','https');
  return fetchImpl(url,{...opts,headers,redirect:'error'});
 };
}
async function readBody(req,limit){
 const length=req.headers['content-length'];
 if(length!==undefined&&(!/^\d+$/.test(length)||Number(length)>limit))throw new Error('body demasiado grande');
 let size=0;const chunks=[];
 for await(const b of req){size+=b.length;if(size>limit)throw new Error('body demasiado grande');chunks.push(b);}
 return Buffer.concat(chunks,size);
}
function filePath(root,pathname,publicSite){
 // No se sirven mapas de fuentes, directorios, HTML directo o archivos ocultos.
 if(publicSite&&!/^\/[A-Za-z0-9_-]+\.(?:js|css|woff2?|ttf|svg|png|jpg|jpeg|webp|ico)$/.test(pathname))return null;
 if(!publicSite&&(!/^\/(?:assets\/)?[A-Za-z0-9_./-]+\.[A-Za-z0-9]+$/.test(pathname)||pathname.split('/').some(s=>s.startsWith('.'))))return null;
 const ext=path.extname(pathname).toLowerCase();
 if(!MIME[ext]||ext==='.html'||ext==='.json'||ext==='.txt')return null;
 const full=path.resolve(root,'.'+pathname);if(!full.startsWith(path.resolve(root)+path.sep))return null;
 return {full,type:MIME[ext]};
}
async function staticFile(req,res,root,pathname,publicSite){
 if(!['GET','HEAD'].includes(req.method))return false;
 const target=filePath(root,pathname,publicSite);if(!target)return false;
 try{
  const stat=await fsp.lstat(target.full);if(!stat.isFile()||stat.isSymbolicLink())return false;
  res.setHeader('Content-Type',target.type);res.setHeader('Content-Length',String(stat.size));
  if(/[-.][A-Z0-9]{8,}\.(?:js|css)$/i.test(pathname))res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  if(req.method==='HEAD'){res.end();return true;}
  const src=fs.createReadStream(target.full);src.once('error',()=>res.destroy());src.pipe(res);return true;
 }catch{return false;}
}
function proxyAdmin(req,res,url,binding,identity){
 if(!['GET','HEAD','POST','PUT','PATCH','DELETE'].includes(req.method))return write(res,405);
 if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==binding.adminOrigin)return write(res,403);
 if(!url.pathname.startsWith('/api/')||url.pathname==='/api/backend-proxy')return write(res,404);
 const up=new URL(url.pathname.slice(4)+url.search,binding.apiUpstream);
 if(up.origin!==binding.apiUpstream)return write(res,404);
 const headers={};
 for(const [k,v] of Object.entries(req.headers))if(ADMIN_HEADERS.has(k)&&typeof v==='string')headers[k]=v;
 const len=headers['content-length'];if(len&&(!/^\d+$/.test(len)||Number(len)>MAX))return write(res,413);
 headers['x-solqaryn-environment']='QA';headers['x-forwarded-proto']='https';
 if(identity.ip)headers['x-forwarded-for']=identity.ip;
 const u=http.request(up,{method:req.method,headers},r=>{
  if(r.statusCode>=300&&r.statusCode<400){r.resume();return write(res,502);}
  res.statusCode=r.statusCode||502;
  for(const [k,v] of Object.entries(r.headers))if(!HOP.has(k)&&v!==undefined&&!['set-cookie','location','server','access-control-allow-origin'].includes(k))res.setHeader(k,v);
  res.setHeader('Cache-Control','private, no-store, max-age=0');r.pipe(res);
 });
 u.setTimeout(120000,()=>u.destroy());u.on('error',()=>write(res,502,{success:false,message:'Servicio no disponible.'}));
 let total=0;req.on('data',chunk=>{total+=chunk.length;if(total>MAX){req.unpipe(u);u.destroy();if(!res.headersSent)write(res,413);}});
 req.on('aborted',()=>u.destroy());res.on('close',()=>{if(!res.writableFinished)u.destroy();});req.pipe(u);
}
function adminResponse(res){return {setHeader:(k,v)=>res.setHeader(k,v),status:n=>({end:x=>write(res,n,x),json:x=>write(res,n,x)})};}
function createHandler({binding,proxyIp,policyFile,adminRoot,publicRoot,fetchImpl=fetch,allowed=getAllowed}){
 if(binding.provider!=='hostinger-vps'||binding.environment!=='QA'||!net.isIP(proxyIp))throw new Error('Binding inválido');
 const root=new URL(binding.publicOrigin).hostname,admin=new URL(binding.adminOrigin).hostname;
 return async(req,res)=>{
  secure(res);try{
   const identity=transportHost(req,proxyIp),url=normalPath(req.url);
   if(!identity||!url)return write(res,400);
   const host=identity.host,p=url.pathname,q=parseQuery(url.searchParams);
   if(!q)return write(res,400);
   // Root and admin are configured explicitly; all other hosts require a
   // fresh database-derived policy as well as backend tenant validation.
   const hosts=await allowed(policyFile);
   if(host!==root&&host!==admin&&!hosts.includes(host))return write(res,404);
   const options={binding,customHosts:hosts.filter(x=>x!==root&&x!==admin&&!x.endsWith('.'+root)),managedDomains:false,fetchImpl:trustedFetch(identity.ip,fetchImpl)};
   if(host===admin){
    if(p.startsWith('/api/'))return proxyAdmin(req,res,url,binding,identity);
    if(p==='/entrada-empresa'){const b=await readBody(req,1000);return adminEntry({...req,body:b,headers:req.headers,method:req.method},adminResponse(res),{binding,fetchImpl:options.fetchImpl});}
    if(p.startsWith('/servicio-publico/')||p==='/servicio-publicacion-direccion'||p.startsWith('/.well-known/'))return write(res,404);
    if(p==='/robots.txt')return write(res,200,'User-agent: *\nDisallow: /\n',{'Content-Type':'text/plain'});
    if(await staticFile(req,res,adminRoot,p,false))return;
    if(!['GET','HEAD'].includes(req.method)||p.startsWith('/assets/')||path.extname(p))return write(res,404);
    return write(res,200,req.method==='HEAD'?null:await fsp.readFile(path.join(adminRoot,'index.html')),{'Content-Type':MIME['.html']});
   }
   if(reservedPublic.test(p)||p.startsWith('/.well-known/')||p==='/index.html')return write(res,404);
   if(p==='/robots.txt')return write(res,200,'User-agent: *\nDisallow: /\n',{'Content-Type':'text/plain'});
   if(p==='/sitemap.xml')return write(res,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>',{'Content-Type':'application/xml'});
   const request={method:req.method,headers:req.headers,path:p,query:q};
   if(p==='/servicio-publicacion-direccion'){
    const r=await dispatch(request,options);
    if(r.status!==200)return write(res,r.status);
    const identity=r.portada.identidad;
    // Replace only the verified public brand URL with a same-origin facade.
    // The facade resolves the tenant again; it never accepts a private token.
    const logo=approvedLogo(identity.logoUrl,binding);
    const portada=logo?{...r.portada,identidad:{...identity,logoUrl:'/servicio-publico/logo-empresa?ruta='+encodeURIComponent(r.basePath||'/')}}:r.portada;
    return write(res,200,{slug:r.slug,ambito:r.ambito,basePath:r.basePath,portada,principal:r.principal});
   }
   if(p==='/servicio-publico/identidad-plataforma'||p==='/servicio-publico/logo-plataforma'){
    if(host!==root)return write(res,404);
    if(req.method!=='GET')return write(res,405);
    if(Object.keys(q).length)return write(res,400);
    const brand=await platformIdentity(options);if(!brand)return write(res,503);
    if(p.endsWith('/identidad-plataforma'))return write(res,200,{nombre:brand.nombre,logoUrl:brand.logo?'/servicio-publico/logo-plataforma':null});
    const logo=await logoResponse(brand.logo,options);
    return write(res,logo.status,logo.body,logo.status===200?{'Content-Type':'image/webp'}:{});
   }
   if(p==='/servicio-publico/logo-empresa'){
    if(req.method!=='GET')return write(res,405);
    if(Object.keys(q).length!==1||typeof q.ruta!=='string')return write(res,400);
    const r=await dispatch({...request,path:'/servicio-publicacion-direccion'},options);
    if(r.status!==200)return write(res,r.status);
    const logo=await logoResponse(approvedLogo(r.portada.identidad.logoUrl,binding),options);
    return write(res,logo.status,logo.body,logo.status===200?{'Content-Type':'image/webp'}:{});
   }
   if(p==='/servicio-publico/directorio'){const r=await dispatchDirectory(request,options);return write(res,r.status,r.body);}
   if(p.startsWith('/servicio-publico/')){
    if(Object.hasOwn(q,'operacion'))return write(res,400);
    if(!['GET','DELETE'].includes(req.method)){try{request.body=JSON.parse((await readBody(req,65536)).toString('utf8'));}catch{return write(res,400);}}
    request.query={...q,operacion:p.slice('/servicio-publico/'.length)};const r=await dispatchJourneyApi(request,options);return write(res,r.status,r.body);
   }
   if(p.endsWith('/acceso')&&privateAddress(host,p,options.customHosts,binding)){
    if(Object.keys(q).length)return write(res,400);
    request.query={ruta:p};if(req.method==='POST')request.body=await readBody(req,1024);
    const r=await privateEntry(request,options);return write(res,r.status,r.html,r.headers);
   }
   if(p.split('/').includes('tienda')){const r=await dispatchLegacy({...request,query:{ruta:p}},options);return write(res,r.status,null,r.location?{Location:r.location}:{});}
   if(await staticFile(req,res,publicRoot,p,true))return;
   if(Object.keys(q).includes('ruta'))return write(res,400);
   const html=await fsp.readFile(path.join(publicRoot,'index.html'),'utf8');
   const r=await dispatchPage({...request,query:{ruta:p}},html,options);
   // A public document must disclose only its HTTPS origin for the browser's
   // native employee POST. no-referrer converts that navigation's Origin to null.
   // API, static assets, admin pages and the one-use bridge remain no-referrer.
   return write(res,r.status,req.method==='HEAD'||r.status!==200?null:r.html,{'Content-Type':MIME['.html'],...(r.status===200?{'Referrer-Policy':'strict-origin'}:{})});
  }catch{return write(res,503,{success:false,message:'Servicio no disponible.'});}
 };
}
if(require.main===module){
 const binding=resolveVpsBinding();
 const handler=createHandler({binding,proxyIp:process.env.VPS_PROXY_IP,policyFile:'/run/gateway-policy/hosts.json',adminRoot:'/srv/admin',publicRoot:'/srv/public'});
 http.createServer({requestTimeout:180000,headersTimeout:10000,maxHeaderSize:16384},handler).listen(8080,'0.0.0.0');
}
module.exports={createHandler,normalPath,parseQuery,getAllowed,transportHost,filePath,trustedFetch};
