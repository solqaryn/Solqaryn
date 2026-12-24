import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Response, Route } from '@playwright/test';
import { QA_CLOSURE_READER } from './qa-closure-reader';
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
type Invoice={id:number;ventaId:number;numeroFactura:string;moneda:string;estado:string;total:number;totalPagado:number;saldoPendiente:number;cobroIdempotente:boolean;pagos:{id:number;monto:number;anulado:boolean;motivoAnulacion?:string}[]};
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
 console.log('QA_PAYMENT_LOGIN=PASS profile='+profile);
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
 console.log('QA_PAYMENT_TENANT_GATE=PASS profile='+profile+' tenant=1');
}


test('real payment form lost response recovery and annulment',async({page,browser})=>{
 test.setTimeout(480000);
 const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
 const entry=manifest['/facturas/1/pagos'];
 if(!entry||!('url' in entry)||!entry.paymentMethod)throw Error('verified invoice fixture absent');
 const id=fixture('/facturas/1'),endpoint='/facturas/'+id,paymentPath=endpoint+'/pagos',method=entry.paymentMethod;
 expect(entry.url).toBe(paymentPath);
 const a=await actor(1,'e2e_admin');
 try{
  const initial=await read<Invoice>(a,endpoint);
  expect(initial.id).toBe(id);expect(initial.cobroIdempotente).toBe(true);
  expect(initial.saldoPendiente).toBeGreaterThan(0.02);
  const partialAmount=Math.min(1,Math.floor(initial.saldoPendiente*50)/100);
  expect(partialAmount).toBeGreaterThan(0);expect(partialAmount).toBeLessThan(initial.saldoPendiente);
  await page.setViewportSize({width:1280,height:900});
  await page.goto(paymentPath,{waitUntil:'domcontentloaded'});
  await page.waitForURL(u=>u.origin===front&&u.pathname==='/login');
  await login(page,'e2e_admin');
  const host=page.locator('app-factura-pagos');
  const form=host.locator('mat-card.formulario').filter({has:page.getByRole('heading',{name:'Registrar pago',exact:true})});
  const amount=form.getByRole('spinbutton',{name:'Monto recibido'});
  const selector=form.getByRole('combobox',{name:'Método de pago'});
  const submit=form.getByRole('button',{name:/Registrar pago|Reintentar cobro/});
  const recover=host.getByRole('button',{name:'Recuperar cobro pendiente',exact:true});
  const history=host.locator('.historial');
  const storageKey='solqaryn.cobro-pendiente.v1:1:'+id;
  const post=(url:string)=>page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),url),{timeout:45000});
  const paymentRow=(payment:number)=>history.locator('tbody tr').filter({has:page.getByRole('button',{name:'Ver pago '+payment,exact:true})});
  async function choose(){
   await expect(selector).toBeEnabled();await selector.focus();await expect(selector).toBeFocused();await selector.press('Enter');
   await page.getByRole('listbox').getByRole('option',{name:method.nombre,exact:true}).click();
   await expect(selector).toHaveAttribute('aria-expanded','false');
   await expect(page.getByRole('listbox')).toHaveCount(0);
   await expect(selector).toContainText(method.nombre);
  }
  async function assertBrowserPost(r:Response){
   const h=await r.request().allHeaders();
   expect(h['x-empresa-id']).toBe('1');expect(h.authorization?.startsWith('Bearer ')).toBe(true);
  }
  async function geometry(){
   await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  async function waitForm(){
   await expect(host.getByRole('heading',{name:'Pagos de '+initial.numeroFactura,exact:true})).toBeVisible();
   await expect(form).toBeVisible();await expect(selector).toBeEnabled();
   await expect(selector).toHaveClass(/mat-mdc-select-empty/);
   await expect(submit).toBeDisabled();
   const before=await read<Invoice>(a,endpoint);
   let automatic=0;
   const count=(r:import('@playwright/test').Request)=>{if(r.method()==='POST'&&match(new URL(r.url()),paymentPath))automatic++;};
   page.on('request',count);
   try{
    await choose();await expect(amount).toBeEnabled();
    expect(automatic).toBe(0);
    const after=await read<Invoice>(a,endpoint);
    expect(after.saldoPendiente).toBe(before.saldoPendiente);expect(after.pagos).toEqual(before.pagos);
   }finally{page.off('request',count);}
   console.log('QA_PAYMENT_EXPLICIT_SELECTION=PASS initial_empty=YES no_automatic_post=YES');
  }
  console.log('QA_PAYMENT_STAGE=initial_form');
  const firstRead=pending(page,endpoint);await page.goto(paymentPath,{waitUntil:'domcontentloaded'});
  expect((await data<Invoice>(await firstRead,'payment detail')).id).toBe(id);
  await waitForm();await expect(amount).toHaveValue(String(initial.saldoPendiente));
  await amount.fill('0');await expect(submit).toBeDisabled();
  await amount.fill('-1');await expect(submit).toBeDisabled();
  await amount.fill(String(partialAmount));await expect(submit).toBeEnabled();
  expect((await read<Invoice>(a,endpoint)).pagos.length).toBe(initial.pagos.length);
  console.log('QA_PAYMENT_INVALID_AMOUNT=PASS');
  for(const v of RESPONSIVE_VIEWPORTS){
   await page.setViewportSize({width:v.width,height:v.height});
   await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([v.width,v.height]);
   await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   await expect(form).toBeVisible();await expect(history).toBeVisible();await geometry();
   console.log('QA_PAYMENT_VIEWPORT=PASS width='+v.width);
  }
  await page.setViewportSize({width:1280,height:900});
  console.log('QA_PAYMENT_STAGE=lost_response');
  let key='',committed:Invoice|undefined,attempts=0;
  const paymentMatch=(u:URL)=>match(u,paymentPath);
  const lose=async(route:Route)=>{
   if(route.request().method()!=='POST')return route.fallback();
   attempts++;
   const body=route.request().postDataJSON() as {claveIdempotencia:string;saldoEsperado:number;monto:number;metodoPago:string};
   expect(body.monto).toBe(partialAmount);expect(body.saldoEsperado).toBe(initial.saldoPendiente);
   expect(body.metodoPago).toBe(method.codigo);
   expect(body.claveIdempotencia).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
   key=body.claveIdempotencia;
   const response=await route.fetch({maxRedirects:0,maxRetries:0});
   committed=await data<Invoice>(response,'real persisted UI partial payment');
   await route.fulfill({response,status:503,json:{success:false,data:null,message:'QA respuesta perdida',errors:[]}});
  };
  await page.route(paymentMatch,lose);
  try{
   const reply=post(paymentPath);await submit.click();
   const lost=await reply;await assertBrowserPost(lost);expect(lost.status()).toBe(503);
   await expect(recover).toBeVisible();await expect(recover).toBeEnabled();
   await expect.poll(()=>page.evaluate(k=>!!sessionStorage.getItem(k),storageKey)).toBe(true);
  }finally{await page.unroute(paymentMatch,lose);}
  expect(attempts).toBe(1);expect(key.length).toBeGreaterThan(0);
  if(!committed)throw Error('payment was not committed');
  const persisted=await read<Invoice>(a,endpoint);
  expect(persisted.id).toBe(id);expect(persisted.pagos.length).toBe(initial.pagos.length+1);
  expect(persisted.saldoPendiente).toBeCloseTo(initial.saldoPendiente-partialAmount,4);
  expect(persisted.totalPagado).toBeCloseTo(initial.totalPagado+partialAmount,4);
  const partial=persisted.pagos.find(x=>!initial.pagos.some(y=>y.id===x.id));
  if(!partial)throw Error('persisted partial payment missing');
  expect(partial.monto).toBeCloseTo(partialAmount,4);
  await expect(paymentRow(partial.id)).toHaveCount(0);
  expect(await page.evaluate(({storageKey,key})=>sessionStorage.getItem(storageKey)===key,{storageKey,key})).toBe(true);
  console.log('QA_PAYMENT_LOST_RESPONSE=PASS committed=1 browser=UNCONFIRMED');
  console.log('QA_PAYMENT_STAGE=reload_recovery');
  const recovery=post(paymentPath+'/recuperar');
  await page.reload({waitUntil:'domcontentloaded'});
  const recoveredReply=await recovery;await assertBrowserPost(recoveredReply);
  expect(recoveredReply.request().postDataJSON().claveIdempotencia===key).toBe(true);
  const recovered=await data<Invoice>(recoveredReply,'recovered committed payment');
  expect(recovered.id).toBe(id);expect(recovered.saldoPendiente).toBeCloseTo(persisted.saldoPendiente,4);
  expect(recovered.pagos.map(x=>x.id)).toEqual(persisted.pagos.map(x=>x.id));
  await expect(recover).toHaveCount(0);await expect(paymentRow(partial.id)).toHaveCount(1);
  await expect.poll(()=>page.evaluate(k=>sessionStorage.getItem(k),storageKey)).toBeNull();
  expect((await read<Invoice>(a,endpoint)).pagos.length).toBe(persisted.pagos.length);
  console.log('QA_PAYMENT_RECOVERY=PASS same_key=PASS duplicates=0');
  console.log('QA_PAYMENT_STAGE=full_payment');
  await waitForm();await amount.fill(String(persisted.saldoPendiente));await expect(submit).toBeEnabled();
  const fullReply=post(paymentPath);await submit.click();const response=await fullReply;await assertBrowserPost(response);
  const second=response.request().postDataJSON();
  expect(second.claveIdempotencia!==key).toBe(true);expect(second.monto).toBe(persisted.saldoPendiente);
  expect(second.saldoEsperado).toBe(persisted.saldoPendiente);expect(second.metodoPago).toBe(method.codigo);
  const full=await data<Invoice>(response,'full UI payment');
  expect(full.saldoPendiente).toBe(0);expect(full.pagos.length).toBe(persisted.pagos.length+1);
  expect((await read<Invoice>(a,endpoint)).saldoPendiente).toBe(0);
  await expect(form).toHaveCount(0);await expect.poll(()=>page.evaluate(k=>sessionStorage.getItem(k),storageKey)).toBeNull();
  const last=full.pagos.find(x=>!persisted.pagos.some(y=>y.id===x.id));if(!last)throw Error('full payment missing');
  await expect(paymentRow(last.id)).toHaveCount(1);
  const projection=pending(page);await page.goto(path,{waitUntil:'domcontentloaded'});
  expect((await data<Invoice[]>(await projection,'paid CxC projection')).some(x=>x.id===id)).toBe(false);
  await expect(page.locator('app-cuentas-por-cobrar .summary')).toBeVisible();
  await expect(page.locator('app-cuentas-por-cobrar a.document-link[href="'+endpoint+'"]')).toHaveCount(0);
  const back=pending(page,endpoint);await page.goto(paymentPath,{waitUntil:'domcontentloaded'});
  expect((await data<Invoice>(await back,'paid detail')).saldoPendiente).toBe(0);
  await expect(paymentRow(last.id)).toHaveCount(1);
  console.log('QA_PAYMENT_FULL=PASS paid_projection=EXCLUDED');
  console.log('QA_PAYMENT_STAGE=annulment');
  const annul=paymentRow(last.id).getByRole('button',{name:/Anular/});
  const dialog=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Anular pago',exact:true})});
  const confirm=dialog.getByRole('button',{name:'Anular pago',exact:true});
  const reason=dialog.getByRole('textbox');
  let annuls=0;const annulPath=paymentPath+'/'+last.id+'/anular';
  const count=(r:import('@playwright/test').Request)=>{if(r.method()==='POST'&&match(new URL(r.url()),annulPath))annuls++;};
  page.on('request',count);
  try{
   await annul.click();await expect(dialog).toBeVisible();await expect(confirm).toBeDisabled();
   await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(dialog).toHaveCount(0);
   expect(annuls).toBe(0);expect((await read<Invoice>(a,endpoint)).saldoPendiente).toBe(0);
   await annul.click();await expect(dialog).toBeVisible();await expect(confirm).toBeDisabled();
   await reason.fill('Anulación descartable desde formulario QA');
   await expect(confirm).toBeEnabled();const annulReply=post(annulPath);await confirm.click();
   const result=await annulReply;await assertBrowserPost(result);
   expect(result.request().postDataJSON().motivo).toBe('Anulación descartable desde formulario QA');
   const restored=await data<Invoice>(result,'UI annulment');
   expect(restored.saldoPendiente).toBeCloseTo(persisted.saldoPendiente,4);
   expect(restored.pagos.find(x=>x.id===last.id)?.anulado).toBe(true);
   expect((await read<Invoice>(a,endpoint)).saldoPendiente).toBeCloseTo(persisted.saldoPendiente,4);
   await expect(dialog).toHaveCount(0);await expect(paymentRow(last.id)).toHaveClass(/anulado/);
   await expect(paymentRow(last.id).getByRole('button',{name:/Anular/})).toBeDisabled();
   await expect(form).toBeVisible();expect(annuls).toBe(1);
  }finally{page.off('request',count);}
  const restoredProjection=pending(page);await page.goto(path,{waitUntil:'domcontentloaded'});
  const balances=await data<Invoice[]>(await restoredProjection,'restored CxC projection');
  expect(balances).toContainEqual(expect.objectContaining({id,saldoPendiente:persisted.saldoPendiente}));
  await expect(page.locator('app-cuentas-por-cobrar a.document-link[href="'+endpoint+'"]')).toHaveCount(1);
  console.log('QA_PAYMENT_ANNUL=PASS cancelled_requests=0 confirmed_requests=1 projection=RESTORED');
  const readerCtx=await browser.newContext({baseURL:front,storageState:{cookies:[],origins:[]}});
  try{
   const rp=await readerCtx.newPage();await login(rp,QA_CLOSURE_READER);
   let business=0;const countReader=(r:import('@playwright/test').Request)=>{if(match(new URL(r.url()),endpoint)||match(new URL(r.url()),paymentPath))business++;};
   rp.on('request',countReader);
   try{await rp.goto(paymentPath,{waitUntil:'domcontentloaded'});await rp.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard');
    await expect(rp.locator('app-factura-pagos')).toHaveCount(0);expect(business).toBe(0);}
   finally{rp.off('request',countReader);}
  }finally{await readerCtx.close();}
  console.log('QA_PAYMENT_READER=PASS guarded_route=DENIED business_requests=0');
  console.log('QA_PAYMENT_FORM=PASS partial=PASS recovery=PASS full=PASS cancel=PASS annul=PASS projection=PASS reader=PASS widths=16');
 }finally{await a.dispose();}
});
