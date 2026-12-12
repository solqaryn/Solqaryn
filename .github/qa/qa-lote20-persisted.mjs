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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Cierre residual contabilidad y perfil','QA scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&Number.isSafeInteger(actor.id)&&Number.isSafeInteger(actor.role)&&typeof actor.password==='string','fixture identity');
}
check(spec.a.tenant!==spec.b.tenant&&spec.a.id!==spec.b.id,'distinct fixtures');
const paths={account:'/cuentas-contables',period:'/api/periodos-contables',entry:'/asientos-contables',center:'/centros-costo'};
async function envelope(r,status){
  check(r.headers()['x-solqaryn-environment']==='QA'&&r.status()===status,'QA response '+r.status());
  if(status>=400)return null;
  const j=await r.json();check(j.success===true&&j.data!=null,'envelope');return j.data;
}
async function call(ctx,method,path,data,status=200){
  check(path.startsWith('/')&&!path.startsWith('//'),'relative path');
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
  return envelope(r,status);
}
async function actor(anonymous,s){
  const a=await call(anonymous,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof a.token==='string'&&a.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'fixture auth');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    const m=await call(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&m.usuarioId===s.id&&m.rolId===s.role&&!m.esAdministrador,'fixture membership');
    return c;
  }catch(e){await c.dispose();throw e;}
}
function list(value){return Array.isArray(value)?value:value.items;}
function reply(page,method,path){
  return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:60000});
}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});
  const browser=await chromium.launch({headless:true});let a,b,ctx,permit=null,writes=0;
  const raw=String(spec.a.tenant);
  try{
    stage='fixture login';
    a=await actor(anonymous,spec.a);b=await actor(anonymous,spec.b);
    stage='empty tenants';
    for(const path of Object.values(paths)){
      check(list(await call(a,'GET',path)).length===0&&list(await call(b,'GET',path)).length===0,'empty tenants');
    }
    stage='account records';
    const account=(codigo,nombre)=>({codigo,nombre,tipo:1,descripcion:'Registro QA aislado',aceptaMovimientos:true,activa:true,cuentaPadreId:null});
    const a1=await call(a,'POST',paths.account,account('QA20-A','Cuenta QA A'),201);
    const a2=await call(a,'POST',paths.account,account('QA20-B','Cuenta QA B'),201);
    check(a1.id>0&&a2.id>0&&a1.id!==a2.id,'accounts');
    stage='period record';
    const p=await call(a,'POST',paths.period,{fechaInicio:'2091-01-01T00:00:00Z',fechaFin:'2091-01-31T23:59:59Z'},201);
    check(p.id>0&&p.estado===1,'period');
    stage='entry record';
    const entry=await call(a,'POST',paths.entry,{numero:'QA20-AS',concepto:'Asiento QA aislado',detalles:[{cuentaContableId:a1.id,debe:15.25,haber:0,referencia:'QA debe'},{cuentaContableId:a2.id,debe:0,haber:15.25,referencia:'QA haber'}]},201);
    check(entry.id>0&&entry.totalDebe===15.25&&entry.totalHaber===15.25&&entry.detalles.length===2,'entry');
    stage='center record';
    const c=await call(a,'POST',paths.center,{codigo:'QA20-CC',nombre:'Centro QA aislado',tipo:3},201);
    check(c.id>0&&c.activo===true,'center');
    stage='cross tenant';
    for(const path of [paths.account+'/'+a1.id,paths.period+'/'+p.id,paths.entry+'/'+entry.id,paths.center+'/'+c.id])await call(b,'GET',path,undefined,404);
    for(const path of Object.values(paths))check(list(await call(b,'GET',path)).length===0,'foreign list');
    ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),method=q.method();
      if(['GET','HEAD','OPTIONS'].includes(method)||(u.origin===origin&&method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      if(permit&&u.origin===origin&&u.pathname==='/api'+permit.path&&method===permit.method){
        const h=await q.allHeaders();
        if(h['x-empresa-id']===raw&&h.authorization?.startsWith('Bearer ')&&permit.valid(q)){permit=null;writes++;return route.continue();}
      }
      writes+=1000;return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='browser login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const login=page.locator('app-login form[aria-labelledby="login-title"]');
    await login.locator('input[autocomplete="username"]').fill(spec.a.user);
    await login.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),login.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    await page.locator('#empresa-id').fill(raw);
    const [m]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(m,200);
    check(membership.empresaId===spec.a.tenant&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    async function open(route,path,ids){
      const [r]=await Promise.all([reply(page,'GET',path),page.goto(origin+route,{waitUntil:'domcontentloaded'})]);
      const h=await r.request().allHeaders(),data=await envelope(r,200);
      check(h['x-empresa-id']===raw&&h.authorization?.startsWith('Bearer ')&&list(data).length===ids.length&&ids.every(id=>list(data).some(x=>x.id===id)),'real browser rows');
    }
    async function geometry(){await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);}
    async function modal(button,content){
      await button.click();const dialog=page.locator('app-consulta-registro-dialog');
      await expect(dialog).toBeVisible();await expect(dialog).toContainText(content);
      await geometry();await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();await expect(dialog).toHaveCount(0);
    }
    for(const width of [320,768,1280]){
      await page.setViewportSize({width,height:900});
      stage='account detail '+width;
      await open('/plan-cuentas',paths.account,[a1.id,a2.id]);
      await modal(page.getByRole('button',{name:'Ver cuenta Cuenta QA A',exact:true}),'QA20-A');
      stage='period detail '+width;
      await open('/periodos-contables',paths.period,[p.id]);
      await modal(page.getByRole('button',{name:'Ver período '+p.id,exact:true}),'Período contable #'+p.id);
      stage='entry detail '+width;
      await open('/asientos-contables',paths.entry,[entry.id]);
      await page.getByTitle('Ver Detalles',{exact:true}).click();
      const detail=page.getByRole('region',{name:'Detalle de asiento contable',exact:true});
      await expect(detail).toContainText('QA20-A');await expect(detail).toContainText('QA20-B');
      await expect(detail).toContainText('QA debe');await expect(detail).toContainText('QA haber');
      await expect(detail.locator('tfoot tr td')).toHaveCount(4);
      await geometry();await page.getByRole('button',{name:'Volver',exact:true}).click();
      stage='center detail '+width;
      await open('/centros-costo',paths.center,[c.id]);
      await modal(page.getByRole('button',{name:'Ver '+c.nombre,exact:true}),'QA20-CC');
    }
    async function mutate(method,path,valid,action,status=200){
      check(!permit,'no outstanding write');permit={method,path,valid};
      const pending=reply(page,method,path);await action();
      const r=await pending;check(permit===null,'one allowed mutation');return envelope(r,status);
    }
    await page.setViewportSize({width:1280,height:900});
    stage='account edit';
    await open('/plan-cuentas',paths.account,[a1.id,a2.id]);
    await page.getByRole('button',{name:'Editar Cuenta QA A',exact:true}).click();
    const form=page.locator('app-plan-cuentas section.form-card');
    await form.locator('input[formcontrolname="nombre"]').fill('Cuenta QA A editada');
    await mutate('PUT',paths.account+'/'+a1.id,q=>{const d=q.postDataJSON();return d.codigo==='QA20-A'&&d.nombre==='Cuenta QA A editada'&&d.cuentaPadreId==null&&d.tipo===1&&d.activa===true&&d.aceptaMovimientos===true;},()=>form.getByRole('button',{name:'Guardar cuenta',exact:true}).click());
    check((await call(a,'GET',paths.account+'/'+a1.id)).nombre==='Cuenta QA A editada','account persisted');
    stage='period close';
    await open('/periodos-contables',paths.period,[p.id]);
    await page.locator('app-periodos-contables').getByRole('button',{name:'Cerrar',exact:true}).click();
    await mutate('POST',paths.period+'/'+p.id+'/cerrar',()=>true,()=>page.locator('app-alert-dialog').getByRole('button',{name:'Cerrar período',exact:true}).click());
    check((await call(a,'GET',paths.period+'/'+p.id)).estado===2,'period persisted');
    stage='manual entry UI';
    await open('/asientos-contables',paths.entry,[entry.id]);
    const host=page.locator('app-asientos-contables');
    await host.getByRole('button',{name:/Nuevo Asiento/}).click();
    await host.locator('input[formcontrolname="concepto"]').fill('Asiento QA desde interfaz');
    await host.locator('input[formcontrolname="numero"]').fill('QA20-AS-UI');
    const sel=host.locator('mat-select[formcontrolname="cuentaContableId"]');
    await sel.nth(0).click();await page.getByRole('option',{name:/QA20-A - Cuenta QA A editada/}).click();
    await sel.nth(1).click();await page.getByRole('option',{name:/QA20-B - Cuenta QA B/}).click();
    await host.locator('input[formcontrolname="debe"]').nth(0).fill('7.25');
    await host.locator('input[formcontrolname="haber"]').nth(1).fill('7.25');
    const saved=await mutate('POST',paths.entry,q=>{const d=q.postDataJSON(),v=d.detalles;return d.numero==='QA20-AS-UI'&&d.concepto==='Asiento QA desde interfaz'&&v.length===2&&v[0].cuentaContableId===a1.id&&v[0].debe===7.25&&v[0].haber===0&&v[1].cuentaContableId===a2.id&&v[1].debe===0&&v[1].haber===7.25;},()=>host.getByRole('button',{name:'Guardar Asiento',exact:true}).click(),201);
    const verify=await call(a,'GET',paths.entry+'/'+saved.id);
    check(verify.numero==='QA20-AS-UI'&&verify.totalDebe===7.25&&verify.totalHaber===7.25&&verify.detalles.length===2,'entry persisted');
    stage='event missing source';
    await call(a,'POST','/contabilizacion/eventos',{tipo:1,documentoOrigenId:2147483647,fecha:'2091-01-01T00:00:00Z',monto:1,referencia:'QA isolated missing source'},404);
    check(list(await call(a,'GET',paths.entry)).length===2,'no phantom entry');
    stage='center activation';
    await open('/centros-costo',paths.center,[c.id]);
    await mutate('PATCH',paths.center+'/'+c.id+'/desactivar',()=>true,()=>page.getByRole('switch',{name:'Desactivar '+c.nombre,exact:true}).click());
    check((await call(a,'GET',paths.center+'/'+c.id)).activo===false,'center inactive');
    await mutate('PATCH',paths.center+'/'+c.id+'/activar',()=>true,()=>page.getByRole('switch',{name:'Activar '+c.nombre,exact:true}).click());
    check((await call(a,'GET',paths.center+'/'+c.id)).activo===true,'center active');
    stage='center logical deletion';
    await page.getByRole('button',{name:'Eliminar '+c.nombre,exact:true}).click();
    await mutate('DELETE',paths.center+'/'+c.id,()=>true,()=>page.locator('app-alert-dialog').getByRole('button',{name:'Eliminar',exact:true}).click());
    await call(a,'GET',paths.center+'/'+c.id,undefined,404);
    check(writes===6&&permit===null,'exact UI writes');
    for(const path of Object.values(paths))check(list(await call(b,'GET',path)).length===0,'foreign fixture unchanged');
    console.log('QA_20_PERSISTED=PASS');
  }finally{if(ctx)await ctx.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();await browser.close();}
}
main().catch(()=>{console.error('QA_20_PERSISTED=FAIL stage='+stage);process.exitCode=1;});
