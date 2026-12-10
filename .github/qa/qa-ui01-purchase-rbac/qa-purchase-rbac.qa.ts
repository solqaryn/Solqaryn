import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { ACTIONS,purchaseUser,purchasePermissions } from './qa-purchase-rbac-setup';
import type { Action } from './qa-purchase-rbac-setup';
import { QA_CATALOG_DENIED,QA_CLOSURE_READER } from './qa-closure-reader';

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

type Profile=Action|'Lector'|'SinAcceso';
const readerPermissions=['Dashboard','Facturacion','Compras','Finanzas','Ventas','MovimientosInventario','Clientes','Proveedores','Categorias','Sucursales','TiposClientes','Colores','Tallas','Marcas','Modelos'].map(x=>x+':Ver');
async function authenticated(user:string,permissions:string[]){
  const login=await apiRequest.newContext({baseURL:apiOrigin});
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:password()},maxRedirects:0}),'real profile login');
    const ctx=await apiRequest.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':'1'}});
    try{
      const tenant=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/1',{maxRedirects:0}),'actual tenant');
      expect(tenant).toMatchObject({empresaId:1,esAdministrador:false});
      const effective=await data<{permisos:string[];esAdministrador:boolean}>(await ctx.get('/permisos/mis-permisos/empresa/1',{maxRedirects:0}),'exact grants');
      expect(effective.esAdministrador).toBe(false);
      expect([...new Set(effective.permisos)].sort()).toEqual([...permissions].sort());
      return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function loginProfile(page:Page,user:string){
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
async function visiblePermission(button:Locator,allowed:boolean){
  if(allowed){await expect(button).toBeVisible();await expect(button).toBeEnabled();}
  else await expect(button).toHaveCount(0);
}
for(const profile of [...ACTIONS,'Lector','SinAcceso'] as Profile[]){
 test('purchase-rbac '+profile,async({page})=>{
  test.setTimeout(240000);
  const user=profile==='Lector'?QA_CLOSURE_READER:profile==='SinAcceso'?QA_CATALOG_DENIED:purchaseUser(profile);
  const permissions=profile==='Lector'?readerPermissions:profile==='SinAcceso'?['Dashboard:Ver']:purchasePermissions(profile);
  const ctx=await authenticated(user,permissions);
  try{
   await loginProfile(page,user);
   await actors(async(admin,foreign)=>{
    const d=await seedDependencies(admin,foreign);
    const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
    const fixture=manifest['/almacenes/1/editar'];
    const warehouse=fixture&&'url' in fixture?Number(/^\/almacenes\/(\d+)\/editar$/.exec(fixture.url)?.[1]):NaN;
    expect(Number.isSafeInteger(warehouse)&&warehouse>0).toBe(true);
    const product=await fixtureProduct(admin,d,'RBAC',warehouse);
    const provider=await create(admin,'/proveedores',{nombre:d.tag+'PROVEEDOR',correo:'proveedor@example.invalid'});
    for(const order of [false,true]){
     const path=order?'/ordenes-compra':'/solicitudes-compra';
     const line={productoId:product.product.id,productoVarianteId:product.variant.id,...(order?{cantidadOrdenada:2,precioUnitario:100,descuento:0,impuesto:0}:{cantidadSolicitada:2,costoEstimadoUnitario:100})};
     const payload=(suffix:string)=>({proveedorId:provider.id,detalles:[line],...(order?{moneda:'HNL',observaciones:d.tag+suffix}:{notas:d.tag+suffix})});
     const headers=(suffix:string)=>order?{'Idempotency-Key':d.tag+suffix}:{};
     async function seed(suffix:string){
      const r=await admin.post(path,{data:payload(suffix),headers:headers(suffix),maxRedirects:0});expect(r.status()).toBe(201);
      return data<Purchase>(r,'draft fixture');
     }
     const draft=await seed('draft'),pending=await seed('pending');
     const send=(id:number)=>path+'/'+id+'/'+(order?'enviar-aprobacion':'enviar');
     const sent=order?'PendienteAprobacion':'Solicitada';
     expect(stateOf(await data<Purchase>(await admin.post(send(pending.id),{maxRedirects:0}),'pending fixture'))).toBe(sent);
     const persisted=(id:number)=>admin.get(path+'/'+id,{maxRedirects:0}).then(r=>data<Purchase>(r,'persisted document'));
     const beforeDraft=await persisted(draft.id),beforePending=await persisted(pending.id);
     const count=async()=> (await data<{totalCount:number}>(await admin.get(path,{params:{proveedorId:provider.id,page:1,pageSize:10},maxRedirects:0}),'document count')).totalCount;
     const beforeCount=await count();
     const writes=trackWrites(page,[path]);
     const host=page.locator(order?'app-ordenes-compra-shell':'app-solicitudes-compra-shell');
     if(profile==='SinAcceso'){
      expect((await ctx.get(path,{maxRedirects:0})).status()).toBe(403);
      expect((await ctx.get(path+'/'+draft.id,{maxRedirects:0})).status()).toBe(403);
      await page.goto(path);await page.waitForURL(u=>u.pathname==='/dashboard');await expect(host).toHaveCount(0);
     }else{
      const list=await data<{items:Purchase[]}>(await ctx.get(path,{params:{proveedorId:provider.id,page:1,pageSize:10},maxRedirects:0}),'allowed read');
      expect(list.items.map(x=>x.id).sort()).toEqual([draft.id,pending.id].sort());
      expect((await data<Purchase>(await ctx.get(path+'/'+draft.id,{maxRedirects:0}),'allowed detail')).id).toBe(draft.id);
      for(const doc of [draft,pending]){
       const opening=responseFor(page,path);await page.goto(path);await browserData(await opening,'profile list');
       await visiblePermission(host.getByRole('button',{name:order?'Nueva orden':'Nueva solicitud',exact:true}),profile==='Crear');
       const filters=host.locator('.app-table-filters');await filters.locator('input').first().fill(numberOf(doc));
       const filtered=responseFor(page,path,{numero:numberOf(doc),page:'1'});
       await filters.getByRole('button',{name:order?'Filtrar':'Aplicar filtros',exact:true}).click();
       expect((await browserData<{items:Purchase[]}>(await filtered,'profile filter')).items.map(x=>x.id)).toEqual([doc.id]);
       const row=host.locator('table.app-data-table tbody tr').filter({hasText:numberOf(doc)});
       await expect(row).toHaveCount(1);
       await visiblePermission(row.getByRole('button',{name:order?'Editar':'Editar '+numberOf(doc),exact:true}),profile==='Editar'&&doc.id===draft.id);
       const detailWait=responseFor(page,path+'/'+doc.id);
       await row.getByRole('button',{name:order?'Ver':'Ver detalle de '+numberOf(doc),exact:true}).click();
       expect((await browserData<Purchase>(await detailWait,'profile detail')).id).toBe(doc.id);
       const detail=page.locator(order?'article.detail-panel':'section.detail-card');
       await expect(detail.getByRole('heading',{name:numberOf(doc),exact:true})).toBeVisible();
       const isDraft=doc.id===draft.id;
       await visiblePermission(detail.getByRole('button',{name:order?'Editar':'Editar borrador',exact:true}),profile==='Editar'&&isDraft);
       await visiblePermission(detail.getByRole('button',{name:order?'Enviar a aprobación':'Enviar',exact:true}),profile==='Confirmar'&&isDraft);
       await visiblePermission(detail.getByRole('button',{name:'Aprobar',exact:true}),profile==='Aprobar'&&!isDraft);
       await visiblePermission(detail.getByRole('button',{name:order?'Cancelar':'Rechazar',exact:true}),order?profile==='Anular':profile==='Rechazar'&&!isDraft);
       for(const width of (order?widths:[320,1280])){
        await atWidth(page,width);
        await expect(detail.getByRole('heading',{name:numberOf(doc),exact:true})).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
          {message:'document geometry '+path+' '+profile+' '+(isDraft?'draft':'pending')+' '+width}).toBe(true);
        if(order){
          await expect.poll(()=>detail.evaluate(panel=>{
            const group=panel.querySelector('.lifecycle-actions');
            if(!group)return ['missing lifecycle group'];
            const bounds=group.getBoundingClientRect();
            return Array.from(group.querySelectorAll('button')).flatMap(button=>{
              const r=button.getBoundingClientRect();
              return r.width<43.9||r.height<43.9||r.left<bounds.left-1||r.right>bounds.right+1||
                button.scrollWidth>button.clientWidth+1?['action outside available width']: [];
            });
          }),{message:'action geometry '+path+' '+profile+' '+(isDraft?'draft':'pending')+' '+width}).toEqual([]);
        }
       }
      }
     }
     expect(writes).toEqual([]);
     // Direct API attempts target valid existing state; every absent grant must produce 403,
     // not merely a business validation failure. No permitted mutation is sent until all denials are proven.
     const operations:{action:Action;url:string;method:'POST'|'PUT';body?:Record<string,unknown>;headers?:Record<string,string>;status:number;state:string;target?:number}[]=[
      {action:'Crear',url:path,method:'POST',body:payload('allowed'),headers:headers('allowed'),status:201,state:'Borrador'},
      {action:'Editar',url:path+'/'+draft.id,method:'PUT',body:payload('edited'),status:200,state:'Borrador',target:draft.id},
      {action:'Confirmar',url:send(draft.id),method:'POST',status:200,state:sent,target:draft.id},
      {action:'Aprobar',url:path+'/'+pending.id+'/aprobar',method:'POST',status:200,state:'Aprobada',target:pending.id},
      {action:order?'Anular':'Rechazar',url:path+'/'+pending.id+'/'+(order?'cancelar':'rechazar'),method:'POST',body:{motivo:'QA motivo '+d.tag},status:200,state:order?'Cancelada':'Rechazada',target:pending.id}
     ];
     const invoke=(op:typeof operations[number])=>ctx.fetch(op.url,{method:op.method,data:op.body,headers:op.headers,maxRedirects:0});
     for(const op of operations.filter(x=>x.action!==profile))expect((await invoke(op)).status(),profile+' '+op.action+' '+path).toBe(403);
     expect(await count()).toBe(beforeCount);
     expect(await persisted(draft.id)).toEqual(beforeDraft);expect(await persisted(pending.id)).toEqual(beforePending);
     const allowed=operations.find(x=>x.action===profile);
     if(allowed){
      const r=await invoke(allowed);expect(r.status(),profile+' permitted '+path).toBe(allowed.status);
      const result=await data<Purchase>(r,'allowed real mutation');
      if(allowed.target)expect(result.id).toBe(allowed.target);
      const actual=await persisted(result.id);expect(stateOf(actual)).toBe(allowed.state);
      expect(actual.detalles).toMatchObject([line]);
      expect(await count()).toBe(beforeCount+(profile==='Crear'?1:0));
      if(profile==='Editar')expect(order?actual.observaciones:actual.notas).toBe(d.tag+'edited');
      if(profile==='Rechazar')expect(actual.motivoRechazo).toBe('QA motivo '+d.tag);
      if(profile==='Anular')expect(actual.fechaCancelacionUtc).toBeTruthy();
      expect((await foreign.get(path+'/'+result.id,{maxRedirects:0})).status()).toBe(404);
     }
     console.log('QA_PURCHASE_RBAC_'+profile.toUpperCase()+'_'+(order?'ORDENES':'SOLICITUDES')+'=PASS');
    }
   });
  }finally{await ctx.dispose();}
 });
}
