'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {canonicalBase,dispatchDirectory,resolvePublicIdentity}=require('../../server/public-directory');
const {dispatchPage}=require('../../server/public-page');
const a={slug:'empresa-a',nombreComercial:'Empresa A & <segura>',principal:'dominio',dominioPrincipal:'empresa-a.test'};
const b={slug:'empresa-b',nombreComercial:'Empresa B',principal:'subdominio',dominioPrincipal:null};
const hosts=['empresa-a.test'];
const html='<!doctype html><html><head><title>Dirección no disponible</title><meta name="robots" content="noindex,nofollow,noarchive"></head><body><app-root></app-root></body></html>';
const ok=data=>({ok:true,status:200,json:async()=>({success:true,data})});
const fetchImpl=async url=>{assert.equal(url.origin,'https://solqaryn.onrender.com');if(url.pathname.endsWith('/directorio'))return ok({empresas:[a,b],hayMas:false});const x=url.searchParams.get('direccion');return x==='empresa-a'||x==='empresa-a.test'?ok(a):x==='empresa-b'?ok(b):{ok:false,status:404};};
test('canonical is effective verified registry mode, allowlist and no uncontracted slug fallback',()=>{
 assert.equal(canonicalBase(a,hosts),'https://empresa-a.test');assert.equal(canonicalBase(b,hosts),'https://empresa-b.solqarynqa.cloud');assert.equal(canonicalBase(a,[]),null);assert.equal(canonicalBase(a,[],true),'https://empresa-a.test');assert.equal(canonicalBase({...a,principal:'dominio',dominioPrincipal:'evil.test/foo'},['evil.test/foo']),null);assert.equal(canonicalBase({...a,principal:'unknown'},hosts),null);assert.equal(canonicalBase({...a,slug:'api'},hosts),null);
});
test('directory only on platform root, bounded parameters and sanitized public projection',async()=>{
 const r=await dispatchDirectory({method:'GET',headers:{host:'solqarynqa.cloud'},query:{q:'Empresa',pagina:'1'}},{customHosts:hosts,fetchImpl});assert.equal(r.status,200);assert.deepEqual(r.body.empresas,[{slug:a.slug,nombreComercial:a.nombreComercial,principal:'https://empresa-a.test'},{slug:b.slug,nombreComercial:b.nombreComercial,principal:'https://empresa-b.solqarynqa.cloud'}]);
 for(const req of [{method:'GET',headers:{host:'empresa-a.test'},query:{}},{method:'POST',headers:{host:'solqarynqa.cloud'},query:{}},{method:'GET',headers:{host:'solqarynqa.cloud'},query:{q:['a','b']}},{method:'GET',headers:{host:'solqarynqa.cloud'},query:{empresaId:'1'}},{method:'GET',headers:{host:'solqarynqa.cloud'},query:{pagina:'51'}}]) {const bad=await dispatchDirectory(req,{fetchImpl:()=>{throw Error('must not call')}});assert.ok([400,404,405].includes(bad.status));}
});
test('same primary canonical across three modes, URL remains requested, QA noindex, private has no canonical',async()=>{
 for(const [host,base] of [['solqarynqa.cloud','/empresa-a'],['empresa-a.solqarynqa.cloud',''],['empresa-a.test','']]){
  for(const [suffix,canonical] of [['','https://empresa-a.test/'],['/producto/articulo','https://empresa-a.test/producto/articulo'],['/categoria/categoria-a','https://empresa-a.test/categoria/categoria-a']]){
   const r=await dispatchPage({method:'GET',headers:{host},query:{ruta:base+suffix||'/'}},html,{customHosts:hosts,fetchImpl});assert.equal(r.status,200);assert.ok(r.html.includes(`rel="canonical" href="${canonical}"`));assert.ok(r.html.includes('noindex,nofollow,noarchive'));assert.ok(r.html.includes('Empresa A &amp; &lt;segura&gt;'));assert.equal(r.location,undefined);
  }
  const privatePage=await dispatchPage({method:'GET',headers:{host},query:{ruta:base+'/pedido/erp-2'}},html,{customHosts:hosts,fetchImpl});assert.equal(privatePage.status,200);assert.ok(!privatePage.html.includes('rel="canonical"'));assert.ok(!privatePage.html.includes('erp-2'));
 }
 const root=await dispatchPage({method:'GET',headers:{host:'solqarynqa.cloud'},query:{ruta:'/'}},html,{customHosts:hosts,fetchImpl});assert.ok(root.html.includes('Directorio de empresas'));
 const absent=await dispatchPage({method:'GET',headers:{host:'solqarynqa.cloud'},query:{ruta:'/inexistente'}},html,{customHosts:hosts,fetchImpl});assert.equal(absent.status,404);assert.ok(!absent.html.includes('rel="canonical"'));
 const fake=await dispatchPage({method:'GET',headers:{host:'solqarynqa.cloud'},query:{ruta:'/empresa-b'}},html,{customHosts:hosts,fetchImpl:async()=>ok(a)});assert.equal(fake.status,503);
});

test('root tenant document resolves before filesystem and index cannot bypass metadata',()=>{
 const routes=require('../vercel.json').routes;
 const fs=routes.findIndex(r=>r.handle==='filesystem');
 const root=routes.findIndex(r=>r.src==='/'&&r.dest==='/api/public-page?ruta=/');
 const index=routes.findIndex(r=>r.src==='/index\\.html'&&r.status===404);
 assert.ok(root>=0&&root<fs);assert.ok(index>=0&&index<fs);
 assert.ok(routes[0].headers['X-Robots-Tag'].includes('noindex'));
});

test('QA crawling can read noindex; no sitemap URLs are emitted',()=>{
 const script=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../package-build.mjs'),'utf8');
 assert.ok(script.includes("'User-agent: *\\nDisallow:\\n'"));
 assert.ok(!script.includes("Disallow: /\\n"));
 assert.ok(script.includes('sitemap.xml'));assert.ok(script.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>'));
});
