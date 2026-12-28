'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const release='394384cae6561d1b6b77d942b8eac5e14223b067',apiRelease='394384cae6561d1b6b77d942b8eac5e14223b067';
const result={release,apiRelease,preflight:false,postflight:false,platform:null,company:null};
const actors={platform:'qa.vis06.platform.20261228f',company:'qa.vis06.company.20261228f'},marker='QA VIS06 TEMP 20261228F';
function need(a,b){if(!a)throw Error(b);}
function safe(e){return String(e?.message||'').match(/^[A-Z_0-9]+$/)?.[0]||'BROWSER_ASSERTION_FAILED';}
function fecha(utc,zone,min){const v=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(Date.parse(utc)+min*60000));
const p=k=>v.find(x=>x.type===k).value;return p('year')+'-'+p('month')+'-'+p('day')+'T'+p('hour')+':'+p('minute');}
async function health(){
 const h=await fetch(ADMIN+'/api/health',{cache:'no-store',redirect:'manual'});
 need(h.status===200&&h.headers.get('x-solqaryn-backend-commit')===apiRelease&&h.headers.get('x-solqaryn-frontend-commit')===release,'REVISION_MISMATCH');
 const ready=await fetch(RENDER+'/health/ready',{cache:'no-store',redirect:'manual'}),j=await ready.json();
 need(ready.status===200&&j.status==='ready'&&j.database==='connected','RENDER_NOT_READY');
 const pub=await fetch(PUBLIC+'/',{cache:'no-store',redirect:'manual'}),privateRoute=await fetch(PUBLIC+'/api/tema-calendario/plataforma',{redirect:'manual',cache:'no-store'});
 need(pub.status===200&&[401,403,404].includes(privateRoute.status),'PUBLIC_ISOLATION');
}
async function inspect(browser,scope,password){
 const plata=scope==='platform',path=plata?'/api/tema-calendario/plataforma':'/api/tema-calendario/empresa/202';
 const c=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}}),writes=[];
 let stage='SETUP',p;
 try{
  await c.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url()),m=r.method();
    if(u.origin!==ADMIN)return route.abort();
    if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return route.continue();
    if(m==='PUT'&&u.pathname===path){const j=r.postDataJSON();if(j?.version===0&&j.programaciones?.length===1&&j.programaciones[0].nombre===marker&&j.programaciones[0].activa===false){writes.push(m+' calendar');return route.continue();}}
    if(m==='POST'&&u.pathname===path+'/restaurar'){const j=r.postDataJSON();if(j?.version===1&&j.versionAnterior===0){writes.push(m+' restore');return route.continue();}}
    writes.push('BLOCKED_OTHER_WRITE');return route.abort();
  });
  p=await c.newPage();stage='LOGIN';await p.goto('/login',{waitUntil:'domcontentloaded'});
  await p.locator('input[formcontrolname="nombreUsuario"]').fill(actors[scope]);await p.locator('input[formcontrolname="password"]').fill(password);
  const l=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/auth/login',{timeout:45000});
  await p.locator('form button[type="submit"]').click();const r=await l;need(r.status()===200,'LOGIN_HTTP');const u=(await r.json()).data;
  need(u?.nombreUsuario===actors[scope]&&Boolean(u.sesionPlataforma)===plata,'LOGIN_SCOPE');if(!plata)need(u.empresaEntradaId===202,'TENANT_MISMATCH');
  await p.waitForURL(v=>v.origin===ADMIN&&v.pathname!=='/login',{timeout:45000});stage='CONFIG';await p.goto(plata?'/plataforma/configuracion':'/configuracion',{waitUntil:'domcontentloaded'});
  const abrir=async()=>{
    const ed=p.locator('app-identidad-visual-editor');await ed.waitFor({state:'visible',timeout:45000});
    const [rr]=await Promise.all([p.waitForResponse(x=>x.request().method()==='GET'&&new URL(x.url()).pathname===path,{timeout:45000}),ed.getByRole('button',{name:'Abrir calendario estacional',exact:true}).click()]);
    need(rr.status()===200,'CALENDAR_GET');const d=(await rr.json()).data,cal=p.locator('app-tema-calendario');await cal.waitFor({state:'visible'});await cal.getByText('Versión '+d.version+' · Zona horaria:',{exact:false}).waitFor({state:'visible'});return {d,cal};
  };
  const {d,cal}=await abrir();need(d.version===0&&d.programaciones.length===0&&d.zonaHoraria,'BASELINE_NOT_EMPTY');
  await p.waitForFunction(()=>!!document.documentElement.style.getPropertyValue('--color-primary'),{},{timeout:20000});
  const root=await p.evaluate(()=>document.documentElement.style.cssText);
  stage='PREVIEW';await cal.getByRole('button',{name:'Agregar temporada',exact:true}).click();
  const row=cal.locator('.temporada');await row.getByLabel('Nombre',{exact:true}).fill(marker);
  await row.getByLabel('Inicio local',{exact:true}).fill(fecha(d.ahoraUtc,d.zonaHoraria,1440));await row.getByLabel('Fin local',{exact:true}).fill(fecha(d.ahoraUtc,d.zonaHoraria,2880));
  await row.getByLabel('Prioridad',{exact:true}).fill('5');await row.getByLabel('Paleta',{exact:true}).selectOption('Natural');
  need(await row.getByRole('switch').getAttribute('aria-checked')==='false','ACTIVE_UNEXPECTED');
  await cal.getByLabel('Vista previa estacional sin publicar').waitFor({state:'visible'});
  need(await p.evaluate(()=>document.documentElement.style.cssText)===root&&writes.length===0,'PREVIEW_MUTATION');
  for(const width of [360,375,1280]){await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:8000});}
  stage='SAVE';await cal.getByRole('button',{name:'Guardar calendario',exact:true}).click();
  const modal=p.locator('.solqaryn-modal--s');await modal.waitFor({state:'visible'});
  const [wr]=await Promise.all([p.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname===path),modal.getByRole('button',{name:'Guardar cambios',exact:true}).click()]);
  need(wr.status()===200,'SAVE_HTTP');const saved=(await wr.json()).data;
  need(saved.version===1&&saved.programaciones.length===1&&saved.programaciones[0].nombre===marker&&!saved.programaciones[0].activa&&saved.programacionVigente===null,'SAVE_RESULT');
  stage='RELOAD';await p.reload();const loaded=await abrir();need(loaded.d.version===1&&loaded.d.programaciones[0].nombre===marker,'PERSISTENCE');
  await p.waitForFunction(before=>document.documentElement.style.cssText===before,root,{timeout:20000});
  stage='RESTORE';await loaded.cal.getByLabel('Restaurar versión',{exact:true}).selectOption({label:'Versión 0'});
  await loaded.cal.getByRole('button',{name:'Restaurar revisión de calendario',exact:true}).click();await modal.waitFor({state:'visible'});
  const [rr]=await Promise.all([p.waitForResponse(x=>x.request().method()==='POST'&&new URL(x.url()).pathname===path+'/restaurar'),modal.getByRole('button',{name:'Restaurar',exact:true}).click()]);
  need(rr.status()===200,'RESTORE_HTTP');const restored=(await rr.json()).data;
  need(restored.version===2&&restored.programaciones.length===0&&restored.versionesRestaurables.includes(1),'RESTORE_RESULT');
  await p.waitForFunction(before=>document.documentElement.style.cssText===before,root,{timeout:20000});
  need(JSON.stringify(writes)===JSON.stringify(['PUT calendar','POST restore']),'UNEXPECTED_WRITES');
  return {scope,tenant:plata?null:202,login:true,previewNoWrites:true,inactiveOnly:true,versionSaved:1,reload:true,rollbackVersion:2,baseUnchanged:true,viewport:[360,375,1280],exactWrites:2};
 }catch(e){console.log('QA_VIS06_LIVE_DIAGNOSTIC '+JSON.stringify({scope,stage,error:safe(e),writes:writes.length}));throw Error(stage+'_'+safe(e));}
 finally{await c.close();}
}
(async()=>{
 need(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','SCOPE_DENIED');
 const s=JSON.parse(process.env.QA_VIS06_EPHEMERAL||'{}');delete process.env.QA_VIS06_EPHEMERAL;
 for(const k of ['platform','company']){need(typeof s[k]==='string'&&s[k].length>=24,'SECRET_INVALID');console.log('::add-mask::'+s[k]);}need(s.platform!==s.company,'SECRET_REUSED');
 let browser;try{await health();result.preflight=true;browser=await chromium.launch({headless:true});
 for(const k of ['platform','company']){try{result[k]=await inspect(browser,k,s[k]);console.log('QA_VIS06_LIVE_SCOPE_PASS '+k);}catch(e){result[k]={verified:false,error:safe(e)};console.log('QA_VIS06_LIVE_SCOPE_FAIL '+k+' '+safe(e));}}
 await health();result.postflight=true;need(result.platform?.rollbackVersion===2&&result.company?.rollbackVersion===2,'LIVE_SCOPE_FAILED');console.log('QA_VIS06_LIVE=PASS scopes=2 inactive_only=PASS rollback=PASS');
 }catch(e){result.error=safe(e);console.error(result.error);process.exitCode=1;}finally{if(browser)await browser.close();delete s.platform;delete s.company;writeFileSync(process.env.RUNNER_TEMP+'/qa-vis06-live.json',JSON.stringify(result,null,2));}
})();
