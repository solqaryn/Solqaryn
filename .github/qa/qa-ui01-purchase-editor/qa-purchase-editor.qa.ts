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

async function atWidth(page:Page,width:number){
  const viewport=RESPONSIVE_VIEWPORTS.find(v=>v.width===width);
  if(!viewport)throw Error('Unknown official viewport');
  await page.setViewportSize({width:viewport.width,height:viewport.height});
}

async function dialogAtAllWidths(page:Page,dialog:Locator,widths:readonly number[]){
  for(const width of widths){
    await atWidth(page,width);
    await expect(dialog).toBeVisible();
    await expect.poll(()=>dialog.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;
    }),{message:'Dialog bounds at '+width}).toBe(true);
    await modalKeyboard(page,dialog);
  }
  await atWidth(page,widths[0]);
}

function alert(page:Page,title:string){
  return page.locator('.solqaryn-modal--s mat-dialog-container').filter({
    has:page.getByRole('heading',{name:title,exact:true})
  });
}

async function field(detail:Locator,key:string,value:string){
  const dt=detail.locator('dt').filter({hasText:new RegExp('^'+key+'$')});
  await expect(dt).toHaveCount(1);
  await expect(dt.locator('xpath=following-sibling::dd[1]')).toHaveText(value);
}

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
type Doc={id:number; proveedorId:number; estado:string|number; detalles:Record<string,unknown>[]; total?:number; notas?:string; observaciones?:string};
async function editorRecovery(page:Page,width:number){
  await actors(async(a,b)=>{
    const d=await seedDependencies(a,b);
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const first=await fixtureProduct(a,d,'EDITOR',warehouse);
    const provider=await create(a,'/proveedores',{nombre:d.tag+'PROVEEDOR',correo:'proveedor@example.invalid'});
    await uiLogin(page,width);
    await atWidth(page,width);
    for(const order of [false,true]){
      const path=order?'/ordenes-compra':'/solicitudes-compra';
      const url=order?path+'/nueva':path+'?modo=nueva';
      const host=page.locator(order?'app-orden-compra-form':'app-solicitudes-compra-shell');
      const line=host.locator(order?'.line-card':'.linea-card').first();
      const retry=host.getByRole('button',{name:order?'Reintentar carga del editor':'Reintentar catálogos',exact:true});
      const save=host.getByRole('button',{name:order?'Crear orden':'Guardar borrador',exact:true});
      const product=line.locator('mat-select').nth(0),variant=line.locator('mat-select').nth(1);
      const quantity=line.locator(order?'input[formcontrolname="cantidadOrdenada"]':'input[name="cantidad-0"]');
      const cost=line.locator(order?'input[formcontrolname="precioUnitario"]':'input[name="costo-0"]');
      const optionLabel=order?(first.variant.etiqueta||first.variant.sku):
        (first.variant.etiqueta?.trim()||[first.variant.sku,first.variant.colorNombre,first.variant.tallaNombre].filter(Boolean).join(' · '));
      const listReal=async()=>data<{items:Doc[];totalCount:number}>(await a.get(path,{params:{page:'1',pageSize:'100',proveedorId:String(provider.id)},maxRedirects:0}),'documents by supplier');
      expect((await listReal()).totalCount).toBe(0);
      let loads=0;
      const productQuery=(u:URL)=>local(u)&&u.pathname==='/productos'&&u.searchParams.get('pageSize')==='100';
      await page.route(productQuery,async route=>{
        if(route.request().method()!=='GET')return route.continue();
        loads++;
        if(loads===1)return route.fulfill({status:503,json:{success:false,message:'QA fallo de transporte',errors:[],data:null}});
        if(loads===2)return route.fulfill({status:200,json:{success:false,message:'QA catálogo rechazado',errors:[],data:{items:[first.product]}}});
        await route.continue();
      });
      await page.goto(url);
      await expect(retry).toBeVisible();
      if(order)await expect(save).toHaveCount(0);else await expect(save).toBeDisabled();
      const second=page.waitForResponse(res=>productQuery(new URL(res.url()))&&res.request().method()==='GET'&&res.status()===200);
      await retry.click();await second;
      await expect.poll(()=>loads).toBe(2);
      await expect(retry).toBeVisible();
      if(order)await expect(save).toHaveCount(0);else {
        await expect(save).toBeDisabled();
        await expect(product).toHaveAttribute('aria-disabled','true');
      }
      const recovered=page.waitForResponse(res=>productQuery(new URL(res.url()))&&res.request().method()==='GET'&&res.status()===200);
      await retry.click();
      expect((await browserData<PageData>(await recovered,'recovered product catalog')).items.map(x=>x.id)).toContain(first.product.id);
      await expect.poll(()=>loads).toBe(3);
      await expect(retry).toHaveCount(0);
      await expect(product).toBeVisible();
      await page.unroute(productQuery);
      await choose(page,host.locator('form mat-select').first(),provider.nombre);
      const variants=responseFor(page,'/productos/'+first.product.id+'/variantes',{incluirInactivas:'false'});
      await product.locator('.mat-mdc-select-arrow-wrapper').click();
      const option=page.getByRole('option').filter({hasText:first.name});
      await expect(option).toHaveCount(1);await option.click();
      expect((await browserData<VariantRead[]>(await variants,'catalog recovery variants')).map(v=>v.id)).toEqual([first.variant.id]);
      await choose(page,variant,optionLabel);
      await quantity.fill('2');await cost.fill('100');
      if(order)await expect(host.locator('aside.totals .grand strong')).toHaveText('200.00');
      const postKeys:string[]=[];
      let releaseRejected:()=>void=()=>{};
      const rejectedGate=new Promise<void>(resolve=>{releaseRejected=resolve;});
      const documentPath=(u:URL)=>local(u)&&u.pathname===path;
      await page.route(documentPath,async route=>{
        if(route.request().method()!=='POST')return route.continue();
        postKeys.push(route.request().headers()['idempotency-key']||'');
        if(postKeys.length===1){
          if(order)await rejectedGate;
          return route.fulfill({status:200,json:{success:false,message:'QA guardado rechazado',errors:[],data:null}});
        }
        await route.continue();
      });
      await save.click();
      const alerta=page.locator('app-alert-dialog');
      await expect(alerta.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
      expect(postKeys).toHaveLength(0);await expect(save).toBeDisabled();
      await host.locator('form').evaluate(el=>(el as HTMLFormElement).requestSubmit());
      expect(postKeys).toHaveLength(0);
      await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(alerta).toHaveCount(0);await expect(save).toBeEnabled();
      await expect(quantity).toHaveValue('2');await expect(variant).toContainText(optionLabel);
      expect((await listReal()).totalCount).toBe(0);expect(postKeys).toHaveLength(0);
      await save.click();await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
      await expect.poll(()=>postKeys.length).toBe(1);
      try{
        if(order){
          await expect(host.locator('form')).toHaveAttribute('aria-busy','true');
          await expect(host.locator('fieldset')).toHaveAttribute('inert','');
          await expect(host.locator('section.lines')).toHaveAttribute('inert','');
          await expect(host.getByRole('button',{name:'Volver',exact:true})).toBeDisabled();
          await expect(host.getByRole('button',{name:'Cancelar',exact:true})).toBeDisabled();
          await expect(save).toBeDisabled();
          expect(postKeys).toHaveLength(1);
        }
      }finally{releaseRejected();}
      await expect(host.getByRole('alert')).toContainText('QA guardado rechazado');
      if(order){
        await expect(host.locator('form')).toHaveAttribute('aria-busy','false');
        await expect(host.locator('fieldset')).not.toHaveAttribute('inert','');
        await expect(host.locator('section.lines')).not.toHaveAttribute('inert','');
        await expect(host.getByRole('button',{name:'Volver',exact:true})).toBeEnabled();
        await expect(save).toBeEnabled();
      }
      await expect(quantity).toHaveValue('2');
      await expect(variant).toContainText(optionLabel);
      expect((await listReal()).totalCount).toBe(0);
      const created=page.waitForResponse(res=>documentPath(new URL(res.url()))&&res.request().method()==='POST'&&res.status()===201);
      await save.click();await expect(alerta.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
      expect(postKeys).toHaveLength(1);await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
      const doc=await browserData<Doc>(await created,'persisted creation');
      expect(Number.isSafeInteger(doc.id)&&doc.id>0).toBe(true);
      expect(postKeys).toHaveLength(2);
      if(order){expect(postKeys[0]).toBeTruthy();expect(postKeys[1]).toBe(postKeys[0]);}
      await page.unroute(documentPath);
      await expect(page).toHaveURL(u=>u.pathname===path&&u.searchParams.get(order?'selected':'detalle')===String(doc.id));
      const detailPath=path+'/'+doc.id;
      const expectedLine={productoId:first.product.id,productoVarianteId:first.variant.id,
        ...(order?{cantidadOrdenada:2,precioUnitario:100}:{cantidadSolicitada:2,costoEstimadoUnitario:100})};
      const persisted=await data<Doc>(await a.get(detailPath,{maxRedirects:0}),'readback created');
      expect(persisted).toMatchObject({id:doc.id,proveedorId:provider.id,detalles:[expectedLine]});
      if(order)expect(persisted.total).toBe(200);
      expect((await listReal()).items.map(x=>x.id)).toEqual([doc.id]);
      const denied=await b.get(detailPath,{maxRedirects:0});
      expect(denied.status()).toBe(404);
      // Unload the prior list/detail before injecting a fresh edit request.
      await page.goto('/dashboard');
      await page.waitForURL(u=>u.pathname==='/dashboard');
      const detailQuery=(u:URL)=>local(u)&&u.pathname===detailPath;
      let detailReads=0;
      await page.route(detailQuery,async route=>{
        if(route.request().method()==='GET'&&++detailReads===1)return route.fulfill({status:503,json:{success:false,message:'QA detalle temporalmente no disponible',errors:[],data:null}});
        await route.continue();
      });
      await page.goto(order?detailPath+'/editar':path+'?detalle='+doc.id+'&modo=editar');
      const detailRetry=host.getByRole('button',{name:order?'Reintentar carga del editor':'Reintentar',exact:true});
      await expect(detailRetry).toBeVisible();
      await expect(host.getByRole('button',{name:order?'Guardar cambios':'Guardar borrador',exact:true})).toHaveCount(0);
      await detailRetry.click();
      await expect(host.getByRole('heading',{name:order?'Editar orden de compra':'Editar solicitud de compra',exact:true})).toBeVisible();
      await expect(variant).toContainText(optionLabel);
      await expect(variant).not.toHaveAttribute('aria-disabled','true');
      await expect(quantity).toHaveValue('2');
      await quantity.fill('3');
      const updated=page.waitForResponse(res=>detailQuery(new URL(res.url()))&&res.request().method()==='PUT'&&res.status()===200);
      const guardarEdicion=host.getByRole('button',{name:order?'Guardar cambios':'Guardar borrador',exact:true});
      let putWrites=0;
      page.on('request',req=>{if(req.method()==='PUT'&&detailQuery(new URL(req.url())))putWrites++;});
      await guardarEdicion.click();await expect(alerta.getByRole('heading',{name:'Confirmar actualización',exact:true})).toBeVisible();
      expect(putWrites).toBe(0);await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(alerta).toHaveCount(0);await expect(quantity).toHaveValue('3');
      expect(putWrites).toBe(0);expect(await data<Doc>(await a.get(detailPath,{maxRedirects:0}),'readback after rejected update')).toEqual(persisted);
      await guardarEdicion.click();await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
      expect((await browserData<Doc>(await updated,'persisted edit')).id).toBe(doc.id);
      await page.unroute(detailQuery);
      const after=await data<Doc>(await a.get(detailPath,{maxRedirects:0}),'readback edited');
      expect(after).toMatchObject({id:doc.id,proveedorId:provider.id,detalles:[{...expectedLine,...(order?{cantidadOrdenada:3}:{cantidadSolicitada:3})}]});
      expect(putWrites).toBe(1);
      if(order)expect(after.total).toBe(300);
      expect((await listReal()).items.map(x=>x.id)).toEqual([doc.id]);
    }
  });
}
for(const widths of groups){
  test('purchase-editor '+widths[0]+' recuperacion y persistencia de ambos editores',async({page})=>{
    test.setTimeout(240000);
    await editorRecovery(page,widths[0]);
  });
}
