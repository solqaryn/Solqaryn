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

test('AUTH07: el script privado es válido, hash CSP coincide y OTP es texto',async()=>{
 const r=await handle({method:'GET',headers:{host:'solqarynqa.cloud'},query:{ruta:'/empresa-qa/acceso'}},{fetchImpl:async()=>({status:204})});
 const script=r.html.match(/<script>([\s\S]+)<\/script>/)[1];
 new (require('node:vm').Script)(script);
 const hash=require('node:crypto').createHash('sha256').update(script).digest('base64');
 assert.ok(r.headers['Content-Security-Policy'].includes(`sha256-${hash}`));
 assert.match(r.html,/id="rec-codigo" type="text" inputmode="numeric"/);
 assert.doesNotMatch(script,/localStorage|sessionStorage/);
});
test('AUTH07: recuperación privada conserva 012345 y deriva dirección del origen, sin cookies',async()=>{
 for(const [host,ruta,modalidad,direccion] of [['solqarynqa.cloud','/empresa-qa/acceso','slug','empresa-qa'],['empresa-qa.solqarynqa.cloud','/acceso','subdominio','empresa-qa'],['empresa.example.org','/acceso','dominio','empresa.example.org']]){
  const req={method:'POST',headers:{host,origin:'https://'+host,'content-type':'application/json',cookie:'no-propagar'},query:{ruta},body:{operacion:'confirmar',datos:{referencia:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',comprobante:'012345'}}};
  const r=await handle(req,{...opts,fetchImpl:async(url,p)=>{
    assert.match(String(url),/auth\/entrada-privada\/recuperacion\/confirmar$/);
    assert.deepEqual(JSON.parse(p.body),{modalidad,direccion,confirmacion:req.body.datos});assert.equal(p.headers.cookie,undefined);assert.equal(p.cache,'no-store');
    return new Response(JSON.stringify({success:true,data:{tokenRecuperacion:'a'.repeat(32)+'.'+'b'.repeat(64),expiraUtc:'2026-12-31T00:00:00Z'}}),{status:200});}});
  assert.equal(r.status,200);assert.match(r.headers['Content-Type'],/application\/json/);assert.match(r.headers['Cache-Control'],/no-store/);
 }
});
test('AUTH07: recuperación privada rechaza operaciones, datos y sesiones ajenas antes del upstream',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return {status:200}};
 const base={method:'POST',headers:{host:'solqarynqa.cloud',origin:'https://solqarynqa.cloud','content-type':'application/json'},query:{ruta:'/empresa-qa/acceso'},body:{operacion:'restablecer',datos:{tokenRecuperacion:'a'.repeat(32)+'.'+'b'.repeat(64),nuevaPassword:'Sintetica123!'}}};
 for(const req of [{...base,headers:{...base.headers,'x-storefront-session':'x'}},{...base,body:{...base.body,datos:{...base.body.datos,empresaId:3}}},{...base,body:{...base.body,operacion:'admin'}},{...base,headers:{...base.headers,origin:'https://intruso.example'}}])assert.ok([400,403].includes((await handle(req,{fetchImpl})).status));
 assert.equal(calls,0);
});

test('AUTH07: canales privados no reciben el identificador ni consultas de cuentas',async()=>{
 const req={method:'POST',headers:{host:'solqarynqa.cloud',origin:'https://solqarynqa.cloud','content-type':'application/json'},query:{ruta:'/empresa-qa/acceso'},body:{operacion:'canales',datos:{}}};
 const r=await handle(req,{fetchImpl:async(url,p)=>{assert.match(String(url),/recuperacion\/canales$/);assert.deepEqual(JSON.parse(p.body),{modalidad:'slug',direccion:'empresa-qa'});return new Response(JSON.stringify({success:true,data:{canales:[1]}}),{status:200});}});
 assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.html).data.canales,[1]);
 const x=await handle({...req,body:{operacion:'canales',datos:{identificador:'qa'}}},{fetchImpl:()=>assert.fail('identidad filtrada')});assert.equal(x.status,400);
});
