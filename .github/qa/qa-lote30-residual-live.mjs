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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 30 operaciones residuales LIVE','QA scope');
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
const aId=spec.a.tenant,bId=spec.b.tenant;
const seq='/secuencias-documento';
const email=id=>'/email-empresarial/tenants/'+id;
const saas=id=>'/saas/tenants/'+id;
const query=id=>seq+'?empresaId='+id+'&tipoDocumento='+encodeURIComponent(spec.tipo);
const payload=id=>({empresaId:id,sucursalId:null,tipoDocumento:spec.tipo});
const emailList=(ctx,id,filter='')=>call(ctx,'GET',email(id)+'?pagina=1&tamano=25'+filter);
check(new RegExp('^QA_LOTE30_QUI'+process.env.GITHUB_RUN_ID+'[A-F0-9]{12}$').test(spec.tipo),'fixture document type');
check(/^[a-f0-9-]{36}$/.test(spec.emailId)&&spec.correlation===spec.a.user.slice(0,-1),'fixture email');
function sequence(x,id,val){check(x.empresaId===id&&x.sucursalId===null&&x.tipoDocumento===spec.tipo&&x.ultimoValor===val&&x.prefijo==='QA-'&&x.longitudNumero===6&&x.activa&&x.ultimoNumeroFormateado==='QA-'+String(val).padStart(6,'0'),'sequence persisted');}
function terminal(x){check(x.empresaId===aId&&x.mensajeId===spec.emailId&&x.destinatario==='fixture@example.invalid'&&(x.estado===6||x.estado==='FallidoFinal')&&x.intentos===0&&x.providerMessageId===null&&x.correlationId===spec.correlation,'terminal email fixture');}
function equal(a,b){return JSON.stringify(a)===JSON.stringify(b);}
async function onboarding(ctx,id,data,key,status=200){
 const r=await ctx.post(origin+'/api'+saas(id)+'/onboarding',{headers:{'Idempotency-Key':key},data,maxRedirects:0,timeout:60000,failOnStatusCode:false});return envelope(r,status);
}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});let a,b,ctx,browser;
  try{
    a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
    stage='global authority denied';
    for(const c of [a,b]){
      const caps=await call(c,'GET','/empresa-configuracion/plataforma/capacidades');
      check(['ver','editar','crear','activar','desactivar'].every(k=>caps[k]===false),'no platform grants');
      await call(c,'GET','/automatizaciones/configuracion',undefined,403);
    }
    // Valid body exercises the authority filter, not model validation. Never
    // send a global edit with an authorized platform identity.
    const denied={diasBorradorVentaAlerta:2,diasBorradorCompraAlerta:7,diasCargaPendienteAlerta:1,diasMovimientoFinancieroPendienteAlerta:7,limiteSugerencias:20,limiteAutocompletado:10,mostrarRecordatoriosDashboard:true};
    await call(a,'PUT','/automatizaciones/configuracion',denied,403);
    console.log('QA_LOTE30_RESIDUAL_PLATFORM_DENIAL=PASS');
    stage='sequence isolation';
    sequence(await call(a,'GET',query(aId)),aId,10);
    sequence(await call(b,'GET',query(bId)),bId,20);
    await call(a,'GET',query(bId),undefined,403);
    await call(b,'GET',query(aId),undefined,403);
    await call(a,'POST',seq+'/siguiente',payload(bId),403);
    await call(b,'POST',seq+'/siguiente',payload(bId),403);
    stage='email terminal readback';
    const ea=await emailList(a,aId),eb=await emailList(b,bId);
    check(ea.total===1&&ea.pagina===1&&ea.tamano===25&&ea.items.length===1&&eb.total===0&&eb.items.length===0,'isolated email page');terminal(ea.items[0]);
    terminal(await call(a,'GET',email(aId)+'/'+spec.emailId));
    await call(a,'GET',email(bId),undefined,403);
    await call(b,'GET',email(aId)+'/'+spec.emailId,undefined,403);
    await call(b,'GET',email(bId)+'/'+spec.emailId,undefined,404);
    const filtered=await emailList(a,aId,'&estado=6&correlationId='+encodeURIComponent(spec.correlation));
    check(filtered.total===1&&filtered.items.length===1,'terminal filter');terminal(filtered.items[0]);
    check((await emailList(a,aId,'&correlationId='+encodeURIComponent(spec.correlation+'-none'))).total===0,'empty filter');
    console.log('QA_LOTE30_RESIDUAL_EMAIL=PASS');
    stage='saas isolated onboarding';
    await call(a,'GET',saas(aId)+'/suscripcion',undefined,404);
    await call(b,'GET',saas(bId)+'/suscripcion',undefined,404);
    if(spec.plan){
      const p=spec.plan, body={planCodigo:p.code,inicioUtc:p.start};
      await onboarding(b,bId,body,p.key,403);
      await onboarding(a,bId,body,p.key,403);
      const first=await onboarding(a,aId,body,p.key);
      check(Number.isSafeInteger(first.id)&&first.id>0&&first.planCodigo===p.code&&['1','activa'].includes(String(first.estado).toLowerCase()),'created subscription');
      const replay=await onboarding(a,aId,body,p.key);
      check(replay.id===first.id&&replay.planCodigo===p.code,'subscription idempotence');
      await onboarding(a,aId,{...body,inicioUtc:new Date(Date.parse(p.start)-60000).toISOString()},p.key,409);
      const actual=await call(a,'GET',saas(aId)+'/suscripcion');
      check(actual.id===first.id&&actual.planCodigo===p.code,'subscription readback');
      await call(b,'GET',saas(aId)+'/suscripcion',undefined,403);
      await call(b,'GET',saas(bId)+'/suscripcion',undefined,404);
      const expected=new Map(p.limits.map(x=>[x.clave,x.valorMaximo]));const seen=new Map();
      for(let page=1;page<=Math.max(1,Math.ceil(expected.size/100));page++){
        const v=await call(a,'GET',saas(aId)+'/limites?pagina='+page+'&tamanoPagina=100');
        check(v.total===expected.size&&v.pagina===page&&v.tamanoPagina===100&&Array.isArray(v.items),'limit page');
        for(const x of v.items){check(expected.has(x.clave)&&expected.get(x.clave)===x.valorMaximo&&!seen.has(x.clave),'limit row');seen.set(x.clave,x.valorMaximo);}
      }
      check(seen.size===expected.size,'all plan limits');
      for(const code of ['INVENTARIO','VENTAS','COMPRAS','REPORTES']){
        const m=await call(a,'GET',saas(aId)+'/modulos/'+code+'/entitlement');
        check(m.moduloClave===code&&m.planId===p.id&&m.planCodigo===p.code&&m.habilitado===p.modules.includes(code),'explicit module decision');
      }
      console.log('QA_LOTE30_RESIDUAL_SAAS=PASS');
    }else console.log('QA_LOTE30_RESIDUAL_SAAS=BLOCKED');
    stage='browser login';
    browser=await chromium.launch({headless:true});
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    let permit=false,writes=0;
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),m=q.method();
      if(u.origin!==origin)return route.abort();
      if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      if(permit&&m==='POST'&&u.pathname==='/api'+seq+'/siguiente'){
        const h=await q.allHeaders(),data=q.postDataJSON();
        if(h['x-empresa-id']===String(aId)&&h.authorization?.startsWith('Bearer ')&&data.empresaId===aId&&data.sucursalId===null&&data.tipoDocumento===spec.tipo){
          permit=false;writes++;return route.continue();
        }
      }
      return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    await form.locator('input[autocomplete="username"]').fill(spec.a.user);
    await form.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    const raw=String(aId);
    await page.locator('#empresa-id').fill(raw);
    const [mr]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(mr,200);
    check(membership.empresaId===aId&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    stage='populated configuration';
    await page.goto(origin+'/configuracion',{waitUntil:'domcontentloaded'});
    const numbers=page.locator('app-secuencia-documento-card'),mail=page.locator('app-email-empresarial-card'),subscription=page.locator('app-suscripcion-saas-card');
    await expect(numbers.getByRole('heading',{name:'Numeraciones de documentos'})).toBeVisible();
    await expect(mail.getByRole('heading',{name:'Correo empresarial'})).toBeVisible();
    await expect(subscription.getByRole('heading',{name:'Plan y suscripción'})).toBeVisible();
    await expect(page.locator('app-automatizacion-configuracion-card')).toHaveCount(0);
    await expect(mail.getByText(spec.emailId,{exact:true})).toBeVisible();
    await mail.locator('.filters input').fill(spec.correlation+'-none');
    await mail.getByRole('button',{name:'Aplicar filtros',exact:true}).click();
    await expect(mail.getByText('No hay correos que coincidan con los filtros actuales.',{exact:true})).toBeVisible();
    await mail.locator('.filters input').fill(spec.correlation);
    await mail.getByRole('button',{name:'Aplicar filtros',exact:true}).click();
    await expect(mail.getByText(spec.emailId,{exact:true})).toBeVisible();
    if(spec.plan){
      await expect(subscription.locator('.plan-code')).toHaveText(spec.plan.code);
      await expect(subscription.locator('.module-tile')).toHaveCount(4);
      await expect(subscription.getByText(spec.plan.limits.length+' límite(s) configurado(s).',{exact:true})).toBeVisible();
    }else await expect(subscription.getByRole('heading',{name:'Esta empresa aún no tiene una suscripción'})).toBeVisible();
    stage='sequence reservation from UI';
    await numbers.locator('input[formcontrolname="tipoDocumento"]').fill(spec.tipo);
    const [qr]=await Promise.all([reply(page,'GET',seq),numbers.getByRole('button',{name:'Consultar',exact:true}).click()]);
    sequence(await envelope(qr,200),aId,10);
    await expect(numbers.getByText('QA-000010',{exact:true})).toBeVisible();
    const reserve=numbers.getByRole('button',{name:'Reservar siguiente número',exact:true});
    await expect(reserve).toBeEnabled(); permit=true;
    const [rr]=await Promise.all([reply(page,'POST',seq+'/siguiente'),reserve.click()]);
    const n=await envelope(rr,200);
    check(n.empresaId===aId&&n.tipoDocumento===spec.tipo&&n.valor===11&&n.numero==='QA-000011'&&writes===1&&!permit,'one reservation');
    await expect(numbers.getByText('QA-000011',{exact:true})).toBeVisible();
    sequence(await call(a,'GET',query(aId)),aId,11);
    sequence(await call(b,'GET',query(bId)),bId,20);
    console.log('QA_LOTE30_RESIDUAL_SEQUENCE=PASS');
    stage='responsive populated cards';
    for(const width of [320,768,1280]){
      await page.setViewportSize({width,height:900});
      for(const card of [numbers,mail,subscription])await expect(card).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({path:resolve(process.env.RUNNER_TEMP,'qa-lote30-residual-'+width+'.png'),fullPage:true,animations:'disabled'});
    }
    console.log('QA_LOTE30_RESIDUAL_BROWSER=PASS');
    console.log('QA_LOTE30_RESIDUAL_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();if(browser)await browser.close();
    if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();
  }
}
try{await main();}catch{console.error('QA_LOTE30_RESIDUAL_LIVE=FAIL stage='+stage);process.exitCode=1;}
