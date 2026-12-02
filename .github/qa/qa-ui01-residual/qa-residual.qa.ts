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
const catalogs=[
  {path:'/colores',singular:'color',color:true},
  {path:'/tallas',singular:'talla'},
  {path:'/marcas',singular:'marca'},
  {path:'/modelos',singular:'modelo',model:true}
] as const;
type CatalogCase=typeof catalogs[number];
async function catalogFixture(a:APIRequestContext,c:CatalogCase,tag:string){
  const parent='model' in c?await create(a,'/marcas',{nombre:tag+'PADRE',orden:1}):null;
  return create(a,c.path,{nombre:tag,orden:1,descripcion:'QA residual',
    ...('color' in c?{codigoVisual:'#355C7D'}:{}),...(parent?{catalogoPadreId:parent.id}:{})});
}
async function catalogDialogs(page:Page,c:CatalogCase,width:number){
  await actors(async(a,b)=>{
    const own=await catalogFixture(a,c,label()),foreign=await catalogFixture(b,c,label());
    const ownPath=c.path+'/'+own.id;
    const writes=trackWrites(page,[c.path]);
    await uiLogin(page,width);
    await page.goto(c.path);
    const host=page.locator('app-catalogo-producto-list');
    const table=host.getByRole('table');
    await expect(table).toBeVisible();
    const filtered=responseFor(page,c.path,{buscar:own.nombre});
    await host.getByPlaceholder('Buscar en '+c.path.slice(1),{exact:true}).fill(own.nombre);
    expect((await browserData<Row[]>(await filtered,'filtered catalog')).map(x=>x.id)).toEqual([own.id]);
    const row=table.getByRole('row').filter({has:page.getByText(own.nombre,{exact:true})});
    await expect(row).toBeVisible();
    await expect(table.getByText(foreign.nombre,{exact:true})).toHaveCount(0);
    expect([403,404]).toContain((await b.get(ownPath,{maxRedirects:0})).status());
    const edit=row.getByRole('button',{name:'Editar '+own.nombre,exact:true});
    await edit.focus();
    await edit.press('Enter');
    const editor=page.getByRole('dialog',{name:'Editar registro',exact:true});
    await modalKeyboard(page,editor);
    const name=editor.locator('input[formcontrolname="nombre"]');
    await expect(name).toHaveValue(own.nombre);
    await name.fill(own.nombre+'CAMBIO');
    await name.blur();
    const save=editor.getByRole('button',{name:'Guardar',exact:true});
    await expect(save).toBeEnabled();
    await save.focus();
    await save.press('Enter');
    const confirm=page.locator('.solqaryn-modal--s mat-dialog-container').filter({has:page.getByRole('heading',{name:'Confirmar actualización',exact:true})});
    await modalKeyboard(page,confirm);
    await expect(confirm.locator('.app-alert__detail')).toHaveText('Nombre: '+own.nombre+'CAMBIO');
    await confirm.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(confirm).toHaveCount(0);
    await expect(editor).toBeVisible();
    await expect(name).toHaveValue(own.nombre+'CAMBIO');
    await expect(save).toBeEnabled();
    await editor.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(editor).toHaveCount(0);
    await expect(edit).toBeFocused();
    // State and destructive confirmation are separate consumers of the alert.
    const toggle=row.getByRole('switch',{name:'Desactivar '+own.nombre,exact:true});
    await toggle.focus();
    await toggle.press('Space');
    const state=page.locator('.solqaryn-modal--s mat-dialog-container').filter({has:page.getByRole('heading',{name:'Desactivar registro',exact:true})});
    await modalKeyboard(page,state);
    await state.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(state).toHaveCount(0);
    await expect(toggle).toBeEnabled();
    const remove=row.getByRole('button',{name:'Eliminar '+own.nombre,exact:true});
    await remove.focus();
    await remove.press('Enter');
    const deletion=page.locator('.solqaryn-modal--s mat-dialog-container').filter({has:page.getByRole('heading',{name:'Eliminar '+c.singular,exact:true})});
    await modalKeyboard(page,deletion);
    await deletion.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(deletion).toHaveCount(0);
    await expect(remove).toBeEnabled();
    expect(writes).toEqual([]);
    expect(await read(a,ownPath)).toMatchObject({id:own.id,nombre:own.nombre,activo:true});
    expect(await read(b,c.path+'/'+foreign.id)).toMatchObject({id:foreign.id,nombre:foreign.nombre,activo:true});
  });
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
function filterSelect(page:Page,label:string){
  return page.locator('.product-toolbar mat-form-field').filter({has:page.locator('mat-label').filter({hasText:new RegExp('^'+label+'$')})}).locator('mat-select');
}
async function productFilters(page:Page,width:number){
  await actors(async(a,b)=>{
    const s=await seedDependencies(a,b);
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const sku=s.tag+'SKU', name=s.tag+'PRODUCTO';
    const product=await data<Row>(await a.post('/productos',{multipart:{
      Nombre:name,Descripcion:'QA residual de selectores',AlmacenInicialId:String(warehouse),Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1',
      'Variantes[0].MarcaId':String(s.brand.id),'Variantes[0].ModeloId':String(s.model.id),
      'Variantes[0].ColorId':String(s.color.id),'Variantes[0].TallaId':String(s.size.id),
      'Variantes[0].Sku':sku,'Variantes[0].Cantidad':'12','Variantes[0].Costo':'100',
      'Variantes[0].Precio':'180','Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'
    }}),'persisted product');
    expect(product.id).toBeGreaterThan(0);
    const writes=trackWrites(page,['/productos','/marcas','/modelos','/colores','/tallas']);
    await uiLogin(page,width);
    await page.goto('/productos');
    await expect(page.getByRole('region',{name:'Tabla de productos',exact:true})).toBeVisible();
    const brand=filterSelect(page,'Marca'),model=filterSelect(page,'Modelo'),color=filterSelect(page,'Color'),size=filterSelect(page,'Talla o tamaño');
    await expect(brand).not.toHaveAttribute('aria-disabled','true');
    await expect(model).toHaveAttribute('aria-disabled','true');
    await inspectOptions(page,brand,[s.brand.nombre,s.other.nombre],[s.foreignBrand.nombre]);
    // Fail only one real dependency request. Recovery must read the real API.
    const target=(u:URL)=>local(u)&&u.pathname==='/modelos'&&u.searchParams.get('marcaId')===String(s.brand.id);
    let failures=0;
    await page.route(target,async route=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      failures++;
      await route.fulfill({status:503,contentType:'application/json',
        headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
        body:JSON.stringify({success:false,data:null,message:'QA dependency unavailable',errors:[]})});
    });
    await choose(page,brand,s.brand.nombre);
    await expect(page.getByText('No fue posible cargar los modelos',{exact:true})).toBeVisible();
    await expect(model).toHaveAttribute('aria-disabled','true');
    expect(failures).toBe(1);
    await page.unroute(target);
    const recovered=responseFor(page,'/modelos',{marcaId:String(s.brand.id)});
    await page.getByRole('button',{name:'Reintentar modelos',exact:true}).click();
    expect((await browserData<Row[]>(await recovered,'models recovery')).map(x=>x.id)).toEqual([s.model.id]);
    await expect(page.getByText('No fue posible cargar los modelos',{exact:true})).toHaveCount(0);
    const selected=responseFor(page,'/productos',{marcaId:String(s.brand.id),modeloId:String(s.model.id)});
    await choose(page,model,s.model.nombre,[s.otherModel.nombre,s.foreignModel.nombre]);
    const matched=await browserData<PageData>(await selected,'brand and model');
    expect(matched.totalCount).toBe(1);
    expect(matched.items.map(x=>x.id)).toEqual([product.id]);
    const withColor=responseFor(page,'/productos',{marcaId:String(s.brand.id),modeloId:String(s.model.id),colorId:String(s.color.id)});
    await choose(page,color,s.color.nombre,[s.foreignColor.nombre]);
    expect((await browserData<PageData>(await withColor,'color')).items.map(x=>x.id)).toEqual([product.id]);
    const withSize=responseFor(page,'/productos',{marcaId:String(s.brand.id),modeloId:String(s.model.id),colorId:String(s.color.id),tallaId:String(s.size.id)});
    await choose(page,size,s.size.nombre,[s.foreignSize.nombre]);
    const result=await browserData<PageData>(await withSize,'all four selectors');
    expect(result.totalCount).toBe(1);
    expect(result.items.map(x=>x.id)).toEqual([product.id]);
    await expect(page.getByRole('region',{name:'Tabla de productos',exact:true}).getByText(name,{exact:true})).toBeVisible();
    const changed=responseFor(page,'/modelos',{marcaId:String(s.other.id)});
    const empty=responseFor(page,'/productos',{marcaId:String(s.other.id),modeloId:null,colorId:String(s.color.id),tallaId:String(s.size.id)});
    await choose(page,brand,s.other.nombre);
    expect((await browserData<Row[]>(await changed,'alternate brand')).map(x=>x.id)).toEqual([s.otherModel.id]);
    expect((await browserData<PageData>(await empty,'stale model cleared')).totalCount).toBe(0);
    await expect(model).not.toContainText(s.model.nombre);
    await inspectOptions(page,model,[s.otherModel.nombre],[s.model.nombre,s.foreignModel.nombre]);
    await expect(page.getByText('No se encontraron productos con los filtros seleccionados.',{exact:true})).toBeVisible();
    const reset=responseFor(page,'/productos',{marcaId:null,modeloId:null,colorId:null,tallaId:null});
    await page.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
    await browserData<PageData>(await reset,'filter reset');
    await expect(model).toHaveAttribute('aria-disabled','true');
    expect(writes).toEqual([]);
    const direct=await data<PageData>(await a.get('/productos',{params:{page:'1',pageSize:'10',marcaId:String(s.brand.id),modeloId:String(s.model.id),colorId:String(s.color.id),tallaId:String(s.size.id)}}),'own persistence');
    expect(direct.items.map(x=>x.id)).toEqual([product.id]);
    const alien=await data<PageData>(await b.get('/productos',{params:{page:'1',pageSize:'10',search:name}}),'foreign product isolation');
    expect(alien.totalCount).toBe(0);
  });
}
async function productForm(page:Page,width:number){
  await actors(async(a,b)=>{
    const s=await seedDependencies(a,b);
    const inactiveColor=await create(a,'/colores',{nombre:s.tag+'INACTIVOCOLOR',codigoVisual:'#446688',orden:1});
    const inactiveSize=await create(a,'/tallas',{nombre:s.tag+'INACTIVOTALLA',orden:1});
    const inactiveModel=await create(a,'/modelos',{nombre:s.tag+'INACTIVOMODELO',catalogoPadreId:s.brand.id,orden:2});
    const inactiveBrand=await create(a,'/marcas',{nombre:s.tag+'INACTIVOMARCA',orden:2});
    for(const [path,item] of [['/colores',inactiveColor],['/tallas',inactiveSize],['/modelos',inactiveModel],['/marcas',inactiveBrand]] as const){
      const disabled=await data<Row>(await a.patch(path+'/'+item.id+'/desactivar',{data:{},maxRedirects:0}),'inactive fixture');
      expect(disabled.activo).toBe(false);
    }
    const writes=trackWrites(page,['/productos','/marcas','/modelos','/colores','/tallas']);
    await uiLogin(page,width);
    await page.goto('/productos');
    const open=page.getByRole('button',{name:'Nuevo producto',exact:true});
    await open.focus();
    await open.press('Enter');
    const dialog=page.getByRole('dialog',{name:'Nuevo producto',exact:true});
    const form=dialog.locator('#producto-form-institucional');
    const variant=form.locator('.variant-card').first();
    await expect(variant).toBeVisible();
    await modalKeyboard(page,dialog);
    const header=(control:string)=>form.locator('mat-select[formcontrolname="'+control+'"]').first();
    const cell=(control:string)=>variant.locator('mat-select[formcontrolname="'+control+'"]');
    await expect(header('modeloId')).toHaveAttribute('aria-disabled','true');
    await expect(cell('modeloId')).toHaveAttribute('aria-disabled','true');
    await choose(page,header('marcaId'),s.brand.nombre,[s.foreignBrand.nombre,inactiveBrand.nombre]);
    await choose(page,header('modeloId'),s.model.nombre,[s.otherModel.nombre,s.foreignModel.nombre,inactiveModel.nombre]);
    await expect(cell('marcaId')).toContainText(s.brand.nombre);
    await expect(cell('modeloId')).toContainText(s.model.nombre);
    // Header defaults affect new rows; changing them cannot silently rewrite
    // a physical combination already configured on an existing row.
    await choose(page,header('marcaId'),s.other.nombre);
    await expect(header('modeloId')).not.toContainText(s.model.nombre);
    await expect(cell('marcaId')).toContainText(s.brand.nombre);
    await expect(cell('modeloId')).toContainText(s.model.nombre);
    await choose(page,cell('marcaId'),s.other.nombre,[s.foreignBrand.nombre,inactiveBrand.nombre]);
    await expect(cell('modeloId')).not.toContainText(s.model.nombre);
    await choose(page,cell('modeloId'),s.otherModel.nombre,[s.model.nombre,s.foreignModel.nombre,inactiveModel.nombre]);
    await choose(page,cell('colorId'),s.color.nombre,[s.foreignColor.nombre,inactiveColor.nombre]);
    await choose(page,cell('tallaId'),s.size.nombre,[s.foreignSize.nombre,inactiveSize.nombre]);
    await expect(cell('modeloId')).toContainText(s.otherModel.nombre);
    await expect(cell('colorId')).toContainText(s.color.nombre);
    await expect(cell('tallaId')).toContainText(s.size.nombre);
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
    expect(writes).toEqual([]);
    expect(await read(a,'/colores/'+inactiveColor.id)).toMatchObject({activo:false});
    expect(await read(b,'/marcas/'+s.foreignBrand.id)).toMatchObject({nombre:s.foreignBrand.nombre,activo:true});
  });
}
for(const width of [320,412,768,1920]){
  for(const c of catalogs)test('residual '+width+' '+c.path+' teclado, confirmaciones y cancelación',async({page})=>{
    test.setTimeout(180000);
    await catalogDialogs(page,c,width);
  });
  test('residual '+width+' /productos filtros dependientes, recuperación y datos reales',async({page})=>{
    test.setTimeout(180000);
    await productFilters(page,width);
  });
  test('residual '+width+' /productos formulario modal y selectores activos por empresa',async({page})=>{
    test.setTimeout(180000);
    await productForm(page,width);
  });
}
