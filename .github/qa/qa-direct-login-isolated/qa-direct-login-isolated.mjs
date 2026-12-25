import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));const {chromium}=require('playwright');
const admin='http://127.0.0.1:4200';const apiOrigin='http://localhost:5005';
const {readFileSync}=await import('node:fs');
const fixture=JSON.parse(readFileSync(process.env.QA_DIRECT_LOCAL_FIXTURE,'utf8'));
const sha=process.env.GITHUB_SHA;
const pass=(cond,label)=>{if(!cond)throw Error(label);};
pass(process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','scope');
pass(/^[0-9a-f]{40}$/.test(sha||'')&&/^qalogin[a-f0-9]{10}$/.test(fixture.tag||''),'fixture tag');
const kinds=['global','dual','single','multi','none'];
pass(fixture.actors?.length===kinds.length,'fixture actors');
for(let i=0;i<kinds.length;i++){
 const x=fixture.actors[i];pass(x.kind===kinds[i]&&x.user===fixture.tag+kinds[i]&&typeof x.password==='string'&&x.password.length>=35,'fixture identity');
}
pass(Number.isSafeInteger(fixture.a)&&Number.isSafeInteger(fixture.b)&&fixture.a>0&&fixture.b>0&&fixture.a!==fixture.b,'fixture tenancy');
pass(/^http:\/\/127\.0\.0\.1:4200$/.test(admin)&&/^http:\/\/localhost:5005$/.test(apiOrigin),'isolated local only');
const h=await fetch('http://127.0.0.1:5005/health/ready',{signal:AbortSignal.timeout(10000),redirect:'error'});const health=await h.json();pass(h.ok&&health.status==='ready'&&health.database==='connected','isolated MySQL readiness');console.log('QA_DIRECT_LOCAL_READY=PASS');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
const noSelector=async p=>pass(await p.locator('app-tenant-selector,#empresa-id,input[name="empresaId"]').count()===0,'selector exposed');
const valid=async(r,label)=>{pass(r.ok(),label+' HTTP '+r.status());const j=await r.json();pass(j.success===true&&j.data!=null,label);return j.data;};
async function login(actor,width, expected){
 const ctx=await browser.newContext({baseURL:admin,viewport:{width,height:900}});
 await ctx.route('**/*',route=>[admin,apiOrigin,'http://127.0.0.1:5005'].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
 const p=await ctx.newPage();await p.goto('/login',{timeout:90000});await noSelector(p);
 // A forged previous enterprise preference must not determine scope.
 await p.evaluate(id=>localStorage.setItem('solqaryn_empresa_solicitada_id',String(id)),fixture.b);
 await p.locator('input[formcontrolname="nombreUsuario"]').fill(actor.user);
 await p.locator('input[formcontrolname="password"]').fill(actor.password);
 const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/auth/login'&&r.request().method()==='POST',{timeout:90000});
 await p.locator('button[type="submit"]').click();const r=await response;
 pass(r.request().postDataJSON().accesoDirecto===true,'direct server request');
 if(expected===null){pass(r.status()===403,'ambiguous/absent denied');await p.getByRole('alert').waitFor({timeout:30000});await noSelector(p);pass(new URL(p.url()).pathname==='/login','denied remains login');pass(await p.evaluate(()=>localStorage.getItem('solqaryn_token'))===null,'denied no session');await ctx.close();return null;}
 const data=await valid(r,'login');
 await p.waitForURL(u=>u.pathname===expected,{timeout:90000});await noSelector(p);
 pass(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'responsive');
 return {p,ctx,data};
}
async function api(s,path,extra={}){return s.ctx.request.get('http://127.0.0.1:5005'+path,{headers:{Authorization:'Bearer '+s.data.token,...extra},maxRedirects:0});}
try{
 for(const [i,k] of ['global','dual'].entries()){
  const s=await login(fixture.actors[i],i?1280:320,'/plataforma');
  pass(s.data.sesionPlataforma===true&&s.data.empresaEntradaId==null,'global scope');
  await s.p.getByRole('heading',{name:'Administración de plataforma',exact:true}).waitFor({timeout:90000});
  pass(await s.p.locator('app-empresa-configuracion-tenant-card').count()===0,'no tenant settings');
  pass(await s.p.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))===null,'no tenant preference');
  const capa=await valid(await api(s,'/empresa-configuracion/plataforma/capacidades'),'platform grants');pass(capa.ver===true,'global grant');
  const directory=await api(s,'/empresas/plataforma');pass(directory.ok(),'global company administration');
  pass([403,404].includes((await api(s,'/tenant-context/'+fixture.a)).status()),'platform cannot acquire tenant');
  pass([403,404].includes((await api(s,'/tenant-context/'+fixture.a,{'X-Empresa-Id':String(fixture.a)})).status()),'forged header denied');
  await s.p.reload({timeout:90000});await s.p.getByRole('heading',{name:'Administración de plataforma',exact:true}).waitFor({timeout:90000});
  if(i===0){for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
   await s.p.setViewportSize({width,height:900});await s.p.getByRole('heading',{name:'Administración de plataforma',exact:true}).waitFor();
   pass(await s.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'platform viewport '+width);await noSelector(s.p);
  }console.log('QA_DIRECT_LOCAL_PLATFORM_WIDTHS_16=PASS');}
  await s.p.goto('/dashboard',{timeout:90000});await s.p.waitForURL(u=>u.pathname==='/plataforma',{timeout:90000});await noSelector(s.p);
  await s.ctx.close();console.log('QA_DIRECT_LOCAL_'+k.toUpperCase()+'=PASS');
 }
 const s=await login(fixture.actors[2],390,'/dashboard');pass(s.data.empresaEntradaId===fixture.a&&!s.data.sesionPlataforma,'unique company');
 const ctx=await valid(await api(s,'/tenant-context/'+fixture.a),'own tenant');pass(ctx.empresaId===fixture.a,'own scope');
 pass([403,404].includes((await api(s,'/tenant-context/'+fixture.b,{'X-Empresa-Id':String(fixture.b)})).status()),'cross tenant denied');
 const cap=await valid(await api(s,'/empresa-configuracion/plataforma/capacidades'),'company capabilities');pass(cap.ver===false,'no global grant');
 await s.p.reload({timeout:90000});await s.p.waitForURL(u=>u.pathname==='/dashboard',{timeout:90000});await noSelector(s.p);await s.ctx.close();
 console.log('QA_DIRECT_LOCAL_SINGLE=PASS');
 await login(fixture.actors[3],390,null);await login(fixture.actors[4],1280,null);console.log('QA_DIRECT_LOCAL_AMBIGUOUS_AND_NONE=PASS');
 console.log('QA_DIRECT_LOCAL_BROWSER=PASS');
}catch(e){let msg=String(e?.message??'unknown');for(const a of fixture.actors){msg=msg.split(a.password).join('[redacted]').split(a.user).join('[fixture]');}console.error('QA_DIRECT_LOCAL_BROWSER=FAIL',msg.replace(/Bearer\s+\S+/g,'[redacted]').slice(0,180));process.exitCode=1;}finally{await browser.close();}

