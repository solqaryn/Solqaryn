import { expect, test, request as apiRequest } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import type { APIRequestContext, Page, Response, Route } from '@playwright/test';
import { QA_CLOSURE_READER, QA_CATALOG_DENIED } from './qa-closure-reader';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Doc={id:number;estado:string;numeroCompra?:string;numeroVenta?:string;proveedorId?:number;clienteId?:number;proveedorNombre?:string;clienteNombre?:string;metodoPago:string;facturaId?:number;motivoAnulacion?:string;detalles:{id:number;productoId:number;productoVarianteId?:number;cantidad:number;costoUnitario?:number;precioUnitario?:number}[]};
type Envelope<T>={success:boolean;data:T};
const cases=[{slug:'compras',path:'/compras',host:'app-compra-detail',number:'numeroCompra',noun:'compra'},
 {slug:'ventas',path:'/ventas',host:'app-venta-detail',number:'numeroVenta',noun:'venta'}] as const;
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
function response(page:Page,path:string,method='GET'){
 return page.waitForResponse(r=>r.request().method()===method&&match(new URL(r.url()),path),{timeout:45000});
}
async function browserData<T>(r:Response){
 const h=await r.request().allHeaders();expect(h['x-empresa-id']).toBe('1');expect(h.authorization?.startsWith('Bearer ')).toBe(true);
 return data<T>(r,'browser');
}
async function login(page:Page,user:string){
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await page.locator('button[type="submit"]').click();await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
// Exclusivamente el borrador descartable creado para este perfil en esta prueba.
function asignarFixtureDeLectura(slug:'compras'|'ventas',id:number){
 const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
 if(!local||process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
    process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
    process.env.PHASE7_API_URL!==api||process.env.E2E_TENANT_ID!=='1'||
    !Number.isSafeInteger(id)||id<=0||id>2147483647)throw Error('Fixture de lectura fuera del alcance autorizado');
 const table=slug==='compras'?'Compras':'Ventas';
 const sql=`UPDATE ${table} d
 JOIN Usuarios a ON a.Id=d.CreadoPorUsuarioId AND a.NombreUsuario='e2e_admin'
 JOIN Usuarios l ON l.NombreUsuario='e2e_qa_cierre_lector' AND l.Activo=1 AND l.Eliminado=0
 JOIN UsuarioEmpresas ue ON ue.UsuarioId=l.Id AND ue.EmpresaId=1 AND ue.Activa=1
 SET d.CreadoPorUsuarioId=l.Id,d.CreadoPorNombreUsuario=l.NombreUsuario
 WHERE d.Id=${id} AND d.EmpresaId=1 AND d.Estado='Borrador' AND d.Eliminado=0;
 SELECT ROW_COUNT();`;
 const result=execFileSync('mysql',['--protocol=tcp','--host=127.0.0.1','--port=3306','--user=root',
  '--batch','--skip-column-names','solqaryn_qa_route_audit'],
  {input:sql,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local[1]}}).trim();
 expect(result,'exact disposable reader fixture').toBe('1');
}
for(const c of cases)test('operation-detail '+c.slug,async({page,browser})=>{
 test.setTimeout(300000);
 const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin'),denied=await actor(1,QA_CATALOG_DENIED),reader=await actor(1,QA_CLOSURE_READER);
 let readerContext:Awaited<ReturnType<typeof browser.newContext>>|undefined;
 try{
  const source=await data<Doc>(await admin.get(c.path+'/'+fixture(c.path+'/1/editar'),{maxRedirects:0}),'source draft');
  expect(source.estado).toBe('Borrador');expect(source.detalles.length).toBeGreaterThan(0);
  const create=async()=>{
   const base={metodoPago:source.metodoPago,estadoPago:'Pendiente',notas:'QA DETALLE'};
   const body=c.slug==='compras'?{...base,proveedorId:source.proveedorId??null,proveedorNombre:source.proveedorNombre,
    detalles:source.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId??null,cantidad:1,costoUnitario:d.costoUnitario}))}:
    {...base,clienteId:source.clienteId??null,clienteNombre:source.clienteNombre,envioExonerado:true,motivoExoneracionEnvio:'Retiro QA',
    detalles:source.detalles.map(d=>({productoId:d.productoId,productoVarianteId:d.productoVarianteId??null,cantidad:1,precioUnitario:d.precioUnitario}))};
   const doc=await data<Doc>(await admin.post(c.path,{data:body,maxRedirects:0}),'create draft');expect(doc.estado).toBe('Borrador');return doc;
  };
  const own=await create(),borrable=await create(),lectura=await create(),path=c.path+'/'+own.id,deletePath=c.path+'/'+borrable.id,readerPath=c.path+'/'+lectura.id;
  const persisted=async(url=path)=>data<Doc>(await admin.get(url,{maxRedirects:0}),'persisted');
  expect([403,404]).toContain((await foreign.get(path,{maxRedirects:0})).status());
  expect((await denied.get(path,{maxRedirects:0})).status()).toBe(403);
  expect((await reader.get(readerPath,{maxRedirects:0})).status()).toBe(404);
  asignarFixtureDeLectura(c.slug,lectura.id);
  expect((await data<Doc>(await reader.get(readerPath,{maxRedirects:0}),'reader owns fixture')).id).toBe(lectura.id);
  expect((await reader.get(path,{maxRedirects:0})).status()).toBe(404);
  expect((await reader.post(readerPath+'/confirmar',{data:{},maxRedirects:0})).status()).toBe(403);
  expect((await reader.delete(readerPath,{maxRedirects:0})).status()).toBe(403);
  expect((await data<Doc>(await reader.get(readerPath,{maxRedirects:0}),'reader draft unchanged')).estado).toBe('Borrador');
  expect((await persisted()).estado).toBe('Borrador');
  await login(page,'e2e_admin');
  const host=page.locator(c.host),table=host.getByRole('region',{name:'Detalle de productos',exact:true});
  const alert=host.locator('.detail-error'),retry=alert.getByRole('button',{name:'Reintentar',exact:true});
  const open=async(url=path)=>{const p=response(page,url);await page.goto(url);const d=await browserData<Doc>(await p);await expect(table).toBeVisible();await expect(host.locator('h1')).toHaveText(String(d[c.number]));return d;};
  await open();
  const exact=(u:URL)=>match(u,path);
  const corrupt=async(r:Route)=>{if(r.request().method()!=='GET')return r.fallback();const raw=await r.fetch({maxRedirects:0,maxRetries:0});
    const e=await raw.json() as Envelope<Doc>;expect(raw.ok()).toBe(true);await r.fulfill({response:raw,json:{...e,data:{...e.data,id:borrable.id}}});};
  await page.route(exact,corrupt);
  try{const p=response(page,path);await page.reload();expect((await p).status()).toBe(200);await expect(alert).toBeVisible();await expect(table).toHaveCount(0);}
  finally{await page.unroute(exact,corrupt);}
  let q=response(page,path);await retry.click();expect((await browserData<Doc>(await q)).id).toBe(own.id);await expect(table).toBeVisible();
  const confirm=host.getByRole('button',{name:'Confirmar '+c.noun,exact:true});
  await confirm.click();await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);await expect(confirm).toBeEnabled();
  expect((await persisted()).estado).toBe('Borrador');
  const mutationPath=path+'/confirmar';
  const mutationMatch=(u:URL)=>match(u,mutationPath);
  const rejected=async(r:Route)=>{if(r.request().method()!=='POST')return r.fallback();await r.fulfill({status:200,headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA rechazo controlado',errors:[]}});};
  await page.route(mutationMatch,rejected);
  try{const p=response(page,mutationPath,'POST');await confirm.click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();
    expect((await p).status()).toBe(200);await expect(alert).toBeVisible();await expect(confirm).toHaveCount(0);expect((await persisted()).estado).toBe('Borrador');}
  finally{await page.unroute(mutationMatch,rejected);}
  q=response(page,path);await retry.click();await browserData(await q);await expect(confirm).toBeEnabled();
  const write=response(page,mutationPath,'POST'),read=response(page,path);
  await confirm.click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();
  expect((await browserData<Doc>(await write)).estado).toBe('Confirmada');expect((await browserData<Doc>(await read)).estado).toBe('Confirmada');
  const saved=await persisted();expect(saved.estado).toBe('Confirmada');
  if(c.slug==='ventas'){expect(saved.facturaId).toBeGreaterThan(0);await page.waitForURL(u=>u.pathname==='/facturas/'+saved.facturaId);await open();}
  await expect(host.getByRole('button',{name:'Anular '+c.noun,exact:true})).toBeEnabled();
  for(const viewport of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:viewport.width,height:viewport.height});await expect(table).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({width:1280,height:900});
  await host.getByRole('button',{name:'Anular '+c.noun,exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.getByRole('textbox',{name:'Motivo de anulación'}).fill('Reversión de prueba QA');
  const annul=response(page,path+'/anular','POST'),annulRead=response(page,path);
  await dialog.getByRole('button',{name:'Anular',exact:true}).click();
  expect((await browserData<Doc>(await annul)).estado).toBe('Anulada');expect((await browserData<Doc>(await annulRead)).estado).toBe('Anulada');
  expect((await persisted()).motivoAnulacion).toBe('Reversión de prueba QA');
  await expect(host.getByText('ANULADA',{exact:true})).toBeVisible();
  await open(deletePath);
  const remove=response(page,deletePath,'DELETE'),removed=response(page,deletePath);
  await host.getByRole('button',{name:'Eliminar borrador',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar',exact:true}).click();
  expect((await remove).status()).toBe(200);expect((await removed).status()).toBe(404);
  await page.waitForURL(u=>u.pathname===c.path);
  expect((await admin.get(deletePath,{maxRedirects:0})).status()).toBe(404);
  readerContext=await browser.newContext({baseURL:front,storageState:{cookies:[],origins:[{origin:front,localStorage:[{name:'solqaryn_empresa_solicitada_id',value:'1'}]}]}});
  const rp=await readerContext.newPage();await login(rp,QA_CLOSURE_READER);
  const forbidden=response(rp,path);await rp.goto(path);expect((await forbidden).status()).toBe(404);
  await expect(rp.locator(c.host).locator('.detail-error')).toBeVisible();
  await expect(rp.locator(c.host).getByRole('region',{name:'Detalle de productos'})).toHaveCount(0);
  const req=response(rp,readerPath);await rp.goto(readerPath);const onlyRead=await browserData<Doc>(await req);expect(onlyRead.id).toBe(lectura.id);expect(onlyRead.estado).toBe('Borrador');
  const restricted=rp.locator(c.host);await expect(restricted.getByRole('region',{name:'Detalle de productos'})).toBeVisible();
  await expect(restricted.getByRole('button',{name:'Editar',exact:true})).toHaveCount(0);
  await expect(restricted.getByRole('button',{name:'Confirmar '+c.noun,exact:true})).toHaveCount(0);
  await expect(restricted.getByRole('button',{name:'Eliminar borrador',exact:true})).toHaveCount(0);
  console.log('QA_LOTE21_'+c.slug.toUpperCase()+'=PASS identity=PASS recovery=PASS confirm=PASS annul=PASS delete=PASS readback=PASS rbac=PASS isolation=PASS widths=16');
 }finally{if(readerContext)await readerContext.close();await Promise.all([admin.dispose(),foreign.dispose(),denied.dispose(),reader.dispose()]);}
});
