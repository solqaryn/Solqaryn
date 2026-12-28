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
