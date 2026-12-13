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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 30 cierre consolidado','QA scope');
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


const aId=spec.a.tenant,bId=spec.b.tenant,company=spec.prefix+'C',renamed=spec.prefix+'D',denied=spec.prefix+'X';
check(spec.prefix===spec.a.user.slice(0,-1),'fixture prefix');
const keys=['diasBorradorVentaAlerta','diasBorradorCompraAlerta','diasCargaPendienteAlerta','diasMovimientoFinancieroPendienteAlerta','limiteSugerencias','limiteAutocompletado','mostrarRecordatoriosDashboard'];
const configPath='/automatizaciones/configuracion',companyPath='/empresas';
const projection=x=>Object.fromEntries(keys.map(k=>[k,x[k]]));
const same=(a,b)=>keys.every(k=>a[k]===b[k]);
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});let a,b,ctx,browser;
  try {
    a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
    stage='platform permission gates';
    await call(b,'GET',configPath,undefined,403);
    await call(b,'GET',companyPath+'/plataforma',undefined,403);
    const before=await call(a,'GET',configPath);
    const payload=projection(before);
    check(keys.every((k,i)=>i===6?typeof payload[k]==='boolean':Number.isSafeInteger(payload[k])),'valid current config');
    await call(b,'PUT',configPath,payload,403);
    await call(b,'POST',companyPath,{nombre:denied},403);
    browser=await chromium.launch({headless:true});
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    let allowed=null,writes=0,companyId=null;
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),method=q.method();
      if(u.origin!==origin)return route.abort();
      if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      if(!allowed||method!==allowed.method||u.pathname!=='/api'+allowed.path)return route.abort();
      const headers=await q.allHeaders();
      if(!headers.authorization?.startsWith('Bearer '))return route.abort();
      const body=q.postDataJSON();
      if(allowed.path===configPath){
        if(!body||!same(body,payload)||Object.keys(body).length!==keys.length)return route.abort();
        // Re-read immediately before the save; no changed business values or stale metadata.
        const fresh=await call(a,'GET',configPath);
        if(!same(fresh,before)||fresh.fechaActualizacion!==before.fechaActualizacion||fresh.actualizadoPor!==before.actualizadoPor)return route.abort();
      }else if(method==='POST'||method==='PUT'){
        if(!body||body.nombre!==allowed.name||Object.keys(body).length!==1)return route.abort();
        if(method==='PUT'&&allowed.path!==companyPath+'/'+companyId)return route.abort();
      }else if(method==='PATCH'&&(!companyId||!allowed.path.startsWith(companyPath+'/'+companyId+'/')||Object.keys(body??{}).length!==0))return route.abort();
      allowed=null;writes++;return route.continue();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='platform login';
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
    await page.goto(origin+'/configuracion',{waitUntil:'domcontentloaded'});
    const m12=page.locator('app-automatizacion-configuracion-card'),companies=page.locator('app-empresa-administracion-card');
    stage='authorized M12 save unchanged thresholds';
    const save=m12.getByRole('button',{name:'Guardar automatización'});
    await expect(save).toBeEnabled();
    for(const k of keys){
      const input=m12.locator('[formcontrolname="'+k+'"]');
      if(typeof payload[k]==='boolean')await expect(input).toBeChecked({checked:payload[k]});
      else await expect(input).toHaveValue(String(payload[k]));
    }
    async function mutate(method,path,name,button,status=200){
      const count=writes;
      allowed={method,path,name};
      const [r]=await Promise.all([reply(page,method,path),button.click()]);
      check(allowed===null&&writes===count+1,'one authorized mutation');
      return envelope(r,status);
    }
    const saved=await mutate('PUT',configPath,null,save);
    check(same(saved,payload)&&saved.actualizadoPor?.toLowerCase()===spec.a.user.toLowerCase(),'M12 same-value persistence');
    const after=await call(a,'GET',configPath);
    check(same(after,payload)&&after.actualizadoPor?.toLowerCase()===spec.a.user.toLowerCase(),'M12 durable readback');
    console.log('QA_LOTE30_PLATFORM_M12=PASS');
    stage='company create';
    await companies.getByRole('button',{name:'Nueva empresa'}).click();
    const editor=companies.getByRole('form',{name:'Formulario de empresa'});
    await editor.locator('input[formcontrolname="nombre"]').fill(company);
    const created=await mutate('POST',companyPath,company,editor.getByRole('button',{name:'Crear empresa'}),201);
    check(Number.isSafeInteger(created.id)&&created.id>0&&created.nombre===company&&created.activa,'company created');
    companyId=created.id;
    check(companyId!==aId&&companyId!==bId,'fixture not existing tenant');
    const rowFor=name=>companies.locator('tbody tr').filter({has:page.getByText(name,{exact:true})});
    await expect(rowFor(company)).toHaveCount(1);
    stage='company edit and detail';
    await rowFor(company).getByRole('button',{name:'Editar empresa'}).click();
    await editor.locator('input[formcontrolname="nombre"]').fill(renamed);
    const edited=await mutate('PUT',companyPath+'/'+companyId,renamed,editor.getByRole('button',{name:'Guardar cambios'}));
    check(edited.id===companyId&&edited.nombre===renamed&&edited.activa,'company edited');
    const row=rowFor(renamed);
    await expect(row).toHaveCount(1);
    await row.getByRole('button',{name:'Ver empresa'}).click();
    const detail=companies.getByRole('region',{name:'Detalle de empresa'});
    await expect(detail).toContainText(renamed);
    await detail.getByRole('button',{name:'Cerrar detalle'}).click();
    stage='company status and cross tenant';
    await call(b,'GET',companyPath+'/plataforma/'+companyId,undefined,403);
    await call(b,'GET',companyPath+'/'+companyId,undefined,404);
    await call(b,'PUT',companyPath+'/'+companyId,{nombre:renamed},403);
    for(const [action,label,state] of [['desactivar','Desactivar empresa',false],['activar','Activar empresa',true],['desactivar','Desactivar empresa',false]]){
      const changed=await mutate('PATCH',companyPath+'/'+companyId+'/'+action,null,row.getByRole('button',{name:label}));
      check(changed.id===companyId&&changed.nombre===renamed&&changed.activa===state,'company state');
      const persisted=await call(a,'GET',companyPath+'/plataforma/'+companyId);
      check(persisted.id===companyId&&persisted.nombre===renamed&&persisted.activa===state,'company durable state');
    }
    check(writes===6,'exact UI mutations');
    console.log('QA_LOTE30_PLATFORM_COMPANIES=PASS');
    stage='platform responsive';
    const geometry=[];
    for(const width of [320,360,480,768,1024,1280]){
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      for(const card of [m12,companies]){
        const m=await card.evaluate(e=>({viewport:document.documentElement.clientWidth,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width}));
        check(m.width>0&&m.right<=m.viewport+2,'global card geometry');
      }
      await expect(save).toBeEnabled();
      await expect(row).toHaveCount(1);
      geometry.push({width,passed:true});
    }
    // No screenshot of a directory containing existing company names.
    writeFileSync(resolve(process.env.RUNNER_TEMP,'qa-lote30-platform-geometry.json'),JSON.stringify(geometry,null,2));
    console.log('QA_LOTE30_PLATFORM_VISUAL=PASS');
    console.log('QA_LOTE30_PLATFORM_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();if(browser)await browser.close();
    if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();
  }
}
try{await main();}catch{console.error('QA_LOTE30_PLATFORM_LIVE=FAIL stage='+stage);process.exitCode=1;}
