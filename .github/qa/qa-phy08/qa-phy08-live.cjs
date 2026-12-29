'use strict';
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const sha='84fc40c46c4c710de1de2af5778aab885f00d3fe';
const mark='QA PHY08 TEMP 20261229H',prefix='qa.phy08.20261229h.';
const out=process.env.PHY08_EVIDENCE||'phy08-evidence',secret=JSON.parse(process.env.QA_PHY08_EPHEMERAL||'{}'),f=secret.fixture||{},pw=secret.passwords||{};
const result={sha,preflight:false,postflight:false,auth:0,negative:0,quotesA:0,quotesB:0,visual:0,history:false,pagination:false,readerDenied:false};
let stage='SETUP';const step=x=>{stage=x;console.log('QA_PHY08_STEP '+x)};
function need(x,label){if(!x)throw Error(label)}
const pos=x=>Number.isSafeInteger(x)&&x>0;
need(f.A&&f.B&&f.A.empresa!==f.B.empresa&&pos(f.A.reader),'FIXTURE');
for(const x of [f.A,f.B])need(['empresa','usuario','x','y','producto','variant','cliente'].every(k=>pos(x[k]))&&x.x!==x.y,'FIXTURE_IDS');
need(['companyA','companyB','readerA'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'FIXTURE_SECRET');
const cats=new Set([f.A.x,f.A.y,f.B.x,f.B.y]),tenants=new Set([f.A.empresa,f.B.empresa]),products=new Set([f.A.producto,f.B.producto]),quotes=new Set();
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
 await p.goto('/categorias',{waitUntil:'domcontentloaded'});const res=await get;const records=await body(res);need(Array.isArray(records)&&records.length===2&&records.every(c=>[t.x,t.y].includes(c.id)),'CATEGORY_SCOPE');
 const h=await res.request().allHeaders();need(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===String(t.empresa),'AUTHORITY');
 result.auth++;step(k+'_AUTH');
 return {k,t,ctx,p,headers:{...Object.fromEntries(Object.entries(h).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/categorias'}};
}
function requestScope(path,m){
 const u=new URL(path,ADMIN),q=u.pathname.split('/').filter(Boolean);need(u.origin===ADMIN&&q[0]==='api','PATH');
 if(q[1]==='historial-comercial')return m==='GET'&&q[2]==='categorias'&&cats.has(+q[3])&&q[4]==='empresas'&&tenants.has(+q[5])&&(!q[6]||['cotizaciones','existencias'].includes(q[6]))&&q.length<=7;
 if(q[1]==='productos')return ['GET','PUT'].includes(m)&&products.has(+q[2])&&q.length===3;
 if(q[1]==='cotizaciones')return m==='POST'&&q.length===2||m==='GET'&&quotes.has(+q[2])&&q.length===3;
 return false;
}
async function req(a,m,path,value,expected=[200,201],multipart=false){
 need(requestScope(path,m),'REQUEST_SCOPE');
 if(m==='PUT')need(a.k==='companyA'&&path==='/api/productos/'+f.A.producto&&value.CategoriaId===String(f.A.y),'WRITE_SCOPE');
 if(m==='POST')need(a.k==='companyA'||a.k==='companyB','WRITE_SCOPE');
 const h={...a.headers};const o={method:m,headers:h,timeout:60000,failOnStatusCode:false,maxRedirects:0};
 if(multipart){delete h['content-type'];o.multipart=value}else if(value!==undefined)o.data=value;
 const r=await a.ctx.request.fetch(ADMIN+path,o);
 need(expected.includes(r.status()),m+'_HTTP_'+r.status());if(expected.some(x=>x>=400)){result.negative++;return r.status()}
 need((r.headers()['cache-control']||'').includes('no-store')||!path.includes('/historial-comercial/'),'PRIVATE_CACHE');
 return body(r);
}
const histPath=(t,c,source='cotizaciones')=>'/api/historial-comercial/categorias/'+c+'/empresas/'+t.empresa+(source?'/'+source:'');
async function hist(a,c,mode='actual',size=20,page=1){
 const x=await req(a,'GET',histPath(a.t,c)+'?pagina='+page+'&tamanoPagina='+size+'&modoCategoria='+mode);
 need(x.modoCategoria===mode&&x.pagina===page&&x.tamanoPagina===size&&Array.isArray(x.items)&&x.items.every(v=>v.importe==null)&&new Set(x.items.map(v=>v.id)).size===x.items.length,'HISTORY_CONTRACT');return x;
}
const expectIds=(x,ids)=>need(JSON.stringify(x.items.map(y=>y.id).sort((a,b)=>a-b))===JSON.stringify([...ids].sort((a,b)=>a-b)),'HISTORY_IDS');
async function quote(a,n){
 const t=a.t,detalles=Array.from({length:n},()=>({productoId:t.producto,productoVarianteId:t.variant,cantidad:1,precioUnitario:12}));
 const q=await req(a,'POST','/api/cotizaciones',{clienteId:t.cliente,observaciones:mark,detalles});
 need(pos(q.id)&&q.clienteId===t.cliente&&q.total===12*n&&q.detalles.length===n&&q.detalles.every(d=>d.productoId===t.producto&&d.productoVarianteId===t.variant&&d.precioUnitario===12),'QUOTE_WRITE');
 quotes.add(q.id);return q;
}
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
async function visual(a,c,doc,mode,all){
 const p=a.p,t=a.t,k=a.k;step(k+'_UI');
 await p.goto('/categorias',{waitUntil:'domcontentloaded'});
 const name=mark+' CATEGORIA '+(k==='companyB'?'B':'A')+(c===t.x?'X':'Y');
 await p.getByRole('button',{name:'Ver '+name,exact:true}).click();
 await p.getByRole('button',{name:'Historial comercial',exact:true}).click();
 const d=p.getByRole('dialog').filter({has:p.getByRole('heading',{name:'Historial comercial',exact:true})});await d.waitFor({state:'visible'});
 const root=histPath(t,c);
 const response=p.waitForResponse(r=>new URL(r.url()).pathname===root&&r.status()===200);
 await d.getByLabel('Fuente del historial',{exact:true}).selectOption('cotizaciones');await response;
 const selection=d.getByLabel('Clasificación de categoría',{exact:true});
 if(mode!=='actual'){
  const rr=p.waitForResponse(r=>new URL(r.url()).pathname===root&&new URL(r.url()).searchParams.get('modoCategoria')===mode&&r.status()===200);await selection.selectOption(mode);const info=await body(await rr);expectIds(info,[doc]);
 }
 await d.getByRole('link',{name:'Ver documento de origen #'+doc,exact:true}).waitFor({state:'visible'});
 need((await d.getByRole('link',{name:'Ver documento de origen #'+doc,exact:true}).getAttribute('href'))==='/cotizaciones/'+doc,'DOCUMENT_ROUTE');
 for(const w of all?widths:[390]){
  await p.setViewportSize({width:w,height:900});
  need(await d.evaluate(el=>el.scrollWidth-el.clientWidth<=2),'DIALOG_OVERFLOW');
  need(await selection.isVisible()&&await selection.isEnabled(),'MODE_ACCESSIBLE');
  await d.screenshot({path:out+'/'+k+'-'+mode+'-'+w+'.png'});result.visual++;
 }
 await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
}
(async()=>{let browser;
 try{
  await health();result.preflight=true;
  browser=await chromium.launch({headless:true});
  const A=await login(browser,'companyA'),B=await login(browser,'companyB'),R=await login(browser,'readerA');
  step('QUOTE_X_A_B');
  const ax=await quote(A,2),bx=await quote(B,1);result.quotesA++;result.quotesB++;
  expectIds(await hist(A,f.A.x,'origen'),[ax.id]);expectIds(await hist(B,f.B.x,'origen'),[bx.id]);expectIds(await hist(A,f.A.x,'actual'),[ax.id]);
  step('REASSIGN_A');
  const p=await req(A,'PUT','/api/productos/'+f.A.producto,{Nombre:mark+' PRODUCTO A',CategoriaId:String(f.A.y),Cantidad:'0',Costo:'10',Precio:'12',UmbralStockBajo:'0',TipoInventario:'1'},[200],true);
  need(p.id===f.A.producto&&p.categoriaId===f.A.y,'CATEGORY_CHANGED');
  const after=await req(A,'GET','/api/productos/'+f.A.producto);need(after.categoriaId===f.A.y,'CATEGORY_READBACK');
  need((await req(B,'GET','/api/productos/'+f.B.producto)).categoriaId===f.B.x,'CROSS_CATEGORY');
  const ay=await quote(A,1);result.quotesA++;
  step('HISTORICAL_CONCILIATION');
  expectIds(await hist(A,f.A.x,'actual'),[]);expectIds(await hist(A,f.A.x,'origen'),[ax.id]);
  expectIds(await hist(A,f.A.y,'actual'),[ax.id,ay.id]);expectIds(await hist(A,f.A.y,'origen'),[ay.id]);
  expectIds(await hist(A,f.A.y,'no-determinable'),[]);expectIds(await hist(B,f.B.x,'actual'),[bx.id]);expectIds(await hist(B,f.B.x,'origen'),[bx.id]);
  need((await req(A,'GET','/api/cotizaciones/'+ax.id)).total===24,'ORIGINAL_QUOTE_READBACK');
  need((await req(A,'GET','/api/cotizaciones/'+ay.id)).total===12,'NEW_QUOTE_READBACK');
  result.history=true;
  const page1=await hist(A,f.A.y,'actual',1,1),page2=await hist(A,f.A.y,'actual',1,2);
  need(page1.hayMas&&!page2.hayMas&&page1.items.length===1&&page2.items.length===1&&page1.items[0].id!==page2.items[0].id,'PAGINATION');result.pagination=true;
  step('SECURITY');
  const catalog=await req(R,'GET',histPath(f.A,f.A.x,''));need(!catalog.fuentes.some(x=>x.codigo==='cotizaciones'),'SOURCE_CATALOG_LEAK');
  await req(R,'GET',histPath(f.A,f.A.x)+'?modoCategoria=origen',undefined,[403]);result.readerDenied=true;
  await req(A,'GET',histPath(f.B,f.B.x)+'?modoCategoria=origen',undefined,[403,404]);
  await req(A,'GET',histPath(f.A,f.B.x)+'?modoCategoria=origen',undefined,[403,404]);
  await req(B,'GET',histPath(f.B,f.A.x)+'?modoCategoria=origen',undefined,[403,404]);
  await req(A,'GET',histPath(f.A,f.A.x,'existencias')+'?modoCategoria=origen',undefined,[400,422]);
  await req(A,'GET',histPath(f.A,f.A.x)+'?modoCategoria=no-valido',undefined,[400,422]);
  await visual(A,f.A.x,ax.id,'origen',true);
  await visual(B,f.B.x,bx.id,'actual',false);
  await health();result.postflight=true;step('PASS');console.log('QA_PHY08_LIVE=PASS');
 }catch(e){const msg=String(e?.message||'');console.log('QA_PHY08_FAIL '+stage+' '+(/^[A-Z0-9_]+$/.test(msg)?msg:/Timeout/i.test(msg)?'TIMEOUT':'ASSERTION'));process.exitCode=1;}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
