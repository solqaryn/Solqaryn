'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const backend=process.env.PHY01_BACKEND_SHA,frontend=process.env.PHY01_FRONTEND_SHA;
const mark='QA PHY01 TEMP 20261228A',prefix='qa.phy01.20261228a.',code='PHY01-CAJA';
const secret=(()=>{try{return JSON.parse(process.env.QA_PHY01_EPHEMERAL||'{}');}catch{throw Error('SECRET_FORMAT');}})();
const f=secret.fixture||{};
const passwords=secret.passwords||{};
const out=process.env.PHY01_EVIDENCE||'phy01-evidence';
const result={backend,frontend,preflight:false,postflight:false,authenticated:0,negative:0,registered:0,closed:0,historical:false,transferred:false,replay:false};
function need(x,stage){if(!x)throw Error(stage);}
const pos=x=>Number.isSafeInteger(x)&&x>0;
function scope(t,has2){need(t&&pos(t.empresa)&&pos(t.usuario)&&['1',...(has2?['2']:[])].every(k=>pos(t[k]?.sucursal)&&pos(t[k]?.ubicacion)&&pos(t[k]?.almacen)&&t[k].codigo==='PHY01-20261228A-'+(has2?'A':'B')+k),'FIXTURE_SCOPE');}
scope(f.A,true);scope(f.B,false);need(pos(f.A.legacy)&&pos(f.A.legacySession)&&pos(f.A.reader)&&f.A.empresa!==f.B.empresa,'FIXTURE_SCOPE');
for(const k of ['companyA','companyB','readerA'])need(typeof passwords[k]==='string'&&passwords[k].length>=24,'SECRET_MISSING');
need(/^[0-9a-f]{40}$/.test(backend)&&/^[0-9a-f]{40}$/.test(frontend),'REVISION_FORMAT');
mkdirSync(out,{recursive:true});
const step=x=>console.log('QA_PHY01_STEP '+x);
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
const cajaPath=/^\/api\/cajas(?:\/(?:opciones-fisicas|\d+(?:\/(?:identidad-fisica|activar|desactivar|historial|sesiones(?:\/activa)?))?|sesiones\/\d+(?:\/(?:operaciones|movimientos|arqueo|cierre))?))?$/;
async function login(browser,k){
  const t=k==='companyB'?f.B:f.A,readOnly=k==='readerA';
  const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
  try{
    await ctx.route('**/*',async rt=>{
      const r=rt.request(),u=new URL(r.url()),m=r.method();
      if(u.origin!==ADMIN)return rt.abort();
      if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&allowedAuth.has(u.pathname))return rt.continue();
      if(!readOnly&&['PUT','POST'].includes(m)&&cajaPath.test(u.pathname))return rt.continue();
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
const dto=(a,site,usuario=a.t.usuario)=>({nombre:mark+' '+(a.k==='companyA'?'A':'B'),codigo:code,sucursalId:site.sucursal,ubicacionAlmacenId:site.ubicacion,responsableUsuarioId:usuario});
async function width(a,w){await a.p.setViewportSize({width:w,height:900});need(await a.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'OVERFLOW_'+w);}
async function dialog(a,ctl,title,agree=true){
  await ctl.click();const d=a.p.locator('app-alert-dialog');
  await d.getByRole('heading',{name:title,exact:true}).waitFor({state:'visible'});
  await d.getByRole('button',{name:agree?'Confirmar':'Volver',exact:true}).click();
  await d.waitFor({state:'hidden'});
}
async function uiCreate(a,widthPx){
  await width(a,widthPx);
  const o=await get(a,'/api/cajas/opciones-fisicas');
  const s=o.sucursales.find(x=>x.id===a.t['1'].sucursal),l=o.ubicaciones.find(x=>x.id===a.t['1'].ubicacion),u=o.responsables.find(x=>x.id===a.t.usuario);
  need(s&&l&&u,'OWN_OPTIONS');
  const foreign=a.k==='companyA'?f.B:f.A;
  need(!o.sucursales.some(x=>x.id===foreign['1'].sucursal)&&!o.ubicaciones.some(x=>x.id===foreign['1'].ubicacion)&&!o.responsables.some(x=>x.id===foreign.usuario),'OPTIONS_LEAK');
  await a.host.getByRole('button',{name:'Nueva caja',exact:true}).click();
  await a.host.getByLabel('Nombre',{exact:true}).fill(dto(a,a.t['1']).nombre);
  await a.host.getByLabel('Código',{exact:true}).fill(code);
  await a.host.getByLabel('Sucursal de caja',{exact:true}).selectOption({label:s.codigo+' · '+s.nombre});
  await a.host.getByLabel('Ubicación de caja',{exact:true}).selectOption({label:l.almacenNombre+' · '+l.codigo+' · '+l.nombre});
  await a.host.getByLabel('Responsable operativo de caja',{exact:true}).selectOption({label:u.nombre});
  await width(a,widthPx);
  await a.p.screenshot({path:out+'/'+a.k+'-form.png'});
  const create=a.host.getByRole('button',{name:'Crear caja',exact:true});await dialog(a,create,'Confirmar creación de caja',false);
  const pr=a.p.waitForResponse(r=>new URL(r.url()).pathname==='/api/cajas'&&r.request().method()==='POST');
  await dialog(a,create,'Confirmar creación de caja');const c=await json(await pr);
  need(c.codigo===code&&c.identidadFisicaCompleta&&c.sucursalId===s.id&&c.ubicacionAlmacenId===l.id&&c.responsableUsuarioId===u.id,'CREATE_CONTRACT');
  result.registered++;return c;
}
async function operate(a,c,fondo,monto){
  const path='/api/cajas/'+c.id;
  const active=await post(a,path+'/activar',{});need(active.estado===2,'ACTIVAR');
  const s=await post(a,path+'/sesiones',{fondoInicial:fondo});
  need(s.codigoCajaApertura===code&&s.sucursalAperturaId===c.sucursalId&&s.ubicacionAperturaId===c.ubicacionAlmacenId&&s.responsableAperturaUsuarioId===c.responsableUsuarioId,'SNAPSHOT');
  const sp='/api/cajas/sesiones/'+s.id;
  await reject(a,'PUT',path+'/identidad-fisica',dto(a,a.t['1']));
  await a.p.reload({waitUntil:'domcontentloaded'});await a.p.getByRole('button',{name:'Caja y turnos',exact:true}).click();
  await a.host.getByLabel('Seleccionar caja',{exact:true}).selectOption({label:code+' · '+c.nombre});
  const edit=a.host.getByRole('button',{name:'Editar identidad física de caja',exact:true});
  await edit.waitFor({state:'visible'});
  need(!(await edit.isEnabled()),'ACTIVE_EDIT_ENABLED');
  await a.p.screenshot({path:out+'/'+a.k+'-turno.png'});
  await post(a,sp+'/operaciones',{});
  const movement={tipo:1,monto,referencia:'PHY01 sintético',claveIdempotencia:randomUUID()};
  let m=await post(a,sp+'/movimientos',movement);need(m.movimientos.length===1&&m.totalIngresos===monto,'MOVEMENT');
  m=await post(a,sp+'/movimientos',movement);need(m.movimientos.length===1&&m.totalIngresos===monto,'REPLAY');result.replay=true;
  await post(a,sp+'/arqueo',{});
  const closed=await post(a,sp+'/cierre',{saldoContado:fondo+monto});
  need(closed.estado===4&&closed.saldoContado===fondo+monto&&closed.diferencia===0&&closed.movimientos.length===1,'CLOSE');
  result.closed++;return closed;
}
(async()=>{
  let browser;
  try{
    await health();result.preflight=true;step('PREFLIGHT');
    browser=await chromium.launch({headless:true,args:['--no-sandbox']});
    const a=await login(browser,'companyA'),b=await login(browser,'companyB'),r=await login(browser,'readerA');
    need((await get(a,'/api/cajas')).length===1&&(await get(b,'/api/cajas')).length===0,'BASELINE');
    await reject(r,'GET','/api/cajas/opciones-fisicas');await reject(r,'POST','/api/cajas',dto(a,f.A['1']));
    need(await r.host.getByRole('button',{name:'Nueva caja',exact:true}).count()===0,'READONLY_CREATE');
    await r.p.screenshot({path:out+'/reader.png'});
    await reject(a,'POST','/api/cajas',{...dto(a,f.A['1']),ubicacionAlmacenId:f.A['2'].ubicacion});
    await reject(a,'POST','/api/cajas',dto(a,f.B['1']));
    await reject(a,'POST','/api/cajas',dto(a,f.A['1'],f.B.usuario));
    await reject(a,'POST','/api/cajas/'+f.A.legacy+'/sesiones',{fondoInicial:1});
    const legacy=await get(a,'/api/cajas/sesiones/'+f.A.legacySession);
    need(legacy.codigoCajaApertura==null&&legacy.saldoContado===115&&legacy.movimientos.length===2,'LEGACY_INITIAL');
    await put(a,'/api/cajas/'+f.A.legacy+'/identidad-fisica',{...dto(a,f.A['1']),codigo:'PHY01-HISTORICA'});
    await post(a,'/api/cajas/'+f.A.legacy+'/desactivar',{});
    const ca=await uiCreate(a,320),cb=await uiCreate(b,1280);
    await reject(a,'POST','/api/cajas',{...dto(a,f.A['1']),codigo:' phy01-caja '});
    await reject(b,'GET','/api/cajas/'+ca.id);await reject(a,'GET','/api/cajas/'+cb.id);
    await reject(r,'PUT','/api/cajas/'+ca.id+'/identidad-fisica',dto(a,f.A['2']));
    const sa=await operate(a,ca,25,10),sb=await operate(b,cb,60,3);
    await reject(b,'GET','/api/cajas/sesiones/'+sa.id);await reject(a,'GET','/api/cajas/sesiones/'+sb.id);
    const newA=await put(a,'/api/cajas/'+ca.id+'/identidad-fisica',dto(a,f.A['2']));
    need(newA.sucursalId===f.A['2'].sucursal&&newA.ubicacionAlmacenId===f.A['2'].ubicacion,'TRANSFER');
    const prior=await get(a,'/api/cajas/sesiones/'+sa.id),history=await get(a,'/api/cajas/sesiones/'+f.A.legacySession);
    need(prior.sucursalAperturaId===ca.sucursalId&&prior.saldoContado===35&&history.codigoCajaApertura==null&&history.saldoContado===115&&history.movimientos.length===2,'HISTORY');
    result.transferred=true;result.historical=true;
    await post(a,'/api/cajas/'+ca.id+'/desactivar',{});await post(b,'/api/cajas/'+cb.id+'/desactivar',{});
    need((await get(b,'/api/cajas')).length===1&&(await get(a,'/api/cajas')).length===2,'FINAL_SCOPE');
    await health();result.postflight=true;step('PASS');
  }catch(e){console.log('QA_PHY01_LIVE_FAIL '+stage(e));process.exitCode=1;}
  finally{if(browser)await browser.close();writeFileSync(out+'/result.json',JSON.stringify(result,null,2));}
})();
