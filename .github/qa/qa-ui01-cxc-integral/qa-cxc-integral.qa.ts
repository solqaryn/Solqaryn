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

const path='/cuentas-por-cobrar';
type Invoice={id:number;ventaId:number;numeroFactura:string;moneda:string;estado:string;total:number;totalPagado:number;saldoPendiente:number;pagos:{id:number;monto:number;anulado:boolean}[]};
async function read<T>(ctx:APIRequestContext,endpoint:string){return data<T>(await ctx.get(endpoint,{maxRedirects:0}),'GET '+endpoint);}
function pending(page:Page,endpoint=path){
 return page.waitForResponse(r=>r.request().method()==='GET'&&match(new URL(r.url()),endpoint),{timeout:45000});
}
async function login(page:Page,user:string){
 const profile=user==='e2e_admin'?'admin':'reader';
 // The anonymous guard revokes tenant intent. Use the real company gate.
 await page.goto('/login',{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
 const form=page.locator('app-login form').filter({has:page.locator('input[formcontrolname="nombreUsuario"]')});
 await expect(form).toBeVisible();
 await form.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await form.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const reply=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),'/auth/login'),{timeout:45000});
 await form.locator('button[type="submit"]').click();
 const authenticated=await data<{token:string}>(await reply,'browser login '+profile);
 expect(typeof authenticated.token==='string'&&authenticated.token.length>0).toBe(true);
 console.log('QA_CXC_LOGIN=PASS profile='+profile);
 const selector=page.locator('app-tenant-selector');
 await expect(selector).toBeVisible();
 await expect(selector.getByRole('heading',{name:'Selecciona tu empresa',exact:true})).toBeVisible();
 await expect(page.locator('app-cuentas-por-cobrar')).toHaveCount(0);
 await expect(page).toHaveURL(/\/login$/);
 await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
 const tenantReply=pending(page,'/tenant-context/1');
 const permissionReply=pending(page,'/permisos/mis-permisos/empresa/1');
 await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 const tenantResponse=await tenantReply;
 const tenantHeaders=await tenantResponse.request().allHeaders();
 expect(tenantHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 const tenant=await data<{empresaId:number;usuarioId:number;rolId:number;esAdministrador:boolean}>(tenantResponse,'browser tenant '+profile);
 expect(tenant.empresaId).toBe(1);
 expect(Number.isSafeInteger(tenant.usuarioId)&&tenant.usuarioId>0).toBe(true);
 expect(Number.isSafeInteger(tenant.rolId)&&tenant.rolId>0).toBe(true);
 expect(tenant.esAdministrador).toBe(user==='e2e_admin');
 const permsResponse=await permissionReply;
 const permsHeaders=await permsResponse.request().allHeaders();
 expect(permsHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 expect(permsHeaders['x-empresa-id']).toBe('1');
 const perms=await data<{permisos:string[];esAdministrador:boolean}>(permsResponse,'browser grants '+profile);
 expect(perms.esAdministrador).toBe(user==='e2e_admin');
 expect(Array.isArray(perms.permisos)).toBe(true);
 if(profile==='reader'){
  expect(perms.permisos).toContain('Facturacion:Ver');
  expect(perms.permisos).not.toContain('Facturacion:Aplicar');
 }
 await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:30000,waitUntil:'domcontentloaded'});
 await expect(selector).toHaveCount(0);
 console.log('QA_CXC_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

test('cxc real projection recovery navigation and payment readback',async({page,browser})=>{
 test.setTimeout(480000);
 const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
 const entry=manifest['/facturas/1/pagos'];
 if(!entry||!('url' in entry)||!entry.paymentMethod)throw Error('verified invoice fixture absent');
 const id=fixture('/facturas/1'),endpoint='/facturas/'+id,method=entry.paymentMethod;
 const a=await actor(1,'e2e_admin');
 const b=await actor(2,'e2e_admin');
 const reader=await actor(1,QA_CLOSURE_READER);
 const denied=await actor(1,QA_CATALOG_DENIED);
 try{
  const initial=await read<Invoice>(a,endpoint),actual=await read<Invoice[]>(a,path);
  expect(initial.saldoPendiente).toBeGreaterThan(0);expect(initial.id).toBe(id);
  expect(actual).toContainEqual(expect.objectContaining({id,saldoPendiente:initial.saldoPendiente}));
  expect(actual.every(x=>x.saldoPendiente>0&&!['Anulada','Cancelada'].includes(x.estado))).toBe(true);
  expect((await read<Invoice[]>(b,path)).some(x=>x.id===id)).toBe(false);
  expect((await read<Invoice[]>(reader,path)).some(x=>x.id===id)).toBe(false);
  expect([403,404]).toContain((await b.get(endpoint,{maxRedirects:0})).status());
  expect([403,404]).toContain((await reader.get(endpoint,{maxRedirects:0})).status());
  expect((await denied.get(path,{maxRedirects:0})).status()).toBe(403);
  console.log('QA_CXC_STAGE=fixture_and_api_isolation');
  await page.setViewportSize({width:1280,height:900});
  let anonymousReads=0;
  const observeAnonymous=(r:import('@playwright/test').Request)=>{if(r.method()==='GET'&&match(new URL(r.url()),path))anonymousReads++;};
  page.on('request',observeAnonymous);
  try{
   await page.goto(path,{waitUntil:'domcontentloaded'});
   await page.waitForURL(u=>u.origin===front&&u.pathname==='/login',{waitUntil:'domcontentloaded'});
   await expect(page.locator('app-login input[formcontrolname="nombreUsuario"]')).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
   await expect(page.locator('app-cuentas-por-cobrar')).toHaveCount(0);
   expect(anonymousReads).toBe(0);
   console.log('QA_CXC_ANONYMOUS_GUARD=PASS tenant_request=REVOKED business_reads=0');
  }finally{page.off('request',observeAnonymous);}
  await login(page,'e2e_admin');
  const host=page.locator('app-cuentas-por-cobrar'),table=host.getByRole('region',{name:'Tabla de cuentas por cobrar'});
  const rows=table.locator('tbody tr'),summary=host.locator('.summary'),error=host.getByRole('alert');
  const retry=host.getByRole('button',{name:'Reintentar',exact:true}),refresh=host.getByRole('button',{name:'Actualizar',exact:true});
  const loading=host.locator('[role="status"][aria-busy="true"]'),empty=host.getByText('No hay saldos pendientes.',{exact:true});
  async function render(r:Response){
   const headers=await r.request().allHeaders();expect(headers['x-empresa-id']).toBe('1');expect(headers.authorization?.startsWith('Bearer ')).toBe(true);
   const value=await data<Invoice[]>(r,'browser projection');
   await expect(error).toHaveCount(0);await expect(loading).toHaveCount(0);await expect(summary).toBeVisible();
   await expect(summary.locator('.summary-card').first().locator('strong')).toHaveText(String(value.length));
   if(value.length){await expect(table).toBeVisible();await expect(rows.locator('td:first-child')).toHaveText(value.map(x=>x.numeroFactura));}
   else{await expect(table).toHaveCount(0);await expect(empty).toBeVisible();}
   return value;
  }
  const listMatch=(u:URL)=>match(u,path);
  let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  const reject=async(r:Route)=>{if(r.request().method()!=='GET')return r.fallback();await gate;await r.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte',errors:[]}});};
  await page.route(listMatch,reject);
  try{
   const q=pending(page);await page.goto(path,{waitUntil:'domcontentloaded'});await expect(loading).toBeVisible();await expect(summary).toHaveCount(0);await expect(table).toHaveCount(0);
   release();expect((await q).status()).toBe(503);await expect(error).toBeVisible();await expect(table).toHaveCount(0);await expect(empty).toHaveCount(0);
   await expect(error).toContainText('No pudimos consultar las facturas pendientes.');await expect(error).not.toContainText('QA transporte');
   console.log('QA_LOTE18_CXC_ERROR_SAFE=PASS');
  }finally{release();await page.unroute(listMatch,reject);}
  for(const kind of ['duplicate','wrong_balance','cancelled'] as const){
   const corrupt=async(r:Route)=>{
    if(r.request().method()!=='GET')return r.fallback();
    const res=await r.fetch({maxRedirects:0,maxRetries:0});const body=await res.json() as Envelope<Invoice[]>;
    expect(res.ok()).toBe(true);expect(body.success).toBe(true);expect(body.data.length).toBeGreaterThan(0);
    const first=body.data[0];
    const changed=kind==='duplicate'?[...body.data,first]:[{...first,...(kind==='wrong_balance'?{saldoPendiente:first.saldoPendiente+1}:{estado:'Anulada'})},...body.data.slice(1)];
    await r.fulfill({response:res,json:{...body,data:changed}});
   };
   await page.route(listMatch,corrupt);
   try{const q=pending(page);await retry.click();expect((await q).status()).toBe(200);await expect(error).toBeVisible();await expect(summary).toHaveCount(0);await expect(table).toHaveCount(0);}
   finally{await page.unroute(listMatch,corrupt);}
  }
  let q=pending(page);await retry.click();let visible=await render(await q);
  expect(visible).toContainEqual(expect.objectContaining({id,saldoPendiente:initial.saldoPendiente}));
  console.log('QA_CXC_STAGE=malformed_and_transport_recovery');
  for(const v of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:v.width,height:v.height});await expect(table).toBeVisible();await expect(summary).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
   console.log('QA_CXC_VIEWPORT=PASS width='+v.width);
  }
  await page.setViewportSize({width:1280,height:900});
  const row=rows.filter({has:page.locator('a.document-link[href="'+endpoint+'"]')});
  await expect(row).toHaveCount(1);await expect(row.locator('a[href="/ventas/'+initial.ventaId+'"]')).toHaveCount(1);
  await expect(row.locator('a[href="'+endpoint+'/pagos"]')).toHaveCount(1);
  const detailRead=pending(page,endpoint);await row.getByRole('link',{name:'Ver factura '+initial.numeroFactura,exact:true}).click();
  await page.waitForURL(u=>u.pathname===endpoint);expect((await data<Invoice>(await detailRead,'invoice navigation')).id).toBe(id);
  q=pending(page);await page.goto(path);await render(await q);
  const paymentRead=pending(page,endpoint);await row.getByRole('link',{name:'Pagos de factura '+initial.numeroFactura,exact:true}).click();
  await page.waitForURL(u=>u.pathname===endpoint+'/pagos');expect((await data<Invoice>(await paymentRead,'payment navigation')).id).toBe(id);
  q=pending(page);await page.goto(path);await render(await q);
  console.log('QA_CXC_STAGE=real_navigation');
  const paymentPath=endpoint+'/pagos';
  const amount=Math.min(1,Math.floor(initial.saldoPendiente*50)/100);expect(amount).toBeGreaterThan(0);expect(amount).toBeLessThan(initial.saldoPendiente);
  const body={claveIdempotencia:globalThis.crypto.randomUUID(),saldoEsperado:initial.saldoPendiente,monto:amount,metodoPago:method.codigo};
  expect((await reader.post(paymentPath,{data:body,maxRedirects:0})).status()).toBe(403);
  expect([403,404]).toContain((await b.post(paymentPath,{data:body,maxRedirects:0})).status());
  const partial=await data<Invoice>(await a.post(paymentPath,{data:body,maxRedirects:0}),'partial payment');
  const persisted=await read<Invoice>(a,endpoint);
  expect(partial.id).toBe(id);expect(persisted.saldoPendiente).toBeCloseTo(initial.saldoPendiente-amount,4);
  expect(persisted.totalPagado).toBeCloseTo(initial.totalPagado+amount,4);
  q=pending(page);await refresh.click();visible=await render(await q);
  expect(visible).toContainEqual(expect.objectContaining({id,saldoPendiente:persisted.saldoPendiente,totalPagado:persisted.totalPagado}));
  const full=await data<Invoice>(await a.post(paymentPath,{data:{...body,claveIdempotencia:globalThis.crypto.randomUUID(),saldoEsperado:persisted.saldoPendiente,monto:persisted.saldoPendiente},maxRedirects:0}),'final payment');
  expect(full.saldoPendiente).toBe(0);expect((await read<Invoice>(a,endpoint)).saldoPendiente).toBe(0);
  q=pending(page);await refresh.click();visible=await render(await q);expect(visible.some(x=>x.id===id)).toBe(false);await expect(row).toHaveCount(0);
  const last=full.pagos.find(x=>!x.anulado&&!persisted.pagos.some(y=>y.id===x.id));if(!last)throw Error('new payment absent');
  const restored=await data<Invoice>(await a.post(paymentPath+'/'+last.id+'/anular',{data:{motivo:'Anulación descartable QA CxC'},maxRedirects:0}),'payment annulment');
  expect(restored.saldoPendiente).toBeCloseTo(persisted.saldoPendiente,4);expect(restored.pagos.find(x=>x.id===last.id)?.anulado).toBe(true);
  q=pending(page);await refresh.click();visible=await render(await q);expect(visible).toContainEqual(expect.objectContaining({id,saldoPendiente:restored.saldoPendiente}));
  await expect(row).toHaveCount(1);
  console.log('QA_CXC_STAGE=payments_readback');
  const readerCtx=await browser.newContext({baseURL:front,storageState:{cookies:[],origins:[]}});
  try{
   const rp=await readerCtx.newPage();await login(rp,QA_CLOSURE_READER);
   const next=pending(rp);await rp.goto(path);
   const restricted=await data<Invoice[]>(await next,'reader projection');expect(restricted.some(x=>x.id===id)).toBe(false);
   const readerHost=rp.locator('app-cuentas-por-cobrar');await expect(readerHost.locator('.summary')).toBeVisible();await expect(readerHost.locator('a[href$="/pagos"]')).toHaveCount(0);
   await expect(readerHost.locator('a[href="'+endpoint+'"]')).toHaveCount(0);
  }finally{await readerCtx.close();}
  console.log('QA_CXC_INTEGRAL=PASS real_fixture=PASS recovery=PASS malformed=PASS navigation=PASS partial=PASS paid_exclusion=PASS annulment=PASS rbac=PASS isolation=PASS widths=16');
 }finally{await Promise.all([a.dispose(),b.dispose(),reader.dispose(),denied.dispose()]);}
});
