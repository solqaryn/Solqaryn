import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

// New residual scenarios only. All fixture writes are against the disposable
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
async function choose(page:Page,select:Locator,name:string,absent:string[]=[]){
  await expect(select).toBeVisible();
  await expect(select).not.toHaveAttribute('aria-disabled','true');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  for(const text of absent)await expect(page.getByRole('option',{name:text,exact:true})).toHaveCount(0);
  await page.getByRole('option',{name,exact:true}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
}
async function inspectOptions(page:Page,select:Locator,present:string[],absent:string[]){
  await expect(select).not.toHaveAttribute('aria-disabled','true');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  for(const name of present)await expect(page.getByRole('option',{name,exact:true})).toBeVisible();
  for(const name of absent)await expect(page.getByRole('option',{name,exact:true})).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(select).toHaveAttribute('aria-expanded','false');
}
function trackWrites(page:Page,paths:string[]){
  const found:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(local(u)&&paths.some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))&&['POST','PUT','PATCH','DELETE'].includes(r.method()))found.push(r.method()+' '+u.pathname);});
  return found;
}
async function modalKeyboard(page:Page,dialog:Locator){
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/\S/);
  const inside=()=>dialog.evaluate(el=>el.contains(document.activeElement));
  await expect.poll(inside).toBe(true);
  // Repeated tab cycles, including reverse traversal, must remain in the
  // currently active dialog; this is more than a presence check.
  for(const key of ['Tab','Tab','Tab','Tab','Tab','Tab','Tab','Tab','Shift+Tab','Shift+Tab','Shift+Tab']){
    await page.keyboard.press(key);
    await expect.poll(inside).toBe(true);
  }
  await page.keyboard.press('Escape');
  // Institutional policy deliberately requires an explicit cancellation.
  await expect(dialog).toBeVisible();
  const geometry=await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:window.innerWidth,h:window.innerHeight};});
  expect(geometry.left).toBeGreaterThanOrEqual(-1);
  expect(geometry.right).toBeLessThanOrEqual(geometry.w+1);
  expect(geometry.top).toBeGreaterThanOrEqual(-1);
  expect(geometry.bottom).toBeLessThanOrEqual(geometry.h+1);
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

type Variant={id:number;marcaId:number|null;modeloId:number|null;colorId:number|null;tallaId:number|null;sku:string;cantidad:number;precio:number};
type Product=Row & {variantes:Variant[]};
async function multi(page:Page,select:Locator,names:string[],absent:string[]=[]){
  await expect(select).toHaveAttribute('aria-disabled','false');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  for(const name of absent)await expect(page.getByRole('option',{name,exact:true})).toHaveCount(0);
  for(const name of names)await page.getByRole('option',{name,exact:true}).click();
  await page.keyboard.press('Escape');
  await expect(select).toHaveAttribute('aria-expanded','false');
}
function mutation(page:Page,path:string,method='POST'){
  return page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname===path&&r.request().method()===method;},{timeout:30000});
}
async function confirmSave(page:Page,title:string){
  const dialog=page.locator('.solqaryn-modal--s mat-dialog-container').filter({has:page.getByRole('heading',{name:title,exact:true})});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Guardar',exact:true}).click();
}
async function generatorCase(page:Page,width:number){
  await actors(async(a,b)=>{
    const s=await seedDependencies(a,b);
    const secondColor=await create(a,'/colores',{nombre:s.tag+'COLOR2',codigoVisual:'#446688',orden:2});
    const inactiveModel=await create(a,'/modelos',{nombre:s.tag+'INACTIVO',catalogoPadreId:s.brand.id,orden:3});
    expect((await data<Row>(await a.patch('/modelos/'+inactiveModel.id+'/desactivar',{data:{},maxRedirects:0}),'inactive model')).activo).toBe(false);
    const writes=trackWrites(page,['/productos','/colores','/tallas','/marcas','/modelos']);
    await uiLogin(page,width);
    await page.goto('/productos');
    await page.getByRole('button',{name:'Nuevo producto',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Nuevo producto',exact:true});
    const form=dialog.locator('#producto-form-institucional');
    const generator=form.locator('app-producto-combination-generator');
    const control=(name:string)=>generator.locator('mat-select[formcontrolname="'+name+'"]');
    const rows=form.locator('.variant-card');
    const preview=generator.locator('.preview-row');
    const generate=generator.getByRole('button',{name:'Generar vista previa',exact:true});
    await expect(rows).toHaveCount(1);
    await expect(control('modeloIds')).toHaveAttribute('aria-disabled','true');
    await choose(page,control('marcaId'),s.brand.nombre,[s.foreignBrand.nombre]);
    await multi(page,control('modeloIds'),[s.model.nombre],[s.otherModel.nombre,s.foreignModel.nombre,inactiveModel.nombre]);
    await multi(page,control('colorIds'),[s.color.nombre,secondColor.nombre],[s.foreignColor.nombre]);
    await multi(page,control('tallaIds'),[s.size.nombre],[s.foreignSize.nombre]);
    await generator.locator('input[formcontrolname="precio"]').fill('20');
    await generator.locator('input[formcontrolname="costo"]').fill('10');
    await generate.click();
    await expect(preview).toHaveCount(2);
    await expect(rows).toHaveCount(1);
    expect(writes).toEqual([]);
    await choose(page,control('marcaId'),s.other.nombre);
    await expect(preview).toHaveCount(0);
    await expect(control('modeloIds')).not.toContainText(s.model.nombre);
    await inspectOptions(page,control('modeloIds'),[s.otherModel.nombre],[s.model.nombre,s.foreignModel.nombre]);
    await choose(page,control('marcaId'),'No aplica');
    await expect(control('modeloIds')).toHaveAttribute('aria-disabled','true');
    await choose(page,control('marcaId'),s.brand.nombre);
    await multi(page,control('modeloIds'),[s.model.nombre],[s.otherModel.nombre,inactiveModel.nombre]);
    await generate.click();
    await expect(preview).toHaveCount(2);
    await generator.getByRole('button',{name:'Confirmar y agregar',exact:true}).click();
    await expect(preview).toHaveCount(0);
    await expect(rows).toHaveCount(2);
    for(let i=0;i<2;i++){
      await expect(rows.nth(i).locator('mat-select[formcontrolname="marcaId"]')).toContainText(s.brand.nombre);
      await expect(rows.nth(i).locator('mat-select[formcontrolname="modeloId"]')).toContainText(s.model.nombre);
      await expect(rows.nth(i).locator('mat-select[formcontrolname="tallaId"]')).toContainText(s.size.nombre);
    }
    const name=s.tag+'GENERADO';
    await form.locator('input[formcontrolname="nombre"]').fill(name);
    const save=dialog.getByRole('button',{name:'Guardar producto',exact:true});
    await expect(save).toBeEnabled();
    // With a valid parent form, preview must never trigger its submit.
    await generate.click();
    await expect(generator.getByText('Todas las combinaciones seleccionadas ya existen en el formulario.',{exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Confirmar creación',exact:true})).toHaveCount(0);
    expect(writes).toEqual([]);
    await save.click();
    const sent=mutation(page,'/productos');
    await confirmSave(page,'Confirmar creación');
    const product=await browserData<Product>(await sent,'generated product POST');
    await expect(dialog).toHaveCount(0);
    const persisted=await data<Product>(await a.get('/productos/'+product.id,{maxRedirects:0}),'generated product readback');
    expect(persisted.nombre).toBe(name);
    expect(persisted.variantes).toHaveLength(2);
    expect(persisted.variantes.map(x=>x.colorId).sort((a,b)=>Number(a)-Number(b))).toEqual([s.color.id,secondColor.id].sort((a,b)=>a-b));
    for(const item of persisted.variantes)expect(item).toMatchObject({marcaId:s.brand.id,modeloId:s.model.id,tallaId:s.size.id,cantidad:0,precio:20});
    expect([403,404]).toContain((await b.get('/productos/'+product.id,{maxRedirects:0})).status());
    expect(writes).toEqual(['POST /productos']);
  });
}
async function variantCase(page:Page,width:number){
  await actors(async(a,b)=>{
    const s=await seedDependencies(a,b);
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const name=s.tag+'VARIANTES', sku=s.tag+'SKU';
    const product=await data<Product>(await a.post('/productos',{multipart:{
      Nombre:name,Descripcion:'QA residual de variantes',AlmacenInicialId:String(warehouse),Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1',
      'Variantes[0].MarcaId':String(s.brand.id),'Variantes[0].ModeloId':String(s.model.id),'Variantes[0].ColorId':String(s.color.id),'Variantes[0].TallaId':String(s.size.id),
      'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'12','Variantes[0].Costo':'100','Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'
    }}),'variant fixture');
    const writes=trackWrites(page,['/productos','/colores','/tallas','/marcas','/modelos']);
    await uiLogin(page,width);
    await page.goto('/productos');
    const filtered=responseFor(page,'/productos',{search:name});
    await page.locator('.product-toolbar input').fill(name);
    expect((await browserData<PageData>(await filtered,'variant product search')).items.map(x=>x.id)).toEqual([product.id]);
    const open=page.getByRole('button',{name:'Administrar variantes de '+name,exact:true});
    await open.click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Variantes y existencias',exact:true});
    const editor=dialog.locator('#editor-variante');
    const control=(name:string)=>editor.locator('mat-select[formcontrolname="'+name+'"]');
    await expect(dialog.getByRole('region',{name:'Tabla de variantes',exact:true})).toBeVisible();
    await expect(control('modeloId')).toHaveAttribute('aria-disabled','true');
    await choose(page,control('marcaId'),s.brand.nombre,[s.foreignBrand.nombre]);
    await choose(page,control('modeloId'),s.model.nombre,[s.foreignModel.nombre,s.otherModel.nombre]);
    await choose(page,control('marcaId'),s.other.nombre);
    await expect(control('modeloId')).not.toContainText(s.model.nombre);
    await choose(page,control('modeloId'),s.otherModel.nombre,[s.model.nombre,s.foreignModel.nombre]);
    await choose(page,control('marcaId'),'No aplica');
    await expect(control('modeloId')).toHaveAttribute('aria-disabled','true');
    const row=dialog.getByRole('row').filter({has:page.getByText(sku.toUpperCase(),{exact:true})});
    await row.getByTitle('Editar metadatos',{exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
    await expect(editor.getByRole('heading',{name:'Editar variante',exact:true})).toBeVisible();
    await expect(control('marcaId')).toContainText(s.brand.nombre);
    await expect(control('modeloId')).toHaveAttribute('aria-disabled','false');
    await expect(control('modeloId')).toContainText(s.model.nombre);
    await expect(editor.locator('input[formcontrolname="cantidad"]')).toBeDisabled();
    await expect(editor.locator('input[formcontrolname="cantidad"]')).toHaveValue('12');
    await editor.getByRole('button',{name:'Cancelar',exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(control('modeloId')).toHaveAttribute('aria-disabled','true');
    await expect(editor.locator('input[formcontrolname="cantidad"]')).toBeEnabled();
    await expect(editor.locator('input[formcontrolname="cantidad"]')).toHaveValue('0');
    expect(writes).toEqual([]);
    await choose(page,control('marcaId'),s.other.nombre,[s.foreignBrand.nombre]);
    await choose(page,control('modeloId'),s.otherModel.nombre,[s.model.nombre,s.foreignModel.nombre]);
    await choose(page,control('colorId'),s.color.nombre,[s.foreignColor.nombre]);
    await choose(page,control('tallaId'),s.size.nombre,[s.foreignSize.nombre]);
    await editor.locator('input[formcontrolname="sku"]').fill(s.tag+'NUEVO');
    await editor.locator('input[formcontrolname="precio"]').fill('22');
    const path='/productos/'+product.id+'/variantes';
    await editor.getByRole('button',{name:'Guardar variante',exact:true}).click();
    const sent=mutation(page,path);
    await confirmSave(page,'Crear variante');
    const variant=await browserData<Variant>(await sent,'new variant POST');
    await expect(editor.locator('input[formcontrolname="sku"]')).toHaveValue('');
    await expect(control('modeloId')).toHaveAttribute('aria-disabled','true');
    const persisted=await data<Product>(await a.get('/productos/'+product.id,{maxRedirects:0}),'variant readback');
    expect(persisted.variantes).toHaveLength(2);
    expect(persisted.variantes.find(x=>x.id===variant.id)).toMatchObject({marcaId:s.other.id,modeloId:s.otherModel.id,colorId:s.color.id,tallaId:s.size.id,cantidad:0,precio:22});
    expect(persisted.variantes.find(x=>x.sku===sku.toUpperCase())).toMatchObject({marcaId:s.brand.id,modeloId:s.model.id,cantidad:12});
    expect([403,404]).toContain((await b.get('/productos/'+product.id,{maxRedirects:0})).status());
    expect(writes).toEqual(['POST '+path]);
    await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Cerrar edición',exact:true}).click();
    await expect(dialog).toHaveCount(0);
  });
}
for(const width of [320,412,768,1920]){
  test('consumers '+width+' generador de combinaciones persistidas',async({page})=>{test.setTimeout(180000);await generatorCase(page,width);});
  test('consumers '+width+' administrador de variantes persistidas',async({page})=>{test.setTimeout(180000);await variantCase(page,width);});
}
