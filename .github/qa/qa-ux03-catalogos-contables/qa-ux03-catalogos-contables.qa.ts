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
async function guardar(p:Page,boton:Locator,path:string,method:'POST'|'PUT',campo:Locator){
 const value=await campo.inputValue(),title=method==='POST'?'Confirmar creación':'Confirmar cambios';
 await decision(p,boton,title,'Cancelar');await expect(campo).toHaveValue(value);
 await expect(boton).toBeEnabled();await boton.click();await expect(alerta(p).getByRole('heading',{name:title,exact:true})).toBeVisible();
 const pending=response(p,path,method);await alerta(p).getByRole('button',{name:method==='POST'?'Crear':'Guardar cambios',exact:true}).click();
 return data<Registro>(await pending,'guardar registro');
}
test('UX03C5B plan de cuentas alta edición descarte',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  await start(page);await page.goto('/plan-cuentas');const host=page.locator('app-plan-cuentas');
  const nuevo=host.getByRole('button',{name:'Nueva cuenta',exact:true}),form=host.locator('.form-card');
  const nombre=form.locator('input[formcontrolname="nombre"]'),codigo=form.locator('input[formcontrolname="codigo"]'),save=form.getByRole('button',{name:'Guardar cuenta',exact:true});
  const path='/cuentas-contables',writes=contador(page,path),code='91'+String(process.env.GITHUB_RUN_ID).slice(-6),tag='QA-C5B-'+code;
  await ancho(page,320);
  await decision(page,nuevo,'Abrir formulario de alta','Volver');await expect(form).toHaveCount(0);
  await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');await codigo.fill(code);await nombre.fill(tag);
  await decision(page,form.getByRole('button',{name:'Cancelar',exact:true}),'Descartar cambios','Continuar editando');await expect(nombre).toHaveValue(tag);expect(writes).toEqual([]);
  const created=await guardar(page,save,path,'POST',nombre);expect(created).toMatchObject({codigo:code,nombre:tag,activa:true});
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST']);
  const editar=host.getByRole('button',{name:'Editar '+tag,exact:true});
  await ancho(page,390);await decision(page,editar,'Abrir edición','Volver');await expect(form).toHaveCount(0);
  await decision(page,editar,'Abrir edición','Editar');await expect(nombre).toHaveValue(tag);await nombre.fill(tag+'-E');
  const updated=await guardar(page,save,path+'/'+created.id,'PUT',nombre);expect(updated).toMatchObject({id:created.id,nombre:tag+'-E'});
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST','PUT']);
  expect(await data<Registro>(await a.get(path+'/'+created.id),'relectura')).toMatchObject({id:created.id,nombre:tag+'-E'});
  await ancho(page,1280);await decision(page,host.getByRole('button',{name:'Editar '+tag+'-E',exact:true}),'Abrir edición','Editar');
  await nombre.fill('No persistir');await decision(page,form.getByRole('button',{name:'Cancelar',exact:true}),'Descartar cambios','Descartar cambios');
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST','PUT']);
  expect(await data<Registro>(await a.get(path+'/'+created.id),'relectura sin cambio')).toMatchObject({nombre:tag+'-E'});
 }finally{await a.dispose();}
});
test('UX03C5B centro de costo alta edición descarte',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  await start(page);await page.goto('/centros-costo');const host=page.locator('app-centros-costo');
  const nuevo=host.getByRole('button',{name:'Nuevo centro',exact:true}),form=host.getByRole('form',{name:'Formulario de centro de costo'});
  const nombre=form.locator('input[formcontrolname="nombre"]'),codigo=form.locator('input[formcontrolname="codigo"]'),save=form.getByRole('button',{name:'Guardar',exact:true});
  const path='/centros-costo',writes=contador(page,path),tag='QA-C5B-'+process.env.GITHUB_RUN_ID;
  await ancho(page,320);await decision(page,nuevo,'Abrir formulario de alta','Volver');await expect(form).toHaveCount(0);
  await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');await codigo.fill(tag);await nombre.fill(tag);
  await form.getByRole('combobox',{name:'Tipo',exact:true}).click();await page.getByRole('option',{name:'Departamento',exact:true}).click();
  await decision(page,form.getByRole('button',{name:'Cancelar',exact:true}),'Descartar cambios','Continuar editando');
  await expect(nombre).toHaveValue(tag);expect(writes).toEqual([]);
  const created=await guardar(page,save,path,'POST',nombre);expect(created).toMatchObject({codigo:tag,nombre:tag,activo:true});
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST']);
  const buscar=host.getByLabel('Buscar centros de costo',{exact:true});await buscar.fill(tag);
  const filtered=page.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()==='GET'&&new URL(r.url()).searchParams.get('termino')===tag);
  await host.getByRole('button',{name:'Buscar',exact:true}).click();
  expect((await data<{items:Registro[]}>(await filtered,'búsqueda')).items.map(x=>x.id)).toEqual([created.id]);
  const editar=host.getByRole('button',{name:'Editar '+tag,exact:true});
  await ancho(page,390);await decision(page,editar,'Abrir edición','Volver');await expect(form).toHaveCount(0);
  await decision(page,editar,'Abrir edición','Editar');await expect(nombre).toHaveValue(tag);await nombre.fill(tag+'-E');
  expect(await guardar(page,save,path+'/'+created.id,'PUT',nombre)).toMatchObject({id:created.id,nombre:tag+'-E'});
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST','PUT']);
  expect(await data<Registro>(await a.get(path+'/'+created.id),'relectura')).toMatchObject({id:created.id,nombre:tag+'-E'});
  await ancho(page,1280);await decision(page,host.getByRole('button',{name:'Editar '+tag+'-E',exact:true}),'Abrir edición','Editar');await nombre.fill('No persistir');
  await decision(page,form.getByRole('button',{name:'Cancelar',exact:true}),'Descartar cambios','Descartar cambios');await expect(form).toHaveCount(0);
  expect(await data<Registro>(await a.get(path+'/'+created.id),'relectura sin cambio')).toMatchObject({nombre:tag+'-E'});expect(writes).toEqual(['POST','PUT']);
 }finally{await a.dispose();}
});
test('UX03C5B período contable alta y descarte',async({page})=>{
 test.setTimeout(150000);const a=await actor(1,'e2e_admin');
 try{
  await start(page);await page.goto('/periodos-contables');const host=page.locator('app-periodos-contables');
  const nuevo=host.getByRole('button',{name:'Nuevo período',exact:true}),form=host.getByRole('form',{name:'Crear período contable'});
  const inicio=form.locator('input[formcontrolname="fechaInicio"]'),fin=form.locator('input[formcontrolname="fechaFin"]');
  const path='/api/periodos-contables',writes=contador(page,path);
  await ancho(page,320);await decision(page,nuevo,'Abrir formulario de alta','Volver');await expect(form).toHaveCount(0);
  await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');await inicio.fill('2084-03-01');await fin.fill('2084-03-31');
  await ancho(page,390);await decision(page,nuevo,'Descartar cambios','Continuar editando');await expect(inicio).toHaveValue('2084-03-01');
  await decision(page,nuevo,'Descartar cambios','Descartar cambios');await expect(form).toHaveCount(0);expect(writes).toEqual([]);
  await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');await inicio.fill('2084-03-01');await fin.fill('2084-03-31');
  await ancho(page,1280);const created=await guardar(page,form.getByRole('button',{name:'Guardar',exact:true}),path,'POST',fin);
  const persisted=await data<Registro>(await a.get(path+'/'+created.id),'relectura período');expect(persisted).toMatchObject({id:created.id,estado:1});
  expect(persisted.fechaInicio?.slice(0,10)).toBe('2084-03-01');expect(persisted.fechaFin?.slice(0,10)).toBe('2084-03-31');
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST']);
 }finally{await a.dispose();}
});
