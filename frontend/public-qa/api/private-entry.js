'use strict';
const {registryOptions}=require('../server/storefront-address');
const {handle}=require('../server/private-entry');
const PROJECT='prj_z69NAWydOeWL05OAss4KqBfo9r7i';
module.exports=async(req,res)=>{
 if(process.env.VERCEL_PROJECT_ID!==PROJECT){res.setHeader('Cache-Control','no-store');return res.status(503).end();}
 const r=await handle(req,registryOptions(req));
 for(const [k,v] of Object.entries(r.headers))res.setHeader(k,v);
 return res.status(r.status).end(r.html);
};
