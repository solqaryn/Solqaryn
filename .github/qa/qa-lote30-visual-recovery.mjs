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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 30 recuperacion visual y empresas','QA scope');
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
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});let a,ctx,browser;
  try{
    a=await actor(anonymous,spec.a,'A');
    stage='visual fixture readback';
    sequence(await call(a,'GET',query(aId)),aId,11);
    const rows=await emailList(a,aId);
    check(rows.total===1&&rows.items.length===1,'terminal fixture');terminal(rows.items[0]);
    browser=await chromium.launch({headless:true});
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    let writes=0;
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),m=q.method();
      if(u.origin!==origin)return route.abort();
      if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      writes++;return route.abort();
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
    await expect(page.locator('app-automatizacion-configuracion-card,app-empresa-administracion-card')).toHaveCount(0);
    await expect(mail.getByText(spec.emailId,{exact:true})).toBeVisible();
    await numbers.locator('input[formcontrolname="tipoDocumento"]').fill(spec.tipo);
    const [qr]=await Promise.all([reply(page,'GET',seq),numbers.getByRole('button',{name:'Consultar',exact:true}).click()]);
    sequence(await envelope(qr,200),aId,11);
    await expect(numbers.getByText('QA-000011',{exact:true})).toBeVisible();
    await expect(numbers.getByRole('button',{name:'Reservar siguiente número',exact:true})).toHaveCount(0);
    const results=[];
    for(const width of [320,360,480,768,1024,1280]){
      stage='responsive '+width;
      await page.setViewportSize({width,height:900});
      const measure=()=>page.evaluate(()=>{
        const root=document.documentElement;
        const vw=root.clientWidth;
        const selectors=['app-secuencia-documento-card','app-email-empresarial-card','app-suscripcion-saas-card'];
        const bounds=selectors.map(selector=>{
          const e=document.querySelector(selector);
          const r=e?.getBoundingClientRect();
          return {selector,width:r?.width??0,left:r?.left??0,right:r?.right??0};
        });
        const overflow=Math.max(root.scrollWidth,document.body.scrollWidth)-vw;
        const offenders=[...document.querySelectorAll('app-configuracion *')].filter(e=>{
          if(e.closest('.table-wrap,[role="dialog"]'))return false;
          const r=e.getBoundingClientRect();
          return r.width>0&&(r.right>vw+2||r.left< -2);
        }).slice(0,20).map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className.slice(0,100):'',right:Math.round(e.getBoundingClientRect().right),left:Math.round(e.getBoundingClientRect().left)}));
        return {vw,overflow,bounds,offenders};
      });
      let error=null;
      try{
        for(const card of [numbers,mail,subscription])await expect(card).toBeVisible();
        await expect.poll(async()=>(await measure()).overflow).toBeLessThanOrEqual(2);
        await expect(numbers.getByText('QA-000011',{exact:true})).toBeVisible();
        await expect(mail.getByText(spec.emailId,{exact:true})).toBeAttached();
      }catch(e){error=e.name;}
      const info=await measure();
      results.push({width,...info,pass:error===null,error});
      writeFileSync(resolve(process.env.RUNNER_TEMP,'qa-lote30-visual-geometry.json'),JSON.stringify(results,null,2)+'\n');
      await page.screenshot({path:resolve(process.env.RUNNER_TEMP,'qa-lote30-visual-'+width+'.png'),fullPage:true,animations:'disabled'});
      check(error===null,'responsive geometry '+width);
    }
    check(writes===0,'no business writes attempted');
    console.log('QA_LOTE30_VISUAL_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();if(browser)await browser.close();
    if(a)await a.dispose();await anonymous.dispose();
  }
}
try{await main();}catch{console.error('QA_LOTE30_VISUAL_LIVE=FAIL stage='+stage);process.exitCode=1;}
