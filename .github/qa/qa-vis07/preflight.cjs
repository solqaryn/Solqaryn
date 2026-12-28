'use strict';
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const release='394384cae6561d1b6b77d942b8eac5e14223b067';
const result={release,health:false,publications:{},baseUnchanged:false,scope:'read_only'};
function need(x,code){if(!x)throw Error(code);}
async function health(){
 // Wake the authorized free-tier service before requiring exact runtime headers.
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const opts={cache:'no-store',redirect:'manual'};
 const transient=s=>[425,429,500,502,503,504].includes(s);
 async function wait(label,url,check){
   for(let attempt=1;attempt<=4;attempt++){
     let r;
     try{r=await fetch(url,{...opts,signal:AbortSignal.timeout(30000)});}
     catch{console.log('QA_VIS07_HEALTH '+label+' ATTEMPT '+attempt+' NETWORK_TIMEOUT');if(attempt===4)throw Error(label+'_NETWORK');await delay(8000);continue;}
     const v=await check(r);
     console.log('QA_VIS07_HEALTH '+label+' ATTEMPT '+attempt+' STATUS '+r.status+' '+v);
     if(v==='OK')return;
     if(v==='WRONG_REVISION'||v==='FORBIDDEN'||(!transient(r.status)&&v!=='NOT_READY'&&v!=='MISSING_REVISION'))throw Error(label+'_'+v);
     if(attempt===4)throw Error(label+'_'+v);
     await delay(8000);
   }
 }
 await wait('RENDER',RENDER+'/health/ready',async r=>{
   if(r.status!==200)return r.status===403?'FORBIDDEN':'HTTP_'+r.status;
   let j;try{j=await r.json();}catch{return 'NOT_READY';}
   return j.status==='ready'&&j.database==='connected'?'OK':'NOT_READY';
 });
 await wait('ADMIN',ADMIN+'/api/health',async r=>{
   if(r.status!==200)return r.status===403?'FORBIDDEN':'HTTP_'+r.status;
   const ba=r.headers.get('x-solqaryn-backend-commit'),fe=r.headers.get('x-solqaryn-frontend-commit');
   if((ba&&ba!==release)||(fe&&fe!==release))return 'WRONG_REVISION';
   return ba===release&&fe===release?'OK':'MISSING_REVISION';
 });
 await wait('PUBLIC',PUBLIC+'/',async r=>r.status===200&&(r.headers.get('x-robots-tag')||'').includes('noindex')?'OK':r.status===403?'FORBIDDEN':'HTTP_'+r.status);
 const priv=await fetch(PUBLIC+'/api/tema-visual/base',{...opts,signal:AbortSignal.timeout(30000)});
 need(priv.status===404,'PUBLIC_ISOLATION');
}

async function main(){
 need(process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.CI==='true','QA_ONLY');
 await health();result.health=true;
 for(const suffix of ['a','b']){
  let slug='qa-vis07-sintetica-20261228a-'+suffix;
  let r=await fetch(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+slug),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
  result.publications[suffix]=r.status;console.log('QA_VIS07_TEMP_PUBLICATION_'+suffix.toUpperCase()+'='+r.status);
 }
 let r=await fetch(ADMIN+'/api/tema-visual',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
 need(r.status===200,'BASE_STATUS_'+r.status);let j=await r.json();let t=j.data??j;
 result.baseUnchanged=t.textoSecundario==='#6b7280'&&t.fondoPrincipal==='#f3f7fb';
 need(result.baseUnchanged,'BASE_THEME_CHANGED');
 need(result.publications.a===404&&result.publications.b===404,'TEMP_PUBLICATION_NOT_WITHDRAWN');
}
main().catch(e=>{result.error=/^[A-Z_0-9]+$/.test(e?.message||'')?e.message:'NETWORK_OR_RESPONSE_FAILED';process.exitCode=1;}).finally(()=>{writeFileSync(process.env.RUNNER_TEMP+'/qa-vis07-preflight.json',JSON.stringify(result,null,2));console.log('QA_VIS07_PREFLIGHT_'+(result.error?'FAIL_'+result.error:'PASS'));});
