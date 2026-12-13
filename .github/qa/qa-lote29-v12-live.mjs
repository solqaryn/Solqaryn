import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 29 V12 autenticada LIVE','QA scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&Number.isSafeInteger(actor.id)&&Number.isSafeInteger(actor.role)&&typeof actor.password==='string','fixture identity');
}
check(spec.a.tenant!==spec.b.tenant&&spec.a.id!==spec.b.id,'distinct fixtures');
async function envelope(r,status){
  check(r.headers()['x-solqaryn-environment']==='QA','QA response identity');
  check(r.status()===status,'HTTP expected '+status+' received '+r.status());
  if(status>=400)return null;
  const j=await r.json();check(j.success===true&&j.data!=null,'envelope');return j.data;
}
async function call(ctx,method,path,data,status=200){
  check(path.startsWith('/')&&!path.startsWith('//'),'relative path');
  const login=method==='POST'&&path==='/auth/login';
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:method==='GET'?2:0,timeout:login?95000:45000,failOnStatusCode:false});
  return envelope(r,status);
}
async function actor(anonymous,s,label){
  stage='fixture '+label+' login';
  const a=await call(anonymous,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof a.token==='string'&&a.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'fixture auth');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    stage='fixture '+label+' membership';
    const m=await call(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&m.usuarioId===s.id&&m.rolId===s.role&&!m.esAdministrador,'fixture membership');
    return c;
  }catch(e){await c.dispose();throw e;}
}
function list(value){return Array.isArray(value)?value:value.items;}
function reply(page,method,path){
  return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:method==='POST'&&path==='/auth/login'?105000:60000});
}
const root='/cargas-masivas';
const filenamePattern=new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}-(valid|invalid)\\.csv$');
check(filenamePattern.test(spec.validName)&&filenamePattern.test(spec.invalidName)&&spec.validName.endsWith('-valid.csv')&&spec.invalidName.endsWith('-invalid.csv'),'fixture files');
check(spec.provider==='QA'+spec.a.user.slice(0,-1)&&spec.validCsv==='Nombre,Telefono,Documento,Correo,Direccion,Activo\n'+spec.provider+',,,,,Si'&&spec.invalidCsv==='Nombre,Telefono,Documento,Correo,Direccion,Activo\n'+spec.provider+',,,correo-invalido,,Si','exact fixture CSV');
async function upload(ctx,name,csv){
  return envelope(await ctx.post(origin+'/api'+root+'/validar',{multipart:{tipo:'Proveedores',archivo:{name,mimeType:'text/csv',buffer:Buffer.from(csv,'utf8')}},maxRedirects:0,timeout:60000,failOnStatusCode:false}),200);
}
async function download(ctx,path,status,filename){
  const r=await ctx.get(origin+'/api'+path,{maxRedirects:0,timeout:45000,failOnStatusCode:false});
  check(r.headers()['x-solqaryn-environment']==='QA'&&r.status()===status,'download status '+r.status());
  if(status===200)check((r.headers()['content-disposition']??'').includes(filename)&&(await r.body()).length>0,'download body');
}
function positive(x){check(Number.isSafeInteger(x.id)&&x.id>0&&x.estado==='Validada'&&x.filasValidas===1&&x.filasConError===0&&x.puedeConfirmarse===true&&x.filas.length===1&&x.filas[0].accion==='Crear','validated fixture');}
function confirmed(x,id){check(x.id===id&&x.estado==='Confirmada'&&x.filasProcesadas===1&&x.registrosCreados===1&&x.registrosActualizados===0&&!x.puedeConfirmarse,'confirmation');}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});let a,b,ctx,browser;
  try{
    a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
    stage='templates';const config=await call(a,'GET',root+'/configuracion');
    check(config.versionPlantillaActual==='M9.1'&&config.tipos.length===5,'template version');
    await download(a,root+'/plantillas/Proveedores?formato=csv&version=M9.1',200,'vM9-1');
    await download(a,root+'/plantillas/Proveedores?formato=xlsx&version=M9.1',200,'vM9-1');
    await call(a,'GET',root+'/plantillas/Proveedores?formato=csv&version=M8',undefined,400);
    stage='initial history';
    check((await call(a,'GET',root)).totalCount===0&&(await call(b,'GET',root)).totalCount===0,'empty histories');
    stage='same-file isolation';
    const ca=await upload(a,spec.validName,spec.validCsv);positive(ca);
    const cb=await upload(b,spec.validName,spec.validCsv);positive(cb);
    check(ca.id!==cb.id,'separate tenant imports');
    const reused=await upload(a,spec.validName,spec.validCsv);
    check(reused.id===ca.id&&reused.archivoReutilizado===true,'same-tenant reuse');
    await call(a,'GET',root+'/'+cb.id,undefined,404);
    await call(b,'GET',root+'/'+ca.id,undefined,404);
    await call(a,'GET',root+'/'+cb.id+'/progreso',undefined,404);
    await call(b,'GET',root+'/'+ca.id+'/progreso',undefined,404);
    await call(a,'POST',root+'/'+cb.id+'/confirmar',undefined,400);
    await call(b,'POST',root+'/'+cb.id+'/confirmar',undefined,403);
    stage='invalid file and errors';
    const bad=await upload(a,spec.invalidName,spec.invalidCsv);
    check(bad.estado==='ConErrores'&&bad.filasConError===1&&bad.errores.some(e=>!e.esAdvertencia)&&!bad.puedeConfirmarse,'invalid file');
    const progress=await call(a,'GET',root+'/'+bad.id+'/progreso');
    check(progress.etapaActual==='Correccion'&&progress.filasConError===1,'error progress');
    await download(a,root+'/'+bad.id+'/errores?formato=csv',200,'.csv');
    await download(b,root+'/'+bad.id+'/errores?formato=csv',400,'');
    await call(a,'POST',root+'/'+bad.id+'/confirmar',undefined,400);
    stage='confirmation';
    const first=await call(a,'POST',root+'/'+ca.id+'/confirmar');confirmed(first,ca.id);
    const again=await call(a,'POST',root+'/'+ca.id+'/confirmar');confirmed(again,ca.id);
    const done=await call(a,'GET',root+'/'+ca.id+'/progreso');
    check(done.etapaActual==='Completada'&&done.porcentaje===100,'completed progress');
    positive(await call(b,'GET',root+'/'+cb.id));
    const ah=await call(a,'GET',root),bh=await call(b,'GET',root);
    check(ah.totalCount===2&&bh.totalCount===1&&ah.items.some(x=>x.id===ca.id)&&ah.items.some(x=>x.id===bad.id)&&bh.items[0].id===cb.id,'exact isolated histories');
    console.log('QA_LOTE29_API=PASS');
    stage='browser login';
    browser=await chromium.launch({headless:true});
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),m=q.method();
      if(u.origin!==origin)return route.abort();
      if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    await form.locator('input[autocomplete="username"]').fill(spec.a.user);
    await form.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    const raw=String(spec.a.tenant);
    await page.locator('#empresa-id').fill(raw);
    const [mr]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(mr,200);
    check(membership.empresaId===spec.a.tenant&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    stage='populated responsive history';
    await page.goto(origin+root,{waitUntil:'domcontentloaded'});
    await expect(page.getByRole('heading',{name:'Cargas masivas profesionales'})).toBeVisible();
    await expect(page.getByText(/Plantilla vigente M9\.1/)).toBeVisible();
    await expect(page.getByRole('heading',{name:'Historial de cargas'})).toBeVisible();
    await expect(page.getByText('#'+ca.id,{exact:true})).toBeAttached();
    await expect(page.getByText('#'+bad.id,{exact:true})).toBeAttached();
    await expect(page.getByText('#'+cb.id,{exact:true})).toHaveCount(0);
    for(const width of [320,768,1280]){
      await page.setViewportSize({width,height:900});
      await expect(page.getByRole('heading',{name:'Cargas masivas profesionales'})).toBeVisible();
      await expect(page.getByRole('button',{name:/Plantilla Excel/})).toBeEnabled();
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page horizontal overflow '+width);
      await page.screenshot({path:resolve(process.env.RUNNER_TEMP,'qa-lote29-v12-'+width+'.png'),fullPage:true,animations:'disabled'});
    }
    console.log('QA_LOTE29_BROWSER=PASS');
    console.log('QA_LOTE29_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();if(browser)await browser.close();
    if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();
  }
}
try{await main();}catch{console.error('QA_LOTE29_LIVE=FAIL stage='+stage);process.exitCode=1;}
