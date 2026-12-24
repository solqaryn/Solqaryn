import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { profiles,adminQaUser } from './qa-admin-rbac-setup';
import type { Profile } from './qa-admin-rbac-setup';
import { QA_CATALOG_DENIED } from './qa-closure-reader';

// Populated purchase list and lifecycle scenarios only. All fixture writes are against the disposable
// MySQL/API runner; no synthetic auth, no writes to deployed business data.
const apiOrigin='http://127.0.0.1:5005';
const frontendOrigin='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.E2E_TENANT_ID!=='1'||
   process.env.PHASE7_API_URL!==apiOrigin||process.env.PLAYWRIGHT_TEST_BASE_URL!==frontendOrigin||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')){
  throw Error('QA residual requires the isolated runner');
}
type Row={id:number;nombre:string;activo:boolean;catalogoPadreId?:number|null};
type Envelope<T>={success:boolean;data:T};
type PageData={items:Row[];totalCount:number};
function local(u:URL){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&!u.username&&!u.password;}
function password(){const p=process.env.PHASE7_ADMIN_PASSWORD;if(!p)throw Error('Missing disposable password');return p;}
function label(){return 'QRES'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);}
async function data<T>(r:APIResponse|Response,stage:string):Promise<T>{
  expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);
  const j=await r.json() as Envelope<T>;
  expect(j.success,stage+' envelope').toBe(true);
  expect(j.data,stage+' data').not.toBeNull();
  expect(j.data).not.toBeUndefined();
  return j.data;
}
async function actors<T>(fn:(a:APIRequestContext,b:APIRequestContext)=>Promise<T>):Promise<T>{
  const login=await apiRequest.newContext({baseURL:apiOrigin});
  const contexts:APIRequestContext[]=[];
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:process.env.PHASE7_ADMIN_USERNAME,password:password()},maxRedirects:0}),'local login');
    expect(auth.token).toBeTruthy();
    for(const tenant of [1,2]){
      const ctx=await apiRequest.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(tenant)}});
      contexts.push(ctx);
      const identity=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(identity.empresaId).toBe(tenant);
      expect(identity.esAdministrador).toBe(true);
    }
    return await fn(contexts[0],contexts[1]);
  }finally{
    await Promise.all(contexts.map(x=>x.dispose()));
    await login.dispose();
  }
}
async function create(ctx:APIRequestContext,path:string,body:Record<string,unknown>){
  const response=await ctx.post(path,{data:body,maxRedirects:0});
  expect(response.status(),'create '+path).toBe(201);
  const row=await data<Row>(response,path);
  expect(Number.isSafeInteger(row.id)&&row.id>0).toBe(true);
  expect(row.nombre).toBe(body.nombre);
  return row;
}
async function uiLogin(page:Page,width:number){
  await page.setViewportSize({width,height:width<768?844:900});
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.PHASE7_ADMIN_USERNAME!);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
function responseFor(page:Page,path:string,params:Record<string,string|null>={}):Promise<Response>{
  return page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname===path&&r.request().method()==='GET'&&Object.entries(params).every(([k,v])=>u.searchParams.get(k)===v);},{timeout:30000});
}
async function browserData<T>(r:Response,stage:string):Promise<T>{
  const h=await r.request().allHeaders();
  expect(h['x-empresa-id'],stage+' tenant').toBe('1');
  expect(h.authorization?.startsWith('Bearer '),stage+' actual authentication').toBe(true);
  return data<T>(r,stage);
}
async function choose(page:Page,select:Locator,name:string,absent:string[]=[]){
  await expect(select).toBeVisible();
  await expect(select).not.toHaveAttribute('aria-disabled','true');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  for(const text of absent)await expect(page.getByRole('option',{name:text,exact:true})).toHaveCount(0);
  await page.getByRole('option',{name,exact:true}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
}
function trackWrites(page:Page,paths:string[]){
  const found:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(local(u)&&paths.some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))&&['POST','PUT','PATCH','DELETE'].includes(r.method()))found.push(r.method()+' '+u.pathname);});
  return found;
}
async function authenticated(user:string,permissions:string[]){
  const login=await apiRequest.newContext({baseURL:apiOrigin});
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:password()},maxRedirects:0}),'real profile login');
    const ctx=await apiRequest.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':'1'}});
    try{
      const tenant=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/1',{maxRedirects:0}),'actual tenant');
      expect(tenant).toMatchObject({empresaId:1,esAdministrador:false});
      const effective=await data<{permisos:string[];esAdministrador:boolean}>(await ctx.get('/permisos/mis-permisos/empresa/1',{maxRedirects:0}),'exact grants');
      expect(effective.esAdministrador).toBe(false);
      expect([...new Set(effective.permisos)].sort()).toEqual([...permissions].sort());
      return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function loginProfile(page:Page,user:string){
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
async function visiblePermission(button:Locator,allowed:boolean){
  if(allowed){await expect(button).toBeVisible();await expect(button).toBeEnabled();}
  else await expect(button).toHaveCount(0);
}

type Period={id:number;fechaInicio:string;fechaFin:string;estado:number;cerradoEnUtc:string|null};
const periodPath='/api/periodos-contables', reportPath='/reportes-administrativos';
const endpoints=['/resumen','/usuarios-accesos','/roles-permisos','/auditoria-resumen'].map(s=>reportPath+s)
 .concat(['usuarios','roles','auditoria'].flatMap(kind=>['csv','xlsx','pdf'].map(fmt=>reportPath+'/exportar/'+kind+'?formato='+fmt)));
const routeReport='/centro-reportes/administrativos';
const writeResponse=(page:Page,path:string)=>page.waitForResponse(r=>local(new URL(r.url()))&&new URL(r.url()).pathname===path&&r.request().method()==='POST',{timeout:30000});
async function deniedNavigation(page:Page,route:string,selector:string,protectedPaths:string[]){
 const seen:string[]=[];
 const listener=(r:import('@playwright/test').Request)=>{const u=new URL(r.url());if(local(u)&&protectedPaths.some(p=>u.pathname===p||u.pathname.startsWith(p+'/')))seen.push(u.pathname);};
 page.on('request',listener);
 try{
  await page.goto(route);await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
  await expect(page.locator(selector)).toHaveCount(0);expect(seen).toEqual([]);
 }finally{page.off('request',listener);}
}
for(const [index,profile] of (['lector','crear','cerrar','sinacceso'] as const).entries()){
 test('admin-rbac periodos '+profile,async({page})=>{
  test.setTimeout(180000);
  const user=profile==='sinacceso'?QA_CATALOG_DENIED:adminQaUser(profile);
  const grants=profile==='sinacceso'?['Dashboard:Ver']:[...profiles[profile]];
  const ctx=await authenticated(user,grants);
  try{await actors(async(admin)=>{
   const day=(n:number)=>'2047-02-'+String(n).padStart(2,'0');
   const payload=(n:number)=>({fechaInicio:day(n)+'T00:00:00Z',fechaFin:day(n)+'T23:59:59.999999Z'});
   const n=1+index*3,first=payload(n),second=payload(n+1);
   const res=await admin.post(periodPath,{data:first,maxRedirects:0});expect(res.status()).toBe(201);
   const fixture=await data<Period>(res,'open period fixture');
   const read=()=>admin.get(periodPath+'/'+fixture.id,{maxRedirects:0}).then(r=>data<Period>(r,'actual period'));
   const query={fechaDesde:day(n),fechaHasta:second.fechaFin};
   const count=async()=>(await data<{totalCount:number}>(await admin.get(periodPath,{params:query,maxRedirects:0}),'range count')).totalCount;
   const before=await read();expect(before.estado).toBe(1);expect(await count()).toBe(1);
   await loginProfile(page,user);
   const host=page.locator('app-periodos-contables');
   const writes=trackWrites(page,[periodPath]);
   if(profile==='sinacceso'){
    expect((await ctx.get(periodPath,{maxRedirects:0})).status()).toBe(403);
    expect((await ctx.get(periodPath+'/'+fixture.id,{maxRedirects:0})).status()).toBe(403);
    await deniedNavigation(page,'/periodos-contables','app-periodos-contables',[periodPath]);
   }else{
    expect((await data<Period>(await ctx.get(periodPath+'/'+fixture.id,{maxRedirects:0}),'permitted period')).id).toBe(fixture.id);
    const initial=responseFor(page,periodPath);await page.goto('/periodos-contables');await browserData(await initial,'permitted list');
    const filters=host.getByRole('form',{name:'Filtros de períodos contables'});
    await filters.locator('input[formcontrolname="fechaDesde"]').fill(day(n));
    await filters.locator('input[formcontrolname="fechaHasta"]').fill(day(n+1));
    const list=responseFor(page,periodPath,{...query,page:'1'});
    await filters.getByRole('button',{name:'Aplicar',exact:true}).click();
    expect((await browserData<{items:Period[];totalCount:number}>(await list,'actual range')).items.map(x=>x.id)).toEqual([fixture.id]);
    const view=host.getByRole('button',{name:'Ver período '+fixture.id,exact:true});
    const row=view.locator('xpath=ancestor::tr');
    await expect(view).toBeVisible();
    await visiblePermission(host.getByRole('button',{name:'Nuevo período',exact:true}),profile==='crear');
    await visiblePermission(row.getByRole('button',{name:'Cerrar',exact:true}),profile==='cerrar');
    for(const width of [320,1280]){
      await page.setViewportSize({width,height:900});
      await expect(view).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
   }
   if(profile!=='crear')expect((await ctx.post(periodPath,{data:second,maxRedirects:0})).status()).toBe(403);
   if(profile!=='cerrar')expect((await ctx.post(periodPath+'/'+fixture.id+'/cerrar',{maxRedirects:0})).status()).toBe(403);
   expect(await read()).toEqual(before);expect(await count()).toBe(1);expect(writes).toEqual([]);
   if(profile==='crear'){
    await host.getByRole('button',{name:'Nuevo período',exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Abrir formulario',exact:true}).click();
    const form=host.getByRole('form',{name:'Crear período contable'});
    await form.locator('input[formcontrolname="fechaInicio"]').fill(day(n+1));
    await form.locator('input[formcontrolname="fechaFin"]').fill(day(n+1));
    const pending=writeResponse(page,periodPath);await form.getByRole('button',{name:'Guardar',exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Crear',exact:true}).click();
    const response=await pending;expect(response.status()).toBe(201);
    expect(response.request().postDataJSON()).toEqual(second);
    const created=await browserData<Period>(response,'permitted create');
    const saved=await data<Period>(await admin.get(periodPath+'/'+created.id,{maxRedirects:0}),'persisted create');
    expect(saved).toMatchObject({id:created.id,estado:1,cerradoEnUtc:null});
    expect(saved.fechaInicio.slice(0,10)).toBe(day(n+1));expect(await count()).toBe(2);
    expect(writes).toEqual(['POST '+periodPath]);
   }
   if(profile==='cerrar'){
    const view=host.getByRole('button',{name:'Ver período '+fixture.id,exact:true});
    const close=view.locator('xpath=ancestor::tr').getByRole('button',{name:'Cerrar',exact:true});
    await close.click();await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
    expect(writes).toEqual([]);expect(await read()).toEqual(before);
    await close.click();const path=periodPath+'/'+fixture.id+'/cerrar';
    const pending=writeResponse(page,path);await page.getByRole('dialog').getByRole('button',{name:'Cerrar período',exact:true}).click();
    await browserData(await pending,'permitted close');const saved=await read();
    expect(saved.estado).toBe(2);expect(saved.cerradoEnUtc).toBeTruthy();expect(await count()).toBe(1);
    await expect(close).toBeDisabled();expect(writes).toEqual(['POST '+path]);
   }
   console.log('QA_ADMIN_RBAC_PERIODOS_'+profile.toUpperCase()+'=PASS');
  });}finally{await ctx.dispose();}
 });
}
for(const profile of ['reportes','exportar'] as const){
 test('admin-rbac no administrador '+profile,async({page})=>{
  test.setTimeout(180000);
  const user=adminQaUser(profile),ctx=await authenticated(user,[...profiles[profile]]);
  try{
   expect((await ctx.get('/auditoria',{maxRedirects:0})).status()).toBe(403);
   for(const path of endpoints)expect((await ctx.get(path,{maxRedirects:0})).status(),path).toBe(403);
   await loginProfile(page,user);
   await page.goto('/centro-reportes');
   const center=page.locator('app-centro-reportes');
   await expect(center.getByRole('status')).toContainText('No tienes reportes habilitados');
   await expect(center.getByRole('link',{name:'Reportes administrativos',exact:true})).toHaveCount(0);
   await deniedNavigation(page,routeReport,'app-reportes-administrativos',[reportPath]);
   await deniedNavigation(page,'/auditoria','.bitacora-section',['/auditoria',reportPath]);
   console.log('QA_ADMIN_RBAC_NO_ADMIN_'+profile.toUpperCase()+'=PASS denials=14');
  }finally{await ctx.dispose();}
 });
}
test('admin-rbac reportes aislamiento A B y acceso administrador',async({page})=>{
 test.setTimeout(180000);
 await actors(async(a,b)=>{
  const own=adminQaUser('reportes'),foreign=adminQaUser('empresaB');
  type User={nombreUsuario:string;rol:string;esAdministrador:boolean;permisosEfectivos:number};
  type Role={rol:string;permisos:string[];usuariosAsignados:number;esAdministrador:boolean};
  for(const [ctx,yes,no,profile] of [[a,own,foreign,'reportes'],[b,foreign,own,'empresaB']] as const){
   const users=await data<User[]>(await ctx.get(reportPath+'/usuarios-accesos',{maxRedirects:0}),'tenant users');
   expect(users.filter(x=>x.nombreUsuario===yes)).toHaveLength(1);
   expect(users.find(x=>x.nombreUsuario===yes)).toMatchObject({rol:yes,esAdministrador:false,permisosEfectivos:profiles[profile].length});
   expect(users.some(x=>x.nombreUsuario===no)).toBe(false);
   const roles=await data<Role[]>(await ctx.get(reportPath+'/roles-permisos',{maxRedirects:0}),'tenant roles');
   const row=roles.find(x=>x.rol===yes);expect(row).toBeDefined();
   expect(row?.usuariosAsignados).toBe(1);expect(row?.esAdministrador).toBe(false);
   expect([...row!.permisos].sort()).toEqual([...profiles[profile]].sort());expect(roles.some(x=>x.rol===no)).toBe(false);
   for(const kind of ['usuarios','roles']){
    const csv=await ctx.get(reportPath+'/exportar/'+kind+'?formato=csv',{maxRedirects:0});
    expect(csv.status()).toBe(200);expect(csv.headers()['content-type']).toContain('text/csv');
    const body=await csv.text();expect(body).toContain(yes);expect(body).not.toContain(no);
   }
  }
  await uiLogin(page,1280);
  const summary=responseFor(page,reportPath+'/resumen');
  await page.goto(routeReport);await browserData(await summary,'administrator direct access');
  await expect(page.locator('app-reportes-administrativos .metrics-grid')).toBeVisible();
  await expect(page.locator('app-centro-reportes').getByRole('link',{name:'Reportes administrativos',exact:true})).toBeVisible();
  console.log('QA_ADMIN_RBAC_REPORTS_TENANT_AB=PASS users_roles_and_csv=YES');
 });
});
