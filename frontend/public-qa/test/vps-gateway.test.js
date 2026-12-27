'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHandler,normalPath,parseQuery,getAllowed,filePath}=require('../../server/vps-gateway');
const binding={environment:'QA',provider:'hostinger-vps',publicOrigin:'https://qa.example.net',adminOrigin:'https://admin.qa.example.net',apiUpstream:'http://api:8080',seoIndexingEnabled:false};
test('path traversal, repeated query values and public/admin bundles are isolated',()=>{
 for(const x of ['/api/%2e%2e/usuarios','/api/%252e%252e/usuarios','/api/a%2fb','//otra.example/x','/api/a\\b'])assert.equal(normalPath(x),null,x);
 assert.equal(parseQuery(new URLSearchParams('a=1&a=2')),null);
 assert.equal(filePath('/srv/public','/assets/private.js',true),null);
 assert.equal(filePath('/srv/public','/main.js.map',true),null);
 assert.equal(filePath('/srv/admin','/../etc/passwd',false),null);
 assert.ok(filePath('/srv/public','/main-ABCD1234.js',true));
});
test('expired and symlinked generated policy fail closed',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sq-policy-')),file=path.join(dir,'hosts.json');
 try{
  await fs.writeFile(file,JSON.stringify({hosts:['empresa.qa.example.net'],hastaUtc:new Date(Date.now()+60000).toISOString()}));
  assert.deepEqual(await getAllowed(file),['empresa.qa.example.net']);
  await fs.writeFile(file,JSON.stringify({hosts:['empresa.qa.example.net'],hastaUtc:new Date(Date.now()-1).toISOString()}));
  assert.deepEqual(await getAllowed(file),[]);
  await fs.symlink(file,path.join(dir,'alias'));assert.deepEqual(await getAllowed(path.join(dir,'alias')),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('gateway rejects arbitrary host, administrative paths and tenant headers on public origin',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sq-gateway-'));
 await fs.writeFile(path.join(dir,'index.html'),'<html><head><title>SOLQARYN</title></head><body>QA</body></html>');
 let calls=0;
 const fetchImpl=async(url,opts)=>{calls++;assert.equal(new URL(String(url)).origin,binding.apiUpstream);assert.equal(new Headers(opts.headers).get('x-forwarded-proto'),'https');return new Response(JSON.stringify({success:true,data:{empresas:[],hayMas:false}}),{status:200,headers:{'Content-Type':'application/json'}});};
 const server=http.createServer(createHandler({binding,proxyIp:'127.0.0.1',policyFile:'unused',adminRoot:dir,publicRoot:dir,fetchImpl,allowed:async()=>['empresa.qa.example.net']}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const req=(host,p,method='GET',headers={})=>new Promise((resolve,reject)=>{const q=http.request({hostname:'127.0.0.1',port:server.address().port,path:p,method,headers:{Host:host,...headers}},r=>{let body='';r.on('data',b=>body+=b);r.on('end',()=>resolve({status:r.statusCode,body}));});q.on('error',reject);q.end();});
 try{
  assert.equal((await req('intruso.example.net','/')).status,404);
  assert.equal((await req('empresa.qa.example.net','/api/usuarios')).status,404);
  assert.equal((await req('empresa.qa.example.net','/servicio-publico/catalogo/bootstrap?ruta=/', 'GET',{'x-empresa-id':'12'})).status,403);
  assert.equal((await req('admin.qa.example.net','/api/usuarios','POST',{origin:'https://intruso.example.net'})).status,403);
  assert.equal(calls,0);
  const result=await req('qa.example.net','/servicio-publico/directorio');
  assert.equal(result.status,200);assert.deepEqual(JSON.parse(result.body),{empresas:[],hayMas:false});assert.equal(calls,1);
 }finally{await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});}
});

const {approvedLogo,platformIdentity,logoResponse}=require('../../server/public-branding');
test('public brand facade only resolves an authoritative R2 path, never an arbitrary upstream or private token input',async()=>{
 const token='A'.repeat(64),url=binding.adminOrigin+'/api/media-r2/visual/'+token;
 assert.equal(approvedLogo(url,binding).href,binding.apiUpstream+'/media-r2/visual/'+token);
 for(const raw of ['https://foreign.example.net/api/media-r2/visual/'+token,url+'?w=320',binding.adminOrigin+'/api/perfil',binding.adminOrigin+'/api/media-r2/visual/'+token+'/other'])assert.equal(approvedLogo(raw,binding),null);
 const fetchImpl=async(u)=>{if(u.pathname==='/empresa-configuracion/publica')return new Response(JSON.stringify({success:true,data:{nombreComercial:'Plataforma QA',logoUrl:url,correo:'no debe salir'}}),{status:200});assert.equal(u.href,binding.apiUpstream+'/media-r2/visual/'+token);return new Response(Buffer.from([1,2,3]),{status:200,headers:{'content-type':'image/webp'}});};
 const brand=await platformIdentity({binding,fetchImpl});assert.deepEqual(Object.keys(brand).sort(),['logo','nombre']);
 assert.equal(brand.nombre,'Plataforma QA');assert.equal((await logoResponse(brand.logo,{binding,fetchImpl})).status,200);assert.equal((await logoResponse(null,{binding,fetchImpl})).status,404);
});

test('actual HTTP facade resolves public brand by host and authoritative path for every modality',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sq-brand-http-'));
 await fs.writeFile(path.join(dir,'index.html'),'<html><head><title>QA</title></head><body>QA</body></html>');
 const tokens={platform:'P'.repeat(64),empresa:'E'.repeat(64),otro:'O'.repeat(64)};
 const image={platform:[1,2],empresa:[3,4],otro:[5,6]};
 const calls=[];
 const fetchImpl=async(url,opts)=>{
  const u=new URL(String(url));calls.push(u.pathname);
  assert.equal(u.origin,binding.apiUpstream);
  const h=new Headers(opts.headers);assert.equal(h.get('x-forwarded-proto'),'https');assert.equal(h.get('authorization'),null);assert.equal(h.get('x-empresa-id'),null);
  const json=data=>new Response(JSON.stringify({success:true,data}),{status:200,headers:{'content-type':'application/json'}});
  if(u.pathname==='/empresa-configuracion/publica')return json({nombreComercial:'Plataforma QA',logoUrl:binding.adminOrigin+'/api/media-r2/visual/'+tokens.platform,correo:'PRIVATE_SENTINEL'});
  if(u.pathname==='/tiendas-publicadas/resolver'){
   const mode=u.searchParams.get('modalidad'),key=u.searchParams.get('direccion');
   const company=mode==='dominio'?(key==='empresa-test.example.net'?'empresa':null):(['empresa','otro'].includes(key)?key:null);
   if(!company)return new Response(null,{status:404});
   return json({modalidad:mode,slug:company,ambito:'a'.repeat(64),principal:'slug',portada:{identidad:{nombreComercial:company,logoUrl:binding.adminOrigin+'/api/media-r2/visual/'+tokens[company]},tema:{},categorias:[],destacados:[]}});
  }
  const name=Object.keys(tokens).find(k=>u.pathname==='/media-r2/visual/'+tokens[k]);
  assert.ok(name,'only a server-resolved logo may be fetched');
  return new Response(Buffer.from(image[name]),{status:200,headers:{'content-type':'image/webp'}});
 };
 const server=http.createServer(createHandler({binding,proxyIp:'127.0.0.1',policyFile:'unused',adminRoot:dir,publicRoot:dir,fetchImpl,allowed:async()=>['empresa.qa.example.net','otro.qa.example.net','empresa-test.example.net']}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const req=(host,p,method='GET',headers={})=>new Promise((resolve,reject)=>{const q=http.request({hostname:'127.0.0.1',port:server.address().port,path:p,method,headers:{Host:host,...headers}},r=>{const b=[];r.on('data',chunk=>b.push(chunk));r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body:Buffer.concat(b)}));});q.on('error',reject);q.end();});
 try{
  let r=await req('qa.example.net','/servicio-publico/identidad-plataforma');
  assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.body),{nombre:'Plataforma QA',logoUrl:'/servicio-publico/logo-plataforma'});
  assert.equal(String(r.body).includes('PRIVATE_SENTINEL'),false);
  r=await req('qa.example.net','/servicio-publico/logo-plataforma');assert.deepEqual([...r.body],image.platform);assert.equal(r.status,200);assert.equal(r.headers['content-type'],'image/webp');assert.match(r.headers['cache-control'],/no-store/);
  const cases=[['qa.example.net','/empresa','empresa'],['empresa.qa.example.net','/','empresa'],['empresa-test.example.net','/','empresa'],['otro.qa.example.net','/','otro']];
  for(const [host,route,company] of cases){
   const q='?ruta='+encodeURIComponent(route);
   const pub=await req(host,'/servicio-publicacion-direccion'+q);
   assert.equal(pub.status,200,host);
   assert.ok(!String(pub.body).includes(tokens[company]));
   const logo=JSON.parse(pub.body).portada.identidad.logoUrl;
   assert.equal(logo,'/servicio-publico/logo-empresa'+q);
   const deeper=await req(host,'/servicio-publicacion-direccion?ruta='+encodeURIComponent((route==='/'?'':route)+'/productos'));
   assert.equal(deeper.status,200);
   assert.equal(JSON.parse(deeper.body).portada.identidad.logoUrl,logo,'stable verified logo across routes');
   r=await req(host,logo,'GET',{'authorization':'Bearer ignored','x-empresa-id':'999'});
   assert.equal(r.status,200,host);assert.deepEqual([...r.body],image[company]);assert.match(r.headers['cache-control'],/no-store/);
  }
  const n=calls.length;
  assert.equal((await req('empresa.qa.example.net','/servicio-publico/logo-plataforma')).status,404);
  assert.equal((await req('admin.qa.example.net','/servicio-publico/logo-empresa?ruta=%2Fempresa')).status,404);
  assert.equal((await req('intruso.example.net','/servicio-publico/logo-empresa?ruta=%2F')).status,404);
  assert.equal((await req('empresa.qa.example.net','/servicio-publico/logo-empresa?ruta=%2F&token='+tokens.otro)).status,400);
  assert.equal((await req('empresa.qa.example.net','/servicio-publico/logo-empresa?ruta=%2F&ruta=%2Fotro')).status,400);
  assert.equal((await req('empresa.qa.example.net','/servicio-publico/logo-empresa?ruta=%2Fotro')).status,404);
  assert.equal((await req('qa.example.net','/servicio-publico/logo-plataforma?token='+tokens.otro)).status,400);
  assert.equal((await req('qa.example.net','/servicio-publico/logo-plataforma','POST')).status,405);
  assert.equal(calls.length,n,'negative routes never fetch an upstream');
 }finally{await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});}
});

test('logo facade fails closed on non-image and streaming payload larger than limit',async()=>{
 const logo=new URL(binding.apiUpstream+'/media-r2/visual/'+'A'.repeat(64));
 for(const response of [new Response('not an image',{status:200,headers:{'content-type':'text/html'}}),new Response(new Uint8Array(4*1024*1024+1),{status:200,headers:{'content-type':'image/webp'}})]){
  const r=await logoResponse(logo,{binding,fetchImpl:async()=>response});assert.equal(r.status,503);
 }
});
