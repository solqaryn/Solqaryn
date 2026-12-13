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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 30 persistencia autenticada LIVE','QA scope');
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
const own='/empresa-configuracion/tenant/'+spec.a.tenant;
const foreign='/empresa-configuracion/tenant/'+spec.b.tenant;
const template=own+'/plantillas/QA_FIXTURE';
const bodyText='Contenido local QA sin envio';
function dto(x,overrides={}){
  return {nombre:x.nombre,rtn:x.rtn??null,direccion:x.direccion??null,moneda:x.moneda,zonaHoraria:x.zonaHoraria,
    impuestosJson:x.impuestosJson,emisionJson:x.emisionJson,correoRemitente:x.correoRemitente??null,
    correoNombreRemitente:x.correoNombreRemitente??null,version:x.version,...overrides};
}
function canonical(v){
  if(Array.isArray(v))return v.map(canonical);
  if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  return v;
}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function clean(x,s,version,moneda){
  check(x.empresaId===s.tenant&&x.nombre===s.user&&x.version===version&&x.moneda===moneda&&
    x.correoConfigurado===false&&Array.isArray(x.plantillasCorreo),'fixture config readback');
}
function templateState(x,subject,active,version){
  check(x.empresaId===spec.a.tenant&&x.nombre===spec.a.user&&x.version===version&&x.moneda==='USD'&&
    x.plantillasCorreo.length===1,'template state');
  const t=x.plantillasCorreo[0];
  check(t.tipoPlantilla==='QA_FIXTURE'&&t.asunto===subject&&t.cuerpo===bodyText&&t.activa===active,'exact template content');
}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});
  const browser=await chromium.launch({headless:true});let a,b,ctx,permit=null,writes=0,blocked=0;
  const raw=String(spec.a.tenant);
  try{
    a=await actor(anonymous,spec.a,'A'); b=await actor(anonymous,spec.b,'B');
    console.log('QA_LOTE30_PERSISTED_AUTH=PASS');
    stage='initial isolated configurations';
    const initial=await call(a,'GET',own),other=await call(b,'GET',foreign);
    clean(initial,spec.a,1,'HNL');clean(other,spec.b,1,'HNL');
    check(initial.plantillasCorreo.length===0&&other.plantillasCorreo.length===0,'empty fixture templates');
    stage='tenant and platform RBAC';
    await call(a,'GET',foreign,undefined,403);
    await call(b,'GET',own,undefined,403);
    await call(a,'PUT',foreign,dto(other,{moneda:'USD'}),403);
    await call(b,'PUT',foreign,dto(other,{moneda:'USD'}),403);
    await call(b,'PUT',foreign+'/plantillas/QA_FIXTURE',{asunto:'QA denegado',cuerpo:bodyText,activa:true,version:1},403);
    const caps=await call(a,'GET','/empresa-configuracion/plataforma/capacidades');
    check(['ver','editar','crear','activar','desactivar'].every(k=>caps[k]===false),'no platform grants');
    await call(a,'GET','/empresa-configuracion',undefined,403);
    console.log('QA_LOTE30_PERSISTED_RBAC=PASS');
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),m=q.method();
      if(u.origin!==origin){await route.abort();return;}
      if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      if(permit&&m===permit.method&&u.pathname==='/api'+permit.path){
        const headers=await q.allHeaders();
        let matched=false;
        try{
          matched=headers['x-empresa-id']===raw&&headers.authorization?.startsWith('Bearer ')&&
            (m==='DELETE'?u.searchParams.get('version')===String(permit.version):equal(q.postDataJSON(),permit.body));
        }catch{/* fail closed */}
        if(matched){permit=null;writes++;return route.continue();}
      }
      blocked++;await route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='browser login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    await form.locator('input[autocomplete="username"]').fill(spec.a.user);
    await form.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    stage='browser membership';
    await page.locator('#empresa-id').fill(raw);
    const [mr]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(mr,200);
    check(membership.empresaId===spec.a.tenant&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    stage='open configuration';
    await page.goto(origin+'/configuracion',{waitUntil:'domcontentloaded'});
    const config=page.locator('app-empresa-configuracion-tenant-card');
    const templates=page.locator('app-empresa-configuracion-plantillas-tenant-card');
    const cf=config.locator('form.tenant-form'),tf=templates.locator('form.editor');
    const csave=cf.getByRole('button',{name:'Guardar configuración de la empresa',exact:true});
    const tsave=tf.getByRole('button',{name:'Guardar plantilla',exact:true});
    const name=cf.locator('input[formcontrolname="nombre"]'),currency=cf.locator('input[formcontrolname="moneda"]');
    const type=tf.locator('input[formcontrolname="tipoPlantilla"]'),subject=tf.locator('input[formcontrolname="asunto"]'),body=tf.locator('textarea[formcontrolname="cuerpo"]');
    await expect(cf).toBeVisible();await expect(tf).toBeVisible();
    await expect(name).toHaveValue(spec.a.user);await expect(currency).toHaveValue('HNL');
    await expect(templates.getByText('No hay plantillas configuradas.',{exact:true})).toBeVisible();
    async function write(method,path,button,body,version){
      check(permit===null,'no overlapping writes');
      permit={method,path,body,version};
      await expect(button).toBeEnabled();
      const [r]=await Promise.all([reply(page,method,path),button.click()]);
      check(permit===null,'exact write consumed');
      return envelope(r,200);
    }
    async function reload(card){
      const [r]=await Promise.all([reply(page,'GET',own),card.getByRole('button',{name:'Recargar',exact:true}).click()]);
      return envelope(r,200);
    }
    async function geometry(){
      for(const width of [320,768,1280]){
        await page.setViewportSize({width,height:900});
        await expect(cf).toBeVisible();await expect(tf).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      }
    }
    stage='save company configuration';
    await currency.fill('USD');
    let value=await write('PUT',own,csave,dto(initial,{moneda:'USD'}));
    clean(value,spec.a,2,'USD');
    check(equal(await call(a,'GET',own),value),'independent config readback');
    await expect(currency).toHaveValue('USD');
    console.log('QA_LOTE30_PERSISTED_CONFIG=PASS');
    stage='create template';
    value=await reload(templates);clean(value,spec.a,2,'USD');
    await expect(type).toBeEditable();await type.fill('QA_FIXTURE');await subject.fill('QA asunto inicial');await body.fill(bodyText);
    value=await write('PUT',template,tsave,{asunto:'QA asunto inicial',cuerpo:bodyText,activa:true,version:2});
    templateState(value,'QA asunto inicial',true,3);
    await expect(templates.locator('button.template-item')).toHaveCount(1);
    await expect(subject).toHaveValue('QA asunto inicial');
    stage='edit template';
    await expect(subject).toBeEditable();await subject.fill('QA asunto editado');
    value=await write('PUT',template,tsave,{asunto:'QA asunto editado',cuerpo:bodyText,activa:true,version:3});
    templateState(value,'QA asunto editado',true,4);
    stage='deactivate template';
    const deactivate=tf.getByRole('button',{name:'Desactivar',exact:true});
    value=await write('DELETE',template,deactivate,undefined,4);
    templateState(value,'QA asunto editado',false,5);
    check(equal(await call(a,'GET',own),value),'independent template readback');
    console.log('QA_LOTE30_PERSISTED_TEMPLATE=PASS');
    stage='stale version and isolation';
    await call(a,'PUT',template,{asunto:'QA obsoleto',cuerpo:bodyText,activa:true,version:2},409);
    check(equal(await call(a,'GET',own),value),'stale mutation preserved winner');
    check(equal(await call(b,'GET',foreign),other),'B untouched after A mutations');
    await call(b,'GET',own,undefined,403);
    console.log('QA_LOTE30_PERSISTED_CONFLICT=PASS');
    stage='persisted browser readback';
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(currency).toHaveValue('USD');
    await expect(templates.locator('button.template-item')).toHaveCount(1);
    await templates.locator('button.template-item').click();
    await expect(subject).toHaveValue('QA asunto editado');await expect(body).toHaveValue(bodyText);
    await expect(tf.locator('input[formcontrolname="activa"]')).not.toBeChecked();
    await expect(templates.locator('button.template-item')).toContainText('Inactiva');
    await geometry();
    check(writes===4&&blocked===0&&permit===null,'exact allowed browser writes only');
    console.log('QA_LOTE30_PERSISTED_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();await browser.close();
    if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();
  }
}
main().catch(()=>{console.error('QA_LOTE30_PERSISTED_LIVE=FAIL stage='+stage);process.exitCode=1;});
