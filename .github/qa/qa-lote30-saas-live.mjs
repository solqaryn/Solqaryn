import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 30 SaaS poblado LIVE','QA scope');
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

const aId=spec.a.tenant,bId=spec.b.tenant,p=spec.plan;
const saas=id=>'/saas/tenants/'+id;
check(Number.isSafeInteger(p.id)&&p.id>0&&p.code==='QA_L30_'+spec.a.user.slice(0,-1).toUpperCase()&&Number.isFinite(Date.parse(p.start)),'fixture plan identity');
const body={planCodigo:p.code,inicioUtc:p.start};
async function onboarding(ctx,id,data,key,status=200){
  return envelope(await ctx.post(origin+'/api'+saas(id)+'/onboarding',{headers:{'Idempotency-Key':key},data,maxRedirects:0,timeout:60000,failOnStatusCode:false}),status);
}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});let a,b,ctx,browser;
  try{
    a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
    stage='empty and negative authority';
    await call(a,'GET',saas(aId)+'/suscripcion',undefined,404);
    await call(b,'GET',saas(bId)+'/suscripcion',undefined,404);
    await onboarding(a,bId,body,'qa-denied-cross-'+process.env.GITHUB_RUN_ID,403);
    await onboarding(b,bId,body,'qa-denied-reader-'+process.env.GITHUB_RUN_ID,403);
    browser=await chromium.launch({headless:true});
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    let permit=false,writes=0,key=null;
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),method=q.method();
      if(u.origin!==origin)return route.abort();
      if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      if(permit&&method==='POST'&&u.pathname==='/api'+saas(aId)+'/onboarding'){
        const h=await q.allHeaders(),data=q.postDataJSON();
        if(h['x-empresa-id']===String(aId)&&h.authorization?.startsWith('Bearer ')&&
            typeof h['idempotency-key']==='string'&&h['idempotency-key'].startsWith('saas-ui-')&&
            data.planCodigo===p.code&&Date.parse(data.inicioUtc)===Date.parse(p.start)){
          key=h['idempotency-key'];permit=false;writes++;return route.continue();
        }
      }
      return route.abort();
    });
    stage='browser login';
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    await form.locator('input[autocomplete="username"]').fill(spec.a.user);
    await form.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    const raw=String(aId);await page.locator('#empresa-id').fill(raw);
    const [mr]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(mr,200);
    check(membership.empresaId===aId&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    stage='onboarding UI real';
    await page.goto(origin+'/configuracion',{waitUntil:'domcontentloaded'});
    const subscription=page.locator('app-suscripcion-saas-card');
    await expect(subscription.getByRole('heading',{name:'Esta empresa aún no tiene una suscripción'})).toBeVisible();
    await expect(page.locator('app-automatizacion-configuracion-card,app-empresa-administracion-card')).toHaveCount(0);
    await subscription.locator('input[formcontrolname="planCodigo"]').fill(p.code);
    await subscription.locator('input[formcontrolname="inicioLocal"]').fill(p.start.slice(0,16));
    const submit=subscription.getByRole('button',{name:'Iniciar suscripción',exact:true});
    await expect(submit).toBeEnabled();permit=true;
    const [response]=await Promise.all([reply(page,'POST',saas(aId)+'/onboarding'),submit.click()]);
    const first=await envelope(response,200);
    check(writes===1&&!permit&&key&&Number.isSafeInteger(first.id)&&first.id>0&&first.planCodigo===p.code&&['1','activa'].includes(String(first.estado).toLowerCase()),'subscription created once');
    await expect(subscription.locator('.plan-code')).toHaveText(p.code);
    await expect(subscription.getByText('2 límite(s) configurado(s).',{exact:true})).toBeVisible();
    await expect(subscription.locator('.module-tile')).toHaveCount(4);
    await expect(subscription.locator('tbody tr').filter({hasText:'USUARIOS'})).toContainText('10');
    await expect(subscription.locator('tbody tr').filter({hasText:'PRODUCTOS'})).toContainText('Sin límite');
    for(const [name,enabled] of [['Inventario',true],['Reportes',true],['Compras',false],['Ventas',false]]){
      const module=subscription.locator('.module-tile').filter({has:page.getByText(name,{exact:true})});
      await expect(module.locator('button')).toHaveText(enabled?'Incluido':'No incluido');
      if(enabled)await expect(module.locator('button')).toBeEnabled();else await expect(module.locator('button')).toBeDisabled();
    }
    stage='durable replay and isolation';
    const replay=await onboarding(a,aId,body,key);
    check(replay.id===first.id&&replay.planCodigo===p.code,'same durable replay');
    await onboarding(a,aId,{...body,inicioUtc:new Date(Date.parse(p.start)-60000).toISOString()},key,409);
    await onboarding(a,aId,body,'qa-second-key-'+process.env.GITHUB_RUN_ID,409);
    const actual=await call(a,'GET',saas(aId)+'/suscripcion');
    check(actual.id===first.id&&actual.planCodigo===p.code,'persisted subscription');
    await call(b,'GET',saas(aId)+'/suscripcion',undefined,403);
    await call(b,'GET',saas(bId)+'/suscripcion',undefined,404);
    for(const [pageNo,clave,valor] of [[1,'PRODUCTOS',null],[2,'USUARIOS',10]]){
      const v=await call(a,'GET',saas(aId)+'/limites?pagina='+pageNo+'&tamanoPagina=1');
      check(v.total===2&&v.pagina===pageNo&&v.items.length===1&&v.items[0].clave===clave&&v.items[0].valorMaximo===valor,'persisted limit page');
    }
    for(const [code,enabled] of [['INVENTARIO',true],['REPORTES',true],['COMPRAS',false],['VENTAS',false]]){
      const m=await call(a,'GET',saas(aId)+'/modulos/'+code+'/entitlement');
      check(m.moduloClave===code&&m.planId===p.id&&m.planCodigo===p.code&&m.habilitado===enabled,'persisted module decision');
    }
    await call(b,'GET',saas(aId)+'/limites',undefined,403);
    await call(b,'GET',saas(aId)+'/modulos/INVENTARIO/entitlement',undefined,403);
    console.log('QA_LOTE30_SAAS_API=PASS');
    stage='filter and responsive UI';
    await subscription.locator('input[formcontrolname="clave"]').fill(' usuarios ');
    await subscription.getByRole('button',{name:'Filtrar',exact:true}).click();
    await expect(subscription.getByText('1 límite(s) configurado(s).',{exact:true})).toBeVisible();
    await expect(subscription.locator('tbody tr')).toHaveCount(1);
    await expect(subscription.locator('tbody tr')).toContainText('USUARIOS');
    await subscription.locator('input[formcontrolname="clave"]').fill('');
    await subscription.getByRole('button',{name:'Filtrar',exact:true}).click();
    await expect(subscription.locator('tbody tr')).toHaveCount(2);
    const geometry=[];
    for(const width of [320,360,480,768,1024,1280]){
      stage='responsive '+width;
      await page.setViewportSize({width,height:900});
      const measure=()=>subscription.evaluate(e=>({viewport:document.documentElement.clientWidth,overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth,cardWidth:e.getBoundingClientRect().width,cardRight:e.getBoundingClientRect().right}));
      await expect.poll(async()=>(await measure()).overflow).toBeLessThanOrEqual(2);
      const g=await measure();
      check(g.cardWidth>0&&g.cardRight<=g.viewport+2,'populated card geometry');
      await expect(subscription.locator('.plan-code')).toHaveText(p.code);
      geometry.push({width,...g});
      await subscription.screenshot({path:resolve(process.env.RUNNER_TEMP,'qa-lote30-saas-'+width+'.png')});
    }
    writeFileSync(resolve(process.env.RUNNER_TEMP,'qa-lote30-saas-geometry.json'),JSON.stringify(geometry,null,2));
    check(writes===1,'one UI mutation only');
    console.log('QA_LOTE30_SAAS_BROWSER=PASS');
    console.log('QA_LOTE30_SAAS_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();if(browser)await browser.close();
    if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();
  }
}
try{await main();}catch{console.error('QA_LOTE30_SAAS_LIVE=FAIL stage='+stage);process.exitCode=1;}
