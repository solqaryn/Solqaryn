import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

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

async function atWidth(page:Page,width:number){
  const viewport=RESPONSIVE_VIEWPORTS.find(v=>v.width===width);
  if(!viewport)throw Error('Unknown official viewport');
  await page.setViewportSize({width:viewport.width,height:viewport.height});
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

type Purchase = Doc & {numeroOrden?:string;numeroSolicitud?:string;motivoRechazo?:string;fechaCancelacionUtc?:string;fechaDecisionUtc?:string;fechaAprobacionUtc?:string};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function numberOf(doc:Purchase){const n=doc.numeroOrden||doc.numeroSolicitud;expect(n).toBeTruthy();return n!;}
function stateOf(doc:Purchase){return typeof doc.estado==='number'?['','Borrador','PendienteAprobacion','Aprobada','Cancelada'][doc.estado]:doc.estado;}
function stateLabel(s:string){return s==='PendienteAprobacion'?'Pendiente de aprobación':s;}
async function populateAndTransition(page:Page,order:boolean){
  await actors(async(a,b)=>{
    const d=await seedDependencies(a,b);
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const product=await fixtureProduct(a,d,'LIFECYCLE',warehouse);
    const provider=await create(a,'/proveedores',{nombre:d.tag+'PROVEEDOR',correo:'proveedor@example.invalid'});
    const path=order?'/ordenes-compra':'/solicitudes-compra';
    const line={productoId:product.product.id,productoVarianteId:product.variant.id,
      ...(order?{cantidadOrdenada:2,precioUnitario:100,descuento:0,impuesto:0}:{cantidadSolicitada:2,costoEstimadoUnitario:100})};
    const own:Purchase[]=[];
    for(let i=0;i<11;i++){
      const body={proveedorId:provider.id,detalles:[line],...(order?{moneda:'HNL',observaciones:d.tag+i}:{notas:d.tag+i})};
      const res=await a.post(path,{data:body,headers:order?{'Idempotency-Key':d.tag+':'+i}:{},maxRedirects:0});
      expect(res.status()).toBe(201);
      const doc=await data<Purchase>(res,'document fixture');
      expect(doc).toMatchObject({proveedorId:provider.id,detalles:[line]});
      expect(stateOf(doc)).toBe('Borrador');own.push(doc);
    }
    expect(new Set(own.map(x=>x.id)).size).toBe(11);
    await uiLogin(page,1280);
    const host=page.locator(order?'app-ordenes-compra-shell':'app-solicitudes-compra-shell');
    const filters=host.locator('.app-table-filters');
    const apply=filters.getByRole('button',{name:order?'Filtrar':'Aplicar filtros',exact:true});
    const table=host.locator('table.app-data-table');
    const read=async(doc:{id:number})=>data<Purchase>(await a.get(path+'/'+doc.id,{maxRedirects:0}),'persisted document');
    const list=async(params:Record<string,string|null>,action:()=>Promise<void>)=>{
      const pending=responseFor(page,path,params);await action();
      return browserData<{items:Purchase[];totalCount:number;page:number;pageSize:number}>(await pending,'filtered list');
    };
    const open=async()=>{
      const pending=responseFor(page,path);
      await page.goto(path);await browserData(await pending,'initial list');
    };
    await open();
    await choose(page,filters.locator('mat-select').nth(0),'Borrador');
    await choose(page,filters.locator('mat-select').nth(1),provider.nombre);
    const first=await list({page:'1',pageSize:'10',estado:'Borrador',proveedorId:String(provider.id)},()=>apply.click());
    expect(first.totalCount).toBe(11);expect(first.items).toHaveLength(10);
    await expect(table.locator('tbody tr')).toHaveCount(10);
    for(const row of first.items)await expect(table.getByText(numberOf(row),{exact:true})).toBeVisible();
    for(const width of widths){
      await atWidth(page,width);
      await expect(table).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      await expect(host.locator('mat-paginator')).toBeVisible();
    }
    await atWidth(page,1280);
    await expect(host.locator('mat-paginator')).toContainText('1–10 de 11');
    const second=await list({page:'2',pageSize:'10',estado:'Borrador',proveedorId:String(provider.id)},()=>host.getByRole('button',{name:'Página siguiente',exact:true}).click());
    expect(second.totalCount).toBe(11);expect(second.items).toHaveLength(1);
    expect([...first.items,...second.items].map(x=>x.id).sort((x,y)=>x-y)).toEqual(own.map(x=>x.id).sort((x,y)=>x-y));
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(host.locator('mat-paginator')).toContainText('11–11 de 11');
    const target=second.items[0];
    const search=filters.locator('input').first();
    await search.fill(numberOf(target));
    const single=await list({page:'1',numero:numberOf(target),proveedorId:String(provider.id),estado:'Borrador'},()=>apply.click());
    expect(single.totalCount).toBe(1);expect(single.items.map(x=>x.id)).toEqual([target.id]);
    const detail=page.locator(order?'article.detail-panel':'section.detail-card');
    const openRow=async(doc:Purchase)=>{
      const row=table.locator('tbody tr').filter({hasText:numberOf(doc)});
      await expect(row).toHaveCount(1);
      const pending=responseFor(page,path+'/'+doc.id);
      await row.getByRole('button',{name:order?'Ver':'Ver detalle de '+numberOf(doc),exact:true}).click();
      expect((await browserData<Purchase>(await pending,'detail')).id).toBe(doc.id);
      await expect(detail.getByRole('heading',{name:numberOf(doc),exact:true})).toBeVisible();
    };
    if(order){
      const matcher=(u:URL)=>local(u)&&u.pathname===path+'/'+target.id;
      await page.route(matcher,r=>r.request().method()==='GET'?r.fulfill({status:503,json:{success:false,message:'QA detalle no disponible',data:null,errors:[]}}):r.continue());
      await table.locator('tbody tr').filter({hasText:numberOf(target)}).getByRole('button',{name:'Ver',exact:true}).click();
      await expect(host.getByRole('button',{name:'Reintentar detalle',exact:true})).toBeVisible();
      await expect(detail).toHaveCount(0);await page.unroute(matcher);
      const recovered=responseFor(page,path+'/'+target.id);
      await host.getByRole('button',{name:'Reintentar detalle',exact:true}).click();
      expect((await browserData<Purchase>(await recovered,'detail retry')).id).toBe(target.id);
      await expect(detail.getByRole('heading',{name:numberOf(target),exact:true})).toBeVisible();
    }else await openRow(target);
    const writes=trackWrites(page,[path]);
    const sendName=order?'Enviar a aprobación':'Enviar';
    const sendPath=path+'/'+target.id+'/'+(order?'enviar-aprobacion':'enviar');
    const sentState=order?'PendienteAprobacion':'Solicitada';
    const dialog=page.getByRole('dialog');
    const invoke=async(button:string,confirm?:string,reason?:string)=>{
      await detail.getByRole('button',{name:button,exact:true}).click();
      if(confirm){
        await expect(dialog).toBeVisible();
        if(reason!==undefined){
          await expect(dialog.getByRole('button',{name:confirm,exact:true})).toBeDisabled();
          await dialog.getByRole('textbox').fill(reason);
        }
        await dialog.getByRole('button',{name:confirm,exact:true}).click();
      }
    };
    if(order){
      await detail.getByRole('button',{name:sendName,exact:true}).click();
      await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(dialog).toHaveCount(0);expect(writes).toEqual([]);expect(stateOf(await read(target))).toBe('Borrador');
    }
    const sendMatcher=(u:URL)=>local(u)&&u.pathname===sendPath;
    await page.route(sendMatcher,r=>r.request().method()==='POST'?r.fulfill({status:200,json:{success:false,message:'QA transición rechazada',data:null,errors:[]}}):r.continue());
    await invoke(sendName,order?sendName:undefined);
    await expect(detail.getByRole('alert')).toContainText('QA transición rechazada');
    expect(stateOf(await read(target))).toBe('Borrador');
    await page.unroute(sendMatcher);
    const transition=async(endpoint:string,button:string,expected:string,confirm?:string,reason?:string)=>{
      const pending=page.waitForResponse(r=>local(new URL(r.url()))&&new URL(r.url()).pathname===endpoint&&r.request().method()==='POST');
      await invoke(button,confirm,reason);
      const result=await browserData<Purchase>(await pending,'real transition');
      expect(stateOf(result)).toBe(expected);
      await expect(detail.getByText(stateLabel(expected),{exact:true})).toBeVisible();
      const persisted=await read({id:result.id});
      expect(stateOf(persisted)).toBe(expected);
      expect(persisted.detalles).toMatchObject([line]);
      return persisted;
    };
    await transition(sendPath,sendName,sentState,order?sendName:undefined);
    if(order){
      await expect(table).toHaveCount(0);
      await expect(host.getByText('No se encontraron órdenes',{exact:true})).toBeVisible();
    }
    await expect(detail.getByRole('button',{name:sendName,exact:true})).toHaveCount(0);
    const approved=await transition(path+'/'+target.id+'/aprobar','Aprobar','Aprobada',order?'Aprobar orden':'Aprobar solicitud');
    expect(order?approved.fechaAprobacionUtc:approved.fechaDecisionUtc).toBeTruthy();
    await expect(detail.getByRole('button',{name:'Aprobar',exact:true})).toHaveCount(0);
    const outsider=await b.get(path+'/'+target.id,{maxRedirects:0});expect(outsider.status()).toBe(404);
    await open();
    const other=own.find(x=>x.id!==target.id)!;
    await search.fill(numberOf(other));
    const found=await list({numero:numberOf(other),page:'1'},()=>apply.click());
    expect(found.items.map(x=>x.id)).toEqual([other.id]);
    await openRow(other);
    if(!order)await transition(path+'/'+other.id+'/enviar','Enviar','Solicitada');
    const action=order?'Cancelar':'Rechazar', confirm=order?'Cancelar orden':'Rechazar solicitud';
    const endpoint=path+'/'+other.id+'/'+(order?'cancelar':'rechazar');
    const reason='QA motivo '+d.tag;
    const canceled=await transition(endpoint,action,order?'Cancelada':'Rechazada',confirm,reason);
    expect(order?canceled.fechaCancelacionUtc:canceled.motivoRechazo).toBeTruthy();
    if(!order)expect(canceled.motivoRechazo).toBe(reason);
    await expect(detail.getByRole('button',{name:action,exact:true})).toHaveCount(0);
    // Restore the list and prove the filtered empty state and clearing are backed by the API.
    await open();
    await search.fill(d.tag+'NOEXISTE');
    const empty=await list({numero:d.tag+'NOEXISTE'},()=>apply.click());
    expect(empty.totalCount).toBe(0);expect(empty.items).toEqual([]);
    await expect(host.getByText(order?'No se encontraron órdenes':'No se encontraron solicitudes',{exact:true})).toBeVisible();
    const clear=await list({page:'1',numero:null},()=>filters.getByRole('button',{name:'Limpiar',exact:true}).click());
    expect(clear.totalCount).toBeGreaterThanOrEqual(11);await expect(table).toBeVisible();
  });
}
for(const order of [false,true]){
  test('purchase-lifecycle '+(order?'ordenes':'solicitudes')+' tabla poblada y decisiones reales',async({page})=>{
    test.setTimeout(360000);await populateAndTransition(page,order);
  });
}
