'use strict';
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const sha='d56eab9678df5347f9142180e42515db615674b2';
const mark='QA PHY09 TEMP 20261229J',prefix='qa.phy09.20261229j.';
const out=process.env.PHY09_EVIDENCE||'phy09-evidence',secret=JSON.parse(process.env.QA_PHY09_EPHEMERAL||'{}'),f=secret.fixture||{},pw=secret.passwords||{};
const result={sha,preflight:false,postflight:false,auth:0,negative:0,visual:0,history:false,pagination:false,readerDenied:false,reparent:false};
let stage='SETUP';const step=x=>{stage=x;console.log('QA_PHY09_STEP '+x)};
function need(x,label){if(!x)throw Error(label)}
const pos=x=>Number.isSafeInteger(x)&&x>0;
need(f.A&&f.B&&f.A.empresa!==f.B.empresa&&pos(f.A.reader),'FIXTURE');
for(const x of [f.A,f.B])need(['empresa','usuario','P','C','producto','variant','wW'].every(k=>pos(x[k]))&&x.P!==x.C,'FIXTURE_IDS');
need(['S','G','D','wD','transfer'].every(k=>pos(f.A[k])),'A_FIXTURE');
need(['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'FIXTURE_SECRET');
const locs=new Set([f.A.P,f.A.C,f.A.G,f.A.S,f.A.D,f.B.P,f.B.C]),tenants=new Set([f.A.empresa,f.B.empresa]);
mkdirSync(out,{recursive:true});
async function health(){
 step('HEALTH');
 const o={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(55000)};
 const r=await fetch(RENDER+'/health/ready',o);need(r.status===200,'RENDER_HTTP');const j=await r.json();need(j.status==='ready'&&j.database==='connected','DB_READY');
 const a=await fetch(ADMIN+'/api/health',o);need(a.status===200&&a.headers.get('x-solqaryn-environment')==='QA'&&a.headers.get('x-solqaryn-backend-commit')===sha&&a.headers.get('x-solqaryn-frontend-commit')===sha,'EXACT_RUNTIME');
 const p=await fetch(PUBLIC+'/cotizaciones',o);need(p.status===404,'PUBLIC_BOUNDARY');
}
async function body(r){need([200,201].includes(r.status()),'HTTP_'+r.status());const a=await r.json();need(a.success===true,'ENVELOPE');return a.data}
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
async function login(browser,k){
 const t=k==='companyB'?f.B:f.A,ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},acceptDownloads:false});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){const css=(u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&rq.resourceType()==='stylesheet'),font=u.origin==='https://fonts.gstatic.com'&&u.pathname.startsWith('/s/')&&rq.resourceType()==='font';if(m!=='GET'||(!css&&!font))return rt.abort();const h=rq.headers();for(const x of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[x];return rt.continue({headers:h})}
  return ['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&authPaths.has(u.pathname))?rt.continue():rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(55000);step(k+'_LOGIN');
 await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const prom=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST');
 await p.locator('form button[type="submit"]').click();const log=await body(await prom);need(log.nombreUsuario===prefix+k&&!log.sesionPlataforma&&log.empresaEntradaId===t.empresa,'LOGIN_SCOPE');
 await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login');
 const get=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/categorias'&&r.request().method()==='GET');
 await p.goto('/categorias',{waitUntil:'domcontentloaded'});const res=await get;const records=await body(res);need(Array.isArray(records)&&records.length===1&&records[0].nombre===mark+' CATEGORIA '+(k==='companyB'?'B':'A'),'CATEGORY_SCOPE');
 const h=await res.request().allHeaders();need(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===String(t.empresa),'AUTHORITY');
 result.auth++;step(k+'_AUTH');
 return {k,t,ctx,p,headers:{...Object.fromEntries(Object.entries(h).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/categorias'}};
}
function requestScope(path,m){
 const u=new URL(path,ADMIN),q=u.pathname.split('/').filter(Boolean);need(u.origin===ADMIN&&q[0]==='api','PATH');
 if(q[1]==='historial-comercial')return m==='GET'&&q[2]==='ubicaciones-almacen'&&locs.has(+q[3])&&q[4]==='empresas'&&tenants.has(+q[5])&&(!q[6]||['existencias','transferencias','movimientos','compras'].includes(q[6]))&&q.length<=7;
 if(q[1]==='ubicaciones-almacen')return ['GET','PUT'].includes(m)&&q.length===3&&locs.has(+q[2]);
 return false;
}
async function req(a,m,path,value,expected=[200]){
 need(requestScope(path,m),'REQUEST_SCOPE');
 if(m==='PUT')need(a.k==='companyA'&&path==='/api/ubicaciones-almacen/'+f.A.C&&value.almacenId===f.A.wW&&value.ubicacionPadreId===f.A.S,'WRITE_SCOPE');
 const o={method:m,headers:a.headers,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(value!==undefined)o.data=value;
 const r=await a.ctx.request.fetch(ADMIN+path,o);
 need(expected.includes(r.status()),m+'_HTTP_'+r.status());if(expected.some(x=>x>=400)){result.negative++;return r.status()}
 need((r.headers()['cache-control']||'').includes('no-store')||!path.includes('/historial-comercial/'),'PRIVATE_CACHE');
 return body(r);
}
const histPath=(t,c,source='existencias')=>'/api/historial-comercial/ubicaciones-almacen/'+c+'/empresas/'+t.empresa+(source?'/'+source:'');
async function hist(a,c,source='existencias',mode='exacto',size=20,page=1){
 const x=await req(a,'GET',histPath(a.t,c,source)+'?pagina='+page+'&tamanoPagina='+size+(mode==='exacto'?'':'&alcanceUbicacion='+mode));
 need(x.alcanceUbicacion===mode&&x.pagina===page&&x.tamanoPagina===size&&Array.isArray(x.items)&&x.items.every(v=>v.importe==null)&&new Set(x.items.map(v=>v.id)).size===x.items.length,'HISTORY_CONTRACT');
 need(mode==='exacto'?x.jerarquiaConsultadaUtc==null:typeof x.jerarquiaConsultadaUtc==='string'&&Number.isFinite(Date.parse(x.jerarquiaConsultadaUtc)),'TIMESTAMP');
 return x;
}
function stock(x,loc,qty){need(x.items.length===loc.length&&x.items.reduce((a,v)=>a+v.cantidad,0)===qty&&x.items.every(v=>loc.includes(v.ubicacionId)),'STOCK_SCOPE')}
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
async function visual(a,tag,all){
 const p=a.p,t=a.t,k=a.k;step(k+'_UI');
 await p.goto('/ubicaciones-almacen',{waitUntil:'domcontentloaded'});
 const name=mark+' UBICACION '+(k==='companyB'?'B':'A')+tag;
 await p.getByRole('button',{name:'Ver '+name,exact:true}).click();
 await p.getByRole('button',{name:'Historial comercial',exact:true}).click();
 const d=p.getByRole('dialog').filter({has:p.getByRole('heading',{name:'Historial comercial',exact:true})});await d.waitFor({state:'visible'});
 const selection=d.getByLabel('Alcance de ubicación',{exact:true});await selection.waitFor({state:'visible'});need(await selection.inputValue()==='exacto','DEFAULT_EXACT');
 const root=histPath(t,t[tag],'existencias');
 const rr=p.waitForResponse(r=>new URL(r.url()).pathname===root&&new URL(r.url()).searchParams.get('alcanceUbicacion')==='descendientes'&&r.status()===200);
 await selection.selectOption('descendientes');const info=await body(await rr);stock(info,k==='companyB'?[t.P,t.C]:[t.S,t.C,t.G],k==='companyB'?36:23);
 await d.getByText(/Jerarquía consultada:/).waitFor({state:'visible'});
 for(const w of all?widths:[390]){
  await p.setViewportSize({width:w,height:900});
  need(await d.evaluate(el=>el.scrollWidth-el.clientWidth<=2),'DIALOG_OVERFLOW');
  need(await selection.isVisible()&&await selection.isEnabled(),'MODE_ACCESSIBLE');
  await d.screenshot({path:out+'/'+k+'-'+w+'.png'});result.visual++;
 }
 await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
}
(async()=>{let browser;
 try{
  await health();result.preflight=true;browser=await chromium.launch({headless:true});
  const A=await login(browser,'companyA'),B=await login(browser,'companyB'),R=await login(browser,'readerA'),a=f.A,b=f.B;
  step('EXACT_TREE_AB');stock(await hist(A,a.P),[a.P],3);stock(await hist(A,a.P,'existencias','descendientes'),[a.P,a.C,a.G],15);
  stock(await hist(B,b.P),[b.P],17);stock(await hist(B,b.P,'existencias','descendientes'),[b.P,b.C],36);
  need((await hist(A,a.P,'transferencias','exacto')).items[0].id===a.transfer,'TRANSFER_EXACT');
  for(const location of [a.P,a.D]){const t=await hist(A,location,'transferencias','descendientes');need(t.items.length===1&&t.items[0].id===a.transfer&&t.items[0].estado==='Borrador','TRANSFER_DEDUP')}
  need((await hist(B,b.P,'transferencias','descendientes')).items.length===0,'TRANSFER_AB');
  need((await hist(A,a.P,'movimientos','descendientes')).items.length===0,'NO_MUTATION');
  const p1=await hist(A,a.P,'existencias','descendientes',1,1),p2=await hist(A,a.P,'existencias','descendientes',1,2),p3=await hist(A,a.P,'existencias','descendientes',1,3);
  need(p1.hayMas&&p2.hayMas&&!p3.hayMas&&new Set([p1,p2,p3].map(x=>x.items[0].id)).size===3,'PAGINATION');result.pagination=true;
  step('SECURITY');
  const ca=await req(A,'GET',histPath(a,a.P,'')),cr=await req(R,'GET',histPath(a,a.P,''));need(ca.puedeDescendientes&&!cr.puedeDescendientes&&!cr.fuentes.some(x=>x.codigo==='compras'),'CATALOG_SCOPE');
  stock(await hist(R,a.P),[a.P],3);
  await req(R,'GET',histPath(a,a.P)+'?alcanceUbicacion=descendientes',undefined,[403]);result.readerDenied=true;
  await req(A,'GET',histPath(b,b.P)+'?alcanceUbicacion=descendientes',undefined,[403,404]);
  await req(A,'GET',histPath(a,b.P)+'?alcanceUbicacion=descendientes',undefined,[403,404]);
  await req(B,'GET',histPath(b,a.P)+'?alcanceUbicacion=descendientes',undefined,[403,404]);
  await req(A,'GET',histPath(a,a.P)+'?alcanceUbicacion=invalido',undefined,[400,422]);
  await req(R,'GET',histPath(a,a.P,'compras'),undefined,[403]);
  step('REPARENT');
  const path='/api/ubicaciones-almacen/'+a.C,old=await req(A,'GET',path);
  need(old.ubicacionPadreId===a.P&&old.almacenId===a.wW,'BEFORE');
  const moved=await req(A,'PUT',path,{almacenId:a.wW,ubicacionPadreId:a.S,codigo:old.codigo,nombre:old.nombre,tipo:old.tipo});
  need(moved.ubicacionPadreId===a.S&&moved.id===a.C,'REPARENT');
  stock(await hist(A,a.P,'existencias','descendientes'),[a.P],3);stock(await hist(A,a.S,'existencias','descendientes'),[a.S,a.C,a.G],23);
  stock(await hist(B,b.P,'existencias','descendientes'),[b.P,b.C],36);
  for(const location of [a.P,a.G,a.S,a.D]){const t=await hist(A,location,'transferencias',location===a.S?'descendientes':'exacto');need(t.items.length===1&&t.items[0].id===a.transfer,'HISTORY_PRESERVED')}
  result.reparent=true;result.history=true;
  await visual(A,'S',true);await visual(B,'P',false);
  await health();result.postflight=true;step('PASS');
 }catch(e){console.log('QA_PHY09_FAILED '+stage+' '+String(e.message).split('\n')[0].replace(/[^A-Za-z0-9_ -]/g,''));process.exitCode=1}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));console.log('QA_PHY09_RESULT '+JSON.stringify(result))}
})();
