'use strict';
const {classifyJourney,verifiedLegacyDestination}=require('./public-journey');
const {resolvePublication}=require('./storefront-publication');
const {QA}=require('./hosting-publication-binding');
async function dispatchLegacy(req,{customHosts=[],fetchImpl=fetch,binding=QA,managedDomains=false}={}){
 const ROOT=new URL(binding.publicOrigin).hostname;
 if(req.method!=='GET')return {status:405};
 const route=classifyJourney({host:req.headers?.host,pathname:req.query?.ruta},{customHosts,root:ROOT});
 if(!route?.legacy)return {status:404};
 const result=await resolvePublication(req,route.canonical,{binding,subdomainRoot:ROOT,fetchImpl,customHosts,managedDomains});
 if(result.status!==200)return {status:result.status};
 const location=verifiedLegacyDestination(route,result);
 return location?{status:302,location}:{status:404};
}
module.exports={dispatchLegacy};
