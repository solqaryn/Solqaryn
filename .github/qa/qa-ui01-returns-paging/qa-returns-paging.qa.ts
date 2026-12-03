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
const path='/devoluciones-clientes';
const title='returns populated second-page recovery and filters';
const pageParams={page:'1',pageSize:'20',estado:null,ventaId:null};
const state=(d:Doc)=>typeof d.estado==='number'?['Borrador','Confirmada','Anulada'][d.estado-1]:d.estado;
const ids=(a:Doc[])=>a.map(d=>d.id);
async function list(ctx:APIRequestContext,params:Record<string,number|string>){
 return data<Listing>(await ctx.get(path,{params,maxRedirects:0}),'return page');
}
async function createPopulation(admin:APIRequestContext){
 const tag='QA-DP-'+Date.now().toString(36);
 const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
 const payment=manifest['/facturas/1/pagos'];
 if(!payment||!('url' in payment)||!payment.paymentMethod)throw Error('local payment fixture');
 const color=await post(admin,'/colores',{nombre:tag,codigoVisual:'#355C7D'});
 const sku=(tag+'-SKU').toUpperCase();
 const product=await data<Doc>(await admin.post('/productos',{multipart:{
  Nombre:tag,Descripcion:'Producto aislado para paginación QA',AlmacenInicialId:String(fixture('/almacenes/1/editar')),
  Cantidad:'30',Costo:'100',Precio:'180',UmbralStockBajo:'1',
  'Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':sku,
  'Variantes[0].Cantidad':'30','Variantes[0].Costo':'100','Variantes[0].Precio':'180',
  'Variantes[0].UmbralStockBajo':'1','Variantes[0].Activo':'true'
 },maxRedirects:0}),'isolated product');
 const variants=await data<{id:number;sku:string;productoId:number;activo:boolean}[]>(await admin.get('/productos/'+product.id+'/variantes',{maxRedirects:0}),'variant');
 const matches=variants.filter(v=>v.sku===sku&&v.productoId===product.id&&v.activo);
 expect(matches).toHaveLength(1);
 const customer=fixture('/clientes/1/editar'),created:Doc[]=[];
 for(let i=0;i<23;i++){
  const label=tag+'-'+i;
  const sale=await post(admin,'/ventas',{clienteId:customer,clienteNombre:label,metodoPago:payment.paymentMethod.codigo,estadoPago:'Pendiente',notas:label,
   envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',
   detalles:[{productoId:product.id,productoVarianteId:matches[0].id,cantidad:1,precioUnitario:180}]});
  await post(admin,'/ventas/'+sale.id+'/confirmar');
  const confirmed=await data<Doc>(await admin.get('/ventas/'+sale.id,{maxRedirects:0}),'confirmed sale');
  expect(confirmed.estado).toBe('Confirmada');expect(confirmed.detalles).toHaveLength(1);
  const invoice=await data<Doc>(await admin.get('/facturas/venta/'+sale.id,{maxRedirects:0}),'linked invoice');
  expect(invoice.ventaId).toBe(sale.id);
  const detailId=confirmed.detalles![0].id;
  const record=await post(admin,path,{ventaId:sale.id,facturaId:invoice.id,observaciones:label,
   detalles:[{ventaDetalleId:detailId,cantidad:1,resolucion:3}]},label);
  if(i>=21)await post(admin,path+'/'+record.id+'/confirmar');
  if(i===22)await post(admin,path+'/'+record.id+'/anular',{motivo:label});
  const readback=await data<Doc>(await admin.get(path+'/'+record.id,{maxRedirects:0}),'persisted return');
  expect(readback.ventaId).toBe(sale.id);expect(readback.facturaId).toBe(invoice.id);
  expect(readback.detalles).toHaveLength(1);expect(readback.detalles![0].ventaDetalleId).toBe(detailId);
  expect(state(readback)).toBe(i===22?'Anulada':i===21?'Confirmada':'Borrador');
  created.push(readback);
 }
 expect(new Set(ids(created)).size).toBe(23);
 expect(new Set(created.map(d=>d.ventaId)).size).toBe(23);
 return created;
}
test(title,async({page})=>{
 test.setTimeout(480000);
 const admin=await actor(1,'e2e_admin');
 try{
  const baseline=await list(admin,{page:1,pageSize:100});
  expect(baseline.totalCount).toBe(baseline.items.length);
  const created=await createPopulation(admin);
  const all=await list(admin,{page:1,pageSize:100});
  expect(all.totalCount).toBe(baseline.totalCount+23);
  expect(all.items.length).toBe(all.totalCount);
  expect(ids(all.items)).toEqual([...ids(all.items)].sort((a,b)=>b-a));
  expect(ids(all.items)).toEqual(expect.arrayContaining(ids(created)));
  expect(all.totalCount).toBeGreaterThan(20);expect(all.totalCount).toBeLessThanOrEqual(40);
  // Scope the page boundary as well as individual records. No business data is
  // written outside the disposable localhost API guarded above.
  for(const [tenant,user] of [[2,'e2e_admin'],[1,QA_CLOSURE_READER]] as const){
   const restricted=await actor(tenant,user);
   try{
    const p1=await list(restricted,{page:1,pageSize:20});
    const p2=await list(restricted,{page:2,pageSize:20});
    expect([...p1.items,...p2.items].some(d=>ids(created).includes(d.id))).toBe(false);
    expect(p2.totalCount).toBe(p1.totalCount);
    expect(p2.totalPages).toBe(Math.ceil(p2.totalCount/20));
   }finally{await restricted.dispose();}
  }
  const denied=await actor(1,QA_CATALOG_DENIED);
  try{expect((await denied.get(path,{params:{page:2,pageSize:20},maxRedirects:0})).status()).toBe(403);}
  finally{await denied.dispose();}
  const readPage=(n:number,filter?:string,sale?:number)=>all.items.filter(d=>(!filter||state(d)===filter)&&(!sale||d.ventaId===sale)).slice((n-1)*20,n*20);
  const count=(filter?:string,sale?:number)=>all.items.filter(d=>(!filter||state(d)===filter)&&(!sale||d.ventaId===sale)).length;
  const expected2=readPage(2);expect(expected2.length).toBeGreaterThan(0);
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/login');await page.locator('input[formcontrolname="nombreUsuario"]').fill('e2e_admin');
  await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
  const host=page.locator('app-devoluciones-cliente-list'),table=host.getByRole('region',{name:'Tabla de devoluciones de clientes'});
  const next=host.getByRole('button',{name:'Siguiente',exact:true}),prev=host.getByRole('button',{name:'Anterior',exact:true});
  const alert=host.getByRole('alert'),retry=host.getByRole('button',{name:'Reintentar',exact:true}),loading=host.locator('[role="status"][aria-busy="true"]');
  const select=host.locator('mat-select').first(),saleInput=host.locator('input[type="number"]');
  function pending(n:number,filter:string|null=null,sale:number|null=null){
   return response(page,path,{...pageParams,page:String(n),estado:filter,ventaId:sale===null?null:String(sale)});
  }
  async function render(v:Listing,n:number,filter?:string,sale?:number){
   expect(v.page).toBe(n);expect(v.pageSize).toBe(20);expect(v.totalCount).toBe(count(filter,sale));
   expect(v.totalPages).toBe(Math.ceil(v.totalCount/20));
   expect(ids(v.items)).toEqual(ids(readPage(n,filter,sale)));
   expect(new Set(ids(v.items)).size).toBe(v.items.length);
   await expect(table).toBeVisible();await expect(alert).toHaveCount(0);await expect(loading).toHaveCount(0);
   if(v.items.length){
    await expect(table.locator('tbody tr td:first-child')).toHaveText(ids(v.items).map(id=>'#'+id));
    await expect(table.locator('tbody tr td:nth-child(4)')).toHaveText(v.items.map(state));
   }else await expect(table.getByText('No hay devoluciones para los filtros seleccionados.',{exact:true})).toBeVisible();
   await expect(host.locator('footer > span')).toHaveText(v.totalCount+' registro(s)');
   await expect(host.locator('footer').getByText('Página '+n,{exact:true})).toBeVisible();
   if(n===1)await expect(prev).toBeDisabled();else await expect(prev).toBeEnabled();
   if(n>=v.totalPages)await expect(next).toBeDisabled();else await expect(next).toBeEnabled();
  }
  let reading=pending(1);await page.goto(path);await render(await browserData(await reading),1);
  const matchSecond=(u:URL)=>match(u,path)&&u.searchParams.get('page')==='2';
  // Fail the actual second-page navigation; retry must retain page=2.
  let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});
  const failure=async(r:Route)=>{
   if(r.request().method()!=='GET')return r.fallback();
   await gate;await r.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte',errors:[]}});
  };
  await page.route(matchSecond,failure);
  try{
   reading=pending(2);await next.click();await expect(loading).toBeVisible();await expect(table).toHaveCount(0);
   release();expect((await reading).status()).toBe(503);
   await expect(alert).toBeVisible();await expect(retry).toBeVisible();await expect(table).toHaveCount(0);
  }finally{release();await page.unroute(matchSecond,failure);}
  // A genuine page 2 response with a mismatched page number must not display
  // page 1 or any stale data, even when the count and rows are authentic.
  const wrong=async(r:Route)=>{
   if(r.request().method()!=='GET')return r.fallback();
   const actual=await r.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
   const e=await actual.json() as Envelope<Listing>;expect(e.success).toBe(true);expect(e.data.page).toBe(2);
   await r.fulfill({response:actual,json:{...e,data:{...e.data,page:1}}});
  };
  await page.route(matchSecond,wrong);
  try{
   reading=pending(2);await retry.click();expect((await browserData(await reading)).page).toBe(1);
   await expect(alert).toBeVisible();await expect(table).toHaveCount(0);
  }finally{await page.unroute(matchSecond,wrong);}
  reading=pending(2);await retry.click();await render(await browserData(await reading),2);
  for(const viewport of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:viewport.width,height:viewport.height});await expect(table).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
  async function choose(label:string,value:string|null){
   await expect(select).toHaveAttribute('aria-expanded','false');await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
   await select.click();await expect(select).toHaveAttribute('aria-expanded','true');
   const read=pending(1,value);await page.getByRole('listbox').getByRole('option',{name:label,exact:true}).click();
   const result=await browserData(await read);await expect(select).toHaveAttribute('aria-expanded','false');
   await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);return result;
  }
  await render(await choose('Borrador','Borrador'),1,'Borrador');
  reading=pending(2,'Borrador');await next.click();await render(await browserData(await reading),2,'Borrador');
  await render(await choose('Confirmada','Confirmada'),1,'Confirmada');
  expect(count('Confirmada')).toBeGreaterThan(0);
  await render(await choose('Anulada','Anulada'),1,'Anulada');expect(count('Anulada')).toBeGreaterThan(0);
  await render(await choose('Todos',null),1);
  reading=pending(2);await next.click();await render(await browserData(await reading),2);
  const target=expected2[0];expect(target.ventaId).toBeGreaterThan(0);
  await saleInput.fill(String(target.ventaId));
  reading=pending(1,null,target.ventaId!);await host.getByRole('button',{name:'Aplicar',exact:true}).click();
  const filtered=await browserData(await reading);await render(filtered,1,undefined,target.ventaId);
  expect(ids(filtered.items)).toContain(target.id);
  reading=pending(1);await host.getByRole('button',{name:'Limpiar',exact:true}).click();
  await render(await browserData(await reading),1);await expect(saleInput).toHaveValue('');
  reading=pending(2);await next.click();await render(await browserData(await reading),2);
  reading=pending(1);await prev.click();await render(await browserData(await reading),1);
  console.log('QA_RETURNS_PAGING=PASS seeded=23 drafts=21 confirmed=1 canceled=1 page2_recovery=PASS filters_reset=PASS rbac=PASS isolation=PASS widths=16');
 }finally{await admin.dispose();}
});
