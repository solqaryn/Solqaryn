'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {proof}=require('../api/domain-proof');
const env={VERCEL_PROJECT_ID:'prj_z69NAWydOeWL05OAss4KqBfo9r7i',QA_EDGE_DOMAIN_PROOF_KEY:'ab'.repeat(32),QA_PUBLIC_CUSTOM_HOSTS:'empresa-a.test'};
const req={method:'GET',headers:{host:'empresa-a.test','x-forwarded-host':'empresa-b.test'},query:{nonce:'cd'.repeat(32)}};
test('proof matches the canonical cross-language vector',()=>assert.deepEqual(proof(req,env),{status:200,signature:'bd192054c59e3ee8c0408cf77071ba70cb07be0a88993a53abf7aedc1c80e17c'}));
test('wrong project, missing key, forwarded host, nonce, method and other tenant fail closed',()=>{
  assert.equal(proof(req,{...env,VERCEL_PROJECT_ID:'otro'}).status,503);
  assert.equal(proof(req,{...env,QA_EDGE_DOMAIN_PROOF_KEY:''}).status,503);
  assert.equal(proof({...req,headers:{host:'empresa-b.test','x-forwarded-host':'empresa-a.test'}},env).status,404);
  assert.equal(proof({...req,query:{nonce:['cd'.repeat(32)]}},env).status,404);
  assert.equal(proof({...req,query:{nonce:'short'}},env).status,404);
  assert.equal(proof({...req,method:'POST'},env).status,405);
  assert.notEqual(proof({...req,query:{nonce:'ef'.repeat(32)}},env).signature,proof(req,env).signature);
});
