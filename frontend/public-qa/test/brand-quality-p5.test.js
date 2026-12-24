'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {dispatch}=require('../../server/public-edge');
const req={method:'GET',headers:{host:'solqarynqa.cloud'},path:'/servicio-publicacion-direccion',query:{ruta:'/empresaa'}};
for(const [errorCategorias,errorDestacados] of [[true,false],[false,true],[true,true],[false,false]])test('P5 partial '+errorCategorias+'/'+errorDestacados,async()=>{
 const portada={identidad:{nombreComercial:'Empresa A'},tema:{},categorias:errorCategorias?[]:[{id:1}],destacados:errorDestacados?[]:[{id:2}],errorCategorias,errorDestacados};
 let calls=0;
 const result=await dispatch(req,{fetchImpl:async(url,opts)=>{calls++;assert.equal(opts.cache,'no-store');assert.equal(new URL(url).origin,'https://solqaryn.onrender.com');assert.ok(opts.signal instanceof AbortSignal);return {ok:true,status:200,json:async()=>({data:{slug:'empresaa',modalidad:'slug',ambito:'a'.repeat(64),principal:'slug',portada}})};}});
 assert.equal(result.status,200);assert.equal(calls,1);assert.deepEqual(result.portada,portada);
});
test('P5 unpublished and temporary outage remain distinct',async()=>{
 for(const status of [404,503,429]){
  const result=await dispatch(req,{fetchImpl:async()=>({status,ok:false})});
  assert.deepEqual(result,{status:status===404?404:503});
 }
});

test('P5 rejects invalid section flag types',async()=>{
 const portada={identidad:{nombreComercial:'Empresa A'},tema:{},categorias:[],destacados:[],errorCategorias:'true'};
 const result=await dispatch(req,{fetchImpl:async()=>({ok:true,status:200,json:async()=>({data:{slug:'empresaa',modalidad:'slug',ambito:'a'.repeat(64),principal:'slug',portada}})})});
 assert.deepEqual(result,{status:503});
});
