'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com';
const release='42811007eced464761c92a891fc0e6c5b4fce979',apiRelease='e64f7073f998acf30e5835622384b8b172b2631e';
const result={release,apiRelease,preflight:false,postflight:false,platform:null,company:null};
const actors={platform:'qa.vis02.platform.20261228b',company:'qa.vis02.company.20261228b'};
function need(ok,c){if(!ok)throw Error(c);}
function safe(e){return String(e?.message??'').match(/^[A-Z0-9_]+$/)?.[0]??'BROWSER_ASSERTION_FAILED';}
async function preflight(){
 const h=await fetch(ADMIN+'/api/health',{redirect:'manual',cache:'no-store'});
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===apiRelease&&h.headers.get('x-solqaryn-frontend-commit')===release,'REVISION_ADMIN_MISMATCH');
 const ready=await fetch(RENDER+'/health/ready',{redirect:'manual',cache:'no-store'}),j=await ready.json();
 need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
}
async function inspect(browser,scope,password){
 const platform=scope==='platform',c=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}}),writes=[];
 let stage='SETUP',p;
 try{
  await c.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),m=r.method();
   if(u.origin!==ADMIN)return route.abort();
   if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return route.continue();
   writes.push(m);return route.abort();
  });
  p=await c.newPage();stage='LOGIN';await p.goto('/login',{waitUntil:'domcontentloaded'});
  await p.locator('input[formcontrolname="nombreUsuario"]').fill(actors[scope]);await p.locator('input[formcontrolname="password"]').fill(password);
  const w=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/auth/login',{timeout:45000});
  await p.locator('form button[type="submit"]').click();
  const r=await w;need(r.status()===200,'LOGIN_HTTP');const data=(await r.json()).data;
  need(data?.nombreUsuario===actors[scope]&&Boolean(data?.sesionPlataforma)===platform&&typeof data?.token==='string','LOGIN_SCOPE');
  if(!platform)need(data.empresaEntradaId===202,'TENANT_MISMATCH');
  stage='CONFIG';await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:45000});
  await p.goto(platform?'/plataforma/configuracion':'/configuracion',{waitUntil:'domcontentloaded'});
  const e=p.locator('app-identidad-visual-editor');await e.waitFor({state:'visible',timeout:45000});
  need(await e.getByRole('tab',{name:platform?'Mi empresa':'Plataforma',exact:true}).isDisabled(),'EDITOR_SCOPE');
  const frame=e.locator('.preview-frame'),style=()=>frame.evaluate(el=>el.getAttribute('style'));
  const initial=await style();need(initial&&initial.includes('--preview-primary'),'PREVIEW_STYLE_MISSING');
  stage='CATALOG';await e.getByRole('button',{name:'Filtrar Todas',exact:true}).click();
  await p.waitForFunction(()=>document.querySelectorAll('app-identidad-visual-editor .palette-grid button').length===20,{},{timeout:15000});
  for(const label of ['Borgoña','Champagne','Plata','Personalizada'])await e.getByRole('button',{name:label,exact:true}).waitFor({state:'visible',timeout:10000});
  stage='CUSTOM';for(const detail of await e.locator('details').all())if(!(await detail.evaluate(el=>el.open)))await detail.locator('summary').click();
  const primary=platform?e.getByRole('textbox',{name:'Color primario en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:'Color primario'}).locator('input');
  const secondary=platform?e.getByRole('textbox',{name:'Color secundario en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:'Color secundario'}).locator('input');
  await primary.fill('#223344');await secondary.fill('#445566');
  const waitStyle=v=>p.waitForFunction(color=>document.querySelector('app-identidad-visual-editor .preview-frame')?.style.getPropertyValue('--preview-primary-dark')===color,v,{timeout:15000});
  await waitStyle('#445566');
  stage='PRESET';await e.getByRole('button',{name:'Borgoña',exact:true}).click();await waitStyle('#5c243b');
  stage='COMPARE';await e.getByRole('button',{name:'Guardado',exact:true}).click();
  await p.waitForFunction(before=>document.querySelector('app-identidad-visual-editor .preview-frame')?.getAttribute('style')===before,initial,{timeout:15000});
  await e.getByRole('button',{name:'Borrador',exact:true}).click();await waitStyle('#5c243b');
  stage='RECOVER';await e.getByRole('button',{name:'Personalizada',exact:true}).click();await waitStyle('#445566');
  stage='RESPONSIVE';await e.getByRole('button',{name:'Web pública',exact:true}).click();await e.getByRole('button',{name:'Móvil',exact:true}).click();
  await e.locator('.preview-frame.mobile .sample-public').waitFor({state:'visible',timeout:10000});
  for(const width of [360,375,1280]){await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:8000});}
  stage='DISCARD';await e.getByRole('button',{name:platform?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
  const dialog=p.locator('.solqaryn-modal--s');await dialog.waitFor({state:'visible',timeout:10000});await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await e.getByText('Sin cambios pendientes',{exact:false}).waitFor({state:'visible',timeout:10000});await p.waitForFunction(before=>document.querySelector('app-identidad-visual-editor .preview-frame')?.getAttribute('style')===before,initial,{timeout:15000});
  need(await e.getByRole('button',{name:'Personalizada',exact:true}).isDisabled(),'CUSTOM_NOT_CLEARED');
  need(writes.length===0,'NON_AUTH_WRITE_ATTEMPT');
  return {scope,login:true,editor:true,tenant:platform?null:202,palettes:19,custom:true,compare:true,discard:true,secondary:true,noWrites:true,viewport:[360,375,1280]};
 }catch(err){let path='unknown';try{path=new URL(p.url()).pathname;}catch{}console.log('QA_VIS02_LIVE_DIAGNOSTIC '+JSON.stringify({scope,stage,path,error:safe(err),writes:writes.length}));throw Error(stage+'_'+safe(err));}
 finally{await c.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_VIS02_EPHEMERAL||'{}');delete process.env.QA_VIS02_EPHEMERAL;
 for(const k of ['platform','company']){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}need(s.platform!==s.company,'SECRET_REUSED');
 let browser;
 try{await preflight();result.preflight=true;browser=await chromium.launch({headless:true});
  for(const k of ['platform','company']){try{result[k]=await inspect(browser,k,s[k]);console.log('QA_VIS02_LIVE_SCOPE_PASS '+k);}catch(e){result[k]={verified:false,error:safe(e)};console.log('QA_VIS02_LIVE_SCOPE_FAIL '+k+' '+safe(e));}}
  await preflight();result.postflight=true;need(result.platform?.noWrites&&result.company?.noWrites,'LIVE_SCOPE_FAILED');console.log('QA_VIS02_LIVE=PASS scopes=2 no_preview_writes=PASS exact_revisions=PASS');
 }catch(e){result.error=safe(e);console.error(result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();delete s.platform;delete s.company;writeFileSync(process.env.RUNNER_TEMP+'/qa-vis02-live.json',JSON.stringify(result,null,2));}
})();
