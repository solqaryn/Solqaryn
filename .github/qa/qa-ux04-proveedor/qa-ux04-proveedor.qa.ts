import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response, Route } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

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


async function dialogo(page:Page,button:Locator,title:string,yes:string,accept:boolean,writes:string[]){
  const n=writes.length;
  await expect(button).toBeEnabled();await button.click();
  const dialog=page.locator('app-alert-dialog');
  await expect(dialog.getByRole('heading',{name:title,exact:true})).toBeVisible();
  expect(writes).toHaveLength(n);
  await dialog.getByRole('button',{name:accept?yes:'Volver',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  if(!accept)expect(writes).toHaveLength(n);
}
test('UX04E proveedor: confirmación y anulación de devolución y nota',async({page})=>{
  test.setTimeout(240000);
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.PHASE7_ADMIN_USERNAME!);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  const selector=page.locator('app-tenant-selector');
  await Promise.race([page.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
  if(await selector.isVisible()){await selector.getByLabel('ID de empresa',{exact:true}).fill('1');await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();}
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});
  await actors(async(admin,foreign)=>{
    const writes=trackWrites(page,['/devoluciones-proveedor','/notas-credito-proveedor']);
    for(const c of cases.filter(x=>x.kind!=='invoice')){
      const tag=label(),p=await product(admin,tag);
      const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
      const input=await candidate(admin,c,tag,provider.id,p);
      const draft=await post(admin,c.base,input.body,input.key),endpoint=c.base+'/'+draft.id;
      const original=await read(admin,endpoint);expect(state(original,c)).toBe('Borrador');
      await page.setViewportSize({width:320,height:900});
      const loaded=response(page,endpoint);
      await page.goto(endpoint);expect((await loaded).ok()).toBe(true);
      const host=page.locator(c.detail),action=host.getByRole('button',{name:c.confirmLabel,exact:true});
      await expect(action).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
      const titulo=c.kind==='return'?'Confirmar devolución a proveedor':'Registrar nota de crédito de proveedor';
      await dialogo(page,action,titulo,c.confirmLabel,false,writes);
      expect(await read(admin,endpoint)).toEqual(original);
      const transicion=endpoint+'/'+c.transition;
      const rp=response(page,transicion,'POST');await dialogo(page,action,titulo,c.confirmLabel,true,writes);
      const confirmed=await browserData<Document>(await rp,'transición real');
      expect(state(confirmed,c)).toBe(c.confirmed);
      expect(state(await read(admin,endpoint),c)).toBe(c.confirmed);
      expect([403,404]).toContain((await foreign.get(endpoint,{maxRedirects:0})).status());
      await page.setViewportSize({width:390,height:900});
      const cancel=host.getByRole('button',{name:'Anular',exact:true});
      await host.getByLabel('Motivo de anulación',{exact:true}).fill(tag+'-ANULAR');
      const tituloAnular=c.kind==='return'?'Anular devolución a proveedor':'Anular nota de crédito de proveedor';
      const antesAnular=await read(admin,endpoint);
      await dialogo(page,cancel,tituloAnular,'Anular',false,writes);
      expect(await read(admin,endpoint)).toEqual(antesAnular);
      // A second rejection also produces no write.
      const n=writes.length;
      await cancel.click();
      const dialog=page.locator('app-alert-dialog');await expect(dialog.getByRole('heading',{name:tituloAnular,exact:true})).toBeVisible();
      expect(writes).toHaveLength(n);
      await dialog.getByRole('button',{name:'Volver',exact:true}).click();await expect(dialog).toHaveCount(0);
      expect(writes).toHaveLength(n);
      await page.setViewportSize({width:1280,height:900});
      const ar=response(page,endpoint+'/anular','POST');await dialogo(page,cancel,tituloAnular,'Anular',true,writes);
      expect((await ar).request().postDataJSON()).toEqual({motivo:tag+'-ANULAR'});
      expect(state(await browserData<Document>(await ar,'anulación real'),c)).toBe('Anulada');
      expect(state(await read(admin,endpoint),c)).toBe('Anulada');
      const reread=response(page,endpoint);await page.reload();
      const reloaded=await browserData<Document>(await reread,'lectura posterior a recarga');
      expect(reloaded.id).toBe(draft.id);expect(state(reloaded,c)).toBe('Anulada');
      if(c.kind==='return')await expect(host.locator('.page-header p').filter({hasText:/ · Anulada$/})).toHaveCount(1);
      else await expect(host.locator('dd').filter({hasText:/^Anulada$/})).toBeVisible();
      await expect(host.getByRole('button',{name:'Anular',exact:true})).toHaveCount(0);
      expect(writes.filter(x=>x==='POST '+transicion)).toHaveLength(1);
      expect(writes.filter(x=>x==='POST '+endpoint+'/anular')).toHaveLength(1);
    }
  });
});
