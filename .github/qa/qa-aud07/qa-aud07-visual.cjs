'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',API='https://solqaryn.onrender.com';
const out=process.env.AUD07_EVIDENCE,secret=JSON.parse(process.env.QA_AUD07_VISUAL||'{}');
const pw=secret.passwords||{},prefix='qa.aud07.visual.20261230c.';
const result={auth:0,views:0,negative:0,documents:[],noMutations:true};let step='prepare';
const must=(v,k)=>{if(!v)throw Error(k)},stage=x=>{step=x;console.log('AUD07_VISUAL_STEP '+x)};
must(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA_ONLY');
must(['readerA','readerB'].every(k=>typeof pw[k]==='string'&&pw[k].length>=24),'SECRETS');
mkdirSync(out,{recursive:true});const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');
const authPaths=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
async function health(){
 const o={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)};
 const r=await fetch(API+'/health/ready',o),j=await r.json();must(r.status===200&&j.status==='ready'&&j.database==='connected','READY');
 const h=await fetch(ADMIN+'/api/health',o);must(h.status===200&&h.headers.get('x-solqaryn-backend-commit')==='cdbc5132ba5b43c5555e81c059b652c852916534'&&h.headers.get('x-solqaryn-frontend-commit')==='7b6b02ebc8be71a0ca56dc01c492e2ba3404c4d8','EXACT_RUNTIME');
}
async function data(r){must(r.status()===200,'HTTP_'+r.status());const x=await r.json();must(x?.success===true&&Object.hasOwn(x,'data'),'API');return x.data;}
async function login(browser,k,empresa){
 const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900},serviceWorkers:'block'});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin!==ADMIN){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons'])&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   if(m!=='GET'||(!css&&!font))return rt.abort();
   const h=rq.headers();for(const k of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[k];return rt.continue({headers:h});
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&authPaths.has(u.pathname))return rt.continue();
  result.noMutations=false;return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);stage(k+'_LOGIN');await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);await p.locator('input[formcontrolname="password"]').fill(pw[k]);
 const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
 await p.locator('form button[type="submit"]').click();const l=await data(await pr);must(l.nombreUsuario===prefix+k&&!l.sesionPlataforma&&l.empresaEntradaId===empresa,'SESSION_SCOPE');
 await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});result.auth++;persist();return{p,ctx};
}
async function document(a,id,state,label,sku,expected){
 stage(label);const path='/api/transferencias-inventario/'+id,p=a.p;
 const pr=p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET',{timeout:60000});
 await p.goto('/inventario/transferencias/'+id,{waitUntil:'domcontentloaded'});
 const resp=await pr,doc=await data(resp);
 must(doc.id===id&&doc.estado===state&&doc.detalles.length===1,'DOC_STATE');
 const d=doc.detalles[0];must([d.cantidadSolicitada,d.cantidadAprobada,d.cantidadDespachada,d.cantidadRecibida,d.cantidadFaltante,d.cantidadDanada,d.cantidadSobrante].every((n,i)=>n===expected[i]),'QUANTITY_EXACT');
 const comp=p.locator('app-transferencia-detail');
 await comp.getByRole('heading',{name:doc.numero,exact:true}).waitFor({state:'visible'});
 await comp.getByText(state,{exact:true}).first().waitFor({state:'visible'});
 const row=comp.locator('.details tbody tr');await row.first().waitFor({state:'visible'});
 must(await row.count()===1&&(await row.innerText()).includes(sku),'DETAIL_ROW');
 must(await comp.getByText('Cargando transferencia...',{exact:true}).count()===0,'NO_LOADING');
 must(await comp.getByRole('button',{name:/^(Editar|Solicitar|Aprobar|Despachar|Recibir|Cancelar)$/}).count()===0,'READONLY_ACTIONS');
 for(const w of [320,390,768,1280]){
  await p.setViewportSize({width:w,height:900});
  await p.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready});
  await comp.getByRole('heading',{name:doc.numero,exact:true}).waitFor({state:'visible'});
  must(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'PAGE_OVERFLOW_'+w);
  // Table may scroll internally, but document and its controls must fit.
  const geometry=await comp.evaluate(e=>{const r=e.getBoundingClientRect();return{w:r.width,h:r.height,text:e.innerText.length,doc:document.documentElement.scrollWidth,viewport:innerWidth}});
  must(geometry.w<=w+1&&geometry.h>300&&geometry.text>120,'CONTENT_GEOMETRY_'+w);
  await comp.screenshot({path:out+'/'+label+'-'+w+'.png'});result.views++;persist();
 }
 result.documents.push({id,state,expected});persist();
 const headers={...Object.fromEntries(Object.entries(await resp.request().allHeaders()).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/inventario/transferencias'};
 return headers;
}
(async()=>{let browser;try{
 await health();browser=await chromium.launch({headless:true});
 const a=await login(browser,'readerA',286),b=await login(browser,'readerB',287);
 const ha=await document(a,8,'Recibida','A-recibida','QA-AUD07-20261230C-A',[6,5,5,2,1,2,2]);
 await document(a,9,'Cancelada','A-exceso-cancelado','QA-AUD07-20261230C-A',[5,5,0,0,0,0,0]);
 const hb=await document(b,10,'Cancelada','B-cancelada','QA-AUD07-20261230C-B',[2,2,2,0,0,0,0]);
 for(const [actor,h,id] of [[a,ha,10],[b,hb,8]]){const r=await actor.ctx.request.get(ADMIN+'/api/transferencias-inventario/'+id,{headers:h,failOnStatusCode:false,maxRedirects:0});must([403,404].includes(r.status()),'CROSS_SCOPE');result.negative++;}
 must(result.noMutations,'MUTATION_BLOCKED');await health();persist();console.log('AUD07_VISUAL_READONLY=PASS',JSON.stringify(result));
 }catch(e){console.error('AUD07_VISUAL_FAILURE',step,e?.message?.slice(0,240));persist();process.exitCode=1}finally{await browser?.close()}})();
