'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {handle,address}=require('../../server/private-entry');
const opts={customHosts:['empresa.example.org']};
test('acceso privado sólo por ruta exacta y host autorizado',()=>{
 assert.deepEqual(address('solqarynqa.cloud','/empresa-qa/acceso',[]),{modalidad:'slug',direccion:'empresa-qa'});
 assert.deepEqual(address('empresa-qa.solqarynqa.cloud','/acceso',[]),{modalidad:'subdominio',direccion:'empresa-qa'});
 assert.deepEqual(address('empresa.example.org','/acceso',opts.customHosts),{modalidad:'dominio',direccion:'empresa.example.org'});
 assert.equal(address('intruso.example.org','/acceso',opts.customHosts),null);
 assert.equal(address('solqarynqa.cloud','/acceso',[]),null);
 assert.equal(address('empresa-qa.solqarynqa.cloud','/otra/acceso',[]),null);
});
test('la vista privada sólo muestra formulario neutral y no catálogo',async()=>{
 const r=await handle({method:'GET',headers:{host:'solqarynqa.cloud'},query:{ruta:'/empresa-qa/acceso'}},{fetchImpl:async url=>{
   assert.match(String(url),/tiendas-publicadas\/entrada-privada/);return {status:204};}});
 assert.equal(r.status,200);assert.match(r.html,/Acceso empresarial/);assert.doesNotMatch(r.html,/catálogo|producto|EmpresaId/);assert.match(r.headers['Cache-Control'],/no-store/);
});
test('rechaza origen ajeno, selector de empresa y ruta no habilitada',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return {status:404}};
 let r=await handle({method:'POST',headers:{host:'solqarynqa.cloud',origin:'https://intruso.invalid'},query:{ruta:'/empresa-qa/acceso'}},{fetchImpl});assert.equal(r.status,403);
 r=await handle({method:'GET',headers:{host:'solqarynqa.cloud','x-empresa-id':'2'},query:{ruta:'/empresa-qa/acceso'}},{fetchImpl});assert.equal(r.status,403);assert.equal(calls,0);
 r=await handle({method:'GET',headers:{host:'solqarynqa.cloud'},query:{ruta:'/empresa-qa/acceso'}},{fetchImpl});assert.equal(r.status,404);
});
test('el POST válido entrega sólo ticket de un uso al administrativo sin JWT ni clave en respuesta',async()=>{
 const req={method:'POST',headers:{host:'solqarynqa.cloud',origin:'https://solqarynqa.cloud','content-type':'application/x-www-form-urlencoded'},query:{ruta:'/empresa-qa/acceso'},body:'usuario=qa-operador&clave=secreto-sintetico'};
 const r=await handle(req,{fetchImpl:async(url,params)=>{
   assert.match(String(url),/auth\/entrada-privada\/iniciar/);
   assert.deepEqual(JSON.parse(params.body),{modalidad:'slug',direccion:'empresa-qa',usuario:'qa-operador',clave:'secreto-sintetico'});
   return {ok:true,status:200,json:async()=>({success:true,data:{codigo:'a'.repeat(64)}})};}});
 assert.equal(r.status,200);assert.match(r.html,/https:\/\/solqarynqa-nu.vercel.app\/entrada-empresa/);assert.doesNotMatch(r.html,/secreto-sintetico|qa-operador|JWT/);
});
