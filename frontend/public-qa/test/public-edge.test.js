'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {dispatch} = require('../../server/public-edge');
const endpoint = '/servicio-publicacion-direccion';
const options = {customHosts:['empresa-a.test','empresa-b.test']};
const fixtures = {
  empresaa:{identidad:{nombreComercial:'Empresa A'},tema:{},categorias:[{id:1}],destacados:[{id:11}]},
  empresab:{identidad:{nombreComercial:'B'},tema:{},categorias:[{id:2}],destacados:[{id:22}]}
};
let calls = [];
async function fetchImpl(url,opts) {
  calls.push({url:String(url),opts});
  const mode=url.searchParams.get('modalidad'), raw=url.searchParams.get('direccion');
  const slug=raw==='empresa-a.test'?'empresaa':raw==='empresa-b.test'?'empresab':raw;
  const portada=fixtures[slug];
  return portada ? {ok:true,status:200,json:async()=>({data:{modalidad:mode,slug,principal:'slug',ambito:(slug==="empresaa"?"a":"b").repeat(64),portada}})}:{ok:false,status:404};
}
const request=(host,path,ruta,method='GET')=>({headers:{host,'x-forwarded-host':'empresa-a.test'},method,path,query:{ruta}});
test('same A/B portada under slug, subdomain, custom; canonical upstream only',async()=>{
  for (const [slug,dom,portada] of [['empresaa','empresa-a.test',fixtures.empresaa],['empresab','empresa-b.test',fixtures.empresab]]) {
    for (const [host,route] of [['solqarynqa.cloud','/'+slug],[slug+'.solqarynqa.cloud','/'],[dom,'/']]) {
      assert.equal((await dispatch(request(host,route),options)).kind,'public-shell');
      const found=await dispatch(request(host,endpoint,route),{...options,fetchImpl});
      assert.equal(found.status,200); assert.equal(found.slug,slug); assert.equal(found.ambito,(slug==="empresaa"?"a":"b").repeat(64)); assert.deepEqual(found.portada,portada);
      assert.equal(found.basePath,host==='solqarynqa.cloud'?'/'+slug:'');
    }
  }
  assert.equal(calls.length,6); for(const c of calls) assert.equal(new URL(c.url).origin,'https://solqaryn.onrender.com');
});
test('no admin, private API, invalid deep or legacy paths and invalid methods',async()=>{
  for (const path of ['/api','/api/usuarios','/admin','/dashboard','/login','/tienda','/empresaa/producto/a/extra','//empresaa','/%76aristorehn','/usuarios','/mx-qa','/www']) {
    const before=calls.length; assert.equal((await dispatch(request('solqarynqa.cloud',path),options)).status,404);
    assert.equal((await dispatch(request('empresaa.solqarynqa.cloud',endpoint,path),{...options,fetchImpl})).status,404);
    assert.equal(calls.length,before);
  }
  assert.equal((await dispatch(request('solqarynqa.cloud',endpoint,'/empresaa','POST'),options)).status,405);
});
test('unknown/unregistered custom, unknown slug, published backend refusal fail closed',async()=>{
  const before=calls.length;
  for(const host of ['externo.test','solqaryn.com','solqarynqa.cloud.evil.test','api.solqarynqa.cloud','mx-qa.solqarynqa.cloud']) assert.equal((await dispatch(request(host,endpoint,'/'),{...options,fetchImpl})).status,404);
  assert.equal(calls.length,before);
  const absent=await dispatch(request('solqarynqa.cloud',endpoint,'/desconocida'),{...options,fetchImpl});assert.deepEqual(absent,{status:404});
  const denied=await dispatch(request('empresa-a.test',endpoint,'/'),{...options,fetchImpl:async()=>({ok:false,status:404})});assert.deepEqual(denied,{status:404});
  const forged=await dispatch(request('empresaa.solqarynqa.cloud',endpoint,'/'),{...options,fetchImpl:async()=>({ok:true,status:200,json:async()=>({data:{modalidad:'subdominio',slug:'empresab',ambito:'b'.repeat(64),portada:fixtures.empresab}})})});assert.deepEqual(forged,{status:503});
});
test('P3 deep product category cart checkout account and orders re-resolve same tenant',async()=>{
 for(const suffix of ['/producto/bolso-negro','/categoria/bolsos','/productos','/categorias','/ofertas','/carrito','/checkout','/cuenta','/pedido/erp-4']){
   const found=await dispatch(request('solqarynqa.cloud',endpoint,'/empresaa'+suffix),{...options,fetchImpl});
   assert.equal(found.status,200);assert.equal(found.slug,'empresaa');assert.equal(found.basePath,'/empresaa');
 }
});
