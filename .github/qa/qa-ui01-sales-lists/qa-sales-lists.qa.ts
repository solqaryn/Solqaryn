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
type Doc={id:number;estado:number|string;clienteId?:number;ventaId?:number;detalles?:{productoId:number;productoVarianteId?:number;cantidad:number;precioUnitario:number}[]};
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
async function seed(admin:APIRequestContext,orders:boolean){
 const source=await data<Doc>(await admin.get('/cotizaciones/'+fixture('/cotizaciones/1/editar'),{maxRedirects:0}),'draft fixture');
 expect(source.clienteId).toBeGreaterThan(0);expect(source.detalles?.length).toBeGreaterThan(0);
 const created:number[]=[];
 for(let i=0;i<11;i++){
  const tag='QA-LISTA-'+Date.now().toString(36)+'-'+i+'-'+Math.random().toString(36).slice(2,8);
  const quote=await post(admin,'/cotizaciones',{clienteId:source.clienteId,observaciones:tag,
    detalles:source.detalles!.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId??null,cantidad:1,precioUnitario:d.precioUnitario}))});
  if(!orders){created.push(quote.id);continue;}
  await post(admin,'/cotizaciones/'+quote.id+'/enviar');
  await post(admin,'/cotizaciones/'+quote.id+'/aceptar');
  const order=await post(admin,'/pedidos-venta',{cotizacionId:quote.id,observaciones:tag},tag);
  created.push(order.id);
 }
 expect(new Set(created).size).toBe(11);return created;
}
function response(page:Page,path:string,params:Record<string,string|null>={}){
 return page.waitForResponse(r=>{const u=new URL(r.url());return r.request().method()==='GET'&&match(u,path)&&Object.entries(params).every(([k,v])=>v===null?!u.searchParams.has(k):u.searchParams.get(k)===v);},{timeout:45000});
}
async function browserData(r:Response){
 const headers=await r.request().allHeaders();expect(headers['x-empresa-id']).toBe('1');expect(headers.authorization?.startsWith('Bearer ')).toBe(true);
 return data<Listing>(r,'browser list');
}
const cases=[
 {slug:'cotizaciones',path:'/cotizaciones',host:'app-cotizaciones-list',size:10,prefix:'COT-',empty:'Sin resultados.',filter:'Rechazada'},
 {slug:'pedidos',path:'/pedidos-venta',host:'app-pedidos-venta-list',size:10,prefix:'PED-',empty:'Sin resultados.',filter:'Anulado'},
 {slug:'devoluciones',path:'/devoluciones-clientes',host:'app-devoluciones-cliente-list',size:20,prefix:'#',empty:'No hay devoluciones para los filtros seleccionados.',filter:'Anulada'}
] as const;
for(const c of cases)test('sales-list '+c.slug,async({page})=>{
 test.setTimeout(300000);
 const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin'),denied=await actor(1,QA_CATALOG_DENIED);
 try{
  const ids=c.slug==='devoluciones'?[fixture('/devoluciones-clientes/1')]:await seed(admin,c.slug==='pedidos');
  for(const id of ids){
   const persisted=await data<Doc>(await admin.get(c.path+'/'+id,{maxRedirects:0}),'persisted fixture');expect(persisted.id).toBe(id);
   expect([403,404]).toContain((await foreign.get(c.path+'/'+id,{maxRedirects:0})).status());
  }
  expect((await denied.get(c.path,{maxRedirects:0})).status()).toBe(403);
  const other=await data<Listing>(await foreign.get(c.path,{params:{page:1,pageSize:100},maxRedirects:0}),'foreign list');
  expect(other.items.some(x=>ids.includes(x.id))).toBe(false);
  // Returns are scoped to the creator of the underlying sale, even in the same tenant.
  if(c.slug==='devoluciones'){
   const reader=await actor(1,QA_CLOSURE_READER);
   try{
    const restricted=await data<Listing>(await reader.get(c.path,{params:{page:1,pageSize:100},maxRedirects:0}),'reader own-sale scope');
    expect(restricted.items.some(x=>ids.includes(x.id))).toBe(false);
    for(const id of ids)expect([403,404]).toContain((await reader.get(c.path+'/'+id,{maxRedirects:0})).status());
    const visible=await data<Listing>(await admin.get(c.path,{params:{page:1,pageSize:100},maxRedirects:0}),'administrator scoped fixture');
    expect(visible.items.map(x=>x.id)).toEqual(expect.arrayContaining(ids));
   }finally{await reader.dispose();}
  }
  await page.setViewportSize({width:1280,height:900});await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(c.slug==='devoluciones'?'e2e_admin':QA_CLOSURE_READER);
  await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
  const host=page.locator(c.host),table=host.locator('table'),alert=host.getByRole('alert');
  const retry=host.getByRole('button',{name:'Reintentar',exact:true}),next=host.getByRole('button',{name:'Siguiente',exact:true}),prev=host.getByRole('button',{name:'Anterior',exact:true});
  const firstParams={page:'1',pageSize:String(c.size)};
  async function render(v:Listing,n:number){
    expect(v.page).toBe(n);expect(v.pageSize).toBe(c.size);expect(v.totalPages).toBe(Math.ceil(v.totalCount/c.size));
    if(v.items.length){
      await expect(table).toBeVisible();await expect(table.locator('tbody tr td:first-child')).toHaveText(v.items.map(x=>c.prefix+x.id));
    }else await expect(host.getByText(c.empty,{exact:true})).toBeVisible();
    await expect(alert).toHaveCount(0);
  }
  const m=(u:URL)=>match(u,c.path);
  const failure=async(r:Route)=>{if(r.request().method()!=='GET')return r.fallback();
    await r.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte',errors:[]}});
  };
  await page.route(m,failure);
  try{
   const pending=response(page,c.path,firstParams);await page.goto(c.path);expect((await pending).status()).toBe(503);
   await expect(alert).toBeVisible();await expect(table).toHaveCount(0);
  }finally{await page.unroute(m,failure);}
  for(const corrupt of ['page','duplicate'] as const){
   let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
   const altered=async(r:Route)=>{
    if(r.request().method()!=='GET')return r.fallback();
    const actual=await r.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
    const e=await actual.json() as Envelope<Listing>;expect(e.success).toBe(true);expect(e.data.items.length).toBeGreaterThan(0);
    await gate;const d=e.data;
    await r.fulfill({response:actual,json:{...e,data:corrupt==='page'?{...d,page:2}:{...d,items:d.items.length>1?[d.items[0],...d.items.slice(0,-1)]:[d.items[0],d.items[0]]}}});
   };
   await page.route(m,altered);
   try{
    const pending=response(page,c.path,firstParams);await retry.click();
    await expect(host.locator('[role="status"][aria-busy="true"]')).toBeVisible();await expect(alert).toHaveCount(0);
    release();expect((await pending).status()).toBe(200);
    await expect(alert).toBeVisible();await expect(table).toHaveCount(0);
   }finally{release();await page.unroute(m,altered);}
  }
  let pending=response(page,c.path,firstParams);await retry.click();const first=await browserData(await pending);await render(first,1);
  expect(first.items.length).toBeGreaterThan(0);
  if(c.slug==='devoluciones'){
   await expect(host.getByTestId('nueva-devolucion-cliente')).toBeVisible();
   expect(first.items.map(x=>x.id)).toEqual(expect.arrayContaining(ids));
  }else await expect(host.locator('header a')).toHaveCount(0);
  let paging='NOT_RUN_SINGLE_PAGE';
  if(c.slug!=='devoluciones'){
   expect(first.totalPages).toBeGreaterThan(1);
   await expect(next).toBeEnabled();pending=response(page,c.path,{page:'2',pageSize:String(c.size)});await next.click();
   const second=await browserData(await pending);await render(second,2);
   expect(second.items.some(x=>first.items.some(y=>x.id===y.id))).toBe(false);
   expect(second.totalCount).toBe(first.totalCount);
   pending=response(page,c.path,firstParams);await prev.click();await render(await browserData(await pending),1);paging='PASS';
   const vanished=(u:URL)=>m(u)&&u.searchParams.get('page')==='2';
   const disappear=async(r:Route)=>{
    if(r.request().method()!=='GET')return r.fallback();
    const actual=await r.fetch({maxRedirects:0,maxRetries:0});expect(actual.ok()).toBe(true);
    const e=await actual.json() as Envelope<Listing>;expect(e.success).toBe(true);
    await r.fulfill({response:actual,json:{...e,data:{...e.data,items:[],totalCount:c.size,totalPages:1}}});
   };
   await page.route(vanished,disappear);
   try{
    const restoredPage=response(page,c.path,firstParams);await next.click();await render(await browserData(await restoredPage),1);
    console.log('QA_LOTE17_PAGE_RECOVERY_'+c.slug.toUpperCase()+'=PASS');
   }finally{await page.unroute(vanished,disappear);}
  }
  if(c.slug==='devoluciones'){
   const input=host.locator('input[type="number"]'),apply=host.getByRole('button',{name:'Aplicar',exact:true});
   let reads=0;const observe=(req:import('@playwright/test').Request)=>{if(req.method()==='GET'&&m(new URL(req.url())))reads++;};
   page.on('request',observe);
   try{
    for(const x of ['0','-1','1.5','2147483648']){
     await input.fill(x);await apply.click();await expect(alert).toContainText('identificador');await expect(table).toHaveCount(0);
    }
    expect(reads).toBe(0);
   }finally{page.off('request',observe);}
   const target=await data<Doc>(await admin.get(c.path+'/'+ids[0],{maxRedirects:0}),'return fixture');
   expect(target.ventaId).toBeGreaterThan(0);
   await input.fill(String(target.ventaId));pending=response(page,c.path,{...firstParams,ventaId:String(target.ventaId)});await apply.click();
   const filtered=await browserData(await pending);await render(filtered,1);expect(filtered.items.map(x=>x.id)).toContain(ids[0]);
   expect(filtered.items.every(x=>x.ventaId===target.ventaId)).toBe(true);
   pending=response(page,c.path,{...firstParams,ventaId:null,estado:null});await host.getByRole('button',{name:'Limpiar',exact:true}).click();await render(await browserData(await pending),1);
  }
  const select=host.locator('mat-select').first();
  async function choose(name:string,value:string|null){
   await expect(select).toHaveAttribute('aria-expanded','false');
   await expect(page.getByRole('listbox')).toHaveCount(0);
   await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
   await select.click();await expect(select).toHaveAttribute('aria-expanded','true');
   const panel=page.getByRole('listbox');await expect(panel).toBeVisible();
   const reading=response(page,c.path,{...firstParams,estado:value});
   await panel.getByRole('option',{name,exact:true}).click();
   const result=await browserData(await reading);
   await expect(select).toHaveAttribute('aria-expanded','false');
   await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
   return result;
  }
  const state=c.slug==='cotizaciones'?'4':c.slug==='pedidos'?'3':'Anulada';
  const empty=await choose(c.filter,state);await render(empty,1);expect(empty.totalCount).toBe(0);
  const restored=await choose('Todos',null);await render(restored,1);
  for(const viewport of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:viewport.width,height:viewport.height});await expect(table).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  console.log('QA_SALES_LIST_'+c.slug.toUpperCase()+'=PASS recovery=PASS filter=PASS rbac=PASS isolation=PASS widths=16 paging='+paging);
 }finally{await Promise.all([admin.dispose(),foreign.dispose(),denied.dispose()]);}
});
