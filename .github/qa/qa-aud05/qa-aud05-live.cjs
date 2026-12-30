'use strict';
const {chromium}=require('playwright');
const {writeFileSync,readFileSync,mkdirSync}=require('node:fs');
const {createHash,randomUUID}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const assert=require('node:assert/strict');
const ADMIN='https://solqarynqa-nu.vercel.app',API='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.AUD05_BACKEND_SHA,frontend=process.env.AUD05_FRONTEND_SHA;
const out=process.env.AUD05_EVIDENCE||'aud05-evidence';
const prefix='qa.aud05.20261229v.',mark='QA AUD05 TEMP 20261229V',secret=(()=>{try{return JSON.parse(process.env.QA_AUD05_EPHEMERAL||'{}')}catch{throw Error('SECRET_FORMAT')}})();
const f=secret.fixture||{},pw=secret.passwords||{};
const result={preflight:false,postflight:false,auth:0,drafts:0,uploads:0,uploadReplay:0,downloads:0,privateDelivery:0,negatives:0,parentDeleteDenied:0,retired:0,retirementRepeat:0,stockUnchanged:false,readerReadOnly:false,readerOwnedDraft:false,visual:0,docs:[],purchases:[]};
let step='PREPARE';const stage=x=>{step=x;console.log('AUD05_STEP '+x)};const must=(v,k)=>{if(!v)throw Error(k)};const positive=x=>Number.isInteger(x)&&x>0;
must(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA_ONLY');
must(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'EXACT_SHA');
for(const [k,t] of Object.entries({A:f.A,B:f.B})){
 must(t&&['empresa','usuario','producto','variante','proveedor','almacen','ubicacion','pago'].every(x=>positive(t[x])),'FIXTURE_'+k);
 must(typeof t.proveedorNombre==='string'&&t.proveedorNombre.startsWith(mark)&&typeof t.pagoCodigo==='string'&&t.pagoCodigo.startsWith('AUD05')&&typeof t.pagoNombre==='string','FIXTURE_LABELS');
}
must(f.A.empresa!==f.B.empresa&&positive(f.A.reader)&&positive(f.A.readerCompra)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'FIXTURE_ACCOUNTS');
mkdirSync(out,{recursive:true});
const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const buy=/^\/api\/compras(?:\/calcular|\/\d+(?:\/documentos(?:\/\d+(?:\/descargar)?)?)?)?$/;
const allowedRead=p=>buy.test(p)||p==='/api/inventario/movimientos';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function health(){
 const opt={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)};
 const r=await fetch(API+'/health/ready',opt);const j=await r.json();must(r.status===200&&j.status==='ready'&&j.database==='connected','READY');
 const a=await fetch(ADMIN+'/api/health',opt);must(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'EXACT_RUNTIME');
 // Explicitly use the already authorized technical QA alias, not the unavailable canonical root.
 must((await fetch(PUBLIC+'/compras',opt)).status===404,'PUBLIC_PRIVATE_DENIED');
}
async function data(resp){
 must([200,201].includes(resp.status()),'HTTP_'+resp.status());
 const x=await resp.json();must(x.success===true,'API_CONTRACT');return x.data;
}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A,ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'}), state={compra:null};
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons'])&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();
   const h=rq.headers();for(const k of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[k];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  if(k!=='readerA'&&positive(state.compra)&&m==='POST'&&u.pathname==='/api/compras/'+state.compra+'/documentos')return rt.continue();
  if(k!=='readerA'&&positive(state.compra)&&m==='DELETE'&&new RegExp('^/api/compras/'+state.compra+'/documentos/[1-9][0-9]*$').test(u.pathname))return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 stage(k+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();
 const login=await data(await response);must(login.nombreUsuario===prefix+k&&!login.sesionPlataforma&&login.empresaEntradaId===t.empresa,'SESSION_SCOPE');
 await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 const list=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/compras'&&r.request().method()==='GET',{timeout:60000});
 await p.goto('/compras',{waitUntil:'domcontentloaded'});const rr=await list;await data(rr);
 const headers={...Object.fromEntries(Object.entries(await rr.request().allHeaders()).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/compras'};
 must(Boolean(headers.authorization)||Boolean(headers.cookie),'SESSION_HEADERS');result.auth++;persist();return{k,t,p,ctx,headers,state};
}
async function req(a,method,path,opt={}){
 const u=new URL(path,ADMIN);must(u.origin===ADMIN&&(method==='GET'?allowedRead(u.pathname):['POST','PUT','DELETE'].includes(method)&&buy.test(u.pathname)),'REQUEST_SCOPE');
 const headers={...a.headers};
 if(method==='POST'&&u.pathname==='/api/compras')headers['idempotency-key']=randomUUID();
 const expected=opt.expected||[200,201];
 const init={method,headers,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(opt.file){delete headers['content-type'];init.multipart={archivo:{name:opt.file.name,mimeType:opt.file.mime,buffer:opt.file.bytes}};if(opt.operation)init.multipart.operacionCarga=opt.operation;}else if(opt.body!==undefined)init.data=opt.body;
 const r=await a.ctx.request.fetch(u.href,init);
 if(!expected.includes(r.status()))console.log('AUD05_HTTP_UNEXPECTED',method,u.pathname.replace(/\d+/g,':id'),r.status());
 must(expected.includes(r.status()),'HTTP_'+method+'_'+r.status());
 if(expected.some(x=>x>=400)){result.negatives++;return r;}
 return r;
}
const get=async(a,path)=>data(await req(a,'GET',path));
const post=async(a,path,body)=>data(await req(a,'POST',path,{body}));
const deny=async(a,m,p,opts={})=>req(a,m,p,{...opts,expected:opts.expected??[400,403,404,409,422]});
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),h=Buffer.alloc(4),f=Buffer.alloc(4);h.writeUInt32BE(data.length);f.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,f]);}
function png(){const i=Buffer.alloc(13);i.writeUInt32BE(16);i.writeUInt32BE(16,4);i[8]=8;i[9]=2;const raw=Buffer.alloc(16*(1+16*3));for(let y=0;y<16;y++)for(let x=0;x<16;x++){const p=y*49+1+x*3;raw[p]=60;raw[p+1]=120;raw[p+2]=175;}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',i),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
function pdf(){const rows=['%PDF-1.4\n'];const offsets=[0],stream='BT /F1 12 Tf 30 100 Td (AUD05 QA synthetic document) Tj ET\n';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];for(let i=0;i<objects.length;i++){offsets.push(rows.join('').length);rows.push((i+1)+' 0 obj\n'+objects[i]+'\nendobj\n');}const at=rows.join('').length;rows.push('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+at+'\n%%EOF\n');return Buffer.from(rows.join(''));}
const fileA={name:'AUD05-QA-A.pdf',mime:'application/pdf',bytes:pdf()},fileB={name:'AUD05-QA-B.png',mime:'image/png',bytes:png()};
const docPath=p=>'/api/compras/'+p+'/documentos';
const getDocs=(a,p)=>get(a,docPath(p));
const keyFields=['url','publicId','resourceType','locator','secret','credential','sha256'];
function verifyDoc(d,p,file){
 must(positive(d.id)&&d.compraId===p&&d.nombreOriginal===file.name&&d.contentType===file.mime&&d.sizeBytes===file.bytes.length,'DOC_METADATA');
 must(!keyFields.some(k=>Object.keys(d).some(x=>x.toLowerCase()===k.toLowerCase())),'PRIVATE_LOCATOR_LEAK');
 must(d.cargaPendiente===false&&d.retiroPendiente===false&&d.operacionCarga==null,'CONFIRMED_STATE');
}
async function compra(a){
 const t=a.t,l={productoId:t.producto,productoVarianteId:t.variante,almacenId:t.almacen,ubicacionAlmacenId:t.ubicacion,cantidad:2};
 const calc=await post(a,'/api/compras/calcular',{proveedorId:t.proveedor,detalles:[{...l,precioUnitario:10.13}]});
 const payload={proveedorId:t.proveedor,proveedorNombre:t.proveedorNombre,metodoPago:t.pagoCodigo,estadoPago:'Pendiente',documentoReferencia:mark+' '+a.k,notas:mark,detalles:[{...l,costoUnitario:10.13}]};
 const d=await post(a,'/api/compras',payload);
 must(positive(d.id),'PURCHASE_ID');a.state.compra=d.id;result.purchases.push({actor:a.k,id:d.id,empresa:t.empresa});persist();
 const q=await get(a,'/api/compras/'+d.id);
 must(q.estado==='Borrador'&&q.estadoPago==='Pendiente'&&q.proveedorId===t.proveedor&&q.metodoPago===t.pagoNombre,'PURCHASE_DRAFT');
 must(q.detalles?.length===1&&q.detalles[0].productoVarianteId===t.variante&&q.detalles[0].almacenId===t.almacen&&q.detalles[0].ubicacionAlmacenId===t.ubicacion&&q.detalles[0].cantidad===2&&q.detalles[0].costoUnitario===10.13,'PURCHASE_DETAIL');
 must(q.total===calc.total&&q.subtotal===calc.subtotal&&q.descuento===calc.totalDescuento&&q.impuesto===calc.totalImpuesto&&q.detalles[0].subtotal===20.26,'PURCHASE_TOTAL');
 must((await getDocs(a,d.id)).length===0,'DOCS_START_EMPTY');
 Object.assign(result.purchases.find(x=>x.actor===a.k),{commercial:{subtotal:q.subtotal,descuento:q.descuento,impuesto:q.impuesto,total:q.total},variant:t.variante,warehouse:t.almacen,location:t.ubicacion,paymentMethod:t.pago});
 result.drafts++;persist();
 return q;
}
async function uploadAPI(a,p,file){
 const operation=randomUUID().replace(/-/g,'');
 const d=await data(await req(a,'POST',docPath(p),{file,operation}));verifyDoc(d,p,file);
 const replay=await data(await req(a,'POST',docPath(p),{file,operation}));verifyDoc(replay,p,file);
 must(replay.id===d.id&&(await getDocs(a,p)).length===1,'UPLOAD_IDEMPOTENT');
 result.uploadReplay++;result.uploads++;result.docs.push({actor:a.k,compra:p,id:d.id,sha:hash(file.bytes),size:file.bytes.length,mime:file.mime});persist();return d;
}
async function openDetail(a,p){stage(a.k+'_DETAIL');await a.p.goto('/compras/'+p,{waitUntil:'domcontentloaded'});await a.p.getByRole('heading',{name:'Comprobantes del proveedor',exact:true}).waitFor();}
async function uploadUI(a,p,file){
 await openDetail(a,p);await a.p.getByText('Esta compra todavía no tiene comprobantes adjuntos.',{exact:true}).waitFor();
 const resp=a.p.waitForResponse(r=>new URL(r.url()).pathname===docPath(p)&&r.request().method()==='POST');
 await a.p.locator('section.documentos-compra input[type=file]').setInputFiles({name:file.name,mimeType:file.mime,buffer:file.bytes});
 await a.p.getByRole('button',{name:'Adjuntar',exact:true}).click();
 const d=await data(await resp);verifyDoc(d,p,file);await a.p.getByText(file.name,{exact:true}).waitFor();
 result.uploads++;result.docs.push({actor:a.k,compra:p,id:d.id,sha:hash(file.bytes),size:file.bytes.length,mime:file.mime});persist();return d;
}
async function downloadAPI(a,p,d,file){
 const r=await req(a,'GET',docPath(p)+'/'+d.id+'/descargar');
 must((r.headers()['content-type']||'').split(';')[0].toLowerCase()===file.mime,'DOWNLOAD_MIME');
 const headers=r.headers(),disposition=headers['content-disposition']||'';
 must(/^attachment(?:;|$)/i.test(disposition)&&disposition.includes(file.name),'DOWNLOAD_ATTACHMENT');
 const directives=(headers['cache-control']||'').toLowerCase().split(',').map(x=>x.trim());
 must(directives.includes('private')&&directives.includes('no-store')&&!directives.includes('public')&&!directives.some(d=>/^(?:s-maxage|max-age)=[1-9][0-9]*$/.test(d)),'DOWNLOAD_PRIVATE_CACHE');
 must(!headers.age||headers.age==='0','DOWNLOAD_CACHE_AGE');
 must(!/^(?:hit|stale)$/i.test(headers['x-vercel-cache']||''),'DOWNLOAD_CACHE_HIT');
 must(headers['x-content-type-options']==='nosniff','DOWNLOAD_NOSNIFF');
 must(hash(await r.body())===hash(file.bytes),'DOWNLOAD_SHA');
 result.downloads++;result.privateDelivery++;persist();
}
async function downloadUI(a,d,file){
 const download=a.p.waitForEvent('download',{timeout:60000});
 await a.p.getByRole('button',{name:'Descargar '+d.nombreOriginal,exact:true}).click();
 const dh=await download;const path=await dh.path();must(path&&hash(readFileSync(path))===hash(file.bytes),'UI_DOWNLOAD_SHA');result.downloads++;persist();
}
async function screenshot(a,p,w,label){
 await a.p.setViewportSize({width:w,height:900});await a.p.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready});
 const scope=a.p.locator('section.documentos-compra');await scope.screenshot({path:out+'/'+label+'-'+w+'.png'});result.visual++;persist();
}
async function retire(a,p,d,ui=false){
 if(ui){const resp=a.p.waitForResponse(r=>new URL(r.url()).pathname===docPath(p)+'/'+d.id&&r.request().method()==='DELETE');await a.p.getByRole('button',{name:'Retirar '+d.nombreOriginal,exact:true}).click();await a.p.getByRole('button',{name:'Retirar',exact:true}).click();await data(await resp);await a.p.getByText('Esta compra todavía no tiene comprobantes adjuntos.',{exact:true}).waitFor();}
 else await data(await req(a,'DELETE',docPath(p)+'/'+d.id));
 must((await getDocs(a,p)).length===0,'DOC_LOGICAL_RETIREMENT');
 await deny(a,'GET',docPath(p)+'/'+d.id+'/descargar',{expected:[404]});
 await data(await req(a,'DELETE',docPath(p)+'/'+d.id));result.retirementRepeat++;result.retired++;persist();
}
async function movements(a){const r=await get(a,'/api/inventario/movimientos?productoId='+a.t.producto);const v=Array.isArray(r)?r:r?.items;must(Array.isArray(v)&&v.length===0,'STOCK_MOVEMENTS_UNEXPECTED');}
(async()=>{let browser;
try{
 stage('HEALTH');await health();result.preflight=true;persist();
 browser=await chromium.launch({headless:true});
 const A=await login(browser,'companyA'),B=await login(browser,'companyB'),R=await login(browser,'readerA');
 stage('BASELINE_STOCK');await movements(A);await movements(B);
 stage('DRAFTS');const a=await compra(A),b=await compra(B);must(a.id!==f.A.readerCompra&&b.id!==f.A.readerCompra,'READER_FIXTURE_DISTINCT');
 stage('DOCS_A_B');const da=await uploadUI(A,a.id,fileA),db=await uploadAPI(B,b.id,fileB);
 await openDetail(B,b.id);await B.p.getByText(fileB.name,{exact:true}).waitFor();
 must((await getDocs(A,a.id)).length===1&&(await getDocs(B,b.id)).length===1,'DOC_ISOLATED_LIST');
 await downloadAPI(A,a.id,da,fileA);await downloadAPI(B,b.id,db,fileB);await downloadUI(A,da,fileA);
 stage('NEGATIVES');
 for(const [actor,other,doc,file] of [[A,b,db,fileA],[B,a,da,fileB]]){
  await deny(actor,'GET',docPath(other.id));await deny(actor,'GET',docPath(other.id)+'/'+doc.id+'/descargar');
  await deny(actor,'POST',docPath(other.id),{file});await deny(actor,'DELETE',docPath(other.id)+'/'+doc.id);
 }
 await deny(A,'GET',docPath(a.id)+'/'+db.id+'/descargar');await deny(A,'DELETE',docPath(a.id)+'/'+db.id);
 await deny(A,'POST',docPath(a.id),{file:{name:'AUD05-invalid.pdf',mime:'application/pdf',bytes:Buffer.from('not pdf')},expected:[400,422]});
 const anon=await fetch(ADMIN+docPath(a.id),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});must([401,403].includes(anon.status),'ANON_DOC_DENIED');result.negatives++;
 // Reader owns a separately preseeded synthetic draft, with no file or payment.
 // No administrator role, grants elevation, fake attachment or cross-owner read.
 const readerDraft=await get(R,'/api/compras/'+f.A.readerCompra);
 must(readerDraft.id===f.A.readerCompra&&readerDraft.estado==='Borrador'&&readerDraft.estadoPago==='Pendiente','READER_OWN_DRAFT');
 await openDetail(R,f.A.readerCompra);
 await R.p.getByText('Esta compra todavía no tiene comprobantes adjuntos.',{exact:true}).waitFor();
 must((await getDocs(R,f.A.readerCompra)).length===0,'READER_OWN_LIST');result.readerOwnedDraft=true;
 must(await R.p.getByRole('button',{name:'Adjuntar comprobante'}).count()===0,'READER_UPLOAD_UI');
 must(await R.p.getByRole('button',{name:'Descargar '+fileA.name,exact:true}).count()===0&&await R.p.getByRole('button',{name:'Retirar '+fileA.name,exact:true}).count()===0,'READER_ACTIONS');
 await deny(R,'GET',docPath(a.id),{expected:[400,403,404]});await deny(A,'GET',docPath(f.A.readerCompra),{expected:[400,403,404]});
 await deny(R,'GET',docPath(f.A.readerCompra)+'/'+da.id+'/descargar',{expected:[403]});
 await deny(R,'POST',docPath(f.A.readerCompra),{file:fileA,expected:[403]});
 await deny(R,'DELETE',docPath(f.A.readerCompra)+'/'+da.id,{expected:[403]});result.readerReadOnly=true;persist();
 // Neither editor can logically remove its draft until the confirmed private file is retired.
 await deny(A,'DELETE','/api/compras/'+a.id,{expected:[400,409,422]});result.parentDeleteDenied++;
 await deny(B,'DELETE','/api/compras/'+b.id,{expected:[400,409,422]});result.parentDeleteDenied++;
 stage('CAPTURE');for(const w of [390,1280]){await screenshot(A,a.id,w,'A-editor');await screenshot(B,b.id,w,'B-editor');await screenshot(R,f.A.readerCompra,w,'A-reader-own-empty');}
 stage('RETIRE');await retire(A,a.id,da,true);await retire(B,b.id,db,false);
 await movements(A);await movements(B);
 for(const [actor,purchase] of [[A,a],[B,b]]){const current=await get(actor,'/api/compras/'+purchase.id);must(current.estado==='Borrador'&&current.estadoPago==='Pendiente'&&current.total===purchase.total,'STOCK_DOCUMENT_INTACT');}
 result.stockUnchanged=true;
 stage('CLEAN_DRAFTS');await data(await req(A,'DELETE','/api/compras/'+a.id));await data(await req(B,'DELETE','/api/compras/'+b.id));
 await deny(A,'GET','/api/compras/'+a.id);await deny(B,'GET','/api/compras/'+b.id);
 await movements(A);await movements(B);await health();result.postflight=true;
 stage('PASS');
}finally{persist();if(browser)await browser.close()}})().catch(e=>{console.error('AUD05_LIVE_FAIL',step,/^[A-Z0-9_]+$/.test(String(e?.message||''))?e.message:e?.name||'Error');process.exitCode=1;});
