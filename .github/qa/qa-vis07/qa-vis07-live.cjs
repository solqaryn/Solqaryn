'use strict';
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
const ADMIN='https://solqarynqa-nu.vercel.app',RENDER='https://solqaryn.onrender.com',PUBLIC='https://solqarynqapublica.vercel.app';
const release='394384cae6561d1b6b77d942b8eac5e14223b067';
const prefix='qa.vis07.20261228d.',sa='qa-vis07-sintetica-20261228d-a',sb='qa-vis07-sintetica-20261228d-b';
const a=202,newGlobal='#6a717f',oldGlobal='#5b6472',accentA='#16a34a',accentB='#7c3aed',widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const fields=['colorPrimario','colorSecundario','colorAcento','fondoPrincipal','fondoTarjetas','menuLateral','barraSuperior','encabezados','botonesPrincipales','textoPrincipal','textoSecundario','colorExito','colorAdvertencia','colorError','colorInformacion'];
const result={release,priorEvidence:{platformRun:52292551163,artifact:18049541244,sha256:'ee45ca3da325fb4abf4dd24cc74b86526af6992af70493dc6dd2d42d328194ee'},step:'START',preflight:false,postflight:false,platform:null,companyA:null,companyB:null,platformReader:null,companyReader:null,publicInherited:null,publicAB:null,crossTenant:null,stage:'PRECHECK'};
function checkpoint(scope,step){result.step=scope+'_'+step;console.log('QA_VIS07_STEP '+result.step);}
function need(x,code){if(!x)throw Error(code);}
const theme=x=>Object.fromEntries(fields.map(k=>[k,x?.[k]??'']));
const equal=(x,y)=>JSON.stringify(theme(x))===JSON.stringify(theme(y));
const safe=e=>String(e?.message||'').match(/^[A-Z0-9_]+$/)?.[0]||(/timeout/i.test(String(e))?'BROWSER_TIMEOUT':'BROWSER_ASSERTION_FAILED');
const status=r=>typeof r.status==='function'?r.status():r.status;
function match(r,method,path){return r.request().method()===method&&new URL(r.url()).pathname===path;}
async function data(r){need(status(r)===200,'API_STATUS_'+status(r));let j=await r.json();return j.data??j;}
async function requestTheme(){
 return data(await fetch(ADMIN+'/api/tema-visual',{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(45000)}));
}
async function health(){
 // Wake the authorized free-tier service before requiring exact runtime headers.
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const opts={cache:'no-store',redirect:'manual'};
 const transient=s=>[425,429,500,502,503,504].includes(s);
 async function wait(label,url,check){
   for(let attempt=1;attempt<=4;attempt++){
     let r;
     try{r=await fetch(url,{...opts,signal:AbortSignal.timeout(30000)});}
     catch{console.log('QA_VIS07_HEALTH '+label+' ATTEMPT '+attempt+' NETWORK_TIMEOUT');if(attempt===4)throw Error(label+'_NETWORK');await delay(8000);continue;}
     const v=await check(r);
     console.log('QA_VIS07_HEALTH '+label+' ATTEMPT '+attempt+' STATUS '+r.status+' '+v);
     if(v==='OK')return;
     if(v==='WRONG_REVISION'||v==='FORBIDDEN'||(!transient(r.status)&&v!=='NOT_READY'&&v!=='MISSING_REVISION'))throw Error(label+'_'+v);
     if(attempt===4)throw Error(label+'_'+v);
     await delay(8000);
   }
 }
 await wait('RENDER',RENDER+'/health/ready',async r=>{
   if(r.status!==200)return r.status===403?'FORBIDDEN':'HTTP_'+r.status;
   let j;try{j=await r.json();}catch{return 'NOT_READY';}
   return j.status==='ready'&&j.database==='connected'?'OK':'NOT_READY';
 });
 await wait('ADMIN',ADMIN+'/api/health',async r=>{
   if(r.status!==200)return r.status===403?'FORBIDDEN':'HTTP_'+r.status;
   const ba=r.headers.get('x-solqaryn-backend-commit'),fe=r.headers.get('x-solqaryn-frontend-commit');
   if((ba&&ba!==release)||(fe&&fe!==release))return 'WRONG_REVISION';
   return ba===release&&fe===release?'OK':'MISSING_REVISION';
 });
 await wait('PUBLIC',PUBLIC+'/',async r=>r.status===200&&(r.headers.get('x-robots-tag')||'').includes('noindex')?'OK':r.status===403?'FORBIDDEN':'HTTP_'+r.status);
 const priv=await fetch(PUBLIC+'/api/tema-visual/base',{...opts,signal:AbortSignal.timeout(30000)});
 need(priv.status===404,'PUBLIC_ISOLATION');
}
function fieldsExpected(scope,base,payload,accent){
 if(scope==='platform')return equal(payload,{...base,textoSecundario:newGlobal});
 if(payload?.seccion!=='tema'||!Number.isInteger(payload?.version))return false;
 const t=theme(payload?.identidadVisual?.tema);
 return t.colorAcento===accent&&t.textoSecundario===newGlobal&&fields.every(k=>['colorAcento','textoSecundario'].includes(k)||t[k]==='');
}
async function login(browser,scope,password,b,readOnly,base){
 const plat=scope.startsWith('platform'),tid=scope==='companyB'?b:a,pth=plat?'/api/tema-visual':'/api/empresa-configuracion/tenant/'+tid;
 const configPath=plat?'/api/tema-visual/base':pth;
 const ctx=await browser.newContext({baseURL:ADMIN,viewport:{width:1280,height:900}}),writes=[];
 try{
 await ctx.route('**/*',async rt=>{
  const r=rt.request(),u=new URL(r.url()),m=r.method();
  if(u.origin!==ADMIN)return rt.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/seleccionar-empresa','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)))return rt.continue();
  if(!readOnly&&!plat&&m==='PUT'&&u.pathname===pth&&writes.length===0&&fieldsExpected(scope,base,r.postDataJSON(),scope==='companyB'?accentB:accentA)){writes.push(m);return rt.continue();}
  writes.push('BLOCKED');return rt.abort();
 });
 checkpoint(scope,'LOGIN_FORM');const p=await ctx.newPage();await p.goto('/login',{waitUntil:'domcontentloaded'});
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+scope);await p.locator('input[formcontrolname="password"]').fill(password);
 checkpoint(scope,'LOGIN_RESPONSE');const loginResp=p.waitForResponse(r=>match(r,'POST','/api/auth/login'),{timeout:60000});
 await p.locator('form button[type="submit"]').click();const log=await data(await loginResp);
 need(log.nombreUsuario===prefix+scope&&Boolean(log.sesionPlataforma)===plat,'LOGIN_SCOPE');if(!plat)need(log.empresaEntradaId===tid,'TENANT_MISMATCH');
 checkpoint(scope,'LOGIN_NAVIGATION');await p.waitForURL(u=>u.origin===ADMIN&&u.pathname!=='/login',{timeout:60000});
 checkpoint(scope,'CONFIG_RESPONSE');const rPromise=p.waitForResponse(r=>match(r,'GET',configPath),{timeout:60000});
 await p.goto(plat?'/plataforma/configuracion':'/configuracion',{waitUntil:'domcontentloaded'});
 const r=await rPromise,d=await data(r),request=r.request(),headersAll=await request.allHeaders(),headers={...Object.fromEntries(Object.entries(headersAll).filter(([k])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(k))),origin:ADMIN,referer:ADMIN+(plat?'/plataforma/configuracion':'/configuracion')};
 checkpoint(scope,'EDITOR_VISIBLE');const ed=p.locator('app-identidad-visual-editor');await ed.waitFor({state:'visible',timeout:45000});
 checkpoint(scope,'THEME_CSS');await p.waitForFunction(()=>!!document.documentElement.style.getPropertyValue('--color-primary'),{},{timeout:30000});
 return {ctx,p,ed,writes,plat,tid,pth,configPath,d,headers};
 }catch(e){await ctx.close();throw e;}
}
const root=p=>p.evaluate(()=>document.documentElement.style.cssText);
const varOf=(p,v)=>p.evaluate(k=>document.documentElement.style.getPropertyValue(k).trim().toLowerCase(),v);
async function css(p,v,value){await p.waitForFunction(({v,value})=>document.documentElement.style.getPropertyValue(v).trim().toLowerCase()===value,{v,value},{timeout:30000});}
async function responsive(p,ed){
 for(const width of widths){
  await p.setViewportSize({width,height:900});await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+2,{},{timeout:4000});
  if(ed)for(const part of await ed.locator('.editor-layout,.editor-panel,.preview-frame,details,.palette-grid').all())need(await part.evaluate(x=>x.scrollWidth<=x.clientWidth+2),'EDITOR_OVERFLOW_'+width);
 }
 await p.setViewportSize({width:1280,height:900});return widths.length;
}
async function openGroups(ed){for(const detail of await ed.locator('details').all())if(!await detail.evaluate(x=>x.open))await detail.locator('summary').click();}
function input(ed,plat,label,key){return plat?ed.getByRole('textbox',{name:label+' en formato hexadecimal',exact:true}):ed.locator('mat-form-field').filter({hasText:label}).locator('input');}
async function inspectPublic(browser,slug,expected,checkWidths=false){
 const ctx=await browser.newContext({baseURL:PUBLIC,viewport:{width:1280,height:900}});
 try{
  await ctx.route('**/*',rt=>{const r=rt.request(),u=new URL(r.url());return u.origin===PUBLIC&&['GET','HEAD','OPTIONS'].includes(r.method())?rt.continue():rt.abort()});
  const p=await ctx.newPage(),reply=p.waitForResponse(r=>match(r,'GET','/servicio-publicacion-direccion'),{timeout:60000});
  await p.goto('/'+slug,{waitUntil:'domcontentloaded'});const d=await data(await reply);
  need(d.slug===slug&&d.basePath==='/'+slug&&d.principal===PUBLIC+'/'+slug&&equal(d.portada?.tema,expected),'PUBLIC_API_THEME');
  await p.locator('app-storefront').waitFor({state:'visible',timeout:60000});
  await css(p,'--color-accent',expected.colorAcento.toLowerCase());if(expected.textoSecundario===newGlobal)await css(p,'--color-text-muted',newGlobal);
  return {theme:true,css:true,widths:checkWidths?await responsive(p,null):0};
 }finally{await ctx.close();}
}
async function publicData(slug){const res=await fetch(PUBLIC+'/servicio-publicacion-direccion?ruta='+encodeURIComponent('/'+slug),{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(45000)});const j=await data(res);need(j.slug===slug&&j.portada?.tema,'PUBLIC_ROUTE');return j;}
async function actualProfile(session){
 const path=session.plat?'/api/tema-visual':'/api/tenant-context/'+session.tid+'/tema';
 const response=await session.p.request.get(ADMIN+path,{headers:session.headers,timeout:45000});
 return data(response);
}
async function editor(browser,scope,pw,b,base,otherSlug){
 const s=await login(browser,scope,pw,b,false,base),{p,ed}=s;
 try{
  const snapshot=await root(p),initial=await actualProfile(s),original=s.plat?s.d:s.d.identidadVisual?.tema;
  need(s.plat?equal(original,base):fields.every(k=>!(original?.[k])),'EDITOR_BASE_MISMATCH');
  checkpoint(scope,'OPEN_FIELDS');await openGroups(ed);const secondary=input(ed,s.plat,'Texto secundario','textoSecundario');
  checkpoint(scope,'FILL_SECONDARY');need(await secondary.count()===1,'SECONDARY_SELECTOR');await secondary.fill(newGlobal);if(!s.plat){checkpoint(scope,'FILL_ACCENT');const accent=input(ed,false,'Color de acento','colorAcento');need(await accent.count()===1,'ACCENT_SELECTOR');await accent.fill(scope==='companyA'?accentA:accentB);}
  checkpoint(scope,'CONTRAST');await ed.locator('[data-contraste-guardar="ok"]').waitFor({state:'visible',timeout:10000});
  need(await root(p)===snapshot&&s.writes.length===0&&equal(await actualProfile(s),initial),'PREVIEW_MUTATED');
  checkpoint(scope,'PREVIEW');await ed.getByRole('button',{name:'Web pública',exact:true}).click();await ed.getByRole('button',{name:'Móvil',exact:true}).click();
  await ed.locator('.preview-frame .sample-public').waitFor({state:'visible'});
  checkpoint(scope,'RESPONSIVE');const widthCount=await responsive(p,ed);
  checkpoint(scope,'SAVE');const writePromise=p.waitForResponse(r=>match(r,'PUT',s.pth),{timeout:60000});
  await ed.getByRole('button',{name:s.plat?'Guardar colores':'Guardar tema',exact:true}).click();const dlg=p.locator('.solqaryn-modal--s');
  await dlg.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  const response=await writePromise, saved=await data(response),payload=response.request().postDataJSON();
  need(s.writes.length===1&&s.writes[0]==='PUT','UNEXPECTED_WRITES');
  if(!s.plat)need(saved.version===s.d.version+1,'VERSION_NOT_ADVANCED');
  let expected=s.plat?{...base,textoSecundario:newGlobal}:{...initial,textoSecundario:newGlobal,colorAcento:scope==='companyA'?accentA:accentB};
  need(equal(await actualProfile(s),expected),'EFFECTIVE_API_THEME');
  await css(p,'--color-text-muted',newGlobal);if(!s.plat)await css(p,'--color-accent',expected.colorAcento);
  checkpoint(scope,'RELOAD');const reloaded=p.waitForResponse(r=>match(r,'GET',s.configPath),{timeout:60000});
  await p.reload({waitUntil:'domcontentloaded'});const back=await data(await reloaded);await ed.waitFor({state:'visible'});
  need(s.plat?equal(back,expected):(back.version===saved.version&&back.identidadVisual.tema.colorAcento===expected.colorAcento&&back.identidadVisual.tema.textoSecundario===newGlobal),'RELOAD_MISMATCH');
  await css(p,'--color-text-muted',newGlobal);if(!s.plat)await css(p,'--color-accent',expected.colorAcento);
  checkpoint(scope,'CALENDAR');const calendar=ed.getByRole('button',{name:'Abrir calendario estacional',exact:true});need(await calendar.isVisible(),'CALENDAR_MISSING');
  await calendar.click();await p.locator('app-tema-calendario').waitFor({state:'visible',timeout:45000});
  need(s.writes.length===1,'CALENDAR_OPEN_MUTATION');
  return {scope,login:true,previewNoWrites:true,contrast:true,widths:widthCount,save:true,reload:true,apiErpEquivalent:true,calendar:true,version:s.plat?null:saved.version,exactWrites:1,expected:theme(expected),payload};
 }finally{await s.ctx.close();}
}
async function reader(browser,scope,pw,b,base,platformPayload,tenantPayload){
 const s=await login(browser,scope,pw,b,true,base),{p,ed}=s;
 try{
  await openGroups(ed);need(await input(ed,s.plat,'Texto secundario','textoSecundario').isDisabled(),'READER_EDITABLE');
  need(await ed.getByRole('button',{name:s.plat?'Guardar colores':'Guardar tema',exact:true}).count()===0,'READER_SAVE_VISIBLE');
  const payload=s.plat?platformPayload:{...tenantPayload,version:s.d.version};
  const denied=await p.request.put(ADMIN+s.pth,{headers:s.headers,data:payload,timeout:45000});need(denied.status()===403,'READER_WRITE_NOT_DENIED');
  if(!s.plat){
   const path='/api/empresa-configuracion/tenant/'+b,denyRead=await p.request.get(ADMIN+path,{headers:s.headers,timeout:45000});need([403,404].includes(denyRead.status()),'CROSS_TENANT_READ');
   const denyWrite=await p.request.put(ADMIN+path,{headers:s.headers,data:payload,timeout:45000});need([403,404].includes(denyWrite.status()),'CROSS_TENANT_WRITE');
   result.crossTenant={read:denyRead.status(),write:denyWrite.status()};
  }
  need(s.writes.length===0,'READER_UI_WRITE');return {readOnly:true,denied:denied.status()};
 }finally{await s.ctx.close();}
}
async function main(){
 need(process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.CI==='true','QA_ONLY');
 const secret=JSON.parse(process.env.QA_VIS07_EPHEMERAL||'{}'),b=Number(secret.tenantB);
 need(Number.isInteger(b)&&b>202&&Object.keys(secret).length===5&&['platformreader','companyA','companyB','companyreader'].every(k=>/^Aa1![0-9a-f]{48}$/.test(secret[k])),'SECRET_FORMAT');
 const browser=await chromium.launch({headless:true});
 try{
  await health();result.preflight=true;const base=await requestTheme();need(base.textoSecundario===oldGlobal&&base.fondoPrincipal==='#f5f6f7','BASE_THEME_CHANGED');
  const preA=await publicData(sa),preB=await publicData(sb);need(preA.ambito!==preB.ambito&&equal(preA.portada.tema,base)&&equal(preB.portada.tema,base),'PUBLIC_A_B_BASE');
  const platform={expected:base,payload:{...base,textoSecundario:newGlobal}}; // Platform and public inheritance passed on same deployed revision in run 52292551163; no repeat or global writes.
  result.stage='COMPANY_A';const ca=await editor(browser,'companyA',secret.companyA,b,base);
  result.companyA=Object.fromEntries(Object.entries(ca).filter(([k])=>!['expected','payload'].includes(k)));
  const pa1=await publicData(sa),pb1=await publicData(sb);need(equal(pa1.portada.tema,ca.expected)&&equal(pb1.portada.tema,platform.expected),'AFFECTED_OTHER_TENANT');
  result.stage='COMPANY_B';const cb=await editor(browser,'companyB',secret.companyB,b,base);
  result.companyB=Object.fromEntries(Object.entries(cb).filter(([k])=>!['expected','payload'].includes(k)));
  result.stage='PUBLIC_AB';result.publicAB={A:await inspectPublic(browser,sa,ca.expected,true),B:await inspectPublic(browser,sb,cb.expected,true),distinct:true};
  result.stage='READERS';result.platformReader=await reader(browser,'platformreader',secret.platformreader,b,base,platform.payload,ca.payload);
  result.companyReader=await reader(browser,'companyreader',secret.companyreader,b,base,platform.payload,ca.payload);
  await health();result.postflight=true;result.stage='PASS';
 }finally{await browser.close();}
}
main().catch(e=>{result.failure=safe(e);process.exitCode=1;}).finally(()=>{writeFileSync(process.env.RUNNER_TEMP+'/qa-vis07-live.json',JSON.stringify(result,null,2));console.log('QA_VIS07_LIVE_'+(result.stage==='PASS'?'PASS':'FAILED_'+result.stage+'_'+result.step+'_'+result.failure));});
