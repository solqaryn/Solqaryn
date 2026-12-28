'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com';
const release='aefc5dff6a533e3d980092aa98872069a26025ad',apiRelease='e64f7073f998acf30e5835622384b8b172b2631e';
const result={release,apiRelease,preflight:false,postflight:false,platform:null,company:null};
const actors={platform:'qa.vis04.platform.20261228d',company:'qa.vis04.company.20261228d'};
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
  const initial=await style(),root=await p.evaluate(()=>document.documentElement.style.cssText),url=p.url();
  need(initial&&initial.includes('--preview-primary'),'PREVIEW_STYLE_MISSING');
  stage='ERP_FIELDS';
  for(const detail of await e.locator('details').all())if(!(await detail.evaluate(el=>el.open)))await detail.locator('summary').click();
  need(await e.locator('[data-campo-origen]').count()===15,'FIELDS_COUNT');
  const fields=[
 ['Color primario','--preview-primary','.sample-brand','backgroundColor'],
 ['Color secundario','--preview-primary-dark','.sample-bars i','backgroundColor'],
 ['Color de acento','--preview-accent','.sample-image','backgroundColor'],
 ['Fondo principal','--preview-bg','.sample-main','backgroundColor'],
 ['Fondo de tarjetas','--preview-surface','.sample-cards article','backgroundColor'],
 ['Menú lateral','--preview-sidebar','.sample-menu','backgroundColor'],
 ['Barra superior','--preview-topbar','.sample-bar','backgroundColor'],
 ['Encabezados','--preview-heading','.sample-main h4','color'],
 ['Botones principales','--preview-button','.sample-form .sample-action','backgroundColor'],
 ['Texto principal','--preview-text','.sample-form input','color'],
 ['Texto secundario','--preview-text-muted','.sample-cards span','color'],
 ['Éxito','--preview-success','.sample-success','color'],
 ['Advertencia','--preview-warning','.sample-warning','color'],
 ['Error','--preview-danger','.sample-danger','color'],
 ['Información','--preview-info','.sample-info','color']
];
  const colors=['#112233','#223344','#334455','#445566','#556677','#667788','#778899','#8899aa','#99aabb','#aabbcc','#bbccdd','#137346','#a65c12','#b83042','#2957ab'];
  const rgb=h=>'rgb('+[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(', ')+')';
  const noActions=async()=>need(await frame.locator('a,form,button[type=submit]').count()===0,'PREVIEW_ACTION_PRESENT');
  await frame.locator('.sample-form input[readonly]').waitFor({state:'visible'});await noActions();
  for(let n=0;n<fields.length;n++){
   const [label]=fields[n],control=platform?e.getByRole('textbox',{name:label+' en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:label}).locator('input');
   await control.fill(colors[n]);
  }
  const waitComputed=async(selector,property,value)=>p.waitForFunction(({selector,property,value})=>getComputedStyle(document.querySelector('app-identidad-visual-editor .preview-frame '+selector))[property]===value,{selector,property,value},{timeout:15000});
  for(let n=0;n<fields.length;n++){
   const [,token,selector,property]=fields[n];
   await p.waitForFunction(({token,color})=>document.querySelector('app-identidad-visual-editor .preview-frame')?.style.getPropertyValue(token)===color,{token,color:colors[n]},{timeout:15000});
   if(token==='--preview-accent')continue;
   await waitComputed(selector,property,rgb(colors[n]));
  }
  need(await p.evaluate(()=>document.documentElement.style.cssText)===root,'ROOT_THEME_CHANGED_DURING_PREVIEW');
  stage='PUBLIC';await e.getByRole('button',{name:'Web pública',exact:true}).click();await e.getByRole('button',{name:'Móvil',exact:true}).click();
  await frame.locator('.sample-search input[readonly]').waitFor({state:'visible'});need(await frame.locator('.sample-categories span').count()===3,'CATEGORY_COUNT');
  await frame.locator('.sample-product').waitFor({state:'visible'});await noActions();
  await waitComputed('.sample-image','backgroundColor',rgb(colors[2]));await waitComputed('.sample-categories span','backgroundColor',rgb(colors[1]));
  stage='RESPONSIVE';for(const width of [360,375,1280]){await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:8000});}
  await e.getByRole('button',{name:'ERP',exact:true}).click();await e.getByRole('button',{name:'Escritorio',exact:true}).click();
  await frame.locator('.sample-erp').waitFor({state:'visible'});need(p.url()===url,'PREVIEW_EXTERNAL_NAVIGATION');
  stage='DISCARD';await e.getByRole('button',{name:platform?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
  const dialog=p.locator('.solqaryn-modal--s');await dialog.waitFor({state:'visible',timeout:10000});await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await e.getByText('Sin cambios pendientes',{exact:false}).waitFor({state:'visible',timeout:10000});await p.waitForFunction(before=>document.querySelector('app-identidad-visual-editor .preview-frame')?.getAttribute('style')===before,initial,{timeout:15000});
  need(await p.evaluate(()=>document.documentElement.style.cssText)===root,'ROOT_THEME_CHANGED');
  need(writes.length===0,'NON_AUTH_WRITE_ATTEMPT');
  return {scope,login:true,editor:true,tenant:platform?null:202,tokens:15,allApplied:true,erp:true,public:true,rootUnchanged:true,discard:true,localNavigation:true,noWrites:true,viewport:[360,375,1280]};
 }catch(err){let path='unknown';try{path=new URL(p.url()).pathname;}catch{}console.log('QA_VIS04_LIVE_DIAGNOSTIC '+JSON.stringify({scope,stage,path,error:safe(err),writes:writes.length}));throw Error(stage+'_'+safe(err));}
 finally{await c.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_VIS04_EPHEMERAL||'{}');delete process.env.QA_VIS04_EPHEMERAL;
 for(const k of ['platform','company']){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}need(s.platform!==s.company,'SECRET_REUSED');
 let browser;
 try{await preflight();result.preflight=true;browser=await chromium.launch({headless:true});
  for(const k of ['platform','company']){try{result[k]=await inspect(browser,k,s[k]);console.log('QA_VIS04_LIVE_SCOPE_PASS '+k);}catch(e){result[k]={verified:false,error:safe(e)};console.log('QA_VIS04_LIVE_SCOPE_FAIL '+k+' '+safe(e));}}
  await preflight();result.postflight=true;need(result.platform?.noWrites&&result.company?.noWrites,'LIVE_SCOPE_FAILED');console.log('QA_VIS04_LIVE=PASS scopes=2 no_preview_writes=PASS exact_revisions=PASS');
 }catch(e){result.error=safe(e);console.error(result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();delete s.platform;delete s.company;writeFileSync(process.env.RUNNER_TEMP+'/qa-vis04-live.json',JSON.stringify(result,null,2));}
})();
