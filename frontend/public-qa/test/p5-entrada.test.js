'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {handle}=require('../../api/entrada-empresa');
const admin='https://solqarynqa-nu.vercel.app',source='https://empresa-a.example.com';
const env={VERCEL_PROJECT_ID:'prj_BIjoIFQz2oSHCosjj7lcc5blck9E'},code='a'.repeat(64);
function res(){return {headers:{},status(s){this.statusCode=s;return this},setHeader(k,v){this.headers[k]=v},end(v){this.html=v},json(v){this.data=v;return this}};}
function req(origin,body,type='application/x-www-form-urlencoded',cookie=''){return {method:'POST',headers:{host:new URL(admin).host,origin,'content-type':type,cookie},body};}
const fake=()=>{let used=false,calls=[];return {calls,fetchImpl:async(url,opts)=>{const d=JSON.parse(opts.body);calls.push({url,d});if(d.codigo!==code||d.origen!==source||used)return new Response(null,{status:401});if(url.endsWith('/preparar'))return new Response(null,{status:204});if(url.endsWith('/canjear')){used=true;return new Response(JSON.stringify({success:true,data:{token:'jwt-synthetic',empresaEntradaId:7}}),{status:200,headers:{'content-type':'application/json'}})}throw Error('unexpected')}};};
test('staff handoff uses only matching browser origin, secure cookie and opaque redirect; one use',async()=>{
 const f=fake(),a=res();await handle(req(source,{codigo:code}),a,{env,fetchImpl:f.fetchImpl});assert.equal(a.statusCode,200);assert.match(a.html,/url=\/login\?acceso=empresa/);assert.ok(!a.html.includes(code));assert.match(a.headers['Content-Security-Policy'],/default-src 'none'/);assert.match(a.headers['Set-Cookie'],/Secure; HttpOnly; SameSite=Lax; Max-Age=120/);assert.equal(a.headers['Cache-Control'],'private, no-store, max-age=0');
 const cookie=a.headers['Set-Cookie'].split(';')[0];const b=res();await handle(req(admin,{canjear:true},'application/json',cookie),b,{env,fetchImpl:f.fetchImpl});assert.equal(b.statusCode,200);assert.equal(b.data.data.empresaEntradaId,7);assert.match(b.headers['Set-Cookie'],/Max-Age=0/);
 const again=res();await handle(req(admin,{canjear:true},'application/json',cookie),again,{env,fetchImpl:f.fetchImpl});assert.equal(again.statusCode,401);assert.equal(again.data,undefined);
});
test('deny cross-origin forgery, unexpected body, unauthorized project and non-POST',async()=>{
 const f=fake();for(const [q,override,want] of [[req('https://outside.example',{codigo:code}),env,401],[req('null',{codigo:code}),env,403],[req(source,{codigo:code,empresaId:7}),env,403],[req(source,{codigo:code}),{VERCEL_PROJECT_ID:'incorrect'},404],[{...req(source,{codigo:code}),method:'GET'},env,405],[req(source,{canjear:true},'application/json'),env,403],[req(admin,{canjear:true},'application/json'),env,401]]){const d=res();await handle(q,d,{env:override,fetchImpl:f.fetchImpl});assert.equal(d.statusCode,want);assert.ok(!d.headers['Set-Cookie']||d.headers['Set-Cookie'].includes('Max-Age=0'));}
});
