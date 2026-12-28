'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com';
const release='9c682dbd92667fa6ea10b7f7a92897af0927adf3',apiRelease='e64f7073f998acf30e5835622384b8b172b2631e';
const result={release,apiRelease,preflight:false,postflight:false,platform:null,company:null};
const actors={platform:'qa.vis03.platform.20261228c',company:'qa.vis03.company.20261228c'};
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
  if(!platform)await p.waitForFunction(()=>Array.from(document.querySelectorAll('app-identidad-visual-editor [data-campo-origen]')).length===15&&Array.from(document.querySelectorAll('app-identidad-visual-editor [data-campo-origen]')).every(e=>!e.textContent?.includes('sin confirmar')),{},{timeout:15000});
  const initial=await style();need(initial&&initial.includes('--preview-primary'),'PREVIEW_STYLE_MISSING');
  stage='FIELDS';
  for(const detail of await e.locator('details').all())if(!(await detail.evaluate(el=>el.open)))await detail.locator('summary').click();
  need(await e.locator('[data-campo-origen]').count()===15,'FIELDS_COUNT');
  const orig=e.locator('[data-campo-origen=colorPrimario]');
  const primary=platform?e.getByRole('textbox',{name:'Color primario en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:'Color primario'}).locator('input');
  const secondary=platform?e.getByRole('textbox',{name:'Color secundario en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:'Color secundario'}).locator('input');
  const initialPrimary=await primary.inputValue();
  const waitOrigin=t=>p.waitForFunction(text=>document.querySelector('app-identidad-visual-editor [data-campo-origen=colorPrimario]')?.textContent?.includes(text),t,{timeout:15000});
  const waitPrimary=v=>p.waitForFunction(color=>document.querySelector('app-identidad-visual-editor .preview-frame')?.style.getPropertyValue('--preview-primary')===color,v,{timeout:15000});
  await primary.fill('#223344');await secondary.fill('#445566');await waitOrigin('Borrador propio');await waitPrimary('#223344');
  stage='FORMAT';await primary.fill('#xyz');await waitOrigin('HEX inválido');need(await e.getByRole('button',{name:platform?'Guardar colores':'Guardar tema',exact:true}).isDisabled(),'INVALID_SAVE_ENABLED');
  await primary.fill('#abc');await waitPrimary('#aabbcc');
  stage='RESTORE';await e.getByRole('button',{name:'Restaurar campo Color primario',exact:true}).click();
  need(await primary.inputValue()===initialPrimary&&await secondary.inputValue()==='#445566','SELECTIVE_RESTORE_FAILED');
  if(!platform){
   stage='INHERIT';await primary.fill('#223344');await e.getByRole('button',{name:'Heredar Color primario',exact:true}).click();
   await waitOrigin('Heredado de plataforma');need(await primary.inputValue()===''&&await secondary.inputValue()==='#445566','SELECTIVE_INHERIT_FAILED');
   const global=await p.request.get(ADMIN+'/api/tema-visual'),j=await global.json();
   need(global.ok()&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(j.data?.colorPrimario),'GLOBAL_THEME_UNCONFIRMED');
   const hex=j.data.colorPrimario.toLowerCase();await waitPrimary(hex.length===4?'#'+[...hex.slice(1)].map(c=>c+c).join(''):hex);
   await e.getByLabel('Color primario selector visual',{exact:true}).fill('#334455');await waitPrimary('#334455');
  }
  stage='RESPONSIVE';await e.getByRole('button',{name:'Web pública',exact:true}).click();await e.getByRole('button',{name:'Móvil',exact:true}).click();
  await e.locator('.preview-frame.mobile .sample-public').waitFor({state:'visible',timeout:10000});
  for(const width of [360,375,1280]){await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:8000});}
  stage='DISCARD';await e.getByRole('button',{name:platform?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
  const dialog=p.locator('.solqaryn-modal--s');await dialog.waitFor({state:'visible',timeout:10000});await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await e.getByText('Sin cambios pendientes',{exact:false}).waitFor({state:'visible',timeout:10000});await p.waitForFunction(before=>document.querySelector('app-identidad-visual-editor .preview-frame')?.getAttribute('style')===before,initial,{timeout:15000});
  need(writes.length===0,'NON_AUTH_WRITE_ATTEMPT');
  return {scope,login:true,editor:true,tenant:platform?null:202,fields:15,invalidRejected:true,restore:true,inherit:!platform,discard:true,secondary:true,noWrites:true,viewport:[360,375,1280]};
 }catch(err){let path='unknown';try{path=new URL(p.url()).pathname;}catch{}console.log('QA_VIS03_LIVE_DIAGNOSTIC '+JSON.stringify({scope,stage,path,error:safe(err),writes:writes.length}));throw Error(stage+'_'+safe(err));}
 finally{await c.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_VIS03_EPHEMERAL||'{}');delete process.env.QA_VIS03_EPHEMERAL;
 for(const k of ['platform','company']){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}need(s.platform!==s.company,'SECRET_REUSED');
 let browser;
 try{await preflight();result.preflight=true;browser=await chromium.launch({headless:true});
  for(const k of ['platform','company']){try{result[k]=await inspect(browser,k,s[k]);console.log('QA_VIS03_LIVE_SCOPE_PASS '+k);}catch(e){result[k]={verified:false,error:safe(e)};console.log('QA_VIS03_LIVE_SCOPE_FAIL '+k+' '+safe(e));}}
  await preflight();result.postflight=true;need(result.platform?.noWrites&&result.company?.noWrites,'LIVE_SCOPE_FAILED');console.log('QA_VIS03_LIVE=PASS scopes=2 no_preview_writes=PASS exact_revisions=PASS');
 }catch(e){result.error=safe(e);console.error(result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();delete s.platform;delete s.company;writeFileSync(process.env.RUNNER_TEMP+'/qa-vis03-live.json',JSON.stringify(result,null,2));}
})();
