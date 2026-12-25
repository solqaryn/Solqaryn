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
