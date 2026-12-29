'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync,readFileSync}=require('node:fs');
const {randomUUID,createHash}=require('node:crypto');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const sha=process.env.PHY10_SHA,out=process.env.PHY10_EVIDENCE||'phy10-evidence',secret=JSON.parse(process.env.QA_PHY10_EPHEMERAL||'{}'),f=secret.fixture||{},pw=secret.passwords||{};
const mark='QA PHY10 TEMP 20261229K',prefix='qa.phy10.20261229k.',result={sha,preflight:false,postflight:false,auth:0,negative:0,visual:0,readCash:false,readAssets:false,pagination:false,readerDenied:false,documentRetired:false,downloadVerified:false};
let stage='SETUP';const step=x=>{stage=x;console.log('QA_PHY10_STEP '+x)};const need=(x,l)=>{if(!x)throw Error(l)},pos=x=>Number.isSafeInteger(x)&&x>0;
need(/^[0-9a-f]{40}$/.test(sha)&&f.A&&f.B&&f.A.empresa!==f.B.empresa&&pos(f.A.reader),'FIXTURE');
for(const t of [f.A,f.B])need(['empresa','usuario','caja','activo'].every(k=>pos(t[k]))&&pos(t['1'].ubicacion)&&pos(t['2'].ubicacion),'SCOPE');
need(['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'SECRET');
const tenants=new Set([f.A.empresa,f.B.empresa]),cashIds=new Set([f.A.caja,f.B.caja]),assets=new Set([f.A.activo,f.B.activo]);
const cashSources=['sesiones-caja','movimientos-caja'],assetSources=['eventos-activo','mantenimiento-activo','compra-activo','eventos-contables-activo','asientos-activo','evidencias-activo'];
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']),docIds=new Set();
mkdirSync(out,{recursive:true});
async function health(){step('HEALTH');const o={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(55000)};
 const r=await fetch(RENDER+'/health/ready',o);need(r.status===200,'RENDER_HTTP');const j=await r.json();need(j.status==='ready'&&j.database==='connected','DB_READY');
 const a=await fetch(ADMIN+'/api/health',o);need(a.status===200&&a.headers.get('x-solqaryn-environment')==='QA'&&a.headers.get('x-solqaryn-backend-commit')===sha&&a.headers.get('x-solqaryn-frontend-commit')===sha,'EXACT_RUNTIME');
 need((await fetch(PUBLIC+'/activos-fijos',o)).status===404,'PUBLIC_BOUNDARY');
}
async function data(r){need([200,201].includes(r.status()),'HTTP_'+r.status());const j=await r.json();need(j.success===true,'API_CONTRACT');return j.data}
const base=t=>'/api/empresas/'+t.empresa+'/activos-fijos',docPath=t=>'/api/activos-fijos/'+t.activo+'/documentos/empresas/'+t.empresa;
const evPath=t=>base(t)+'/'+t.activo+'/ciclo/eventos',histPath=(tipo,id,empresa,fuente='')=>'/api/historial-comercial/'+tipo+'/'+id+'/empresas/'+empresa+(fuente?'/'+fuente:'');
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A,ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},acceptDownloads:true});
 await ctx.route('**/*',async rt=>{const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&rq.resourceType()==='stylesheet',font=u.origin==='https://fonts.gstatic.com'&&u.pathname.startsWith('/s/')&&rq.resourceType()==='font';if(m!=='GET'||(!css&&!font))return rt.abort();const h=rq.headers();for(const key of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[key];return rt.continue({headers:h})}
  return ['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&authPaths.has(u.pathname))?rt.continue():rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);step(k+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const auth=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST');await p.locator('form button[type="submit"]').click();
 const l=await data(await auth);need(l.nombreUsuario===prefix+k&&!l.sesionPlataforma&&l.empresaEntradaId===t.empresa,'LOGIN_SCOPE');await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login');
 const pr=p.waitForResponse(r=>new URL(r.url()).pathname===base(t)&&r.request().method()==='GET');await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});const res=await pr;const page=await data(res);
 need(Array.isArray(page.items)&&page.items.length===1&&page.items[0].id===t.activo&&page.items[0].empresaId===t.empresa,'ASSET_SCOPE');
 const h=await res.request().allHeaders();need(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===String(t.empresa),'AUTH_HEADER');
 result.auth++;step(k+'_AUTH');return {k,t,p,ctx,headers:{...Object.fromEntries(Object.entries(h).filter(([key])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(key))),origin:ADMIN,referer:ADMIN+'/activos-fijos'}};
}
function scope(a,m,u,b){
 const q=u.pathname.split('/').filter(Boolean);
 if(u.origin!==ADMIN||q[0]!=='api')return false;
 if(q[1]==='historial-comercial')return m==='GET'&&tenants.has(+q[5])&&q[4]==='empresas'&&q.length<=7&&((q[2]==='cajas'&&cashIds.has(+q[3])&&(!q[6]||cashSources.includes(q[6])))||(q[2]==='activos-fijos'&&assets.has(+q[3])&&(!q[6]||assetSources.includes(q[6]))));
 if(m==='POST'&&a.k==='companyA')return u.pathname===evPath(a.t)&&(b.tipo===3||b.tipo===7)||u.pathname===docPath(a.t)&&b instanceof FormData||[...docIds].some(id=>u.pathname===docPath(a.t)+'/'+id+'/retirar');
 if(m==='GET')return u.pathname===base(a.t)+'/'+a.t.activo||u.pathname==='/api/cajas/'+a.t.caja||[...docIds].some(id=>u.pathname===docPath(a.t)+'/'+id+'/archivo');
 return false;
}
async function req(a,m,path,b,expected=[200,201]){
 const u=new URL(path,ADMIN);need(scope(a,m,u,b),'PATH_SCOPE');const h={...a.headers},opts={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(b instanceof FormData){delete h['content-type'];opts.multipart=b}else if(b!==undefined)opts.data=b;
 const r=await a.ctx.request.fetch(u.href,opts);need(expected.includes(r.status()),m+'_HTTP_'+r.status());
 if(expected.some(x=>x>=400)){result.negative++;return r.status();}
 if(u.pathname.startsWith('/api/historial-comercial/'))need((r.headers()['cache-control']||'').includes('no-store'),'PRIVATE_CACHE');
 return data(r);
}
async function hist(a,tipo,id,fuente='',params=''){return req(a,'GET',histPath(tipo,id,a.t.empresa,fuente)+(params?'?'+params:''))}
function pdf(){const lines=['%PDF-1.4\n'],offsets=[0],stream='BT /F1 12 Tf 30 100 Td (QA synthetic patrimonial document) Tj ET\n',objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];for(let i=0;i<objects.length;i++){offsets.push(lines.join('').length);lines.push((i+1)+' 0 obj\n'+objects[i]+'\nendobj\n')}const x=lines.join('').length;lines.push('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n');return Buffer.from(lines.join(''))}
const dia=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Tegucigalpa',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),futuro=()=>new Date(Date.now()+30*86400000).toISOString().slice(0,10);
const ev=(version,tipo,fields)=>({operacionId:randomUUID().replaceAll('-',''),version,tipo,fecha:dia(),motivo:'Fixture patrimonial QA',sucursalId:null,almacenId:null,ubicacionAlmacenId:null,custodioUsuarioId:null,condicion:null,garantiaHasta:null,kilometros:null,horas:null,proximaFecha:null,proximosKilometros:null,proximasHoras:null,costo:null,documentoId:null,...fields});
const hash=b=>createHash('sha256').update(b).digest('hex');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
async function visual(a,tipo,full,doc){
 const p=a.p;step(a.k+'_UI_'+tipo);
 if(tipo==='activos-fijos'){
  await p.goto('/activos-fijos',{waitUntil:'domcontentloaded'});await p.getByRole('button',{name:'Consultar activo',exact:true}).click();
 } else {
  await p.goto('/finanzas',{waitUntil:'domcontentloaded'});await p.getByRole('button',{name:'Caja y turnos',exact:true}).click();
  await p.getByLabel('Seleccionar caja',{exact:true}).selectOption(String(a.t.caja));
 }
 await p.getByRole('button',{name:'Historial comercial',exact:true}).click();
 const d=p.getByRole('dialog').filter({has:p.getByRole('heading',{name:'Historial comercial',exact:true})});await d.waitFor({state:'visible'});
 const sel=d.getByLabel('Fuente del historial',{exact:true});await sel.waitFor({state:'visible'});
 if(tipo==='activos-fijos'&&doc){
  const path=histPath(tipo,a.t.activo,a.t.empresa,'evidencias-activo');
  const pr=p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.status()===200);await sel.selectOption('evidencias-activo');await pr;
  const btn=d.getByRole('button',{name:'Descargar evidencia privada',exact:true});await btn.waitFor({state:'visible'});
  const dl=p.waitForEvent('download',{timeout:75000});await btn.click();const obtained=await dl;need(hash(readFileSync(await obtained.path()))===hash(pdf()),'UI_PRIVATE_DOWNLOAD');await obtained.delete();result.downloadVerified=true;
 }
 for(const w of full?widths:[390]){await p.setViewportSize({width:w,height:900});need(await d.evaluate(x=>x.scrollWidth-x.clientWidth<=2),'OVERFLOW');need(await sel.isVisible(),'SOURCE_VISIBLE');await d.screenshot({path:out+'/'+a.k+'-'+tipo+'-'+w+'.png'});result.visual++;}
 await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
}
(async()=>{let browser,docId,A;try{
 await health();result.preflight=true;browser=await chromium.launch({headless:true});
 A=await login(browser,'companyA');const B=await login(browser,'companyB'),R=await login(browser,'readerA'),a=f.A,b=f.B;
 step('FIXTURE_ASSET_SETUP_NO_FINANCIAL_ACTION');const form=new FormData();docId=randomUUID().replaceAll('-','');docIds.add(docId);form.append('Id',docId);form.append('Nombre','Evidencia sintética PHY10');form.append('Tipo','5');form.append('RetencionDias','0');form.append('Archivo',new File([pdf()],'qa.pdf',{type:'application/pdf'}));
 const doc=await req(A,'POST',docPath(a),form);need(doc.estado===1&&doc.id===docId&&doc.empresaId===a.empresa&&doc.activoFijoId===a.activo,'DOC_SCOPE');
 const asset=await req(A,'GET',base(a)+'/'+a.activo);need(asset.id===a.activo&&asset.empresaId===a.empresa,'ASSET');
 let event=await req(A,'POST',evPath(a),ev(asset.version,3,{condicion:2,documentoId:docId}));
 const inspeccion=event.id;event=await req(A,'POST',evPath(a),ev(event.versionResultado,7,{proximaFecha:futuro()}));const mantenimiento=event.id;
 step('READONLY_CASH_AB');const turnos=await hist(A,'cajas',a.caja,'sesiones-caja');need(turnos.items.length===2&&turnos.items.every(x=>x.sucursalId===a['1'].sucursal&&x.ubicacionId===a['1'].ubicacion&&x.importe===25&&x.moneda==null),'HISTORY_CASH_SNAPSHOT');
 const caja=await req(A,'GET','/api/cajas/'+a.caja);need(caja.sucursalId===a['2'].sucursal,'CURRENT_CASH_LOCATION');
 const mov=await hist(A,'cajas',a.caja,'movimientos-caja');need(mov.items.length===2&&mov.items.every(x=>x.importe===5&&x.referencia==null&&x.documentoId>0),'CASH_MOVEMENTS');
 const turnosB=await hist(B,'cajas',b.caja,'sesiones-caja'),movB=await hist(B,'cajas',b.caja,'movimientos-caja');need(turnosB.items.length===1&&turnosB.items[0].importe===50&&movB.items.length===1&&movB.items[0].importe===11,'CASH_AB');
 const page1=await hist(A,'cajas',a.caja,'sesiones-caja','pagina=1&tamanoPagina=1'),page2=await hist(A,'cajas',a.caja,'sesiones-caja','pagina=2&tamanoPagina=1'),fecha=await hist(A,'cajas',a.caja,'sesiones-caja','desde=2026-12-21&hasta=2026-12-21');
 need(page1.hayMas&&!page2.hayMas&&page1.items[0].id!==page2.items[0].id&&fecha.items.length===1,'CASH_PAGINATION');result.pagination=true;result.readCash=true;
 step('READONLY_ASSET_AB');const events=await hist(A,'activos-fijos',a.activo,'eventos-activo');need(events.items.length===2&&events.items.some(x=>x.claveFila===String(inspeccion)&&x.claveDocumento===docId)&&events.items.some(x=>x.claveFila===String(mantenimiento))&&events.items.every(x=>x.fechaSoloDia),'ASSET_EVENTS');
 const maint=await hist(A,'activos-fijos',a.activo,'mantenimiento-activo');need(maint.items.length===1&&maint.items[0].claveFila===String(mantenimiento),'ASSET_MAINTENANCE');
 const evs=await hist(A,'activos-fijos',a.activo,'evidencias-activo');need(evs.items.length===1&&evs.items[0].claveDocumento===docId&&evs.items[0].estado==='Disponible','EVIDENCE_SCOPE');
 for(const fuente of ['compra-activo','eventos-contables-activo','asientos-activo'])need((await hist(A,'activos-fijos',a.activo,fuente)).items.length===0,'EMPTY_FINANCIAL');
 for(const fuente of assetSources)need((await hist(B,'activos-fijos',b.activo,fuente)).items.length===0,'B_EMPTY_SOURCE');
 result.readAssets=true;step('SECURITY');
 const catalogA=await hist(A,'activos-fijos',a.activo),catalogR=await hist(R,'activos-fijos',a.activo);need(catalogA.fuentes.length===6&&catalogR.fuentes.length===1&&catalogR.fuentes[0].codigo==='evidencias-activo','RBAC_CATALOG');
 need((await hist(R,'cajas',a.caja,'sesiones-caja')).items.length===2,'READER_CASH');
 for(const [actor,tipo,id,tenant,source] of [[A,'cajas',b.caja,a.empresa,'sesiones-caja'],[B,'cajas',a.caja,b.empresa,'movimientos-caja'],[A,'activos-fijos',b.activo,a.empresa,'eventos-activo'],[B,'activos-fijos',a.activo,b.empresa,'evidencias-activo'],[A,'activos-fijos',b.activo,b.empresa,'eventos-activo'],[R,'activos-fijos',a.activo,a.empresa,'eventos-activo'],[R,'activos-fijos',a.activo,a.empresa,'asientos-activo'],[R,'activos-fijos',a.activo,a.empresa,'compra-activo']])await req(actor,'GET',histPath(tipo,id,tenant,source),undefined,[403,404]);
 result.readerDenied=true;
 await visual(A,'activos-fijos',true,docId);await visual(A,'cajas',true,null);await visual(B,'activos-fijos',false,null);await visual(B,'cajas',false,null);
 const retired=await req(A,'POST',docPath(a)+'/'+docId+'/retirar',{});need(retired.estado===3,'RETIRE_DOC');result.documentRetired=true;
 const e2=await hist(A,'activos-fijos',a.activo,'eventos-activo');need(e2.items.some(x=>x.claveFila===String(inspeccion)&&x.claveDocumento==null),'IMMUTABLE_EVENT_AFTER_RETIRE');
 await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY10_FAILED '+stage+' '+String(e.message).split('\n')[0].replace(/[^A-Za-z0-9_ -]/g,''));process.exitCode=1}
 finally{if(A&&docId&&!result.documentRetired){try{const d=await req(A,'POST',docPath(f.A)+'/'+docId+'/retirar',{});result.documentRetired=d.estado===3}catch{}}if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));console.log('QA_PHY10_RESULT '+JSON.stringify(result))}
})();
