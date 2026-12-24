import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response, Route } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { ACTIONS,purchaseUser,purchasePermissions } from './qa-receipt-setup';
import type { Action } from './qa-receipt-setup';
import { QA_CATALOG_DENIED,QA_CLOSURE_READER } from './qa-closure-reader';

// Receipt RBAC and actual receipt lifecycle scenarios only. All fixture writes are against the disposable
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

const base='/recepciones-compra';
const listSelector='app-recepciones-compra-shell',detailSelector='app-recepcion-compra-detail',formSelector='app-recepcion-compra-form';
type Receipt={id:number;ordenCompraId:number;numeroRecepcion:string;estado:number|string;observaciones?:string;motivoAnulacion?:string;fechaRecepcionUtc?:string|null;fechaAnulacionUtc?:string|null;cantidadAceptadaTotal:number;detalles:{id:number;ordenCompraDetalleId:number;almacenId:number;cantidadRecibida:number;cantidadAceptada:number}[]};
type Order={id:number;numeroOrden:string;proveedorNombre:string;estado:number|string;detalles:{id:number}[]};
type Saldo={ordenCompraId:number;lineas:{ordenCompraDetalleId:number;cantidadPendiente:number;cantidadAceptadaAcumulada:number}[]};
type PageData={items:Receipt[];totalCount:number};
type Warehouse={id:number;codigo:string;nombre:string};
type Input={ordenCompraId:number;observaciones:string;detalles:{ordenCompraDetalleId:number;almacenId:number;ubicacionAlmacenId:null;cantidadRecibida:number;cantidadDanada:number;cantidadFaltante:number;cantidadSobrante:number}[]};
function receiptState(r:Receipt){return typeof r.estado==='number'?['','Borrador','Recibida','Anulada'][r.estado]:r.estado;}
async function readReceipt(actor:APIRequestContext,id:number){return data<Receipt>(await actor.get(base+'/'+id,{maxRedirects:0}),'persisted receipt');}
async function receiptPost(actor:APIRequestContext,path:string,body?:unknown,key?:string){return data<Receipt>(await actor.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),'real receipt '+path);}
async function receipts(actor:APIRequestContext,order:number){return data<PageData>(await actor.get(base,{params:{ordenCompraId:order,page:1,pageSize:20},maxRedirects:0}),'order receipts');}
async function saldo(actor:APIRequestContext,id:number){return data<Saldo>(await actor.get(base+'/ordenes/'+id+'/saldo',{maxRedirects:0}),'actual order balance');}
async function candidateReceipt(admin:APIRequestContext,tag:string,proveedorId:number,p:Awaited<ReturnType<typeof product>>){
  const o=await data<Order>(await admin.post('/ordenes-compra',{data:{
    proveedorId,moneda:'HNL',observaciones:tag,fechaEsperadaUtc:new Date(Date.now()+7*86400000).toISOString(),
    detalles:[{productoId:p.productoId,productoVarianteId:p.productoVarianteId,cantidadOrdenada:4,precioUnitario:100,descuento:0,impuesto:0}]
  },headers:{'Idempotency-Key':tag+'-OC'},maxRedirects:0}),'actual order');
  await data<Order>(await admin.post('/ordenes-compra/'+o.id+'/enviar-aprobacion',{maxRedirects:0}),'submitted order');
  const approved=await data<Order>(await admin.post('/ordenes-compra/'+o.id+'/aprobar',{maxRedirects:0}),'approved order');
  expect([3,'Aprobada']).toContain(approved.estado);expect(approved.detalles).toHaveLength(1);
  const input:Input={ordenCompraId:o.id,observaciones:tag,detalles:[{ordenCompraDetalleId:approved.detalles[0].id,almacenId:p.almacenId,ubicacionAlmacenId:null,cantidadRecibida:4,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]};
  return {order:approved,input,key:tag+'-RC'};
}
function response(page:Page,path:string,method='GET'){
  return page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname===path&&r.request().method()===method;},{timeout:30000});
}
async function heading(host:Locator,doc:Receipt){
  await expect(host.getByRole('heading',{name:'Detalle de recepción',exact:true})).toBeVisible();
  await expect(host.locator('.page-header strong')).toHaveText(doc.numeroRecepcion);
  await expect(host.locator('strong.status')).toHaveText(receiptState(doc));
  await expect(host.locator('tbody tr')).toHaveCount(doc.detalles.length);
}
async function open(page:Page,doc:Receipt){
  const path=base+'/'+doc.id,pending=response(page,path);
  await page.goto(path);
  const loaded=await browserData<Receipt>(await pending,'actual receipt detail');
  expect(loaded.id).toBe(doc.id);
  const host=page.locator(detailSelector);
  await heading(host,doc);
  return host;
}
async function change(page:Page,path:string,host:Locator){
  await page.evaluate(next=>{history.pushState(history.state,'',next);dispatchEvent(new PopStateEvent('popstate',{state:history.state}));},path);
  await page.waitForURL(u=>u.pathname===path);
  await expect(host).toHaveAttribute('data-qa-receipt-instance','retained');
}
async function allWidths(page:Page,content:Locator){
  for(const vp of RESPONSIVE_VIEWPORTS){
    await page.setViewportSize({width:vp.width,height:vp.height});
    await expect(content).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth),{message:'receipt geometry '+vp.width}).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
}
async function selectOption(page:Page,select:Locator,label:string){
  await expect(select).toBeVisible();
  await select.click();
  await page.getByRole('option',{name:label,exact:true}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
}
async function prepareForm(page:Page,ctx:APIRequestContext,candidate:Awaited<ReturnType<typeof candidateReceipt>>){
  const orders=response(page,'/ordenes-compra'),warehouses=response(page,'/almacenes/activos');
  await page.goto(base+'/nueva');
  const found=await browserData<{items:Order[]}>(await orders,'actual approved orders');
  const warehousesData=await browserData<Warehouse[]>(await warehouses,'authorized warehouse dependency');
  const order=found.items.find(o=>o.id===candidate.order.id);
  const warehouse=warehousesData.find(w=>w.id===candidate.input.detalles[0].almacenId);
  expect(order).toBeDefined();expect(warehouse).toBeDefined();
  const host=page.locator(formSelector),save=host.getByTestId('guardar-recepcion');
  await expect(host.locator('form')).toBeVisible();
  const pending=response(page,base+'/ordenes/'+candidate.order.id+'/saldo');
  await selectOption(page,host.getByTestId('orden-compra-select'),order!.numeroOrden+' — '+order!.proveedorNombre);
  const balance=await browserData<Saldo>(await pending,'actual selected order balance');
  expect(balance.ordenCompraId).toBe(order!.id);expect(balance.lineas[0].cantidadPendiente).toBe(4);
  await selectOption(page,host.getByTestId('almacen-0'),warehouse!.codigo+' — '+warehouse!.nombre);
  await host.locator('[formcontrolname="observaciones"]').fill(candidate.input.observaciones);
  const quantity=host.getByTestId('recibida-0');
  await quantity.fill('5');await expect(save).toBeDisabled();
  await expect(host.getByRole('alert')).toContainText('supera el saldo pendiente');
  await quantity.fill('4');await expect(save).toBeEnabled();
  expect((await saldo(ctx,order!.id)).lineas[0].cantidadPendiente).toBe(4);
  return host;
}
async function createWithLostResponse(page:Page,ctx:APIRequestContext,admin:APIRequestContext,candidate:Awaited<ReturnType<typeof candidateReceipt>>,writes:string[]){
  let host=await prepareForm(page,ctx,candidate);
  await host.getByRole('button',{name:'Cancelar',exact:true}).click();await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await page.waitForURL(u=>u.pathname===base);expect(writes).toEqual([]);
  expect((await receipts(admin,candidate.order.id)).totalCount).toBe(0);
  host=await prepareForm(page,ctx,candidate);
  await allWidths(page,host.locator('form'));
  const matcher=(u:URL)=>local(u)&&u.pathname===base;
  let originalKey='',created:Receipt|undefined,problem:unknown,release!:()=>void,settle!:()=>void;
  const gate=new Promise<void>(r=>{release=r;}),done=new Promise<void>(r=>{settle=r;});
  let attempts=0;
  const intercept=async(route:Route)=>{
    if(route.request().method()!=='POST'){await route.fallback();return;}
    attempts++;
    try{
      const h=await route.request().allHeaders();
      expect(h['x-empresa-id']).toBe('1');originalKey=h['idempotency-key'];
      expect(originalKey).toBeTruthy();
      expect(route.request().postDataJSON()).toMatchObject(candidate.input);
      const actual=await route.fetch({maxRedirects:0,maxRetries:0});
      expect(actual.status()).toBe(201);
      created=await data<Receipt>(actual,'committed before response loss');
      await gate;
      // A real committed response is hidden only from the browser. No second
      // server-side create is performed by the interception.
      await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA respuesta perdida',errors:[]})});
    }catch(error){problem=error;await route.abort().catch(()=>{});}
    finally{settle();}
  };
  await page.route(matcher,intercept);
  try{
    const rejected=response(page,base,'POST');
    const alerta=page.locator('app-alert-dialog');
    const guardar=host.getByTestId('guardar-recepcion');
    await guardar.click();await expect(alerta.getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
    expect(attempts).toBe(0);expect(writes).toEqual([]);await expect(guardar).toBeDisabled();
    await host.locator('form').evaluate(el=>(el as HTMLFormElement).requestSubmit());
    expect(attempts).toBe(0);
    await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(alerta).toHaveCount(0);await expect(guardar).toBeEnabled();
    expect((await receipts(admin,candidate.order.id)).totalCount).toBe(0);expect(writes).toEqual([]);
    await expect(host.getByTestId('recibida-0')).toHaveValue('4');
    await guardar.click();await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
    await expect.poll(()=>created!==undefined||problem!==undefined,{timeout:45000}).toBe(true);
    expect(problem).toBeUndefined();expect(attempts).toBe(1);
    await expect(host.getByTestId('guardar-recepcion')).toBeDisabled();
    await expect(host.getByTestId('orden-compra-select')).toHaveAttribute('aria-disabled','true');
    const saved=await receipts(admin,candidate.order.id);
    expect(saved.totalCount).toBe(1);expect(saved.items[0].id).toBe(created!.id);
    release();expect((await rejected).status()).toBe(503);
    await expect(host.getByRole('alert')).toContainText('No fue posible guardar la recepción de compra.');
    await expect(host.getByTestId('guardar-recepcion')).toBeEnabled();
    await expect(host.getByTestId('recibida-0')).toHaveValue('4');
    await expect(host.locator('[formcontrolname="observaciones"]')).toHaveValue(candidate.input.observaciones);
  }finally{release();if(attempts)await done;await page.unroute(matcher,intercept);}
  const retry=response(page,base,'POST');await host.getByTestId('guardar-recepcion').click();
  await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Confirmar creación',exact:true})).toBeVisible();
  expect(writes).toEqual(['POST '+base]);
  await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar',exact:true}).click();
  const replay=await retry;
  expect(replay.status()).toBe(201);
  expect((await replay.request().allHeaders())['idempotency-key']).toBe(originalKey);
  expect(replay.request().postDataJSON()).toMatchObject(candidate.input);
  const result=await browserData<Receipt>(replay,'idempotent replay');
  expect(result.id).toBe(created!.id);
  await page.waitForURL(u=>u.pathname===base+'/'+result.id);
  await heading(page.locator(detailSelector),result);
  expect((await receipts(admin,candidate.order.id)).totalCount).toBe(1);
  expect(receiptState(await readReceipt(admin,result.id))).toBe('Borrador');
  expect((await saldo(admin,candidate.order.id)).lineas[0].cantidadPendiente).toBe(4);
  expect(writes).toEqual(['POST '+base,'POST '+base]);
  return result;
}
async function clickConfirm(page:Page){
  await page.getByTestId('confirmar-recepcion').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('Confirmar recepción');
  return dialog;
}
async function confirmRace(page:Page,admin:APIRequestContext,a:Receipt,b:Receipt,c:Receipt,writes:string[]){
  const aPath=base+'/'+a.id,bPath=base+'/'+b.id,cPath=base+'/'+c.id;
  const host=await open(page,a);
  await host.evaluate(el=>el.setAttribute('data-qa-receipt-instance','retained'));
  // An older real GET cannot repopulate a component reused for a new id.
  const slow=heldResponse(page,u=>local(u)&&u.pathname===bPath,'GET');
  await slow.install();
  try{
    await change(page,bPath,host);
    expect((await slow.ready<Receipt>()).id).toBe(b.id);
    await expect(host.locator('.summary-grid')).toHaveCount(0);
    const latest=response(page,cPath);await change(page,cPath,host);
    expect((await browserData<Receipt>(await latest,'newer receipt')).id).toBe(c.id);
    await heading(host,c);
    await slow.finish();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await heading(host,c);
  }finally{await slow.cleanup();}
  await allWidths(page,host.locator('.summary-grid'));
  const first=response(page,aPath);await change(page,aPath,host);
  await browserData<Receipt>(await first,'return A');await heading(host,a);
  const dialog=await clickConfirm(page);
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(dialog).toHaveCount(0);await expect(page.getByTestId('confirmar-recepcion')).toBeEnabled();
  expect(writes).toEqual([]);
  // Changing parameters invalidates an already-open confirmation dialog.
  const stale=await clickConfirm(page),next=response(page,bPath);
  await change(page,bPath,host);await browserData<Receipt>(await next,'switch during modal');
  await heading(host,b);await expect(stale).toHaveCount(0);expect(writes).toEqual([]);
  const restore=response(page,aPath);await change(page,aPath,host);await browserData<Receipt>(await restore,'restore A');
  const endpoint=aPath+'/confirmar',action=heldResponse(page,u=>local(u)&&u.pathname===endpoint,'POST');
  const beforeB=await readReceipt(admin,b.id);
  await action.install();
  try{
    await (await clickConfirm(page)).getByRole('button',{name:'Confirmar',exact:true}).click();
    const actual=await action.ready<Receipt>();expect(actual.id).toBe(a.id);expect(receiptState(actual)).toBe('Recibida');
    expect(actual.fechaRecepcionUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/);
    expect(await readReceipt(admin,a.id)).toEqual(actual);
    await expect(page.getByTestId('confirmar-recepcion')).toBeDisabled();
    expect((await saldo(admin,a.ordenCompraId)).lineas[0].cantidadPendiente).toBe(0);
    const other=response(page,bPath);await change(page,bPath,host);await browserData<Receipt>(await other,'switch during committed action');
    await heading(host,b);
    await action.finish();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await heading(host,b);await expect(page.getByTestId('confirmar-recepcion')).toBeEnabled();
    expect(await readReceipt(admin,b.id)).toEqual(beforeB);
  }finally{await action.cleanup();}
  const badPath=bPath+'/confirmar',matcher=(u:URL)=>local(u)&&u.pathname===badPath;
  const reject=async(route:Route)=>{if(route.request().method()!=='POST'){await route.fallback();return;}await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA transporte controlado',errors:[]})});};
  await page.route(matcher,reject);
  try{
    const rejected=response(page,badPath,'POST');
    await (await clickConfirm(page)).getByRole('button',{name:'Confirmar',exact:true}).click();
    expect((await rejected).status()).toBe(503);
    await expect(host.getByRole('alert')).toContainText('No fue posible verificar el resultado de la operación.');
    await expect(host.locator('.summary-grid')).toHaveCount(0);
    await expect(host.locator('.page-header strong')).toHaveCount(0);
    await expect(page.getByTestId('confirmar-recepcion')).toHaveCount(0);
  }finally{await page.unroute(matcher,reject);}
  const retry=response(page,bPath);await host.getByRole('button',{name:'Reintentar',exact:true}).click();
  await browserData<Receipt>(await retry,'actual reconciliation');await heading(host,b);
  await expect(page.getByTestId('confirmar-recepcion')).toBeEnabled();
  expect(await readReceipt(admin,b.id)).toEqual(beforeB);
  expect(writes).toEqual(['POST '+endpoint,'POST '+badPath]);
  return readReceipt(admin,a.id);
}
async function negativeDetail(page:Page,doc:Receipt){
  const host=page.locator(detailSelector),reads:string[]=[];
  const listener=(r:import('@playwright/test').Request)=>{const u=new URL(r.url());if(local(u)&&r.method()==='GET'&&u.pathname.startsWith(base+'/'))reads.push(u.pathname);};
  page.on('request',listener);
  try{
    for(const id of ['0','abc','2147483648']){
      await page.goto(base+'/'+id);
      await expect(host.getByRole('alert')).toContainText('El identificador de la recepción no es válido.');
      await expect(host.getByRole('button',{name:'Reintentar',exact:true})).toHaveCount(0);
      await expect(host.locator('.summary-grid')).toHaveCount(0);
      expect(reads).not.toContain(base+'/'+id);
    }
  }finally{page.off('request',listener);}
  const missing=base+'/2147483647',notFound=response(page,missing);
  await page.goto(missing);expect((await notFound).status()).toBe(404);
  await expect(host.getByRole('alert')).toContainText('No se encontró la recepción de compra o no está disponible.');
  await expect(host.locator('.summary-grid')).toHaveCount(0);
  const path=base+'/'+doc.id,matcher=(u:URL)=>local(u)&&u.pathname===path;
  let calls=0;
  const reject=async(route:Route)=>{
    if(route.request().method()!=='GET'){await route.fallback();return;}
    calls++;
    if(calls>2){await route.fallback();return;}
    await route.fulfill({status:calls===1?503:200,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:calls===1?null:doc,message:'QA lectura rechazada',errors:[]})});
  };
  await page.route(matcher,reject);
  try{
    const pending=response(page,path);await page.goto(path);expect((await pending).status()).toBe(503);
    await expect(host.getByRole('alert')).toContainText('No fue posible cargar la recepción de compra.');
    await expect(host.locator('.summary-grid')).toHaveCount(0);
    const next=response(page,path);await host.getByRole('button',{name:'Reintentar',exact:true}).click();expect((await next).status()).toBe(200);
    await expect(host.getByRole('alert')).toContainText('No fue posible cargar la recepción de compra.');
    await expect(host.locator('.summary-grid')).toHaveCount(0);
  }finally{await page.unroute(matcher,reject);}
  expect(calls).toBe(2);
  const recovered=response(page,path);await host.getByRole('button',{name:'Reintentar',exact:true}).click();
  expect((await browserData<Receipt>(await recovered,'actual detail recovered')).id).toBe(doc.id);await heading(host,doc);
}
for(const profile of [...ACTIONS,'Lector','SinAcceso'] as Profile[]){
  test('receipt-integral '+profile,async({page})=>{
    test.setTimeout(240000);
    const user=profile==='Lector'?QA_CLOSURE_READER:profile==='SinAcceso'?QA_CATALOG_DENIED:purchaseUser(profile);
    const permissions=profile==='Lector'?readerPermissions:profile==='SinAcceso'?['Dashboard:Ver']:purchasePermissions(profile);
    const ctx=await authenticated(user,permissions);
    try{
      await loginProfile(page,user);
      await actors(async(admin,foreign)=>{
        const tag=label(),p=await product(admin,tag);
        const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
        const first=await candidateReceipt(admin,tag+'-A',provider.id,p);
        const second=await candidateReceipt(admin,tag+'-B',provider.id,p);
        const third=await candidateReceipt(admin,tag+'-C',provider.id,p);
        const creation=await candidateReceipt(admin,tag+'-N',provider.id,p);
        const a=await receiptPost(admin,base,first.input,first.key),b=await receiptPost(admin,base,second.input,second.key);
        const draft=await receiptPost(admin,base,third.input,third.key);
        const c=await receiptPost(admin,base+'/'+draft.id+'/confirmar');
        expect(receiptState(a)).toBe('Borrador');expect(receiptState(b)).toBe('Borrador');expect(receiptState(c)).toBe('Recibida');
        const ap=base+'/'+a.id,bp=base+'/'+b.id,cp=base+'/'+c.id;
        const beforeA=await readReceipt(admin,a.id),beforeB=await readReceipt(admin,b.id),beforeC=await readReceipt(admin,c.id);
        expect(c.fechaRecepcionUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/);
        expect(beforeC).toEqual(c);
        const writes=trackWrites(page,[base]);
        if(profile==='SinAcceso'){
          for(const path of [base,ap,cp,base+'/nueva']){
            await page.goto(path);await page.waitForURL(u=>u.pathname==='/dashboard');
            await expect(page.locator(listSelector+','+detailSelector+','+formSelector)).toHaveCount(0);
          }
          for(const path of [base,ap,cp,base+'/ordenes/'+first.order.id+'/saldo'])expect((await ctx.get(path,{maxRedirects:0})).status()).toBe(403);
        }else{
          const list=response(page,base);await page.goto(base);await browserData<PageData>(await list,'actual list');
          await visiblePermission(page.locator(listSelector).getByRole('button',{name:'Nueva recepción',exact:true}),profile==='Crear');
          for(const doc of [a,c]){
            expect((await readReceipt(ctx,doc.id)).id).toBe(doc.id);
            const host=await open(page,doc);
            await visiblePermission(host.getByTestId('confirmar-recepcion'),profile==='Confirmar'&&doc.id===a.id);
            await visiblePermission(host.getByTestId('anular-recepcion'),profile==='Anular'&&doc.id===c.id);
          }
          expect((await saldo(ctx,first.order.id)).lineas[0].cantidadPendiente).toBe(4);
          if(profile!=='Crear'){
            await page.goto(base+'/nueva');await page.waitForURL(u=>u.pathname==='/dashboard');
            await expect(page.locator(formSelector)).toHaveCount(0);
          }
        }
        expect(writes).toEqual([]);
        const update={observaciones:tag+' EDITADA',detalles:first.input.detalles};
        const reason=tag+' ANULADA';
        const ops:{action:Action;method:'POST'|'PUT';path:string;body?:unknown;key?:string}[]=[
          {action:'Crear',method:'POST',path:base,body:creation.input,key:creation.key},
          {action:'Editar',method:'PUT',path:ap,body:update},
          {action:'Confirmar',method:'POST',path:ap+'/confirmar'},
          {action:'Anular',method:'POST',path:cp+'/anular',body:{motivo:reason}}
        ];
        const invoke=(actor:APIRequestContext,op:typeof ops[number],suffix='')=>actor.fetch(op.path,{method:op.method,data:op.body,headers:op.key?{'Idempotency-Key':op.key+suffix}:undefined,maxRedirects:0});
        for(const op of ops.filter(x=>x.action!==profile))expect((await invoke(ctx,op)).status(),profile+' forbidden '+op.action).toBe(403);
        for(const path of [ap,bp,cp,base+'/ordenes/'+first.order.id+'/saldo'])expect([403,404]).toContain((await foreign.get(path,{maxRedirects:0})).status());
        for(const op of ops)expect([400,403,404]).toContain((await invoke(foreign,op,'-B')).status());
        expect(await readReceipt(admin,a.id)).toEqual(beforeA);expect(await readReceipt(admin,b.id)).toEqual(beforeB);expect(await readReceipt(admin,c.id)).toEqual(beforeC);
        expect((await receipts(admin,creation.order.id)).totalCount).toBe(0);
        if(profile==='Crear'){
          const result=await createWithLostResponse(page,ctx,admin,creation,writes);
          expect([403,404]).toContain((await foreign.get(base+'/'+result.id,{maxRedirects:0})).status());
        }else if(profile==='Editar'){
          const op=ops.find(o=>o.action==='Editar')!,r=await invoke(ctx,op);
          expect(r.status()).toBe(200);const result=await data<Receipt>(r,'authorized edit');
          expect(result.id).toBe(a.id);expect(result.observaciones).toBe(update.observaciones);
          expect(await readReceipt(admin,a.id)).toEqual(result);
          expect(receiptState(result)).toBe('Borrador');expect(writes).toEqual([]);
        }else if(profile==='Confirmar'){
          const result=await confirmRace(page,admin,a,b,c,writes);
          expect(receiptState(result)).toBe('Recibida');expect(result.cantidadAceptadaTotal).toBe(4);
        }else if(profile==='Anular'){
          const host=await open(page,c),trigger=host.getByTestId('anular-recepcion');
          await trigger.click();const dialog=page.getByRole('dialog'),confirm=dialog.getByRole('button',{name:'Anular',exact:true});
          await expect(confirm).toBeDisabled();
          await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(dialog).toHaveCount(0);expect(writes).toEqual([]);
          await trigger.click();await dialog.getByLabel('Motivo de anulación').fill(reason);
          const pending=response(page,cp+'/anular','POST');await confirm.click();
          const result=await browserData<Receipt>(await pending,'actual authorized cancellation');
          expect(result.id).toBe(c.id);expect(receiptState(result)).toBe('Anulada');expect(result.motivoAnulacion).toBe(reason);
          await heading(host,result);await expect(trigger).toHaveCount(0);
          expect(result.fechaAnulacionUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/);
          expect(result.fechaRecepcionUtc).toBe(beforeC.fechaRecepcionUtc);
          expect(await readReceipt(admin,c.id)).toEqual(result);
          expect((await saldo(admin,c.ordenCompraId)).lineas[0].cantidadPendiente).toBe(4);
          // An idempotent replay must retain the original persisted date and not reverse stock twice.
          const replay=await invoke(ctx,ops.find(o=>o.action==='Anular')!);
          expect(replay.status()).toBe(200);
          expect(await data<Receipt>(replay,'idempotent cancellation')).toEqual(result);
          expect(await readReceipt(admin,c.id)).toEqual(result);
          expect((await saldo(admin,c.ordenCompraId)).lineas[0].cantidadPendiente).toBe(4);
          expect(writes).toEqual(['POST '+cp+'/anular']);
        }else if(profile==='Lector'){
          await negativeDetail(page,a);expect(writes).toEqual([]);
        }else expect(writes).toEqual([]);
        expect(await readReceipt(admin,b.id)).toEqual(beforeB);
        if(profile!=='Editar'&&profile!=='Confirmar')expect(await readReceipt(admin,a.id)).toEqual(beforeA);
        if(profile!=='Anular')expect(await readReceipt(admin,c.id)).toEqual(beforeC);
        expect((await receipts(foreign,first.order.id)).items).toEqual([]);
        expect((await receipts(foreign,creation.order.id)).items).toEqual([]);
        console.log('QA_RECEIPT_INTEGRAL_'+profile.toUpperCase()+'=PASS');
      });
    }finally{await ctx.dispose();}
  });
}

type ReceiptListPage=PageData&{page:number;pageSize:number;totalPages:number};
test('receipt-list poblado paginacion filtros y recuperacion',async({page})=>{
  test.setTimeout(240000);
  const ctx=await authenticated(QA_CLOSURE_READER,readerPermissions);
  try{
    await loginProfile(page,QA_CLOSURE_READER);
    await actors(async(admin,foreign)=>{
      const tag=label(),p=await product(admin,tag);
      const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
      const primary=await candidateReceipt(admin,tag+'-MAIN',provider.id,p);
      const other=await candidateReceipt(admin,tag+'-OTHER',provider.id,p);
      const docs:Receipt[]=[];
      for(let i=0;i<22;i++){
        docs.push(await receiptPost(admin,base,{...primary.input,observaciones:tag+'-'+i},primary.key+'-'+i));
      }
      const outsider=await receiptPost(admin,base,other.input,other.key);
      const annulled=docs[21],confirmed=docs[20];
      await receiptPost(admin,base+'/'+annulled.id+'/confirmar');
      docs[21]=await receiptPost(admin,base+'/'+annulled.id+'/anular',{motivo:tag+' ANULADA'});
      docs[20]=await receiptPost(admin,base+'/'+confirmed.id+'/confirmar');
      const persisted=await data<ReceiptListPage>(await admin.get(base,{params:{ordenCompraId:primary.order.id,page:1,pageSize:100},maxRedirects:0}),'actual populated fixtures');
      const ordered=[...docs].reverse();
      expect(persisted.totalCount).toBe(22);
      expect(persisted.items.map(x=>x.id)).toEqual(ordered.map(x=>x.id));
      expect(persisted.items.map(receiptState)).toEqual(['Anulada','Recibida',...Array(20).fill('Borrador')]);
      expect((await receipts(foreign,primary.order.id)).items).toEqual([]);
      expect((await receipts(foreign,other.order.id)).items).toEqual([]);
      const snapshots=await Promise.all(docs.map(x=>readReceipt(admin,x.id)));
      const writes=trackWrites(page,[base]);
      const initial=response(page,base);await page.goto(base);
      const first=await browserData<ReceiptListPage>(await initial,'unfiltered actual receipts');
      expect(first.items.length).toBeGreaterThan(0);
      const host=page.locator(listSelector),rows=host.locator('tbody tr'),numbers=host.locator('tbody tr td:first-child strong');
      const filter=host.locator('button[type="submit"]'),order=host.locator('input[name="ordenCompraId"]');
      const stateSelect=host.locator('mat-select[name="estado"]'),dateFrom=host.locator('input[name="desde"]'),dateTo=host.locator('input[name="hasta"]');
      const pager=host.locator('mat-paginator');
      const region=host.getByRole('region',{name:'Tabla de recepciones de compra'});
      const error=host.getByRole('alert');
      const next=pager.getByRole('button',{name:'Página siguiente',exact:true}),previous=pager.getByRole('button',{name:'Página anterior',exact:true});
      const matcher=(u:URL)=>local(u)&&u.pathname===base;
      const assertPage=async(pending:Promise<Response>,expected:Receipt[],pageNo:number,pageSize:number,total:number,state?:string)=>{
        const raw=await pending,actual=await browserData<ReceiptListPage>(raw,'real filtered receipt page');
        const query=new URL(raw.url()).searchParams;
        expect(query.get('ordenCompraId')).toBe(String(primary.order.id));
        expect(query.get('page')).toBe(String(pageNo));expect(query.get('pageSize')).toBe(String(pageSize));
        if(state)expect(query.get('estado')).toBe(state);else expect(query.has('estado')).toBe(false);
        expect(actual.page).toBe(pageNo);expect(actual.pageSize).toBe(pageSize);
        expect(actual.totalCount).toBe(total);expect(actual.totalPages).toBe(Math.ceil(total/pageSize));
        expect(actual.items.map(x=>x.id)).toEqual(expected.map(x=>x.id));
        expect(actual.items.every(x=>x.ordenCompraId===primary.order.id)).toBe(true);
        if(expected.length){
          await expect(numbers).toHaveText(expected.map(x=>x.numeroRecepcion));
          await expect(rows.locator('td:nth-child(3) .status')).toHaveText(expected.map(receiptState));
          await expect(pager.locator('.mat-mdc-paginator-range-label')).toHaveText(((pageNo-1)*pageSize+1)+'–'+Math.min(pageNo*pageSize,total)+' de '+total);
          await expect(error).toHaveCount(0);
        }else await expect(rows).toHaveCount(0);
      };
      await order.fill(String(primary.order.id));
      let pending=response(page,base);await filter.click();await assertPage(pending,ordered.slice(0,20),1,20,22);
      await allWidths(page,region);
      pending=response(page,base);await next.click();await assertPage(pending,ordered.slice(20),2,20,22);await expect(next).toBeDisabled();
      pending=response(page,base);await previous.click();await assertPage(pending,ordered.slice(0,20),1,20,22);await expect(previous).toBeDisabled();
      pending=response(page,base);await selectOption(page,pager.locator('mat-select'),'10');await assertPage(pending,ordered.slice(0,10),1,10,22);
      pending=response(page,base);await next.click();await assertPage(pending,ordered.slice(10,20),2,10,22);
      pending=response(page,base);await next.click();await assertPage(pending,ordered.slice(20),3,10,22);
      await selectOption(page,stateSelect,'Recibida');await dateFrom.fill('2000-01-01');await dateTo.fill('2099-12-30');
      pending=response(page,base);await filter.click();await assertPage(pending,[docs[20]],1,10,1,'Recibida');
      const dates=new URL((await pending).url()).searchParams;
      expect(dates.get('desdeUtc')).toBeTruthy();expect(dates.get('hastaUtc')).toBeTruthy();
      await selectOption(page,stateSelect,'Anulada');
      pending=response(page,base);await filter.click();await assertPage(pending,[docs[21]],1,10,1,'Anulada');
      await dateFrom.fill('2099-12-31');await dateTo.fill('2099-12-31');
      pending=response(page,base);await filter.click();await assertPage(pending,[],1,10,0,'Anulada');
      await expect(host.getByText('No se encontraron recepciones',{exact:true})).toBeVisible();
      await expect(pager).toHaveCount(0);
      await dateTo.fill('2000-01-01');
      const invalidRequests:string[]=[];
      const watch=(r:import('@playwright/test').Request)=>{const u=new URL(r.url());if(matcher(u)&&r.method()==='GET')invalidRequests.push(r.url());};
      page.on('request',watch);
      try{
        await filter.click();await expect(error).toContainText('La fecha inicial no puede ser posterior a la fecha final.');
        expect(invalidRequests).toEqual([]);
      }finally{page.off('request',watch);}
      await dateFrom.fill('');await dateTo.fill('');
      await selectOption(page,stateSelect,'Borrador');
      const slow=heldResponse(page,u=>matcher(u)&&u.searchParams.get('estado')==='Borrador','GET');
      await slow.install();
      try{
        await filter.click();
        const old=await slow.ready<ReceiptListPage>();expect(old.totalCount).toBe(20);
        await expect(rows).toHaveCount(0);await expect(host.getByText('Cargando recepciones de compra',{exact:true})).toBeVisible();
        await selectOption(page,stateSelect,'Recibida');pending=response(page,base);await filter.click();
        await assertPage(pending,[docs[20]],1,10,1,'Recibida');
        await slow.finish();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
        await expect(numbers).toHaveText([docs[20].numeroRecepcion]);
        await expect(pager.locator('.mat-mdc-paginator-range-label')).toHaveText('1–1 de 1');
      }finally{await slow.cleanup();}
      const reject=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA transporte controlado',errors:[]})});
      };
      await page.route(matcher,reject);
      try{
        pending=response(page,base);await filter.click();expect((await pending).status()).toBe(503);
        await expect(error).toContainText('No fue posible cargar las recepciones de compra');
        await expect(rows).toHaveCount(0);await expect(pager).toHaveCount(0);
      }finally{await page.unroute(matcher,reject);}
      pending=response(page,base);await host.getByRole('button',{name:'Reintentar',exact:true}).click();await assertPage(pending,[docs[20]],1,10,1,'Recibida');
      const wrongPage=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        const actual=await route.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
        const body=await actual.json() as Envelope<ReceiptListPage>;
        expect(body.success).toBe(true);expect(body.data.items.map(x=>x.id)).toEqual([docs[20].id]);
        await route.fulfill({response:actual,json:{...body,data:{...body.data,page:body.data.page+1}}});
      };
      await page.route(matcher,wrongPage);
      try{
        pending=response(page,base);await filter.click();expect((await pending).status()).toBe(200);
        await expect(error).toContainText('No fue posible cargar las recepciones de compra');
        await expect(rows).toHaveCount(0);await expect(pager).toHaveCount(0);
      }finally{await page.unroute(matcher,wrongPage);}
      pending=response(page,base);await host.getByRole('button',{name:'Reintentar',exact:true}).click();await assertPage(pending,[docs[20]],1,10,1,'Recibida');
      const detail=response(page,base+'/'+docs[20].id);
      await rows.first().getByRole('button',{name:'Ver',exact:true}).click();
      expect((await browserData<Receipt>(await detail,'selected receipt')).id).toBe(docs[20].id);
      await heading(page.locator(detailSelector),docs[20]);
      const reloaded=response(page,base);await page.goto(base);await browserData<ReceiptListPage>(await reloaded,'return to real list');
      await order.fill(String(primary.order.id));pending=response(page,base);await filter.click();
      await assertPage(pending,ordered.slice(0,20),1,20,22);
      pending=response(page,base);await host.getByRole('button',{name:'Limpiar',exact:true}).click();
      const cleared=await pending,clearedQuery=new URL(cleared.url()).searchParams;
      for(const field of ['ordenCompraId','estado','desdeUtc','hastaUtc'])expect(clearedQuery.has(field)).toBe(false);
      const unfiltered=await browserData<ReceiptListPage>(cleared,'cleared actual list');
      expect(unfiltered.totalCount).toBeGreaterThanOrEqual(23);
      await expect(numbers).toHaveText(unfiltered.items.map(x=>x.numeroRecepcion));
      expect(writes).toEqual([]);
      for(const before of snapshots)expect(await readReceipt(admin,before.id)).toEqual(before);
      expect(await readReceipt(admin,outsider.id)).toEqual(outsider);
      expect((await receipts(foreign,primary.order.id)).items).toEqual([]);
      console.log('QA_RECEIPT_LIST=PASS documents=22 pages=3 widths=16 late_read=PASS recovery=PASS');
    });
  }finally{await ctx.dispose();}
});

test('receipt-form recuperacion de catalogos y saldo',async({page})=>{
  test.setTimeout(240000);
  const user=purchaseUser('Crear'),ctx=await authenticated(user,purchasePermissions('Crear'));
  try{
    await loginProfile(page,user);
    await actors(async(admin,foreign)=>{
      const tag=label(),p=await product(admin,tag);
      const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
      const a=await candidateReceipt(admin,tag+'-A',provider.id,p);
      const b=await candidateReceipt(admin,tag+'-B',provider.id,p);
      const complete=await candidateReceipt(admin,tag+'-C',provider.id,p);
      const completed=await receiptPost(admin,base,complete.input,complete.key);
      const confirmed=await receiptPost(admin,base+'/'+completed.id+'/confirmar');
      const aBefore=await saldo(admin,a.order.id),bBefore=await saldo(admin,b.order.id),cBefore=await saldo(admin,complete.order.id);
      expect(aBefore.lineas[0].cantidadPendiente).toBe(4);
      expect(bBefore.lineas[0].cantidadPendiente).toBe(4);
      expect(cBefore.lineas[0].cantidadPendiente).toBe(0);
      const writes=trackWrites(page,[base,'/ordenes-compra','/almacenes']);
      const host=page.locator(formSelector),form=host.locator('form'),save=host.getByTestId('guardar-recepcion');
      const catalogRetry=host.getByRole('button',{name:'Reintentar',exact:true});
      const saldoRetry=host.getByRole('button',{name:'Reintentar saldo',exact:true});
      const error=host.locator('.state-panel[role="alert"]'),lines=host.locator('.line-card');
      const orderControl=host.getByTestId('orden-compra-select');
      const notes=host.locator('[formcontrolname="observaciones"]');
      const orderLabel=(o:Order)=>o.numeroOrden+' — '+o.proveedorNombre;
      const matches=(path:string)=>(u:URL)=>local(u)&&u.pathname===path;
      const inject503=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA transporte controlado',errors:[]})});
      };
      const warehousePath='/almacenes/activos',orderPath='/ordenes-compra';
      const warehouseMatch=matches(warehousePath),orderMatch=matches(orderPath);
      await page.route(warehouseMatch,inject503);
      try{
        const bad=response(page,warehousePath);await page.goto(base+'/nueva');
        expect((await bad).status()).toBe(503);
        await expect(error).toContainText('No fue posible cargar las órdenes aprobadas y los almacenes activos.');
        await expect(form).toHaveCount(0);await expect(catalogRetry).toBeVisible();
      }finally{await page.unroute(warehouseMatch,inject503);}
      const duplicate=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        const actual=await route.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
        const envelope=await actual.json() as Envelope<{items:Order[]}>;
        expect(envelope.success).toBe(true);expect(envelope.data.items.some(o=>o.id===a.order.id)).toBe(true);
        await route.fulfill({response:actual,json:{...envelope,data:{...envelope.data,items:[...envelope.data.items,envelope.data.items[0]]}}});
      };
      await page.route(orderMatch,duplicate);
      try{
        const bad=response(page,orderPath);await catalogRetry.click();expect((await bad).status()).toBe(200);
        await expect(error).toContainText('No fue posible cargar las órdenes aprobadas y los almacenes activos.');
        await expect(form).toHaveCount(0);await expect(catalogRetry).toBeVisible();
      }finally{await page.unroute(orderMatch,duplicate);}
      const orders=response(page,orderPath),warehouses=response(page,warehousePath);
      await catalogRetry.click();
      const found=await browserData<{items:Order[]}>(await orders,'real recovered approved orders');
      const available=await browserData<Warehouse[]>(await warehouses,'real recovered active warehouses');
      for(const candidate of [a,b,complete])expect(found.items.some(o=>o.id===candidate.order.id)).toBe(true);
      const warehouse=available.find(w=>w.id===p.almacenId);expect(warehouse).toBeDefined();
      await expect(form).toBeVisible();await expect(catalogRetry).toHaveCount(0);await expect(error).toHaveCount(0);
      await expect(save).toBeDisabled();await notes.fill(tag+'-CONSERVAR');
      const aPath=base+'/ordenes/'+a.order.id+'/saldo',bPath=base+'/ordenes/'+b.order.id+'/saldo';
      const aMatch=matches(aPath);
      await page.route(aMatch,inject503);
      try{
        const bad=response(page,aPath);await selectOption(page,orderControl,orderLabel(a.order));
        expect((await bad).status()).toBe(503);
        await expect(error).toContainText('No fue posible consultar el saldo de la orden seleccionada.');
        await expect(lines).toHaveCount(0);await expect(save).toBeDisabled();
      }finally{await page.unroute(aMatch,inject503);}
      const wrong=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        const actual=await route.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
        const envelope=await actual.json() as Envelope<Saldo>;
        expect(envelope.success).toBe(true);expect(envelope.data.ordenCompraId).toBe(a.order.id);
        await route.fulfill({response:actual,json:{...envelope,data:{...envelope.data,ordenCompraId:b.order.id}}});
      };
      await page.route(aMatch,wrong);
      try{
        const bad=response(page,aPath);await saldoRetry.click();expect((await bad).status()).toBe(200);
        await expect(error).toContainText('No fue posible consultar el saldo de la orden seleccionada.');
        await expect(lines).toHaveCount(0);await expect(save).toBeDisabled();await expect(notes).toHaveValue(tag+'-CONSERVAR');
      }finally{await page.unroute(aMatch,wrong);}
      let pending=response(page,aPath);await saldoRetry.click();
      expect(await browserData<Saldo>(await pending,'recovered real balance')).toEqual(aBefore);
      await expect(host.locator('.summary strong')).toHaveText(a.order.numeroOrden);
      await expect(lines).toHaveCount(1);await expect(saldoRetry).toHaveCount(0);
      const slow=heldResponse(page,matches(bPath),'GET');await slow.install();
      try{
        await selectOption(page,orderControl,orderLabel(b.order));
        expect(await slow.ready<Saldo>()).toEqual(bBefore);
        await expect(lines).toHaveCount(0);await expect(save).toBeDisabled();
        await expect(host.getByText('Cargando saldo pendiente de la orden…',{exact:true})).toBeVisible();
        pending=response(page,aPath);await selectOption(page,orderControl,orderLabel(a.order));
        expect(await browserData<Saldo>(await pending,'current order balance')).toEqual(aBefore);
        await expect(host.locator('.summary strong')).toHaveText(a.order.numeroOrden);
        await slow.finish();
        await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
        await expect(host.locator('.summary strong')).toHaveText(a.order.numeroOrden);
        await expect(lines).toHaveCount(1);
        await expect(notes).toHaveValue(tag+'-CONSERVAR');
      }finally{await slow.cleanup();}
      pending=response(page,base+'/ordenes/'+complete.order.id+'/saldo');
      await selectOption(page,orderControl,orderLabel(complete.order));
      expect(await browserData<Saldo>(await pending,'completed actual order balance')).toEqual(cBefore);
      await expect(host.locator('.summary')).toContainText('Orden completamente recibida');
      await expect(error).toContainText('La orden seleccionada no tiene cantidades pendientes por recibir.');
      await expect(save).toBeDisabled();await expect(saldoRetry).toHaveCount(0);
      pending=response(page,aPath);await selectOption(page,orderControl,orderLabel(a.order));
      expect(await browserData<Saldo>(await pending,'selected real outstanding order')).toEqual(aBefore);
      await expect(error).toHaveCount(0);
      await selectOption(page,host.getByTestId('almacen-0'),warehouse!.codigo+' — '+warehouse!.nombre);
      await host.getByTestId('recibida-0').fill('5');await expect(save).toBeDisabled();
      await expect(host.locator('.line-error')).toContainText('supera el saldo pendiente');
      await host.getByTestId('recibida-0').fill('4');await expect(save).toBeEnabled();
      await allWidths(page,form);
      await host.getByRole('button',{name:'Cancelar',exact:true}).click();await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();await page.waitForURL(u=>u.pathname===base);
      expect(writes).toEqual([]);
      expect(await saldo(admin,a.order.id)).toEqual(aBefore);
      expect(await saldo(admin,b.order.id)).toEqual(bBefore);
      expect(await saldo(admin,complete.order.id)).toEqual(cBefore);
      expect((await receipts(admin,a.order.id)).totalCount).toBe(0);
      expect((await receipts(admin,b.order.id)).totalCount).toBe(0);
      expect(await readReceipt(admin,confirmed.id)).toEqual(confirmed);
      expect((await receipts(foreign,a.order.id)).items).toEqual([]);
      expect((await receipts(foreign,b.order.id)).items).toEqual([]);
      console.log('QA_RECEIPT_FORM_DEPENDENCIES=PASS catalogs=PASS recovery=PASS late_balance=PASS complete_order=PASS widths=16 writes=0');
    });
  }finally{await ctx.dispose();}
});

test('receipt-form catalogo completo de ordenes aprobadas',async({page})=>{
  test.setTimeout(600000);
  const user=purchaseUser('Crear'),ctx=await authenticated(user,purchasePermissions('Crear'));
  try{
    await loginProfile(page,user);
    await actors(async(admin,foreign)=>{
      const tag=label(),p=await product(admin,tag);
      const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
      const seeded:Order[]=[];
      // Real API transactions in the isolated MySQL runner. No direct SQL or mocked records.
      for(let i=0;i<102;i++){
        const candidate=await candidateReceipt(admin,tag+'-'+String(i).padStart(3,'0'),provider.id,p);
        seeded.push(candidate.order);
      }
      type OrderPage={items:Order[];page:number;pageSize:number;totalCount:number;totalPages:number};
      const filter={estado:'Aprobada',pageSize:100,sortBy:'numero',sortDirection:'desc'};
      async function fetchPage(actor:APIRequestContext,n:number){
        return data<OrderPage>(await actor.get('/ordenes-compra',{params:{...filter,page:n},maxRedirects:0}),'persisted approved orders page '+n);
      }
      const first=await fetchPage(admin,1);
      expect(first.totalCount).toBeGreaterThanOrEqual(102);expect(first.totalPages).toBeGreaterThanOrEqual(2);expect(first.items).toHaveLength(100);
      const all=[...first.items],later:Order[]=[];
      for(let n=2;n<=first.totalPages;n++){
        const next=await fetchPage(admin,n);expect(next.page).toBe(n);expect(next.totalCount).toBe(first.totalCount);
        all.push(...next.items);later.push(...next.items);
      }
      expect(all).toHaveLength(first.totalCount);expect(new Set(all.map(o=>o.id)).size).toBe(all.length);
      for(const order of seeded)expect(all.some(o=>o.id===order.id)).toBe(true);
      const target=later.find(o=>seeded.some(s=>s.id===o.id));
      expect(target).toBeDefined();if(!target)throw Error('Missing persisted order beyond first page');
      expect(first.items.some(o=>o.id===target.id)).toBe(false);
      const balance=await saldo(admin,target.id);expect(balance.lineas).toHaveLength(1);expect(balance.lineas[0].cantidadPendiente).toBe(4);
      const foreignPage=await fetchPage(foreign,1);
      expect(foreignPage.items.some(o=>seeded.some(s=>s.id===o.id))).toBe(false);
      expect((await foreign.get('/ordenes-compra/'+target.id,{maxRedirects:0})).status()).toBe(404);
      const writes=trackWrites(page,[base,'/ordenes-compra','/almacenes']);
      const host=page.locator(formSelector),form=host.locator('form'),control=host.getByTestId('orden-compra-select');
      const retry=host.getByRole('button',{name:'Reintentar',exact:true}),save=host.getByTestId('guardar-recepcion');
      const catalog=(u:URL)=>local(u)&&u.pathname==='/ordenes-compra';
      const page2=(u:URL)=>catalog(u)&&u.searchParams.get('page')==='2';
      const seen:number[]=[];
      const observe=(r:import('@playwright/test').Request)=>{const u=new URL(r.url());if(r.method()==='GET'&&catalog(u)){
        expect(u.searchParams.get('pageSize')).toBe('100');expect(u.searchParams.get('estado')).toBe('Aprobada');
        expect(u.searchParams.get('sortBy')).toBe('numero');expect(u.searchParams.get('sortDirection')).toBe('desc');
        seen.push(Number(u.searchParams.get('page')));
      }};
      page.on('request',observe);
      const fail=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA transporte controlado',errors:[]})});
      };
      await page.route(page2,fail);
      try{
        const rejected=page.waitForResponse(r=>page2(new URL(r.url()))&&r.request().method()==='GET');
        await page.goto(base+'/nueva');expect((await rejected).status()).toBe(503);
        await expect(host.getByRole('alert')).toContainText('No fue posible cargar las órdenes aprobadas y los almacenes activos.');
        await expect(form).toHaveCount(0);await expect(retry).toBeVisible();expect(seen).toEqual([1,2]);
      }finally{await page.unroute(page2,fail);}
      // Hold the actual second-page response until the previous error is gone and loading is visible.
      let releaseDuplicate!:()=>void;
      const duplicateGate=new Promise<void>(resolve=>{releaseDuplicate=resolve;});
      let duplicateRequests=0;
      const duplicate=async(route:Route)=>{
        if(route.request().method()!=='GET'){await route.fallback();return;}
        duplicateRequests++;
        const real=await route.fetch({maxRedirects:0,maxRetries:0});expect(real.ok()).toBe(true);
        const envelope=await real.json() as Envelope<OrderPage>;
        expect(envelope.success).toBe(true);expect(envelope.data.page).toBe(2);expect(envelope.data.items.length).toBeGreaterThan(0);
        expect(envelope.data.items.every(o=>o.id!==first.items[0].id)).toBe(true);
        await duplicateGate;
        await route.fulfill({response:real,json:{...envelope,data:{...envelope.data,items:[first.items[0],...envelope.data.items.slice(1)]}}});
      };
      await page.route(page2,duplicate);
      try{
        seen.length=0;
        const rejected=page.waitForResponse(r=>page2(new URL(r.url()))&&r.request().method()==='GET');
        await retry.click();
        await expect(host.getByRole('status')).toContainText('Cargando órdenes y almacenes…');
        await expect(host.getByRole('alert')).toHaveCount(0);
        await expect(form).toHaveCount(0);
        await expect.poll(()=>duplicateRequests).toBe(1);
        expect(seen).toEqual([1,2]);
        releaseDuplicate();
        const actual=await rejected;expect(actual.status()).toBe(200);
        const corrupted=await browserData<OrderPage>(actual,'duplicate in real second page');
        expect(corrupted.page).toBe(2);expect(corrupted.items[0].id).toBe(first.items[0].id);
        await expect(host.getByRole('alert')).toContainText('No fue posible cargar las órdenes aprobadas y los almacenes activos.');
        await expect(form).toHaveCount(0);await expect(retry).toBeVisible();expect(seen).toEqual([1,2]);
        expect(duplicateRequests).toBe(1);
      }finally{releaseDuplicate();await page.unroute(page2,duplicate);}
      seen.length=0;await retry.click();
      await expect(form).toBeVisible({timeout:60000});await expect(retry).toHaveCount(0);
      expect(seen).toEqual(Array.from({length:first.totalPages},(_,i)=>i+1));
      await expect(save).toBeDisabled();await expect(host.getByRole('alert')).toHaveCount(0);
      await control.click();const options=page.getByRole('option');
      await expect(options).toHaveCount(all.length);
      await expect(options).toHaveText(all.map(o=>o.numeroOrden+' — '+o.proveedorNombre));
      const pending=response(page,base+'/ordenes/'+target.id+'/saldo');
      await page.getByRole('option',{name:target.numeroOrden+' — '+target.proveedorNombre,exact:true}).click();
      expect(await browserData<Saldo>(await pending,'order outside first page')).toEqual(balance);
      await expect(host.locator('.summary strong')).toHaveText(target.numeroOrden);
      await expect(host.locator('.line-card')).toHaveCount(1);
      await allWidths(page,form);
      const preselected=response(page,base+'/ordenes/'+target.id+'/saldo');
      seen.length=0;await page.goto(base+'/nueva?ordenCompraId='+target.id);
      expect(await browserData<Saldo>(await preselected,'query-param order outside first page')).toEqual(balance);
      await expect(host.locator('.summary strong')).toHaveText(target.numeroOrden);
      expect(seen).toEqual(Array.from({length:first.totalPages},(_,i)=>i+1));
      await host.getByRole('button',{name:'Cancelar',exact:true}).click();await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();await page.waitForURL(u=>u.pathname===base);
      page.off('request',observe);
      expect(writes).toEqual([]);expect(await saldo(admin,target.id)).toEqual(balance);
      expect((await receipts(admin,target.id)).totalCount).toBe(0);
      expect((await receipts(foreign,target.id)).items).toEqual([]);
      console.log('QA_RECEIPT_FORM_ALL_ORDERS=PASS seeded=102 later_page=PASS retry=PASS duplicate=REJECTED preselection=PASS widths=16 writes=0');
    });
  }finally{await ctx.dispose();}
});

type Evaluation={id:number;proveedorId:number;ordenCompraId:number;recepcionCompraId:number;cantidadOrdenada:number;cantidadAceptada:number;cantidadDanada:number;cantidadSobrante:number;fechaEsperadaUtc:string;fechaRecepcionUtc:string};
type EvaluationPage={items:Evaluation[];page:number;pageSize:number;totalCount:number;totalPages:number};
const evaluationPath='/evaluaciones-proveedor';
async function materialized(admin:APIRequestContext,tag:string,provider:number,p:Awaited<ReturnType<typeof product>>){
  const c=await candidateReceipt(admin,tag,provider,p);
  const draft=await receiptPost(admin,base,c.input,c.key);
  const confirmed=await receiptPost(admin,base+'/'+draft.id+'/confirmar');
  expect(receiptState(confirmed)).toBe('Recibida');
  return {candidate:c,receipt:confirmed};
}
async function evaluationPage(ctx:APIRequestContext,provider:number,n=1,size=20){
  return data<EvaluationPage>(await ctx.get(evaluationPath,{params:{proveedorId:provider,page:n,pageSize:size},maxRedirects:0}),'persisted evaluations');
}
test('evaluation populated list detail and generation',async({page})=>{
  test.setTimeout(300000);
  const user=purchaseUser('Crear'),ctx=await authenticated(user,purchasePermissions('Crear'));
  try{
    await loginProfile(page,user);
    await actors(async(admin,foreign)=>{
      const tag=label(),p=await product(admin,tag);
      const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
      const seeded:Evaluation[]=[];
      for(let i=0;i<21;i++){
        const {receipt}=await materialized(admin,tag+'-'+i,provider.id,p);
        const e=await data<Evaluation>(await admin.post(evaluationPath+'/recepciones/'+receipt.id+'/generar',{data:{},maxRedirects:0}),'seed evaluation from actual confirmed receipt');
        expect(e).toMatchObject({proveedorId:provider.id,recepcionCompraId:receipt.id,ordenCompraId:receipt.ordenCompraId,cantidadOrdenada:4,cantidadAceptada:4,cantidadDanada:0,cantidadSobrante:0});
        seeded.push(e);
      }
      const target=await materialized(admin,tag+'-NEW',provider.id,p);
      const before=await evaluationPage(admin,provider.id,1,100);
      expect(before.totalCount).toBe(21);expect(new Set(before.items.map(x=>x.id))).toEqual(new Set(seeded.map(x=>x.id)));
      expect((await evaluationPage(foreign,provider.id)).items).toEqual([]);
      const host=page.locator('app-evaluaciones-proveedor'),table=host.getByRole('region',{name:'Resultados de evaluación de proveedores'});
      const listAlert=host.locator('mat-card-content > .center[role="alert"]'),detailAlert=host.locator('section > .center[role="alert"]');
      const apply=host.getByRole('button',{name:'Aplicar',exact:true}),clear=host.getByRole('button',{name:'Limpiar',exact:true});
      const providerInput=host.locator('.filters [formcontrolname="proveedorId"]');
      const next=host.getByRole('button',{name:'Siguiente',exact:true}),prev=host.getByRole('button',{name:'Anterior',exact:true});
      const rows=table.locator('tbody tr');
      const pending=response(page,evaluationPath);await page.goto(evaluationPath);
      await browserData<EvaluationPage>(await pending,'initial authenticated evaluation list');
      await expect(table).toBeVisible();
      const writes=trackWrites(page,[evaluationPath]);
      const requests:number[]=[];
      const watch=(r:import('@playwright/test').Request)=>{const u=new URL(r.url());if(r.method()==='GET'&&local(u)&&u.pathname===evaluationPath)requests.push(1);};
      page.on('request',watch);
      for(const value of ['0','-1','1.5','2147483648']){
        await providerInput.fill(value);await apply.click();await expect(listAlert).toContainText('identificadores');
        await expect(table).toHaveCount(0);
      }
      await providerInput.fill(String(provider.id));
      await host.locator('[formcontrolname="desde"]').fill('2099-12-31');await host.locator('[formcontrolname="hasta"]').fill('2000-01-01');
      await apply.click();await expect(listAlert).toContainText('rango de fechas');
      expect(requests).toEqual([]);page.off('request',watch);
      await host.locator('[formcontrolname="desde"]').fill('');await host.locator('[formcontrolname="hasta"]').fill('');
      const listMatch=(u:URL)=>local(u)&&u.pathname===evaluationPath&&u.searchParams.get('proveedorId')===String(provider.id);
      const fail=async(route:Route)=>{
        if(route.request().method()!=='GET')return route.fallback();
        await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA transporte controlado',errors:[]})});
      };
      await page.route(listMatch,fail);
      try{
        const bad=response(page,evaluationPath);await apply.click();expect((await bad).status()).toBe(503);
        await expect(listAlert).toContainText('No fue posible cargar las evaluaciones.');await expect(table).toHaveCount(0);
      }finally{await page.unroute(listMatch,fail);}
      let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});
      const duplicate=async(route:Route)=>{
        if(route.request().method()!=='GET')return route.fallback();
        const actual=await route.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
        const e=await actual.json() as Envelope<EvaluationPage>;expect(e.data.items.length).toBe(20);
        await gate;
        await route.fulfill({response:actual,json:{...e,data:{...e.data,items:[e.data.items[0],...e.data.items.slice(0,19)]}}});
      };
      const retry=host.getByRole('button',{name:'Reintentar',exact:true});
      await page.route(listMatch,duplicate);
      try{
        const bad=response(page,evaluationPath);await retry.click();
        await expect(host.locator('[role="status"][aria-busy="true"]')).toBeVisible();await expect(listAlert).toHaveCount(0);
        release();expect((await bad).status()).toBe(200);
        await expect(listAlert).toContainText('No fue posible cargar las evaluaciones.');await expect(table).toHaveCount(0);
      }finally{release();await page.unroute(listMatch,duplicate);}
      let pendingList=response(page,evaluationPath);await retry.click();
      const first=await browserData<EvaluationPage>(await pendingList,'recovered actual first page');
      expect(first.totalCount).toBe(21);expect(first.page).toBe(1);expect(first.items).toHaveLength(20);
      await expect(rows).toHaveCount(20);await expect(rows.locator('td:first-child')).toHaveText(first.items.map(x=>String(x.id)));
      await expect(prev).toBeDisabled();await expect(next).toBeEnabled();
      pendingList=response(page,evaluationPath);await next.click();
      const second=await browserData<EvaluationPage>(await pendingList,'second actual page');expect(second.page).toBe(2);expect(second.items).toHaveLength(1);
      expect(first.items.some(x=>x.id===second.items[0].id)).toBe(false);
      await expect(rows.locator('td:first-child')).toHaveText(second.items.map(x=>String(x.id)));
      await expect(next).toBeDisabled();
      pendingList=response(page,evaluationPath);await prev.click();expect(await browserData<EvaluationPage>(await pendingList,'first page again')).toEqual(first);
      await expect(rows).toHaveCount(20);
      const a=first.items[0],b=first.items[1],detailPath=(e:Evaluation)=>evaluationPath+'/'+e.id;
      const aMatch=(u:URL)=>local(u)&&u.pathname===detailPath(a);
      const bMatch=(u:URL)=>local(u)&&u.pathname===detailPath(b);
      const slow=heldResponse(page,aMatch,'GET');await slow.install();
      const details=host.locator('mat-card.detail');
      try{
        await host.getByRole('button',{name:'Ver evaluación '+a.id,exact:true}).click();
        expect(await slow.ready<Evaluation>()).toEqual(a);
        await expect(details).toHaveCount(0);
        const fresh=response(page,detailPath(b));await host.getByRole('button',{name:'Ver evaluación '+b.id,exact:true}).click();
        expect(await browserData<Evaluation>(await fresh,'current detail')).toEqual(b);
        await expect(details).toContainText('Evaluación #'+b.id);
        await slow.finish();
        await expect(details).toContainText('Evaluación #'+b.id);
      }finally{await slow.cleanup();}
      await page.route(bMatch,fail);
      try{
        const bad=response(page,detailPath(b));await host.getByRole('button',{name:'Ver evaluación '+b.id,exact:true}).click();
        expect((await bad).status()).toBe(503);await expect(detailAlert).toContainText('No fue posible cargar el detalle de la evaluación.');await expect(details).toHaveCount(0);
      }finally{await page.unroute(bMatch,fail);}
      const detail=response(page,detailPath(b));await host.getByRole('button',{name:'Reintentar detalle',exact:true}).click();
      expect(await browserData<Evaluation>(await detail,'retried detail')).toEqual(b);
      await expect(details).toContainText('Evaluación #'+b.id);await expect(detailAlert).toHaveCount(0);
      await allWidths(page,table);await allWidths(page,details);
      const generate=host.locator('.generate'),input=generate.locator('[formcontrolname="recepcionCompraId"]'),submit=generate.getByRole('button',{name:'Generar',exact:true});
      const generatePath=evaluationPath+'/recepciones/'+target.receipt.id+'/generar';
      await input.fill('0');await submit.click();await expect(page.getByText('Ingrese una recepción válida.',{exact:true})).toBeVisible();expect(writes).toEqual([]);
      await input.fill(String(target.receipt.id));
      const reject=(u:URL)=>local(u)&&u.pathname===generatePath;
      const badEnvelope=async(route:Route)=>{
        if(route.request().method()!=='POST')return route.fallback();
        await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},body:JSON.stringify({success:false,data:null,message:'QA rechazo controlado',errors:[]})});
      };
      await page.route(reject,badEnvelope);
      try{
        const bad=response(page,generatePath,'POST');await submit.click();await page.locator('app-alert-dialog').getByRole('button',{name:'Generar',exact:true}).click();expect((await bad).status()).toBe(200);
        await expect(page.getByText('No fue posible generar la evaluación.',{exact:true})).toBeVisible();
        await expect(input).toHaveValue(String(target.receipt.id));
        expect((await evaluationPage(admin,provider.id,1,100)).totalCount).toBe(21);
      }finally{await page.unroute(reject,badEnvelope);}
      const held=heldResponse(page,reject,'POST');await held.install();
      let generated:Evaluation;
      try{
        await submit.click();await page.locator('app-alert-dialog').getByRole('button',{name:'Generar',exact:true}).click();generated=await held.ready<Evaluation>();
        expect(generated).toMatchObject({recepcionCompraId:target.receipt.id,ordenCompraId:target.receipt.ordenCompraId,proveedorId:provider.id,cantidadOrdenada:4,cantidadAceptada:4});
        await expect(generate.getByRole('button',{name:'Generando...',exact:true})).toBeDisabled();
        await expect(input).not.toBeEditable();
        await expect(host.locator('.filters').getByRole('button',{name:'Aplicar',exact:true})).toBeDisabled();
        await expect(host.locator('.filters').getByRole('button',{name:'Limpiar',exact:true})).toBeDisabled();
        await expect(host.getByRole('button',{name:'Ver evaluación '+b.id,exact:true})).toBeDisabled();
        const reread=response(page,detailPath(generated));await held.finish();
        const persisted=await browserData<Evaluation>(await reread,'persisted generated evaluation');
        expect(persisted).toMatchObject({id:generated.id,recepcionCompraId:target.receipt.id,cantidadAceptada:4});
        await expect(details).toContainText('Evaluación #'+generated.id);
        await expect(input).toHaveValue('');
      }finally{await held.cleanup();}
      const after=await evaluationPage(admin,provider.id,1,100);expect(after.totalCount).toBe(22);
      const persisted=after.items.find(x=>x.recepcionCompraId===target.receipt.id);expect(persisted?.id).toBe(generated!.id);
      expect(await data<Evaluation>(await admin.post(generatePath,{data:{},maxRedirects:0}),'repeat actual generation')).toMatchObject({id:generated!.id,recepcionCompraId:target.receipt.id});
      expect((await evaluationPage(admin,provider.id,1,100)).totalCount).toBe(22);
      expect(writes).toEqual(['POST '+generatePath,'POST '+generatePath]);
      expect((await foreign.get(detailPath(generated!),{maxRedirects:0})).status()).toBe(404);
      expect((await evaluationPage(foreign,provider.id)).items).toEqual([]);
      const reader=await authenticated(QA_CLOSURE_READER,readerPermissions);
      try{
        expect((await reader.post(generatePath,{data:{},maxRedirects:0})).status()).toBe(403);
      }finally{await reader.dispose();}
      const denied=await authenticated(QA_CATALOG_DENIED,['Dashboard:Ver']);
      try{expect((await denied.get(evaluationPath,{maxRedirects:0})).status()).toBe(403);}
      finally{await denied.dispose();}
      pendingList=response(page,evaluationPath);await providerInput.fill('2147483647');await apply.click();
      expect((await browserData<EvaluationPage>(await pendingList,'actual filtered empty')).totalCount).toBe(0);
      await expect(table.getByText('No hay evaluaciones para los filtros seleccionados.',{exact:true})).toBeVisible();
      await expect(details).toHaveCount(0);await expect(next).toBeDisabled();
      pendingList=response(page,evaluationPath);await clear.click();await browserData<EvaluationPage>(await pendingList,'clear filter');
      await expect(table).toBeVisible();
      console.log('QA_EVALUATION_POPULATED=PASS seeded=21 generated=1 paging=PASS recovery=PASS stale_detail=REJECTED rbac=PASS isolation=PASS widths=16');
    });
  }finally{await ctx.dispose();}
});
