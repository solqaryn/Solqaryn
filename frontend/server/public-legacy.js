'use strict';
const {classifyJourney,verifiedLegacyDestination}=require('./public-journey');
const {resolvePublication}=require('./storefront-publication');
const ROOT='solqarynqa.cloud';
const binding=Object.freeze({environment:'QA',publicOrigin:'https://'+ROOT,apiUpstream:'https://solqaryn.onrender.com',seoIndexingEnabled:false});
async function dispatchLegacy(req,{customHosts=[],fetchImpl=fetch}={}){
 if(req.method!=='GET')return {status:405};
 const route=classifyJourney({host:req.headers?.host,pathname:req.query?.ruta},{customHosts});
 if(!route?.legacy)return {status:404};
 const result=await resolvePublication(req,route.canonical,{binding,subdomainRoot:ROOT,fetchImpl});
 if(result.status!==200)return {status:result.status};
 const location=verifiedLegacyDestination(route,result);
 return location?{status:302,location}:{status:404};
}
module.exports={dispatchLegacy};
