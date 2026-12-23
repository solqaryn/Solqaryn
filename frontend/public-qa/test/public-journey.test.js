'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {classifyJourney,verifiedLegacyDestination}=require('../../server/public-journey');
const root='solqarynqa.cloud';
const allowed=['empresa-a.example','empresa-b.example'];
const modes=(slug,host)=>[
  {host:root,base:'/'+slug,mode:'slug'},
  {host:slug+'.'+root,base:'',mode:'subdomain'},
  {host,base:'',mode:'custom'}];
const routes=[['','inicio'],['/productos','productos'],['/ofertas','ofertas'],['/categorias','categorias'],['/categoria/bolsos-1','categoria'],['/producto/bolso-negro','producto'],['/carrito','carrito'],['/checkout','checkout'],['/cuenta','cuenta'],['/pedido/42','pedido']];
for(const [slug,own] of [['empresaa',allowed[0]],['empresab',allowed[1]]]) for(const m of modes(slug,own)){
  for(const [suffix,page] of routes) test(slug+' '+m.mode+' '+page,()=>{
    const path=m.base+suffix||'/';
    const match=classifyJourney({host:m.host,pathname:path},{customHosts:allowed});
    assert.equal(match.mode,m.mode); assert.equal(match.page,page); assert.equal(match.canonical,path);
    assert.equal(match.legacy,false);
    const old=classifyJourney({host:m.host,pathname:m.base+'/tienda'+suffix},{customHosts:allowed});
    assert.equal(old.legacy,true); assert.equal(verifiedLegacyDestination(old,null),null);
    assert.equal(verifiedLegacyDestination(old,{slug,basePath:m.base}),path);
    if(m.mode!=='custom') assert.equal(verifiedLegacyDestination(old,{slug:'otrotenant',basePath:m.base}),null);
  });
}
test('desconocidos, rutas privadas, traversal, duplicados y legado no atribuible fallan cerrados',()=>{
 for(const [host,path] of [
   [root,'/tienda/producto/bolso-negro'],[root,'/'],[root,'/admin'],[root,'/empresaa/admin'],[root,'/empresaa/api/usuarios'],
   ['empresaa.'+root,'/api/usuarios'],[allowed[0],'/configuracion'],['unknown.example','/'],
   [root,'/empresaa//carrito'],[root,'/empresaa/%2e%2e'],[root,'/empresaa/producto/a/b'],[root,'/empresaa/pedido/0'],[root,'/empresaa/pedido/9999999999'],
   [root,'/empresaa/tienda/admin'],[root,'/empresaa/checkout?x=y'],[root,'/empresaa\\carrito'],[root,'/empresaa/usuarios'],
   ['api.'+root,'/'],['EMPRESAA.'+root,'/'],[root,'/cuenta'],[root,'/empresaa/tiendas'],[root,'/empresaa/productos/desconocido']
 ]) assert.equal(classifyJourney({host,pathname:path},{customHosts:allowed}),null,host+path);
});
