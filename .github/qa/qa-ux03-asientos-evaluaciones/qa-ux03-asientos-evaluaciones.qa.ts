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
test('UX03C5D asiento contable creación explícita y descarte',async({page})=>{
 test.setTimeout(180000);const a=await actor(1,'e2e_admin');
 try{
  const tag='QA-C5D-'+process.env.GITHUB_RUN_ID;
  const crearCuenta=async(suffix:string)=>data<Registro>(await a.post('/cuentas-contables',{data:{codigo:tag+suffix,nombre:tag+suffix,tipo:1,cuentaPadreId:null,aceptaMovimientos:true,activa:true}}),'cuenta sintética');
  const debe=await crearCuenta('-D'),haber=await crearCuenta('-H');
  await data(await a.post('/api/periodos-contables',{data:{fechaInicio:'2085-04-01T00:00:00Z',fechaFin:'2085-04-30T23:59:59.999999Z'}}),'período sintético');
  await start(page);await page.goto('/asientos-contables');
  const host=page.locator('app-asientos-contables'),nuevo=host.getByRole('button',{name:'Nuevo Asiento',exact:true}),form=host.locator('form').filter({has:page.locator('input[formcontrolname="concepto"]')});
  const concepto=form.locator('input[formcontrolname="concepto"]'),path='/asientos-contables',writes=contador(page,path);
  await ancho(page,320);await decision(page,nuevo,'Abrir formulario de alta','Volver');await expect(form).toHaveCount(0);
  await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');
  await expect(form).toHaveCount(1);await expect(concepto).toBeVisible();await concepto.fill(tag);await form.locator('input[formcontrolname="fecha"]').fill('2085-04-12');
  await form.locator('input[formcontrolname="numero"]').fill(tag);
  const seleccion=form.locator('mat-select[formcontrolname="cuentaContableId"]');
  await seleccion.nth(0).click();await page.getByRole('option',{name:debe.codigo+' - '+debe.nombre,exact:true}).click();
  await seleccion.nth(1).click();await page.getByRole('option',{name:haber.codigo+' - '+haber.nombre,exact:true}).click();
  await form.locator('input[formcontrolname="debe"]').nth(0).fill('10');
  await form.locator('input[formcontrolname="haber"]').nth(1).fill('10');
  await ancho(page,390);await decision(page,form.getByRole('button',{name:'Cancelar',exact:true}),'Descartar cambios','Continuar editando');await expect(concepto).toHaveValue(tag);
  const save=form.getByRole('button',{name:'Guardar Asiento',exact:true});
  await decision(page,save,'Confirmar creación','Cancelar');expect(writes).toEqual([]);
  await ancho(page,1280);await save.click();const pending=response(page,path,'POST');await alerta(page).getByRole('button',{name:'Crear',exact:true}).click();
  const saved=await data<{id:number;concepto:string;totalDebe:number;totalHaber:number}>(await pending,'asiento registrado');
  expect(saved).toMatchObject({concepto:tag,totalDebe:10,totalHaber:10});expect(writes).toEqual(['POST']);
  const real=await data<{id:number;concepto:string;totalDebe:number;totalHaber:number;detalles:{cuentaContableId:number;debe:number;haber:number}[]}>(await a.get(path+'/'+saved.id),'asiento persistido');
  expect(real).toMatchObject({id:saved.id,concepto:tag,totalDebe:10,totalHaber:10});
  expect(real.detalles).toEqual(expect.arrayContaining([expect.objectContaining({cuentaContableId:debe.id,debe:10,haber:0}),expect.objectContaining({cuentaContableId:haber.id,debe:0,haber:10})]));
  expect(real.detalles).toHaveLength(2);
  await expect(form).toHaveCount(0);await decision(page,nuevo,'Abrir formulario de alta','Abrir formulario');
  await concepto.fill('No registrar');await decision(page,form.getByRole('button',{name:'Cancelar',exact:true}),'Descartar cambios','Descartar cambios');
  await expect(form).toHaveCount(0);expect(writes).toEqual(['POST']);
 }finally{await a.dispose();}
});
test('UX03C5D evaluación desde recepción relectura y rechazo',async({page})=>{
 test.setTimeout(150000);const a=await actor(1,'e2e_admin');
 try{
  const recibida=fixture('/recepciones-compra/1'),base='/evaluaciones-proveedor',path=base+'/recepciones/'+recibida+'/generar';
  await start(page);await page.goto('/evaluaciones-proveedor');
  const host=page.locator('app-evaluaciones-proveedor'),campo=host.getByLabel('Recepción de compra para generar evaluación',{exact:true});
  const generar=host.getByRole('button',{name:'Generar',exact:true}),writes=contador(page,path);
  await campo.fill(String(recibida));for(const width of [320,390,1280]){
   await ancho(page,width);await decision(page,generar,'Confirmar generación','Cancelar');await expect(campo).toHaveValue(String(recibida));expect(writes).toEqual([]);
  }
  await generar.click();const pending=response(page,path,'POST');await alerta(page).getByRole('button',{name:'Generar',exact:true}).click();
  const saved=await data<{id:number;recepcionCompraId:number}>(await pending,'evaluación generada');expect(saved.recepcionCompraId).toBe(recibida);
  expect(await data(await a.get(base+'/'+saved.id),'relectura')).toMatchObject({id:saved.id,recepcionCompraId:recibida});expect(writes).toEqual(['POST']);
  await expect(campo).toHaveValue('');await campo.fill(String(recibida));await expect(generar).toBeEnabled();
  await generar.click();const repeat=response(page,path,'POST');await alerta(page).getByRole('button',{name:'Generar',exact:true}).click();
  expect(await data(await repeat,'reejecución')).toMatchObject({id:saved.id,recepcionCompraId:recibida});
  expect(writes).toEqual(['POST','POST']);
  const pageResult=await data<{items:{id:number}[];totalCount:number}>(await a.get(base,{params:{recepcionCompraId:recibida,page:1,pageSize:20}}),'conteo independiente');
  expect(pageResult.totalCount).toBe(1);expect(pageResult.items.map(x=>x.id)).toEqual([saved.id]);
 }finally{await a.dispose();}
});
