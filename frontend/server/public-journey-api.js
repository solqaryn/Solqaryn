'use strict';
const { classifyJourney } = require('./public-journey');
const MODES = Object.freeze({slug:'slug',subdomain:'subdominio',custom:'dominio'});
const {QA}=require('./hosting-publication-binding');
const SLUG = '[A-Za-z0-9-]{1,180}';
const ID = '[1-9][0-9]{0,9}';
const productQuery = new Set(['page','pageSize','search','categoriaId','colorId','tallaId','marcaId','modeloId','agotado','esDestacado','sortBy','sortDirection','soloDisponibles','soloOfertas','precioMinimo','precioMaximo']);
const endpoints = [
  ['GET', /^catalogo\/bootstrap$/, '/tienda/bootstrap'],
  ['GET', /^catalogo\/geografia\/paises$/, '/tienda/geografia/paises',new Set(['buscar','pagina','tamano'])],
  ['GET', /^catalogo\/geografia\/divisiones$/, '/tienda/geografia/divisiones',new Set(['paisId','padreId','buscar','pagina','tamano'])],
  ['GET', /^catalogo\/geografia\/localidades$/, '/tienda/geografia/localidades',new Set(['paisId','divisionId','buscar','pagina','tamano'])],
  ['GET', /^catalogo\/geografia\/resumen$/, '/tienda/geografia/resumen',new Set(['paisId','divisionId','localidadId'])],
  ['GET', /^catalogo\/telefonia$/, '/tienda/telefonia',new Set(['paisId','buscar','pagina','tamano'])],
  ['GET', /^catalogo\/productos$/, '/tienda/productos',productQuery],
  ['GET', /^catalogo\/productos\/destacados$/, '/tienda/productos/destacados',new Set(['limite'])],
  ['POST', /^catalogo\/productos\/contexto$/, '/tienda/productos/contexto'],
  ['GET', new RegExp('^catalogo/productos/('+SLUG+')$'), '/tienda/productos/$1'],
  ['GET', /^catalogo\/categorias$/, '/tienda/categorias'],
  ['GET', new RegExp('^catalogo/categorias/('+SLUG+')$'), '/tienda/categorias/$1'],
  ['POST', /^catalogo\/checkout\/validar$/, '/tienda/checkout/validar'],
  ['GET', /^cuenta$/, '/tienda/cuenta'],
  ['POST', /^cuenta\/(registrar|login|acceso|logout|direcciones)$/, '/tienda/cuenta/$1'],
  ['GET', /^cuenta\/(direcciones|favoritos|pedidos|notificaciones|contactos-recuperacion)$/, '/tienda/cuenta/$1'],
  ['POST', /^cuenta\/contactos-recuperacion\/(solicitar|confirmar|revocar)$/, '/tienda/cuenta/contactos-recuperacion/$1'],
  ['POST', /^cuenta\/recuperacion\/(canales|solicitar|confirmar|restablecer)$/, '/tienda/cuenta/recuperacion/$1'],
  ['DELETE', new RegExp('^cuenta/direcciones/('+ID+')$'), '/tienda/cuenta/direcciones/$1'],
  ['PUT', new RegExp('^cuenta/favoritos/('+ID+')$'), '/tienda/cuenta/favoritos/$1'],
  ['DELETE', new RegExp('^cuenta/favoritos/('+ID+')$'), '/tienda/cuenta/favoritos/$1'],
  ['POST', /^cuenta\/pedidos\/checkout$/, '/tienda/cuenta/pedidos/checkout'],
  ['GET', new RegExp('^cuenta/pedidos/checkout/('+ID+')$'), '/tienda/cuenta/pedidos/checkout/$1'],
  ['GET', new RegExp('^cuenta/pedidos/('+ID+')$'), '/tienda/cuenta/pedidos/$1']
];
function matchOperation(method,operation) {
  if(typeof operation!=='string'||operation.length>250)return null;
  const entry=endpoints.find(([verb,pattern])=>verb===method&&pattern.test(operation));
  return entry?{path:operation.replace(entry[1],entry[2]),query:entry[3]||new Set()}:null;
}
function textHeader(headers,name) {
  const value=headers?.[name];
  return typeof value==='string'?value:undefined;
}
async function dispatchJourneyApi(req,{customHosts=[],fetchImpl=fetch,binding=QA}={}) {
  const bad=(status)=>({status,body:null});
  const host=textHeader(req.headers,'host');
  const route=classifyJourney({host,pathname:req.query?.ruta},{customHosts,root:new URL(binding.publicOrigin).hostname});
  if(!route||route.legacy)return bad(404);
  const operation=matchOperation(req.method,req.query?.operacion);
  if(!operation)return bad(404);
  if(req.headers?.authorization!==undefined||req.headers?.['x-empresa-id']!==undefined||
     req.headers?.['x-solqaryn-public-mode']!==undefined||req.headers?.['x-solqaryn-public-address']!==undefined)
     return bad(403);
  const url=new URL(operation.path,binding.apiUpstream);const parameters=req.query||{};
  for(const [key,value] of Object.entries(parameters)){
    if(key==='ruta'||key==='operacion')continue;
    if(!operation.query.has(key)||typeof value!=='string'||value.length>256)return bad(400);
    url.searchParams.set(key,value);
  }
  const headers={accept:'application/json','x-solqaryn-public-mode':MODES[route.mode],
    'x-solqaryn-public-address':route.slug||route.host};
  const scope=textHeader(req.headers,'x-storefront-scope');
  if(!scope||!/^[0-9a-f]{64}$/.test(scope))return bad(403);
  headers['x-storefront-scope']=scope;
  const session=textHeader(req.headers,'x-storefront-session');
  if(operation.path.startsWith('/tienda/cuenta/recuperacion/')&&(req.headers?.['x-storefront-session']!==undefined||req.headers?.['x-storefront-order-key']!==undefined))return bad(403);
  if(req.headers?.['x-storefront-session']!==undefined&&(!session||!/^[A-Za-z0-9_-]{32,128}$/.test(session)))return bad(400);
  if(session)headers['x-storefront-session']=session;
  const orderKey=textHeader(req.headers,'x-storefront-order-key');
  if(req.headers?.['x-storefront-order-key']!==undefined&&(!orderKey||!/^[0-9a-f]{64}$/.test(orderKey)))return bad(400);
  if(orderKey)headers['x-storefront-order-key']=orderKey;
  let body;
  if(req.method!=='GET'){
    if(textHeader(req.headers,'origin')!=='https://'+host)return bad(403);
    if(req.method!=='DELETE'){
      const type=textHeader(req.headers,'content-type');
      if(!type||!/^application\/json(?:\s*;|$)/i.test(type)||!req.body||typeof req.body!=='object'||Array.isArray(req.body))return bad(400);
      body=JSON.stringify(req.body);
      if(Buffer.byteLength(body)>65536)return bad(413);
      headers['content-type']='application/json';
    }
  }
  try {
    const response=await fetchImpl(url,{method:req.method,headers,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
    if(response.status===204)return {status:204,body:null};
    if(response.status>=300&&response.status<400||response.status>=500)return bad(503);
    const contentType=response.headers.get('content-type')||'';
    if(!/^application\/(?:json|problem\+json)/i.test(contentType))return bad(response.status>=400?response.status:503);
    const result=await response.text();
    if(Buffer.byteLength(result)>2*1024*1024)return bad(503);
    const payload=JSON.parse(result);
    if(payload&&typeof payload==='object'&&!Array.isArray(payload)){
      const mensajesPublicos=new Map([
        ['No se pudo verificar la empresa de la tienda.','No se pudo verificar la empresa solicitada.'],
        ['No se pudo verificar la empresa de la empresa.','No se pudo verificar la empresa solicitada.'],
        ['Categoria no encontrada.','Categoría no encontrada.']
      ]);
      const clean=text=>typeof text==='string'?(mensajesPublicos.get(text)??text.replace(/\btiendas?\b/gi,word=>{
        const plural=word.toLowerCase().endsWith('s');
        if(word===word.toUpperCase())return plural?'EMPRESAS':'EMPRESA';
        return /^[A-Z]/.test(word)?(plural?'Empresas':'Empresa'):(plural?'empresas':'empresa');
      })):text;
      for(const field of ['message','mensaje','title','detail'])if(typeof payload[field]==='string')payload[field]=clean(payload[field]);
      if(response.status>=400&&payload.errors&&typeof payload.errors==='object')
        for(const errors of Object.values(payload.errors))if(Array.isArray(errors))
          for(let index=0;index<errors.length;index++)errors[index]=clean(errors[index]);
    }
    return {status:response.status,body:payload};
  }catch{return bad(503);}
}
module.exports={dispatchJourneyApi,matchOperation};
