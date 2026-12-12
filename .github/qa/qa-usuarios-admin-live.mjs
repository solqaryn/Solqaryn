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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Usuarios operaciones administrativas LIVE','QA scope');
const validId=id=>Number.isSafeInteger(id)&&id>0&&id<=2147483647;
const prefix=spec.a.user.slice(0,-1);
check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}$').test(prefix),'fixture prefix');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B'],[spec.d,'D']]){
  check(actor.user===prefix+suffix&&validId(actor.tenant)&&validId(actor.id)&&validId(actor.role)&&typeof actor.password==='string','actor identity');
}
check(spec.c.user===prefix+'C'&&spec.c.complete===spec.c.user+' Editado'&&typeof spec.c.password==='string'&&typeof spec.c.newPassword==='string'&&spec.c.password!==spec.c.newPassword,'new identity');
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
        if(body&&Object.entries(gate.expected).every(([k,v])=>body[k]===v)&&Object.keys(body).every(k=>Object.hasOwn(gate.expected,k))){
          gate.used=true;writes++;return route.continue();
        }
      }
      unexpected++;return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    async function mutation(method,path,expected,click){
      check(gate===null,'single write gate');
      gate={method,path,expected,used:false};
      try{
        const [response]=await Promise.all([reply(page,method,path),click()]);
        check(gate.used,'authorized browser write missing');
        return await envelope(response,200);
      }finally{gate=null;}
    }
    const confirm=page.locator('app-alert-dialog .app-alert__confirm');
    const openConfirm=async button=>{await button.click();await expect(confirm).toBeVisible();};
    const pick=async (select,name)=>{await select.click();await page.getByRole('option',{name,exact:true}).click();};
    const raw=String(spec.a.tenant),path='/usuarios/paginado';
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
    check(Array.isArray(roles)&&roles.some(r=>r.id===spec.r.id&&r.nombre===spec.r.name&&!r.esAdministrador&&r.activo)&&roles.some(r=>r.id===spec.s.id&&r.nombre===spec.s.name&&!r.esAdministrador&&r.activo),'authorized synthetic roles');
    const companies=await call(a,'GET','/empresas');
    check(companies.length===1&&companies[0].id===spec.a.tenant&&companies[0].nombre===spec.a.user,'authorized company');
    stage='admin menu';
    const nav=page.locator('nav[aria-label="Navegación principal"]');
    const menu=page.locator('#menu-toggle');
    if(await menu.isVisible() && await menu.getAttribute('aria-expanded')==='false')await menu.click();
    const group=nav.locator('#nav-administracion');
    await expect(group).toBeVisible({timeout:90000});
    if(await group.getAttribute('aria-expanded')!=='true')await group.click();
    const usuariosLink=nav.locator('a[href="/usuarios"]');
    await expect(usuariosLink).toBeVisible();
    stage='admin list';
    const [initial]=await Promise.all([reply(page,'GET',path,180000),usuariosLink.click()]);
    await expect(page).toHaveURL(origin+'/usuarios',{timeout:90000});
    const initialData=await envelope(initial,200);
    check(initialData.totalCount===2&&initialData.items.length===2&&new Set(initialData.items.map(x=>x.id)).size===2&&initialData.items.every(x=>[spec.a.id,spec.d.id].includes(x.id)),'initial isolated list');
    const panel=page.locator('app-usuarios');
    const table=panel.getByRole('region',{name:'Tabla de usuarios',exact:true});
    const row=()=>table.locator('tbody tr').filter({has:page.getByRole('cell',{name:spec.c.user,exact:true})});
    await expect(table).toBeVisible();
    stage='create modal';
    await panel.getByRole('button',{name:'Nuevo usuario',exact:true}).click();
    const create=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Nuevo usuario',exact:true})});
    await expect(create).toBeVisible();
    await create.locator('input[formControlName="nombreUsuario"]').fill(spec.c.user);
    await create.locator('input[formControlName="nombreCompleto"]').fill(spec.c.user);
    await create.locator('input[formControlName="password"]').fill(spec.c.password);
    await pick(create.locator('mat-select[formControlName="rolId"]'),spec.r.name);
    await openConfirm(create.getByRole('button',{name:'Crear usuario',exact:true}));
    const created=await mutation('POST','/usuarios',{nombreUsuario:spec.c.user,nombreCompleto:spec.c.user,password:spec.c.password,rol:'Vendedor',rolId:spec.r.id},()=>confirm.click());
    check(validId(created.id)&&![spec.a.id,spec.b.id,spec.d.id].includes(created.id)&&created.nombreUsuario===spec.c.user&&created.nombreCompleto===spec.c.user&&created.rolId===spec.r.id&&created.activo===true&&created.bloqueado===false,'created identity');
    target=created.id;
    const p='/usuarios/'+target;
    const own=await call(a,'GET',p);
    check(own.id===target&&own.nombreUsuario===spec.c.user&&own.rolId===spec.r.id,'created readback');
    await expect(create).toHaveCount(0);
    await expect(row()).toHaveCount(1);
    console.log('QA_USUARIOS_ADMIN_CREATE=PASS');

    stage='negative authority';
    await call(a,'GET','/usuarios/'+spec.b.id,undefined,404);
    await call(b,'GET',p,undefined,404);
    await call(d,'PUT',p,{nombreUsuario:spec.c.user,nombreCompleto:spec.c.complete,rol:'Vendedor',rolId:spec.r.id},403);
    await call(a,'PUT','/usuarios/'+spec.b.id+'/estado',{activo:false},403);
    await call(a,'POST',p+'/empresas',{empresaId:spec.b.tenant,rolId:spec.b.role},403);
    check((await call(a,'GET',p)).nombreCompleto===spec.c.user,'negative writes unchanged');

    stage='direct edit';
    const [editRead]=await Promise.all([reply(page,'GET',p,180000),page.goto(origin+p+'/editar',{waitUntil:'domcontentloaded'})]);
    check((await envelope(editRead,200)).id===target,'editor identity');
    const editor=page.locator('app-usuario-form');
    const form=editor.locator('#usuario-form-institucional');
    await expect(form).toBeVisible({timeout:90000});
    await expect(form.locator('input[formControlName="nombreUsuario"]')).toHaveValue(spec.c.user);
    stage='editor responsive';
    await geometry(page,form);
    stage='editor recovery';
    let failures=0;
    const editUrl=origin+'/api'+p;
    const failEdit=async route=>{
      if(route.request().method()==='GET'){
        failures++;await route.fulfill({status:503,headers:{'x-solqaryn-environment':'QA'},contentType:'application/json',body:JSON.stringify({success:false,message:'QA controlled response'})});
      }else await route.continue();
    };
    await ctx.route(editUrl,failEdit);
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(editor.getByText('No se pudo confirmar el usuario. Reintenta la consulta.',{exact:true})).toBeVisible({timeout:120000});
    check(failures>0,'editor controlled failure');
    await ctx.unroute(editUrl,failEdit);
    const [editRetry]=await Promise.all([reply(page,'GET',p),editor.getByRole('button',{name:'Consultar de nuevo',exact:true}).click()]);
    check((await envelope(editRetry,200)).id===target,'editor real retry');
    await expect(form).toBeVisible();
    stage='editor update';
    await form.locator('input[formControlName="nombreCompleto"]').fill(spec.c.complete);
    await form.locator('input[formControlName="nuevaPassword"]').fill(spec.c.newPassword);
    await pick(form.locator('mat-select[formControlName="rolId"]'),spec.s.name);
    await openConfirm(form.getByRole('button',{name:'Guardar cambios',exact:true}));
    const updated=await mutation('PUT',p,{nombreUsuario:spec.c.user,nombreCompleto:spec.c.complete,rol:'Vendedor',rolId:spec.s.id,nuevaPassword:spec.c.newPassword},()=>confirm.click());
    check(updated.id===target&&updated.nombreUsuario===spec.c.user&&updated.nombreCompleto===spec.c.complete&&updated.rolId===spec.s.id,'updated identity');
    await expect(page).toHaveURL(origin+p,{timeout:90000});
    await expect(page.locator('app-usuario-detail').getByRole('heading',{name:spec.c.complete,exact:true})).toBeVisible();
    const reread=await call(a,'GET',p);
    check(reread.id===target&&reread.nombreCompleto===spec.c.complete&&reread.rolId===spec.s.id,'edit readback');
    console.log('QA_USUARIOS_ADMIN_EDIT=PASS');

    stage='password authentication';
    await call(anonymous,'POST','/auth/login',{nombreUsuario:spec.c.user,password:spec.c.password},401);
    const changed=await call(anonymous,'POST','/auth/login',{nombreUsuario:spec.c.user,password:spec.c.newPassword});
    check(typeof changed.nombreUsuario==='string'&&changed.nombreUsuario.toLowerCase()===spec.c.user.toLowerCase()&&typeof changed.token==='string','new password login');
    console.log('QA_USUARIOS_ADMIN_PASSWORD=PASS');

    stage='return to list';
    const [listed]=await Promise.all([reply(page,'GET',path,180000),page.locator('app-usuario-detail').getByRole('link',{name:'Volver al listado',exact:true}).click()]);
    const listedData=await envelope(listed,200);
    check(listedData.totalCount===3&&listedData.items.some(x=>x.id===target&&x.nombreCompleto===spec.c.complete),'list after edit');
    await expect(row()).toHaveCount(1);
    await geometry(page,table);
    console.log('QA_USUARIOS_ADMIN_RESPONSIVE=PASS');
    async function state(active){
      stage=active?'activate':'deactivate';
      await openConfirm(row().getByRole('switch'));
      const changed=await mutation('PUT',p+'/estado',{activo:active},()=>confirm.click());
      check(changed.id===target&&changed.activo===active&&changed.bloqueado===false,'state response');
      const detail=await call(a,'GET',p);
      check(detail.id===target&&detail.activo===active,'state readback');
      await expect(row().getByRole('switch')).toHaveAttribute('aria-checked',String(active));
    }
    await state(false);await state(true);
    stage='block';
    await openConfirm(row().locator('[title="Bloquear"]'));
    await page.locator('app-alert-dialog input').fill('Validacion QA');
    const blocked=await mutation('PUT',p+'/bloquear',{motivo:'Validacion QA'},()=>confirm.click());
    check(blocked.id===target&&blocked.bloqueado===true,'block response');
    const blockRead=await call(a,'GET',p);
    check(blockRead.bloqueado===true&&blockRead.motivoBloqueo==='Validacion QA','block readback');
    await expect(row().getByText('Bloqueado',{exact:true})).toBeVisible();
    stage='unblock';
    await openConfirm(row().locator('[title="Desbloquear"]'));
    const unblocked=await mutation('PUT',p+'/desbloquear',{},()=>confirm.click());
    check(unblocked.id===target&&unblocked.bloqueado===false,'unblock response');
    check((await call(a,'GET',p)).bloqueado===false,'unblock readback');
    await expect(row().locator('[title="Bloquear"]')).toBeVisible();
    console.log('QA_USUARIOS_ADMIN_STATES=PASS');

    stage='membership dialog';
    const [memberRead]=await Promise.all([reply(page,'GET',p+'/empresas'),row().locator('[title="Gestionar empresas y roles"]').click()]);
    const memberships=await envelope(memberRead,200);
    check(memberships.length===1&&memberships[0].usuarioId===target&&memberships[0].empresaId===spec.a.tenant&&memberships[0].rolId===spec.s.id&&memberships[0].activa===true,'membership identity');
    const memberId=memberships[0].id;
    check(validId(memberId),'membership ID');
    const dialog=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Empresas de '+spec.c.complete,exact:true})});
    const memberTable=dialog.getByRole('region',{name:'Membresías empresariales',exact:true});
    const memberRow=memberTable.locator('tbody tr');
    await expect(memberRow).toHaveCount(1);
    const select=memberRow.locator('mat-select');
    await expect(memberRow.getByText(spec.a.user,{exact:true})).toBeVisible();
    async function memberCheck(response,role,active){
      check(response.id===memberId&&response.usuarioId===target&&response.empresaId===spec.a.tenant&&response.rolId===role&&response.activa===active,'membership response');
      const read=await call(a,'GET',p+'/empresas');
      check(read.length===1&&read[0].id===memberId&&read[0].usuarioId===target&&read[0].empresaId===spec.a.tenant&&read[0].rolId===role&&read[0].activa===active,'membership readback');
      await expect(memberRow.getByText(active?'Activa':'Inactiva',{exact:true})).toBeVisible();
    }
    stage='membership change role';
    await pick(select,spec.r.name);
    await expect(confirm).toBeVisible();
    await memberCheck(await mutation('PUT',p+'/empresas/'+raw+'/rol',{rolId:spec.r.id},()=>confirm.click()),spec.r.id,true);
    await expect(select).toContainText(spec.r.name);
    async function membershipState(active,role){
      stage=active?'membership activate':'membership deactivate';
      await openConfirm(memberRow.getByRole('button',{name:active?'Restaurar':'Quitar',exact:true}));
      await memberCheck(await mutation('PUT',p+'/empresas/'+raw+'/estado',{activa:active},()=>confirm.click()),role,active);
    }
    await membershipState(false,spec.r.id);
    stage='membership restore with role';
    await pick(dialog.locator('mat-select[formControlName="empresaId"]'),spec.a.user+' (membresía inactiva)');
    await pick(dialog.locator('mat-select[formControlName="rolId"]'),spec.s.name);
    await openConfirm(dialog.getByRole('button',{name:'Restaurar con rol',exact:true}));
    await memberCheck(await mutation('POST',p+'/empresas',{empresaId:spec.a.tenant,rolId:spec.s.id},()=>confirm.click()),spec.s.id,true);
    await membershipState(false,spec.s.id);
    await membershipState(true,spec.s.id);
    await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    console.log('QA_USUARIOS_ADMIN_MEMBERSHIPS=PASS');

    stage='delete';
    await openConfirm(row().locator('[title="Eliminar"]'));
    await mutation('DELETE',p,{},()=>confirm.click());
    await call(a,'GET',p,undefined,404);
    await expect(row()).toHaveCount(0);
    console.log('QA_USUARIOS_ADMIN_DELETE=PASS');
    stage='final isolation';
    const final=await call(a,'GET',path+'?page=1&pageSize=100&sortBy=NombreUsuario&sortDirection=asc');
    check(final.totalCount===2&&final.items.length===2&&new Set(final.items.map(x=>x.id)).size===2&&final.items.every(x=>[spec.a.id,spec.d.id].includes(x.id)),'own final list');
    const foreign=await call(b,'GET',path+'?page=1&pageSize=100');
    check(foreign.totalCount===1&&foreign.items.length===1&&foreign.items[0].id===spec.b.id&&foreign.items[0].activo===true,'foreign unchanged');
    check(writes===12&&unexpected===0,'exact browser mutation count');
    console.log('QA_USUARIOS_ADMIN_ISOLATION=PASS');
    console.log('QA_USUARIOS_ADMIN_BROWSER=PASS');
  }finally{
    if(ctx)await ctx.close();
    if(a)await a.dispose();if(b)await b.dispose();if(d)await d.dispose();
    await anonymous.dispose();await browser.close();
  }
}
main().catch(e=>{
  const message=typeof e?.message==='string'?e.message:'';
  const label=message.startsWith('QA_ASSERT:')?message.slice(10):e?.name==='TimeoutError'?'timeout':message.includes('expect(')?'expectation failed':'unexpected error';
  console.log('QA_USUARIOS_ADMIN_LIVE=FAIL stage='+stage+' '+label.replace(/[^A-Za-z0-9_ /.-]/g,''));
  process.exitCode=1;
});
