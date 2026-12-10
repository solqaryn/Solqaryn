import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Response, Route } from '@playwright/test';
import { QA_CLOSURE_READER, QA_CATALOG_DENIED } from './qa-closure-reader';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Doc={id:number;estado:number|string;ventaId?:number;facturaId?:number;detalles?:{id:number;ventaDetalleId?:number;cantidad:number}[]};
type Listing={items:Doc[];page:number;pageSize:number;totalCount:number;totalPages:number};
type Envelope<T>={success:boolean;data:T};
function fixture(path:string){
  const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=m[path],id=item&&'url' in item?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
  expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);const j=await r.json() as Envelope<T>;
  expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(tenant:number,user:string){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(user==='e2e_admin');return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function post(ctx:APIRequestContext,path:string,body:Record<string,unknown>={},key?:string){
 return data<Doc>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),path);
}
function response(page:Page,path:string,params:Record<string,string|null>={}){
 return page.waitForResponse(r=>{const u=new URL(r.url());return r.request().method()==='GET'&&match(u,path)&&Object.entries(params).every(([k,v])=>v===null?!u.searchParams.has(k):u.searchParams.get(k)===v);},{timeout:45000});
}
async function browserData(r:Response){
 const headers=await r.request().allHeaders();expect(headers['x-empresa-id']).toBe('1');expect(headers.authorization?.startsWith('Bearer ')).toBe(true);
 return data<Listing>(r,'browser list');
}
const path='/cuentas-por-pagar';
type Account={id:number;facturaProveedorId:number;proveedorId:number;moneda:string;estado:number;condicionPago:number;saldo:number;montoOriginal:number;montoAplicado:number;aplicaciones:{id:number;idempotencyKey:string;tipo:number;monto:number;referenciaExterna:string|null;revertida:boolean}[]};
type AccountPage={items:Account[];page:number;pageSize:number;totalCount:number;totalPages:number};
async function read<T>(ctx:APIRequestContext,endpoint:string,params:Record<string,string|number>={}){
 return data<T>(await ctx.get(endpoint,{params,maxRedirects:0}),'read '+endpoint);
}
async function create<T>(ctx:APIRequestContext,endpoint:string,body:Record<string,unknown>,key?:string){
 return data<T>(await ctx.post(endpoint,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),'write '+endpoint);
}
async function createAccounts(admin:APIRequestContext){
 const source=await read<{proveedorId:number;detalles:{productoId:number;productoVarianteId:number|null}[]}>(admin,'/ordenes-compra/'+fixture('/ordenes-compra/1/editar'));
 expect(source.detalles).not.toHaveLength(0);
 const almacenId=fixture('/almacenes/1/editar');
 const line=source.detalles[0],proveedorId=source.proveedorId;
 expect(proveedorId).toBeGreaterThan(0);expect(line.productoId).toBeGreaterThan(0);
 const tag='QA-CXP-'+Date.now().toString(36);
 const accounts:Account[]=[];
 for(let i=0;i<11;i++){
  const label=tag+'-'+i;
  const order=await create<{id:number}>(admin,'/ordenes-compra',{proveedorId,moneda:'HNL',observaciones:label,
   fechaEsperadaUtc:new Date(Date.now()+7*86400000).toISOString(),detalles:[{productoId:line.productoId,productoVarianteId:line.productoVarianteId,cantidadOrdenada:2,precioUnitario:100,descuento:0,impuesto:0}]},label+'-OC');
  await create(admin,'/ordenes-compra/'+order.id+'/enviar-aprobacion',{});
  await create(admin,'/ordenes-compra/'+order.id+'/aprobar',{});
  const approved=await read<{estado:number|string;detalles:{id:number}[]}>(admin,'/ordenes-compra/'+order.id);
  expect([3,'Aprobada']).toContain(approved.estado);expect(approved.detalles).toHaveLength(1);
  const ordenCompraDetalleId=approved.detalles[0].id;
  const receipt=await create<{id:number}>(admin,'/recepciones-compra',{ordenCompraId:order.id,observaciones:label,
   detalles:[{ordenCompraDetalleId,almacenId,cantidadRecibida:2,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]},label+'-RC');
  await create(admin,'/recepciones-compra/'+receipt.id+'/confirmar',{});
  const received=await read<{estado:number|string}>(admin,'/recepciones-compra/'+receipt.id);
  expect([2,'Recibida']).toContain(received.estado);
  const invoice=await create<{id:number}>(admin,'/facturas-proveedor',{proveedorId,ordenCompraId:order.id,numeroFactura:label,
   fechaEmisionUtc:new Date().toISOString(),moneda:'HNL',observaciones:label,detalles:[{ordenCompraDetalleId,cantidadFacturada:2,precioUnitario:100,descuento:0,impuesto:0}]});
  await create(admin,'/facturas-proveedor/'+invoice.id+'/registrar',{});
  const registered=await read<{estado:number|string;total:number}>(admin,'/facturas-proveedor/'+invoice.id);
  expect([2,'Registrada']).toContain(registered.estado);
  const cuenta=await create<Account>(admin,path+'/generar',{facturaProveedorId:invoice.id,condicionPago:2,fechaVencimientoUtc:new Date(Date.now()+(30+i)*86400000).toISOString()});
  const saved=await read<Account>(admin,path+'/'+cuenta.id);
  expect(saved.facturaProveedorId).toBe(invoice.id);expect(saved.proveedorId).toBe(proveedorId);
  expect(saved.saldo).toBe(registered.total);expect(saved.estado).toBe(1);expect(saved.aplicaciones).toEqual([]);
  accounts.push(saved);
 }
 expect(new Set(accounts.map(a=>a.id)).size).toBe(11);
 return accounts;
}
function apiResponse(page:Page,endpoint:string,params:Record<string,string|null>={},method='GET'){
 return page.waitForResponse(r=>{const u=new URL(r.url());return r.request().method()===method&&match(u,endpoint)&&Object.entries(params).every(([k,v])=>v===null?!u.searchParams.has(k):u.searchParams.get(k)===v);},{timeout:45000});
}
async function login(page:Page,user:string){
 await page.goto('/login');await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
const failure=async(r:Route)=>{
 if(r.request().method()!=='GET')return r.fallback();
 await r.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte',errors:[]}});
};
test('cxp real paging detail recovery and operation identity',async({page,browser})=>{
 test.setTimeout(480000);
 const admin=await actor(1,'e2e_admin');
 try{
  const seeded=await createAccounts(admin),seedIds=seeded.map(a=>a.id);
  console.log('QA_CXP_STAGE=fixtures_persisted');
  const actual=await read<AccountPage>(admin,path,{page:1,pageSize:100});
  expect(actual.items.map(a=>a.id)).toEqual(expect.arrayContaining(seedIds));
  expect(actual.totalCount).toBe(actual.items.length);expect(actual.totalCount).toBeGreaterThanOrEqual(11);
  for(const [tenant,user] of [[2,'e2e_admin'],[1,QA_CATALOG_DENIED]] as const){
   const restricted=await actor(tenant,user);
   try{
    const result=await restricted.get(path,{params:{page:1,pageSize:100},maxRedirects:0});
    if(tenant===2){
     const other=await data<AccountPage>(result,'other tenant');
     expect(other.items.some(a=>seedIds.includes(a.id))).toBe(false);
     expect([403,404]).toContain((await restricted.get(path+'/'+seeded[0].id,{maxRedirects:0})).status());
    }else expect(result.status()).toBe(403);
   }finally{await restricted.dispose();}
  }
  await page.setViewportSize({width:1280,height:900});await login(page,'e2e_admin');
  const host=page.locator('app-cuentas-por-pagar'),table=host.getByRole('region',{name:'Tabla de cuentas por pagar'}),rows=table.locator('tbody tr');
  const pager=host.locator('mat-paginator'),listAlert=host.getByRole('alert').filter({hasText:'No fue posible cargar las cuentas por pagar.'});
  const detail=host.locator('mat-card.detail'),detailRetry=host.getByRole('button',{name:'Reintentar detalle',exact:true});
  const loading=host.locator('[role="status"][aria-busy="true"]');
  const filter=host.locator('.filters'),provider=filter.getByRole('spinbutton',{name:'Proveedor ID'}),currency=filter.getByRole('textbox',{name:'Moneda'});
  function pending(n=1,size=20,extra:Record<string,string|null>={}){
   return apiResponse(page,path,{page:String(n),pageSize:String(size),...extra});
  }
  async function render(response:Response,n:number,size:number,expected?:number[]){
   const headers=await response.request().allHeaders();expect(headers['x-empresa-id']).toBe('1');expect(headers.authorization?.startsWith('Bearer ')).toBe(true);
   const v=await data<AccountPage>(response,'browser account list');
   expect(v.page).toBe(n);expect(v.pageSize).toBe(size);expect(v.totalPages).toBe(Math.ceil(v.totalCount/size));
   if(expected)expect(v.items.map(a=>a.id)).toEqual(expected);
   await expect(listAlert).toHaveCount(0);await expect(loading).toHaveCount(0);
   if(v.items.length)await expect(rows.locator('td:first-child')).toHaveText(v.items.map(a=>String(a.id)));
   else await expect(host.getByText('No hay cuentas por pagar para los filtros seleccionados.',{exact:true})).toBeVisible();
   await expect(pager).toBeVisible();
   return v;
  }
  const listMatch=(u:URL)=>match(u,path);
  await page.route(listMatch,failure);
  try{
   const first=pending();await page.goto(path);expect((await first).status()).toBe(503);
   await expect(listAlert).toBeVisible();await expect(table).toHaveCount(0);
  }finally{await page.unroute(listMatch,failure);}
  const corrupt=async(r:Route)=>{
   if(r.request().method()!=='GET')return r.fallback();
   const res=await r.fetch({maxRedirects:0,maxRetries:0});expect(res.ok()).toBe(true);
   const value=await res.json() as Envelope<AccountPage>;
   expect(value.data.items.length).toBeGreaterThan(1);
   await r.fulfill({response:res,json:{...value,data:{...value.data,items:[value.data.items[0],...value.data.items.slice(0,-1)]}}});
  };
  const retry=host.getByRole('button',{name:'Reintentar',exact:true});
  await page.route(listMatch,corrupt);
  try{const p=pending();await retry.click();expect((await p).status()).toBe(200);await expect(listAlert).toBeVisible();await expect(table).toHaveCount(0);}
  finally{await page.unroute(listMatch,corrupt);}
  let p=pending();await retry.click();
  await render(await p,1,20,actual.items.slice(0,20).map(a=>a.id));
  console.log('QA_CXP_STAGE=list_recovery');
  const sizeSelect=pager.getByRole('combobox');
  const targets=pager.locator('.mat-mdc-paginator-touch-target');
  const navigation=pager.locator('.mat-mdc-paginator-range-actions button');
  async function verifyPaginatorHitArea(){
   await expect(sizeSelect).toBeVisible();
   await expect(sizeSelect).toBeEnabled();
   await expect(navigation).toHaveCount(4);
   // Chromium exposes auxiliary targets independently of the four navigation buttons.
   // Require at least one target and check every actual node, never a vacuous array.
   await expect.poll(()=>targets.count()).toBeGreaterThan(0);
   await expect.poll(()=>targets.evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>getComputedStyle(n).pointerEvents==='none'))).toBe(true);
   await expect.poll(()=>navigation.evaluateAll(nodes=>nodes.every(n=>{const box=n.getBoundingClientRect();return box.width>=44&&box.height>=44;}))).toBe(true);
   // Trial checks real hit testing; no force click or synthetic dispatch.
   await sizeSelect.click({trial:true,timeout:10000});
  }
  await verifyPaginatorHitArea();
  await sizeSelect.click({timeout:10000});await expect(sizeSelect).toHaveAttribute('aria-expanded','true');
  p=pending(1,10);await page.getByRole('listbox').getByRole('option',{name:'10',exact:true}).click();
  await render(await p,1,10,actual.items.slice(0,10).map(a=>a.id));
  await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
  await sizeSelect.focus();
  await sizeSelect.press('Enter');
  await expect(sizeSelect).toHaveAttribute('aria-expanded','true');
  await expect(page.getByRole('listbox')).toBeVisible();
  await sizeSelect.press('Escape');
  await expect(sizeSelect).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
  console.log('QA_CXP_STAGE=paginator_pointer_and_keyboard');
  await provider.fill('2147483647'); // unapplied draft must not leak into pagination
  const next=pager.getByRole('button',{name:'Página siguiente',exact:true}),prev=pager.getByRole('button',{name:'Página anterior',exact:true});
  p=pending(2,10,{proveedorId:null});await next.click();await render(await p,2,10,actual.items.slice(10,20).map(a=>a.id));
  await expect(prev).toBeEnabled();
  p=pending(1,10,{proveedorId:null});await prev.click();await render(await p,1,10,actual.items.slice(0,10).map(a=>a.id));
  const disappeared=(u:URL)=>listMatch(u)&&u.searchParams.get('page')==='2';
  const vanished=async(r:Route)=>{
   if(r.request().method()!=='GET')return r.fallback();
   const res=await r.fetch({maxRedirects:0,maxRetries:0});const v=await res.json() as Envelope<AccountPage>;
   expect(res.ok()).toBe(true);expect(v.success).toBe(true);
   await r.fulfill({response:res,json:{...v,data:{...v.data,items:[],totalCount:10,totalPages:1}}});
  };
  await page.route(disappeared,vanished);
  try{
   const recovered=pending(1,10,{proveedorId:null});await next.click();await render(await recovered,1,10,actual.items.slice(0,10).map(a=>a.id));
   await expect(prev).toBeDisabled();
   console.log('QA_LOTE18_CXP_PAGE_RECOVERY=PASS');
  }finally{await page.unroute(disappeared,vanished);}
  let getCount=0;const observe=(req:import('@playwright/test').Request)=>{if(req.method()==='GET'&&listMatch(new URL(req.url())))getCount++;};
  page.on('request',observe);
  try{
   await provider.fill('0');await filter.getByRole('button',{name:'Filtrar',exact:true}).click();
   await expect(listAlert).toContainText('Verifica los identificadores');await expect(table).toHaveCount(0);
   expect(getCount).toBe(0);
  }finally{page.off('request',observe);}
  p=pending(1,10,{proveedorId:null,moneda:null});await filter.getByRole('button',{name:'Limpiar',exact:true}).click();await render(await p,1,10);
  await currency.fill('hnl');p=pending(1,10,{moneda:'HNL'});await filter.getByRole('button',{name:'Filtrar',exact:true}).click();
  const filtered=await render(await p,1,10);expect(filtered.items.every(a=>a.moneda==='HNL')).toBe(true);
  await provider.fill('2147483647');p=pending(1,10,{proveedorId:'2147483647',moneda:'HNL'});
  await filter.getByRole('button',{name:'Filtrar',exact:true}).click();expect((await render(await p,1,10)).totalCount).toBe(0);
  p=pending(1,10,{proveedorId:null,moneda:null});await filter.getByRole('button',{name:'Limpiar',exact:true}).click();
  let visible=await render(await p,1,10);
  console.log('QA_CXP_STAGE=paging_and_filters');
  const selected=visible.items.find(a=>seedIds.includes(a.id));if(!selected)throw Error('no visible seeded account');
  const other=visible.items.find(a=>a.id!==selected.id);if(!other)throw Error('second account absent');
  const endpoint=path+'/'+selected.id;
  const open=async(id:number)=>{const ix=visible.items.findIndex(a=>a.id===id);expect(ix).toBeGreaterThanOrEqual(0);await rows.nth(ix).getByRole('button',{name:'Ver detalle de cuenta por pagar'}).click();};
  const detailMatch=(u:URL)=>match(u,endpoint);
  await page.route(detailMatch,failure);
  try{const d=apiResponse(page,endpoint);await open(selected.id);expect((await d).status()).toBe(503);await expect(detailRetry).toBeVisible();await expect(detail).toHaveCount(0);}
  finally{await page.unroute(detailMatch,failure);}
  const wrong=async(r:Route)=>{
   if(r.request().method()!=='GET')return r.fallback();
   const res=await r.fetch({maxRedirects:0,maxRetries:0});const v=await res.json() as Envelope<Account>;
   expect(res.ok()).toBe(true);expect(v.data.id).toBe(selected.id);
   await r.fulfill({response:res,json:{...v,data:{...v.data,id:other.id}}});
  };
  await page.route(detailMatch,wrong);
  try{const d=apiResponse(page,endpoint);await detailRetry.click();expect((await d).status()).toBe(200);await expect(detailRetry).toBeVisible();await expect(detail).toHaveCount(0);}
  finally{await page.unroute(detailMatch,wrong);}
  let d=apiResponse(page,endpoint);await detailRetry.click();expect((await data<Account>(await d,'recovered detail')).id).toBe(selected.id);
  await expect(detail.locator('mat-card-title')).toContainText('Cuenta #'+selected.id+' ·');
  d=apiResponse(page,path+'/'+other.id);await open(other.id);await d;
  await expect(detail.locator('mat-card-title')).toContainText('Cuenta #'+other.id+' ·');
  d=apiResponse(page,endpoint);await open(selected.id);await d;
  await expect(detail.locator('mat-card-title')).toContainText('Cuenta #'+selected.id+' ·');
  console.log('QA_CXP_STAGE=detail_recovery');
  const initial=await read<Account>(admin,endpoint);
  expect(initial.saldo).toBeGreaterThan(5);expect(initial.aplicaciones).toEqual([]);
  const applyForm=detail.locator('.apply-form'),amount=applyForm.getByRole('spinbutton',{name:'Monto'}),reference=applyForm.getByRole('textbox',{name:'Referencia'}),apply=applyForm.getByRole('button',{name:'Aplicar',exact:true});
  const postPath=endpoint+'/aplicaciones';
  type Payload={tipo:number;monto:number;idempotencyKey:string;referenciaExterna:string|null;fechaAplicacionUtc:string};
  let firstBody:Payload|undefined;
  const failBefore=async(r:Route)=>{
   if(r.request().method()!=='POST')return r.fallback();
   firstBody=r.request().postDataJSON() as Payload;
   await r.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte',errors:[]}});
  };
  const postMatch=(u:URL)=>match(u,postPath);
  await amount.fill('1');await reference.fill('QA CXP reintento');
  await page.route(postMatch,failBefore);
  try{
   const req=apiResponse(page,postPath,{},'POST');await apply.click();expect((await req).status()).toBe(503);
   await expect(detailRetry).toBeVisible();await expect(detail).toHaveCount(0);
  }finally{await page.unroute(postMatch,failBefore);}
  await expect(host.getByText('Los saldos requieren una nueva consulta para confirmar el resultado de la operación.',{exact:true})).toBeVisible();
  await expect(table).toHaveCount(0);
  expect(firstBody?.idempotencyKey).toBeTruthy();expect((await read<Account>(admin,endpoint)).aplicaciones).toEqual([]);
  p=pending(1,10);d=apiResponse(page,endpoint);await detailRetry.click();
  visible=await render(await p,1,10);await d;
  expect(visible.items.find(a=>a.id===selected.id)?.saldo).toBeCloseTo(initial.saldo,4);
  await expect(amount).toHaveValue('1');await expect(reference).toHaveValue('QA CXP reintento');
  let sent=apiResponse(page,postPath,{},'POST');p=pending(1,10);d=apiResponse(page,endpoint);
  await apply.click();const reply=await sent;expect(reply.request().postDataJSON()).toEqual(firstBody);
  const saved=await data<Account>(reply,'same-key application');expect(saved.saldo).toBeCloseTo(initial.saldo-1,4);
  visible=await render(await p,1,10);await d;await expect(detail.locator('mat-card-title')).toContainText('Cuenta #'+selected.id+' ·');
  expect((await read<Account>(admin,endpoint)).aplicaciones).toHaveLength(1);
  await expect(amount).toHaveValue('');
  let persistedBody:Payload|undefined;
  const failAfter=async(r:Route)=>{
   if(r.request().method()!=='POST')return r.fallback();
   persistedBody=r.request().postDataJSON() as Payload;
   const actual=await r.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
   const value=await actual.json() as Envelope<Account>;
   expect(value.success).toBe(true);expect(value.data.aplicaciones.some(a=>a.idempotencyKey===persistedBody?.idempotencyKey)).toBe(true);
   await r.fulfill({response:actual,status:503,json:{success:false,data:null,message:'QA respuesta perdida',errors:[]}});
  };
  await amount.fill('2');await reference.fill('QA CXP respuesta perdida');
  await page.route(postMatch,failAfter);
  try{sent=apiResponse(page,postPath,{},'POST');await apply.click();expect((await sent).status()).toBe(503);await expect(detailRetry).toBeVisible();}
  finally{await page.unroute(postMatch,failAfter);}
  expect(persistedBody?.idempotencyKey).toBeTruthy();expect(persistedBody?.idempotencyKey).not.toBe(firstBody?.idempotencyKey);
  const actualAfter=await read<Account>(admin,endpoint);expect(actualAfter.saldo).toBeCloseTo(initial.saldo-3,4);
  expect(actualAfter.aplicaciones).toHaveLength(2);
  await expect(table).toHaveCount(0);
  p=pending(1,10);d=apiResponse(page,endpoint);await detailRetry.click();
  visible=await render(await p,1,10);await d;
  expect(visible.items.find(a=>a.id===selected.id)?.saldo).toBeCloseTo(initial.saldo-3,4);
  await expect(detail.locator('.application')).toHaveCount(2);await expect(amount).toHaveValue('');
  expect((await read<Account>(admin,endpoint)).aplicaciones.filter(a=>a.idempotencyKey===persistedBody?.idempotencyKey)).toHaveLength(1);
  console.log('QA_CXP_STAGE=application_reconciliation');
  for(const viewport of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:viewport.width,height:viewport.height});await expect(detail).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
   await verifyPaginatorHitArea();
   await sizeSelect.click({timeout:10000});
   await expect(sizeSelect).toHaveAttribute('aria-expanded','true');
   await expect(page.getByRole('listbox')).toBeVisible();
   await sizeSelect.press('Escape');
   await expect(sizeSelect).toHaveAttribute('aria-expanded','false');
   await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
  }
  console.log('QA_CXP_PAGINATOR_HIT_AREA=PASS widths=16 pointer=PASS keyboard=PASS navigation=44px');
  await page.setViewportSize({width:1280,height:900});
  const readerCtx=await browser.newContext({baseURL:front,storageState:{cookies:[],origins:[{origin:front,localStorage:[{name:'solqaryn_empresa_solicitada_id',value:'1'}]}]}});
  try{
   const readerPage=await readerCtx.newPage();await login(readerPage,QA_CLOSURE_READER);
   const readerHost=readerPage.locator('app-cuentas-por-pagar');
   const rp=apiResponse(readerPage,path,{page:'1',pageSize:'20'});await readerPage.goto(path);
   const readerData=await data<AccountPage>(await rp,'reader accounts');expect(readerData.items.map(a=>a.id)).toContain(selected.id);
   const readerRows=readerHost.getByRole('region',{name:'Tabla de cuentas por pagar'}).locator('tbody tr');
   const rd=apiResponse(readerPage,endpoint);
   await readerRows.nth(readerData.items.findIndex(a=>a.id===selected.id)).getByRole('button',{name:'Ver detalle de cuenta por pagar'}).click();
   await rd;await expect(readerHost.locator('mat-card.detail')).toBeVisible();
   await expect(readerHost.getByRole('button',{name:'Generar',exact:true})).toHaveCount(0);
   await expect(readerHost.locator('.apply-form')).toHaveCount(0);await expect(readerHost.getByRole('button',{name:'Revertir',exact:true})).toHaveCount(0);
   await expect(readerHost.getByRole('button',{name:'Anular cuenta',exact:true})).toHaveCount(0);
  }finally{await readerCtx.close();}
  const reader=await actor(1,QA_CLOSURE_READER);
  try{
   expect((await reader.post(postPath,{data:firstBody,maxRedirects:0})).status()).toBe(403);
  }finally{await reader.dispose();}
  console.log('QA_CXP_STAGE=rbac_and_isolation');
  // Successful operations through their actual UI, not through fixture APIs.
  // Confirm the same account is re-read after each operation.
  const dialog=page.getByRole('dialog');
  for(const [index,app] of actualAfter.aplicaciones.entries()){
   const application=detail.locator('.application').filter({hasText:app.referenciaExterna!});
   await application.getByRole('button',{name:'Revertir',exact:true}).click();
   await expect(dialog.getByRole('heading',{name:'Revertir aplicación',exact:true})).toBeVisible();
   if(index===0){
    await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.cdk-overlay-backdrop')).toHaveCount(0);
    expect((await read<Account>(admin,endpoint)).aplicaciones.find(a=>a.id===app.id)?.revertida).toBe(false);
    await application.getByRole('button',{name:'Revertir',exact:true}).click();
    await expect(dialog.getByRole('heading',{name:'Revertir aplicación',exact:true})).toBeVisible();
   }
   await dialog.getByRole('textbox',{name:'Motivo',exact:true}).fill('Reversión de aplicación QA '+index);
   const reversed=apiResponse(page,endpoint+'/aplicaciones/revertir',{},'POST');
   p=pending(1,10);d=apiResponse(page,endpoint);
   await dialog.getByRole('button',{name:'Revertir',exact:true}).click();
   const reply=await data<Account>(await reversed,'UI reversal');
   expect(reply.id).toBe(selected.id);
   expect(reply.aplicaciones.find(a=>a.id===app.id)?.revertida).toBe(true);
   await render(await p,1,10);await d;
   await expect(dialog).toHaveCount(0);
   await expect(detail.locator('.application').filter({hasText:app.referenciaExterna!}).getByText('Revertida',{exact:true})).toBeVisible();
  }
  const fullyReversed=await read<Account>(admin,endpoint);
  expect(fullyReversed.saldo).toBeCloseTo(initial.saldo,4);expect(fullyReversed.aplicaciones.every(a=>a.revertida)).toBe(true);
  await detail.getByRole('button',{name:'Anular cuenta',exact:true}).click();
  await expect(dialog.getByRole('heading',{name:'Anular cuenta por pagar',exact:true})).toBeVisible();
  await dialog.getByRole('textbox',{name:'Motivo',exact:true}).fill('Anulación en MySQL descartable QA');
  const cancelled=apiResponse(page,endpoint+'/anular',{},'POST');p=pending(1,10);d=apiResponse(page,endpoint);
  await dialog.getByRole('button',{name:'Anular',exact:true}).click();
  const cancelledAccount=await data<Account>(await cancelled,'UI annulment');
  expect(cancelledAccount.id).toBe(selected.id);expect(cancelledAccount.estado).toBe(4);
  await render(await p,1,10);await d;
  await expect(detail.locator('mat-card-title')).toHaveText('Cuenta #'+selected.id+' · Anulada');
  expect((await read<Account>(admin,endpoint)).estado).toBe(4);
  await expect(dialog).toHaveCount(0);
  console.log('QA_CXP_STAGE=reversals_and_annulment');
  const invoiceId=fixture('/facturas-proveedor/1');
  expect((await read<AccountPage>(admin,path,{page:1,pageSize:20,facturaProveedorId:invoiceId})).totalCount).toBe(0);
  const form=host.locator('.form-grid');
  await form.getByRole('spinbutton',{name:'Factura proveedor ID'}).fill(String(invoiceId));
  await form.locator('input[type="date"]').fill(new Date(Date.now()+60*86400000).toISOString().slice(0,10));
  const generated=apiResponse(page,path+'/generar',{},'POST');p=pending(1,10);
  await form.getByRole('button',{name:'Generar',exact:true}).click();
  const obligation=await data<Account>(await generated,'UI generation');
  expect(obligation.facturaProveedorId).toBe(invoiceId);expect(obligation.condicionPago).toBe(2);
  await render(await p,1,10);
  await expect(detail.locator('mat-card-title')).toHaveText('Cuenta #'+obligation.id+' · Pendiente');
  const persisted=await read<Account>(admin,path+'/'+obligation.id);
  expect(persisted.facturaProveedorId).toBe(invoiceId);
  console.log('QA_CXP_INTEGRAL=PASS seeded=11 paging=PASS draft_filter=ISOLATED list_recovery=PASS detail_identity=PASS retry_key=PASS lost_response=RECONCILED rbac=PASS isolation=PASS widths=16 reversal=PASS annul=PASS generation=PASS');
 }finally{await admin.dispose();}
});
