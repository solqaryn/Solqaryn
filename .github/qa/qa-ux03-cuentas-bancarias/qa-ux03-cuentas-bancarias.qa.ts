import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Doc={id:number;estado:number|string;clienteId?:number;ventaId?:number;detalles?:{productoId:number;productoVarianteId?:number;cantidad:number;precioUnitario:number}[]};
type Listing={items:Doc[];page:number;pageSize:number;totalCount:number;totalPages:number};
type Envelope<T>={success:boolean;data:T};
function fixture(path:string){
  const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=m[path],id=item&&'url' in item?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
  const j=await r.json() as Envelope<T>&{message?:string;title?:string;detail?:string};
  expect(r.ok(),stage+' HTTP '+r.status()+': '+String(j.message??j.detail??j.title??'sin detalle').slice(0,160)).toBe(true);
  expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(tenant:number,user:string){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(user==='e2e_admin');return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function post(ctx:APIRequestContext,path:string,body:Record<string,unknown>={},key?:string){
 return data<Doc>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),path);
}


async function start(p:Page,user='e2e_admin'){
 await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});
}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}
type Registro={id:number;codigo:string;nombre:string;activo?:boolean;activa?:boolean;estado?:number;fechaInicio?:string;fechaFin?:string};
const alerta=(p:Page)=>p.locator('app-alert-dialog');
async function decision(p:Page,accion:Locator,titulo:string,boton:string){
 await expect(accion).toBeEnabled();await accion.click();
 await expect(alerta(p).getByRole('heading',{name:titulo,exact:true})).toBeVisible();
 await alerta(p).getByRole('button',{name:boton,exact:true}).click();await expect(alerta(p)).toHaveCount(0);
}
function contador(p:Page,path:string){
 const writes:string[]=[];p.on('request',r=>{if(new URL(r.url()).port==='5005'&&new URL(r.url()).pathname.startsWith(path)&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(r.method());});
 return writes;
}
type Cuenta={id:number;bancoId:number;nombre:string;numeroCuenta:string;moneda:string;saldoInicial:number;estado:number};
async function directa<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string):Promise<T>{
 expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);return r.json() as Promise<T>;
}
test('UX03C5C cuenta bancaria alta edición y descarte sin movimientos',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const path='/cuentas-bancarias',base=await directa<{items:Cuenta[]}>(await a.get(path,{params:{page:1,pageSize:50}}),'cuentas iniciales');
  const banco={bancoId:Number(process.env.QA_UX03C5C_BANCO_ID),moneda:'HNL'};
  expect(Number.isSafeInteger(banco.bancoId)&&banco.bancoId>0,'Banco sintético del catálogo normalizado').toBe(true);expect(base.items.some(c=>c.bancoId===banco.bancoId)).toBe(false);
  const tag='QA-C5C-'+process.env.GITHUB_RUN_ID,numero='91'+String(process.env.GITHUB_RUN_ID).slice(-10);
  await start(page);await page.goto('/cuentas-bancarias');
  const host=page.locator('app-cuentas-bancarias'),nuevo=host.getByRole('button',{name:'Nueva Cuenta',exact:true});
  const form=host.locator('#formulario-cuenta'),nombre=form.getByLabel('Nombre de la cuenta',{exact:true});
  const cancelar=host.getByRole('button',{name:'Cancelar',exact:true}),writes=contador(page,path);
  await ancho(page,320);await decision(page,nuevo,'Abrir formulario de alta','Volver');await expect(form).toHaveCount(0);
  await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');
  await form.getByLabel('ID de Banco',{exact:true}).fill(String(banco.bancoId));
  await nombre.fill(tag);await form.getByLabel('Número de la cuenta',{exact:true}).fill(numero);
  await form.getByLabel('Moneda',{exact:true}).fill(banco.moneda);
  await form.getByLabel('Saldo Inicial',{exact:true}).fill('0');
  await decision(page,cancelar,'Descartar cambios','Continuar editando');await expect(nombre).toHaveValue(tag);expect(writes).toEqual([]);
  const save=form.getByRole('button',{name:'Guardar Cuenta',exact:true});
  await decision(page,save,'Confirmar creación','Cancelar');await expect(nombre).toHaveValue(tag);expect(writes).toEqual([]);
  await save.click();const post=response(page,path,'POST');await alerta(page).getByRole('button',{name:'Crear',exact:true}).click();
  const created=await directa<Cuenta>(await post,'alta');expect(created).toMatchObject({nombre:tag,bancoId:banco.bancoId,numeroCuenta:numero,moneda:banco.moneda,saldoInicial:0});
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST']);
  const filtro=host.getByLabel('Buscar cuentas por texto',{exact:true});
  const filtrada=page.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('searchTerm')===tag);
  await filtro.fill(tag);expect((await directa<{items:Cuenta[]}>(await filtrada,'búsqueda')).items.map(c=>c.id)).toEqual([created.id]);
  const editar=host.getByRole('button',{name:'Editar cuenta '+tag,exact:true});
  await ancho(page,390);await decision(page,editar,'Abrir edición','Volver');await expect(form).toHaveCount(0);
  await decision(page,editar,'Abrir edición','Editar');await expect(nombre).toHaveValue(tag);
  await nombre.fill(tag+'-E');const guardarEditar=form.getByRole('button',{name:'Guardar cambios',exact:true});
  await decision(page,guardarEditar,'Confirmar cambios','Cancelar');await expect(nombre).toHaveValue(tag+'-E');expect(writes).toEqual(['POST']);
  await guardarEditar.click();const put=response(page,path+'/'+created.id,'PUT');await alerta(page).getByRole('button',{name:'Guardar cambios',exact:true}).click();
  expect((await put).ok()).toBe(true);await expect(form).toHaveCount(0);
  expect(await directa<Cuenta>(await a.get(path+'/'+created.id),'relectura')).toMatchObject({id:created.id,nombre:tag+'-E',numeroCuenta:numero,moneda:banco.moneda,saldoInicial:0});
  await ancho(page,1280);await decision(page,host.getByRole('button',{name:'Editar cuenta '+tag+'-E',exact:true}),'Abrir edición','Editar');
  await nombre.fill('No persistir');const cancelarEdicion=host.getByRole('button',{name:'Cancelar edición',exact:true});
  await decision(page,cancelarEdicion,'Descartar cambios','Descartar cambios');await expect(form).toHaveCount(0);
  expect(await directa<Cuenta>(await a.get(path+'/'+created.id),'sin cambios')).toMatchObject({nombre:tag+'-E',saldoInicial:0});expect(writes).toEqual(['POST','PUT']);
 }finally{await a.dispose();}
});
