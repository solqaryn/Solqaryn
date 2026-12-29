'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY05_BACKEND_SHA,frontend=process.env.PHY05_FRONTEND_SHA,out=process.env.PHY05_EVIDENCE||'phy05-evidence';
const mark='QA PHY05 TEMP 20261229R',prefix='qa.phy05.20261229r.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY05_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const result={backend,frontend,preflight:false,postflight:false,auth:0,purchases:0,assets:0,negative:0,visual:0,documents:0,galleries:0,stockUnchanged:false};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY05_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.empresa)&&pos(t.usuario)&&pos(t.producto)&&pos(t.variante)&&pos(t.proveedor)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY05-20261229R-'+k+'1'&&pos(t['2']?.almacen),'FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);

const assets=/^\/api\/empresas\/\d+\/activos-fijos(?:\/(?:tipos(?:\/\d+(?:\/(?:activar|desactivar))?)?|opciones|referencias\/(?:sucursales|almacenes|ubicaciones|custodios|compras)|\d+(?:\/(?:activar|desactivar))?))?$/;
const files=/^\/api\/activos-fijos\/\d+\/(?:galeria|documentos)\/empresas\/\d+(?:\/(?:imagenes\/[a-f0-9]{32}|[a-f0-9]{32}\/(?:archivo|retirar)))?$/;
const purchase=/^\/api\/(?:compras(?:\/\d+(?:\/confirmar)?)?|metodos-pago|inventario\/movimientos)$/;
const assetIds=new Set(),typeIds=new Set(),purchaseIds=new Set(),docIds=new Set(),galleryIds=new Set(),tenantIds=new Set([f.A.empresa,f.B.empresa]);
function allowed(path){
 const q=path.split('/').filter(Boolean);
 if(q[1]==='empresas'){if(!tenantIds.has(+q[2]))return false;return !q[4]||q[4]==='opciones'||q[4]==='referencias'||(q[4]==='tipos'?(!q[5]||typeIds.has(+q[5])):assetIds.has(+q[4]));}
 if(q[1]==='activos-fijos'){if(!assetIds.has(+q[2])||!tenantIds.has(+q[5]))return false;return !q[6]||(q[6]==='imagenes'?galleryIds.has(q[7]):docIds.has(q[6]));}
 if(q[1]==='compras')return !q[2]||purchaseIds.has(+q[2]);
 return path==='/api/metodos-pago'||path==='/api/inventario/movimientos';
}
const stage=e=>{const s=String(e?.message||'');return /^[A-Z0-9_]+$/.test(s)?s:/Timeout/i.test(s)?'TIMEOUT':'ASSERTION_FAILED'};
async function health(){const o={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)};const r=await fetch(RENDER+'/health/ready',o);const j=await r.json();need(r.status===200&&j.status==='ready'&&j.database==='connected','READY');const a=await fetch(ADMIN+'/api/health',o);need(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_RUNTIME');need((await fetch(PUBLIC+'/activos-fijos',o)).status===404,'PUBLIC_ROUTE');}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A;const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&u.searchParams.getAll('family').length===2&&u.searchParams.getAll('family').includes('Material Icons')&&u.searchParams.getAll('family').includes('Inter:wght@400;500;600;700')&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();const h=rq.headers();for(const key of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[key];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);step(k+'_LOGIN_PAGE');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 step(k+'_AUTH_REQUEST');const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();const login=await data(await pr);need(login.nombreUsuario===prefix+k&&!login.sesionPlataforma&&login.empresaEntradaId===t.empresa,'LOGIN_SCOPE');
 step(k+'_LOGIN_SCOPE_CONFIRMED');await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 step(k+'_OPEN_ASSETS');const response=p.waitForResponse(r=>new URL(r.url()).pathname===`/api/empresas/${t.empresa}/activos-fijos`,{timeout:60000});
 await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});
 const res=await response;await data(res);step(k+'_ASSETS_AUTHORIZED');const h=await res.request().allHeaders();
 const headers={...Object.fromEntries(Object.entries(h).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/activos-fijos'};
 need(Boolean(headers.authorization)||Boolean(headers.cookie),'AUTH_HEADERS');
 result.auth++;step(k+'_AUTH');return {k,t,ctx,p,headers};
}

async function data(r){need([200,201].includes(r.status()),'HTTP_'+r.status());const j=await r.json();need(j.success===true,'API_CONTRACT');return j.data}
async function req(a,m,path,body,expected=[200,201]){
 const u=new URL(path,ADMIN);need(u.origin===ADMIN&&(assets.test(u.pathname)||files.test(u.pathname)||purchase.test(u.pathname))&&['GET','POST','PUT'].includes(m)&&allowed(u.pathname),'REQUEST_SCOPE');
 const h={...a.headers};if(m==='POST'&&u.pathname==='/api/compras')h['idempotency-key']=randomUUID();
 const opts={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(body instanceof FormData){delete h['content-type'];opts.multipart=body;}else if(body!==undefined){opts.data=body;}
 const r=await a.ctx.request.fetch(u.href,opts);
 if(!expected.includes(r.status()))console.log('QA_PHY05_HTTP_REJECT '+m+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status());
 need(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());if(expected.some(x=>x>=400)){result.negative++;return r.status();}return r;
}
const get=async(a,p)=>data(await req(a,'GET',p));
const post=async(a,p,b)=>data(await req(a,'POST',p,b));
const put=async(a,p,b)=>data(await req(a,'PUT',p,b));
const deny=async(a,m,p,b)=>req(a,m,p,b,[400,401,403,404,409,422]);
const hash=b=>createHash('sha256').update(b).digest('hex');
const base=t=>'/api/empresas/'+t.empresa+'/activos-fijos';
const fp=(t,a,kind)=>'/api/activos-fijos/'+a.id+'/'+kind+'/empresas/'+t.empresa;
async function acquire(a){
 const t=a.t;const code='PHY05_EFECTIVO_'+t.empresa;
 const metodo=await post(a,'/api/metodos-pago',{codigo:code,nombre:'Efectivo sintético QA PHY05',tipo:'Efectivo',activo:true,orden:0,requiereReferencia:false,requiereBanco:false,permiteCambio:true});need(metodo.codigo===code,'LOCAL_METHOD');
 const c=await post(a,'/api/compras',{proveedorId:t.proveedor,proveedorNombre:mark+' PROVEEDOR '+(a.k==='companyA'?'A':'B'),documentoReferencia:'QA-PHY05-'+t.empresa,metodoPago:code,estadoPago:'Pendiente',descuento:0,impuesto:0,notas:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,cantidad:1,costoUnitario:200}]});need(pos(c.id),'PURCHASE_DRAFT');purchaseIds.add(c.id);
 const cn=await post(a,'/api/compras/'+c.id+'/confirmar',{});need(cn.id===c.id&&cn.estado==='Confirmada'&&cn.estadoPago==='Pendiente','PURCHASE_CONFIRMED');result.purchases++;return cn;
}
async function snapshot(a){const m=await get(a,'/api/inventario/movimientos');need(Array.isArray(m)&&m.length===1,'ONE_STOCK_MOVEMENT');return JSON.stringify(m.map(x=>({id:x.id,cantidad:x.cantidad,stockAnterior:x.stockAnterior,stockNuevo:x.stockNuevo})));}
async function create(a,b,ca,cb){
 const p=base(a.t),pb=base(b.t);const category={codigo:'VEH',nombre:'Flota propia '+a.k,clase:1,exigeSerie:true,exigePlaca:true,version:0};const tipo=await post(a,p+'/tipos',category),tipob=await post(b,pb+'/tipos',{...category,nombre:'Flota propia '+b.k});need(pos(tipo.id)&&pos(tipob.id),'TYPE_IDS');typeIds.add(tipo.id);typeIds.add(tipob.id);
 const D=(t,tipo,compra,k)=>({tipoId:tipo.id,codigo:'AF-01',nombre:'QA Vehículo '+k,serie:'PHY05-SERIE-COMUN',placa:'PHY05-PLACA-COMUN',fechaAdquisicion:new Date(Date.now()-86400000).toISOString().slice(0,10),valorAdquisicion:200,condicion:2,sucursalId:t['1'].sucursal,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,custodioUsuarioId:t.usuario,garantiaHasta:null,compraId:compra.id,referenciaOrigen:null,descripcion:mark,version:0});
 const da=D(a.t,tipo,ca,'A'),db=D(b.t,tipob,cb,'B');const ra=await post(a,p,da),rb=await post(b,pb,db);need(ra.empresaId===a.t.empresa&&rb.empresaId===b.t.empresa&&ra.moneda==='HNL'&&rb.moneda==='USD'&&ra.compraId===ca.id&&rb.compraId===cb.id,'ASSET_TENANT_ORIGIN');assetIds.add(ra.id);assetIds.add(rb.id);result.assets=2;
 await deny(a,'POST',p,{...da,codigo:'AF-02'});
 const dx={...da,codigo:'AF-03',serie:'OTHER-SERIAL',placa:'OTHER-PLATE'};
 await deny(a,'POST',p,{...dx,serie:'PHY05-INVENTARIO-SERIE'});await deny(a,'POST',p,{...dx,compraId:cb.id});await deny(a,'POST',p,{...dx,custodioUsuarioId:b.t.usuario});await deny(a,'POST',p,{...dx,sucursalId:b.t['1'].sucursal,almacenId:b.t['1'].almacen,ubicacionAlmacenId:b.t['1'].ubicacion});await deny(a,'POST',p,{...dx,tipoId:tipob.id});await deny(a,'GET',pb+'/'+rb.id);await deny(a,'GET',p+'/'+rb.id);await deny(b,'GET',pb+'/'+ra.id);
 const refs=await get(a,p+'/referencias/compras?seleccionado='+ca.id);need(refs.seleccionada?.id===ca.id,'CONFIRMED_PURCHASE_REFERENCE');const alienRefs=await get(a,p+'/referencias/compras?seleccionado='+cb.id);need(!alienRefs.seleccionada,'FOREIGN_PURCHASE_NOT_LISTED');
 const ea=await put(a,p+'/'+ra.id,{...da,nombre:'QA Vehículo A actualizado',version:ra.version});need(ea.version===ra.version+1,'VERSION');await deny(a,'PUT',p+'/'+ra.id,{...da,version:ra.version});
 need((await get(b,pb+'/'+rb.id)).nombre===rb.nombre,'CROSS_CHANGE');return {a:ea,b:rb,ta:tipo,tb:tipob};
}
function galleryForm(version,withImage){const f=new FormData();f.append('Version',version);if(withImage){f.append('Orden','n:0');f.append('Archivos',new File([png()],'asset.png',{type:'image/png'}));}return f;}
function documentForm(id){const f=new FormData();f.append('Id',id);f.append('Nombre','Anexo sintético QA');f.append('Tipo','1');f.append('RetencionDias','0');f.append('Archivo',new File([pdf()],'asset.pdf',{type:'application/pdf'}));return f;}
async function privateMedia(a,b,reader,x,y){
 const gp=fp(a.t,x,'galeria'),dp=fp(a.t,x,'documentos'),alienG=fp(a.t,y,'galeria'),alienD=fp(a.t,y,'documentos');
 const g0=await get(a,gp),g=await put(a,gp,galleryForm(g0.version,true));need(g.imagenes.length===1&&g.version!==g0.version,'GALLERY_UPLOAD');const gi=g.imagenes[0].id;need(/^[a-f0-9]{32}$/.test(gi),'GALLERY_ID');galleryIds.add(gi);
 const img=await req(a,'GET',gp+'/imagenes/'+gi);need((img.headers()['cache-control']||'').includes('private')&&(await img.body()).length>0,'PRIVATE_IMAGE');await deny(a,'GET',alienG+'/imagenes/'+gi);await deny(b,'GET',gp+'/imagenes/'+gi);
 const id=randomUUID().replaceAll('-','');docIds.add(id);const d=await post(a,dp,documentForm(id));need(d.id===id&&d.estado===1&&d.empresaId===a.t.empresa&&d.activoFijoId===x.id,'DOC_UPLOAD');
 const file=await req(a,'GET',dp+'/'+id+'/archivo');need((file.headers()['cache-control']||'').includes('private')&&hash(await file.body())===hash(pdf()),'DOC_HASH');
 await deny(a,'GET',alienD+'/'+id+'/archivo');await deny(b,'GET',dp+'/'+id+'/archivo');
 const anon=await fetch(ADMIN+dp+'/'+id+'/archivo',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000),headers:{origin:ADMIN}});need([401,403,404].includes(anon.status),'ANONYMOUS_DOC_DENIED');result.negative++;
 await a.p.setViewportSize({width:a.k==='companyA'?390:1280,height:900});await a.p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await a.p.getByText('AF-01',{exact:true}).waitFor({timeout:60000});await a.p.getByRole('button',{name:'Consultar activo',exact:true}).click();await a.p.getByText('Anexo sintético QA',{exact:true}).waitFor({timeout:60000});await a.p.getByRole('button',{name:'Descargar documento',exact:true}).waitFor({timeout:60000});await capturar(a.p,a.k+'-detalle-privado',a.k==='companyA'?390:1280);
 if(reader){need((await get(reader,dp)).some(y=>y.id===id),'READER_CAN_READ');await deny(reader,'POST',dp+'/'+id+'/retirar',{});await deny(reader,'PUT',gp,galleryForm(g.version,false));}
 const empty=await put(a,gp,galleryForm(g.version,false));need(empty.imagenes.length===0,'GALLERY_REMOVED');await deny(a,'GET',gp+'/imagenes/'+gi);const retired=await post(a,dp+'/'+id+'/retirar',{});need(retired.estado===3,'DOC_RETIRED');await deny(a,'GET',dp+'/'+id+'/archivo');result.documents++;result.galleries++;
}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),h=Buffer.alloc(4),f=Buffer.alloc(4);h.writeUInt32BE(data.length);f.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,f]);}
function png(){const w=160,h=160,i=Buffer.alloc(13);i.writeUInt32BE(w);i.writeUInt32BE(h,4);i[8]=8;i[9]=2;const raw=Buffer.alloc(h*(1+w*3));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(w*3+1)+1+x*3;raw[p]=55;raw[p+1]=120;raw[p+2]=200;}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',i),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
function pdf(){const lines=['%PDF-1.4\n'];const offsets=[0];const stream='BT /F1 12 Tf 30 100 Td (QA synthetic patrimonial document) Tj ET\n';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];for(let i=0;i<objects.length;i++){offsets.push(lines.join('').length);lines.push((i+1)+' 0 obj\n'+objects[i]+'\nendobj\n');}const x=lines.join('').length;lines.push('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n');return Buffer.from(lines.join(''));}
const id=()=>randomUUID().replace(/-/g,'');
async function capturar(page,name,w){
 await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
 const good=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');c.font='24px "Material Icons"';return [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded')&&c.measureText('folder_open').width<28&&document.documentElement.scrollWidth-innerWidth<=2;});
 need(good,'VISUAL_FONT_OR_OVERFLOW');
 await page.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);await page.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});result.visual++;
}

async function ui(a,w){const p=a.p;await p.setViewportSize({width:w,height:900});await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await p.getByRole('heading',{name:'Activos fijos',exact:true}).waitFor();await p.getByText('AF-01',{exact:true}).waitFor({timeout:60000});if(a.k==='readerA')need(await p.getByRole('button',{name:'Crear registro',exact:true}).count()===0,'READER_UI');await capturar(p,a.k+'-'+w,w);}
(async()=>{let browser;try{
 await health();result.preflight=true;step('PREFLIGHT');browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const a=await login(browser,'companyA'),b=await login(browser,'companyB'),reader=await login(browser,'readerA');
 const ca=await acquire(a),cb=await acquire(b);step('PURCHASES_CONFIRMED');const sa=await snapshot(a),sb=await snapshot(b);
 const x=await create(a,b,ca,cb);step('ASSET_ORIGIN_TENANT_SECURITY');await deny(reader,'POST',base(a.t)+'/tipos',{codigo:'READER',nombre:'Reader',clase:1,exigeSerie:true,exigePlaca:true,version:0});
 await privateMedia(a,b,reader,x.a,x.b);await privateMedia(b,a,null,x.b,x.a);step('R2_PRIVATE_A_B');
 need(await snapshot(a)===sa&&await snapshot(b)===sb,'STOCK_UNCHANGED');result.stockUnchanged=true;
 await ui(a,320);for(const w of [360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){await a.p.setViewportSize({width:w,height:900});await a.p.getByText('AF-01',{exact:true}).waitFor();await capturar(a.p,'companyA-'+w,w);}await ui(b,1280);await ui(reader,390);step('RESPONSIVE_READER');
 await health();result.postflight=true;step('PASS');}
 catch(e){console.log('QA_PHY05_FAILURE '+checkpoint+' '+stage(e));process.exitCode=1;}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
