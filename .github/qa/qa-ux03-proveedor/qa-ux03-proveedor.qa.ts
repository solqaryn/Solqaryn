import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response, Route } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { ACTIONS,purchaseUser,purchasePermissions } from './qa-purchase-rbac-setup';
import type { Action } from './qa-purchase-rbac-setup';
import { QA_CATALOG_DENIED,QA_CLOSURE_READER } from './qa-closure-reader';

// Supplier document forms, real local fixtures only. All fixture writes are against the disposable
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

type FullDoc = Document & Record<string,unknown>;
const control=(host:Locator,name:string)=>host.locator('[formcontrolname="'+name+'"]');
const submitButton=(host:Locator)=>host.locator('form button[type="submit"]');
const nameOf=(obj:Record<string,unknown>,key:string)=>{
  expect(typeof obj[key]).toBe('string');
  return String(obj[key]);
};
async function choose(page:Page,select:Locator,option:string|RegExp){
  await expect(select).toBeVisible();
  await expect(select).not.toHaveAttribute('aria-disabled','true');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  await page.getByRole('option',{name:option,exact:typeof option==='string'}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
}
function escapeRegex(v:string){return v.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');}
async function lookup(ctx:APIRequestContext,path:string){
  return data<FullDoc>(await ctx.get(path,{maxRedirects:0}),'dependency '+path);
}
async function fill(page:Page,c:Case,admin:APIRequestContext,provider:Document & {nombre?:string},input:Fixture,doc:Document|null,observation:string){
  const editing=!!doc;
  const path=editing?c.base+'/'+doc!.id+'/editar':c.base+'/nueva';
  const pending=editing?response(page,c.base+'/'+doc!.id):null;
  const providerReady=c.kind==='invoice'?response(page,'/proveedores/activos'):null;
  const receiptReady=c.kind==='return'&&!editing?response(page,'/recepciones-compra'):null;
  const invoiceReady=c.kind==='return'&&!editing?response(page,'/facturas-proveedor'):null;
  await page.goto(path);
  const host=page.locator(c.form);
  if(pending)expect((await browserData<Document>(await pending,'editable draft')).id).toBe(doc!.id);
  if(providerReady)await browserData(await providerReady,'provider options');
  if(receiptReady)await browserData(await receiptReady,'receipt options');
  if(invoiceReady)await browserData(await invoiceReady,'invoice options');
  await expect(host.locator('form')).toBeVisible();
  const body=input.body;
  const save=submitButton(host);
  if(c.kind==='invoice'){
    if(!editing){
      const providerName=String(provider.nombre);
      expect(providerName).not.toBe('undefined');
      const orders=response(page,'/ordenes-compra');
      await choose(page,control(host,'proveedorId'),providerName);
      const orderPage=await browserData<{items:FullDoc[]}>(await orders,'provider filtered orders');
      const order=orderPage.items.find(x=>x.id===body.ordenCompraId);
      expect(order).toBeDefined();
      const orderRead=response(page,'/ordenes-compra/'+body.ordenCompraId);
      await choose(page,control(host,'ordenCompraId'),nameOf(order!,'numeroOrden'));
      expect((await browserData<Document>(await orderRead,'order lines')).id).toBe(body.ordenCompraId);
      await expect(control(host,'cantidadFacturada')).toHaveValue('4');
    }else{
      // The API canonicalizes document numbers on create and update.
      const canonical=String(body.numeroFactura).trim().toUpperCase();
      expect(doc!.numeroFactura).toBe(canonical);
      await expect(control(host,'numeroFactura')).toHaveValue(canonical);
      await expect(control(host,'cantidadFacturada')).toHaveValue('4');
    }
    const numberField=control(host,'numeroFactura');
    await numberField.fill('');
    await save.click();
    await expect(page.getByText('Complete los datos requeridos.',{exact:true})).toBeVisible();
    await numberField.fill(String(body.numeroFactura));
    await control(host,'fechaEmisionUtc').fill(String(body.fechaEmisionUtc).slice(0,10));
    await expect(control(host,'precioUnitario')).toHaveValue('100');
  }else if(c.kind==='return'){
    if(!editing){
      const receipt=await lookup(admin,'/recepciones-compra/'+body.recepcionCompraId);
      const invoice=await lookup(admin,'/facturas-proveedor/'+body.facturaProveedorId);
      const linesReady=response(page,'/recepciones-compra/'+body.recepcionCompraId);
      await choose(page,control(host,'recepcionCompraId'),new RegExp('^'+escapeRegex(nameOf(receipt,'numeroRecepcion'))+' — '));
      expect((await browserData<Document>(await linesReady,'receipt lines')).id).toBe(body.recepcionCompraId);
      await expect(control(host,'cantidad')).toHaveValue('0');
      await choose(page,control(host,'facturaProveedorId'),new RegExp('^'+escapeRegex(nameOf(invoice,'numeroFactura'))+' — '));
    }else await expect(control(host,'cantidad')).toHaveValue('1');
    await control(host,'motivo').fill(String(body.motivo));
    const quantity=control(host,'cantidad');
    await quantity.fill('0');await expect(save).toBeDisabled();
    await quantity.fill('5');await expect(save).toBeDisabled();
    await quantity.fill('1');
  }else{
    if(editing){
      // Assert the exact persisted canonical number before touching the field.
      const canonical=String(body.numeroNotaCredito).trim().toUpperCase();
      expect(doc!.numeroNotaCredito).toBe(canonical);
      await expect(control(host,'numeroNotaCredito')).toHaveValue(canonical);
      await expect(control(host,'subtotalCredito')).toHaveValue('100');
      await expect(control(host,'facturaProveedorId')).toHaveCount(0);
      await expect(control(host,'devolucionProveedorId')).toHaveCount(0);
    }else{
      await control(host,'facturaProveedorId').fill(String(body.facturaProveedorId));
      await control(host,'devolucionProveedorId').fill(String(body.devolucionProveedorId));
    }
    const numberField=control(host,'numeroNotaCredito');
    await numberField.fill('');
    await save.click();
    await expect(page.getByText('Complete los datos requeridos.',{exact:true})).toBeVisible();
    await numberField.fill(String(body.numeroNotaCredito));
    await control(host,'fechaEmisionUtc').fill(String(body.fechaEmisionUtc).slice(0,10));
    await control(host,'motivo').fill(String(body.motivo));
    await control(host,'subtotalCredito').fill('100');
    await control(host,'impuestoCredito').fill('0');
  }
  await control(host,'observaciones').fill(observation);
  await expect(control(host,'observaciones')).toHaveValue(observation);
  await expect(save).toBeEnabled();
  return host;
}
async function geometryForm(page:Page,host:Locator){
  for(const v of RESPONSIVE_VIEWPORTS){
    await page.setViewportSize({width:v.width,height:v.height});
    await expect(host.locator('form')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth),{message:'form geometry '+v.width}).toBeLessThanOrEqual(2);
    await expect(submitButton(host)).toBeVisible();
  }
  await page.setViewportSize({width:1280,height:900});
}
async function saveWithGate(page:Page,c:Case,host:Locator,endpoint:string,method:'POST'|'PUT',reject:boolean|'envelope',writes:string[],expected:Record<string,unknown>){
  let release!:()=>void,seen=0;
  const gate=new Promise<void>(r=>{release=r;});
  const matches=(u:URL)=>local(u)&&u.pathname===endpoint;
  const message=reject==='envelope'?'Rechazo de negocio controlado del documento.':'Indisponibilidad controlada del documento.';
  const handler=async(route:Route)=>{
    if(route.request().method()!==method){await route.continue();return;}
    seen++;
    await gate;
    if(reject)await route.fulfill({status:reject==='envelope'?200:503,contentType:'application/json',
      headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
      body:JSON.stringify({success:false,data:null,message,errors:[]})});
    else await route.continue();
  };
  const prior=writes.length;
  await page.route(matches,handler);
  try{
    const pending=response(page,endpoint,method);
    const alerta=page.locator('app-alert-dialog');
    const titulo=method==='POST'?'Confirmar creación':'Confirmar actualización';
    const anterior=await control(host,'observaciones').inputValue();
    await submitButton(host).click();
    await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
    expect(seen).toBe(0);expect(writes).toHaveLength(prior);
    await expect(submitButton(host)).toBeDisabled();
    await host.locator('form').evaluate(el=>(el as HTMLFormElement).requestSubmit());
    expect(seen).toBe(0);
    await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(alerta).toHaveCount(0);await expect(submitButton(host)).toBeEnabled();
    await expect(control(host,'observaciones')).toHaveValue(anterior);
    expect(seen).toBe(0);expect(writes).toHaveLength(prior);
    await submitButton(host).click();
    await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
    expect(seen).toBe(0);
    await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
    await expect.poll(()=>seen).toBe(1);
    await expect(submitButton(host)).toBeDisabled();
    // A second native submit event must be rejected by the handler itself;
    // disabled-button styling alone is not an adequate concurrency guard.
    await host.locator('form').evaluate(el=>(el as HTMLFormElement).requestSubmit());
    release();
    const r=await pending;
    expect(r.request().postDataJSON()).toMatchObject(expected);
    if(c.kind==='return'&&method==='POST')expect((await r.request().allHeaders())['idempotency-key']).toBeTruthy();
    if(reject){
      expect(r.status()).toBe(reject==='envelope'?200:503);
      if(c.kind==='invoice')await expect(host.getByTestId('factura-proveedor-error-guardado')).toHaveText(message);
      else if(c.kind==='return')await expect(host.getByTestId('devolucion-form-error').locator('span')).toHaveText(method==='POST'?'El servidor rechazó el alta de la devolución.':'El servidor rechazó la edición de la devolución.');
      else if(c.kind==='note')await expect(host.getByTestId('nota-proveedor-error-guardado')).toHaveText('El servidor rechazó el guardado de la nota.');
      else await expect(page.getByText(message,{exact:true})).toBeVisible();
      await expect(submitButton(host)).toBeEnabled();
      expect(writes.slice(prior)).toEqual([method+' '+endpoint]);
      expect(seen).toBe(1);
      return null;
    }
    expect(r.status()).toBe(method==='POST'?201:200);
    const result=await browserData<Document>(r,'persisted UI save');
    await page.waitForURL(u=>u.pathname===c.base+'/'+result.id);
    await expect(page.locator(c.detail).getByRole('heading',{name:c.prefix+number(result,c),exact:true})).toBeVisible();
    expect(writes.slice(prior)).toEqual([method+' '+endpoint]);
    expect(seen).toBe(1);
    return result;
  }finally{release();await page.unroute(matches,handler);}
}
for(const c of cases){
  for(const action of ['Crear','Editar'] as const){
    test('supplier-form '+c.slug+' '+action,async({page})=>{
      test.setTimeout(240000);
      const user=purchaseUser(action);
      const ctx=await authenticated(user,purchasePermissions(action));
      try{
        await loginProfile(page,user);
        await actors(async(admin,foreign)=>{
          const tag=label(),p=await product(admin,tag);
          const provider=await data<FullDoc>(await admin.post('/proveedores',{data:{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'},maxRedirects:0}),'provider');
          const input=await candidate(admin,c,tag,provider.id,p);
          const draft=action==='Editar'?await post(admin,c.base,input.body,input.key):null;
          const endpoint=draft?c.base+'/'+draft.id:c.base,method=draft?'PUT':'POST';
          const before=draft?await read(admin,endpoint):null;
          const list=async(actor:APIRequestContext)=>data<{items:Document[];totalCount:number}>(await actor.get(c.base,{params:{proveedorId:provider.id,page:1,pageSize:10},maxRedirects:0}),'document count');
          const prior=await list(admin);
          expect(prior.totalCount).toBe(draft?1:0);
          const writes=trackWrites(page,[c.base]),observation=tag+' UI FINAL';
          // Cancel a populated form; no business write and no changes in MySQL.
          let host=await fill(page,c,admin,provider,input,draft,tag+' CANCELADA');
          await host.getByRole(c.kind==='invoice'?'link':'button',{name:'Cancelar',exact:true}).click();
          await page.waitForURL(u=>u.pathname===c.base);
          expect(writes).toEqual([]);expect(await list(admin)).toEqual(prior);
          if(before)expect(await read(admin,endpoint)).toEqual(before);
          // Reopen, verify the exact input, rejection before dispatch, then a real save.
          host=await fill(page,c,admin,provider,input,draft,observation);
          await geometryForm(page,host);
          expect(writes).toEqual([]);
          let expected:Record<string,unknown>;
          if(c.kind==='invoice')expected={proveedorId:provider.id,ordenCompraId:input.body.ordenCompraId,numeroFactura:input.body.numeroFactura,moneda:'HNL',detalles:input.body.detalles,observaciones:observation};
          else if(c.kind==='return')expected={motivo:input.body.motivo,detalles:input.body.detalles,observaciones:observation,...(!draft?{recepcionCompraId:input.body.recepcionCompraId,facturaProveedorId:input.body.facturaProveedorId}:{})};
          else expected={numeroNotaCredito:input.body.numeroNotaCredito,motivo:input.body.motivo,moneda:'HNL',subtotalCredito:100,impuestoCredito:0,observaciones:observation,...(!draft?{facturaProveedorId:input.body.facturaProveedorId,devolucionProveedorId:input.body.devolucionProveedorId}:{})};
          expect(await saveWithGate(page,c,host,endpoint,method,c.kind==='invoice'?true:'envelope',writes,expected)).toBeNull();
          await expect(control(host,'observaciones')).toHaveValue(observation);
          expect(await list(admin)).toEqual(prior);
          if(before)expect(await read(admin,endpoint)).toEqual(before);
          if(c.kind==='invoice'){
            expect(await saveWithGate(page,c,host,endpoint,method,'envelope',writes,expected)).toBeNull();
            await expect(control(host,'observaciones')).toHaveValue(observation);
            expect(await list(admin)).toEqual(prior);
            if(before)expect(await read(admin,endpoint)).toEqual(before);
          }
          const saved=await saveWithGate(page,c,host,endpoint,method,false,writes,expected);
          expect(saved).not.toBeNull();
          const actual=await read(admin,c.base+'/'+saved!.id);
          expect(actual.proveedorId).toBe(provider.id);expect(state(actual,c)).toBe('Borrador');
          expect(actual.observaciones).toBe(observation);
          if(draft)expect(actual.id).toBe(draft.id);
          if(draft&&(c.kind==='invoice'||c.kind==='note')){
            // The PUT still sends the original mixed-case input. Verify the
            // real API response and independent readback use the canonical value.
            const canonical=String(input.body[c.field]).trim().toUpperCase();
            expect(saved![c.field]).toBe(canonical);
            expect(actual[c.field]).toBe(canonical);
          }
          if(c.kind==='invoice')expect(actual.total).toBe(400);
          else expect(actual.totalCredito).toBe(100);
          expect((await list(admin)).totalCount).toBe(prior.totalCount+(draft?0:1));
          expect([403,404]).toContain((await foreign.get(c.base+'/'+actual.id,{maxRedirects:0})).status());
          if(c.kind==='return' && draft){
            const blocked=await foreign.put(c.base+'/'+actual.id,{data:expected,maxRedirects:0});
            expect(blocked.status()).toBe(400);
            expect(await blocked.json()).toMatchObject({success:false,message:'La devolución a proveedor indicada no existe.'});
            expect(await read(admin,c.base+'/'+actual.id)).toEqual(actual);
          }
          if(c.kind==='note' && draft){
            const approvedBody={...expected,fechaEmisionUtc:String(input.body.fechaEmisionUtc).slice(0,10)+'T00:00:00.000Z',referenciaFiscal:null};
            const blocked=await foreign.put(c.base+'/'+actual.id,{data:approvedBody,maxRedirects:0});
            expect(blocked.status()).toBe(404);
            expect(await blocked.json()).toMatchObject({status:404,detail:'Nota de crédito de proveedor no encontrada.'});
            expect(await read(admin,c.base+'/'+actual.id)).toEqual(actual);
          }
          expect((await list(foreign)).items).toEqual([]);
          expect(writes).toEqual(Array(c.kind==='invoice'?3:2).fill(method+' '+endpoint));
          // Reload the newly saved record, no synthetic response.
          const reread=response(page,c.base+'/'+actual.id);await page.reload();
          expect((await browserData<Document>(await reread,'reload persisted detail')).id).toBe(actual.id);
          await expect(page.locator(c.detail).getByRole('heading',{name:c.prefix+number(actual,c),exact:true})).toBeVisible();
          console.log('QA_SUPPLIER_FORM_'+c.slug.toUpperCase()+'_'+action.toUpperCase()+'=PASS');
        });
      }finally{await ctx.dispose();}
    });
  }
  test('supplier-form '+c.slug+' Identificador',async({page})=>{
    test.setTimeout(120000);
    const user=purchaseUser('Editar'),ctx=await authenticated(user,purchasePermissions('Editar'));
    try{
      await loginProfile(page,user);
      const writes=trackWrites(page,[c.base]),reads:string[]=[];
      page.on('request',r=>{const u=new URL(r.url());if(local(u)&&r.method()==='GET'&&u.pathname.startsWith(c.base+'/'))reads.push(u.pathname);});
      for(const invalid of ['0','abc','2147483648']){
        await page.goto(c.base+'/'+invalid+'/editar');
        await page.waitForURL(u=>u.pathname===c.base);
        await expect(page.locator(c.form)).toHaveCount(0);
        expect(reads).not.toContain(c.base+'/'+invalid);
        expect(writes).toEqual([]);
      }
      const missing=c.base+'/2147483647';
      const pending=response(page,missing);await page.goto(missing+'/editar');
      expect((await pending).status()).toBe(404);
      if(c.kind==='return'){
        const host=page.locator(c.form);
        await expect(host.getByRole('alert')).toContainText('No fue posible cargar la devolución.');
        await expect(submitButton(host)).toBeDisabled();
      }else if(c.kind==='note'){
        const host=page.locator(c.form);
        await expect(page).toHaveURL(u=>u.pathname===missing+'/editar');
        await expect(host.getByTestId('nota-proveedor-error-guardado')).toHaveText('No fue posible cargar la nota.');
        await expect(submitButton(host)).toBeDisabled();
      }else{
        await page.waitForURL(u=>u.pathname===c.base);
        await expect(page.locator(c.form)).toHaveCount(0);
      }
      expect(writes).toEqual([]);
      console.log('QA_SUPPLIER_FORM_'+c.slug.toUpperCase()+'_IDENTIFICADOR=PASS');
    }finally{await ctx.dispose();}
  });
}

test('supplier-form facturas Dependencia vigente',async({page})=>{
  test.setTimeout(180000);
  const c=cases.find(x=>x.kind==='invoice')!;
  const user=purchaseUser('Crear'), ctx=await authenticated(user,purchasePermissions('Crear'));
  try {
    await loginProfile(page,user);
    await actors(async(admin)=>{
      const tag=label(), productRow=await product(admin,tag);
      const first=await data<FullDoc>(await admin.post('/proveedores',{data:{nombre:tag+'-A',correo:'primero@example.invalid'},maxRedirects:0}),'first provider');
      const second=await data<FullDoc>(await admin.post('/proveedores',{data:{nombre:tag+'-B',correo:'segundo@example.invalid'},maxRedirects:0}),'second provider');
      const firstDoc=await candidate(admin,c,tag+'-A',first.id,productRow);
      const secondDoc=await candidate(admin,c,tag+'-B',second.id,productRow);
      const firstOrder=await lookup(admin,'/ordenes-compra/'+firstDoc.body.ordenCompraId);
      const secondOrder=await lookup(admin,'/ordenes-compra/'+secondDoc.body.ordenCompraId);
      const target=(u:URL)=>local(u)&&u.pathname==='/ordenes-compra'&&u.searchParams.get('proveedorId')===String(first.id);
      let unblock!:()=>void;const gate=new Promise<void>(resolve=>unblock=resolve);
      let reached=false;
      await page.route(target,async route=>{
        const result=await route.fetch({maxRedirects:0});
        reached=true;await gate;
        await route.fulfill({response:result});
      });
      try {
        const providerReady=response(page,'/proveedores/activos');
        await page.goto(c.base+'/nueva');
        await browserData(await providerReady,'provider catalog');
        const host=page.locator(c.form),supplier=control(host,'proveedorId'),order=control(host,'ordenCompraId');
        const writes=trackWrites(page,[c.base]);
        const late=page.waitForResponse(r=>target(new URL(r.url()))&&r.request().method()==='GET');
        await choose(page,supplier,String(first.nombre));await expect.poll(()=>reached).toBe(true);
        const ready=page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname==='/ordenes-compra'&&u.searchParams.get('proveedorId')===String(second.id)&&r.request().method()==='GET';});
        await choose(page,supplier,String(second.nombre));await browserData(await ready,'selected provider orders');
        unblock();await browserData(await late,'outdated provider orders');
        await order.locator('.mat-mdc-select-arrow-wrapper').click();
        await expect(page.getByRole('option',{name:String(secondOrder.numeroOrden),exact:true})).toBeVisible();
        await expect(page.getByRole('option',{name:String(firstOrder.numeroOrden),exact:true})).toHaveCount(0);
        await page.keyboard.press('Escape');
        expect(writes).toEqual([]);
      } finally {unblock();await page.unroute(target);}
    });
  } finally {await ctx.dispose();}
});

test('supplier-form devoluciones Respuesta perdida tras alta persistida',async({page})=>{
  test.setTimeout(240000);
  const c=cases.find(x=>x.kind==='return')!;
  const user=purchaseUser('Crear');
  await loginProfile(page,user);
  await actors(async(admin,foreign)=>{
    const tag=label(), p=await product(admin,tag);
    const provider=await data<FullDoc>(await admin.post('/proveedores',{data:{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'},maxRedirects:0}),'provider');
    const input=await candidate(admin,c,tag,provider.id,p);
    const host=await fill(page,c,admin,provider,input,null,tag+' IDEMPOTENTE');
    const endpoint=c.base;
    const target=(u:URL)=>local(u)&&u.pathname===endpoint;
    const attempts:{key:string;body:unknown}[]=[];
    let first:Document|null=null;
    const handle=async(route:Route)=>{
      if(route.request().method()!=='POST'){await route.continue();return;}
      const h=await route.request().allHeaders();
      expect(h['x-empresa-id']).toBe('1');
      expect(h['idempotency-key']).toBeTruthy();
      attempts.push({key:h['idempotency-key'],body:route.request().postDataJSON()});
      if(attempts.length===1){
        const result=await route.fetch({maxRedirects:0});
        expect(result.status()).toBe(201);
        first=await data<Document>(result,'actual first create');
        await route.abort('failed');
        return;
      }
      await route.continue();
    };
    await page.route(target,handle);
    try{
      await submitButton(host).click();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar',exact:true}).click();
      await expect(host.getByTestId('devolucion-form-error')).toContainText('No se confirmó el guardado');
      expect(first).not.toBeNull();
      const firstId=(first as unknown as Document).id;
      const before=await read(admin,endpoint+'/'+firstId);
      expect(before.observaciones).toBe(tag+' IDEMPOTENTE');
      await control(host,'motivo').fill(tag+' otro');
      await submitButton(host).click();
      await expect(host.getByTestId('devolucion-form-error')).toContainText('Hay un envío sin confirmar');
      expect(attempts).toHaveLength(1);
      await control(host,'motivo').fill(String(input.body.motivo));
      const replay=response(page,endpoint,'POST');
      await submitButton(host).click();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar',exact:true}).click();
      expect((await browserData<Document>(await replay,'replayed save')).id).toBe(firstId);
      await page.waitForURL(u=>u.pathname===endpoint+'/'+firstId);
      expect(attempts).toHaveLength(2);expect(attempts[1]).toEqual(attempts[0]);
      const count=await data<{totalCount:number}>(await admin.get(endpoint,{params:{proveedorId:provider.id,page:1,pageSize:10},maxRedirects:0}),'return count');
      expect(count.totalCount).toBe(1);
      expect(await read(admin,endpoint+'/'+firstId)).toEqual(before);
      expect([403,404]).toContain((await foreign.get(endpoint+'/'+firstId,{maxRedirects:0})).status());
    }finally{await page.unroute(target,handle);}
  });
});

test('supplier-form notas Respuesta perdida tras alta persistida',async({page})=>{
  test.setTimeout(240000);
  const c=cases.find(x=>x.kind==='note')!;
  await loginProfile(page,purchaseUser('Crear'));
  await actors(async(admin,foreign)=>{
    const tag=label(),p=await product(admin,tag);
    const provider=await data<FullDoc>(await admin.post('/proveedores',{data:{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'},maxRedirects:0}),'provider');
    const input=await candidate(admin,c,tag,provider.id,p);
    const host=await fill(page,c,admin,provider,input,null,tag+' IDEMPOTENTE');
    const endpoint=c.base,target=(u:URL)=>local(u)&&u.pathname===endpoint;
    const attempts:unknown[]=[];
    let firstId=0;
    const handle=async(route:Route)=>{
      if(route.request().method()!=='POST'){await route.continue();return;}
      const h=await route.request().allHeaders();
      expect(h['x-empresa-id']).toBe('1');
      attempts.push(route.request().postDataJSON());
      if(attempts.length===1){
        const result=await route.fetch({maxRedirects:0});
        expect(result.status()).toBe(201);
        firstId=(await data<Document>(result,'actual first create')).id;
        await route.abort('failed');
        return;
      }
      await route.continue();
    };
    await page.route(target,handle);
    try{
      await submitButton(host).click();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar',exact:true}).click();
      await expect(host.getByTestId('nota-proveedor-error-guardado')).toContainText('No se confirmó el alta');
      expect(firstId).toBeGreaterThan(0);
      const before=await read(admin,endpoint+'/'+firstId);
      expect(before.observaciones).toBe(tag+' IDEMPOTENTE');
      await control(host,'motivo').fill(tag+' otro');
      await submitButton(host).click();
      await expect(host.getByTestId('nota-proveedor-error-guardado')).toContainText('Hay un envío pendiente');
      expect(attempts).toHaveLength(1);
      await control(host,'motivo').fill(String(input.body.motivo));
      const replay=response(page,endpoint,'POST');
      await submitButton(host).click();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar',exact:true}).click();
      expect((await browserData<Document>(await replay,'replayed save')).id).toBe(firstId);
      await page.waitForURL(u=>u.pathname===endpoint+'/'+firstId);
      expect(attempts).toHaveLength(2);expect(attempts[1]).toEqual(attempts[0]);
      const count=await data<{totalCount:number}>(await admin.get(endpoint,{params:{proveedorId:provider.id,page:1,pageSize:10},maxRedirects:0}),'note count');
      expect(count.totalCount).toBe(1);
      expect(await read(admin,endpoint+'/'+firstId)).toEqual(before);
      expect([403,404]).toContain((await foreign.get(endpoint+'/'+firstId,{maxRedirects:0})).status());
    }finally{await page.unroute(target,handle);}
  });
});
