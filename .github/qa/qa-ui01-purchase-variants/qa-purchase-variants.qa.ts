import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

// New purchase-document selector scenarios only. All fixture writes are against the disposable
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
async function purchaseSelectors(page:Page,width:number){
  await actors(async(a,b)=>{
    const d=await seedDependencies(a,b);
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const first=await fixtureProduct(a,d,'PRIMERO',warehouse);
    const other=await fixtureProduct(a,d,'SEGUNDO',warehouse);
    // A product excluded by the tenant filter is indistinguishable from a
    // nonexistent product: ObtenerProductoAsync throws BusinessRuleException,
    // which the middleware serializes as a generic HTTP 400 ApiResponse.
    const query={incluirInactivas:'false'};
    const denied=async(ctx:APIRequestContext,id:number)=>{
      const r=await ctx.get('/productos/'+id+'/variantes',{params:query,maxRedirects:0});
      expect(r.status(),'unavailable product').toBe(400);
      expect(r.headers()['content-type']).toContain('application/json');
      const body=await r.json();
      expect(body).toEqual({success:false,data:null,message:'El producto no existe o fue eliminado.',errors:[]});
      return body;
    };
    const absent=2147483647;
    expect([first.product.id,other.product.id]).not.toContain(absent);
    const missing=await denied(b,absent);
    expect(await denied(a,absent)).toEqual(missing);
    for(const p of [first,other]){
      const own=await data<VariantRead[]>(await a.get('/productos/'+p.product.id+'/variantes',{params:query,maxRedirects:0}),'own variants');
      expect(own).toEqual([p.variant]);
      expect(await denied(b,p.product.id)).toEqual(missing);
    }
    const anonymous=await apiRequest.newContext({baseURL:apiOrigin});
    try{expect((await anonymous.get('/productos/'+first.product.id+'/variantes',{maxRedirects:0})).status()).toBe(401);}
    finally{await anonymous.dispose();}
    await uiLogin(page,width);
    await atWidth(page,width);
    const writes=trackWrites(page,['/solicitudes-compra','/ordenes-compra','/productos']);
    for(const order of [false,true]){
      const productsPending=responseFor(page,'/productos',{page:'1',pageSize:'100',activo:'true'});
      await page.goto(order?'/ordenes-compra/nueva':'/solicitudes-compra?modo=nueva');
      const products=await browserData<PageData>(await productsPending,'purchase document product catalog');
      expect(products.items.map(p=>p.id)).toEqual(expect.arrayContaining([first.product.id,other.product.id]));
      const host=page.locator(order?'app-orden-compra-form':'app-solicitudes-compra-shell');
      await expect(host).toBeVisible();
      await expect(host.getByText(order?'Cargando editor…':'Cargando catálogos…',{exact:true})).toHaveCount(0);
      const lines=host.locator(order?'.line-card':'.linea-card');
      const product=(line:Locator)=>line.locator('mat-select').nth(0);
      const variant=(line:Locator)=>line.locator('mat-select').nth(1);
      const optionLabel=(p:typeof first)=>order?(p.variant.etiqueta||p.variant.sku):(p.variant.etiqueta?.trim()||[p.variant.sku,p.variant.colorNombre,p.variant.tallaNombre].filter(Boolean).join(' · '));
      expect(optionLabel(first)).not.toBe(optionLabel(other));
      const chooseProduct=async(line:Locator,p:typeof first)=>{
        const pending=responseFor(page,'/productos/'+p.product.id+'/variantes',{incluirInactivas:'false'});
        await expect(line.locator('mat-select')).toHaveCount(2);
        const sel=product(line);
        await expect(sel).toHaveAccessibleName(/Producto/i);
        await expect(variant(line)).toHaveAccessibleName(/Variante/i);
        await expect(sel).toBeVisible();
        await sel.locator('.mat-mdc-select-arrow-wrapper').click();
        const option=page.getByRole('option').filter({hasText:p.name});
        await expect(option).toHaveCount(1);
        await option.click();
        const rows=await browserData<VariantRead[]>(await pending,'variant selector');
        expect(rows.map(v=>v.id)).toEqual([p.variant.id]);
        await expect(variant(line)).not.toHaveAttribute('aria-disabled','true');
      };
      await expect(lines).toHaveCount(1);
      const row=lines.first();
      await expect(variant(row)).toHaveAttribute('aria-disabled','true');
      await chooseProduct(row,first);
      await choose(page,variant(row),optionLabel(first),[optionLabel(other)]);
      await expect(variant(row)).toContainText(optionLabel(first));
      await chooseProduct(row,other);
      await expect(variant(row)).not.toContainText(optionLabel(first));
      await inspectOptions(page,variant(row),[optionLabel(other)],[optionLabel(first)]);
      await choose(page,variant(row),optionLabel(other),[optionLabel(first)]);
      await host.getByRole('button',{name:'Agregar línea',exact:true}).click();
      await expect(lines).toHaveCount(2);
      await chooseProduct(lines.nth(1),first);
      await choose(page,variant(lines.nth(1)),optionLabel(first),[optionLabel(other)]);
      await row.getByRole('button',{name:'Eliminar línea 1',exact:true}).click();
      await expect(lines).toHaveCount(1);
      await expect(variant(lines.first())).toContainText(optionLabel(first));
      await inspectOptions(page,variant(lines.first()),[optionLabel(first)],[optionLabel(other)]);
      await host.getByRole('button',{name:'Cancelar',exact:true}).click();
    }
    expect(writes).toEqual([]);
  });
}
for(const widths of groups){
  test('purchase-variants '+widths[0]+' solicitudes y ordenes seleccion vigente',async({page})=>{
    test.setTimeout(240000);
    await purchaseSelectors(page,widths[0]);
  });
}
