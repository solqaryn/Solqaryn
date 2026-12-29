'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY04_BACKEND_SHA,frontend=process.env.PHY04_FRONTEND_SHA,out=process.env.PHY04_EVIDENCE||'phy04-evidence';
const mark='QA PHY04 TEMP 20261229P',prefix='qa.phy04.20261229p.';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY04_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT')}})(),f=secret.fixture||{},pw=secret.passwords||{};
const result={backend,frontend,preflight:false,postflight:false,auth:0,receipts:0,events:0,negative:0,unchanged:false,retired:false,transfer:false,sale:false,return:false,visual:0,objects:[]};
let checkpoint='PREPARE';
function need(v,label){if(!v)throw Error(label)}
const step=x=>{checkpoint=x;console.log('QA_PHY04_STEP '+x)};
const pos=x=>Number.isInteger(x)&&x>0;
for(const [k,t] of Object.entries({A:f.A,B:f.B}))need(t&&pos(t.empresa)&&pos(t.usuario)&&pos(t.producto)&&pos(t.variante)&&pos(t.proveedor)&&pos(t['1']?.almacen)&&pos(t['1']?.ubicacion)&&t['1'].codigo==='PHY04-20261229P-'+k+'1'&&pos(t['2']?.almacen)&&Array.isArray(t.series)&&t.series.length===(k==='A'?2:1)&&t.series.every(pos)&&(k==='A'?t.lote===null:pos(t.lote)),'FIXTURE');
need(f.A.empresa!==f.B.empresa&&pos(f.A.reader)&&Object.values(pw).every(x=>typeof x==='string'&&x.length>=24),'AUTH_FIXTURE');
need(/^[a-f0-9]{40}$/.test(backend)&&/^[a-f0-9]{40}$/.test(frontend),'REVISION');
mkdirSync(out,{recursive:true});
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const expediente=/^\/api\/trazabilidad-inventario\/variantes\/\d+\/series\/\d+\/expediente\/empresas\/\d+(?:\/eventos\/\d+\/evidencias(?:\/[a-f0-9]{32}\/(archivo|retirar))?)?$/;
const purchase=/^\/api\/(?:ordenes-compra(?:\/\d+(?:\/(?:enviar-aprobacion|aprobar))?)?|recepciones-compra(?:\/\d+(?:\/(?:confirmar|anular))?)?)$/;
const business=/^\/api\/(?:transferencias-inventario(?:\/\d+(?:\/(?:solicitar|aprobar|despachar|recibir|cancelar|detalles\/\d+\/series))?)?|cotizaciones(?:\/\d+(?:\/(?:enviar|aceptar|convertir))?)?|pedidos-venta(?:\/\d+(?:\/(?:confirmar|facturar))?)?|ventas\/\d+|devoluciones-clientes(?:\/\d+(?:\/(?:opciones-fisicas|confirmar))?)?|metodos-pago)$/;
const allowedGet=p=>expediente.test(p)||purchase.test(p)||business.test(p)||p==='/api/trazabilidad-inventario/partidas'||p==='/api/inventario/movimientos';
const stage=e=>{const s=String(e?.message||'');return /^[A-Z0-9_]+$/.test(s)?s:/Timeout/i.test(s)?'TIMEOUT':'ASSERTION_FAILED'};
async function health(){const o={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)};const r=await fetch(RENDER+'/health/ready',o);const j=await r.json();need(r.status===200&&j.status==='ready'&&j.database==='connected','READY');const a=await fetch(ADMIN+'/api/health',o);need(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION_RUNTIME');need((await fetch(PUBLIC+'/inventario/trazabilidad/1',o)).status===404,'PUBLIC_ROUTE');}
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A;const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});const mutationRoutes=new Set();
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&u.searchParams.getAll('family').length===2&&u.searchParams.getAll('family').includes('Material Icons')&&u.searchParams.getAll('family').includes('Inter:wght@400;500;600;700')&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();const h=rq.headers();for(const key of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[key];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname)||m==='POST'&&expediente.test(u.pathname)&&k!=='readerA'||m==='POST'&&mutationRoutes.has(u.pathname)&&k==='companyA')return rt.continue();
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
 result.auth++;step(k+'_AUTH');return {k,t,ctx,p,headers,mutationRoutes};
}
async function data(r){need([200,201].includes(r.status()),'HTTP_'+r.status());const j=await r.json();need(j.success===true,'API_CONTRACT');return j.data}
async function req(a,m,path,body,expected=[200,201]){
 const u=new URL(path,ADMIN);need(u.origin===ADMIN&&(m==='GET'?allowedGet(u.pathname):m==='POST'&&(purchase.test(u.pathname)||expediente.test(u.pathname)||business.test(u.pathname))),'REQUEST_SCOPE');
 const h={...a.headers};
 if(m==='POST'&&['/api/ordenes-compra','/api/recepciones-compra','/api/devoluciones-clientes'].includes(u.pathname)) h['idempotency-key']=randomUUID();
 const opts={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(body instanceof FormData){delete h['content-type'];opts.multipart=body;}else if(body!==undefined){opts.data=body;}
 const r=await a.ctx.request.fetch(u.href,opts);
 if(!expected.includes(r.status())){
   const j=await r.json().catch(()=>({}));const title=String(j?.title||'');
   const type=title==='Idempotency-Key requerido'?'IDEMPOTENCY_REQUIRED':j?.errors&&typeof j.errors==='object'?'VALIDATION':'OTHER';
   console.log('QA_PHY04_HTTP_REJECT '+m+' '+u.pathname.replace(/\d+/g,':id')+' '+r.status()+' '+type);
 }
 need(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());
 if(expected.some(x=>x>=400)){result.negative++;return r.status();}
 return r;
}
const get=async(a,p)=>data(await req(a,'GET',p));
const post=async(a,p,b)=>data(await req(a,'POST',p,b));
const deny=async(a,m,p,b)=>req(a,m,p,b,[400,401,403,404,409,422]);
function base(t,serie=t.series[0],empresa=t.empresa,variante=t.variante){return `/api/trazabilidad-inventario/variantes/${variante}/series/${serie}/expediente/empresas/${empresa}`;}
const ep=(p,e)=>p+'/eventos/'+e+'/evidencias';
async function recepcionar(a){
 const t=a.t;step(a.k+'_ORDEN');
 let orden,recepcion;
 if(a.k==='companyA'){
   need(t.empresa===250&&t.variante===158,'RESUME_EXACT_TENANT');
   orden=await get(a,'/api/ordenes-compra/124');
   recepcion=await get(a,'/api/recepciones-compra/24');
   need(orden.id===124&&orden.estado===3&&orden.proveedorId===t.proveedor&&orden.observaciones===mark&&recepcion.id===24&&recepcion.ordenCompraId===124&&recepcion.estado===1&&recepcion.observaciones===mark,'RESUME_DRAFT_IDENTITY');
   step(a.k+'_RESUMED_APPROVED_ORDER_DRAFT');
 }else{
   orden=await post(a,'/api/ordenes-compra',{proveedorId:t.proveedor,moneda:'USD',observaciones:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,cantidadOrdenada:t.series.length,precioUnitario:10,descuento:0,impuesto:0}]});
   need(pos(orden.id)&&orden.detalles?.length===1&&orden.detalles[0].productoVarianteId===t.variante,'ORDER_SCOPE');
   step(a.k+'_ORDEN_CREADA');await post(a,'/api/ordenes-compra/'+orden.id+'/enviar-aprobacion',{});step(a.k+'_ORDEN_ENVIADA');await post(a,'/api/ordenes-compra/'+orden.id+'/aprobar',{});step(a.k+'_ORDEN_APROBADA');
   const creada=await post(a,'/api/recepciones-compra',{ordenCompraId:orden.id,observaciones:mark,detalles:[{ordenCompraDetalleId:orden.detalles[0].id,almacenId:t['1'].almacen,ubicacionAlmacenId:t['1'].ubicacion,cantidadRecibida:t.series.length,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]});
   need(pos(creada.id)&&creada.ordenCompraId===orden.id,'RECEIPT_CREATED');recepcion=await get(a,'/api/recepciones-compra/'+creada.id);
 }
 need(pos(recepcion.id)&&recepcion.detalles?.length===1&&recepcion.trazabilidadHabilitada===true,'TRACE_DETAIL_CAPABILITY');
 const detalle=recepcion.detalles[0];need(detalle.productoVarianteId===t.variante&&detalle.controlaNumeroSerie&&detalle.ordenCompraDetalleId===orden.detalles[0].id&&detalle.almacenId===t['1'].almacen&&detalle.ubicacionAlmacenId===t['1'].ubicacion&&detalle.cantidadRecibida===t.series.length,'SERIE_REQUIRED');
 step(a.k+'_RECEPCION_TRAZA_HABILITADA');
 const confirm=await post(a,'/api/recepciones-compra/'+recepcion.id+'/confirmar',{detalles:[{recepcionCompraDetalleId:detalle.id,partidas:t.series.map(serieId=>({serieId,loteId:t.lote,cantidad:1}))}]});
 need(confirm.id===recepcion.id&&confirm.estado===2,'TRACE_CONFIRM');
 step(a.k+'_RECEPCION_CONFIRMADA');
 a.recepcion=recepcion.id;result.receipts++;
 const events=[];for(const serie of t.series){const g=await get(a,base(t,serie));need(g.eventos.length===1&&g.eventos[0].serieId===serie&&g.eventos[0].loteId===t.lote&&g.eventos[0].recepcionId===recepcion.id&&g.eventos[0].recepcionDetalleId===detalle.id&&g.eventos[0].etapa===1,'EVENT_SOURCE');events.push(g.eventos[0]);}
 a.events=events;result.events+=events.length;step(a.k+'_EVENTS_READY');
}
async function position(a,k){
 const t=a.t, x=t[k], q=new URLSearchParams({productoVarianteId:t.variante,almacenId:x.almacen,ubicacionAlmacenId:x.ubicacion});
 return await get(a,'/api/trazabilidad-inventario/partidas?'+q);
}
async function snapshot(a){
 const t=a.t,partidas=[...await position(a,'1'),...await position(a,'2')],movs=await get(a,'/api/inventario/movimientos');
 need(Array.isArray(partidas)&&Array.isArray(movs)&&partidas.every(x=>t.series.includes(x.serieId)),'STOCK_SCOPE');
 return JSON.stringify({partidas:partidas.map(x=>({id:x.id,serie:x.serieId,fisico:x.fisico,reservado:x.reservado,disponible:x.disponible})).sort((a,b)=>a.id-b.id),movs:movs.map(x=>({id:x.id,cantidad:x.cantidad,stockAnterior:x.stockAnterior,stockNuevo:x.stockNuevo}))});
}
async function transferir(a,b){
 const t=a.t, p=a.events[0].partidaId, other=a.events[1].partidaId, alien=b.events[0].partidaId;
 const trf=await post(a,'/api/transferencias-inventario',{almacenOrigenId:t['1'].almacen,almacenDestinoId:t['2'].almacen,observaciones:mark,detalles:[{productoVarianteId:t.variante,ubicacionOrigenId:t['1'].ubicacion,ubicacionDestinoId:t['2'].ubicacion,cantidadSolicitada:1}]});
 need(pos(trf.id)&&trf.detalles.length===1,'TRANSFER_DOC');const d=trf.detalles[0].id,path='/api/transferencias-inventario/'+trf.id;
 await post(a,path+'/solicitar',{});await post(a,path+'/aprobar',{detalles:[{detalleId:d,cantidadAprobada:1}]});
 const choices=await get(a,path+'/detalles/'+d+'/series');need(choices.some(x=>x.partidaId===p)&&choices.some(x=>x.partidaId===other)&&!choices.some(x=>x.partidaId===alien),'TRANSFER_CHOICES');
 const dispatch=partidasSerieIds=>({detalles:[{detalleId:d,cantidadDespachada:1,partidasSerieIds}]});
 const receive=partidasSerieIds=>({detalles:[{detalleId:d,cantidadRecibida:1,cantidadFaltante:0,cantidadDanada:0,cantidadSobrante:0,partidasSerieIds}]});
 await deny(a,'POST',path+'/despachar',dispatch([alien]));await deny(a,'POST',path+'/despachar',dispatch([]));
 await a.p.goto('/inventario/transferencias/'+trf.id,{waitUntil:'domcontentloaded'});
 const check=a.p.getByRole('checkbox',{name:new RegExp('partida #'+p+'$')});
 await check.waitFor({timeout:60000});await check.check();
 a.mutationRoutes.add(path+'/despachar');
 const dispatched=a.p.waitForResponse(r=>new URL(r.url()).pathname===path+'/despachar'&&r.request().method()==='POST');
 await a.p.getByRole('button',{name:'Despachar',exact:true}).click();
 await a.p.getByRole('dialog').getByRole('button',{name:'Despachar',exact:true}).click();
 need((await data(await dispatched)).estado==='EnTransito','SERIE_DISPATCH_UI');
 a.mutationRoutes.delete(path+'/despachar');
 need((await post(a,path+'/despachar',dispatch([p]))).estado==='EnTransito','SERIE_DISPATCH_RETRY');
 need(!(await position(a,'1')).some(x=>x.id===p)&&!(await position(a,'2')).some(x=>x.id===p),'IN_TRANSIT_NO_AVAILABLE');
 await deny(a,'POST',path+'/recibir',receive([other]));await deny(b,'GET',path);
 await a.p.goto('/inventario/transferencias/'+trf.id,{waitUntil:'domcontentloaded'});
 const receiveCheck=a.p.getByRole('checkbox',{name:new RegExp('partida #'+p+'$')});
 await receiveCheck.waitFor({timeout:60000});await receiveCheck.check();
 a.mutationRoutes.add(path+'/recibir');const received=a.p.waitForResponse(r=>new URL(r.url()).pathname===path+'/recibir'&&r.request().method()==='POST');
 await a.p.getByRole('button',{name:'Registrar recepción',exact:true}).click();
 await a.p.getByRole('dialog').getByRole('button',{name:'Registrar recepción',exact:true}).click();
 need((await data(await received)).estado==='Recibida','SERIE_RECEIVE_UI');a.mutationRoutes.delete(path+'/recibir');
 need((await position(a,'2')).some(x=>x.id===p&&x.disponible===1)&&(await position(a,'1')).some(x=>x.id===other&&x.disponible===1),'SERIE_CUSTODY');
 const events=(await get(a,base(t))).eventos;
 need(events.map(x=>x.etapa).join(',')==='1,13,14'&&events.slice(1).every(x=>x.transferenciaId===trf.id&&pos(x.movimientoId)),'TRANSFER_EVENT_SOURCE');
 await capturar(a.p,'A-transferencia',1280);
 const snap=await snapshot(a);
 for(const [event,kind] of [[events[1],2],[events[2],3]]){
   const pathE=ep(base(t),event.eventoId);
   const doc=await post(a,pathE,form(event.eventoId,'image/png',png(),'unidad.png',kind,0));
   need(doc.serieId===t.series[0]&&doc.eventoId===event.eventoId&&doc.estado===1,'TRANSFER_EVIDENCE');
   result.objects.push({empresa:t.empresa,variante:t.variante,serie:t.series[0],evento:event.eventoId,id:doc.id,mime:doc.mime});
   need((await post(a,pathE+'/'+doc.id+'/retirar',{})).estado===3,'TRANSFER_EVIDENCE_RETIRE');
 }
 need(await snapshot(a)===snap,'TRANSFER_EVIDENCE_STOCK');
 result.transfer=true;step('TRANSFER_SERIAL_CUSTODY');
}
async function venderYDevolver(a,reader){
 const t=a.t,p=a.events[0].partidaId;
 const code='QA_PHY04_20261229P';
 const metodo=await post(a,'/api/metodos-pago',{codigo:code,nombre:'Efectivo sintético QA PHY04',tipo:'Efectivo',activo:true,orden:0,requiereReferencia:false,requiereBanco:false,permiteCambio:true});need(metodo.codigo===code,'PAYMENT_METHOD_LOCAL_ONLY');
 const cot=await post(a,'/api/cotizaciones',{clienteId:t.cliente,observaciones:mark,detalles:[{productoId:t.producto,productoVarianteId:t.variante,cantidad:1,precioUnitario:12}]});
 need(pos(cot.id),'QUOTE');for(const action of ['enviar','aceptar','convertir'])await post(a,'/api/cotizaciones/'+cot.id+'/'+action,{});
 const pedidos=await get(a,'/api/pedidos-venta?cotizacionId='+cot.id+'&page=1&pageSize=20');
 need(Array.isArray(pedidos.items)&&pedidos.items.length===1&&pedidos.items[0].cotizacionId===cot.id,'PEDIDO_ORIGINAL');
 const pedido=pedidos.items[0],path='/api/pedidos-venta/'+pedido.id;
 const asignaciones=posi=>({asignaciones:[{productoVarianteId:t.variante,almacenId:t[posi].almacen,ubicacionAlmacenId:t[posi].ubicacion,cantidad:1,partidasTrazables:[{partidaId:p,cantidad:1}]}]});
 await deny(a,'POST',path+'/confirmar',asignaciones('1'));await post(a,path+'/confirmar',asignaciones('2'));
 const venta=await post(a,path+'/facturar',{metodoPago:code,totalEsperado:pedido.total});need(pos(venta.id)&&pos(venta.facturaId),'SYNTHETIC_SALE');
 const vendido=await get(a,base(t));need(vendido.estado===4&&vendido.eventos.some(x=>x.etapa===4),'SALE_SERIAL_STATE');
 await deny(reader,'GET',base(t));
 const saleEvent=vendido.eventos.find(x=>x.etapa===4), salePath=ep(base(t),saleEvent.eventoId);
 const garantia=await post(a,salePath,form(saleEvent.eventoId,'application/pdf',pdf(),'garantia.pdf',4,0));
 need(garantia.estado===1&&garantia.serieId===t.series[0],'POSTSALE_EVIDENCE');
 result.objects.push({empresa:t.empresa,variante:t.variante,serie:t.series[0],evento:saleEvent.eventoId,id:garantia.id,mime:garantia.mime});
 await deny(reader,'GET',salePath+'/'+garantia.id+'/archivo');
 need((await post(a,salePath+'/'+garantia.id+'/retirar',{})).estado===3,'POSTSALE_RETIRE');
 result.sale=true;step('SYNTHETIC_SALE_SERIAL');
 const detalle=await get(a,'/api/ventas/'+venta.id);need(detalle.detalles?.length===1&&pos(detalle.detalles[0].id),'SALE_DETAIL');
 const ret=await post(a,'/api/devoluciones-clientes',{ventaId:venta.id,facturaId:venta.facturaId,observaciones:mark,detalles:[{ventaDetalleId:detalle.detalles[0].id,cantidad:1,resolucion:3}]});
 need(pos(ret.id)&&ret.detalles?.length===1,'RETURN_DOC');const pathRet='/api/devoluciones-clientes/'+ret.id, opts=await get(a,pathRet+'/opciones-fisicas');
 need(opts.habilitada===true&&opts.lineas.some(x=>x.partidas.some(y=>y.partidaId===p&&y.cantidadRestante===1)),'RETURN_ORIGIN');
 await post(a,pathRet+'/confirmar',{lineas:[{devolucionDetalleId:ret.detalles[0].id,disposicion:1,cantidad:1,partidas:[{partidaSalidaId:p,cantidad:1}]}]});
 const devuelto=await get(a,base(t));need(devuelto.estado===1&&devuelto.eventos.map(x=>x.etapa).join(',')==='1,13,14,2,4,9','RETURN_SERIAL_STATE');
 need((await position(a,'2')).some(x=>x.id===p&&x.disponible===1),'RETURN_DESTINATION');
 const re=devuelto.eventos.find(x=>x.etapa===9), rp=ep(base(t),re.eventoId);
 const read=await get(reader,base(t));need(!read.eventos.some(x=>x.etapa===4||x.etapa===9),'POSTSALE_READER_FILTER');
 const doc=await post(a,rp,form(re.eventoId,'image/png',png(),'devolucion.png',6,0));
 need(doc.estado===1&&doc.serieId===t.series[0],'RETURN_EVIDENCE');result.objects.push({empresa:t.empresa,variante:t.variante,serie:t.series[0],evento:re.eventoId,id:doc.id,mime:doc.mime});
 need((await post(a,rp+'/'+doc.id+'/retirar',{})).estado===3,'RETURN_EVIDENCE_RETIRE');
 result.return=true;step('SYNTHETIC_RETURN_SERIAL');
}
async function cancelarTraslado(a){
 const t=a.t,p=a.events[1].partidaId;
 const trf=await post(a,'/api/transferencias-inventario',{almacenOrigenId:t['1'].almacen,almacenDestinoId:t['2'].almacen,observaciones:mark,detalles:[{productoVarianteId:t.variante,ubicacionOrigenId:t['1'].ubicacion,ubicacionDestinoId:t['2'].ubicacion,cantidadSolicitada:1}]});
 const path='/api/transferencias-inventario/'+trf.id,d=trf.detalles[0].id;
 await post(a,path+'/solicitar',{});await post(a,path+'/aprobar',{detalles:[{detalleId:d,cantidadAprobada:1}]});
 await post(a,path+'/despachar',{detalles:[{detalleId:d,cantidadDespachada:1,partidasSerieIds:[p]}]});
 need((await post(a,path+'/cancelar',{motivo:mark+' cancelación de control'})).estado==='Cancelada','TRANSFER_CANCEL');
 need((await post(a,path+'/cancelar',{motivo:mark+' cancelación de control'})).estado==='Cancelada','TRANSFER_CANCEL_RETRY');
 const g=await get(a,base(t,t.series[1]));need(g.eventos.map(x=>x.etapa).join(',')==='1,13,15'&&g.eventos.slice(1).every(x=>x.transferenciaId===trf.id),'CANCEL_HISTORY');
 need((await position(a,'1')).some(x=>x.id===p&&x.disponible===1),'CANCEL_ORIGIN');
 result.cancel=true;step('TRANSFER_CANCEL_EXACT');
}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),h=Buffer.alloc(4),f=Buffer.alloc(4);h.writeUInt32BE(data.length);f.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,f]);}
function png(){const w=160,h=160,i=Buffer.alloc(13);i.writeUInt32BE(w);i.writeUInt32BE(h,4);i[8]=8;i[9]=2;const raw=Buffer.alloc(h*(1+w*3));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(w*3+1)+1+x*3;raw[p]=55;raw[p+1]=120;raw[p+2]=200;}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',i),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
function pdf(){const lines=['%PDF-1.4\n'];const offsets=[0];const stream='BT /F1 12 Tf 30 100 Td (QA synthetic unit evidence) Tj ET\n';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];for(let i=0;i<objects.length;i++){offsets.push(lines.join('').length);lines.push((i+1)+' 0 obj\n'+objects[i]+'\nendobj\n');}const x=lines.join('').length;lines.push('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n');return Buffer.from(lines.join(''));}
const id=()=>randomUUID().replace(/-/g,'');
function form(e,mime,bytes,name,type=1,days=0,i=id()){const p=new FormData();p.append('Id',i);p.append('EventoId',String(e));p.append('Tipo',String(type));p.append('RetencionDias',String(days));p.append('Archivo',new File([bytes],name,{type:mime}));return p;}
async function capturar(page,name,w){
 await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
 const good=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');c.font='24px "Material Icons"';return [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded')&&c.measureText('folder_open').width<28&&document.documentElement.scrollWidth-innerWidth<=2;});
 need(good,'VISUAL_FONT_OR_OVERFLOW');
 await page.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);await page.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});result.visual++;
}
async function openUI(a,w,expectEmpty=true){
 const p=a.p;await p.setViewportSize({width:w,height:900});
 await p.reload({waitUntil:'domcontentloaded'});
 const open=p.getByRole('button',{name:'Abrir expediente privado de unidad',exact:true}).first();await open.waitFor({timeout:60000});await open.click();
 const box=p.locator('app-serie-expediente');await box.getByLabel('Evento documentado',{exact:true}).waitFor({timeout:60000});await box.getByLabel('Evento documentado',{exact:true}).click();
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
  await deny(aa,'POST',ep(pa,ea),form(ea,'image/png',png(),'invalid-retention.png',1,-1));
  const anon=await fetch(ADMIN+pa,{redirect:'manual'});need([401,403].includes(anon.status),'ANONYMOUS');result.negative++;
  await deny(bb,'POST',ep(pb,eb),form(eb,'application/pdf',Buffer.from('%PDF-1.4\n/JavaScript (x)\n%%EOF'),'active.pdf'));
  step('NEGATIVES_ORIGIN');
  // Real mobile form with exact source, immutable metadata, safe image preview.
  const box=await openUI(aa,320);
  await box.getByLabel('Tipo de evidencia').click();await aa.p.getByRole('option',{name:'Condición',exact:true}).click();
  await box.getByLabel('Retención mínima (días)').fill('0');
  await box.getByLabel('Archivo de evidencia').setInputFiles({name:'equipo.png',mimeType:'image/png',buffer:png()});
  const wait=aa.p.waitForResponse(r=>new URL(r.url()).pathname===ep(pa,ea)&&r.request().method()==='POST',{timeout:60000});
  await box.getByRole('button',{name:'Registrar evidencia',exact:true}).click();
  await aa.p.getByRole('button',{name:'Confirmar evidencia',exact:true}).click();const doc=await data(await wait);
  need(doc.eventoId===ea&&doc.estado===1&&doc.responsableUsuarioId===aa.t.usuario&&doc.recepcionId===aa.recepcion&&doc.retencionDias===0,'A_META');
  result.objects.push({empresa:aa.t.empresa,variante:aa.t.variante,serie:aa.t.series[0],evento:ea,id:doc.id,mime:doc.mime});
  await box.getByRole('button',{name:'Ver fotografía privada',exact:true}).waitFor({timeout:60000});await box.getByRole('button',{name:'Ver fotografía privada',exact:true}).click();
  await aa.p.waitForFunction(()=>{const img=document.querySelector('app-serie-expediente img');return img?.complete&&img?.naturalWidth>0});
  await capturar(aa.p,'A-mobile',320);step('A_IMAGE_VISUAL');
  // PDF attachment is served with no-store and attachment (never inline).
  const original=pdf(),pdfdoc=await post(bb,ep(pb,eb),form(eb,'application/pdf',original,'anexo.pdf',4,0));
  need(pdfdoc.eventoId===eb&&pdfdoc.estado===1&&pdfdoc.mime==='application/pdf'&&pdfdoc.bytes===original.length,'B_META');
  result.objects.push({empresa:bb.t.empresa,variante:bb.t.variante,serie:bb.t.series[0],evento:eb,id:pdfdoc.id,mime:pdfdoc.mime});
  const bBox=await openUI(bb,1280,false);need(await bBox.getByRole('button',{name:'Ver fotografía privada',exact:true}).count()===0,'PDF_INLINE_UI');await capturar(bb.p,'B-desktop',1280);
  const download=await req(bb,'GET',ep(pb,eb)+'/'+pdfdoc.id+'/archivo');need(/attachment/i.test(download.headers()['content-disposition']||'')&&/no-store/i.test(download.headers()['cache-control']||'')&&(await download.body()).equals(original),'PDF_PRIVATE');
  await deny(aa,'GET',ep(pa,ea)+'/'+pdfdoc.id+'/archivo');
  await deny(bb,'GET',ep(pa,ea)+'/'+doc.id+'/archivo');
  const aaRead=await get(aa,pa+'?eventoId='+ea),bRead=await get(bb,pb+'?eventoId='+eb),rRead=await get(reader,pa+'?eventoId='+ea);
  need(aaRead.evidencias.length===1&&bRead.evidencias.length===1&&rRead.evidencias.length===1&&rRead.puedeAnexar===false&&rRead.puedeRetirar===false,'OWNER_READ');
  need((await get(aa,base(aa.t,aa.t.series[1])+'?eventoId='+eh)).evidencias.length===0,'SIBLING_DISTINCT');
  const rBox=await openUI(reader,1280,false);need(await rBox.getByRole('button',{name:'Registrar evidencia',exact:true}).count()===0&&await rBox.getByRole('button',{name:'Retirar evidencia',exact:true}).count()===0,'READER_UI');await capturar(reader.p,'reader-desktop',1280);
  await deny(reader,'POST',ep(pa,ea)+'/'+doc.id+'/retirar',{});
  const aBlob=await req(reader,'GET',ep(pa,ea)+'/'+doc.id+'/archivo');need(/attachment/i.test(aBlob.headers()['content-disposition']||'')&&/image\//.test(aBlob.headers()['content-type']||''),'IMAGE_PRIVATE');
  need(await snapshot(aa)===sa&&await snapshot(bb)===sb,'STOCK_KARDEX_CHANGED');result.unchanged=true;step('STOCK_KARDEX_UNCHANGED');
  for(const [a,p,e,d] of [[aa,pa,ea,doc],[bb,pb,eb,pdfdoc]]){
    const retired=await post(a,ep(p,e)+'/'+d.id+'/retirar',{});need(retired.estado===3&&retired.id===d.id&&retired.fechaRegistroUtc===d.fechaRegistroUtc&&retired.retenerHastaUtc===d.retenerHastaUtc,'IMMUTABLE_HISTORY');
    await deny(a,'GET',ep(p,e)+'/'+d.id+'/archivo');const history=await get(a,p+'?eventoId='+e);need(history.evidencias.length===1&&history.evidencias[0].estado===3,'HISTORY_RECORD');
  }
  result.retired=true;need(await snapshot(aa)===sa&&await snapshot(bb)===sb,'RETIRE_CHANGED_STOCK');
  await transferir(aa,bb);await venderYDevolver(aa,reader);await cancelarTraslado(aa);
  const history=await get(aa,pa+'?eventoId='+ea);need(history.evidencias.length===1&&history.evidencias[0].estado===3&&history.evidencias[0].id===doc.id,'HISTORY_AFTER_TRANSFER_SALE_RETURN');need(await snapshot(bb)===sb,'B_UNCHANGED_AFTER_A');await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY04_FAIL '+checkpoint+' '+stage(e));process.exitCode=1}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
