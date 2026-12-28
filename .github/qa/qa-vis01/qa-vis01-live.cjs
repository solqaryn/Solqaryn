'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app', RENDER='https://solqaryn.onrender.com';
const release='cbd109c91135133a007b026d2416a3a492c59924', apiRelease='e64f7073f998acf30e5835622384b8b172b2631e';
const result={release,apiRelease,preflight:false,postflight:false,platform:null,company:null};
const actors={platform:'qa.vis01.platform.20261228a',company:'qa.vis01.company.20261228a'};
function need(ok,c){if(!ok)throw Error(c);}
function safe(e){return String(e?.message??'').match(/^[A-Z0-9_]+$/)?.[0]??'BROWSER_ASSERTION_FAILED';}
async function preflight(){
 const h=await fetch(ADMIN+'/api/health',{redirect:'manual',cache:'no-store'});
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===apiRelease&&h.headers.get('x-solqaryn-frontend-commit')===release,'REVISION_ADMIN_MISMATCH');
 const ready=await fetch(RENDER+'/health/ready',{redirect:'manual',cache:'no-store'}), j=await ready.json();
 need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
}
async function inspect(browser,scope,password){
 const isPlatform=scope==='platform',c=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}});
 const attempted=[];let stage='SETUP',p;
 try{
  await c.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),m=req.method();
   if(u.origin!==ADMIN)return route.abort();
   if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return route.continue();
   attempted.push(m+' '+u.pathname.split('/').slice(0,3).join('/'));return route.abort();
  });
  p=await c.newPage();stage='LOGIN_PAGE';await p.goto('/login',{waitUntil:'domcontentloaded'});
  await p.locator('input[formcontrolname="nombreUsuario"]').fill(actors[scope]);
  await p.locator('input[formcontrolname="password"]').fill(password);
  stage='LOGIN_HTTP';const w=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/auth/login',{timeout:45000});
  await p.locator('form button[type="submit"]').click();
  const r=await w;need(r.status()===200,'LOGIN_HTTP');const data=(await r.json()).data;
  need(data?.nombreUsuario===actors[scope]&&typeof data?.token==='string'&&Boolean(data.sesionPlataforma)===isPlatform,'LOGIN_SCOPE');
  if(!isPlatform)need(data.empresaEntradaId===202,'TENANT_MISMATCH');
  console.log('QA_VIS01_LIVE_COMPANY_LOGIN_OK');stage='AFTER_LOGIN_ROUTE';await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:45000});
  stage='CONFIG_ROUTE';await p.goto(isPlatform?'/plataforma/configuracion':'/configuracion',{waitUntil:'domcontentloaded'});
  stage='EDITOR_VISIBLE';const e=p.locator('app-identidad-visual-editor');await e.waitFor({state:'visible',timeout:45000});
  console.log('QA_VIS01_LIVE_COMPANY_EDITOR_OK');stage='EDITOR_SCOPE';const allowed=e.getByRole('tab',{name:isPlatform?'Plataforma':'Mi empresa',exact:true}),denied=e.getByRole('tab',{name:isPlatform?'Mi empresa':'Plataforma',exact:true});
  need(await allowed.getAttribute('aria-selected')==='true'&&await denied.isDisabled(),'EDITOR_SCOPE');
  stage='PREVIEW_STYLE';const frame=e.locator('.preview-frame'),prior=await frame.evaluate(el=>el.getAttribute('style'));
  need(prior&&prior.includes('--preview-primary'),'PREVIEW_STYLE_MISSING');
  stage='DRAFT_PERMISSION';const palette=e.getByRole('button',{name:'Elegante',exact:true});need(await palette.isEnabled(),'EDITOR_PERMISSION');
  stage='DRAFT_PALETTE';await palette.click();if(!(await e.getByText('Cambios sin guardar',{exact:false}).isVisible()))await e.getByRole('button',{name:'Festiva',exact:true}).click();
  need(await e.getByText('Cambios sin guardar',{exact:false}).isVisible(),'DRAFT_NOT_DIRTY');
  const changed=await frame.evaluate(el=>el.getAttribute('style'));need(changed!==prior,'PREVIEW_DID_NOT_CHANGE');
  stage='PREVIEW_SURFACE';await e.getByRole('button',{name:'Web pública',exact:true}).click();
  await e.getByRole('button',{name:'Móvil',exact:true}).click();
  await e.locator('.preview-frame.mobile .sample-public').waitFor({state:'visible',timeout:10000});
  stage='RESPONSIVE';for(const width of [360,375,1280]){
    await p.setViewportSize({width,height:900});
    await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:5000});
  }
  stage='DISCARD';await e.getByRole('button',{name:isPlatform?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
  const dialog=p.locator('.solqaryn-modal--s');await dialog.waitFor({state:'visible',timeout:10000});
  await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await e.getByText('Sin cambios pendientes',{exact:false}).waitFor({state:'visible',timeout:10000});
  need(await frame.evaluate(el=>el.getAttribute('style'))===prior,'DRAFT_NOT_RESTORED');
  stage='NO_WRITES';need(attempted.length===0,'PREVIEW_WRITE_ATTEMPT');
  return {scope,login:true,editor:true,tenant:isPlatform?null:202,preview:true,cancel:true,readonlyOtherScope:true,noWrites:true,viewport:[360,375,1280]};
 }catch(err){
  let path='unknown',editor=false,config=false;try{path=new URL(p.url()).pathname;editor=await p.locator('app-identidad-visual-editor').count()>0;config=await p.locator('app-empresa-configuracion-tenant-card').count()>0;}catch{}
  console.log('QA_VIS01_LIVE_DIAGNOSTIC '+JSON.stringify({stage,path,editor,config,attempted:attempted.length,error:safe(err)}));
  throw Error(stage+'_'+safe(err));
 }finally{await c.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_VIS01_EPHEMERAL||'{}');delete process.env.QA_VIS01_EPHEMERAL;
 for(const k of ['platform','company']){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}
 need(s.platform!==s.company,'SECRET_REUSED');
 let browser;
 try{
  await preflight();result.preflight=true;
  browser=await chromium.launch({headless:true});
  for(const k of ['company']){
   try{result[k]=await inspect(browser,k,s[k]);console.log('QA_VIS01_LIVE_SCOPE_PASS '+k);}
   catch(e){result[k]={verified:false,error:safe(e)};console.log('QA_VIS01_LIVE_SCOPE_FAIL '+k+' '+safe(e));}
  }
  await preflight();result.postflight=true;
  need(result.company?.noWrites,'LIVE_SCOPE_FAILED');
  console.log('QA_VIS01_LIVE_COMPANY=PASS scopes=1 no_preview_writes=PASS exact_revisions=PASS');
 }catch(e){result.error=safe(e);console.error(result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();delete s.platform;delete s.company;writeFileSync(process.env.RUNNER_TEMP+'/qa-vis01-live.json',JSON.stringify(result,null,2));}
})();
