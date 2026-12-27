'use strict';
// The public origin may obtain only a logo already assigned by the authoritative
// public platform or publication response. No client-supplied capability is accepted.
function approvedLogo(raw,binding){
 try{const u=new URL(raw);if(u.origin!==binding.adminOrigin||u.username||u.password||u.search||u.hash||
 !/^\/api\/media-r2\/visual\/[A-Za-z0-9_-]{40,2048}$/.test(u.pathname))return null;
 return new URL(u.pathname.slice(4),binding.apiUpstream);}catch{return null;}
}
async function platformIdentity(options){
 try{
  const r=await options.fetchImpl(new URL('/empresa-configuracion/publica',options.binding.apiUpstream),
   {headers:{accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)return null;
  const v=await r.json(),data=v?.data;
  if(v?.success!==true||typeof data?.nombreComercial!=='string'||!data.nombreComercial.trim()||data.nombreComercial.length>200)return null;
  return {nombre:data.nombreComercial.trim(),logo:approvedLogo(data.logoUrl,options.binding)};
 }catch{return null;}
}
async function logoResponse(url,options){
 if(!url)return {status:404};
 try{
  const r=await options.fetchImpl(url,{headers:{accept:'image/webp'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(r.status===404)return {status:404};
  if(!r.ok||r.headers.get('content-type')?.split(';')[0]!=='image/webp')return {status:503};
  const n=Number(r.headers.get('content-length')||0);if(n>4*1024*1024)return {status:503};
  const chunks=[];let total=0;
  if(!r.body)return {status:503};
  for await(const part of r.body){const b=Buffer.from(part);total+=b.length;if(total>4*1024*1024)return {status:503};chunks.push(b);}
  if(!total)return {status:503};
  return {status:200,body:Buffer.concat(chunks,total)};
 }catch{return {status:503};}
}
module.exports={approvedLogo,platformIdentity,logoResponse};
