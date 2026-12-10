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
type Doc={id:number;estado:string;numeroCompra?:string;numeroVenta?:string;proveedorId?:number;clienteId?:number;proveedorNombre?:string;clienteNombre?:string;metodoPago:string;detalles:{productoId:number;productoVarianteId?:number;cantidad:number;costoUnitario?:number;precioUnitario?:number}[]};
type Listing={items:Doc[];page:number;pageSize:number;totalCount:number;totalPages:number};
type Envelope<T>={success:boolean;data:T};
const cases=[{slug:'compras',path:'/compras',host:'app-compras-list',number:'numeroCompra',person:'proveedorNombre',label:'Buscar por número o proveedor',create:'Nueva compra'},
 {slug:'ventas',path:'/ventas',host:'app-ventas-list',number:'numeroVenta',person:'clienteNombre',label:'Buscar por número o cliente',create:'Nueva venta'}] as const;
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
function fixture(path:string){
 const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
 const x=m[path],id=x&&'url' in x?Number(/\/(\d+)\/editar$/.exec(x.url)?.[1]):NaN;
 expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},label:string){
 expect(r.ok(),label+' HTTP '+r.status()).toBe(true);
 const e=await r.json() as Envelope<T>;expect(e.success).toBe(true);expect(e.data).not.toBeNull();return e.data;
}
async function actor(tenant:number,user:string){
 const login=await apiRequest.newContext({baseURL:api});
 try{
  const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
  const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
  try{const t=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
   expect(t.empresaId).toBe(tenant);expect(t.esAdministrador).toBe(user==='e2e_admin');return ctx;
  }catch(e){await ctx.dispose();throw e;}
 }finally{await login.dispose();}
}
function response(page:Page,path:string,params:Record<string,string>={},method='GET'){
 return page.waitForResponse(r=>{const u=new URL(r.url());return r.request().method()===method&&match(u,path)&&Object.entries(params).every(([k,v])=>u.searchParams.get(k)===v);},{timeout:45000});
}
async function browserData(r:Response){
 const h=await r.request().allHeaders();expect(h['x-empresa-id']).toBe('1');expect(h.authorization?.startsWith('Bearer ')).toBe(true);
 return data<Listing>(r,'browser list');
}
async function login(page:Page,user:string){
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
for(const c of cases)test('operation-list '+c.slug,async({page,browser})=>{
 test.setTimeout(300000);
 const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin'),denied=await actor(1,QA_CATALOG_DENIED),reader=await actor(1,QA_CLOSURE_READER);
 let readerContext:Awaited<ReturnType<typeof browser.newContext>>|undefined;
 try{
  const source=await data<Doc>(await admin.get(c.path+'/'+fixture(c.path+'/1/editar'),{maxRedirects:0}),'source draft');
  expect(source.estado).toBe('Borrador');expect(source.detalles.length).toBeGreaterThan(0);
  const ids:number[]=[];
  for(let i=0;i<11;i++){
   const base={metodoPago:source.metodoPago,estadoPago:'Pendiente',notas:'QA-LISTA-'+i};
   const body=c.slug==='compras'?{...base,proveedorId:source.proveedorId??null,proveedorNombre:source.proveedorNombre,
    detalles:source.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId??null,cantidad:1,costoUnitario:d.costoUnitario}))}:
    {...base,clienteId:source.clienteId??null,clienteNombre:source.clienteNombre,envioExonerado:true,motivoExoneracionEnvio:'Retiro QA',
    detalles:source.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId??null,cantidad:1,precioUnitario:d.precioUnitario}))};
   const created=await data<Doc>(await admin.post(c.path,{data:body,maxRedirects:0}),'create draft');expect(created.estado).toBe('Borrador');ids.push(created.id);
   expect((await data<Doc>(await admin.get(c.path+'/'+created.id,{maxRedirects:0}),'persisted draft')).id).toBe(created.id);
   expect([403,404]).toContain((await foreign.get(c.path+'/'+created.id,{maxRedirects:0})).status());
  }
  expect(new Set(ids).size).toBe(11);
  expect((await denied.get(c.path,{maxRedirects:0})).status()).toBe(403);
  const other=await data<Listing>(await foreign.get(c.path,{params:{page:1,pageSize:50},maxRedirects:0}),'foreign list');
  expect(other.items.some(x=>ids.includes(x.id))).toBe(false);
  expect((await reader.delete(c.path+'/'+ids[0],{maxRedirects:0})).status()).toBe(403);
  expect((await data<Doc>(await admin.get(c.path+'/'+ids[0],{maxRedirects:0}),'reader did not delete')).id).toBe(ids[0]);
  await login(page,'e2e_admin');
  const host=page.locator(c.host),table=host.locator('table'),alert=host.getByRole('alert'),retry=host.getByRole('button',{name:'Reintentar',exact:true});
  const pager=host.locator('mat-paginator'),next=pager.getByRole('button',{name:'Página siguiente',exact:true}),prev=pager.getByRole('button',{name:'Página anterior',exact:true});
  const input=host.getByRole('textbox',{name:c.label,exact:true});
  const firstParams={page:'1',pageSize:'10'},secondParams={page:'2',pageSize:'10'};
  const m=(u:URL)=>match(u,c.path);
  const pending=(params=firstParams)=>response(page,c.path,params);
  async function render(v:Listing,n:number){
   expect(v.page).toBe(n);expect(v.pageSize).toBe(10);expect(v.totalPages).toBe(Math.ceil(v.totalCount/10));
   await expect(alert).toHaveCount(0);await expect(table).toBeVisible();await expect(pager).toBeVisible();
   if(v.items.length)await expect(table.locator('tbody tr td:nth-child(2)')).toHaveText(v.items.map(x=>String(x[c.number])));
   else await expect(table.locator('td.empty')).toBeVisible();
  }
  const reject=async(r:Route)=>{if(r.request().method()!=='GET')return r.fallback();await r.fulfill({status:503,headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte',errors:[]}});};
  await page.route(m,reject);
  try{const q=pending();await page.goto(c.path);expect((await q).status()).toBe(503);await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
  finally{await page.unroute(m,reject);}
  for(const kind of ['page','duplicate'] as const){
   const corrupt=async(r:Route)=>{if(r.request().method()!=='GET')return r.fallback();const raw=await r.fetch({maxRedirects:0,maxRetries:0});
    const e=await raw.json() as Envelope<Listing>;expect(raw.ok()).toBe(true);expect(e.success).toBe(true);expect(e.data.items.length).toBeGreaterThan(1);
    const d=e.data;await r.fulfill({response:raw,json:{...e,data:kind==='page'?{...d,page:2}:{...d,items:[d.items[0],...d.items.slice(0,-1)]}}});};
   await page.route(m,corrupt);
   try{const q=pending();await retry.click();expect((await q).status()).toBe(200);await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
   finally{await page.unroute(m,corrupt);}
  }
  let q=pending();await retry.click();const first=await browserData(await q);await render(first,1);expect(first.totalPages).toBeGreaterThan(1);
  q=pending(secondParams);await next.click();const second=await browserData(await q);await render(second,2);expect(second.items.some(x=>first.items.some(y=>y.id===x.id))).toBe(false);
  q=pending();await prev.click();await render(await browserData(await q),1);
  const vanished=(u:URL)=>m(u)&&u.searchParams.get('page')==='2';
  const disappear=async(r:Route)=>{if(r.request().method()!=='GET')return r.fallback();const raw=await r.fetch({maxRedirects:0,maxRetries:0});
   const e=await raw.json() as Envelope<Listing>;expect(raw.ok()).toBe(true);await r.fulfill({response:raw,json:{...e,data:{...e.data,items:[],totalCount:10,totalPages:1}}});};
  await page.route(vanished,disappear);
  try{q=pending();await next.click();await render(await browserData(await q),1);await expect(prev).toBeDisabled();}
  finally{await page.unroute(vanished,disappear);}
  const target=await data<Doc>(await admin.get(c.path+'/'+ids[0],{maxRedirects:0}),'target draft');
  const needle=String(target[c.number]);const endpoint=c.path+'/'+target.id;
  q=response(page,c.path,{...firstParams,search:needle});await input.fill(needle);let filtered=await browserData(await q);await render(filtered,1);
  expect(filtered.items.some(x=>x.id===target.id)).toBe(true);
  const modal=page.locator('.solqaryn-modal--xl');
  const noun=c.slug==='compras'?'compra':'venta';
  let detailRead=response(page,endpoint);
  await host.getByRole('button',{name:'Ver '+needle,exact:true}).click();
  expect((await data<Doc>(await detailRead,'modal detail')).id).toBe(target.id);
  await expect(modal.getByRole('heading',{name:'Detalle de '+noun+' '+needle,exact:true})).toBeVisible();
  await modal.getByRole('button',{name:'Cerrar',exact:true}).click();await expect(modal).toHaveCount(0);
  detailRead=response(page,endpoint);
  await host.getByRole('button',{name:'Editar '+needle,exact:true}).click();
  expect((await data<Doc>(await detailRead,'modal edit')).id).toBe(target.id);
  await expect(modal.getByRole('heading',{name:'Editar '+noun+' (Borrador)',exact:true})).toBeVisible();
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(modal).toHaveCount(0);
  await host.getByRole('button',{name:c.create,exact:true}).click();
  await expect(modal.getByRole('heading',{name:'Nueva '+noun,exact:true})).toBeVisible();
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(modal).toHaveCount(0);
  expect((await data<Doc>(await admin.get(endpoint,{maxRedirects:0}),'cancelled edit preserved')).id).toBe(target.id);
  console.log('QA_LOTE19_MODAL_'+c.slug.toUpperCase()+'=PASS');
  const button=host.getByRole('button',{name:'Eliminar '+needle,exact:true});
  const deleteMatch=(u:URL)=>match(u,endpoint);
  const refused=async(r:Route)=>{if(r.request().method()!=='DELETE')return r.fallback();await r.fulfill({status:200,headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:{},message:'QA rechazo',errors:[]}});};
  await page.route(deleteMatch,refused);
  try{
   const mutation=response(page,endpoint,{},'DELETE');q=response(page,c.path,{...firstParams,search:needle});
   await button.click();await page.getByRole('dialog').getByRole('button',{name:'Eliminar',exact:true}).click();
   expect((await mutation).status()).toBe(200);filtered=await browserData(await q);await render(filtered,1);
   await expect(page.getByText('No se pudo confirmar la eliminación. Verifica el listado antes de reintentar.',{exact:true})).toBeVisible();
   expect((await data<Doc>(await admin.get(endpoint,{maxRedirects:0}),'rejected delete preserved')).id).toBe(target.id);
  }finally{await page.unroute(deleteMatch,refused);}
  const mutation=response(page,endpoint,{},'DELETE');q=response(page,c.path,{...firstParams,search:needle});
  await button.click();await page.getByRole('dialog').getByRole('button',{name:'Eliminar',exact:true}).click();
  expect((await mutation).status()).toBe(200);const removed=await browserData(await q);await render(removed,1);
  expect(removed.items.some(x=>x.id===target.id)).toBe(false);expect((await admin.get(endpoint,{maxRedirects:0})).status()).toBe(404);
  q=response(page,c.path,firstParams);await host.getByRole('button',{name:'Limpiar filtros'}).click();await render(await browserData(await q),1);
  for(const viewport of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:viewport.width,height:viewport.height});await expect(table).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  readerContext=await browser.newContext({baseURL:front,storageState:{cookies:[],origins:[{origin:front,localStorage:[{name:'solqaryn_empresa_solicitada_id',value:'1'}]}]}});
  const rp=await readerContext.newPage();await login(rp,QA_CLOSURE_READER);
  const read=response(rp,c.path,firstParams);await rp.goto(c.path);await browserData(await read);
  const restricted=rp.locator(c.host);await expect(restricted.locator('table')).toBeVisible();
  await expect(restricted.getByRole('button',{name:c.create,exact:true})).toHaveCount(0);
  await expect(restricted.locator('.action-edit,.action-delete')).toHaveCount(0);
  console.log('QA_LOTE19_'+c.slug.toUpperCase()+'=PASS seeded=11 paging=PASS recovery=PASS delete=PASS readback=PASS modals=PASS rbac=PASS isolation=PASS widths=16');
 }finally{if(readerContext)await readerContext.close();await Promise.all([admin.dispose(),foreign.dispose(),denied.dispose(),reader.dispose()]);}
});
