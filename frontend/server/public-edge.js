'use strict';
// Candidato de aislamiento P2: sólo selección de portada, no proxy genérico.
const { classifyStorefrontAddress } = require('./storefront-address');
const { resolvePublication } = require('./storefront-publication');
const {QA:BINDING}=require('./hosting-publication-binding');
const ENDPOINT = '/servicio-publicacion-direccion';
const {classifyJourney} = require('./public-journey');
function allowed(req,path,customHosts,root) {
  const match=classifyJourney({host:req.headers?.host,pathname:path},{customHosts:[...customHosts],root});
  return match&&!match.legacy?match:null;
}
async function dispatch(req, options = {}) {
  const binding=options.binding||BINDING; const root=new URL(binding.publicOrigin).hostname;
  const customHosts = new Set(options.customHosts || []);
  const no = {status:404};
  if (req.method !== 'GET') return {status:405};
  if (req.path !== ENDPOINT) return allowed(req,req.path,customHosts,root) ? {status:200,kind:'public-shell'} : no;
  const path = req.query?.ruta;
  if (!allowed(req,path,customHosts,root)) return no;
  const result = await resolvePublication(req,path,{binding,subdomainRoot:root,fetchImpl:options.fetchImpl,customHosts:[...customHosts],managedDomains:options.managedDomains===true});
  return result.status === 200 ? {status:200,kind:'publication',slug:result.slug,ambito:result.ambito,basePath:result.basePath,portada:result.portada,principal:result.principal} : {status:result.status};
}
module.exports = {dispatch};
