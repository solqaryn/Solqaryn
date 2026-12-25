'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {QA,resolveVpsBinding}=require('../../server/hosting-publication-binding');
const {canonicalBase}=require('../../server/public-directory');
const {address,handle}=require('../../server/private-entry');
const env={SOLQARYN_HOSTING:'hostinger-vps',SOLQARYN_ENV:'QA',VPS_PUBLIC_ORIGIN:'https://publica.example.test',VPS_ADMIN_ORIGIN:'https://admin.example.test',VPS_API_UPSTREAM:'http://api:8080'};
test('VPS QA binding is explicit; no production, mixed provider or arbitrary upstream',()=>{
 const b=resolveVpsBinding(env);assert.equal(b.apiUpstream,'http://api:8080');assert.equal(b.seoIndexingEnabled,false);
 for(const patch of [{SOLQARYN_ENV:'PROD'},{VERCEL_PROJECT_ID:'anything'},{VPS_API_UPSTREAM:'http://169.254.169.254'},{VPS_API_UPSTREAM:'https://foreign.test'},{VPS_PUBLIC_ORIGIN:'https://solqaryn.com'},{VPS_ADMIN_ORIGIN:env.VPS_PUBLIC_ORIGIN},{VPS_PUBLIC_ORIGIN:'https://user:pass@publica.example.test'}])assert.throws(()=>resolveVpsBinding({...env,...patch}));
});
test('canonical uses deployment root, not Vercel default, with custom domain scoped',()=>{
 const b=resolveVpsBinding(env),e={slug:'empresa',principal:'slug'};
 assert.equal(canonicalBase(e,[],false,b),'https://publica.example.test/empresa');
 assert.equal(canonicalBase({...e,principal:'subdominio'},[],false,b),'https://empresa.publica.example.test');
 assert.equal(canonicalBase({...e,principal:'dominio',dominioPrincipal:'other.example.test'},[],false,b),null);
 assert.equal(canonicalBase({...e,principal:'dominio',dominioPrincipal:'other.example.test'},['other.example.test'],false,b),'https://other.example.test');
 assert.equal(canonicalBase(e),'https://solqarynqa.cloud/empresa');
});
test('private access uses configured root + private upstream only; no tenant header',async()=>{
 const b=resolveVpsBinding(env);
 assert.deepEqual(address('publica.example.test','/empresa/acceso',[],b),{modalidad:'slug',direccion:'empresa'});
 assert.equal(address('arbitrary.example.test','/acceso',[],b),null);
 let seen;
 const req={method:'GET',headers:{host:'publica.example.test'},query:{ruta:'/empresa/acceso'}};
 const result=await handle(req,{binding:b,fetchImpl:async(u)=>{seen=new URL(u);return {status:204};}});
 assert.equal(result.status,200);assert.equal(seen.origin,'http://api:8080');
 const denied=await handle({...req,headers:{...req.headers,'x-empresa-id':'17'}},{binding:b,fetchImpl:async()=>{throw Error('must not fetch');}});
 assert.equal(denied.status,403);
});
