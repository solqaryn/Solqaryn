'use strict';
const {dispatchLegacy}=require('../server/public-legacy');
const PROJECT='prj_z69NAWydOeWL05OAss4KqBfo9r7i';
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
 if(process.env.VERCEL_PROJECT_ID!==PROJECT)return res.status(503).end();
 const r=await dispatchLegacy(req,{customHosts:(process.env.QA_PUBLIC_CUSTOM_HOSTS||'').split(',').map(s=>s.trim()).filter(Boolean)});
 if(r.location)res.setHeader('Location',r.location);
 return res.status(r.status).end();
};
