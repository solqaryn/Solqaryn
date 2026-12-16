import { execFileSync } from 'node:child_process';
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
 console.log('QA_ONLINE_LOGIN=PASS profile='+profile);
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
 console.log('QA_ONLINE_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

type OnlineRow={id:number;empresaId:number;facturaId:number;proveedor:string;referenciaProveedor:string;estado:number;monto:number;moneda:string;creadoUtc:string;urlPago:string|null;ultimoError:string|null};
type OnlinePage={items:OnlineRow[];total:number;pagina:number;tamanoPagina:number};
const onlinePath='/pagos-online';
const startPath=onlinePath+'/iniciar';
function seedOnline(id:number,moneda:string){
  const connection=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
  if(!connection||!Number.isSafeInteger(id)||id<=0||!/^[A-Z]{3}$/.test(moneda))throw Error('unsafe QA fixture');
  const values=[
    [1,'qa-online-pending','https://qa-online.invalid/checkout/pending',null],
    [2,'qa-online-paid',null,null],
    [3,'qa-online-failed','http://qa-online.invalid/checkout/unsafe','PROVIDER_INIT_FAILED']
  ] as const;
  const quote=(v:string|null)=>v===null?'NULL':"'"+v+"'";
  const rows=values.map(([state,ref,url,error])=>[
    1,id,"'demo'",quote(ref),1,quote(moneda),state,quote(url),"UTC_TIMESTAMP(6)",state===2?"UTC_TIMESTAMP(6)":"NULL",quote(error),"UTC_TIMESTAMP(6)","UTC_TIMESTAMP(6)"
  ].join(',')).map(row=>'('+row+')').join(',');
  const sql='INSERT INTO PagosOnline (EmpresaId,FacturaId,Proveedor,ReferenciaProveedor,Monto,Moneda,Estado,UrlPago,CreadoUtc,ConfirmadoUtc,UltimoError,FechaCreacion,FechaActualizacion) VALUES '+rows+'; SELECT COUNT(*) FROM PagosOnline WHERE EmpresaId=1 AND FacturaId='+id+';';
  const result=execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names'],{input:sql,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:connection[1]}}).trim();
  expect(result).toBe('3');
}
test('online payment real rejection, persisted filters, recovery and tenant boundaries',async({page,browser})=>{
  test.setTimeout(480000);
  const id=fixture('/facturas/1'), endpoint='/facturas/'+id, paymentPath=endpoint+'/pagos';
  const listPath=onlinePath+'?empresaId=1&facturaId='+id+'&pagina=1&tamanoPagina=25';
  const a=await actor(1,'e2e_admin'), b=await actor(2,'e2e_admin'), reader=await actor(1,QA_CLOSURE_READER);
  try{
    const initial=await read<Invoice>(a,endpoint);
    expect(initial.saldoPendiente).toBeGreaterThan(0.02);
    const before=await read<OnlinePage>(a,listPath);
    expect(before.items).toEqual([]);expect(before.total).toBe(0);
    await page.setViewportSize({width:1280,height:900});
    await page.goto(paymentPath,{waitUntil:'domcontentloaded'});
    await page.waitForURL(u=>u.origin===front&&u.pathname==='/login');
    await login(page,'e2e_admin');
    const online=page.locator('app-factura-pagos mat-card.online');
    const amount=online.getByRole('spinbutton',{name:'Monto del pago online'});
    const provider=online.getByRole('combobox',{name:'Proveedor de pago'});
    const filter=online.getByRole('combobox',{name:'Filtrar por estado'});
    const start=online.getByRole('button',{name:'Iniciar checkout externo',exact:true});
    const refresh=online.getByRole('button',{name:'Actualizar',exact:true});
    const empty=online.getByText('No hay pagos online para esta factura y filtro.',{exact:true});
    const table=online.locator('table.online-tabla');
    const error=online.getByRole('alert');
    const startError=error.filter({hasText:'no está configurado en este entorno'});
    const listError=error.filter({hasText:/^(No se pudieron cargar los pagos online\. Reintenta la consulta\.|No se recibieron datos válidos del historial de pagos online\.)$/});
    const retryList=online.getByRole('button',{name:'Reintentar historial online',exact:true});
    const listMatch=(u:URL)=>match(u,onlinePath)&&u.searchParams.get('empresaId')==='1'&&u.searchParams.get('facturaId')===String(id);
    const listReply=()=>page.waitForResponse(r=>r.request().method()==='GET'&&listMatch(new URL(r.url())),{timeout:45000});
    const load=listReply();await page.goto(paymentPath,{waitUntil:'domcontentloaded'});
    expect((await data<OnlinePage>(await load,'initial online list')).total).toBe(0);
    await expect(empty).toBeVisible();await expect(table).toHaveCount(0);
    await expect(online.getByLabel('Moneda del pago online')).toHaveValue(initial.moneda);
    const currency=online.getByLabel('Moneda del pago online');
    await expect(currency).toHaveJSProperty('readOnly',true);
    await expect(currency).toBeEnabled();
    await expect(currency).not.toBeEditable();
    console.log('QA_ONLINE_CURRENCY=PASS readonly=TRUE editable=FALSE');
    await provider.click();await page.getByRole('listbox').getByRole('option',{name:'Demo / sandbox',exact:true}).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    for(const invalid of ['0','-1','0.001',String(initial.saldoPendiente+1)]){
      await amount.fill(invalid);await expect(start).toBeDisabled();
    }
    const valid=Math.min(1,Math.floor(initial.saldoPendiente*100)/100);
    await amount.fill(String(valid));await expect(start).toBeEnabled();
    const post=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),startPath),{timeout:45000});
    await start.click();const rejected=await post;
    expect(rejected.status()).toBe(400);
    const headers=await rejected.request().allHeaders();
    expect(headers.authorization?.startsWith('Bearer ')).toBe(true);
    expect(headers['x-empresa-id']).toBe('1');
    expect(headers['idempotency-key']).toMatch(/^n78e-[0-9a-f-]{36}$/i);
    expect(rejected.request().postDataJSON()).toEqual({empresaId:1,facturaId:id,proveedor:'demo',monto:valid,moneda:initial.moneda});
    const rejectedBody=await rejected.json();
    expect(rejectedBody.success).toBe(false);
    expect(rejectedBody.message).toContain('no está configurado en este entorno');
    await expect(startError).toHaveText(rejectedBody.message);
    await expect(start).toBeEnabled();
    expect((await read<OnlinePage>(a,listPath)).total).toBe(0);
    expect((await read<Invoice>(a,endpoint)).saldoPendiente).toBe(initial.saldoPendiente);
    console.log('QA_ONLINE_UNCONFIGURED=PASS invalid_amounts=4 writes=0');
    seedOnline(id,initial.moneda);
    const persisted=await read<OnlinePage>(a,listPath);
    expect(persisted.total).toBe(3);expect(persisted.items).toHaveLength(3);
    expect(persisted.items.map(x=>x.estado).sort()).toEqual([1,2,3]);
    for(const row of persisted.items){
      expect(row.empresaId).toBe(1);expect(row.facturaId).toBe(id);
      expect(await read<OnlineRow>(a,onlinePath+'/'+row.id+'?empresaId=1')).toEqual(row);
    }
    const refreshed=listReply();await refresh.click();expect((await data<OnlinePage>(await refreshed,'populated list')).total).toBe(3);
    await expect(table).toBeVisible();await expect(listError).toHaveCount(0);await expect(retryList).toHaveCount(0);await expect(startError).toHaveText(rejectedBody.message);await expect(empty).toHaveCount(0);
    const rowFor=(ref:string)=>table.locator('tbody tr').filter({has:page.getByText(ref,{exact:true})});
    const secure=rowFor('qa-online-pending').getByRole('link',{name:'Ir al proveedor'});
    await expect(secure).toHaveAttribute('href','https://qa-online.invalid/checkout/pending');
    await expect(secure).toHaveAttribute('rel','noopener noreferrer');
    await expect(secure).toHaveAttribute('target','_blank');
    await expect(rowFor('qa-online-failed').getByText('No disponible',{exact:true})).toBeVisible();
    await expect(rowFor('qa-online-failed').getByRole('link')).toHaveCount(0);
    await expect(table.getByText('Último error: PROVIDER_INIT_FAILED',{exact:true})).toBeVisible();
    await expect(rowFor('qa-online-paid').getByText('Confirmado',{exact:true})).toBeVisible();
    await filter.click();
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(['Todos','Pendiente','Confirmado','Fallido']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    for(const [label,state,ref] of [['Pendiente',1,'qa-online-pending'],['Confirmado',2,'qa-online-paid'],['Fallido',3,'qa-online-failed'],['Todos',undefined,'']] as const){
      const reply=listReply();await filter.click();await page.getByRole('listbox').getByRole('option',{name:label,exact:true}).click();
      const response=await reply;const query=new URL(response.url()).searchParams;
      expect(query.get('estado')).toBe(state===undefined?null:String(state));
      const result=await data<OnlinePage>(response,'filter '+label);
      expect(result.total).toBe(state===undefined?3:1);
      if(state!==undefined){expect(result.items[0].estado).toBe(state);await expect(rowFor(ref)).toHaveCount(1);}
      await expect(table.locator('tbody tr:not(.online-detalle-error)')).toHaveCount(state===undefined?3:1);
    }
    console.log('QA_ONLINE_HISTORY=PASS states=3 filters=4 https_only=PASS');
    // Hold a real response to observe loading, then exercise a deterministic transport error.
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const delay=async(route:Route)=>{if(route.request().method()!=='GET')return route.fallback();await gate;await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front,'access-control-allow-credentials':'true'},json:{success:false,data:null,message:'QA transporte no disponible',errors:[]}});};
    await page.route(listMatch,delay);
    try{
      const q=listReply();await refresh.click();
      await expect(online.locator('.online-estado')).toBeVisible();
      await expect(table).toHaveCount(0);await expect(empty).toHaveCount(0);
      release();expect((await q).status()).toBe(503);await expect(listError).toHaveText('No se pudieron cargar los pagos online. Reintenta la consulta.');await expect(retryList).toBeVisible();await expect(table).toHaveCount(0);
    }finally{release();await page.unroute(listMatch,delay);}
    async function recover(){
      const q=listReply();await refresh.click();expect((await data<OnlinePage>(await q,'online recovery')).total).toBe(3);
      await expect(table.locator('tbody tr:not(.online-detalle-error)')).toHaveCount(3);await expect(listError).toHaveCount(0);await expect(retryList).toHaveCount(0);await expect(startError).toHaveText(rejectedBody.message);
    }
    await recover();
    for(const bad of [null,{...persisted.items[0],empresaId:2},{...persisted.items[0],estado:4},persisted.items[0]]){
      const items=bad===persisted.items[0]?[bad,bad]:[bad];
      const corrupt=async(route:Route)=>{if(route.request().method()!=='GET')return route.fallback();const upstream=await route.fetch({maxRedirects:0});expect(upstream.ok()).toBe(true);await route.fulfill({response:upstream,json:{success:true,data:{...persisted,items},message:'QA respuesta inválida'}});};
      await page.route(listMatch,corrupt);
      try{const q=listReply();await refresh.click();expect((await q).status()).toBe(200);await expect(listError).toHaveText('No se recibieron datos válidos del historial de pagos online.');await expect(retryList).toBeVisible();await expect(table).toHaveCount(0);}
      finally{await page.unroute(listMatch,corrupt);}
      await recover();
    }
    console.log('QA_ONLINE_RECOVERY=PASS loading=PASS transport=PASS corrupt=4');
    for(const v of RESPONSIVE_VIEWPORTS){
      await page.setViewportSize({width:v.width,height:v.height});
      await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([v.width,v.height]);
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await expect(online).toBeVisible();await expect(table).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      console.log('QA_ONLINE_VIEWPORT=PASS width='+v.width);
    }
    expect((await b.get(listPath,{maxRedirects:0})).status()).toBe(403);
    expect((await read<OnlinePage>(b,listPath.replace('empresaId=1','empresaId=2'))).total).toBe(0);
    expect((await b.get(onlinePath+'/'+persisted.items[0].id+'?empresaId=2',{maxRedirects:0})).status()).toBe(404);
    const body={empresaId:1,facturaId:id,proveedor:'demo',monto:valid,moneda:initial.moneda};
    expect((await reader.post(startPath,{data:body,headers:{'Idempotency-Key':'qa-online-reader-denied-0001'},maxRedirects:0})).status()).toBe(403);
    expect((await b.post(startPath,{data:body,headers:{'Idempotency-Key':'qa-online-other-tenant-0001'},maxRedirects:0})).status()).toBe(403);
    expect((await read<OnlinePage>(a,listPath)).items).toEqual(persisted.items);
    const after=await read<Invoice>(a,endpoint);
    expect(after.saldoPendiente).toBe(initial.saldoPendiente);expect(after.pagos).toEqual(initial.pagos);
    console.log('QA_ONLINE_ISOLATION=PASS cross_tenant=DENIED reader_write=DENIED invoice_unchanged=PASS');
    const readerCtx=await browser.newContext({baseURL:front,storageState:{cookies:[],origins:[]}});
    try{
      const rp=await readerCtx.newPage();await login(rp,QA_CLOSURE_READER);
      let business=0;const count=(r:import('@playwright/test').Request)=>{if(match(new URL(r.url()),endpoint)||match(new URL(r.url()),onlinePath)||match(new URL(r.url()),startPath))business++;};
      rp.on('request',count);
      try{await rp.goto(paymentPath,{waitUntil:'domcontentloaded'});await rp.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard');await expect(rp.locator('app-factura-pagos')).toHaveCount(0);expect(business).toBe(0);}
      finally{rp.off('request',count);}
    }finally{await readerCtx.close();}
    console.log('QA_ONLINE_READER=PASS guarded_route=DENIED business_requests=0');
    console.log('QA_ONLINE_FORM=PASS provider_unconfigured=PASS persisted_history=PASS filters=PASS recovery=PASS isolation=PASS widths=16');
  }finally{await Promise.all([a.dispose(),b.dispose(),reader.dispose()]);}
});
