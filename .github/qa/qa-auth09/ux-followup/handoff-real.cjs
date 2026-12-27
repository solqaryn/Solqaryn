'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const {createHandler}=require('../../server/vps-gateway');
const root='solqarynqa.cloud',admin='admin.solqarynqa.cloud',custom='empresa-a.test',slug='empresaa',scope='a'.repeat(64);
const company=11,originAdmin='https://'+admin,code='b'.repeat(64);
const token='e30.'+Buffer.from(JSON.stringify({empresaEntrada:String(company),id:'3'})).toString('base64url')+'.fixture';
const brand={identidad:{nombreComercial:'Empresa QA',logoUrl:null,moneda:'HNL'},tema:{},categorias:[],destacados:[]};
const entry={slug,nombreComercial:'Empresa QA',principal:'slug',ambito:scope,portada:brand};
const phases={issued:false,prepared:false,exchanged:false,tenant:false,origin:null};
let expectedOrigin='';
const respond=(res,status,data)=>{res.statusCode=status;if(data!==undefined){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({success:status<400,data}));}else res.end();};
const read=async req=>{let chunks=[];for await(const x of req)chunks.push(x);const b=Buffer.concat(chunks);return b.length?JSON.parse(b.toString()):{};};
const backend=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://fixture.invalid'),p=u.pathname;
  if(p==='/tiendas-publicadas/direccion'||p==='/tiendas-publicadas/resolver')return respond(res,200,{...entry,modalidad:u.searchParams.get('modalidad')});
  if(p==='/tiendas-publicadas/entrada-privada')return respond(res,204);
  if(p==='/tienda/bootstrap')return respond(res,200,brand);
  if(p==='/tienda/cuenta/acceso'||p==='/auth/entrada-privada/iniciar'){
   const b=await read(req);assert.equal(b.correo??b.usuario,'qa-handoff-sintetico');assert.equal(b.clave,'fixture-only-123!');
   phases.issued=true;return respond(res,200,{tipo:'personal',codigo:code});
  }
  if(p==='/auth/entrada-publica/preparar'){
   const b=await read(req);if(!phases.issued||b.codigo!==code||b.origen!==expectedOrigin||phases.exchanged)return respond(res,401);
   phases.prepared=true;phases.origin=b.origen;return respond(res,204);
  }
  if(p==='/auth/entrada-publica/canjear'){
   const b=await read(req);if(!phases.prepared||phases.exchanged||b.codigo!==code||b.origen!==expectedOrigin)return respond(res,401);
   phases.exchanged=true;return respond(res,200,{token,nombreUsuario:'qa-handoff-sintetico',nombreCompleto:'QA Sintético',rol:'Operador',empresaEntradaId:company,expiraEn:new Date(Date.now()+3600000).toISOString()});
  }
  if(p==='/tenant-context/'+company){assert.equal(req.headers.authorization,'Bearer '+token);phases.tenant=true;return respond(res,200,{empresaId:company,usuarioId:3,rolId:4,rolNombre:'Operador',esAdministrador:false});}
  if(p.startsWith('/tenant-context/'))return respond(res,403);
  if(p==='/permisos/mis-permisos/empresa/'+company)return respond(res,200,{permisos:['Dashboard:Ver'],esAdministrador:false});
  if(p==='/empresa-configuracion/publica'||p.startsWith('/empresa-configuracion'))return respond(res,200,{id:company,nombreComercial:'Empresa QA',nombreVisibleSistema:'Empresa QA'});
  if(p==='/tienda/cuenta')return respond(res,401);
  return respond(res,200,[]);
 }catch{respond(res,500);}
});
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const gatewayRequest=(server,u,method,headers,body)=>new Promise((resolve,reject)=>{
 const h={...headers,host:u.host};delete h['accept-encoding'];delete h.connection;delete h['content-length'];if(body)h['content-length']=String(body.length);
 const q=http.request({hostname:'127.0.0.1',port:server.address().port,path:u.pathname+u.search,method,headers:h},r=>{const parts=[];r.on('data',x=>parts.push(x));r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body:Buffer.concat(parts)}));});q.on('error',reject);q.end(body);
});
(async()=>{
 await listen(backend);
 const binding={environment:'QA',provider:'hostinger-vps',publicOrigin:'https://'+root,adminOrigin:originAdmin,apiUpstream:'http://127.0.0.1:'+backend.address().port,seoIndexingEnabled:false};
 const allowedHosts=[root,admin,slug+'.'+root,custom];
 const gateway=http.createServer(createHandler({binding,proxyIp:'127.0.0.1',policyFile:'fixture',adminRoot:path.resolve(__dirname,'../../dist/solqaryn-frontend/browser'),publicRoot:path.resolve(__dirname,'../../dist/solqaryn-public-qa/browser'),allowed:async()=>[slug+'.'+root,custom]}));
 await listen(gateway);let browser;
 try{
  // Negative requests must never get an exception for a null or foreign Origin.
  let denied=await gatewayRequest(gateway,new URL(originAdmin+'/entrada-empresa'),'POST',{'origin':'null','content-type':'application/x-www-form-urlencoded'},Buffer.from('codigo='+code));assert.equal(denied.status,403);
  denied=await gatewayRequest(gateway,new URL(originAdmin+'/entrada-empresa'),'POST',{'origin':'https://intruso.test','content-type':'application/x-www-form-urlencoded'},Buffer.from('codigo='+code));assert.equal(denied.status,401);
  browser=await chromium.launch({headless:true});
  for(const [label,origin,base] of [['slug','https://'+root,'/'+slug],['subdominio','https://'+slug+'.'+root,''],['dominio','https://'+custom,'']]){
   for(const privateEntry of [false,true]){
    Object.assign(phases,{issued:false,prepared:false,exchanged:false,tenant:false,origin:null});expectedOrigin=origin;
    const context=await browser.newContext(),page=await context.newPage();
    await page.route('**/*',async route=>{
      const request=route.request(),u=new URL(request.url());
      if(!allowedHosts.includes(u.host)||u.protocol!=='https:')return route.abort();
      const r=await gatewayRequest(gateway,u,request.method(),await request.allHeaders(),request.postDataBuffer());
      const headers={...r.headers};delete headers['content-length'];delete headers['transfer-encoding'];delete headers.connection;delete headers['keep-alive'];delete headers.date;
      await route.fulfill({status:r.status,headers,body:r.body});
    });
    let postOrigin=null,postStatus=null;page.on('request',async req=>{if(req.url()===originAdmin+'/entrada-empresa'&&req.isNavigationRequest()&&req.method()==='POST')postOrigin=(await req.allHeaders()).origin;});page.on('response',resp=>{if(resp.url()===originAdmin+'/entrada-empresa'&&resp.request().isNavigationRequest())postStatus=resp.status();});
    const doc=await page.goto(origin+base+(privateEntry?'/acceso':'/cuenta'));
    assert.equal(doc.status(),200);assert.equal((await doc.allHeaders())['referrer-policy'],'strict-origin');
    if(privateEntry){await page.locator('#login-form').getByLabel('Usuario',{exact:true}).fill('qa-handoff-sintetico');await page.locator('#login-form').getByLabel('Contraseña',{exact:true}).fill('fixture-only-123!');await page.locator('#login-form').getByRole('button',{name:'Ingresar',exact:true}).click();}
    else{await page.getByLabel('Correo o usuario').fill('qa-handoff-sintetico');await page.getByLabel('Contraseña',{exact:true}).fill('fixture-only-123!');await page.locator('form.auth-form').getByRole('button',{name:'Iniciar sesión',exact:true}).click();}
    await page.waitForURL(originAdmin+'/dashboard',{timeout:25000});
    assert.equal(postOrigin,origin);assert.equal(postStatus,200);assert.ok(phases.issued&&phases.prepared&&phases.exchanged&&phases.tenant);assert.equal(phases.origin,origin);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('solqaryn_entrada_empresa_pendiente')),null);
    assert.ok(!page.url().includes(code)&&!page.url().includes(token));
    console.log('QA_REAL_BROWSER_HANDOFF',label,privateEntry?'privado':'publico','PASS');
    await context.close();
   }
  }
 }finally{await browser?.close();await new Promise(resolve=>gateway.close(resolve));await new Promise(resolve=>backend.close(resolve));}
})().catch(e=>{console.error(e.message);process.exitCode=1});
