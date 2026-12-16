import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

// New purchase-document editor recovery scenarios only. All fixture writes are against the disposable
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
async function read(ctx:APIRequestContext,path:string){return data<Row>(await ctx.get(path,{maxRedirects:0}),path);}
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
async function seedDependencies(a:APIRequestContext,b:APIRequestContext){
  const tag=label();
  const brand=await create(a,'/marcas',{nombre:tag+'MARCA1',orden:1});
  const other=await create(a,'/marcas',{nombre:tag+'MARCA2',orden:2});
  const model=await create(a,'/modelos',{nombre:tag+'MODELO1',catalogoPadreId:brand.id,orden:1});
  const otherModel=await create(a,'/modelos',{nombre:tag+'MODELO2',catalogoPadreId:other.id,orden:1});
  const color=await create(a,'/colores',{nombre:tag+'COLOR',codigoVisual:'#355C7D',orden:1});
  const size=await create(a,'/tallas',{nombre:tag+'TALLA',orden:1});
  const foreignBrand=await create(b,'/marcas',{nombre:tag+'AJENAMARCA',orden:1});
  const foreignModel=await create(b,'/modelos',{nombre:tag+'AJENOMODELO',catalogoPadreId:foreignBrand.id,orden:1});
  const foreignColor=await create(b,'/colores',{nombre:tag+'AJENOCOLOR',codigoVisual:'#446688',orden:1});
  const foreignSize=await create(b,'/tallas',{nombre:tag+'AJENOTALLA',orden:1});
  return {tag,brand,other,model,otherModel,color,size,foreignBrand,foreignModel,foreignColor,foreignSize};
}

import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const groups = [
  [320,360,375,390],
  [412,414,430,480],
  [768,1024,1280,1440],
  [1920,2048,2400,2560]
] as const;

type VariantRead = { id:number; productoId:number; sku:string; etiqueta?:string; colorNombre?:string; tallaNombre?:string; activo:boolean; marcaId:number; modeloId:number; colorId:number; tallaId:number };
async function fixtureProduct(a:APIRequestContext,s:Awaited<ReturnType<typeof seedDependencies>>,suffix:string,warehouse:number) {
  const name=s.tag+suffix, sku=(name+'SKU').toUpperCase();
  const body:Record<string,string>={Nombre:name,TipoInventario:'1',Descripcion:'QA selectores de compras',
    AlmacenInicialId:String(warehouse),Cantidad:'3',Costo:'100',Precio:'180',UmbralStockBajo:'1'};
  for(const [key,value] of Object.entries({MarcaId:s.brand.id,ModeloId:s.model.id,ColorId:s.color.id,TallaId:s.size.id,
      Sku:sku,Cantidad:3,Costo:100,Precio:180,UmbralStockBajo:1,Activo:true})){
    body['Variantes[0].'+key]=String(value);
  }
  const product=await data<Row>(await a.post('/productos',{multipart:body,maxRedirects:0}),'product fixture');
  const rows=await data<VariantRead[]>(await a.get('/productos/'+product.id+'/variantes',{maxRedirects:0}),'variant fixture');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({productoId:product.id,sku,activo:true,marcaId:s.brand.id,modeloId:s.model.id,colorId:s.color.id,tallaId:s.size.id});
  return {product,name,variant:rows[0],option:rows[0].etiqueta||sku};
}

type Purchase={id:number;estado:string;proveedorId:number;detalles:Array<{productoId:number;productoVarianteId:number;cantidad:number;costoUnitario:number}>;notas?:string};

test('qa50 alta y edicion de compras guardan y se releen en MySQL con aislamiento A B', async ({page})=>{
  test.setTimeout(150000);
  await actors(async(a,b)=>{
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const entry=manifest['/almacenes/1/editar'];
    const warehouse=entry&&'url' in entry?Number(/^\/almacenes\/(\d+)\/editar$/.exec(entry.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const d=await seedDependencies(a,b), item=await fixtureProduct(a,d,'COMPRA',warehouse);
    const provider=await create(a,'/proveedores',{nombre:d.tag+'PROVEEDOR',correo:'proveedor@example.invalid'});
    const methods=await data<Array<{codigo:string;activo:boolean}>>(await a.get('/metodos-pago/activos',{maxRedirects:0}),'active payment methods');
    expect(methods.some(m=>m.activo&&m.codigo.trim())).toBe(true);
    await uiLogin(page,768);
    // No intercepted API data. Reject external effects on the browser context.
    await page.context().route('**/*',route=>{
      const u=new URL(route.request().url());
      if(local(u)||(u.origin===frontendOrigin&&!u.username&&!u.password))return route.continue();
      return route.abort();
    });
    const host=page.locator('app-compra-form');
    const form=host.locator('#compra-borrador-institucional');
    const save=host.getByRole('button',{name:'Guardar borrador',exact:true});
    const amount=form.locator('input[formcontrolname="cantidad"]');
    const notes=form.locator('textarea[formcontrolname="notas"]');
    async function saveAs(method:'POST'|'PUT',target:string){
      await expect(save).toBeEnabled();
      await save.click();
      const confirm=page.getByRole('dialog').getByRole('button',{name:'Guardar',exact:true});
      const [r]=await Promise.all([page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname===target&&r.request().method()===method;}),confirm.click()]);
      return browserData<Purchase>(r,'browser persisted '+method);
    }
    const line={productoId:item.product.id,productoVarianteId:item.variant.id,costoUnitario:100};
    await page.goto('/compras/nueva');
    await expect(host.getByRole('heading',{name:'Nueva compra',exact:true})).toBeVisible();
    const fields=form.locator('input[placeholder="Escribe al menos 2 caracteres..."]');
    await expect(fields).toHaveCount(2);
    await fields.nth(0).fill(provider.nombre);
    await page.getByRole('option').filter({hasText:provider.nombre}).click();
    await fields.nth(1).fill(item.variant.sku);
    await page.getByRole('option').filter({hasText:item.name}).click();
    await expect(amount).toHaveValue('1');
    await amount.fill('2');await notes.fill(d.tag+' alta');
    const created=await saveAs('POST','/compras');
    expect(Number.isSafeInteger(created.id)&&created.id>0).toBe(true);
    await page.waitForURL(u=>u.origin===frontendOrigin&&u.pathname==='/compras/'+created.id);
    const path='/compras/'+created.id;
    const reread=async()=>data<Purchase>(await a.get(path,{maxRedirects:0}),'separate durable read');
    const denied=async()=>expect([403,404]).toContain((await b.get(path,{maxRedirects:0})).status());
    expect(await reread()).toMatchObject({id:created.id,estado:'Borrador',proveedorId:provider.id,notas:d.tag+' alta',detalles:[{...line,cantidad:2}]});
    await denied();
    await page.goto(path+'/editar');
    await expect(host.getByRole('heading',{name:'Editar compra (Borrador)',exact:true})).toBeVisible();
    await expect(amount).toHaveValue('2');await expect(notes).toHaveValue(d.tag+' alta');
    await amount.fill('3');await notes.fill(d.tag+' edicion');
    const updated=await saveAs('PUT',path);expect(updated.id).toBe(created.id);
    await page.waitForURL(u=>u.origin===frontendOrigin&&u.pathname===path);
    expect(await reread()).toMatchObject({id:created.id,estado:'Borrador',proveedorId:provider.id,notas:d.tag+' edicion',detalles:[{...line,cantidad:3}]});
    await denied();
    await page.goto(path+'/editar');
    await expect(amount).toHaveValue('3');await expect(notes).toHaveValue(d.tag+' edicion');
  });
});
