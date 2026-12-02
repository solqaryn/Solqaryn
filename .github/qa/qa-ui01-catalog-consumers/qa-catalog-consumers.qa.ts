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

async function remainingDialogs(page:Page,c:CatalogCase,widths:readonly number[]){
  await actors(async(a,b)=>{
    const own=await catalogFixture(a,c,label());
    const foreign=await catalogFixture(b,c,label());
    const path=c.path+'/'+own.id;
    expect((await data<Row>(await a.patch(path+'/desactivar',{data:{},maxRedirects:0}),'inactive fixture')).activo).toBe(false);
    const parent='model' in c?await read(a,'/marcas/'+own.catalogoPadreId):null;
    expect([403,404]).toContain((await b.get(path,{maxRedirects:0})).status());

    const writes=trackWrites(page,[c.path]);
    await uiLogin(page,widths[0]);
    await atWidth(page,widths[0]);
    await page.goto(c.path);
    const host=page.locator('app-catalogo-producto-list');
    const table=host.getByRole('table');
    await expect(table).toBeVisible();
    const filtered=responseFor(page,c.path,{buscar:own.nombre});
    await host.getByPlaceholder('Buscar en '+c.path.slice(1),{exact:true}).fill(own.nombre);
    expect((await browserData<Row[]>(await filtered,'inactive own record')).map(r=>r.id)).toEqual([own.id]);
    const row=table.getByRole('row').filter({has:page.getByText(own.nombre,{exact:true})});
    await expect(row).toBeVisible();
    await expect(table.getByText(foreign.nombre,{exact:true})).toHaveCount(0);

    // Read-only detail: exact values from an inactive persisted record, not
    // just the existence of the dialog. Every official viewport in the group.
    const view=row.getByRole('button',{name:'Ver '+own.nombre,exact:true});
    await view.focus();
    await view.press('Enter');
    const component=page.locator('app-consulta-registro-dialog');
    const detail=page.getByRole('dialog').filter({has:component});
    await expect(detail).toBeVisible();
    const type=c.singular[0].toUpperCase()+c.singular.slice(1);
    await expect(component.getByRole('heading',{name:type+': '+own.nombre,exact:true})).toBeVisible();
    await field(component,'Nombre',own.nombre);
    await field(component,'Tipo',type);
    await field(component,'Descripción','QA residual');
    await field(component,'Orden','1');
    await field(component,'Estado','Inactivo');
    await field(component,'Productos asociados','0');
    if('color' in c)await field(component,'Código visual','#355C7D');
    if(parent)await field(component,'Marca asociada',parent.nombre);
    await expect(component.locator('input,textarea,select,mat-select')).toHaveCount(0);
    await dialogAtAllWidths(page,detail,widths);
    await component.getByRole('button',{name:'Cerrar',exact:true}).press('Enter');
    await expect(detail).toHaveCount(0);
    await expect(view).toBeFocused();

    // Activation confirmation, not the deactivation case already certified.
    const activate=row.getByRole('switch',{name:'Activar '+own.nombre,exact:true});
    await expect(activate).toHaveAttribute('aria-checked','false');
    await activate.focus();
    await activate.press('Space');
    const activation=alert(page,'Activar registro');
    await dialogAtAllWidths(page,activation,widths);
    await expect(activation.getByText('¿Deseas activar «'+own.nombre+'»?',{exact:true})).toBeVisible();
    await activation.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(activation).toHaveCount(0);
    await expect(activate).toBeEnabled();
    await expect(activate).toHaveAttribute('aria-checked','false');

    // Creation confirmation is a separate dialog from update confirmation.
    const open=host.getByRole('button',{name:'Nuevo '+c.singular,exact:true});
    await open.focus();
    await open.press('Enter');
    const editor=page.getByRole('dialog',{name:'Crear registro',exact:true});
    await dialogAtAllWidths(page,editor,widths);
    const name=editor.locator('input[formcontrolname="nombre"]');
    const draft=label()+'CANCELADO';
    await name.fill(draft);
    if(parent)await choose(page,editor.locator('mat-select[formcontrolname="catalogoPadreId"]'),parent.nombre);
    const save=editor.getByRole('button',{name:'Guardar',exact:true});
    await expect(save).toBeEnabled();
    await save.focus();
    await save.press('Enter');
    const confirmation=alert(page,'Confirmar creación');
    await dialogAtAllWidths(page,confirmation,widths);
    await expect(confirmation.locator('.app-alert__detail')).toHaveText('Nombre: '+draft);
    await confirmation.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(confirmation).toHaveCount(0);
    await expect(editor).toBeVisible();
    await expect(name).toHaveValue(draft);
    await expect(save).toBeEnabled();
    await editor.getByRole('button',{name:'Cancelar',exact:true}).press('Enter');
    await expect(editor).toHaveCount(0);
    await expect(open).toBeFocused();
    expect(writes).toEqual([]);
    expect(await read(a,path)).toMatchObject({id:own.id,nombre:own.nombre,activo:false});
    expect(await read(b,c.path+'/'+foreign.id)).toMatchObject({id:foreign.id,nombre:foreign.nombre,activo:true});
    expect(await data<Row[]>(await a.get(c.path,{params:{buscar:draft},maxRedirects:0}),'cancelled creation readback')).toEqual([]);
  });
}

type Variant={id:number;sku:string;marcaId:number;modeloId:number;colorId:number;tallaId:number;cantidad:number;precio:number;costo:number};
type Product=Row & {variantes:Variant[]};
type Scan={productoId:number;productoVarianteId:number;productoNombre:string;sku:string;marcaId:number;marcaNombre:string;modeloId:number;modeloNombre:string;colorId:number;colorNombre:string;tallaId:number;tallaNombre:string;cantidadDisponible:number;precio:number;costo?:number};

async function commercialConsumers(page:Page,width:number){
  await actors(async(a,b)=>{
    const s=await seedDependencies(a,b);
    const zeroColor=await create(a,'/colores',{nombre:s.tag+'SINEXISTENCIA',codigoVisual:'#446688',orden:2});
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const name=s.tag+'COMERCIAL',sku=(s.tag+'STOCK').toUpperCase(),zeroSku=(s.tag+'CERO').toUpperCase();
    const body:Record<string,string>={
      Nombre:name,TipoInventario:'1',Descripcion:'QA consumidor comercial',
      AlmacenInicialId:String(warehouse),Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1'
    };
    for(const [i,color,code,qty] of [[0,s.color,sku,12],[1,zeroColor,zeroSku,0]] as const){
      for(const [key,value] of Object.entries({MarcaId:s.brand.id,ModeloId:s.model.id,ColorId:color.id,TallaId:s.size.id,
        Sku:code,Cantidad:qty,Costo:100,Precio:180,UmbralStockBajo:1,Activo:true})){
        body['Variantes['+i+'].'+key]=String(value);
      }
    }
    const product=await data<Product>(await a.post('/productos',{multipart:body,maxRedirects:0}),'persisted commercial product');
    const productPath='/productos/'+product.id;
    const variants=await data<Variant[]>(await a.get(productPath+'/variantes',{maxRedirects:0}),'variant readback');
    expect(variants).toHaveLength(2);
    const stocked=variants.find(v=>v.sku===sku)!;
    const zero=variants.find(v=>v.sku===zeroSku)!;
    expect(stocked).toMatchObject({marcaId:s.brand.id,modeloId:s.model.id,colorId:s.color.id,tallaId:s.size.id,cantidad:12});
    expect(zero).toMatchObject({marcaId:s.brand.id,modeloId:s.model.id,colorId:zeroColor.id,tallaId:s.size.id,cantidad:0});

    await uiLogin(page,width);
    await atWidth(page,width);
    const writes=trackWrites(page,['/productos','/marcas','/modelos','/colores','/tallas']);
    // Calculation previews are permitted; actual commercial document writes are not.
    page.on('request',r=>{
      const u=new URL(r.url());
      if(local(u)&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&/^\/(compras|ventas)(\/\d+(\/.*)?)?$/.test(u.pathname)){
        writes.push(r.method()+' '+u.pathname);
      }
    });
    const anonymous=await apiRequest.newContext({baseURL:apiOrigin});
    try{
      for(const mode of ['compras','ventas'] as const){
        const path='/'+mode+'/productos/buscar';
        const purchase=mode==='compras';
        const verify=(items:Scan[],term:string)=>{
          const expected=term===s.color.nombre?[stocked]:term===zeroColor.nombre?(purchase?[zero]:[]):purchase?[stocked,zero]:[stocked];
          expect(items.map(x=>x.productoVarianteId).sort((a,b)=>a-b)).toEqual(expected.map(v=>v.id).sort((a,b)=>a-b));
          for(const item of items){
            const v=expected.find(x=>x.id===item.productoVarianteId)!;
            expect(item).toMatchObject({productoId:product.id,productoNombre:name,sku:v.sku,
              marcaId:s.brand.id,marcaNombre:s.brand.nombre,modeloId:s.model.id,modeloNombre:s.model.nombre,
              colorId:v.colorId,colorNombre:v.id===stocked.id?s.color.nombre:zeroColor.nombre,
              tallaId:s.size.id,tallaNombre:s.size.nombre,cantidadDisponible:v.cantidad,precio:180});
            if(purchase)expect(item.costo).toBe(100);
          }
        };
        await page.goto('/'+mode+'/nueva');
        const input=page.getByTestId(purchase?'compra-producto-autocomplete':'venta-producto-autocomplete');
        await expect(input).toBeVisible();
        for(const term of [s.brand.nombre,s.model.nombre,s.size.nombre,zeroColor.nombre,s.color.nombre]){
          const params={termino:term,limite:'30'};
          const pending=responseFor(page,path,{termino:term,limite:'30'});
          await input.fill(term);
          const items=await browserData<Scan[]>(await pending,mode+' '+term);
          verify(items,term);
          expect(await data<Scan[]>(await b.get(path,{params,maxRedirects:0}),'foreign '+mode)).toEqual([]);
          if(items.length){
            for(const item of items){
              const option=page.getByRole('option').filter({hasText:item.sku});
              await expect(option).toHaveCount(1);
              await expect(option).toContainText(name);
              await expect(option).toContainText(item.colorNombre);
            }
          }else{
            await expect(page.getByRole('option',{name:'No se encontraron variantes disponibles para la venta.',exact:true})).toBeVisible();
          }
        }
        expect((await anonymous.get(path,{params:{termino:s.color.nombre,limite:'30'},maxRedirects:0})).status()).toBe(401);

        // Select the exact available variant from the last real search.
        await page.getByRole('option').filter({hasText:sku}).click();
        const row=page.locator('.detalle-row');
        await expect(row).toHaveCount(1);
        await expect(row.locator('mat-select[formcontrolname="productoVarianteId"]')).toContainText(sku);
        await expect(row.locator('input[formcontrolname="cantidad"]')).toHaveValue('1');
        await expect(row.locator('input[formcontrolname="'+(purchase?'costoUnitario':'precioUnitario')+'"]')).toHaveValue(purchase?'100':'180');

        // A second search by the same catalog color must consolidate exactly
        // the same variant, rather than choose the other SKU or create a row.
        const second=responseFor(page,path,{termino:s.color.nombre,limite:'30'});
        await input.fill(s.color.nombre);
        verify(await browserData<Scan[]>(await second,mode+' repeated color'),s.color.nombre);
        await page.getByRole('option').filter({hasText:sku}).click();
        await expect(row).toHaveCount(1);
        await expect(row.locator('input[formcontrolname="cantidad"]')).toHaveValue('2');
        await row.getByRole('button',{name:purchase?'Quitar producto':'Quitar producto de la venta',exact:true}).click();
        await expect(row).toHaveCount(0);
      }
    }finally{await anonymous.dispose();}
    expect(writes).toEqual([]);
    const after=await data<Variant[]>(await a.get(productPath+'/variantes',{maxRedirects:0}),'stock unchanged');
    expect(after.map(v=>({id:v.id,cantidad:v.cantidad})).sort((x,y)=>x.id-y.id)).toEqual(
      variants.map(v=>({id:v.id,cantidad:v.cantidad})).sort((x,y)=>x.id-y.id));
  });
}

for(const widths of groups){
  for(const c of catalogs){
    test('catalog-final '+widths[0]+' '+c.path+' detalle inactivo, alta y activación accesibles',async({page})=>{
      test.setTimeout(240000);
      await remainingDialogs(page,c,widths);
    });
  }
  test('catalog-final '+widths[0]+' consumidores comerciales de las cuatro dimensiones',async({page})=>{
    test.setTimeout(240000);
    await commercialConsumers(page,widths[0]);
  });
}
