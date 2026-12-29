'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY03_BACKEND_SHA,frontend=process.env.PHY03_FRONTEND_SHA,out=process.env.PHY03_EVIDENCE||'phy03-evidence';
const mark='QA PHY03 TEMP 20261229M',prefix='qa.phy03.20261229m.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY03_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const result={backend,frontend,preflight:false,postflight:false,auth:0,receipts:0,events:0,negative:0,unchanged:false,retired:false,reversed:false,visual:0,objects:[]};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY03_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.empresa)&&pos(t.usuario)&&pos(t.producto)&&pos(t.variante)&&pos(t.proveedor)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY03-20261229M-'+k+'1'&&Array.isArray(t.lotes)&&t.lotes.length===(k==='A'?2:1)&&t.lotes.every(pos),'FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&Object.values(pw).every(x=>typeof x==='string'&&x.length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const expediente=/^\/api\/trazabilidad-inventario\/variantes\/\d+\/lotes\/\d+\/expediente\/empresas\/\d+(?:\/eventos\/\d+\/evidencias(?:\/[a-f0-9]{32}\/(archivo|retirar))?)?$/;
const purchase=/^\/api\/(?:ordenes-compra(?:\/\d+(?:\/(?:enviar-aprobacion|aprobar))?)?|recepciones-compra(?:\/\d+(?:\/(?:confirmar|anular))?)?)$/;
const allowedGet=p=>expediente.test(p)||purchase.test(p)||p==='/api/trazabilidad-inventario/partidas'||p==='/api/inventario/movimientos';
const stage=e=>{const s=String(e?.message||'');return /^[A-Z0-9_]+$/.test(s)?s:/Timeout/i.test(s)?'TIMEOUT':'ASSERTION_FAILED'};
async function health(){const o={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)};const r=await fetch(RENDER+'/health/ready',o);const j=await r.json();need(r.status===200&&j.status==='ready'&&j.database==='connected','READY');const a=await fetch(ADMIN+'/api/health',o);need(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_RUNTIME');need((await fetch(PUBLIC+'/inventario/trazabilidad/1',o)).status===404,'PUBLIC_ROUTE');}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A;const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&u.searchParams.getAll('family').length===2&&u.searchParams.getAll('family').includes('Material Icons')&&u.searchParams.getAll('family').includes('Inter:wght@400;500;600;700')&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();const h=rq.headers();for(const key of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[key];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname)||m==='POST'&&expediente.test(u.pathname)&&k!=='readerA')return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);step(k+'_LOGIN_PAGE');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 step(k+'_AUTH_REQUEST');const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();const login=await data(await pr);need(login.nombreUsuario===prefix+k&&!login.sesionPlataforma&&login.empresaEntradaId===t.empresa,'LOGIN_SCOPE');
 step(k+'_LOGIN_SCOPE_CONFIRMED');await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 step(k+'_OPEN_TRACE');const response=p.waitForResponse(r=>new URL(r.url()).pathname===`/api/trazabilidad-inventario/variantes/${t.variante}/configuracion`,{timeout:60000});
 await p.goto('/inventario/trazabilidad/'+t.variante,{waitUntil:'domcontentloaded'});
 const res=await response;await data(res);step(k+'_TRACE_AUTHORIZED');const h=await res.request().allHeaders();
 const headers={...Object.fromEntries(Object.entries(h).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/inventario/trazabilidad/'+t.variante};
 need(Boolean(headers.authorization)||Boolean(headers.cookie),'AUTH_HEADERS');
 result.auth++;step(k+'_AUTH');return {k,t,ctx,p,headers};
}
async function data(r){need([200,201].includes(r.status()),'HTTP_'+r.status());const j=await r.json();need(j.success===true,'API_CONTRACT');return j.data}
async function req(a,m,path,body,expected=[200,201]){
 const u=new URL(path,ADMIN);need(u.origin===ADMIN&&(m==='GET'?allowedGet(u.pathname):m==='POST'&&(purchase.test(u.pathname)||expediente.test(u.pathname))),'REQUEST_SCOPE');
 const h={...a.headers};
 if(m==='POST'&&['/api/ordenes-compra','/api/recepciones-compra'].includes(u.pathname)) h['idempotency-key']=randomUUID();
 const opts={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(body instanceof FormData){delete h['content-type'];opts.multipart=body;}else if(body!==undefined){opts.data=body;}
 const r=await a.ctx.request.fetch(u.href,opts);
 if(!expected.includes(r.status())){
   const j=await r.json().catch(()=>({}));const title=String(j?.title||'');
   const type=title==='Idempotency-Key requerido'?'IDEMPOTENCY_REQUIRED':j?.errors&&typeof j.errors==='object'?'VALIDATION':'OTHER';
   console.log('QA_PHY03_HTTP_REJECT '+m+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status()+' '+type);
 }
 need(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());
 if(expected.some(x=>x>=400)){result.negative++;return r.status();}
 return r;
}
const get=async(a,p)=>data(await req(a,'GET',p));
const post=async(a,p,b)=>data(await req(a,'POST',p,b));
const deny=async(a,m,p,b)=>req(a,m,p,b,[400,401,403,404,409,422]);
function base(t,lote=t.lotes[0],empresa=t.empresa,variante=t.variante){return `/api/trazabilidad-inventario/variantes/${variante}/lotes/${lote}/expediente/empresas/${empresa}`;}
const ep=(p,e)=>p+'/eventos/'+e+'/evidencias';
async function recepcionar(a){
 const t=a.t;step(a.k+'_ORDEN');
 let orden,recepcion;
 if(a.k==='companyA'){
   need(t.empresa===248&&t.variante===156,'RESUME_EXACT_TENANT');
   orden=await get(a,'/api/ordenes-compra/122');
   recepcion=await get(a,'/api/recepciones-compra/22');
   need(orden.id===122&&orden.estado===3&&orden.proveedorId===t.proveedor&&orden.observaciones===mark&&recepcion.id===22&&recepcion.ordenCompraId===122&&recepcion.estado===1&&recepcion.observaciones===mark,'RESUME_DRAFT_IDENTITY');
   step(a.k+'_RESUMED_APPROVED_ORDER_DRAFT');
 }else{
   orden=await post(a,'/api/ordenes-compra',{proveedorId:t.proveedor,moneda:'USD',observaciones:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,cantidadOrdenada:10,precioUnitario:10,descuento:0,impuesto:0}]});
   need(pos(orden.id)&&orden.detalles?.length===1&&orden.detalles[0].productoVarianteId===t.variante,'ORDER_SCOPE');
   step(a.k+'_ORDEN_CREADA');await post(a,'/api/ordenes-compra/'+orden.id+'/enviar-aprobacion',{});step(a.k+'_ORDEN_ENVIADA');await post(a,'/api/ordenes-compra/'+orden.id+'/aprobar',{});step(a.k+'_ORDEN_APROBADA');
   step(a.k+'_RECEPCION');
   const creada=await post(a,'/api/recepciones-compra',{ordenCompraId:orden.id,observaciones:mark,detalles:[{ordenCompraDetalleId:orden.detalles[0].id,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,cantidadRecibida:10,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]});
   need(pos(creada.id)&&creada.ordenCompraId===orden.id,'RECEIPT_CREATED');
   recepcion=await get(a,'/api/recepciones-compra/'+creada.id);
 }
 need(pos(recepcion.id)&&recepcion.detalles?.length===1&&recepcion.trazabilidadHabilitada===true,'TRACE_CAPABILITY');
 const d=recepcion.detalles[0];need(d.productoVarianteId===t.variante&&d.controlaLote&&d.ordenCompraDetalleId===orden.detalles[0].id&&d.almacenId===t['1'].almacen&&d.ubicacionAlmacenId===t['1'].ubicacion&&d.cantidadRecibida===10,'LOT_REQUIRED');
 step(a.k+'_RECEPCION_TRAZA_HABILITADA');
 const confirm=await post(a,'/api/recepciones-compra/'+recepcion.id+'/confirmar',{detalles:[{recepcionCompraDetalleId:d.id,partidas:t.lotes.map(loteId=>({loteId,cantidad:10/t.lotes.length}))}]});
 need(confirm.id===recepcion.id&&confirm.estado===2,'TRACE_CONFIRM');
 step(a.k+'_RECEPCION_CONFIRMADA');
 const detalle=await get(a,'/api/recepciones-compra/'+recepcion.id);
 need(detalle.id===recepcion.id&&detalle.estado===2&&detalle.trazabilidadHabilitada&&detalle.detalles[0].identificadores.length===t.lotes.length,'TRACE_DETAIL_PERSISTED');
 a.recepcion=recepcion.id;result.receipts++;
 const events=[];for(const lote of t.lotes){const g=await get(a,base(t,lote));need(g.eventos.length===1&&g.eventos[0].loteId===lote&&g.eventos[0].recepcionId===recepcion.id&&g.eventos[0].recepcionDetalleId===d.id&&g.eventos[0].etapa===1,'EVENT_SOURCE');events.push(g.eventos[0]);}
 a.events=events;result.events+=events.length;step(a.k+'_EVENTS_READY');
}
async function snapshot(a){
 const t=a.t;const q=new URLSearchParams({productoVarianteId:t.variante,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion});
 const partidas=await get(a,'/api/trazabilidad-inventario/partidas?'+q),movs=await get(a,'/api/inventario/movimientos');
 need(Array.isArray(partidas)&&partidas.length===t.lotes.length&&partidas.reduce((s,x)=>s+x.fisico,0)===10&&partidas.every(x=>t.lotes.includes(x.loteId)),'STOCK_BASELINE');
 need(Array.isArray(movs)&&movs.length===1,'KARDEX_BASELINE');
 return JSON.stringify({partidas:partidas.map(x=>({id:x.id,lote:x.loteId,fisico:x.fisico,reservado:x.reservado,disponible:x.disponible})).sort((a,b)=>a.id-b.id),movs:movs.map(x=>({id:x.id,cantidad:x.cantidad,stockAnterior:x.stockAnterior,stockNuevo:x.stockNuevo}))});
}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),h=Buffer.alloc(4),f=Buffer.alloc(4);h.writeUInt32BE(data.length);f.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,f]);}
function png(){const w=160,h=160,i=Buffer.alloc(13);i.writeUInt32BE(w);i.writeUInt32BE(h,4);i[8]=8;i[9]=2;const raw=Buffer.alloc(h*(1+w*3));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(w*3+1)+1+x*3;raw[p]=55;raw[p+1]=120;raw[p+2]=200;}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',i),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
function pdf(){const lines=['%PDF-1.4\n'];const offsets=[0];const stream='BT /F1 12 Tf 30 100 Td (QA synthetic lot evidence) Tj ET\n';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];for(let i=0;i<objects.length;i++){offsets.push(lines.join('').length);lines.push((i+1)+' 0 obj\n'+objects[i]+'\nendobj\n');}const x=lines.join('').length;lines.push('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n');return Buffer.from(lines.join(''));}
const id=()=>randomUUID().replace(/-/g,'');
function form(e,mime,bytes,name,type=6,days=0,i=id()){const p=new FormData();p.append('Id',i);p.append('EventoId',String(e));p.append('Tipo',String(type));p.append('RetencionDias',String(days));p.append('Archivo',new File([bytes],name,{type:mime}));return p;}
async function capturar(page,name,w){
 await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
 const good=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');c.font='24px "Material Icons"';return [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded')&&c.measureText('folder_open').width<28&&document.documentElement.scrollWidth-innerWidth<=2;});
 need(good,'VISUAL_FONT_OR_OVERFLOW');
 await page.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);await page.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});result.visual++;
}
async function openUI(a,w,expectEmpty=true){
 const p=a.p;await p.setViewportSize({width:w,height:900});
 await p.reload({waitUntil:'domcontentloaded'});
 const open=p.getByRole('button',{name:'Abrir expediente privado de lote',exact:true}).first();await open.waitFor({timeout:60000});await open.click();
 const box=p.locator('app-lote-expediente');await box.getByLabel('Evento documentado',{exact:true}).waitFor({timeout:60000});await box.getByLabel('Evento documentado',{exact:true}).click();
 await p.getByRole('option',{name:new RegExp('#'+a.events[0].eventoId+' ·')}).click();if(expectEmpty)await box.getByText('No hay evidencias registradas para este evento.',{exact:true}).waitFor({timeout:60000});else await box.getByRole('button',{name:'Descargar evidencia',exact:true}).waitFor({timeout:60000});
 return box;
}
(async()=>{
 let browser,aa,bb;
 try{
  await health();result.preflight=true;step('PREFLIGHT');browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  aa=await login(browser,'companyA');bb=await login(browser,'companyB');const reader=await login(browser,'readerA');
  await recepcionar(aa);await recepcionar(bb);reader.events=aa.events;
  const sa=await snapshot(aa),sb=await snapshot(bb);step('BASELINE_STOCK_KARDEX');
  const pa=base(aa.t),pb=base(bb.t),ea=aa.events[0].eventoId,eb=bb.events[0].eventoId,eh=aa.events[1].eventoId;
  await deny(aa,'GET',pa+'?eventoId='+eh);await deny(bb,'GET',pa+'?eventoId='+ea);
  await deny(aa,'POST',ep(pa,eh),form(eh,'image/png',png(),'sibling.png'));
  await deny(bb,'POST',ep(pa,ea),form(ea,'image/png',png(),'foreign.png'));
  await deny(reader,'POST',ep(pa,ea),form(ea,'image/png',png(),'reader.png'));
  await deny(aa,'POST',ep(pa,ea),form(ea,'image/svg+xml',Buffer.from('<svg/>'),'bad.svg'));
  await deny(aa,'POST',ep(pa,ea),form(ea,'image/png',png(),'invalid-retention.png',6,-1));
  const anon=await fetch(ADMIN+pa,{redirect:'manual'});need([401,403].includes(anon.status),'ANONYMOUS');result.negative++;
  await deny(bb,'POST',ep(pb,eb),form(eb,'application/pdf',Buffer.from('%PDF-1.4\n/JavaScript (x)\n%%EOF'),'active.pdf'));
  step('NEGATIVES_ORIGIN');
  // Real mobile form with exact source, immutable metadata, safe image preview.
  const box=await openUI(aa,320);
  await box.getByLabel('Tipo de evidencia').click();await aa.p.getByRole('option',{name:'Control de calidad',exact:true}).click();
  await box.getByLabel('Retención mínima (días)').fill('0');
  await box.getByLabel('Archivo de evidencia').setInputFiles({name:'equipo.png',mimeType:'image/png',buffer:png()});
  const wait=aa.p.waitForResponse(r=>new URL(r.url()).pathname===ep(pa,ea)&&r.request().method()==='POST',{timeout:60000});
  await box.getByRole('button',{name:'Registrar evidencia',exact:true}).click();
  await aa.p.getByRole('button',{name:'Confirmar evidencia',exact:true}).click();const doc=await data(await wait);
  need(doc.eventoId===ea&&doc.estado===1&&doc.responsableUsuarioId===aa.t.usuario&&doc.recepcionId===aa.recepcion&&doc.retencionDias===0,'A_META');
  result.objects.push({empresa:aa.t.empresa,variante:aa.t.variante,lote:aa.t.lotes[0],evento:ea,id:doc.id,mime:doc.mime});
  await box.getByRole('button',{name:'Ver fotografía privada',exact:true}).waitFor({timeout:60000});await box.getByRole('button',{name:'Ver fotografía privada',exact:true}).click();
  await aa.p.waitForFunction(()=>{const img=document.querySelector('app-lote-expediente img');return img?.complete&&img?.naturalWidth>0});
  await capturar(aa.p,'A-mobile',320);step('A_IMAGE_VISUAL');
  // PDF attachment is served with no-store and attachment (never inline).
  const original=pdf(),pdfdoc=await post(bb,ep(pb,eb),form(eb,'application/pdf',original,'anexo.pdf',2,0));
  need(pdfdoc.eventoId===eb&&pdfdoc.estado===1&&pdfdoc.mime==='application/pdf'&&pdfdoc.bytes===original.length,'B_META');
  result.objects.push({empresa:bb.t.empresa,variante:bb.t.variante,lote:bb.t.lotes[0],evento:eb,id:pdfdoc.id,mime:pdfdoc.mime});
  const bBox=await openUI(bb,1280,false);need(await bBox.getByRole('button',{name:'Ver fotografía privada',exact:true}).count()===0,'PDF_INLINE_UI');await capturar(bb.p,'B-desktop',1280);
  const download=await req(bb,'GET',ep(pb,eb)+'/'+pdfdoc.id+'/archivo');need(/attachment/i.test(download.headers()['content-disposition']||'')&&/no-store/i.test(download.headers()['cache-control']||'')&&(await download.body()).equals(original),'PDF_PRIVATE');
  await deny(aa,'GET',ep(pa,ea)+'/'+pdfdoc.id+'/archivo');
  await deny(bb,'GET',ep(pa,ea)+'/'+doc.id+'/archivo');
  const aaRead=await get(aa,pa+'?eventoId='+ea),bRead=await get(bb,pb+'?eventoId='+eb),rRead=await get(reader,pa+'?eventoId='+ea);
  need(aaRead.evidencias.length===1&&bRead.evidencias.length===1&&rRead.evidencias.length===1&&rRead.puedeAnexar===false&&rRead.puedeRetirar===false,'OWNER_READ');
  need((await get(aa,base(aa.t,aa.t.lotes[1])+'?eventoId='+eh)).evidencias.length===0,'SIBLING_DISTINCT');
  const rBox=await openUI(reader,1280,false);need(await rBox.getByRole('button',{name:'Registrar evidencia',exact:true}).count()===0&&await rBox.getByRole('button',{name:'Retirar evidencia',exact:true}).count()===0,'READER_UI');await capturar(reader.p,'reader-desktop',1280);
  await deny(reader,'POST',ep(pa,ea)+'/'+doc.id+'/retirar',{});
  const aBlob=await req(reader,'GET',ep(pa,ea)+'/'+doc.id+'/archivo');need(/attachment/i.test(aBlob.headers()['content-disposition']||'')&&/image\//.test(aBlob.headers()['content-type']||''),'IMAGE_PRIVATE');
  need(await snapshot(aa)===sa&&await snapshot(bb)===sb,'STOCK_KARDEX_CHANGED');result.unchanged=true;step('STOCK_KARDEX_UNCHANGED');
  for(const [a,p,e,d] of [[aa,pa,ea,doc],[bb,pb,eb,pdfdoc]]){
    const retired=await post(a,ep(p,e)+'/'+d.id+'/retirar',{});need(retired.estado===3&&retired.id===d.id&&retired.fechaRegistroUtc===d.fechaRegistroUtc&&retired.retenerHastaUtc===d.retenerHastaUtc,'IMMUTABLE_HISTORY');
    await deny(a,'GET',ep(p,e)+'/'+d.id+'/archivo');const history=await get(a,p+'?eventoId='+e);need(history.evidencias.length===1&&history.evidencias[0].estado===3,'HISTORY_RECORD');
  }
  result.retired=true;need(await snapshot(aa)===sa&&await snapshot(bb)===sb,'RETIRE_CHANGED_STOCK');
  step('REVERSING_SYNTHETIC_RECEIPTS');
  for(const a of [aa,bb]){const r=await post(a,'/api/recepciones-compra/'+a.recepcion+'/anular',{motivo:mark+' reversión controlada'});need(r.id===a.recepcion&&r.estado===3,'REVERSAL');}
  result.reversed=true;await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY03_FAIL '+checkpoint+' '+stage(e));process.exitCode=1}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
