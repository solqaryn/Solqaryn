import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response, Route } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { ACTIONS,purchaseUser,purchasePermissions } from './qa-purchase-rbac-setup';
import type { Action } from './qa-purchase-rbac-setup';
import { QA_CATALOG_DENIED,QA_CLOSURE_READER } from './qa-closure-reader';

// Populated document state and concurrency scenarios only. All fixture writes are against the disposable
// MySQL/API runner; no synthetic auth, no writes to deployed business data.
const apiOrigin='http://127.0.0.1:5005';
const frontendOrigin='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.E2E_TENANT_ID!=='1'||
   process.env.PHASE7_API_URL!==apiOrigin||process.env.PLAYWRIGHT_TEST_BASE_URL!==frontendOrigin||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')){
  throw Error('QA residual requires the isolated runner');
}
type Envelope<T>={success:boolean;data:T};
function local(u:URL){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&!u.username&&!u.password;}
function password(){const p=process.env.PHASE7_ADMIN_PASSWORD;if(!p)throw Error('Missing disposable password');return p;}
function label(){return 'QPD-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);}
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
async function browserData<T>(r:Response,stage:string):Promise<T>{
  const h=await r.request().allHeaders();
  expect(h['x-empresa-id'],stage+' tenant').toBe('1');
  expect(h.authorization?.startsWith('Bearer '),stage+' actual authentication').toBe(true);
  return data<T>(r,stage);
}
function trackWrites(page:Page,paths:string[]){
  const found:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(local(u)&&paths.some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))&&['POST','PUT','PATCH','DELETE'].includes(r.method()))found.push(r.method()+' '+u.pathname);});
  return found;
}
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

import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

type Document = {
  id:number; proveedorId:number; estado:number|string; numeroFactura?:string;
  numeroDevolucion?:string; numeroNotaCredito?:string; motivo?:string;
  observaciones?:string; motivoAnulacion?:string; total?:number; totalCredito?:number;
  detalles?:{id:number}[];
};
type Case = {
  slug:string; base:string; list:string; detail:string; form:string;
  prefix:string; field:'numeroFactura'|'numeroDevolucion'|'numeroNotaCredito';
  createLabel:string; confirmLabel:string; transition:string; confirmed:string; kind:'invoice'|'return'|'note';
};
const cases:Case[]=[
  {slug:'facturas',base:'/facturas-proveedor',list:'app-facturas-proveedor-list',detail:'app-factura-proveedor-detail',form:'app-factura-proveedor-form',prefix:'Factura ',field:'numeroFactura',createLabel:'Nueva factura',confirmLabel:'Registrar',transition:'registrar',confirmed:'Registrada',kind:'invoice'},
  {slug:'devoluciones',base:'/devoluciones-proveedor',list:'app-devoluciones-proveedor-list',detail:'app-devolucion-proveedor-detail',form:'app-devolucion-proveedor-form',prefix:'',field:'numeroDevolucion',createLabel:'Nueva devolución',confirmLabel:'Confirmar',transition:'confirmar',confirmed:'Confirmada',kind:'return'},
  {slug:'notas',base:'/notas-credito-proveedor',list:'app-notas-credito-proveedor-list',detail:'app-nota-credito-proveedor-detail',form:'app-nota-credito-proveedor-form',prefix:'Nota de crédito ',field:'numeroNotaCredito',createLabel:'Nueva nota',confirmLabel:'Registrar',transition:'registrar',confirmed:'Registrada',kind:'note'}
];
type Fixture = { body:Record<string,unknown>; update:Record<string,unknown>; key?:string };
function fixtureId(route:string):number {
  const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const fixture=manifest[route];
  const id=fixture&&'url' in fixture?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(fixture.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0,route+' persisted local fixture').toBe(true);
  return id;
}
async function read(ctx:APIRequestContext,path:string){
  return data<Document>(await ctx.get(path,{maxRedirects:0}),'persisted '+path);
}
async function post(ctx:APIRequestContext,path:string,body?:Record<string,unknown>,key?:string){
  return data<Document>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),'POST '+path);
}
function state(doc:Document,c:Case){
  return typeof doc.estado==='number'?['','Borrador',c.confirmed,'Anulada'][doc.estado]:doc.estado;
}
function number(doc:Document,c:Case){
  const value=doc[c.field];
  expect(typeof value).toBe('string');expect(value).toBeTruthy();return value!;
}
async function product(admin:APIRequestContext,tag:string){
  const almacenId=fixtureId('/almacenes/1/editar');
  const color=await post(admin,'/colores',{nombre:tag,codigoVisual:'#355C7D'});
  const sku=(tag+'-SKU').toUpperCase();
  const p=await data<Document>(await admin.post('/productos',{multipart:{
    Nombre:tag,Descripcion:'Fixture documental QA descartable',AlmacenInicialId:String(almacenId),
    Cantidad:'12',Costo:'100',Precio:'180',UmbralStockBajo:'1',
    'Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':sku,
    'Variantes[0].Cantidad':'12','Variantes[0].Costo':'100','Variantes[0].Precio':'180',
    'Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'
  },maxRedirects:0}),'real product');
  const variants=await data<{id:number;sku:string;productoId:number;activo:boolean}[]>(await admin.get('/productos/'+p.id+'/variantes',{maxRedirects:0}),'real variant');
  const matching=variants.filter(v=>v.sku===sku&&v.productoId===p.id&&v.activo);
  expect(matching).toHaveLength(1);
  return {productoId:p.id,productoVarianteId:matching[0].id,almacenId};
}
// Each candidate has its own approved order and confirmed receipt, so all
// denied writes have valid references and amounts. No reuse of exhausted quantities.
async function candidate(admin:APIRequestContext,c:Case,tag:string,proveedorId:number,p:Awaited<ReturnType<typeof product>>):Promise<Fixture>{
  const order=await post(admin,'/ordenes-compra',{
    proveedorId,moneda:'HNL',observaciones:tag,fechaEsperadaUtc:new Date(Date.now()+7*86400000).toISOString(),
    detalles:[{productoId:p.productoId,productoVarianteId:p.productoVarianteId,cantidadOrdenada:4,precioUnitario:100,descuento:0,impuesto:0}]
  },tag+'-OC');
  await post(admin,'/ordenes-compra/'+order.id+'/enviar-aprobacion');
  await post(admin,'/ordenes-compra/'+order.id+'/aprobar');
  const approved=await read(admin,'/ordenes-compra/'+order.id);
  expect([3,'Aprobada']).toContain(approved.estado);expect(approved.detalles).toHaveLength(1);
  const ordenCompraDetalleId=approved.detalles![0].id;
  const receipt=await post(admin,'/recepciones-compra',{ordenCompraId:order.id,observaciones:tag,detalles:[
    {ordenCompraDetalleId,almacenId:p.almacenId,cantidadRecibida:4,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}
  ]},tag+'-RC');
  await post(admin,'/recepciones-compra/'+receipt.id+'/confirmar');
  const received=await read(admin,'/recepciones-compra/'+receipt.id);
  expect([2,'Recibida']).toContain(received.estado);expect(received.detalles).toHaveLength(1);
  const invoice={proveedorId,ordenCompraId:order.id,numeroFactura:tag,fechaEmisionUtc:new Date().toISOString(),
    moneda:'HNL',observaciones:tag,detalles:[{ordenCompraDetalleId,cantidadFacturada:4,precioUnitario:100,descuento:0,impuesto:0}]};
  if(c.kind==='invoice')return {body:invoice,update:{...invoice,observaciones:tag+' EDITADA'}};
  const f=await post(admin,'/facturas-proveedor',invoice);
  expect([2,'Registrada']).toContain((await post(admin,'/facturas-proveedor/'+f.id+'/registrar')).estado);
  const dev={recepcionCompraId:receipt.id,facturaProveedorId:f.id,motivo:tag,
    detalles:[{recepcionCompraDetalleId:received.detalles![0].id,cantidad:1}]};
  if(c.kind==='return')return {body:dev,update:{motivo:tag+' EDITADA',observaciones:tag+' EDITADA',detalles:dev.detalles},key:tag+'-DEV'};
  const d=await post(admin,'/devoluciones-proveedor',dev,tag+'-DEV');
  expect([2,'Confirmada']).toContain((await post(admin,'/devoluciones-proveedor/'+d.id+'/confirmar')).estado);
  const note={numeroNotaCredito:tag+'-NC',facturaProveedorId:f.id,devolucionProveedorId:d.id,
    fechaEmisionUtc:new Date().toISOString(),moneda:'HNL',motivo:tag,subtotalCredito:100,impuestoCredito:0,observaciones:tag};
  return {body:note,update:{...note,observaciones:tag+' EDITADA'}};
}
async function response(page:Page,path:string,method='GET'){
  return page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname===path&&r.request().method()===method;},{timeout:30000});
}
async function open(page:Page,c:Case,doc:Document){
  const path=c.base+'/'+doc.id;
  const pending=response(page,path);await page.goto(path);
  expect((await browserData<Document>(await pending,'actual document read')).id).toBe(doc.id);
  const host=page.locator(c.detail);
  await expect(host.getByRole('heading',{name:c.prefix+number(doc,c),exact:true})).toBeVisible();
  await expect(host.locator('mat-card').first()).toBeVisible();
  return host;
}
async function geometry(page:Page,host:Locator){
  for(const width of [320,1280]){
    const vp=RESPONSIVE_VIEWPORTS.find(v=>v.width===width);
    if(!vp)throw Error('Missing official viewport');
    await page.setViewportSize({width:vp.width,height:vp.height});
    await expect(host).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
}

type Paged={items:Document[];totalCount:number};
function listRequest(page:Page,c:Case,params:Record<string,string|null>){
  return page.waitForResponse(r=>{
    const u=new URL(r.url());
    return local(u)&&u.pathname===c.base&&r.request().method()==='GET'&&
      Object.entries(params).every(([key,value])=>value===null?!u.searchParams.has(key):u.searchParams.get(key)===value);
  },{timeout:30000});
}
function ids(docs:Document[]){return docs.map(d=>d.id).sort((a,b)=>a-b);}
async function rendered(page:Page,c:Case,result:Paged,pageNo:number,pageSize:number){
  const host=page.locator(c.list),table=host.locator('table'),rows=table.locator('tbody tr');
  expect(result.items.length).toBeGreaterThan(0);
  expect(result.items.length).toBeLessThanOrEqual(pageSize);
  expect(new Set(result.items.map(d=>d.id)).size).toBe(result.items.length);
  await expect(table).toBeVisible();await expect(rows).toHaveCount(result.items.length);
  for(let i=0;i<result.items.length;i++){
    await expect(rows.nth(i).locator('td').first()).toHaveText(number(result.items[i],c));
    await expect(rows.nth(i).locator('a[href="'+c.base+'/'+result.items[i].id+'"]')).toHaveCount(1);
  }
  await expect(host.locator('footer').getByText(String(result.totalCount)+' registro(s)',{exact:true})).toBeVisible();
  await expect(host.locator('footer').getByText('Página '+pageNo,{exact:true})).toBeVisible();
  const previous=host.getByRole('button',{name:'Anterior',exact:true}),next=host.getByRole('button',{name:'Siguiente',exact:true});
  if(pageNo===1)await expect(previous).toBeDisabled();else await expect(previous).toBeEnabled();
  if(pageNo*pageSize>=result.totalCount)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
  return host;
}
async function allWidths(page:Page,content:Locator){
  for(const vp of RESPONSIVE_VIEWPORTS){
    await page.setViewportSize({width:vp.width,height:vp.height});
    await expect(content).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth),{message:'populated geometry '+vp.width}).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
}
async function selectState(page:Page,c:Case,value:string){
  const select=page.locator(c.list).locator('mat-select');
  await select.click();
  await page.getByRole('option',{name:value,exact:true}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
}
async function changeDetail(page:Page,path:string,host:Locator){
  await page.evaluate(next=>{
    history.pushState(history.state,'',next);
    dispatchEvent(new PopStateEvent('popstate',{state:history.state}));
  },path);
  await page.waitForURL(u=>u.pathname===path);
  await expect(host).toHaveAttribute('data-qa-populated-instance','retained');
}
async function heading(host:Locator,c:Case,doc:Document){
  await expect(host.getByRole('heading',{name:c.prefix+number(doc,c),exact:true})).toBeVisible();
  await expect(host.locator('mat-card').first()).toBeVisible();
}
function heldResponse(page:Page,matcher:(u:URL)=>boolean,method:'GET'|'POST'){
  let release!:()=>void,settled!:()=>void,observed=0,problem:unknown;
  let snapshot:unknown;
  const gate=new Promise<void>(r=>{release=r;});
  const done=new Promise<void>(r=>{settled=r;});
  const handler=async(route:Route)=>{
    if(route.request().method()!==method){await route.fallback();return;}
    observed++;
    try{
      const headers=await route.request().allHeaders();
      expect(headers['x-empresa-id']).toBe('1');
      expect(headers.authorization?.startsWith('Bearer ')).toBe(true);
      const actual=await route.fetch({maxRedirects:0,maxRetries:0});
      snapshot=await data<unknown>(actual,'held real local response');
      await gate;
      try{await route.fulfill({response:actual});}
      catch(error){
        // Only a browser-confirmed cancellation of a superseded GET is acceptable.
        if(method!=='GET'||!route.request().failure())throw error;
      }
    }catch(error){problem=error;}
    finally{settled();}
  };
  return {
    async install(){await page.route(matcher,handler);},
    async ready<T>(){
      await expect.poll(()=>snapshot!==undefined||problem!==undefined,{timeout:45000}).toBe(true);
      expect(problem).toBeUndefined();expect(observed).toBe(1);
      return snapshot as T;
    },
    async finish(){
      release();
      if(observed)await done;
      expect(problem).toBeUndefined();
      expect(observed).toBe(1);
    },
    async cleanup(){release();if(observed)await done;await page.unroute(matcher,handler);}
  };
}
async function clickConfirm(page:Page,c:Case,host:Locator){
  const trigger=host.getByRole('button',{name:c.confirmLabel,exact:true});
  await expect(trigger).toBeEnabled();await trigger.click();
  if(c.kind==='invoice'){
    const modal=page.locator('.solqaryn-modal--s');
    await expect(modal.getByRole('heading',{name:'Registrar factura de proveedor',exact:true})).toBeVisible();
    await modal.getByRole('button',{name:'Registrar',exact:true}).click();
  }
}
for(const c of cases){
  test('supplier-populated '+c.slug,async({page})=>{
    test.setTimeout(480000);
    const profile=purchaseUser('Confirmar');
    const ctx=await authenticated(profile,purchasePermissions('Confirmar'));
    try{
      await loginProfile(page,profile);
      await actors(async(admin,foreign)=>{
        const tag=label().toUpperCase(),p=await product(admin,tag);
        const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
        const pageSize=c.kind==='return'?20:10,docs:Document[]=[];
        // Genuine isolated documents, with distinct issue dates for deterministic paging.
        for(let i=0;i<pageSize+2;i++){
          const input=await candidate(admin,c,tag+'-'+String(i).padStart(2,'0'),provider.id,p);
          if(c.kind!=='return')input.body.fechaEmisionUtc=new Date(Date.now()-(pageSize+2-i)*60000).toISOString();
          const doc=await post(admin,c.base,input.body,input.key);
          expect(doc.proveedorId).toBe(provider.id);
          expect(state(doc,c)).toBe('Borrador');
          docs.push(doc);
        }
        const [a,b,curr,confirmedSeed]=docs;
        const confirmed=await post(admin,c.base+'/'+confirmedSeed.id+'/'+c.transition);
        expect(state(confirmed,c)).toBe(c.confirmed);
        const byProvider=async(actor:APIRequestContext)=>data<Paged>(await actor.get(c.base,{params:{proveedorId:provider.id,page:1,pageSize:100},maxRedirects:0}),'independent population read');
        const stored=await byProvider(admin);
        expect(stored.totalCount).toBe(pageSize+2);
        expect(ids(stored.items)).toEqual(ids(docs));
        expect((await byProvider(foreign)).items).toEqual([]);
        const writes=trackWrites(page,[c.base]);
        const filter=c.kind==='return'?{proveedorId:String(provider.id)}:{search:tag};
        const initial=listRequest(page,c,{page:'1'});
        await page.goto(c.base);await browserData<Paged>(await initial,'initial list');
        const host=page.locator(c.list);
        await expect(host.locator('table')).toBeVisible();
        const firstRequest=listRequest(page,c,{...filter,page:'1'});
        if(c.kind==='return'){
          await host.getByRole('spinbutton',{name:'Proveedor ID',exact:true}).fill(String(provider.id));
          await host.getByRole('button',{name:'Aplicar',exact:true}).click();
        }else await host.getByRole('textbox',{name:'Buscar',exact:true}).fill(tag);
        const first=await browserData<Paged>(await firstRequest,'real filtered page 1');
        expect(first.totalCount).toBe(pageSize+2);expect(first.items).toHaveLength(pageSize);
        await rendered(page,c,first,1,pageSize);await allWidths(page,host.locator('table'));
        const secondRequest=listRequest(page,c,{...filter,page:'2'});
        await host.getByRole('button',{name:'Siguiente',exact:true}).click();
        const second=await browserData<Paged>(await secondRequest,'real filtered page 2');
        expect(second.totalCount).toBe(pageSize+2);expect(second.items).toHaveLength(2);
        expect(ids([...first.items,...second.items])).toEqual(ids(docs));
        await rendered(page,c,second,2,pageSize);await allWidths(page,host.locator('table'));
        const back=listRequest(page,c,{...filter,page:'1'});
        await host.getByRole('button',{name:'Anterior',exact:true}).click();
        const returned=await browserData<Paged>(await back,'back to page 1');
        expect(returned.items.map(d=>d.id)).toEqual(first.items.map(d=>d.id));
        await rendered(page,c,returned,1,pageSize);
        // A coherent empty second page must recover page one, without accepting stale rows.
        const vanished=(u:URL)=>local(u)&&u.pathname===c.base&&u.searchParams.get('page')==='2';
        const vanishedHandler=async(route:Route)=>{
          if(route.request().method()!=='GET'){await route.fallback();return;}
          const actual=await route.fetch({maxRedirects:0,maxRetries:0});
          const body=await actual.json();
          expect(body.success).toBe(true);
          await route.fulfill({response:actual,json:{...body,data:{...body.data,items:[],totalCount:pageSize,totalPages:1}}});
        };
        await page.route(vanished,vanishedHandler);
        try{
          const recovered=listRequest(page,c,{...filter,page:'1'});
          await host.getByRole('button',{name:'Siguiente',exact:true}).click();
          await rendered(page,c,await browserData<Paged>(await recovered,'recovered first page'),1,pageSize);
        }finally{await page.unroute(vanished,vanishedHandler);}
        const forward=listRequest(page,c,{...filter,page:'2'});
        await host.getByRole('button',{name:'Siguiente',exact:true}).click();
        await rendered(page,c,await browserData<Paged>(await forward,'page 2 before filter reset'),2,pageSize);
        // A slow draft query is superseded by a registered/confirmed query.
        const slow=heldResponse(page,u=>local(u)&&u.pathname===c.base&&u.searchParams.get('estado')==='Borrador','GET');
        await slow.install();
        try{
          await selectState(page,c,'Borrador');
          const drafts=await slow.ready<Paged>();
          expect(drafts.totalCount).toBe(pageSize+1);
          expect(drafts.items.every(d=>state(d,c)==='Borrador')).toBe(true);
          await expect(host.locator('table')).toHaveCount(0);
          const fast=listRequest(page,c,{...filter,estado:c.confirmed,page:'1'});
          await selectState(page,c,c.confirmed);
          const final=await browserData<Paged>(await fast,'new state filter');
          expect(final.totalCount).toBe(1);expect(ids(final.items)).toEqual([confirmed.id]);
          await rendered(page,c,final,1,pageSize);
          await slow.finish();
          await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
          await rendered(page,c,final,1,pageSize);
        }finally{await slow.cleanup();}
        expect(writes).toEqual([]);
        // Verify same component reuse while an actual older GET remains held.
        const detail=await open(page,c,a);
        await detail.evaluate(el=>el.setAttribute('data-qa-populated-instance','retained'));
        const oldPath=c.base+'/'+b.id,newPath=c.base+'/'+curr.id;
        const older=heldResponse(page,u=>local(u)&&u.pathname===oldPath,'GET');
        await older.install();
        try{
          await changeDetail(page,oldPath,detail);
          expect((await older.ready<Document>()).id).toBe(b.id);
          await expect(detail.locator('mat-card')).toHaveCount(0);
          const newest=response(page,newPath);
          await changeDetail(page,newPath,detail);
          expect((await browserData<Document>(await newest,'new detail')).id).toBe(curr.id);
          await heading(detail,c,curr);
          await older.finish();
          await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
          await heading(detail,c,curr);
          await expect(detail).toHaveAttribute('data-qa-populated-instance','retained');
        }finally{await older.cleanup();}
        await allWidths(page,detail.locator('mat-card').first());
        // Hold a successful mutation response from A, then navigate to B.
        const aPath=c.base+'/'+a.id,backA=response(page,aPath);
        await changeDetail(page,aPath,detail);
        expect((await browserData<Document>(await backA,'draft A')).id).toBe(a.id);
        await heading(detail,c,a);
        const endpoint=aPath+'/'+c.transition;
        const action=heldResponse(page,u=>local(u)&&u.pathname===endpoint,'POST');
        await action.install();
        const beforeB=await read(admin,oldPath);
        try{
          await clickConfirm(page,c,detail);
          const actual=await action.ready<Document>();
          expect(actual.id).toBe(a.id);expect(state(actual,c)).toBe(c.confirmed);
          await expect(detail.getByRole('button',{name:c.confirmLabel,exact:true})).toBeDisabled();
          expect(state(await read(admin,aPath),c)).toBe(c.confirmed);
          const switchB=response(page,oldPath);
          await changeDetail(page,oldPath,detail);
          expect((await browserData<Document>(await switchB,'draft B')).id).toBe(b.id);
          await heading(detail,c,b);
          await action.finish();
          await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
          await heading(detail,c,b);
          await expect(detail.getByRole('button',{name:c.confirmLabel,exact:true})).toBeEnabled();
          expect(await read(admin,oldPath)).toEqual(beforeB);
        }finally{await action.cleanup();}
        // Failure before dispatch: the uncertain-result state must suppress actions
        // and force a real independent read before exposing them again.
        const badPath=oldPath+'/'+c.transition;
        const matchBad=(u:URL)=>local(u)&&u.pathname===badPath;
        const fail=async(route:Route)=>{
          if(route.request().method()!=='POST'){await route.fallback();return;}
          await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA controlled transport',errors:[]})});
        };
        await page.route(matchBad,fail);
        try{
          const rejected=response(page,badPath,'POST');
          await clickConfirm(page,c,detail);
          expect((await rejected).status()).toBe(503);
          await expect(detail.getByRole('alert')).toContainText('No fue posible verificar el resultado de la operación.');
          await expect(detail.locator('mat-card')).toHaveCount(0);
          await expect(detail.getByRole('button',{name:c.confirmLabel,exact:true})).toHaveCount(0);
          expect(await read(admin,oldPath)).toEqual(beforeB);
        }finally{await page.unroute(matchBad,fail);}
        const retry=response(page,oldPath);
        await detail.getByRole('button',{name:'Reintentar',exact:true}).click();
        expect((await browserData<Document>(await retry,'real reconciliation')).id).toBe(b.id);
        await heading(detail,c,b);
        await expect(detail.getByRole('button',{name:c.confirmLabel,exact:true})).toBeEnabled();
        expect(await read(admin,oldPath)).toEqual(beforeB);
        // A successful envelope that returns the previous state is not a confirmed transition.
        const wrongState=async(route:Route)=>{
          if(route.request().method()!=='POST'){await route.fallback();return;}
          await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:true,data:beforeB,message:'',errors:[]})});
        };
        await page.route(matchBad,wrongState);
        try{
          const rejected=response(page,badPath,'POST');
          await clickConfirm(page,c,detail);
          expect((await rejected).status()).toBe(200);
          await expect(detail.getByRole('alert')).toContainText('No fue posible verificar el resultado de la operación.');
          await expect(detail.locator('mat-card')).toHaveCount(0);
          await expect(detail.getByRole('button',{name:c.confirmLabel,exact:true})).toHaveCount(0);
          expect(await read(admin,oldPath)).toEqual(beforeB);
        }finally{await page.unroute(matchBad,wrongState);}
        const retryState=response(page,oldPath);
        await detail.getByRole('button',{name:'Reintentar',exact:true}).click();
        expect((await browserData<Document>(await retryState,'state reconciliation')).id).toBe(b.id);
        await heading(detail,c,b);
        await expect(detail.getByRole('button',{name:c.confirmLabel,exact:true})).toBeEnabled();
        expect(writes).toEqual(['POST '+endpoint,'POST '+badPath,'POST '+badPath]);
        console.log('QA_LOTE16_ESTADO_INCOHERENTE_'+c.slug.toUpperCase()+'=PASS');
        expect((await byProvider(admin)).totalCount).toBe(pageSize+2);
        expect((await byProvider(foreign)).items).toEqual([]);
        expect([403,404]).toContain((await foreign.get(aPath,{maxRedirects:0})).status());
        console.log('QA_SUPPLIER_POPULATED_'+c.slug.toUpperCase()+'=PASS documents='+docs.length+' late_read=PASS late_action=PASS uncertain=PASS');
      });
    }finally{await ctx.dispose();}
  });
}
