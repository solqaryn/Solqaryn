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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Roles y permisos LIVE','QA scope');
const validId=id=>Number.isSafeInteger(id)&&id>0&&id<=2147483647;
const prefix=spec.a.user.slice(0,-1);
check(new RegExp('^qrl'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}$').test(prefix),'fixture prefix');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B'],[spec.d,'D']]){
  check(actor.user===prefix+suffix&&validId(actor.tenant)&&validId(actor.id)&&validId(actor.role)&&typeof actor.password==='string','actor identity');
}
check(spec.c.name===prefix+'C'&&spec.c.edited===spec.c.name+' Editado','new role identity');
check(spec.r.name===prefix+'R'&&spec.s.name===prefix+'S'&&validId(spec.r.id)&&validId(spec.s.id),'role identities');
check(spec.a.tenant!==spec.b.tenant&&spec.d.tenant===spec.a.tenant&&spec.d.role===spec.r.id&&new Set([spec.a.role,spec.b.role,spec.r.id,spec.s.id]).size===4&&new Set([spec.a.id,spec.b.id,spec.d.id]).size===3,'distinct fixtures');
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
async function session(token,s,admin){
  check(typeof token==='string'&&token.length>20,'fixture token');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    const m=await call(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&m.usuarioId===s.id&&m.rolId===s.role&&m.esAdministrador===admin,'fixture membership');
    return c;
  }catch(e){await c.dispose();throw e;}
}
async function actor(anonymous,s,admin=false){
  const a=await call(anonymous,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof a.nombreUsuario==='string'&&a.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'fixture auth');
  return session(a.token,s,admin);
}
function reply(page,method,path,timeout=method==='POST'&&path==='/auth/login'?105000:60000){
  return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout});
}
const widths=[320,360,375,390,414,480,540,600,640,768,800,900,1024,1280,1440,1920];
async function geometry(page,element){
  const previous=stage;
  for(const width of widths){
    stage=previous+' '+width;
    await page.setViewportSize({width,height:900});
    await expect(element).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
  stage=previous;
}
function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
function key(i){return i.modulo+':'+i.accion;}
function matrixMap(items){
  check(Array.isArray(items)&&items.length>0&&items.every(i=>typeof i.rol==='string'&&typeof i.modulo==='string'&&typeof i.accion==='string'&&typeof i.permitido==='boolean'),'matrix shape');
  check(new Set(items.map(key)).size===items.length,'unique matrix keys');
  return Object.fromEntries(items.map(i=>[key(i),i.permitido]));
}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});
  const browser=await chromium.launch({headless:true});
  let a,b,d,ctx,gate=null,writes=0,unexpected=0,target=0;
  try{
    ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),method=q.method();
      if(['GET','HEAD','OPTIONS'].includes(method))return route.continue();
      if(u.origin===origin&&method==='POST'&&u.pathname==='/api/auth/renovar')return route.continue();
      if(u.origin===origin&&method==='POST'&&u.pathname==='/api/auth/login'){
        let body;try{body=q.postDataJSON();}catch{body=null;}
        if(body&&body.nombreUsuario===spec.a.user&&body.password===spec.a.password)return route.continue();
      }
      if(u.origin===origin&&gate&&!gate.used&&method===gate.method&&u.pathname==='/api'+gate.path&&q.headers()['x-empresa-id']===String(spec.a.tenant)){
        let body={};try{if(q.postData())body=q.postDataJSON();}catch{body=null;}
        if(body&&equal(body,gate.expected)){
          gate.used=true;writes++;return route.continue();
        }
      }
      unexpected++;return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    async function mutation(method,path,expected,click,status=200){
      check(gate===null,'single write gate');
      gate={method,path,expected,used:false};
      try{
        const [response]=await Promise.all([reply(page,method,path),click()]);
        check(gate.used,'authorized browser write missing');
        return await envelope(response,status);
      }finally{gate=null;}
    }
    const confirm=page.locator('app-alert-dialog .app-alert__confirm');
    const openConfirm=async button=>{await button.click();await expect(confirm).toBeVisible();};
    const pick=async (select,name)=>{await select.click();await page.getByRole('option',{name,exact:true}).click();};
    const raw=String(spec.a.tenant);
    stage='admin browser login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const login=page.locator('app-login form[aria-labelledby="login-title"]');
    await login.locator('input[autocomplete="username"]').fill(spec.a.user);
    await login.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),login.locator('button[type="submit"]').click()]);
    const authData=await envelope(auth,200);
    check(typeof authData.nombreUsuario==='string'&&authData.nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'admin login identity');
    stage='admin browser membership';
    await page.locator('#empresa-id').fill(raw);
    const [m]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(m,200);
    check(membership.empresaId===spec.a.tenant&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&membership.esAdministrador===true,'admin browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login',{timeout:120000});
    await expect(page.locator('#main-content')).toBeAttached({timeout:90000});
    a=await session(authData.token,spec.a,true);
    stage='negative actors';
    b=await actor(anonymous,spec.b);d=await actor(anonymous,spec.d);
    const roles=await call(a,'GET','/roles');
    check(Array.isArray(roles)&&roles.some(r=>r.id===spec.r.id&&r.nombre===spec.r.name&&!r.esAdministrador&&r.activo)&&roles.some(r=>r.id===spec.s.id&&r.nombre===spec.s.name),'authorized roles');
    check((await call(b,'GET','/roles/'+spec.b.role)).id===spec.b.role,'foreign actor owns role');
    await call(a,'GET','/roles/'+spec.b.role,undefined,404);
    await call(b,'GET','/roles/'+spec.r.id,undefined,404);
    await call(d,'GET','/roles',undefined,403);
    await call(d,'GET','/permisos/matriz/'+spec.r.id,undefined,403);
    await call(d,'GET','/usuarios/paginado',undefined,403);
    stage='role create route';
    await page.goto(origin+'/roles/nuevo',{waitUntil:'domcontentloaded'});
    const host=page.locator('app-rol-form');
    const form=host.locator('#rol-form-institucional');
    const name=form.locator('input[formControlName="nombre"]');
    const description=form.locator('textarea[formControlName="descripcion"]');
    const save=form.getByRole('button',{name:'Guardar',exact:true});
    const cancel=page.locator('app-alert-dialog .app-alert__cancel');
    await expect(host.getByRole('heading',{name:'Nuevo rol',exact:true})).toBeVisible({timeout:90000});
    await expect(form).toBeVisible();
    await expect(save).toBeDisabled();
    await name.fill('   ');await expect(save).toBeDisabled();
    await name.fill(spec.c.name);await description.fill('QA rol nuevo');
    await expect(form.getByRole('checkbox',{name:'Acceso total (administrador)'})).not.toBeChecked();
    await geometry(page,form);
    await openConfirm(save);await cancel.click();await expect(confirm).toHaveCount(0);
    await expect(save).toBeEnabled();
    check(writes===0,'cancel creation write');
    await openConfirm(save);
    const created=await mutation('POST','/roles',{nombre:spec.c.name,descripcion:'QA rol nuevo',esAdministrador:false},()=>confirm.click(),201);
    check(validId(created.id)&&![spec.a.role,spec.b.role,spec.r.id,spec.s.id].includes(created.id)&&created.nombre===spec.c.name&&created.descripcion==='QA rol nuevo'&&created.activo===true&&!created.esSistema&&!created.esAdministrador&&created.cantidadUsuarios===0&&created.cantidadPermisos===0,'created role');
    target=created.id;
    const p='/roles/'+target;
    const createdRead=await call(a,'GET',p);
    check(createdRead.id===target&&createdRead.nombre===spec.c.name,'created role readback');
    await expect(page).toHaveURL(origin+'/roles',{timeout:90000});
    console.log('QA_ROLES_PERMISOS_CREATE=PASS');

    stage='role edit route';
    const [read]=await Promise.all([reply(page,'GET',p,180000),page.goto(origin+p+'/editar',{waitUntil:'domcontentloaded'})]);
    check((await envelope(read,200)).id===target,'role direct identity');
    await expect(name).toHaveValue(spec.c.name);
    await expect(form.getByRole('checkbox',{name:'Acceso total (administrador)'})).toHaveCount(0);
    await geometry(page,form);
    stage='role read recovery';
    const url=origin+'/api'+p;
    let failures=0;
    const fault=async route=>{
      if(route.request().method()==='GET'){failures++;await route.fulfill({status:503,headers:{'x-solqaryn-environment':'QA'},contentType:'application/json',body:JSON.stringify({success:false,message:'QA controlled response'})});}
      else await route.continue();
    };
    await ctx.route(url,fault);
    await page.reload({waitUntil:'domcontentloaded'});
    const retry=host.getByRole('button',{name:'Reintentar carga',exact:true});
    await expect(retry).toBeVisible({timeout:120000});await expect(save).toBeDisabled();
    check(failures>0,'role controlled failure');
    await ctx.unroute(url,fault);
    const [retryRead]=await Promise.all([reply(page,'GET',p),retry.click()]);
    check((await envelope(retryRead,200)).id===target,'role real retry');
    await expect(name).toHaveValue(spec.c.name);
    await name.fill(spec.c.edited);await description.fill('QA rol editado');
    await openConfirm(save);
    const updated=await mutation('PUT',p,{nombre:spec.c.edited,descripcion:'QA rol editado'},()=>confirm.click());
    check(updated.id===target&&updated.nombre===spec.c.edited&&updated.descripcion==='QA rol editado'&&updated.activo===true&&!updated.esSistema&&!updated.esAdministrador,'edited role');
    const reread=await call(a,'GET',p);
    check(reread.id===target&&reread.nombre===spec.c.edited&&reread.descripcion==='QA rol editado','edited readback');
    await expect(page).toHaveURL(origin+'/roles',{timeout:90000});
    await call(d,'PUT',p,{nombre:spec.c.edited,descripcion:'QA rol editado'},403);
    await call(b,'GET',p,undefined,404);
    console.log('QA_ROLES_PERMISOS_EDIT=PASS');

    stage='matrix route';
    const matrixPath='/permisos/matriz/'+spec.r.id;
    const baseline=await call(a,'GET',matrixPath);
    const catalog=await call(a,'GET','/permisos/catalogo');
    const initialMap=matrixMap(baseline);
    check(baseline.every(i=>i.rol===spec.r.name)&&initialMap['Dashboard:Ver']===true&&initialMap['Usuarios:Ver']===false,'initial synthetic grants');
    check(Object.values(initialMap).filter(Boolean).length===1,'least privilege baseline');
    check(Array.isArray(catalog)&&catalog.filter(p=>p.activo).length===baseline.length&&catalog.filter(p=>p.activo).every(p=>Object.hasOwn(initialMap,key(p))),'catalog and matrix coincide');
    await page.goto(origin+'/permisos',{waitUntil:'domcontentloaded'});
    const panel=page.locator('app-permisos-matrix');
    const select=panel.locator('mat-select');
    const saveGrants=panel.getByRole('button',{name:'Guardar cambios',exact:true});
    const catalogRegion=panel.getByRole('region',{name:'Catálogo de permisos',exact:true});
    await expect(catalogRegion).toBeVisible({timeout:180000});
    await expect(select).toBeVisible();
    await pick(select,spec.s.name);
    await expect(select).toContainText(spec.s.name);
    const [matrixRead]=await Promise.all([reply(page,'GET',matrixPath,180000),pick(select,spec.r.name)]);
    check(equal(matrixMap(await envelope(matrixRead,200)),initialMap),'selected role matrix');
    await expect(saveGrants).toBeEnabled({timeout:90000});
    stage='matrix responsive';
    await geometry(page,panel);
    const filter=panel.getByRole('textbox',{name:'Filtrar por módulo'});
    await filter.fill('Usuarios');
    const module=panel.locator('.modulo-card').filter({has:page.getByRole('heading',{name:'Usuarios',exact:true})});
    const permission=module.getByRole('checkbox',{name:'Ver',exact:true});
    await expect(permission).not.toBeChecked();
    await permission.check();
    await expect(permission).toBeChecked();
    await openConfirm(saveGrants);await cancel.click();await expect(confirm).toHaveCount(0);
    check(equal(matrixMap(await call(a,'GET',matrixPath)),initialMap)&&writes===2,'cancel grants preserved');
    const granted=baseline.map(i=>key(i)==='Usuarios:Ver'?{...i,permitido:true}:i);
    const grantedMap=matrixMap(granted);
    await openConfirm(saveGrants);
    const [written,reconciled]=await Promise.all([mutation('PUT',matrixPath,{permisos:granted},()=>confirm.click()),reply(page,'GET',matrixPath,180000)]);
    check(equal(matrixMap(written),grantedMap)&&equal(matrixMap(await envelope(reconciled,200)),grantedMap),'grant write and persisted read');
    await expect(page.getByText('Matriz actualizada y confirmada mediante consulta.',{exact:true})).toBeVisible();
    await expect(permission).toBeChecked();
    stage='grant effective same session';
    const grantedSession=await call(d,'GET','/permisos/mis-permisos/empresa/'+raw);
    check(grantedSession.esAdministrador===false&&grantedSession.permisos.includes('Usuarios:Ver'),'effective grant');
    const visible=await call(d,'GET','/usuarios/paginado?page=1&pageSize=100');
    check(visible.totalCount===2&&visible.items.length===2&&visible.items.every(u=>[spec.a.id,spec.d.id].includes(u.id)),'granted tenant data');
    await expect(saveGrants).toBeEnabled();await permission.uncheck();
    await openConfirm(saveGrants);
    const [restored,restoredRead]=await Promise.all([mutation('PUT',matrixPath,{permisos:baseline},()=>confirm.click()),reply(page,'GET',matrixPath,180000)]);
    check(equal(matrixMap(restored),initialMap)&&equal(matrixMap(await envelope(restoredRead,200)),initialMap),'revoked grant persisted');
    await expect(permission).not.toBeChecked();
    const revoked=await call(d,'GET','/permisos/mis-permisos/empresa/'+raw);
    check(!revoked.permisos.includes('Usuarios:Ver')&&revoked.esAdministrador===false,'effective revocation');
    await call(d,'GET','/usuarios/paginado',undefined,403);
    console.log('QA_ROLES_PERMISOS_EFFECTIVE=PASS');
    stage='matrix denied actor';
    await call(d,'PUT',matrixPath,{permisos:baseline},403);
    check(equal(matrixMap(await call(a,'GET',matrixPath)),initialMap),'denied matrix unchanged');
    const foreign=await call(b,'GET','/roles/'+spec.b.role);
    check(foreign.id===spec.b.role&&foreign.nombre===spec.b.user&&foreign.activo===true,'foreign role unchanged');
    check(writes===4&&unexpected===0,'exact positive writes');
    console.log('QA_ROLES_PERMISOS_MATRIX=PASS');
    console.log('QA_ROLES_PERMISOS_ISOLATION=PASS');
    console.log('QA_ROLES_PERMISOS_RESPONSIVE=PASS');
    console.log('QA_ROLES_PERMISOS_BROWSER=PASS');
  }finally{
    if(ctx)await ctx.close();
    if(a)await a.dispose();if(b)await b.dispose();if(d)await d.dispose();
    await anonymous.dispose();await browser.close();
  }
}
main().catch(e=>{
  const message=typeof e?.message==='string'?e.message:'';
  const label=message.startsWith('QA_ASSERT:')?message.slice(10):e?.name==='TimeoutError'?'timeout':message.includes('expect(')?'expectation failed':'unexpected error';
  console.log('QA_ROLES_PERMISOS_LIVE=FAIL stage='+stage+' '+label.replace(/[^A-Za-z0-9_ /.-]/g,''));
  process.exitCode=1;
});
