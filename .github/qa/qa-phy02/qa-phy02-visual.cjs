'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY02_BACKEND_SHA,frontend=process.env.PHY02_FRONTEND_SHA;
const mark='QA PHY02 TEMP 20261229C',prefix='qa.phy02.20261229c.',code='PHY02-CAJA';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY02_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT');}})();
const f=secret.fixture||{};
const passwords=secret.passwords||{};
const out=process.env.PHY02_EVIDENCE||'phy02-evidence';
let checkpoint='PREPARE';
const result={backend,frontend,preflight:false,postflight:false,authenticated:0,negative:0,registered:0,order:false,retired:false,inactive:false,privateHeaders:false,readOnly:false,objects:[],visual:{}};
function need(x,stage){if(!x)throw Error(stage);}
const pos=x=>Number.isSafeInteger(x)&&x>0;
function scope(t,label){need(t&&pos(t.empresa)&&pos(t.usuario)&&pos(t['1']?.sucursal)&&pos(t['1']?.ubicacion)&&pos(t['1']?.almacen)&&t['1'].codigo==='PHY02-20261229C-'+label+'1','FIXTURE_SCOPE');}
scope(f.A,'A');scope(f.B,'B');need(pos(f.A.reader)&&pos(f.A.caja)&&pos(f.A.caja2)&&pos(f.B.caja)&&f.A.empresa!==f.B.empresa,'FIXTURE_SCOPE');
for(const k of ['companyA','companyB','readerA'])need(typeof passwords[k]==='string'&&passwords[k].length>=24,'SECRET_MISSING');
need(/^[0-9a-f]{40}$/.test(backend)&&/^[0-9a-f]{40}$/.test(frontend),'REVISION_FORMAT');
mkdirSync(out,{recursive:true});
const step=x=>{checkpoint=x;console.log('QA_PHY02_STEP '+x);};
function stage(e){const s=String(e?.message||'');return /^[A-Z0-9_]+$/.test(s)?s:/Timeout/i.test(s)?'TIMEOUT':'ASSERTION_FAILED';}
async function json(r){need(r.status()===200,'HTTP_'+r.status());const j=await r.json();need(j.success===true,'RESPONSE_CONTRACT');return j.data;}
async function health(){
  let options={redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)};
  const r=await fetch(RENDER+'/health/ready',options);const j=await r.json();
  need(r.status===200&&j.status==='ready'&&j.database==='connected','READY');
  const a=await fetch(ADMIN+'/api/health',options);
  need(a.status===200&&a.headers.get('x-solqaryn-backend-commit')===backend&&a.headers.get('x-solqaryn-frontend-commit')===frontend,'REVISION');
  const p=await fetch(PUBLIC+'/finanzas',options);need(p.status===404,'PUBLIC_ADMIN_EXPOSED');
}
const allowedAuth=new Set(['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout']);
const galleryPath=/^\/api\/cajas\/\d+\/galeria\/empresas\/\d+(?:\/imagenes\/[a-f0-9]{32})?$/;
const cajaPath=/^\/api\/cajas(?:\/(?:opciones-fisicas|\d+(?:\/(?:identidad-fisica|activar|desactivar|historial|sesiones(?:\/activa)?))?|sesiones\/\d+(?:\/(?:operaciones|movimientos|arqueo|cierre))?))?$/;
async function login(browser,k){
  const t=k==='companyB'?f.B:f.A,readOnly=k==='readerA';
  const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
  try{
    await ctx.route('**/*',async rt=>{
      const r=rt.request(),u=new URL(r.url()),m=r.method();
      if(u.origin!==ADMIN){
        const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&u.searchParams.getAll('family').length===2&&u.searchParams.getAll('family').includes('Material Icons')&&u.searchParams.getAll('family').includes('Inter:wght@400;500;600;700')&&r.resourceType()==='stylesheet';
        const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&r.resourceType()==='font';
        if(m!=='GET'||(!css&&!font))return rt.abort();
        const h=r.headers();for(const k of ['authorization','cookie','referer','x-empresa-id','x-tenant-id'])delete h[k];
        return rt.continue({headers:h});
      }
      if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&allowedAuth.has(u.pathname))return rt.continue();
      if(!readOnly&&['PUT','POST'].includes(m)&&(cajaPath.test(u.pathname)||galleryPath.test(u.pathname)))return rt.continue();
      return rt.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(35000);
    await p.goto('/login',{waitUntil:'domcontentloaded'});
    await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+k);
    await p.locator('input[formcontrolname="password"]').fill(passwords[k]);
    const pr=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST',{timeout:60000});
    await p.locator('form button[type="submit"]').click();
    const auth=await json(await pr);need(auth.nombreUsuario===prefix+k&&!auth.sesionPlataforma&&auth.empresaEntradaId===t.empresa,'AUTH_SCOPE');
    await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
    await p.goto('/finanzas',{waitUntil:'domcontentloaded'});
    const list=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/cajas'&&r.request().method()==='GET',{timeout:60000});
    await p.getByRole('button',{name:'Caja y turnos',exact:true}).click();
    const res=await list;await json(res);
    const h=await res.request().allHeaders();
    const headers={...Object.fromEntries(Object.entries(h).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+'/finanzas'};
    need(Boolean(headers.authorization)||Boolean(headers.cookie),'AUTH_HEADER');
    result.authenticated++;step(k+'_AUTH');
    return {ctx,p,t,k,headers,host:p.locator('app-tesoreria-caja')};
  }catch(e){await ctx.close();throw e;}
}
async function request(a,m,path,body,ok=[200]){
  need(cajaPath.test(path)&&['GET','POST','PUT'].includes(m),'REQUEST_SCOPE');
  const r=await a.ctx.request.fetch(ADMIN+path,{method:m,headers:a.headers,data:body,timeout:45000,failOnStatusCode:false,maxRedirects:0});
  need(ok.includes(r.status()),'STATUS_'+m+'_'+r.status());
  if(ok.length===1&&ok[0]===200)return json(r);
  result.negative++;return r.status();
}
const get=(a,p)=>request(a,'GET',p);
const post=(a,p,b)=>request(a,'POST',p,b);
const put=(a,p,b)=>request(a,'PUT',p,b);
const reject=(a,m,p,b)=>request(a,m,p,b,[400,403,404,409,422]);

const {deflateSync}=require('node:zlib');
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^(c&1?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),h=Buffer.alloc(4),f=Buffer.alloc(4);h.writeUInt32BE(data.length);f.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([h,t,data,f]);}
function png(rgb){const w=160,h=160,i=Buffer.alloc(13);i.writeUInt32BE(w);i.writeUInt32BE(h,4);i[8]=8;i[9]=2;const raw=Buffer.alloc(h*(1+w*3));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(w*3+1)+1+x*3;raw[p]=rgb[0];raw[p+1]=rgb[1];raw[p+2]=rgb[2];}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',i),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
const dto=(a,code)=>({nombre:mark+' '+code,codigo:code,sucursalId:a.t['1'].sucursal,ubicacionAlmacenId:a.t['1'].ubicacion,responsableUsuarioId:a.t.usuario});
const path=(id,e)=>'/api/cajas/'+id+'/galeria/empresas/'+e;
async function gallery(a,m,p,{version='',order=[],files=[]}={},status=[200]){
  need(galleryPath.test(p)&&['GET','PUT'].includes(m),'GALLERY_SCOPE');
  const headers={...a.headers};delete headers['content-type'];
  let opts={method:m,headers,timeout:45000,failOnStatusCode:false,maxRedirects:0};
  if(m==='PUT'){const form=new FormData();form.append('Version',version);for(const v of order)form.append('Orden',v);for(const file of files)form.append('Archivos',new File([file.buffer],file.name,{type:file.mime||'image/png'}));opts.multipart=form;}
  const r=await a.ctx.request.fetch(ADMIN+p,opts);need(status.includes(r.status()),'GALLERY_STATUS_'+m+'_'+r.status());
  if(status.length!==1||status[0]!==200){result.negative++;return r.status();}
  if(p.includes('/imagenes/')){const headers=r.headers();need(/no-store/i.test(headers['cache-control']||'')&&/^image\/(png|jpeg|webp)$/i.test(headers['content-type']||'')&&!headers.location,'PRIVATE_HEADERS');const bytes=await r.body();need(bytes.length>40,'IMAGE_EMPTY');result.privateHeaders=true;return bytes;}
  const d=await json(r);need(typeof d.version==='string'&&Array.isArray(d.imagenes)&&Number.isInteger(d.retirosPendientes),'GALLERY_DTO');
  need(d.imagenes.every((x,i)=>/^[a-f0-9]{32}$/.test(x.id)&&x.portada===(i===0)&&Object.keys(x).every(k=>['id','portada'].includes(k))),'LOCATOR_OR_FORMAT');return d;
}
const denied=[400,401,403,404,409,422];
const getGal=(a,p)=>gallery(a,'GET',p);
const update=(a,p,v,order,files=[])=>gallery(a,'PUT',p,{version:v,order,files});
const negative=(a,m,p,body={})=>gallery(a,m,p,body,denied);
const pg=(a,c)=>path(c.id,a.t.empresa);
async function create(a,code){let c=await post(a,'/api/cajas',dto(a,code));need(c.identidadFisicaCompleta,'IDENTITY');await post(a,'/api/cajas/'+c.id+'/activar',{});result.registered++;return c;}
async function openUI(a,c,w){
  step(a.k+'_UI_OPEN');
  await a.p.setViewportSize({width:w,height:900});
  const close=a.host.getByRole('button',{name:'Cerrar fotografías',exact:true});
  if(await close.count()){await close.click();await a.host.locator('app-registro-galeria').waitFor({state:'detached'});}
  step(a.k+'_UI_REFRESH');
  const list=a.p.waitForResponse(r=>new URL(r.url()).pathname==='/api/cajas'&&r.request().method()==='GET',{timeout:60000});
  await a.host.getByRole('button',{name:'Actualizar cajas',exact:true}).click();
  const data=await json(await list);need(data.some(x=>x.id===c.id),'UI_LIST_SCOPE');
  step(a.k+'_UI_SELECT');
  await a.host.getByLabel('Seleccionar caja',{exact:true}).selectOption({label:c.codigo+' · '+c.nombre});
  await a.host.getByRole('button',{name:'Fotografías privadas de caja',exact:true}).click({timeout:60000});
  step(a.k+'_UI_PANEL');
  const g=a.host.locator('app-registro-galeria');await g.getByRole('heading',{name:'Fotografías de caja y terminal',exact:true}).waitFor({timeout:60000});
  need(await a.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'OVERFLOW_'+w);
  return g;
}
async function uploadUI(a,c,w,files){
  const g=await openUI(a,c,w);step(a.k+'_UI_WAIT_EMPTY');await g.getByText('Todavía no hay fotografías.',{exact:false}).waitFor({timeout:60000});step(a.k+'_UI_SET_FILES');await g.locator('input[type=file]').setInputFiles(files.map(f=>({name:f.name, mimeType:'image/png',buffer:f.buffer})));
  step(a.k+'_UI_DIRTY');await g.getByText('Hay cambios de fotografías sin guardar.').waitFor({timeout:60000});step(a.k+'_UI_CONFIRM');
  const pr=a.p.waitForResponse(r=>new URL(r.url()).pathname===pg(a,c)&&r.request().method()==='PUT');
  await g.getByRole('button',{name:'Guardar fotos',exact:true}).click();
  const d=a.p.locator('app-alert-dialog');await d.getByRole('heading',{name:'Guardar fotografías',exact:true}).waitFor();await d.getByRole('button',{name:'Confirmar fotos',exact:true}).click();
  step(a.k+'_UI_RESPONSE');const res=await json(await pr);need(res.imagenes.length===files.length,'UI_UPLOAD');
  step(a.k+'_UI_READBACK');await g.getByText('Galería guardada.',{exact:true}).waitFor({timeout:60000});
  need(await a.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'OVERFLOW_PHOTOS_'+w);
  return res;
}
async function visual(a,label,expected,w){
  const page=a.p,g=a.host.locator('app-registro-galeria');
  await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
  await g.getByText('Galería guardada.',{exact:true}).count();
  await g.locator('img').first().waitFor({state:'visible',timeout:60000});
  await page.waitForFunction(({count})=>{
    const el=document.querySelector('app-registro-galeria');
    if(!el||el.innerText.includes('Cargando fotografías'))return false;
    const imgs=[...el.querySelectorAll('img')];
    return imgs.length>=count&&imgs.every(i=>i.complete&&i.naturalWidth>0);
  },{count:expected},{timeout:60000});
  const data=await page.evaluate(()=>{
    let icons=[...document.querySelectorAll('mat-icon.material-icons')].filter(e=>e.getBoundingClientRect().width>0);
    let fontFaces=[...document.fonts].filter(f=>f.family.replace(/["']/g,'')==='Material Icons');
    const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d');ctx.font='24px "Material Icons"';
    return {fontLoaded:fontFaces.some(f=>f.status==='loaded'),ligatureWidth:ctx.measureText('photo_library').width,icons:icons.length,allIconFamily:icons.every(e=>getComputedStyle(e).fontFamily.includes('Material Icons')),noOverflow:document.documentElement.scrollWidth-innerWidth<=2,images:[...document.querySelectorAll('app-registro-galeria img')].length};
  });
  need(data.fontLoaded&&data.ligatureWidth<28&&data.icons>0&&data.allIconFamily&&data.noOverflow&&data.images>=expected,'VISUAL_FONT_OR_OVERFLOW_'+label);
  await page.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await page.screenshot({path:out+'/'+label+'.png',fullPage:true,animations:'disabled'});
  result.visual[label]={...data,width:w};step(label+'_VISUAL_PASS');
}
(async()=>{
 let browser;
 try{
  await health();result.preflight=true;step('PREFLIGHT');
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const a=await login(browser,'companyA'),b=await login(browser,'companyB'),r=await login(browser,'readerA');
  const aa=await get(a,'/api/cajas'),bb=await get(b,'/api/cajas');
  const ca=aa.find(c=>c.id===f.A.caja&&c.codigo===code),cb=bb.find(c=>c.id===f.B.caja&&c.codigo===code);
  need(ca?.estado===2&&cb?.estado===2&&ca.identidadFisicaCompleta&&cb.identidadFisicaCompleta,'SYNTHETIC_SCOPE');
  const pa=pg(a,ca),pb=pg(b,cb);
  const red={name:'equipo-rojo.png',buffer:png([180,50,40])},blue={name:'equipo-azul.png',buffer:png([50,90,180])},green={name:'equipo-verde.png',buffer:png([30,170,80])};
  let ga=await uploadUI(a,ca,320,[red,blue]);let gb=await uploadUI(b,cb,1280,[green]);
  await visual(a,'A-mobile',2,320);await visual(b,'B-desktop',1,1280);
  const readonly=await openUI(r,ca,1280);
  await readonly.locator('app-galeria-lectura').waitFor({timeout:60000});
  need(await readonly.locator('input[type=file]').count()===0,'READONLY_UPLOAD');
  await visual(r,'reader-desktop',1,1280);
  await post(a,'/api/cajas/'+ca.id+'/desactivar',{});
  const inactive=await openUI(a,ca,320);
  await inactive.locator('app-galeria-lectura').waitFor({timeout:60000});
  need(await inactive.locator('input[type=file]').count()===0,'INACTIVE_UPLOAD');
  await visual(a,'inactive-mobile',1,320);
  await post(a,'/api/cajas/'+ca.id+'/activar',{});
  ga=await update(a,pa,ga.version,[]);gb=await update(b,pb,gb.version,[]);
  need(ga.imagenes.length===0&&gb.imagenes.length===0&&ga.retirosPendientes===0&&gb.retirosPendientes===0,'RETIRE');
  result.retired=true;await post(a,'/api/cajas/'+ca.id+'/desactivar',{});await post(b,'/api/cajas/'+cb.id+'/desactivar',{});
  const ca2=aa.find(c=>c.id===f.A.caja2);if(ca2)await post(a,'/api/cajas/'+ca2.id+'/desactivar',{});
  await health();result.postflight=true;step('VISUAL_PASS');
 }catch(e){console.log('QA_PHY02_VISUAL_FAIL '+checkpoint+' '+stage(e));process.exitCode=1;}
 finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
