'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {registryOptions}=require('./storefront-address');
const {classifyJourney}=require('./public-journey');
const {canonicalBase}=require('./public-directory');
const host='solqarynqapublica.vercel.app',env={VERCEL_PROJECT_ID:'prj_z69NAWydOeWL05OAss4KqBfo9r7i'};
test('exact QA public alias only, with same registry upstream and preserved real tenant boundaries',()=>{
 const opt=registryOptions({headers:{host}},env);
 assert.equal(opt.binding.publicOrigin,'https://'+host);
 assert.equal(opt.binding.apiUpstream,'https://solqaryn.onrender.com');
 assert.equal(opt.binding.adminOrigin,'https://solqarynqa-nu.vercel.app');
 assert.equal(classifyJourney({host,pathname:'/qa-fixture/cuenta'},{root:host}).mode,'slug');
 assert.equal(classifyJourney({host,pathname:'/dashboard'},{root:host}),null);
 assert.equal(canonicalBase({slug:'qa-fixture',principal:'slug'},[],false,opt.binding),'https://'+host+'/qa-fixture');
 assert.equal(canonicalBase({slug:'qa-fixture',principal:'subdominio'},[],false,opt.binding),'https://qa-fixture.solqarynqa.cloud');
 assert.equal(registryOptions({headers:{host:'other.vercel.app'}},env).binding,undefined);
 assert.equal(registryOptions({headers:{host}},{VERCEL_PROJECT_ID:'wrong'}).binding,undefined);
});
const {dispatch}=require('./public-edge');
test('QA preview resolved public scope preserves canonical principal for account and all storefront pages',async()=>{
 const opts=registryOptions({headers:{host}},env);
 const data={modalidad:'slug',slug:'qa-fixture',ambito:'a'.repeat(64),principal:'slug',portada:{identidad:{nombreComercial:'QA Fixture'},tema:{},categorias:[],destacados:[]}};
 const fetchImpl=async u=>{assert.equal(u.origin,'https://solqaryn.onrender.com');assert.equal(u.pathname,'/tiendas-publicadas/resolver');assert.equal(u.searchParams.get('modalidad'),'slug');assert.equal(u.searchParams.get('direccion'),'qa-fixture');return {status:200,ok:true,json:async()=>({success:true,data})};};
 for(const ruta of ['/qa-fixture','/qa-fixture/cuenta','/qa-fixture/productos','/qa-fixture/carrito']){
  const r=await dispatch({method:'GET',headers:{host},path:'/servicio-publicacion-direccion',query:{ruta}},{...opts,fetchImpl});
  assert.equal(r.status,200);assert.equal(r.principal,'https://'+host+'/qa-fixture');assert.equal(r.slug,'qa-fixture');assert.equal(r.basePath,'/qa-fixture');assert.equal(r.ambito,'a'.repeat(64));
 }
 const denied=await dispatch({method:'GET',headers:{host},path:'/servicio-publicacion-direccion',query:{ruta:'/dashboard'}},{...opts,fetchImpl:()=>{throw new Error('must not fetch');}});
 assert.equal(denied.status,404);
 data.principal='ninguna';const invalid=await dispatch({method:'GET',headers:{host},path:'/servicio-publicacion-direccion',query:{ruta:'/qa-fixture/cuenta'}},{...opts,fetchImpl});assert.equal(invalid.status,503);
});
