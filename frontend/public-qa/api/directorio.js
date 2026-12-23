'use strict';
const {dispatchDirectory}=require('../server/public-directory');
const PROJECT='prj_z69NAWydOeWL05OAss4KqBfo9r7i';
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('X-Content-Type-Options','nosniff');
 if(process.env.VERCEL_PROJECT_ID!==PROJECT)return res.status(503).end();
 const result=await dispatchDirectory(req,{customHosts:(process.env.QA_PUBLIC_CUSTOM_HOSTS||'').split(',').map(x=>x.trim()).filter(Boolean)});
 return result.status===200?res.status(200).json(result.body):res.status(result.status).end();
};
