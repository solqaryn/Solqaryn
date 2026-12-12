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
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Usuarios listado y detalle LIVE','QA scope');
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
function reply(page,method,path,timeout=method==='POST'&&path==='/auth/login'?105000:60000){
  return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout});
}
for(const [s,suffix] of [[spec.c,'C'],[spec.d,'D']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(s.user)&&Number.isSafeInteger(s.id)&&s.id>0,'fixture target');
}
check(new Set([spec.a.id,spec.b.id,spec.c.id,spec.d.id]).size===4,'distinct target IDs');
const path='/usuarios/paginado';
const pageQuery=(page,size,search='')=>path+'?'+new URLSearchParams({page:String(page),pageSize:String(size),sortBy:'NombreUsuario',sortDirection:'asc',...(search?{search}:{})});
function exactPage(data,p,size,total,ids){
  check(data.page===p,'page number mismatch');
  check(data.pageSize===size,'page size mismatch');
  check(data.totalCount===total,'page total mismatch');
  check(data.totalPages===Math.ceil(total/size),'page count mismatch');
  check(Array.isArray(data.items)&&data.items.length===ids.length,'page item count mismatch');
  check(data.items.every((x,i)=>x.id===ids[i]),'page identity or order mismatch');
}
function browserQuery(response,search=''){
  const u=new URL(response.url());
  check(u.origin===origin&&u.pathname==='/api'+path,'browser page endpoint');
  check(u.searchParams.get('page')==='1'&&u.searchParams.get('pageSize')==='100','browser pagination parameters');
  check(u.searchParams.get('sortBy')==='NombreUsuario'&&u.searchParams.get('sortDirection')==='asc','browser order parameters');
  check(search?u.searchParams.get('search')===search:!u.searchParams.has('search'),'browser search parameter');
}
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});
  const browser=await chromium.launch({headless:true});let a,b,ctx,writes=0;
  const raw=String(spec.a.tenant);
  try{
    a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
    stage='API pages';
    exactPage(await call(a,'GET',pageQuery(1,2)),1,2,3,[spec.a.id,spec.c.id]);
    exactPage(await call(a,'GET',pageQuery(2,2)),2,2,3,[spec.d.id]);
    exactPage(await call(b,'GET',pageQuery(1,100)),1,100,1,[spec.b.id]);
    exactPage(await call(a,'GET',pageQuery(1,100,spec.c.user)),1,100,1,[spec.c.id]);
    exactPage(await call(a,'GET',pageQuery(1,100,spec.b.user)),1,100,0,[]);
    stage='API detail and isolation';
    const own=await call(a,'GET','/usuarios/'+spec.c.id);
    check(own.id===spec.c.id&&own.nombreUsuario===spec.c.user&&!own.activo&&!own.bloqueado,'own inactive detail');
    const blocked=await call(a,'GET','/usuarios/'+spec.d.id);
    check(blocked.id===spec.d.id&&blocked.bloqueado,'own blocked detail');
    await call(a,'GET','/usuarios/'+spec.b.id,undefined,404);
    await call(b,'GET','/usuarios/'+spec.c.id,undefined,404);
    await call(anonymous,'GET',pageQuery(1,100),undefined,401);
    console.log('QA_USUARIOS_API=PASS');
    ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),method=q.method();
      if(['GET','HEAD','OPTIONS'].includes(method)||(u.origin===origin&&method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      writes++;return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='browser login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const login=page.locator('app-login form[aria-labelledby="login-title"]');
    await login.locator('input[autocomplete="username"]').fill(spec.a.user);
    await login.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),login.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    stage='browser membership';
    await page.locator('#empresa-id').fill(raw);
    const [m]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(m,200);
    check(membership.empresaId===spec.a.tenant&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login',{timeout:120000});
    await expect(page.locator('#main-content')).toBeAttached({timeout:90000});
    stage='direct detail';
    const [direct]=await Promise.all([reply(page,'GET','/usuarios/'+spec.d.id,180000),page.goto(origin+'/usuarios/'+spec.d.id,{waitUntil:'domcontentloaded'})]);
    check((await envelope(direct,200)).id===spec.d.id,'direct detail response');
    const detailPanel=page.locator('app-usuario-detail');
    stage='direct detail rendered';
    await expect(detailPanel.getByRole('heading',{name:spec.d.user,exact:true})).toBeVisible();
    await expect(detailPanel.getByText('Bloqueado',{exact:true})).toBeVisible();
    stage='detail recovery';
    const detailUrl=origin+'/api/usuarios/'+spec.d.id;
    let simulated=0;
    const simulate=async route=>{if(route.request().method()==='GET'){simulated++;await route.fulfill({status:503,headers:{'x-solqaryn-environment':'QA'},contentType:'application/json',body:JSON.stringify({success:false,message:'QA simulated transport'})});}else await route.continue();};
    await ctx.route(detailUrl,simulate);
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(detailPanel.getByText('No se pudo confirmar el detalle del usuario.',{exact:true})).toBeVisible({timeout:120000});
    check(simulated>0,'controlled detail failure');
    await ctx.unroute(detailUrl,simulate);
    const [retried]=await Promise.all([reply(page,'GET','/usuarios/'+spec.d.id),detailPanel.getByRole('button',{name:'Reintentar consulta',exact:true}).click()]);
    check((await envelope(retried,200)).id===spec.d.id,'real retry');
    await expect(detailPanel.getByRole('heading',{name:spec.d.user,exact:true})).toBeVisible();
    console.log('QA_USUARIOS_DETAIL_RECOVERY=PASS');
    stage='responsive detail';
    const widths=[320,360,375,390,414,480,540,600,640,768,800,900,1024,1280,1440,1920];
    async function geometry(){
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
    for(const width of widths){stage='responsive detail '+width;await page.setViewportSize({width,height:900});await expect(detailPanel.getByRole('heading',{name:spec.d.user,exact:true})).toBeVisible();await geometry();}
    stage='foreign detail route';
    const [foreign]=await Promise.all([reply(page,'GET','/usuarios/'+spec.b.id,180000),page.goto(origin+'/usuarios/'+spec.b.id,{waitUntil:'domcontentloaded'})]);
    await envelope(foreign,404);
    await expect(detailPanel.getByText('El usuario no existe o fue eliminado.',{exact:true})).toBeVisible({timeout:90000});
    await expect(detailPanel.getByRole('heading',{name:spec.b.user,exact:true})).toHaveCount(0);
    await page.setViewportSize({width:1280,height:900});
    check(writes===0,'no writes during direct detail');
    console.log('QA_USUARIOS_DETAIL_DIRECT=PASS');
    stage='menu opening';
    const nav=page.locator('nav[aria-label="Navegación principal"]');
    const menu=page.locator('#menu-toggle');
    if(await menu.isVisible() && await menu.getAttribute('aria-expanded')==='false') await menu.click();
    const group=nav.locator('#nav-administracion');
    await expect(group).toBeVisible({timeout:90000});
    if(await group.getAttribute('aria-expanded')!=='true') await group.click();
    const usuariosLink=nav.locator('a[href="/usuarios"]');
    await expect(usuariosLink).toBeVisible();
    stage='browser list response';
    const [initial]=await Promise.all([reply(page,'GET',path,180000),usuariosLink.click()]);
    stage='browser list HTTP query';
    browserQuery(initial);
    stage='browser list HTTP data';
    exactPage(await envelope(initial,200),1,100,3,[spec.a.id,spec.c.id,spec.d.id]);
    stage='browser list route';
    await expect(page).toHaveURL(origin+'/usuarios',{timeout:90000});
    const panel=page.locator('app-usuarios');
    const table=panel.getByRole('region',{name:'Tabla de usuarios',exact:true});
    const search=panel.getByRole('textbox',{name:'Buscar por usuario o nombre',exact:true});
    const rows=table.locator('tbody tr');
    stage='browser list rows';
    await expect(table).toBeVisible({timeout:90000});
    await expect(rows).toHaveCount(3);
    stage='browser list column identities';
    await expect(rows.locator('td:first-child')).toHaveText([spec.a.user,spec.c.user,spec.d.user]);
    await expect(table.getByRole('cell',{name:spec.b.user,exact:true})).toHaveCount(0);
    stage='browser list denied controls';
    await expect(panel.getByRole('button',{name:'Nuevo usuario',exact:true})).toHaveCount(0);
    await expect(table.locator('[title="Editar usuario"],[title="Gestionar empresas y roles"],[title="Bloquear"],[title="Desbloquear"],[title="Eliminar"],mat-slide-toggle')).toHaveCount(0);
    stage='browser filter';
    await panel.getByRole('combobox',{name:'Estado de esta página',exact:true}).click();
    await page.getByRole('option',{name:'Inactivos',exact:true}).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('td').first()).toHaveText(spec.c.user);
    await panel.getByRole('combobox',{name:'Estado de esta página',exact:true}).click();
    await page.getByRole('option',{name:'Bloqueados',exact:true}).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('td').first()).toHaveText(spec.d.user);
    await panel.getByRole('combobox',{name:'Estado de esta página',exact:true}).click();
    await page.getByRole('option',{name:'Todos',exact:true}).click();
    const [filtered]=await Promise.all([reply(page,'GET',path),search.fill(spec.c.user)]);
    browserQuery(filtered,spec.c.user);
    exactPage(await envelope(filtered,200),1,100,1,[spec.c.id]);
    await expect(rows).toHaveCount(1);
    const [empty]=await Promise.all([reply(page,'GET',path),search.fill(spec.b.user)]);
    browserQuery(empty,spec.b.user);
    exactPage(await envelope(empty,200),1,100,0,[]);
    await expect(table.getByText('No hay usuarios que coincidan con los filtros de esta página.',{exact:true})).toBeVisible();
    const [cleared]=await Promise.all([reply(page,'GET',path),panel.getByRole('button',{name:'Limpiar filtros',exact:true}).click()]);
    browserQuery(cleared);
    exactPage(await envelope(cleared,200),1,100,3,[spec.a.id,spec.c.id,spec.d.id]);
    await expect(rows).toHaveCount(3);
    stage='list recovery';
    let listFailures=0;
    const failList=async route=>{
      const req=route.request();
      if(req.method()==='GET'){
        listFailures++;
        await route.fulfill({status:503,headers:{'x-solqaryn-environment':'QA'},contentType:'application/json',body:JSON.stringify({success:false,message:'QA controlled response'})});
      }else await route.continue();
    };
    const listUrl=url=>url.origin===origin&&url.pathname==='/api'+path;
    await ctx.route(listUrl,failList);
    await panel.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
    await expect(panel.getByText('No se pudo confirmar la lista de usuarios. Reintenta la consulta.',{exact:true})).toBeVisible();
    check(listFailures>0,'controlled list failure');
    await expect(table).toHaveCount(0);
    await ctx.unroute(listUrl,failList);
    const [recovered]=await Promise.all([reply(page,'GET',path),panel.getByRole('button',{name:'Reintentar consulta',exact:true}).click()]);
    browserQuery(recovered);
    exactPage(await envelope(recovered,200),1,100,3,[spec.a.id,spec.c.id,spec.d.id]);
    await expect(rows).toHaveCount(3);
    console.log('QA_USUARIOS_LIST_RECOVERY=PASS');
    stage='modal detail';
    const [detail]=await Promise.all([reply(page,'GET','/usuarios/'+spec.c.id),table.getByRole('button',{name:'Ver '+spec.c.user,exact:true}).click()]);
    check((await envelope(detail,200)).id===spec.c.id,'modal detail response');
    const modal=page.getByRole('dialog');
    await expect(modal.getByRole('heading',{name:spec.c.user,exact:true})).toBeVisible();
    await expect(modal.getByText('Inactivo',{exact:true})).toBeVisible();
    await modal.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(modal).toHaveCount(0);
    stage='responsive list reload';
    const [returned]=await Promise.all([reply(page,'GET',path,180000),page.reload({waitUntil:'domcontentloaded'})]);
    browserQuery(returned);
    exactPage(await envelope(returned,200),1,100,3,[spec.a.id,spec.c.id,spec.d.id]);
    for(const width of widths){stage='responsive list '+width;await page.setViewportSize({width,height:900});await expect(table).toBeVisible();await expect(rows).toHaveCount(3);await geometry();}
    check(writes===0,'no business writes');
    console.log('QA_USUARIOS_RESPONSIVE=PASS');
    console.log('QA_USUARIOS_BROWSER=PASS');
    console.log('QA_USUARIOS_LIVE=PASS');
  }finally{
    if(ctx)await ctx.close();
    if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();await browser.close();
  }
}
main().catch(e=>{
  const message=typeof e?.message==='string'?e.message:'';
  const label=message.startsWith('QA_ASSERT:')?message.slice(10):e?.name==='TimeoutError'?'timeout':message.includes('expect(')?'expectation failed':'unexpected error';
  console.log('QA_USUARIOS_LIVE=FAIL stage='+stage+' '+label.replace(/[^A-Za-z0-9_ /.-]/g,''));
  process.exitCode=1;
});
