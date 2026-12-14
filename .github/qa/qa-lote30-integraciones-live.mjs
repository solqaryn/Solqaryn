import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 30 cierre integraciones LIVE','QA scope');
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
const aId=spec.a.tenant,bId=spec.b.tenant,raw=String(aId);
const own='/empresa-configuracion/tenant/'+aId,other='/empresa-configuracion/tenant/'+bId;
const mailPath=id=>'/email-empresarial/tenants/'+id;
const waPath='/whatsapp/iniciar-whatsapp';
const recipient='fixture@example.invalid';
const body={destinatario:recipient,asunto:'QA cola local',cuerpoHtml:'<p>QA sin despacho</p>',correlationId:spec.correlation};
check(spec.correlation===spec.a.user.slice(0,-1)&&spec.logo==="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGMUy5vJQAgwEVQxqmgAFAEAAjkBNds9mDsAAAAASUVORK5CYII="&&/^\+120255501[0-9]{2}$/.test(spec.waA)&&/^\+120255501[0-9]{2}$/.test(spec.waB)&&spec.waA!==spec.waB,'exact synthetic data');
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function mailValue(x){check(x.empresaId===aId&&/^[a-f0-9-]{36}$/i.test(x.mensajeId)&&x.destinatario===recipient&&x.asunto===body.asunto&&x.correlationId===spec.correlation&&(x.estado===0||x.estado==='Pendiente')&&x.intentos===0&&x.providerMessageId===null,'durable unsent email');}
async function waResponse(r,status=200){
  check(r.headers()['x-solqaryn-environment']==='QA'&&r.status()===status,'WhatsApp HTTP expected '+status+' received '+r.status());
  if(status>=400)return null;
  const x=await r.json();
  check(x.status==='CONFIGURADA_SIN_SESION'&&x.numeroTelefonoE164===spec.waA&&x.qr===null&&x.requiereProveedorSesion===true,'real WhatsApp configured, no QR/provider');
  check(Object.keys(x).sort().join(',')==='numeroTelefonoE164,qr,requiereProveedorSesion,status','WhatsApp exposes no provider secrets');
  return x;
}
async function waCall(ctx,id,status){const r=await ctx.post(origin+'/api'+waPath,{data:{empresaId:id},maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});return waResponse(r,status);}
async function register(ctx,id,key,data,status){check(typeof key==='string'&&/^[A-Za-z0-9_-]{8,160}$/.test(key),'idempotency key');const r=await ctx.post(origin+'/api'+mailPath(id),{headers:{'Idempotency-Key':key},data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});return envelope(r,status);}
async function main(){
 const anonymous=await request.newContext({ignoreHTTPSErrors:false});const browser=await chromium.launch({headless:true,timeout:30000});let a,b,ctx,permit=null,writes=0,blocked=0,externalBlocked=0,key=null;
 try{
  a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
  stage='initial RBAC and fixture readback';
  const initial=await call(a,'GET',own),otherInitial=await call(b,'GET',other);
  check(initial.empresaId===aId&&initial.nombre===spec.a.user&&initial.logoUrl===spec.logo&&otherInitial.empresaId===bId&&otherInitial.nombre===spec.b.user&&otherInitial.logoUrl===spec.logo,'isolated local logos');
  const caps=await call(a,'GET','/empresa-configuracion/plataforma/capacidades');check(['ver','editar','crear','activar','desactivar'].every(k=>caps[k]===false),'no platform grants');
  await call(a,'GET',other,undefined,403);await call(b,'GET',own,undefined,403);
  await call(b,'DELETE',own+'/logo',undefined,403);await call(a,'DELETE',other+'/logo',undefined,403);await call(b,'DELETE',other+'/logo',undefined,403);
  await waCall(a,bId,403);await waCall(b,aId,403);await waCall(b,bId,403);
  await register(b,bId,'qa-denied-'+spec.correlation,body,403);await register(a,bId,'qa-cross-'+spec.correlation,body,403);
  check((await call(a,'GET',mailPath(aId)+'?pagina=1&tamano=25')).total===0&&(await call(b,'GET',mailPath(bId)+'?pagina=1&tamano=25')).total===0,'empty mail queues');
  console.log('QA_LOTE30_INTEGRATIONS_RBAC=PASS');
  ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    const q=route.request(),u=new URL(q.url()),m=q.method();
    if(u.origin!==origin){externalBlocked++;await route.abort();return;}
    if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
    if(permit&&m===permit.method&&u.pathname==='/api'+permit.path){
      const headers=await q.allHeaders();let matched=false;
      try{
        matched=headers['x-empresa-id']===raw&&headers.authorization?.startsWith('Bearer ')&&
          (m==='DELETE'?q.postData()===null:equal(q.postDataJSON(),permit.body));
        if(matched&&permit.path===mailPath(aId)){
          key=headers['idempotency-key'];
          matched=typeof key==='string'&&/^[A-Za-z0-9_-]{8,160}$/.test(key);
        }
      }catch{/* fail closed */}
      if(matched){permit=null;writes++;return route.continue();}
    }
    blocked++;await route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(60000);
  stage='browser login and tenant';
  await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
  const form=page.locator('app-login form[aria-labelledby="login-title"]');
  await expect(form).toBeVisible();await form.locator('input[autocomplete="username"]').fill(spec.a.user);
  await form.locator('input[autocomplete="current-password"]').fill(spec.a.password);
  const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
  check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
  await page.locator('#empresa-id').fill(raw);
  const [mr]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  const membership=await envelope(mr,200);
  check(membership.empresaId===aId&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
  await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
  stage='open configuration and local logo';
  await page.goto(origin+'/configuracion',{waitUntil:'domcontentloaded'});
  const config=page.locator('app-empresa-configuracion-tenant-card'),wa=page.locator('app-whatsapp-business-card'),mail=page.locator('app-email-empresarial-card');
  await expect(config.locator('form.tenant-form')).toBeVisible();await expect(wa).toBeVisible();await expect(mail).toBeVisible();
  const img=config.getByRole('img',{name:'Logo actual de la empresa'});
  await expect(img).toHaveAttribute('src',spec.logo);await expect.poll(()=>img.evaluate(x=>x.complete&&x.naturalWidth>0)).toBe(true);
  await img.screenshot({path:join(process.env.RUNNER_TEMP,'qa-lote30-integraciones-logo-before.png')});
  async function ui(method,path,button,data,status,parser=envelope){
    check(permit===null,'no overlapping UI operations');
    permit={method,path,body:data};
    await expect(button).toBeEnabled();
    const [r]=await Promise.all([reply(page,method,path),button.click()]);
    check(permit===null,'exact UI operation consumed');
    return parser(r,status);
  }
  stage='email real UI registration';
  const composer=mail.locator('section[aria-labelledby="email-envio-title"]');
  await composer.locator('input[type="email"]').fill(body.destinatario);
  await composer.getByLabel('Asunto',{exact:true}).fill(body.asunto);
  await composer.getByLabel('Contenido HTML',{exact:true}).fill(body.cuerpoHtml);
  await composer.getByLabel('Correlation ID',{exact:false}).fill(body.correlationId);
  const registered=await ui('POST',mailPath(aId),composer.getByRole('button',{name:'Registrar en cola',exact:true}),body,202);
  mailValue(registered);check(key!==null,'captured UI idempotency key');
  const messageId=registered.mensajeId;
  await expect(mail.getByText(messageId,{exact:true})).toBeVisible();
  mailValue(await call(a,'GET',mailPath(aId)+'/'+messageId));
  const replay=await register(a,aId,key,body,202);mailValue(replay);check(replay.mensajeId===messageId,'exact idempotent replay');
  await register(a,aId,key,{...body,asunto:'QA divergente'},409);
  await call(b,'GET',mailPath(aId)+'/'+messageId,undefined,403);
  await call(a,'GET',mailPath(bId),undefined,403);
  await call(b,'GET',mailPath(bId)+'/'+messageId,undefined,404);
  const listed=await call(a,'GET',mailPath(aId)+'?pagina=1&tamano=25&correlationId='+encodeURIComponent(spec.correlation));
  check(listed.total===1&&listed.items.length===1&&listed.items[0].mensajeId===messageId,'single durable queue record');
  check((await call(b,'GET',mailPath(bId)+'?pagina=1&tamano=25')).total===0,'B queue unchanged');
  console.log('QA_LOTE30_INTEGRATIONS_EMAIL=PASS ui202=true replay=true conflict409=true no_dispatch=true');
  stage='WhatsApp real UI positive';
  await ui('POST',waPath,wa.getByRole('button',{name:'Consultar / iniciar conexión',exact:true}),{empresaId:aId},200,waResponse);
  await expect(wa.locator('.status-chip')).toHaveAttribute('data-state','CONFIGURADA_SIN_SESION');
  await expect(wa.getByRole('img',{name:'QR no disponible'})).toBeVisible();
  await expect(wa.locator('img.qr')).toHaveCount(0);
  await expect(wa.locator('.connection-panel')).toContainText(spec.waA);
  await waCall(a,aId,200);
  console.log('QA_LOTE30_INTEGRATIONS_WHATSAPP=PASS ui200=true no_qr=true no_provider=true');
  stage='local logo real UI restore';
  const restored=await ui('DELETE',own+'/logo',config.getByRole('button',{name:'Quitar logo'}),undefined,200);
  check(restored.empresaId===aId&&restored.logoUrl===null,'positive logo restore');
  await expect(config.getByLabel('Empresa sin logo')).toBeVisible();
  check((await call(a,'GET',own)).logoUrl===null,'independent logo readback');
  check(equal(await call(b,'GET',other),otherInitial),'B logo and configuration untouched');
  console.log('QA_LOTE30_INTEGRATIONS_LOGO=PASS preview=true restore200=true isolated_upload_evidence=true');
  stage='responsive and persisted readback';
  for(const width of [320,768,1280]){
    await page.setViewportSize({width,height:900});
    await expect(config.getByLabel('Empresa sin logo')).toBeVisible();
    await expect(wa.locator('.status-chip')).toHaveAttribute('data-state','CONFIGURADA_SIN_SESION');
    await expect(mail.getByText(messageId,{exact:true})).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    if(width===320||width===1280){
      for(const [card,name] of [[config,'logo'],[wa,'whatsapp'],[mail,'email']])await card.screenshot({path:join(process.env.RUNNER_TEMP,'qa-lote30-integraciones-'+name+'-'+width+'.png')});
    }
  }
  check(writes===3&&blocked===0&&permit===null,'exact allowed UI operations only');
  console.log('QA_LOTE30_INTEGRATIONS_RESPONSIVE=PASS widths=3 external_requests_blocked='+externalBlocked);
  console.log('QA_LOTE30_INTEGRATIONS_LIVE=PASS');
 }finally{if(ctx)await ctx.close();await browser.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();}
}
main().catch(()=>{console.error('QA_LOTE30_INTEGRATIONS_LIVE=FAIL stage='+stage);process.exitCode=1;});
