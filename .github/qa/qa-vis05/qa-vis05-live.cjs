'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com';
const release='fa8eb28f4f2335b7fe13fbcf108a07dd018c659b',apiRelease='fa8eb28f4f2335b7fe13fbcf108a07dd018c659b';
const result={release,apiRelease,preflight:false,postflight:false,platform:null,company:null};
const actors={platform:'qa.vis05.platform.20261228e',company:'qa.vis05.company.20261228e'};
function need(ok,c){if(!ok)throw Error(c);}
function safe(e){return String(e?.message??'').match(/^[A-Z0-9_]+$/)?.[0]??'BROWSER_ASSERTION_FAILED';}
async function preflight(){
 const h=await fetch(ADMIN+'/api/health',{redirect:'manual',cache:'no-store'});
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===apiRelease&&h.headers.get('x-solqaryn-frontend-commit')===release,'REVISION_ADMIN_MISMATCH');
 const pub=await fetch('https://solqarynqapublica.vercel.app/',{redirect:'manual',cache:'no-store'}),denied=await fetch('https://solqarynqapublica.vercel.app/api/empresa-configuracion',{redirect:'manual',cache:'no-store'});
 need(pub.status===200&&[401,403,404].includes(denied.status),'PUBLIC_ISOLATION_FAILED');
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
  const panel=e.getByRole('region',{name:'Contraste accesible del borrador'});
  await panel.waitFor({state:'visible'});need(await panel.locator('.contrast-list li').count()===17,'CONTRAST_PAIR_COUNT');
  const waitStatus=kind=>p.waitForFunction(k=>document.querySelector('[data-contraste-guardar]')?.getAttribute('data-contraste-guardar')===k,kind,{timeout:15000});
  const ratio=async(loc,outline=false)=>loc.evaluate((node,isOutline)=>{
    const css=getComputedStyle(node),rgb=c=>c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),l=c=>{const [r,g,b]=rgb(c);return .2126*r+.7152*g+.0722*b;};
    const a=l(isOutline?css.outlineColor:css.color),b=l(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  },outline);
  stage='STATES';await frame.getByText('Cargando ejemplo',{exact:true}).waitFor({state:'visible'});await frame.locator('.sample-placeholder-states span').filter({hasText:'Sin registros de ejemplo'}).waitFor({state:'visible'});
  await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>getComputedStyle(document.querySelector('.sample-skeleton')).animationName==='none');
  for(const k of ['success','warning','danger','info'])need(await ratio(frame.locator('.sample-'+k))>=4.5,'STATE_CONTRAST');
  need(await ratio(frame.locator('.sample-form input.sample-focus'),true)>=3,'FOCUS_CONTRAST');
  stage='RULE';
  for(const detail of await e.locator('details').all())if(!(await detail.evaluate(el=>el.open)))await detail.locator('summary').click();
  const input=label=>platform?e.getByRole('textbox',{name:label+' en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:label}).locator('input');
  const main=input('Texto principal'),secondary=input('Texto secundario'),heading=input('Encabezados'),bg=input('Fondo principal'),surface=input('Fondo de tarjetas');
  await e.getByRole('button',{name:'Festiva',exact:true}).click();await waitStatus('ok');
  await bg.fill('#121212');await surface.fill('#1d1d1d');await main.fill('#ffffff');await secondary.fill('#d1d5db');await heading.fill('#f8fafc');await waitStatus('ok');
  await bg.fill('#ffffff');await surface.fill('#000000');for(const x of [main,secondary,heading])await x.fill('#757575');await waitStatus('ok');
  await e.getByRole('button',{name:'Institucional',exact:true}).click();await waitStatus('ok');
  await main.fill('#ffffff');await waitStatus('bloqueado');need(await main.inputValue()==='#ffffff','SILENT_REPLACEMENT');
  need(await e.getByRole('button',{name:platform?'Guardar colores':'Guardar tema',exact:true}).isDisabled(),'UNSAFE_SAVE_ENABLED');
  stage='SUGGEST';const suggestion=panel.getByRole('button',{name:'Aplicar sugerencia Texto principal',exact:true});await suggestion.focus();await p.keyboard.press('Enter');await waitStatus('ok');need(await main.inputValue()!=='#ffffff','SUGGESTION_NOT_APPLIED');
  need(await p.evaluate(()=>document.documentElement.style.cssText)===root,'ROOT_THEME_CHANGED_DURING_PREVIEW');
  stage='PUBLIC';await e.getByRole('button',{name:'Web pública',exact:true}).click();await e.getByRole('button',{name:'Móvil',exact:true}).click();await frame.locator('.sample-public').waitFor({state:'visible'});
  need(await ratio(frame.locator('.sample-action'))>=4.5,'PUBLIC_BUTTON_CONTRAST');need(await ratio(frame.locator('.sample-categories span').first())>=4.5,'PUBLIC_CATEGORY_CONTRAST');
  for(const width of [360,375,1280]){await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:8000});}
  need(p.url()===url,'PREVIEW_EXTERNAL_NAVIGATION');
  stage='DISCARD';await e.getByRole('button',{name:platform?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
  const dialog=p.locator('.solqaryn-modal--s');await dialog.waitFor({state:'visible',timeout:10000});await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await e.getByText('Sin cambios pendientes',{exact:false}).waitFor({state:'visible',timeout:10000});await p.waitForFunction(before=>document.querySelector('app-identidad-visual-editor .preview-frame')?.getAttribute('style')===before,initial,{timeout:15000});
  need(await p.evaluate(()=>document.documentElement.style.cssText)===root,'ROOT_THEME_CHANGED');
  need(writes.length===0,'NON_AUTH_WRITE_ATTEMPT');
  return {scope,login:true,editor:true,tenant:platform?null:202,pairs:17,minimumText:4.5,minimumControl:3,blockedUnsafe:true,explicitSuggestion:true,states:true,reducedMotion:true,rootUnchanged:true,discard:true,noWrites:true,viewport:[360,375,1280]};
 }catch(err){let path='unknown';try{path=new URL(p.url()).pathname;}catch{}console.log('QA_VIS05_LIVE_DIAGNOSTIC '+JSON.stringify({scope,stage,path,error:safe(err),writes:writes.length}));throw Error(stage+'_'+safe(err));}
 finally{await c.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_VIS05_EPHEMERAL||'{}');delete process.env.QA_VIS05_EPHEMERAL;
 for(const k of ['platform','company']){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}need(s.platform!==s.company,'SECRET_REUSED');
 let browser;
 try{await preflight();result.preflight=true;browser=await chromium.launch({headless:true});
  for(const k of ['platform','company']){try{result[k]=await inspect(browser,k,s[k]);console.log('QA_VIS05_LIVE_SCOPE_PASS '+k);}catch(e){result[k]={verified:false,error:safe(e)};console.log('QA_VIS05_LIVE_SCOPE_FAIL '+k+' '+safe(e));}}
  await preflight();result.postflight=true;need(result.platform?.noWrites&&result.company?.noWrites,'LIVE_SCOPE_FAILED');console.log('QA_VIS05_LIVE=PASS scopes=2 no_preview_writes=PASS exact_revisions=PASS');
 }catch(e){result.error=safe(e);console.error(result.error);process.exitCode=1;}
 finally{if(browser)await browser.close();delete s.platform;delete s.company;writeFileSync(process.env.RUNNER_TEMP+'/qa-vis05-live.json',JSON.stringify(result,null,2));}
})();
