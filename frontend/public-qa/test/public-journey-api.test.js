'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {dispatchJourneyApi,matchOperation}=require('../../server/public-journey-api');
const root='solqarynqa.cloud';const customHosts=['empresa-a.example','empresa-b.example'];
const key='a'.repeat(64);const token='b'.repeat(43);
function make(host,ruta,operacion='catalogo/productos',method='GET',more={}){
 return {method,headers:{host,origin:'https://'+host,'content-type':'application/json','x-storefront-session':token,'x-storefront-scope':key,'x-storefront-order-key':key,...more},query:{ruta,operacion},body:{}};
}
test('operaciones comerciales exactas por método; ninguna API administrativa',()=>{
 const valid=[['GET','catalogo/bootstrap'],['GET','catalogo/telefonia'],['GET','catalogo/productos'],['GET','catalogo/productos/destacados'],['POST','catalogo/productos/contexto'],['GET','catalogo/productos/bolso-negro'],['GET','catalogo/categorias'],['GET','catalogo/categorias/bolsos'],['POST','catalogo/checkout/validar'],['GET','cuenta'],['POST','cuenta/registrar'],['POST','cuenta/login'],['POST','cuenta/acceso'],['POST','cuenta/logout'],['GET','cuenta/direcciones'],['POST','cuenta/direcciones'],['DELETE','cuenta/direcciones/1'],['GET','cuenta/favoritos'],['PUT','cuenta/favoritos/1'],['DELETE','cuenta/favoritos/1'],['GET','cuenta/pedidos'],['GET','cuenta/pedidos/1'],['GET','cuenta/notificaciones'],['POST','cuenta/pedidos/checkout'],['GET','cuenta/pedidos/checkout/1']];
 for(const [m,p] of valid)assert.ok(matchOperation(m,p),m+' '+p);
 for(const [m,p] of [['GET','usuarios'],['GET','admin'],['POST','catalogo/bootstrap'],['GET','cuenta/login'],['GET','cuenta/../configuracion'],['GET','catalogo/productos/a/b'],['POST','catalogo/checkout/pago'],['GET','cuenta/direcciones/1'],['GET','https://x.test/']])assert.equal(matchOperation(m,p),null);
});
test('borde deriva modalidad/dirección de la URL, no de encabezados de empresa',async()=>{
 for(const [host,path,mode,address] of [[root,'/empresaa/carrito','slug','empresaa'],['empresab.'+root,'/cuenta','subdominio','empresab'],[customHosts[0],'/pedido/1','dominio',customHosts[0]]]){
  const req=make(host,path,'cuenta/pedidos/1');
  const result=await dispatchJourneyApi(req,{customHosts,fetchImpl:async(url,opt)=>{
    assert.equal(url.origin,'https://solqaryn.onrender.com');assert.equal(url.pathname,'/tienda/cuenta/pedidos/1');
    assert.equal(opt.headers['x-solqaryn-public-mode'],mode);assert.equal(opt.headers['x-solqaryn-public-address'],address);
    assert.equal(opt.headers['x-storefront-session'],token);assert.equal(opt.headers['x-storefront-scope'],key);assert.equal(opt.headers.cookie,undefined);assert.equal(opt.redirect,'error');assert.equal(opt.cache,'no-store');
    return new Response(JSON.stringify({success:true,data:[]}),{status:200,headers:{'content-type':'application/json'}});
  }});assert.equal(result.status,200);
 }
});
test('deniega falsificación de tenant, origen cruzado, ruta desconocida y método fuera de alcance sin llamadas',async()=>{
 const reqs=[make(root,'/empresaa/carrito','cuenta','GET',{'x-empresa-id':'2'}),make(root,'/empresaa/carrito','cuenta','GET',{'x-solqaryn-public-address':'empresab'}),make(root,'/empresaa/carrito','cuenta/login','POST',{origin:'https://malicioso.example'}),make(root,'/tienda/carrito'),make('unknown.example','/carrito'),make(root,'/empresaa/admin'),make(root,'/empresaa/carrito','usuarios','GET'),make(root,'/empresaa/tienda/carrito')];
 for(const req of reqs){const r=await dispatchJourneyApi(req,{customHosts,fetchImpl(){assert.fail('llamada no autorizada')}});assert.ok(r.status>=400&&r.status<500);}
});
test('sin cache, sin redirecciones y sin contenido no JSON',async()=>{
 const req=make(root,'/empresaa/carrito','catalogo/productos');
 for(const res of [new Response(null,{status:302,headers:{location:'https://otro.example'}}),new Response('<html>error</html>',{status:200,headers:{'content-type':'text/html'}})]){
  assert.equal((await dispatchJourneyApi(req,{customHosts,fetchImpl:async()=>res})).status,503);
 }
});
const {dispatchLegacy}=require('../../server/public-legacy');
test('legacy only redirects after actual resolver returns matching published tenant',async()=>{
 const success=async(url)=>({ok:true,status:200,json:async()=>({data:{modalidad:url.searchParams.get('modalidad'),slug:'empresaa',principal:'slug',ambito:key,portada:{identidad:{nombreComercial:'Empresa A'},tema:{},categorias:[],destacados:[]}}})});
 for(const [host,path,want] of [[root,'/empresaa/tienda/producto/bolso','/empresaa/producto/bolso'],['empresaa.'+root,'/tienda/cuenta','/cuenta'],[customHosts[0],'/tienda/pedido/erp-42','/pedido/erp-42']]){
    const req={method:'GET',headers:{host},query:{ruta:path}};
    assert.deepEqual(await dispatchLegacy(req,{customHosts,fetchImpl:success}),{status:302,location:want});
    assert.deepEqual(await dispatchLegacy(req,{customHosts,fetchImpl:async()=>({status:404,ok:false})}),{status:404});
 }
 assert.deepEqual(await dispatchLegacy({method:'GET',headers:{host:root},query:{ruta:'/tienda/producto/bolso'}},{customHosts,fetchImpl:()=>assert.fail('ambiguous redirect')}),{status:404});
});

test('public API demands the resolved stable scope and preserves ERP data while cleaning service messages',async()=>{
 const req=make(root,'/empresaa/producto/bolso-negro','catalogo/productos/bolso-negro');
 const denied=await dispatchJourneyApi({...req,headers:{...req.headers,'x-storefront-scope':'not-a-scope'}},{customHosts,fetchImpl:()=>assert.fail('must not call upstream')});
 assert.equal(denied.status,403);
 const response=await dispatchJourneyApi(req,{customHosts,fetchImpl:async(url,opts)=>{
   assert.equal(opts.headers['x-storefront-scope'],key);
   return new Response(JSON.stringify({success:false,message:'La tienda no está disponible',data:{nombre:'Producto real'}}),{status:400,headers:{'content-type':'application/json'}});
 }});
 assert.equal(response.body.message,'La empresa no está disponible');
 assert.equal(response.body.data.nombre,'Producto real');
});

test('GEO07 geografía pública: sólo lecturas de referencias y parámetros expresos',async()=>{
 for(const tipo of ['paises','divisiones','localidades','resumen']){
  assert.ok(matchOperation('GET','catalogo/geografia/'+tipo));
  assert.equal(matchOperation('POST','catalogo/geografia/'+tipo),null);
 }
 assert.equal(matchOperation('GET','catalogo/geografia/privado'),null);
 const req=make(root,'/empresaa/carrito','catalogo/geografia/resumen');
 req.query.paisId='1';req.query.divisionId='2';
 const r=await dispatchJourneyApi(req,{customHosts,fetchImpl:async(url,opt)=>{
  assert.equal(url.pathname,'/tienda/geografia/resumen');assert.equal(url.searchParams.get('paisId'),'1');
  assert.equal(url.searchParams.get('divisionId'),'2');assert.equal(opt.cache,'no-store');
  return new Response(JSON.stringify({success:true,data:{paisId:1}}),{status:200,headers:{'content-type':'application/json'}});
 }});assert.equal(r.status,200);
 req.query.empresaId='2';
 const x=await dispatchJourneyApi(req,{customHosts,fetchImpl:()=>assert.fail('tenant impuesto')});assert.ok(x.status>=400&&x.status<500);
});
test('AUTH07 recuperación anónima cuatro POST exactos, no sesión ni empresa forjada',async()=>{
 for(const action of ['canales','solicitar','confirmar','restablecer']){
  assert.equal(matchOperation('GET','cuenta/recuperacion/'+action),null);
  assert.ok(matchOperation('POST','cuenta/recuperacion/'+action));
  assert.equal(matchOperation('POST','cuenta/recuperacion/'+action+'/1'),null);
  const req=make(root,'/empresaa/cuenta','cuenta/recuperacion/'+action,'POST');
  delete req.headers['x-storefront-session'];delete req.headers['x-storefront-order-key'];
  const response=await dispatchJourneyApi(req,{customHosts,fetchImpl:async(url,opt)=>{
   assert.equal(url.pathname,'/tienda/cuenta/recuperacion/'+action);
   assert.equal(opt.headers['x-storefront-scope'],key);
   assert.equal(opt.headers['x-storefront-session'],undefined);
   assert.equal(opt.headers.authorization,undefined);
   return new Response(JSON.stringify({success:true,data:{referencia:'fixture',mensaje:'neutral'}}),{status:202,headers:{'content-type':'application/json'}});
  }});assert.equal(response.status,202);
  for(const headers of [{'x-storefront-session':token},{'x-storefront-order-key':key},{authorization:'Bearer fixture'},{'x-empresa-id':'2'}]){
   const bad=await dispatchJourneyApi({...req,headers:{...req.headers,...headers}},{customHosts,fetchImpl:()=>assert.fail('autorización anónima no acreditada')});
   assert.equal(bad.status,403);
  }
 }
 assert.equal(matchOperation('POST','cuenta/recuperacion/restablecer/1'),null);
 assert.equal(matchOperation('POST','cuenta/recuperacion/admin'),null);
});

test('AUD04 mensajes públicos exactos: empresa y categoría, identidad y estado intactos', async()=>{
  const req=make(root,'/empresaa/cuenta','cuenta');
  const failures=[
    [403,'No se pudo verificar la empresa de la tienda.','No se pudo verificar la empresa solicitada.'],
    [404,'Categoria no encontrada.','Categoría no encontrada.']
  ];
  for(const [status,message,want] of failures){
    const body={success:false,message,errors:{campo:[message]},data:{nombre:'Compañía Ñandú, Tienda registrada',descripcion:'Edición especial'}};
    const r=await dispatchJourneyApi(req,{customHosts,fetchImpl:async()=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})});
    assert.equal(r.status,status);assert.equal(r.body.message,want);assert.deepEqual(r.body.errors.campo,[want]);assert.deepEqual(r.body.data,body.data);
  }
});
