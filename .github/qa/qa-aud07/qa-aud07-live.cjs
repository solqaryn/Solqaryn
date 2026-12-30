'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const ADMIN='https://solqarynqa-nu.vercel.app',API='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.AUD07_BACKEND_SHA,frontend=process.env.AUD07_FRONTEND_SHA;
const out=process.env.AUD07_EVIDENCE||'aud07-evidence';
const prefix='qa.aud07.20261230c.',mark='QA AUD07 TEMP 20261230C',secret=(()=>{try{return JSON.parse(process.env.QA_AUD07_EPHEMERAL||'{}')}catch{throw Error('SECRET_FORMAT')}})();
const f=secret.fixture||{},pw=secret.passwords||{};
const result={preflight:false,postflight:false,auth:0,negatives:0,receipts:0,discrepancy:false,cancel:false,replays:0,reader:false,visual:0,tenants:[]};
let step='PREPARE';const stage=x=>{step=x;console.log('AUD07_STEP '+x)};const must=(v,k)=>{if(!v)throw Error(k)};const positive=x=>Number.isInteger(x)&&x>0;
must(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA_ONLY');
must(backend==='cdbc5132ba5b43c5555e81c059b652c852916534'&&frontend==='7b6b02ebc8be71a0ca56dc01c492e2ba3404c4d8','EXACT_SHA');
for(const [k,t] of Object.entries({A:f.A,B:f.B})){
 must(t&&['empresa','usuario','producto','variante','proveedor'].every(x=>positive(t[x]))&&t.prefijo==='QA-AUD07-20261230C-'+k&&t.base===(k==='A'?'HNL':'GTQ'),'FIXTURE_'+k);
 for(const z of ['O','D'])must(['almacen','ubicacion','existencia'].every(x=>positive(t[z][x])),'POSITION_'+z);
 must(t.O.almacen!==t.D.almacen,'DISTINCT_POSITION');
}
must(f.A.empresa!==f.B.empresa&&f.A.variante!==f.B.variante&&positive(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'FIXTURE_ACCOUNTS');
mkdirSync(out,{recursive:true});const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const T='/api/transferencias-inventario',E='/api/existencias-variante',R='/api/reservas-inventario',O='/api/ordenes-compra',C='/api/recepciones-compra';
const pathGuard=/^\/api\/(?:transferencias-inventario|existencias-variante|reservas-inventario|ordenes-compra|recepciones-compra)(?:\/[1-9][0-9]*(?:\/(?:solicitar|aprobar|despachar|recibir|cancelar|activar|liberar|enviar-aprobacion|confirmar))?)?$/;
async function health(){
 const opt={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)};
 const r=await fetch(API+'/health/ready',opt);const j=await r.json();must(r.status===200&&j.status==='ready'&&j.database==='connected','READY');
 const a=await fetch(ADMIN+'/api/health',opt);must(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'EXACT_RUNTIME');
 must((await fetch(PUBLIC+'/inventario/transferencias',opt)).status===404,'PUBLIC_PRIVATE_DENIED');
}
async function data(resp){must([200,201].includes(resp.status()),'HTTP_'+resp.status());const x=await resp.json();must(x?.success===true&&Object.hasOwn(x,'data'),'API_ENVELOPE');return x.data;}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A,ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},serviceWorkers:'block'});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons'])&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();
   const h=rq.headers();for(const k of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[k];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 stage(k+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();const l=await data(await response);
 must(l.nombreUsuario===prefix+k&&!l.sesionPlataforma&&l.empresaEntradaId===t.empresa,'SESSION_SCOPE');
 await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 const list=p.waitForResponse(r=>new URL(r.url()).pathname===T&&r.request().method()==='GET',{timeout:60000});
 await p.goto('/inventario/transferencias',{waitUntil:'domcontentloaded'});const rr=await list;await data(rr);
 const headers={...Object.fromEntries(Object.entries(await rr.request().allHeaders()).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/inventario/transferencias'};
 must(Boolean(headers.authorization)||Boolean(headers.cookie),'SESSION_HEADERS');result.auth++;persist();return{k,t,p,ctx,headers,state:{}};
}
async function req(a,m,path,b,expected=[200,201]){
 const u=new URL(path,ADMIN);must(u.origin===ADMIN&&pathGuard.test(u.pathname)&&(m==='GET'||m==='POST'),'REQUEST_SCOPE');
 const headers={...a.headers};if(m==='POST'&&[O,C].includes(u.pathname))headers['idempotency-key']=randomUUID();
 const r=await a.ctx.request.fetch(u.href,{method:m,headers,data:b,timeout:60000,failOnStatusCode:false,maxRedirects:0,maxRetries:0});
 if(!expected.includes(r.status()))console.log('AUD07_HTTP_UNEXPECTED',m,u.pathname.replace(/\d+/g,':id'),r.status());
 must(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());if(expected.every(x=>x>=400))result.negatives++;return r;
}
const get=async(a,p)=>data(await req(a,'GET',p));
const post=async(a,p,b)=>data(await req(a,'POST',p,b));
const deny=(a,m,p,b,status=[400,403,404,409,422])=>req(a,m,p,b,status);
async function stock(a,o,res,d,tr){
 const [x,y]=await Promise.all([get(a,E+'/'+a.t.O.existencia),get(a,E+'/'+a.t.D.existencia)]);
 must(x.productoVarianteId===a.t.variante&&y.productoVarianteId===a.t.variante&&x.almacenId===a.t.O.almacen&&y.almacenId===a.t.D.almacen&&x.stockFisico===o&&x.stockReservado===res&&x.stockTransito===0&&y.stockFisico===d&&y.stockReservado===0&&y.stockTransito===tr,'PHYSICAL_BALANCE');
}
async function receive(a,qty){
 const t=a.t;await stock(a,0,0,0,0);
 const o=await post(a,O,{proveedorId:t.proveedor,moneda:t.base,observaciones:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,cantidadOrdenada:qty,precioUnitario:10,descuento:0,impuesto:0}]});
 must(positive(o.id)&&o.detalles.length===1,'ORDER');await post(a,O+'/'+o.id+'/enviar-aprobacion',{});await post(a,O+'/'+o.id+'/aprobar',{});
 const c=await post(a,C,{ordenCompraId:o.id,observaciones:mark,detalles:[{ordenCompraDetalleId:o.detalles[0].id,almacenId:t.O.almacen,ubicacionAlmacenId:t.O.ubicacion,cantidadRecibida:qty,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]});
 must(positive(c.id)&&c.ordenCompraId===o.id,'RECEIPT');
 const confirmed=await post(a,C+'/'+c.id+'/confirmar',{});must(confirmed.id===c.id&&confirmed.estado===2,'RECEIPT_CONFIRM');await stock(a,qty,0,0,0);
 result.receipts++;a.state.receipt=c.id;persist();
}
const mk=(a,q)=>({almacenOrigenId:a.t.O.almacen,almacenDestinoId:a.t.D.almacen,observaciones:mark,detalles:[{productoVarianteId:a.t.variante,ubicacionOrigenId:a.t.O.ubicacion,ubicacionDestinoId:a.t.D.ubicacion,cantidadSolicitada:q}]});
async function prepare(a,q,approved){
 const doc=await post(a,T,mk(a,q));must(positive(doc.id)&&doc.detalles.length===1,'TRANSFER_CREATE');const p=T+'/'+doc.id,d=doc.detalles[0].id;
 must((await post(a,p+'/solicitar',{})).estado==='Solicitada','REQUEST');must((await post(a,p+'/aprobar',{detalles:[{detalleId:d,cantidadAprobada:approved}]})).estado==='Aprobada','APPROVE');return {id:doc.id,p,d};
}
const dispatch=(tr,q)=>({detalles:[{detalleId:tr.d,cantidadDespachada:q}]});
const receiveBody=(tr,r,f,d,s)=>({detalles:[{detalleId:tr.d,cantidadRecibida:r,cantidadFaltante:f,cantidadDanada:d,cantidadSobrante:s}]});
async function visual(a,tr,label){
 await a.p.goto('/inventario/transferencias/'+tr.id,{waitUntil:'domcontentloaded'});
 const comp=a.p.locator('app-transferencia-detail');await comp.waitFor({state:'visible'});
 for(const w of [320,1280]){
  await a.p.setViewportSize({width:w,height:900});await a.p.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready});
  must(await a.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'PAGE_OVERFLOW');
  await comp.screenshot({path:out+'/'+label+'-'+w+'.png'});result.visual++;persist();
 }
}
(async()=>{let browser,A,B,L,res,a,b,ex;try{
 stage('HEALTH');await health();result.preflight=true;persist();browser=await chromium.launch({headless:true});
 A=await login(browser,'companyA');B=await login(browser,'companyB');L=await login(browser,'readerA');
 stage('RECEPCIONES_SINTETICAS');await receive(A,12);await receive(B,4);
 stage('RESERVA_A');res=await post(A,R,{detalles:[{productoVarianteId:A.t.variante,almacenId:A.t.O.almacen,ubicacionAlmacenId:A.t.O.ubicacion,cantidad:3}]});
 must(positive(res.id)&&(await post(A,R+'/'+res.id+'/activar',{})).estado==='Activa','RESERVATION');await stock(A,12,3,0,0);
 stage('A_DESPACHO');a=await prepare(A,6,5);must((await post(A,a.p+'/despachar',dispatch(a,5))).estado==='EnTransito','TRANSIT');await stock(A,7,3,0,5);
 await deny(B,'GET',a.p,undefined,[403,404]);await deny(B,'POST',a.p+'/recibir',receiveBody(a,2,1,2,2));await stock(B,4,0,0,0);
 await deny(L,'POST',a.p+'/recibir',receiveBody(a,2,1,2,2),[403]);must((await get(L,a.p)).estado==='EnTransito','READER');result.reader=true;await visual(L,a,'A-transito-lector');
 await deny(A,'POST',a.p+'/recibir',receiveBody(a,1,1,0,0));await stock(A,7,3,0,5);
 ex=await prepare(A,5,5);await deny(A,'POST',ex.p+'/despachar',dispatch(ex,5));await stock(A,7,3,0,5);await post(A,ex.p+'/cancelar',{motivo:mark+' exceso descartado'});
 stage('A_RECIBIR_DIFERENCIAS');const payload=receiveBody(a,2,1,2,2),received=await post(A,a.p+'/recibir',payload);
 const d=received.detalles[0];must(received.estado==='Recibida'&&d.cantidadRecibida===2&&d.cantidadFaltante===1&&d.cantidadDanada===2&&d.cantidadSobrante===2,'DISCREPANCY');
 await stock(A,7,3,2,0);must((await post(A,a.p+'/recibir',payload)).estado==='Recibida','REPLAY');result.replays++;await deny(A,'POST',a.p+'/cancelar',{motivo:mark});result.discrepancy=true;await visual(A,a,'A-recibida');
 stage('B_CANCELACION');b=await prepare(B,2,2);await deny(A,'GET',b.p,undefined,[403,404]);await deny(A,'POST',b.p+'/despachar',dispatch(b,2));must((await post(B,b.p+'/despachar',dispatch(b,2))).estado==='EnTransito','B_TRANSIT');await stock(B,2,0,0,2);
 const cb={motivo:mark+' retorno al origen'};const cs=await Promise.all([post(B,b.p+'/cancelar',cb),post(B,b.p+'/cancelar',cb)]);must(cs.every(x=>x.estado==='Cancelada'),'CONCURRENT_CANCEL');result.replays++;result.cancel=true;await stock(B,4,0,0,0);await stock(A,7,3,2,0);await visual(B,b,'B-cancelada');
 stage('LIBERAR_RESERVA');const released=await post(A,R+'/'+res.id+'/liberar',{motivo:mark+' cierre'});must(released.estado==='Liberada','RELEASED');await stock(A,7,0,2,0);await stock(B,4,0,0,0);
 result.tenants=[{empresa:A.t.empresa,transferencia:a.id,exceso:ex.id,reserva:res.id,recepcion:A.state.receipt},{empresa:B.t.empresa,transferencia:b.id,recepcion:B.state.receipt}];
 await health();result.postflight=true;persist();console.log('QA_AUD07_LIVE=PASS',JSON.stringify(result));
 }catch(e){console.error('AUD07_FAILURE',step,e?.message?.replace(/https?:\/\/\S+/g,'[url]').slice(0,250));persist();process.exitCode=1;
 // Only reverse exact fixture documents whose current state still permits cancellation.
 // Any failure is recorded; external timer revokes all actors and archives both synthetic tenants.
 for(const [actor,doc] of [[A,a],[A,ex],[B,b]]){
  if(!actor||!doc)continue;
  try{const fresh=await get(actor,doc.p);if(['Borrador','Solicitada','Aprobada','EnTransito'].includes(fresh.estado)){
    await post(actor,doc.p+'/cancelar',{motivo:mark+' cierre controlado tras fallo'});console.log('AUD07_FALLBACK_TRANSFER_CLOSED',doc.id);}
  }catch{console.log('AUD07_FALLBACK_TRANSFER_PENDING',doc.id);}
 }
 if(A&&res?.id){try{const fresh=await get(A,R+'/'+res.id);if(fresh.estado==='Activa'){await post(A,R+'/'+res.id+'/liberar',{motivo:mark+' cierre controlado tras fallo'});console.log('AUD07_FALLBACK_RESERVA_LIBERADA',res.id);}}
 catch{console.log('AUD07_FALLBACK_RESERVATION_PENDING',res.id);}}
 }finally{await browser?.close()}})();
