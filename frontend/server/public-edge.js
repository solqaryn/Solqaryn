'use strict';
// Candidato de aislamiento P2: sólo selección de portada, no proxy genérico.
const { classifyStorefrontAddress } = require('./storefront-address');
const { resolvePublication } = require('./storefront-publication');
const ROOT = 'solqarynqa.cloud';
const BINDING = Object.freeze({environment:'QA',publicOrigin:`https://${ROOT}`,apiUpstream:'https://solqaryn.onrender.com',seoIndexingEnabled:false});
const ENDPOINT = '/servicio-publicacion-direccion';
const {classifyJourney} = require('./public-journey');
function allowed(req,path,customHosts) {
  const match=classifyJourney({host:req.headers?.host,pathname:path},{customHosts:[...customHosts]});
  return match&&!match.legacy?match:null;
}
async function dispatch(req, options = {}) {
  const customHosts = new Set(options.customHosts || []);
  const no = {status:404};
  if (req.method !== 'GET') return {status:405};
  if (req.path !== ENDPOINT) return allowed(req,req.path,customHosts) ? {status:200,kind:'public-shell'} : no;
  const path = req.query?.ruta;
  if (!allowed(req,path,customHosts)) return no;
  const result = await resolvePublication(req,path,{binding:BINDING,subdomainRoot:ROOT,fetchImpl:options.fetchImpl,customHosts:[...customHosts]});
  return result.status === 200 ? {status:200,kind:'publication',slug:result.slug,ambito:result.ambito,basePath:result.basePath,portada:result.portada,principal:result.principal} : {status:result.status};
}
module.exports = {dispatch};
