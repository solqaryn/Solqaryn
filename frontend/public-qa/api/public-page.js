'use strict';
const {readFileSync}=require('node:fs');const {resolve}=require('node:path');
const {dispatchPage}=require('../server/public-page');
const PROJECT='prj_z69NAWydOeWL05OAss4KqBfo9r7i';
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','text/html; charset=utf-8');
 if(process.env.VERCEL_PROJECT_ID!==PROJECT)return res.status(503).end();
 let html;try{html=readFileSync(resolve(__dirname,'../public/index.html'),'utf8')}catch{return res.status(503).end();}
 const result=await dispatchPage(req,html,{customHosts:(process.env.QA_PUBLIC_CUSTOM_HOSTS||'').split(',').map(s=>s.trim()).filter(Boolean)});
 return res.status(result.status).end(req.method==='HEAD'?'':result.html||'');
};
