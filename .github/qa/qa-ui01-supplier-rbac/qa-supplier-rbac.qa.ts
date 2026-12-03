import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response, Route } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { ACTIONS,purchaseUser,purchasePermissions } from './qa-purchase-rbac-setup';
import type { Action } from './qa-purchase-rbac-setup';
import { QA_CATALOG_DENIED,QA_CLOSURE_READER } from './qa-closure-reader';

// Supplier document RBAC scenarios only. All fixture writes are against the disposable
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
async function guard(page:Page,path:string,c:Case,allowed:boolean){
  await page.goto(path);
  if(allowed){
    await page.waitForURL(u=>u.pathname===path);
    await expect(page.locator(c.form)).toBeVisible();
    await expect(page.locator(c.form).getByRole('heading').first()).toBeVisible();
  }else{
    await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
    await expect(page.locator(c.form)).toHaveCount(0);
  }
}
async function transition(page:Page,c:Case,doc:Document,action:'Confirmar'|'Anular',reason:string,writes:string[]){
  const host=await open(page,c,doc),path=c.base+'/'+doc.id;
  const endpoint=path+'/'+(action==='Confirmar'?c.transition:'anular');
  const trigger=host.getByRole('button',{name:action==='Confirmar'?c.confirmLabel:'Anular',exact:true});
  const modal=page.locator('.solqaryn-modal--s');
  if(action==='Anular'&&c.kind!=='invoice'){
    const reasonField=host.getByRole('textbox',{name:'Motivo de anulación',exact:true});
    await expect(trigger).toBeDisabled();
    await reasonField.fill(reason);await expect(trigger).toBeEnabled();
  }
  // Only invoices have a confirmation modal. Cancellation must send zero requests.
  if(c.kind==='invoice'){
    await trigger.click();
    await expect(modal.getByRole('heading',{name:action==='Confirmar'?'Registrar factura de proveedor':'Anular factura de proveedor',exact:true})).toBeVisible();
    await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(modal).toHaveCount(0);await expect(trigger).toBeEnabled();
    expect(writes).toEqual([]);
  }
  const matches=(u:URL)=>local(u)&&u.pathname===endpoint;
  let release!:()=>void,seen=0;
  const gate=new Promise<void>(r=>{release=r;});
  const handler=async(route:Route)=>{
    if(route.request().method()!=='POST'){await route.continue();return;}
    seen++;await gate;await route.continue();
  };
  await page.route(matches,handler);
  try{
    const pending=response(page,endpoint,'POST');
    await trigger.click();
    if(c.kind==='invoice'){
      if(action==='Anular')await modal.getByRole('textbox',{name:'Motivo',exact:true}).fill(reason);
      await modal.getByRole('button',{name:action==='Confirmar'?'Registrar':'Anular factura',exact:true}).click();
    }
    await expect.poll(()=>seen).toBe(1);
    await expect(trigger).toBeDisabled();
    release();
    const result=await browserData<Document>(await pending,'real authorized transition');
    expect(result.id).toBe(doc.id);
    expect(state(result,c)).toBe(action==='Confirmar'?c.confirmed:'Anulada');
    if(action==='Anular')expect(result.motivoAnulacion).toBe(reason);
    await expect(trigger).toHaveCount(0);
    await expect(host.getByRole('heading',{name:c.prefix+number(doc,c),exact:true})).toBeVisible();
    expect(writes).toEqual(['POST '+endpoint]);
    return result;
  }finally{release();await page.unroute(matches,handler);}
}

for(const c of cases){
  for(const profile of [...ACTIONS,'Lector','SinAcceso'] as Profile[]){
    test('supplier-rbac '+c.slug+' '+profile,async({page})=>{
      test.setTimeout(180000);
      const user=profile==='Lector'?QA_CLOSURE_READER:profile==='SinAcceso'?QA_CATALOG_DENIED:purchaseUser(profile);
      const permissions=profile==='Lector'?readerPermissions:profile==='SinAcceso'?['Dashboard:Ver']:purchasePermissions(profile);
      const ctx=await authenticated(user,permissions);
      try{
        await loginProfile(page,user);
        await actors(async(admin,foreign)=>{
          const tag=label();
          const p=await product(admin,tag);
          const provider=await post(admin,'/proveedores',{nombre:tag+'-PROVEEDOR',correo:'proveedor@example.invalid'});
          const draftInput=await candidate(admin,c,tag+'-D',provider.id,p);
          const confirmedInput=await candidate(admin,c,tag+'-C',provider.id,p);
          const createInput=await candidate(admin,c,tag+'-N',provider.id,p);
          const draft=await post(admin,c.base,draftInput.body,draftInput.key);
          const confirmed=await post(admin,c.base,confirmedInput.body,confirmedInput.key);
          const draftPath=c.base+'/'+draft.id,confirmedPath=c.base+'/'+confirmed.id;
          await post(admin,confirmedPath+'/'+c.transition);
          const beforeDraft=await read(admin,draftPath),beforeConfirmed=await read(admin,confirmedPath);
          expect(state(beforeDraft,c)).toBe('Borrador');expect(state(beforeConfirmed,c)).toBe(c.confirmed);
          const query={proveedorId:provider.id,page:1,pageSize:10};
          const list=async(actor:APIRequestContext)=>data<{items:Document[];totalCount:number}>(await actor.get(c.base,{params:query,maxRedirects:0}),'filtered document list');
          const prior=await list(admin);
          expect(prior.totalCount).toBe(2);
          expect(prior.items.map(x=>x.id).sort((a,b)=>a-b)).toEqual([draft.id,confirmed.id].sort((a,b)=>a-b));
          const writes=trackWrites(page,[c.base]);
          if(profile==='SinAcceso'){
            expect((await ctx.get(c.base,{maxRedirects:0})).status()).toBe(403);
            for(const path of [draftPath,confirmedPath]){
              expect((await ctx.get(path,{maxRedirects:0})).status()).toBe(403);
              await page.goto(path);await page.waitForURL(u=>u.pathname==='/dashboard');
              await expect(page.locator(c.detail)).toHaveCount(0);
            }
            await page.goto(c.base);await page.waitForURL(u=>u.pathname==='/dashboard');
            await expect(page.locator(c.list)).toHaveCount(0);
          }else{
            expect((await list(ctx)).items.map(x=>x.id).sort((a,b)=>a-b)).toEqual([draft.id,confirmed.id].sort((a,b)=>a-b));
            const pending=response(page,c.base);await page.goto(c.base);
            await browserData(await pending,'authenticated list');
            await visiblePermission(page.locator(c.list).getByRole('link',{name:c.createLabel,exact:true}),profile==='Crear');
            for(const doc of [beforeDraft,beforeConfirmed]){
              expect((await read(ctx,c.base+'/'+doc.id)).id).toBe(doc.id);
              const host=await open(page,c,doc),isDraft=doc.id===draft.id;
              await visiblePermission(host.getByRole('link',{name:'Editar',exact:true}),profile==='Editar'&&isDraft);
              await visiblePermission(host.getByRole('button',{name:c.confirmLabel,exact:true}),profile==='Confirmar'&&isDraft);
              const cancel=host.getByRole('button',{name:'Anular',exact:true});
              if(profile==='Anular'&&!isDraft&&c.kind!=='invoice'){
                await expect(cancel).toBeVisible();await expect(cancel).toBeDisabled();
                await expect(host.getByRole('textbox',{name:'Motivo de anulación',exact:true})).toBeVisible();
              }else await visiblePermission(cancel,profile==='Anular'&&!isDraft);
              await geometry(page,host);
            }
          }
          await guard(page,c.base+'/nueva',c,profile==='Crear');
          await guard(page,draftPath+'/editar',c,profile==='Editar');
          expect(writes).toEqual([]);
          const reason='QA anulación '+tag;
          const operations:{action:Action;url:string;method:'POST'|'PUT';body?:Record<string,unknown>;key?:string;status:number}[]=[
            {action:'Crear',url:c.base,method:'POST',body:createInput.body,key:createInput.key,status:201},
            {action:'Editar',url:draftPath,method:'PUT',body:draftInput.update,status:200},
            {action:'Confirmar',url:draftPath+'/'+c.transition,method:'POST',status:200},
            {action:'Anular',url:confirmedPath+'/anular',method:'POST',body:{motivo:reason},status:200}
          ];
          const invoke=(actor:APIRequestContext,op:typeof operations[number],suffix='')=>actor.fetch(op.url,{
            method:op.method,data:op.body,headers:op.key?{'Idempotency-Key':op.key+suffix}:undefined,maxRedirects:0
          });
          for(const op of operations.filter(x=>x.action!==profile)){
            expect((await invoke(ctx,op)).status(),profile+' forbidden '+op.action+' '+c.base).toBe(403);
          }
          for(const path of [draftPath,confirmedPath])expect([403,404]).toContain((await foreign.get(path,{maxRedirects:0})).status());
          for(const op of operations)expect([400,403,404],c.base+' foreign '+op.action).toContain((await invoke(foreign,op,'-B')).status());
          expect((await list(foreign)).items).toEqual([]);
          expect(await read(admin,draftPath)).toEqual(beforeDraft);
          expect(await read(admin,confirmedPath)).toEqual(beforeConfirmed);
          expect((await list(admin)).totalCount).toBe(prior.totalCount);
          const allowed=operations.find(x=>x.action===profile);
          if(allowed){
            let result:Document;
            if(profile==='Confirmar'||profile==='Anular'){
              result=await transition(page,c,profile==='Confirmar'?beforeDraft:beforeConfirmed,profile,reason,writes);
            }else{
              const r=await invoke(ctx,allowed);
              expect(r.status(),c.base+' allowed '+profile).toBe(allowed.status);
              result=await data<Document>(r,'authorized '+profile);
              expect(writes).toEqual([]);
            }
            const actual=await read(admin,c.base+'/'+result.id);
            expect(actual.id).toBe(result.id);
            expect(actual.proveedorId).toBe(provider.id);
            expect(state(actual,c)).toBe(profile==='Confirmar'?c.confirmed:profile==='Anular'?'Anulada':'Borrador');
            if(profile==='Editar'){
              expect(actual.id).toBe(draft.id);
              expect(actual.observaciones).toBe(draftInput.update.observaciones);
            }
            if(profile==='Crear')expect([draft.id,confirmed.id]).not.toContain(actual.id);
            if(profile==='Anular')expect(actual.motivoAnulacion).toBe(reason);
            if(profile==='Confirmar')expect(actual.id).toBe(draft.id);
            if(profile==='Anular')expect(actual.id).toBe(confirmed.id);
            expect((await list(admin)).totalCount).toBe(prior.totalCount+(profile==='Crear'?1:0));
            expect([403,404]).toContain((await foreign.get(c.base+'/'+actual.id,{maxRedirects:0})).status());
          }else expect(writes).toEqual([]);
          console.log('QA_SUPPLIER_RBAC_'+c.slug.toUpperCase()+'_'+profile.toUpperCase()+'=PASS');
        });
      }finally{await ctx.dispose();}
    });
  }
}
